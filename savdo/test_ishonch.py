"""ishonch.py tekshiruvlari, faqat sun'iy narxda."""
import numpy as np
import pandas as pd

import ishonch
import xm

N, M = 1900, len(xm.TIK)
kun = pd.bdate_range("2008-01-01", periods=N)


def yasa(g, drift):
    c = pd.DataFrame(100 * np.exp(np.cumsum(g.normal(0, .01, (N, M)) + drift, 0)), index=kun, columns=xm.TIK)
    o = c.shift(1).fillna(100.0) * (1 + g.normal(0, .002, (N, M)))
    return [o, np.maximum(o, c) * (1 + abs(g.normal(0, .003, (N, M)))), np.minimum(o, c) * (1 - abs(g.normal(0, .003, (N, M)))), c]


g = np.random.default_rng(3)
n = yasa(g, 0)
P, atr, foyda = ishonch.ehtimol(n)
# 1) savdo natijasi: oddiy sikl bilan bir xil
O, H, L, C = (x.to_numpy() for x in n); A = atr.to_numpy()
for i, j, k in zip(g.integers(300, N - 40, 400), g.integers(0, M, 400), g.integers(0, 2, 400)):
    yon, e, m = (1, -1)[k], O[i + 1, j], 2 * A[i, j]
    for q in range(21):
        t = i + 1 + q
        if q == 20: x = O[t, j]; break
        if (L[t, j] <= e * (1 - m)) if yon > 0 else (H[t, j] >= e * (1 + m)):
            x = min(O[t, j], e * (1 - m)) if yon > 0 else max(O[t, j], e * (1 + m)); break
        if (H[t, j] >= e * (1 + m)) if yon > 0 else (L[t, j] <= e * (1 - m)):
            x = e * (1 + yon * m); break
    kut = yon * (x / e - 1) - .0005 * (1 + x / e) - .05 / 365 * (kun[t] - kun[i + 1]).days
    assert abs(foyda[i, j, k] - kut) < 1e-12
# 2) kelajakka qaramaydi: narx qisqartirilsa o'sha kundagi ehtimol o'zgarmaydi
for q in (1100, 1303, 1304, 1500, 1777):
    P2 = ishonch.ehtimol([x.iloc[:q + 1] for x in n])[0]
    assert np.allclose(P2[q], P[q], equal_nan=True, atol=1e-9) and np.allclose(P2[1050:q], P[1050:q], atol=1e-9), q
# 3) tasodifiy bozorda 65% deyarli chiqmaydi, haqiqiy yo'nalish bo'lsa topadi
oos = P[~np.isnan(P)]
print("tasodifiy bozor: 65% dan yuqori ulushi", f"{(oos >= .65).mean():.2%}", "eng yuqori", f"{oos.max():.0%}")
assert (oos >= .65).mean() < .01
n2 = yasa(g, .0035)
b, P3, f3 = ishonch.belgilar(n2)
k = (P3[:, :, 0] >= .65) & ~np.isnan(f3[:, :, 0])
print("kuchli o'suvchi bozor: 65%+ deyilgan", k.sum(), "tadan foydalisi", f"{(f3[:, :, 0][k] > 0).mean():.0%}")
assert k.sum() > 1000 and (f3[:, :, 0][k] > 0).mean() > .65
# 4) hisob: maqsad / stop / muddat ishlaydi, savdo foydasi jadvaldagi bilan bir xil
r = xm.yurgiz(n2, b, kun[1100], kun[-1], muddat=20)
assert {x["sabab"] for x in r["savdolar"]} == {"stop", "maqsad", "chiqish"}
for x in r["savdolar"]:
    i = kun.get_loc(x["kirdi"]) - 1
    assert abs(x["foyda"] / x["hisob"] - f3[i, xm.TIK.index(x["tiker"]), 0 if x["yon"] > 0 else 1]) < 2e-4, x
print("hammasi o'tdi")
