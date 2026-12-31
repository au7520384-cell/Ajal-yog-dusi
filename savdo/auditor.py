"""Auditor: dvigatel.py ni ishlatmasdan, xom narxdan hammasini boshqa usulda (kunma-kun daftar) qayta hisoblaydi.
Topgan farqini aytadi, lekin hech narsani o'zi tuzatmaydi. Muhrni qayta qo'yish: python3 auditor.py muhrla"""
import datetime as dt
import hashlib
import json
import statistics as st
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

BU = Path(__file__).parent
NOMLAR = ["GLD", "SLV", "USO", "FXE", "FXB", "FXY", "SPY", "QQQ", "TLT"]
KRIPTO = {"BTC", "ETH", "IBIT", "FBTC", "ETHA", "BITO", "GBTC"}
MUHR_KUNI = dt.date(2026, 12, 30)


def xom(papka, oxirgi):
    """{tiker: {kun: (ochilish, yopilish, xom yopilish)}} va hamma bozorda bor kunlar."""
    t = {}
    for n in [*NOMLAR, "BIL"]:
        r = json.loads((Path(papka) / f"{n}.json").read_text())["chart"]["result"][0]
        q, adj = r["indicators"]["quote"][0], r["indicators"]["adjclose"][0]["adjclose"]
        t[n] = {}
        for s, o, c, a in zip(r["timestamp"], q["open"], q["close"], adj):
            if o and c and a:
                t[n][dt.datetime.fromtimestamp(s, ZoneInfo("America/New_York")).date()] = (o * a / c, a, c)
    return t, [k for k in sorted(set.intersection(*map(set, t.values()))) if k <= oxirgi]


def qaror(t, kunlar, i, usul):
    """i-kun yopilgandagi ulushlar. Faqat kunlar[:i + 1] o'qiladi, kelajakka qaralmaydi."""
    def narx(n, j):
        return t[n][kunlar[j]][1]

    def kuch(n):
        return sum(narx(n, i) / narx(n, i - m) - 1 for m in (63, 126, 252)) / 3

    def kunlik(n):
        return [narx(n, j) / narx(n, j - 1) - 1 for j in range(i - 59, i + 1)]

    pul = kuch("BIL")
    nomzod = [n for n in NOMLAR if kuch(n) > pul and narx(n, i) > sum(narx(n, j) for j in range(i - 199, i + 1)) / 200]
    if usul == "C":
        w = {n: 0.5 for n in sorted(nomzod, key=kuch, reverse=True)[:2]}
    else:
        teb = {n: st.stdev(kunlik(n)) for n in nomzod}
        top = sorted(nomzod, key=lambda n: kuch(n) / teb[n], reverse=True)[:4]
        w = {n: (1 / teb[n]) / sum(1 / teb[m] for m in top) * len(top) / 4 for n in top}
    if w:
        qator = {n: kunlik(n) for n in w}
        p = st.stdev([sum(w[n] * qator[n][j] for n in w) for j in range(60)]) * 252 ** 0.5
        w = {n: x * min(1, 0.10 / p) for n, x in w.items()}
    return w | {"BIL": 1 - sum(w.values())}


def daftar(t, kunlar, usul, bosh, oxir, toxtatish=None):
    """$1 bilan boshlab, kunma-kun: ochilishda savdo, yopilishda baho. Yakuniy pulni qaytaradi."""
    b = next(i for i, k in enumerate(kunlar) if k >= bosh)
    oy_oxiri = {i for i in range(252, len(kunlar) - 1) if kunlar[i].month != kunlar[i + 1].month}
    oldin = [i for i in oy_oxiri if i < b]
    if usul == "SPY":
        buyruq = {"SPY": 1.0}
    else:
        buyruq = qaror(t, kunlar, max(oldin), usul) if oldin else {"BIL": 1.0}
    dona, qiymat, choqqi, yopildi = None, 1.0, 1.0, False
    for i in range(b, len(kunlar)):
        if kunlar[i] > oxir:
            break
        if buyruq:
            bor = {n: x * t[n][kunlar[i]][0] for n, x in (dona or {}).items()}
            jami = sum(bor.values()) if dona else 1.0
            aylanma = sum(abs(buyruq.get(n, 0) * jami - bor.get(n, 0)) for n in {*buyruq, *bor})
            dona = {n: x * (jami - aylanma * 0.0005) / t[n][kunlar[i]][0] for n, x in buyruq.items()}
            buyruq = None
        qiymat = sum(x * t[n][kunlar[i]][1] for n, x in dona.items())
        choqqi = max(choqqi, qiymat)
        if yopildi:
            continue
        if toxtatish and usul != "SPY" and qiymat / choqqi - 1 <= -toxtatish:
            buyruq, yopildi = {"BIL": 1.0}, True
        elif i in oy_oxiri and usul != "SPY":
            buyruq = qaror(t, kunlar, i, usul)
    return qiymat


