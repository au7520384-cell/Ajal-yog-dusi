"""Dvigatel xatosizligini tekshiradi. Ishga tushirish: python3 test_dvigatel.py <narx papkasi>"""
import sys

import numpy as np
import pandas as pd

import dvigatel as d

o, c = d.oqi(sys.argv[1])
assert not {"BTC", "ETH", "IBIT"} & set(d.TIKERLAR), "kripto bo'lmasligi kerak"

# 1. Kelajakni ko'rmaydi: keyingi narxlar buzilsa ham o'tgan qarorlar o'zgarmaydi.
kes = 3000
c2 = c.copy()
c2.iloc[kes + 1:] *= np.random.default_rng(1).uniform(0.5, 2, c2.iloc[kes + 1:].shape)
for v in "ABCDEF":
    a, b = d.ulushlar(c, v), d.ulushlar(c2, v)
    assert all(np.allclose(a[i], b[i]) for i in a if i <= kes), v
    assert all(abs(w.sum() - 1) < 1e-9 and (w >= -1e-12).all() for w in a.values()), v

# 2. Bitta fondni xarajatsiz ushlash = o'sha fondning o'z daromadi.
spy = list(d.BOZORLAR).index("SPY")
bir = np.eye(d.N + 1)[spy]
s, *_ = d.hisobla(o, c, {0: bir}, "2010-01-04", "2020-12-31", 0)
assert abs(s.iloc[-1] - c.SPY.loc["2020-12-31"] / o.SPY.loc["2010-01-04"]) < 1e-9

# 3. Savdo keyingi kun ochilishida: qaror kunidagi sakrash daromadga kirmaydi.
kun = c.index[:6]
O = pd.DataFrame(100.0, kun, d.TIKERLAR); C = O.copy()
C.loc[kun[2]:, "GLD"] = 150.0; O.loc[kun[3]:, "GLD"] = 150.0
s, n, ay = d.hisobla(O, C, {2: np.eye(d.N + 1)[0]}, kun[0], kun[-1], 0)
assert abs(s.iloc[-1] - 1) < 1e-12 and n == 1

# 4. Xarajat: puldan bitta fondga to'liq o'tish = 2 tomon (sotish + olish), boshida 1 tomon.
s, *_ = d.hisobla(O, C, {2: np.eye(d.N + 1)[0]}, kun[0], kun[-1], 0.001)
assert abs(s.iloc[-1] - 0.999 * 0.998) < 1e-9

# 5. Tugallanmagan oy qaror bermaydi, pasayish to'g'ri hisoblanadi.
assert c.index[d.oy_oxiri(c.index)[-1]].month != c.index[-1].month or c.index[-1].day > 31
x = pd.Series([1, 2, 1.0, 3], index=c.index[:4])
assert abs(d.olchov(x, x * 0 + 1)["pasayish"] + 0.5) < 1e-12

# 6. To'xtatish himoyasi: chegaradan keyin portfel faqat pulda, undan oldin hech narsa o'zgarmaydi.
m = d.ulushlar(c, "B")
s0, *_ = d.hisobla(o, c, m, "2019-01-01", "2026-12-30")
s1, _, kun1 = d.himoyali(o, c, m, "2019-01-01", "2026-12-30", 0.15)
j = s1.index.get_loc(kun1)
assert np.allclose(s0.iloc[:j + 1], s1.iloc[:j + 1])
pul = c[d.PUL].reindex(s1.index).pct_change().iloc[j + 2:]
assert np.allclose(s1.pct_change().iloc[j + 2:], pul)
assert d.himoyali(o, c, m, "2019-01-01", "2026-12-30", 0.99)[2] is None
print("hammasi o'tdi:", len(c), "kun,", c.index[0].date(), "-", c.index[-1].date())
