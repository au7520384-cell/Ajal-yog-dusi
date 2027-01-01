"""Kunlik ish: agentlar navbat bilan ishlaydi, Auditor ularni tekshiradi, Direktor xulosa qiladi, natija holat.json va ofis sahifasiga yoziladi.
Asosiy hisob «Treder 24/5» ni kuzatuv.py har soat yuritadi, bu yerda u faqat sahifaga chiqariladi. «Cheklovsiz» (kunlik) va ikki oylik usul taqqoslash uchun.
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
import ishonch
import kuzatuv
import treder as t
import ustoz
import xm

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


def minglik(x):
    return f"{x['yakun'] * DEMO_PUL:,.0f}".replace(",", "\u00a0")


def malumot():
    if "--yuklamasdan" not in sys.argv:
        d.yukla(BU / "narx")
    o, c = d.oqi(BU / "narx")
    bugun = dt.datetime.now(ZoneInfo("America/New_York"))
    if c.index[-1].date() == bugun.date() and bugun.hour < 17:  # tugamagan kun hisobga kirmaydi
        o, c = o.iloc[:-1], c.iloc[:-1]
    oxirgi = c.index[-1].date()
    # SPY darrov savdo qiladi: bugungi qatori bo'lsa, bozor ochilgan
    spy = json.loads((BU / "narx" / "SPY.json").read_text())["chart"]["result"][0]["timestamp"][-1]
    bor = dt.datetime.fromtimestamp(spy, ZoneInfo("America/New_York")).date() == bugun.date()
    soat = (bugun.hour, bugun.minute)
    kun = {"bugun": bugun.date(), "hozir": bor and (9, 30) <= soat < (16, 0),
           "yopiq": "--yuklamasdan" not in sys.argv and bugun.weekday() < 5 and (9, 30) <= soat < (16, 0) and not bor}
    eski = int(np.busday_count(oxirgi, bugun.date()))
    sakrash = c.iloc[-1] / c.iloc[-2] - 1
    katta = [d.BOZORLAR[t] for t in d.BOZORLAR if abs(sakrash[t]) > 0.1]
    holat = "xato" if eski > 3 else "ogoh" if katta else "faol"
    yoz("Ma'lumot", holat, f"{len(c.columns) - 1} bozorning narxi yangilandi",
        f"Oxirgi yopilgan kun: {oxirgi:%d.%m.%Y}", f"Tarix: {len(c):,} savdo kuni".replace(",", " "),
        "Keskin sakrash: " + (", ".join(katta) if katta else "yo'q"))
    return o, c, holat != "xato", kun


def signal(c, kun):
    """«Cheklovsiz» usuli: demo hisob, bugungi buyruqlar va 8 bozorning har birida Buy yoki Sell ishonchi."""
    n = xm.oqi(BU / "narx", c.index)
    b, _, _ = ishonch.belgilar(n)
    r = xm.yurgiz(n, b, DEMO_BOSH, c.index[-1], toxtatish=TOXTATISH, muddat=ishonch.MUDDAT)
    joriy = {} if "--yuklamasdan" in sys.argv else xm.narx_ol()
    bir = float(r["chiziq"].iloc[-1]) if len(r["chiziq"]) else 1.0
    C, P, tomon = n[3].iloc[-1], b["kuch"].iloc[-1], b["tomon"].iloc[-1]
    yon = lambda t, y: {"tiker": t, "nom": xm.BOZOR[t][0], "xm": xm.BOZOR[t][2], "yon": "Buy" if (y > 0) != xm.BOZOR[t][4] else "Sell"}
    # k["qiymat"] hisobning hozirgi puliga ko'paytirilgan bo'lib keladi
    kir = [xm.buyruq(k, DEMO_PUL, joriy) | {"ishonch": round(float(P[k["tiker"]]), 3)} for k in r["kir"]]
    ochiq = [yon(p["tiker"], p["yon"]) | {"kirdi": f"{p['kun']:%d.%m}", "yopiladi": p["tiker"] in r["chiq"], "foyda": round(DEMO_PUL * (
             p["dona"] * (C[p["tiker"]] - p["kirish"]) - abs(p["dona"]) * p["kirish"] * xm.XARAJAT - p["svop"]), 2)} for p in r["ochiq"]]
    tugadi = [yon(s["tiker"], s["yon"]) | {"sabab": s["sabab"], "foyda": round(s["foyda"] * DEMO_PUL, 2)}
              for s in r["savdolar"] if s["sabab"] != "chiqish" and s["chiqdi"] == c.index[-1]]
    kuzat = sorted((yon(t, tomon[t]) | {"ishonch": round(float(P[t]), 3)} for t in xm.TIK), key=lambda x: -x["ishonch"])
    ertaga = pd.Timestamp(np.busday_offset(c.index[-1].date(), 1))
    if kun["hozir"] or kun["yopiq"]:  # bozor ochilganda ishlasa: bugun, dam olish kuni bo'lsa keyingi ish kuni
        ertaga = pd.Timestamp(np.busday_offset(kun["bugun"], 0 if kun["hozir"] else 1))
    kuni = max(ertaga, pd.Timestamp(DEMO_BOSH))
    vaqti = dt.datetime.combine(kuni.date(), dt.time(9, 35), ZoneInfo("America/New_York")).astimezone(TOSHKENT)
    return {"kir": kir, "ochiq": ochiq, "tugadi": tugadi, "kuzat": kuzat, "chegara": ishonch.CHEGARA, "muddat": ishonch.MUDDAT,
            "kirish_kuni": f"{kuni:%d.%m}", "dastlabki": bool(np.busday_count(ertaga.date(), kuni.date()) > 1),
            "soat": f"{vaqti:%H:%M}", "hozir": kun["hozir"] and kuni.date() == kun["bugun"], "yopiq": kun["yopiq"],
            "toxtash": round(DEMO_PUL * (1 - TOXTATISH)),
            "pul": round(bir * DEMO_PUL, 2)}, r


def bozor(c, sig):
    k, r = d.kuch(c).iloc[-1], d.ruxsat(c).iloc[-1]
    orta = (c / c.rolling(d.ORTACHA).mean() - 1).iloc[-1]
    q = [{"tiker": t, "nom": n, "kuch": round(float(k[t]), 4), "ortacha": round(float(orta[t]), 4),
          "ochiq": bool(r[t])} for t, n in d.BOZORLAR.items()]
    q.sort(key=lambda x: -x["kuch"])
    ochiq = [x["nom"] for x in q if x["ochiq"]]
    kz, yet = sig["kuzat"], [x for x in sig["kuzat"] if x["ishonch"] >= sig["chegara"]]
    yoz("Bozor", "faol" if yet else "kutish", f"{len(kz)} bozor tekshirildi, {len(yet)} tasida ishonch {sig['chegara']:.0%} dan past emas",
        "Eng yuqorisi: " + ", ".join(f"{x['yon']} {x['xm']} {x['ishonch']:.0%}" for x in kz[:3]),
        f"Oylik usul bo'yicha kirish mumkin: {len(ochiq)} / {len(q)}")
    return q, float(k[d.PUL])


def reja(c, v, kun):
    if v == "SPY":
        return [{"tiker": "SPY", "nom": d.BOZORLAR["SPY"], "ulush": 1.0}]
    w = d.ulushlar(c, v, kunlar=[kun])[kun]
    nom = [*d.BOZORLAR.values(), "Pul"]
    return [{"tiker": d.TIKERLAR[j], "nom": nom[j], "ulush": round(float(w[j]), 4)}
            for j in np.argsort(-w) if w[j] > 0.001]


def strategiya(c, sig):
    rejalar = {v: reja(c, v, len(c) - 1) for v in DEMO}
    matn = [f"{DEMO[v]}: " + ", ".join(f"{x['nom']} {x['ulush']:.0%}" for x in rejalar[v]) for v in ("C", "F")]
    yop = [x for x in sig["ochiq"] if x["yopiladi"]]
    qaror = [f"{x['yon']} {x['xm']}" for x in sig["kir"]] + [f"{x['xm']} yopiladi" for x in yop]
    yoz("Strategiya", "faol" if qaror else "kutish", "Bugungi qaror: " + ", ".join(qaror) if qaror else "Bugun kirilmaydi, kutamiz",
        f"Har savdo kuni eng yuqori ishonchlilari olinadi, {sig['chegara']:.0%} dan pasti olinmaydi", *[f"Oylik {x}" for x in matn])
    return rejalar


def sinov():
    n = [json.loads((BU / f).read_text()) for f in ("natija.json", "natija2.json", "natija3.json", "natija4.json", "natija5.json", "natija6.json", "natija7.json")]
    for x in n[5:]:
        x |= {"shart": x["shartlar"], "xulosa": "o'tdi" if x["otdi"] else "o'tmadi"}
    otgan = sum(x["xulosa"] == "o'tdi" for x in n)
    yoz("Sinov", "faol" if otgan else "ogoh", f"{otgan} / {len(n)} urinish sinovdan o'tdi",
        *[f"{i}-urinish: {sum(x['shart'].values())} / {len(x['shart'])} shart bajarildi, {x['xulosa']}" for i, x in enumerate(n, 1)],
        "Sinovdan o'tmaguncha haqiqiy pul yopiq")
    return n, otgan


def savdo(o, c, sig, r):
    boshlandi, s = c.index[-1] >= pd.Timestamp(DEMO_BOSH), r["chiziq"]
    hisob = [{"kod": "I", "nom": "Cheklovsiz", "pul": sig["pul"], "savdolar": len(r["savdolar"]) + len(r["ochiq"]),
              "toxtagan": r["toxtagan"] and f"{r['toxtagan']:%d.%m.%Y}",
              "chiziq": [[f"{i:%Y-%m-%d}", round(float(x) * DEMO_PUL)] for i, x in s.items()]}]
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
        yoz("Savdo", "kutish", "Demo 4-yanvarda boshlanadi", "4 ta virtual hisob, har birida $" + f"{DEMO_PUL:,}".replace(",", " "),
            "Haqiqiy pul ulanmagan, buyurtma yuboradigan kod yo'q")
    return hisob, boshlandi


def xavf(c, rejalar, hisob, sig):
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
        *[f"{x['yon']} {x['xm']}: stop {x['masofa']:.1%} uzoqda, ishlasa −${x['xavf']:.0f}" for x in sig["kir"]],
        f"Ochiq savdolar: {len(sig['ochiq'])} / {xm.ENG_KOP}, har birida xavf hisobning {xm.XAVF:.0%} i", *qator, f"Hisob cho'qqidan {foiz(-TOXTATISH, 0)} tushsa, hammasi pulga o'tadi")


def treder(n7):
    """24/5 hisobning hozirgi holati, yangiliklar va «Ustoz» natijasi. Soatlik narx kelmasa, sahifa usiz ham chiqadi."""
    hozir = pd.Timestamp.now(tz="UTC")
    q = {"xato": "", "tekshirilmadi": "", "yonalish": {}, "ochiq": [], "pul": DEMO_PUL, "savdolar": 0, "yutuq": 0, "vaqt": "", "xavf": kuzatuv.XAVF,
         "sinov": n7["sinov"], "boshlandi": hozir >= pd.Timestamp(kuzatuv.DEMO_BOSH, tz="UTC")}
    try:
        if "--yuklamasdan" not in sys.argv:
            t.yukla(kuzatuv.PAPKA)
            t.yukla(kuzatuv.PAPKA, "5m", "1mo")
        J, r, yon, _, _ = kuzatuv.hisobla(hozir)
        q["xato"] = auditor.treder_tekshir(kuzatuv.PAPKA, r, {x: (b[1], b[4], b[5]) for x, b in t.BOZOR.items()}, hozir - kuzatuv.KECHIKISH, kuzatuv.XAVF)
        q |= {"yonalish": yon, "vaqt": kuzatuv.mahalliy(J["vaqt"][-1] + J["uz"]), "savdolar": len(r["savdolar"]), "yutuq": sum(s["foyda"] > 0 for s in r["savdolar"]),
              "pul": round((float(r["chiziq"].iloc[-1]) if len(r["chiziq"]) else 1.0) * DEMO_PUL, 2), "toxtagan": r["toxtagan"] is not None,
              "ochiq": [{"yon": "Buy" if p["yon"] > 0 else "Sell", "xm": x, "kirish": kuzatuv.narx(p["kirish"]), "sl": kuzatuv.narx(p["stop"]),
                         "tp": kuzatuv.narx(p["tp2"] if p["qoldi"] < 1 else p["tp1"])} for x, p in r["ochiq"].items()]}
    except Exception as x:
        q["tekshirilmadi"] = f"{type(x).__name__}: {x}"[:160]
    ochiq = ", ".join(f"{x['yon']} {x['xm']}" for x in q["ochiq"])
    yoz("Kuzatuvchi", "xato" if q["xato"] else "ogoh" if q["tekshirilmadi"] else "faol" if ochiq else "kutish",
        "24/5 hisobda xato topildi" if q["xato"] else "Soatlik narx kelmadi" if q["tekshirilmadi"] else f"Ochiq: {ochiq}" if ochiq else "Bozorni har soat tekshiryapti, qulay payt kutilyapti",
        *([q["xato"] or q["tekshirilmadi"]] if q["xato"] or q["tekshirilmadi"] else []), "Dushanbadan jumagacha har soat, dam olish kunlari yopiq",
        "M5, M15, H1, H4 va D1 ko'riladi", "Signal Telegramga keladi: kirish, Stop Loss, TP1 va TP2")
    keyin = [(v, k) for v, k in t.voqealar() if v > hozir][:3]
    yoz("Yangilik", "ogoh" if keyin and keyin[0][0] - hozir < pd.Timedelta(hours=24) else "faol",
        f"Keyingi muhim yangilik: {kuzatuv.YANGILIK_NOMI[keyin[0][1]]}, {kuzatuv.mahalliy(keyin[0][0])}" if keyin else "Kalendar tugadi, yangilash kerak",
        *[f"{kuzatuv.mahalliy(v)}: {kuzatuv.YANGILIK_NOMI[k]}" for v, k in keyin[1:]],
        "Bulardan 2 soat oldin va 1 soat keyin yangi savdo ochilmaydi", "Har signaldan oldin o'sha bozor sarlavhalarini o'qiydi")
    natija = {u: {"nom": x["nom"], "oquv": x["oquv"], "sinov": n7["sinov"] if u == n7["tanlov"] else n7["boshqalar_2026"][u]} for u, x in n7["nomzodlar"].items()}
    yoz("Ustoz", "faol", "5 kuchli trederning usuli sinaldi, demoda " + ustoz.USULLAR[kuzatuv.USUL].split(":")[0] + " usuli yuradi",
        *[f"{x['nom'].split(':')[0]}: $10\u00a0000 dan ${minglik(x['oquv'])}, 2026 da ${minglik(x['sinov'])}" for x in natija.values()])
    return q | {"ustoz": natija}


def main():
    o, c, yangi, kun = malumot()
    sig, r = signal(c, kun)
    reyting, pul_kuch = bozor(c, sig)
    rejalar = strategiya(c, sig)
    natijalar, otgan = sinov()
    tr = treder(natijalar[6])
    hisob, boshlandi = savdo(o, c, sig, r)
    xavf(c, rejalar, hisob, sig)
    # Yopiq davr chizig'i (haftalik), natija fayllariga mosligini Auditor tekshiradi.
    bir = {0: np.eye(d.N + 1)[d.TIKERLAR.index("SPY")]}
    teng = {int(i): np.array([1 / d.N] * d.N + [0.0]) for i in d.oy_oxiri(c.index)}
    ch = pd.DataFrame({n: d.hisobla(o, c, m, "2019-01-01", "2026-12-30")[0] for n, m in
                       {"SPY": bir, "C": d.ulushlar(c, "C"), "T": teng, "F": d.ulushlar(c, "F")}.items()})
    n = xm.oqi(BU / "narx", c.index)
    yakun_i = float(xm.yurgiz(n, ishonch.belgilar(n)[0], "2019-01-01", "2026-12-30", muddat=ishonch.MUDDAT)["chiziq"].iloc[-1])
    ch["I"] = natijalar[4]["chiziq"]  # muhrlangan sinov chizig'i: Yahoo yaxlitlashi har kuni uni siljitmasligi uchun
    ch = pd.concat([ch.iloc[:1], ch.iloc[4::5], ch.iloc[-1:]])
    ch = ch[~ch.index.duplicated()]

    try:
        audit = auditor.tekshir(BU / "narx", c.index[-1].date(), DEMO_SHART, rejalar, hisob, boshlandi,
                               {"I": yakun_i} | {v: float(ch[v].iloc[-1]) for v in DEMO}, sig)
    except Exception as x:  # tekshira olmagan auditor "hammasi joyida" demasligi kerak
        audit = ("xato", "Tekshiruv bajarilmadi", [f"{type(x).__name__}: {x}"])
    if tr["xato"]:
        audit = ("xato", "24/5 hisobda xato topildi", [tr["xato"], *audit[2]])
    elif not tr["tekshirilmadi"]:
        audit = (audit[0], audit[1], [*audit[2], "24/5 hisob xom narxdan qayta hisoblandi, mos keldi"])
    yoz("Auditor", audit[0], audit[1], *audit[2])
    buzuq = audit[0] == "xato"
    yoz("Direktor", "xato" if not yangi or buzuq else "ogoh" if not otgan else "faol",
        "Auditor xato topdi, natijaga ishonmang" if buzuq else "Ma'lumot eskirgan, savdo yo'q" if not yangi else "Haqiqiy pul yopiq, faqat demo" if not otgan else "Demo davom etadi",
        "Sabab: birorta usul tarixiy sinovdan o'tmadi" if not otgan else "Strategiya sinovdan o'tgan",
        "Demo yurmoqda" if boshlandi else "Demo 4-yanvarda ochiladi")

    q = lambda n, k: {x: round(n["yopiq"][k][x], 6) for x in ("yillik", "sharpe", "pasayish", "savdolar", "yakun")}
    holat = {
        "vaqt": dt.datetime.now(TOSHKENT).strftime("%d.%m.%Y %H:%M"), "narx_kuni": f"{c.index[-1]:%d.%m.%Y}",
        "agentlar": agentlar, "jurnal": jurnal, "reyting": reyting, "pul_kuch": round(pul_kuch, 4),
        "rejalar": rejalar, "signal": sig, "treder": tr, "hisob": hisob, "demo_boshlandi": boshlandi,
        "sinov": {"jadval": {"SPY": q(natijalar[0], "SPY ushlash"), "C": q(natijalar[0], "C"),
                             "T": q(natijalar[0], "9 bozor teng"), "F": q(natijalar[1], "F"), "K": q(natijalar[2], "Kunlik"),
                             "I": q({"yopiq": natijalar[4]}, "ikkinchi"),
                             "J": {x: natijalar[3]["ikkinchi"].get(x, 0.0) for x in ("yillik", "pasayish", "savdolar", "yakun")}},
                  "ishonch": {x: natijalar[4]["butun"][x] for x in ("savdolar", "yutuq", "yakun", "pasayish")},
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
