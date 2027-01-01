"""7-urinish sinovi. Ishlatish: python3 sinov_ustoz.py <narx papkasi> natija7.json"""
import json
import sys

import numpy as np

import treder as t
import ustoz
from sinov_treder import OQUV, SINOV

XAVF = 0.005


def main(papka, chiqish):
    x = t.oqi(papka)
    J, V = ustoz.qosh(t.jadval(x), x), [v for v, _ in t.voqealar()]
    y = lambda u, d, **k: t.yurgiz(J, u, *d, voqealar=V, xavf=XAVF, **k)
    nomzod = {u: {"nom": n, "oquv": t.xulosa(y(u, OQUV))} for u, n in ustoz.USULLAR.items()}
    yetarli = [u for u in nomzod if nomzod[u]["oquv"]["savdolar"] >= 100]
    tanlov = max(yetarli, key=lambda u: nomzod[u]["oquv"]["yakun"])
    o, s, q2 = nomzod[tanlov]["oquv"], t.xulosa(y(tanlov, SINOV)), t.xulosa(y(tanlov, SINOV, kopaytir=2.0))
    # tasodif: o'sha paytda, o'sha masofalar bilan, lekin tomoni tanga tashlab
    rng, b = np.random.default_rng(7), J["belgi"][tanlov]
    iz, J["reja"][tanlov]["iz"] = J["reja"][tanlov]["iz"], None
    tas = [y(tanlov, SINOV, belgi=np.abs(b) * rng.choice([-1, 1], b.shape))["chiziq"].iloc[-1] for _ in range(200)]
    J["reja"][tanlov]["iz"] = iz
    ustun = float(np.mean(s["yakun"] > np.array(tas)))
    shart = {"1. savdo >= 100": s["savdolar"] >= 100, "2. ikkala davr foydada": o["yakun"] > 1 and s["yakun"] > 1, "3. PF >= 1.15": s["pf"] >= 1.15,
             "4. pasayish <= 15%": min(o["pasayish"], s["pasayish"]) >= -0.15, "5. xarajat x2 da foydada": q2["yakun"] > 1, "6. tasodifdan yaxshi": ustun >= 0.975}
    e = {"oquv": t.xulosa(y("E", OQUV)), "sinov": t.xulosa(y("E", SINOV))}
    kop = lambda a, b: round(a["yakun"] * b["yakun"], 4)
    demo = {tanlov: kop(o, s), "E": kop(e["oquv"], e["sinov"])}
    natija = {"tanlov": tanlov, "xavf": XAVF, "nomzodlar": nomzod, "sinov": s, "xarajat2": q2, "xarajatsiz": t.xulosa(y(tanlov, SINOV, kopaytir=0.0)),
              "tasodif": {"ustun": ustun, "orta": round(float(np.median(tas)), 4)}, "shartlar": {k: bool(v) for k, v in shart.items()}, "otdi": bool(all(shart.values())),
              "E": e, "demo_solishtirish": demo, "demo_usuli": max(demo, key=demo.get),
              "boshqalar_2026": {u: t.xulosa(y(u, SINOV)) for u in ustoz.USULLAR if u != tanlov}}
    with open(chiqish, "w") as f:
        json.dump(natija, f, ensure_ascii=False, indent=1)
    print(json.dumps(natija, ensure_ascii=False))


if __name__ == "__main__":
    main(*sys.argv[1:])
