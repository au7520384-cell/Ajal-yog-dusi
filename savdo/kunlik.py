"""Kunlik ish: 6 agent navbat bilan ishlaydi, Auditor ularni tekshiradi, Direktor xulosa qiladi, natija holat.json ga yoziladi.
Faqat demo (virtual pul). Bu dasturda haqiqiy buyurtma yuboradigan kod yo'q.
Ishga tushirish: python3 kunlik.py [--yuklamasdan]"""
import datetime as dt
import json
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd

import auditor
import dvigatel as d

BU = Path(__file__).parent
DEMO_BOSH = "2027-01-04"
DEMO_PUL = 10_000
TOXTATISH = 0.15
DEMO_SHART = {"bosh": DEMO_BOSH, "pul": DEMO_PUL, "toxtatish": TOXTATISH}
DEMO = {"C": "Kuchli ikkita", "F": "Barqaror to'rtta", "SPY": "S&P 500 ni shunchaki ushlash"}
TOSHKENT = ZoneInfo("Asia/Tashkent")

jurnal, agentlar = [], {}


def yoz(agent, holat, qisqa, *tafsilot):
    """holat: faol | kutish | ogoh | xato"""
    agentlar[agent] = {"holat": holat, "qisqa": qisqa, "tafsilot": list(tafsilot)}
    jurnal.append({"vaqt": dt.datetime.now(TOSHKENT).strftime("%H:%M:%S"), "agent": agent, "matn": qisqa})


def foiz(x, n=1):
    return f"{x * 100:+.{n}f}%".replace("-", "−")


def malumot():
    if "--yuklamasdan" not in sys.argv:
        d.yukla(BU / "narx")
    o, c = d.oqi(BU / "narx")
    bugun = dt.datetime.now(ZoneInfo("America/New_York"))
    if c.index[-1].date() == bugun.date() and bugun.hour < 17:  # tugamagan kun hisobga kirmaydi
        o, c = o.iloc[:-1], c.iloc[:-1]
    oxirgi = c.index[-1].date()
    eski = int(np.busday_count(oxirgi, bugun.date()))
    sakrash = c.iloc[-1] / c.iloc[-2] - 1
    katta = [d.BOZORLAR[t] for t in d.BOZORLAR if abs(sakrash[t]) > 0.1]
    holat = "xato" if eski > 3 else "ogoh" if katta else "faol"
    yoz("Ma'lumot", holat, f"{len(c.columns) - 1} bozorning narxi yangilandi",
        f"Oxirgi yopilgan kun: {oxirgi:%d.%m.%Y}", f"Tarix: {len(c):,} savdo kuni".replace(",", " "),
        "Keskin sakrash: " + (", ".join(katta) if katta else "yo'q"))
    return o, c, holat != "xato"


def bozor(c):
    k, r = d.kuch(c).iloc[-1], d.ruxsat(c).iloc[-1]
    orta = (c / c.rolling(d.ORTACHA).mean() - 1).iloc[-1]
    q = [{"tiker": t, "nom": n, "kuch": round(float(k[t]), 4), "ortacha": round(float(orta[t]), 4),
          "ochiq": bool(r[t])} for t, n in d.BOZORLAR.items()]
    q.sort(key=lambda x: -x["kuch"])
    ochiq = [x["nom"] for x in q if x["ochiq"]]
    yoz("Bozor", "faol" if ochiq else "kutish", f"Eng kuchlisi: {q[0]['nom']} ({foiz(q[0]['kuch'])})",
        f"Kirish mumkin: {len(ochiq)} / {len(q)} bozor", "O'lchov: 3, 6 va 12 oylik daromad o'rtachasi")
    return q, float(k[d.PUL])


