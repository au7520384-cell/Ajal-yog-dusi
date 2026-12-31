"""xm.py ni sun'iy narxda, qo'lda hisoblangan javoblar bilan tekshiradi. Haqiqiy tarix natijasini ko'rsatmaydi."""
import numpy as np
import pandas as pd

import xm

N = 420
kun = pd.bdate_range("2020-01-01", periods=N)


def jadval(oltin):
    """Oltindan boshqa hamma bozor qotib turadi, demak belgi bermaydi."""
    c = pd.DataFrame(100.0, index=kun, columns=xm.TIK)
    c["GLD"] = oltin
    o = c.shift(1).fillna(c.iloc[0])
    return [o, np.maximum(o, c) + .5, np.minimum(o, c) - .5, c]


# 1) o'sish: bitta Buy, xarajatsiz foyda qo'lda hisoblangani bilan bir xil
yol = np.r_[np.full(300, 100.0), 100 + np.arange(1, 61) * 1.0, np.full(60, 160.0)]
n = jadval(yol)
b = xm.belgilar(*n)
assert (b["belgi"].drop(columns="GLD") == 0).all().all()
r = xm.yurgiz(n, b, kun[250], kun[-1], xarajat=0, svop=0)
s = b["belgi"]["GLD"].to_numpy().nonzero()[0][0]
assert s == 300, "20 kunlik cho'qqi 100,5: yopilish 101 bo'lgan kun"
kirish, atr = n[0]["GLD"].iloc[s + 1], b["atr"]["GLD"].iloc[s]
qiymat = min(.01 / (2 * atr), 1.5)
p = r["ochiq"][0]
assert len(r["ochiq"]) == 1 and not r["savdolar"] and p["yon"] == 1 and p["kirish"] == kirish == 101
assert abs(r["chiziq"].iloc[-1] - (1 + qiymat * (160 / 101 - 1))) < 1e-9
# xarajat va svop
r2 = xm.yurgiz(n, b, kun[250], kun[-1], xarajat=.001, svop=.05)
sv = sum(qiymat / 101 * yol[i - 1] * .05 / 365 * (kun[i] - kun[i - 1]).days for i in range(s + 2, N))
assert abs(r["chiziq"].iloc[-1] - r2["chiziq"].iloc[-1] - qiymat * .001 - sv) < 1e-9

# 2) stop: narx kun ichida stopga tegsa zarar aynan 1%; sakrab ochilsa ochilish narxida
yol = np.r_[np.full(300, 100.0), 101, 102, 80, np.full(117, 80.0)]
n = jadval(yol); b = xm.belgilar(*n)
r = xm.yurgiz(n, b, kun[250], kun[302], xarajat=0, svop=0)
t = r["savdolar"][0]
assert t["sabab"] == "stop" and abs(t["foyda"] + min(.01, 1.5 * 2 * b["atr"]["GLD"].iloc[300])) < 1e-9
n[0].loc[kun[302], "GLD"] = 85.0
r = xm.yurgiz(n, b, kun[250], kun[302], xarajat=0, svop=0)
assert r["savdolar"][0]["chiqish"] == 85.0 and r["savdolar"][0]["foyda"] < t["foyda"]

# 3) pasayish: Sell foyda beradi; iyena XM da teskari (USDJPY)
yol = np.r_[np.full(300, 100.0), 100 - np.arange(1, 41) * 1.0, np.full(80, 60.0)]
n = jadval(yol); b = xm.belgilar(*n)
r = xm.yurgiz(n, b, kun[250], kun[-1], xarajat=0, svop=0)
assert r["ochiq"][0]["yon"] == -1 and r["chiziq"].iloc[-1] > 1.05
x = xm.buyruq({"tiker": "FXY", "yon": 1, "qiymat": .5, "masofa": .02}, 10_000, {"FXY": 150.0})
assert x["yon"] == "Sell" and x["xm"] == "USDJPY" and x["lot"] == 5.0 and x["xavf"] == 100 and abs(x["stop"] - 3) < 1e-9
x = xm.buyruq({"tiker": "GLD", "yon": 1, "qiymat": .25, "masofa": .04}, 10_000, {"GLD": 3500.0})
assert x["yon"] == "Buy" and x["lot"] == 0.7 and x["stop"] == 140
assert "lot" not in xm.buyruq({"tiker": "GLD", "yon": 1, "qiymat": .25, "masofa": .04}, 10_000, {})

# 4) tasodifiy yo'llar: kelajakka qaramaydi, guruh va son chegarasi, hisob = 1 + tugagan + ochiq savdolar
g = np.random.default_rng(1)
c = pd.DataFrame(100 * np.exp(np.cumsum(g.normal(0, .012, (N, 8)) + np.sin(np.arange(N) / 40)[:, None] * .004, 0)), index=kun, columns=xm.TIK)
o = c.shift(1).fillna(100.0) * (1 + g.normal(0, .003, (N, 8)))
n = [o, np.maximum(o, c) * 1.004, np.minimum(o, c) * .996, c]
b = xm.belgilar(*n)
r = xm.yurgiz(n, b, kun[210], kun[-1])
assert len(r["savdolar"]) > 15
for q in range(260, N, 23):
    qisqa = [x.iloc[:q + 1] for x in n]
    a = xm.yurgiz(qisqa, xm.belgilar(*qisqa), kun[210], kun[q])
    z = xm.yurgiz(n, b, kun[210], kun[q])
    assert np.allclose(a["chiziq"], z["chiziq"]) and np.allclose(a["chiziq"], r["chiziq"].iloc[:len(a["chiziq"])])
    assert a["kir"] == z["kir"] and a["chiq"] == z["chiq"]
    gur = [xm.BOZOR[x["tiker"]][1] for x in a["ochiq"]]
    assert len(gur) == len(set(gur)) <= 4
och = sum(p["dona"] * (n[3][p["tiker"]].iloc[-1] - p["kirish"]) - abs(p["dona"]) * p["kirish"] * xm.XARAJAT - p["svop"] for p in r["ochiq"])
assert abs(r["chiziq"].iloc[-1] - 1 - sum(s["foyda"] for s in r["savdolar"]) - och) < 1e-9

# 5) to'xtatish: chegaradan o'tgach hammasi yopiladi va qayta ochilmaydi
r = xm.yurgiz(n, b, kun[210], kun[-1], xarajat=.01, toxtatish=.05)
assert r["toxtagan"] and not r["ochiq"] and not r["kir"] and r["chiziq"].iloc[-1] == r["chiziq"].iloc[-20]
print("hammasi o'tdi")