def izlar():
    return {f: hashlib.sha256((BU / f).read_bytes()).hexdigest() for f in ("QOIDALAR.md", "dvigatel.py", "natija.json", "natija2.json")}


def tekshir(papka, oxirgi, demo, rejalar, hisob, boshlandi, yakun):
    """(holat, qisqa xulosa, tafsilotlar). demo = {bosh, pul, toxtatish}; rejalar, hisob va
    yakun (grafikdagi yopiq davr oxiri) kunlik.py dan keladi va shu yerda tekshiriladi."""
    muhr = json.loads((BU / "muhr.json").read_text())
    t, kunlar = xom(papka, oxirgi)
    xato, ogoh, tafsilot = [], [], []

    def band(nom, muammo, yaxshi, royxat=xato):
        tafsilot.append(f"{nom}: {muammo or yaxshi}")
        if muammo:
            royxat.append(nom)

    farq = []
    for usul, fayl, kalit in (("C", "natija.json", "C"), ("F", "natija2.json", "F"), ("SPY", "natija.json", "SPY ushlash")):
        aytilgan = json.loads((BU / fayl).read_text())["yopiq"][kalit]["yakun"] * 1e4
        ozim = daftar(t, kunlar, usul, dt.date(2019, 1, 1), MUHR_KUNI) * 1e4
        farq += [abs(ozim - aytilgan), abs(ozim - yakun[usul] * 1e4)]
    band("Tarixiy sinov", max(farq) > 50 and f"farq ${max(farq):.0f}", f"qayta hisoblandi, mos (farq ${max(farq):.2f})")

    farq = [max(abs(qaror(t, kunlar, len(kunlar) - 1, u).get(n, 0) - {x["tiker"]: x["ulush"] for x in rejalar[u]}.get(n, 0))
                for n in [*NOMLAR, "BIL"]) for u in ("C", "F")]
    yomon = [u for u, r in rejalar.items() if abs(sum(x["ulush"] for x in r) - 1) > 0.005 or any(x["ulush"] < 0 for x in r)]
    begona = {x["tiker"] for r in rejalar.values() for x in r} - {*NOMLAR, "BIL"} or KRIPTO & {*NOMLAR}
    band("Bugungi reja", (max(farq) > 0.002 and "ulushlar mos emas") or (yomon and "ulushlar 100% emas") or (begona and "begona bozor bor"),
         "mos, qarz yo'q, kripto yo'q")

    if boshlandi:
        farq = [abs(daftar(t, kunlar, h["kod"], dt.date.fromisoformat(demo["bosh"]), oxirgi, demo["toxtatish"]) * demo["pul"] - h["pul"]) for h in hisob]
        band("Demo hisoblar", max(farq) > 1 and f"farq ${max(farq):.2f}", f"qayta hisoblandi, mos (farq ${max(farq):.2f})")
    else:
        band("Demo hisoblar", any(h["pul"] != demo["pul"] for h in hisob) and "boshlanmasdan o'zgargan", "hali boshlanmagan")

    ozgargan = [f for f, x in izlar().items() if x != muhr["fayllar"][f]] + (["demo shartlari"] if demo != muhr["demo"] else [])
    band("Qoidalar muhri", ozgargan and "o'zgargan: " + ", ".join(ozgargan), "buzilmagan")
    siljigan = [n for n, x in muhr["narx"].items() if abs(t[n][MUHR_KUNI][2] / x - 1) > 0.001]
    band("Narx tarixi", siljigan and "o'zgargan: " + ", ".join(siljigan), "o'zgarmagan", ogoh)

    if xato:
        return "xato", "Xato topildi: " + ", ".join(xato), tafsilot
    if ogoh:
        return "ogoh", "Ko'rib chiqish kerak: " + ", ".join(ogoh), tafsilot
    return "faol", f"{len(tafsilot)} ta tekshiruv, xato topilmadi", tafsilot


if __name__ == "__main__" and sys.argv[1:] == ["muhrla"]:
    import kunlik
    t, _ = xom(BU / "narx", MUHR_KUNI)
    (BU / "muhr.json").write_text(json.dumps({
        "kun": f"{dt.date.today()}", "fayllar": izlar(), "demo": kunlik.DEMO_SHART,
        "narx": {n: round(t[n][MUHR_KUNI][2], 4) for n in t}}, indent=1))
    print("muhr qo'yildi")
