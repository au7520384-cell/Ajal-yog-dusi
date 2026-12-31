"""4-urinish («Ishonch 65%») va 5-urinish («Cheklovsiz») sinovi. Ishlatish: python3 sinov_ishonch.py narx natija5.json 5"""
import json
import sys

import numpy as np

import dvigatel as d
import ishonch
import xm
from sinov_kunlik import olchov

DAVR = {"butun": ("2012-01-03", "2026-12-30"), "birinchi": ("2012-01-03", "2018-12-31"), "ikkinchi": ("2019-01-01", "2026-12-30")}
URINISH = {"4": (0.65, 50, 0.60), "5": (0.50, 100, 0.55)}  # kirish chegarasi, savdolar soni sharti, foydalilar sharti


def main(papka, chiqish, urinish):
    chegara, soni, yutuq = URINISH[urinish]
    _, c = d.oqi(papka)
    narx = xm.oqi(papka, c.index)
    b, P, foyda = ishonch.belgilar(narx, chegara)
    n = {}
    for nom, dv in DAVR.items():
        for q, x in (("", 1), (", xarajat x2", 2)):
            r = xm.yurgiz(narx, b, *dv, xarajat=x * xm.XARAJAT, svop=x * xm.SVOP, muddat=ishonch.MUDDAT)
            if urinish == "5" and nom + q == "ikkinchi":
                n["chiziq"] = [round(x, 5) for x in r["chiziq"]]  # ofisdagi grafik uchun, kunlar bo'yicha
            n[nom + q] = olchov(r, c) if r["savdolar"] else {"yakun": 1.0, "savdolar": 0, "yutuq": 0.0, "pasayish": 0.0}
    # Aytilgan ehtimol va haqiqat (har bozor, har kun, har tomon; faqat model ko'rmagan kunlar)
    a, z = c.index.searchsorted(np.datetime64(DAVR["butun"][0])) - 1, c.index.searchsorted(np.datetime64(DAVR["butun"][1]))
    p, f = P[a:z].ravel(), foyda[a:z].ravel()
    bor = ~np.isnan(p) & ~np.isnan(f)
    p, f = p[bor], f[bor]
    n["mos"] = [{"dan": lo, "gacha": hi, "aytilgan": float(p[k].mean()), "haqiqiy": float((f[k] > 0).mean()), "kuzatuv": int(k.sum())}
                for lo, hi in ((0, .4), (.4, .45), (.45, .5), (.5, .55), (.55, .6), (.6, .65), (.65, 1)) if (k := (p >= lo) & (p < hi)).any()]
    n["eng_yuqori"] = float(p.max())
    s = {f"1 kamida {soni} savdo": n["butun"]["savdolar"] >= soni, f"2 kamida {yutuq:.0%} foydali": n["butun"]["yutuq"] >= yutuq,
         "3 ikkala davr foydada": n["birinchi"]["yakun"] > 1 and n["ikkinchi"]["yakun"] > 1,
         "4 pasayish 15% dan kam": n["butun"]["pasayish"] >= -.15, "5 xarajat x2 da foydada": n["butun, xarajat x2"]["yakun"] > 1}
    n |= {"shart": s, "xulosa": "o'tdi" if all(s.values()) else "o'tmadi"}
    json.dump(n, open(chiqish, "w"), ensure_ascii=False, indent=1, default=float)
    n.pop("chiziq", None)
    print(json.dumps(n, ensure_ascii=False, indent=1, default=float))


if __name__ == "__main__":
    main(*sys.argv[1:4])