def reja(c, v, kun):
    if v == "SPY":
        return [{"tiker": "SPY", "nom": d.BOZORLAR["SPY"], "ulush": 1.0}]
    w = d.ulushlar(c, v, kunlar=[kun])[kun]
    nom = [*d.BOZORLAR.values(), "Pul"]
    return [{"tiker": d.TIKERLAR[j], "nom": nom[j], "ulush": round(float(w[j]), 4)}
            for j in np.argsort(-w) if w[j] > 0.001]


def strategiya(c):
    rejalar = {v: reja(c, v, len(c) - 1) for v in DEMO}
    matn = [f"{DEMO[v]}: " + ", ".join(f"{x['nom']} {x['ulush']:.0%}" for x in rejalar[v]) for v in ("C", "F")]
    yoz("Strategiya", "faol", "Bugungi narx bo'yicha 2 ta reja tuzildi", *matn, "Haqiqiy qaror oyning oxirgi savdo kuni olinadi")
    return rejalar


def sinov():
    n = [json.loads((BU / f).read_text()) for f in ("natija.json", "natija2.json")]
    otgan = sum(x["xulosa"] == "o'tdi" for x in n)
    yoz("Sinov", "faol" if otgan else "ogoh", f"{otgan} / {len(n)} urinish sinovdan o'tdi",
        *[f"{i}-urinish: {sum(x['shart'].values())} / {len(x['shart'])} shart bajarildi, {x['xulosa']}" for i, x in enumerate(n, 1)],
        "Sinovdan o'tmaguncha haqiqiy pul yopiq")
    return n, otgan


def savdo(o, c):
    hisob, boshlandi = [], c.index[-1] >= pd.Timestamp(DEMO_BOSH)
    for v, nom in DEMO.items():
        h = {"kod": v, "nom": nom, "pul": DEMO_PUL, "savdolar": 0, "toxtagan": None, "chiziq": []}
        if boshlandi:
            m = {0: np.eye(d.N + 1)[d.TIKERLAR.index("SPY")]} if v == "SPY" else d.ulushlar(c, v)
            s, n, kun = d.himoyali(o, c, m, DEMO_BOSH, c.index[-1], 9.0 if v == "SPY" else TOXTATISH)
            h |= {"pul": round(float(s.iloc[-1]) * DEMO_PUL, 2), "savdolar": n,
                  "pasayish": round(float((s / np.maximum(s.cummax(), 1.0) - 1).iloc[-1]), 4),
                  "toxtagan": kun and f"{kun:%d.%m.%Y}",
                  "chiziq": [[f"{i:%Y-%m-%d}", round(float(x) * DEMO_PUL)] for i, x in s.items()]}
        hisob.append(h)
    if boshlandi:
        yoz("Savdo", "faol", "Demo hisoblar yangilandi", *[f"{h['nom']}: ${h['pul']:,.0f}".replace(",", " ") for h in hisob])
    else:
        yoz("Savdo", "kutish", "Demo 4-yanvarda boshlanadi", "3 ta virtual hisob, har birida $" + f"{DEMO_PUL:,}".replace(",", " "),
            "Haqiqiy pul ulanmagan, buyurtma yuboradigan kod yo'q")
    return hisob, boshlandi


def xavf(c, rejalar, hisob):
    kunlik = c.pct_change().iloc[-60:]
    qator = []
    for v in ("C", "F"):
        w = pd.Series({x["tiker"] if x["nom"] != "Pul" else d.PUL: x["ulush"] for x in rejalar[v]})
        p = kunlik[w.index] @ w
        qator.append(f"{DEMO[v]}: " + ("hammasi pulda, bozor xavfi yo'q" if set(w.index) == {d.PUL} else
                     f"oxirgi 60 kundagi eng yomon kuni {foiz(float(p.min()))}"))
    toxtagan = [h["nom"] for h in hisob if h["toxtagan"]]
    yoz("Xavf", "xato" if toxtagan else "faol",
        "To'xtatildi: " + ", ".join(toxtagan) if toxtagan else "Chegaralar joyida",
        *qator, f"Hisob cho'qqidan {foiz(-TOXTATISH, 0)} tushsa, hammasi pulga o'tadi")


