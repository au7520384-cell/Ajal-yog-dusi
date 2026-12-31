"""3-urinish («Kunlik») ning yagona tarixiy sinovi. Ishlatish: python3 sinov_kunlik.py narx natija3.json"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

import dvigatel as d
import xm

DAVR = {"organish": ("2008-06-02", "2018-12-31"), "yopiq": ("2019-01-01", "2026-12-30")}
BUTUN = ("2008-06-02", "2026-12-30")
NECHTA, SEED = 1000, 7


def tayyor(papka):
    _, c = d.oqi(papka)
    narx = xm.oqi(papka, c.index)
    return c, narx, xm.belgilar(*narx)


def tasodif(ish):
    papka, seedlar = ish
    c, narx, b = tayyor(papka)
    asl, a = b["belgi"].to_numpy(), c.index.searchsorted(np.datetime64(BUTUN[0])) - 1
    natija = []
    for s in seedlar:
        g, x = np.random.default_rng([SEED, s]), asl.copy()
        for j in range(x.shape[1]):  # har bozorning belgilari vaqt bo'yicha suriladi: soni va to'dalanishi o'sha-o'sha
            x[a:, j] = np.roll(asl[a:, j], g.integers(63, len(asl) - a - 63))
        natija.append(float(xm.yurgiz(narx, b, *BUTUN, belgi=x)["chiziq"].iloc[-1]))
    return natija


def olchov(r, c):
    s, t = r["chiziq"], r["savdolar"]
    m = d.olchov(s, c[d.PUL])
    m["yillik"] = float(s.iloc[-1] ** (365.25 / (s.index[-1] - s.index[0]).days) - 1)
    yut = [x["foyda"] for x in t if x["foyda"] > 0]
    yoq = [-x["foyda"] for x in t if x["foyda"] <= 0]
    return m | {"savdolar": len(t), "yutuq": len(yut) / len(t), "nisbat": float(np.mean(yut) / np.mean(yoq)),
                "stop": sum(x["sabab"] == "stop" for x in t), "savdo_yoq_kun": float((s.pct_change().iloc[1:] == 0).mean()),
                "bozorlar": {xm.BOZOR[k][0]: round(sum(x["foyda"] for x in t if x["tiker"] == k), 4) for k in xm.TIK}}


def main(papka, chiqish):
    c, narx, b = tayyor(papka)
    n = {}
    for nom, dv in DAVR.items():
        n[nom] = {"Kunlik": olchov(xm.yurgiz(narx, b, *dv), c),
                  "Kunlik, xarajat x2": olchov(xm.yurgiz(narx, b, *dv, xarajat=2 * xm.XARAJAT, svop=2 * xm.SVOP), c)}
        p = c[d.PUL].loc[dv[0]:dv[1]]
        n[nom]["BIL yillik"] = float((p.iloc[-1] / p.iloc[0]) ** (365.25 / (p.index[-1] - p.index[0]).days) - 1)
    butun = olchov(xm.yurgiz(narx, b, *BUTUN), c)
    with ProcessPoolExecutor(4) as ex:
        tas = [x for q in ex.map(tasodif, [(papka, range(k, NECHTA, 4)) for k in range(4)]) for x in q]
    orin = float(np.mean([butun["yakun"] > x for x in tas]))
    K = [n[x]["Kunlik"] for x in DAVR]
    shart = {"1 puldan yuqori": all(n[x]["Kunlik"]["yillik"] > n[x]["BIL yillik"] for x in DAVR),
             "2 pasayish 20% dan kam": all(k["pasayish"] >= -.20 for k in K),
             "3 tasodifdan yaxshi": orin >= .90,
             "4 xarajat x2 da foydada": all(n[x]["Kunlik, xarajat x2"]["yakun"] > 1 for x in DAVR),
             "5 kamida 100 savdo": butun["savdolar"] >= 100}
    n |= {"butun": butun, "tasodif": {"orin": orin, "median": float(np.median(tas))}, "shart": shart,
          "xulosa": "o'tdi" if all(shart.values()) else "o'tmadi"}
    json.dump(n, open(chiqish, "w"), ensure_ascii=False, indent=1, default=float)
    print(json.dumps(n, ensure_ascii=False, indent=1, default=float))


if __name__ == "__main__":
    main(*sys.argv[1:3])
