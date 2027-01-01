"""6-urinish sinovi. Ishlatish: python3 sinov_treder.py <narx papkasi> natija6.json"""
import json
import sys

import numpy as np

import treder as t

OQUV, SINOV = ("2024-11-01", "2026-01-01"), ("2026-01-01", "2027-01-01")


def main(papka, chiqish):
    J, V = t.jadval(t.oqi(papka)), [v for v, _ in t.voqealar()]
    y = lambda u, d, **k: t.yurgiz(J, u, *d, voqealar=V, **k)
    nomzod = {u: {"nom": n, "oquv": t.xulosa(y(u, OQUV))} for u, n in t.USULLAR.items()}
    yetarli = [u for u in nomzod if nomzod[u]["oquv"]["savdolar"] >= 100]
    tanlov = max(yetarli, key=lambda u: nomzod[u]["oquv"]["yakun"])
    r = y(tanlov, SINOV)
    s, q2 = t.xulosa(r), t.xulosa(y(tanlov, SINOV, kopaytir=2.0))
    rng, b = np.random.default_rng(6), J["belgi"][tanlov]
    tas = [y(tanlov, SINOV, belgi=np.abs(b) * rng.choice([-1, 1], b.shape))["chiziq"].iloc[-1] for _ in range(200)]
    o = nomzod[tanlov]["oquv"]
    ustun = float(np.mean(s["yakun"] > np.array(tas)))
    shart = {"1. savdo >= 100": s["savdolar"] >= 100, "2. ikkala davr foydada": o["yakun"] > 1 and s["yakun"] > 1, "3. PF >= 1.15": s["pf"] >= 1.15,
             "4. pasayish <= 15%": min(o["pasayish"], s["pasayish"]) >= -0.15, "5. xarajat x2 da foydada": q2["yakun"] > 1, "6. tasodifdan yaxshi": ustun >= 0.95}
    bozor = {}
    for x in r["savdolar"]:
        z = bozor.setdefault(x["nom"], [0, 0.0])
        z[0] += 1
        z[1] = round(z[1] + x["foyda"], 4)
    natija = {"tanlov": tanlov, "nomzodlar": nomzod, "sinov": s, "xarajat2": q2, "xarajatsiz": t.xulosa(y(tanlov, SINOV, kopaytir=0.0)),
              "tasodif": {"ustun": ustun, "orta": round(float(np.median(tas)), 4)}, "shartlar": {k: bool(v) for k, v in shart.items()}, "otdi": bool(all(shart.values())),
              "bozorlar": bozor, "boshqalar_2026": {u: t.xulosa(y(u, SINOV)) for u in t.USULLAR if u != tanlov}}
    for oraliq in ("15m", "5m"):  # faqat ma'lumot uchun
        try:
            K = t.jadval(t.oqi(papka, oraliq), oraliq)
        except FileNotFoundError:
            continue
        d = (str(K["vaqt"][0].date()), "2027-01-01")
        natija[oraliq] = {u: {"xarajat bilan": t.xulosa(t.yurgiz(K, u, *d, voqealar=V)), "xarajatsiz": t.xulosa(t.yurgiz(K, u, *d, voqealar=V, kopaytir=0.0))} for u in t.USULLAR}
    with open(chiqish, "w") as f:
        json.dump(natija, f, ensure_ascii=False, indent=1)
    print(json.dumps(natija, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:])