def main():
    o, c, yangi = malumot()
    reyting, pul_kuch = bozor(c)
    rejalar = strategiya(c)
    natijalar, otgan = sinov()
    hisob, boshlandi = savdo(o, c)
    xavf(c, rejalar, hisob)
    # Yopiq davr chizig'i (haftalik), natija fayllariga mosligini Auditor tekshiradi.
    bir = {0: np.eye(d.N + 1)[d.TIKERLAR.index("SPY")]}
    teng = {int(i): np.array([1 / d.N] * d.N + [0.0]) for i in d.oy_oxiri(c.index)}
    ch = pd.DataFrame({n: d.hisobla(o, c, m, "2019-01-01", "2026-12-30")[0] for n, m in
                       {"SPY": bir, "C": d.ulushlar(c, "C"), "T": teng, "F": d.ulushlar(c, "F")}.items()})
    ch = pd.concat([ch.iloc[:1], ch.iloc[4::5], ch.iloc[-1:]])
    ch = ch[~ch.index.duplicated()]

    try:
        audit = auditor.tekshir(BU / "narx", c.index[-1].date(), DEMO_SHART, rejalar, hisob, boshlandi,
                               {v: float(ch[v].iloc[-1]) for v in DEMO})
    except Exception as x:  # tekshira olmagan auditor "hammasi joyida" demasligi kerak
        audit = ("xato", "Tekshiruv bajarilmadi", [f"{type(x).__name__}: {x}"])
    yoz("Auditor", audit[0], audit[1], *audit[2])
    buzuq = audit[0] == "xato"
    yoz("Direktor", "xato" if not yangi or buzuq else "ogoh" if not otgan else "faol",
        "Auditor xato topdi, natijaga ishonmang" if buzuq else "Ma'lumot eskirgan, savdo yo'q" if not yangi else "Haqiqiy pul yopiq, faqat demo" if not otgan else "Demo davom etadi",
        "Sabab: strategiya tarixiy sinovdan o'tmadi" if not otgan else "Strategiya sinovdan o'tgan",
        "Demo yurmoqda" if boshlandi else "Demo 4-yanvarda ochiladi")

    q = lambda n, k: {x: round(n["yopiq"][k][x], 6) for x in ("yillik", "sharpe", "pasayish", "savdolar", "yakun")}
    holat = {
        "vaqt": dt.datetime.now(TOSHKENT).strftime("%d.%m.%Y %H:%M"), "narx_kuni": f"{c.index[-1]:%d.%m.%Y}",
        "agentlar": agentlar, "jurnal": jurnal, "reyting": reyting, "pul_kuch": round(pul_kuch, 4),
        "rejalar": rejalar, "hisob": hisob, "demo_boshlandi": boshlandi,
        "sinov": {"jadval": {"SPY": q(natijalar[0], "SPY ushlash"), "C": q(natijalar[0], "C"),
                             "T": q(natijalar[0], "9 bozor teng"), "F": q(natijalar[1], "F")},
                  "shartlar": [n["shart"] for n in natijalar],
                  "kunlar": [f"{i:%Y-%m-%d}" for i in ch.index],
                  "chiziq": {n: [round(x * DEMO_PUL) for x in ch[n]] for n in ch}},
    }
    (BU / "holat.json").write_text(json.dumps(holat, ensure_ascii=False, separators=(",", ":")))
    sahifa = (BU / "ofis" / "shablon.html")
    if sahifa.exists():
        ichki = json.dumps(holat, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
        (BU / "ofis" / "index.html").write_text(sahifa.read_text().replace("/*HOLAT*/null", ichki))
    for a, x in agentlar.items():
        print(f"{x['holat']:7} {a:11} {x['qisqa']}\n" + "\n".join(f"{'':20}{y}" for y in x["tafsilot"]))


if __name__ == "__main__":
    main()
