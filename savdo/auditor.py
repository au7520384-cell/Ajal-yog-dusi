"""Auditor: dvigatel.py ni ishlatmasdan, xom narxdan hammasini boshqa usulda (kunma-kun daftar) qayta hisoblaydi.
Topgan farqini aytadi, lekin hech narsani o'zi tuzatmaydi. Muhrni qayta qo'yish: python3 auditor.py muhrla"""
import datetime as dt
import hashlib
import json
import statistics as st
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np

BU = Path(__file__).parent
NOMLAR = ["GLD", "SLV", "USO", "FXE", "FXB", "FXY", "SPY", "QQQ", "TLT"]
KUNLIK = {"GLD": "metall", "SLV": "metall", "USO": "neft", "FXE": "yevropa", "FXB": "yevropa", "FXY": "iyena", "SPY": "indeks", "QQQ": "indeks"}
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


def xom4(papka, kunlar):
    """{tiker: [(ochilish, yuqori, past, yopilish), ...]} kunlar tartibida."""
    v = {}
    for n in KUNLIK:
        r = json.loads((Path(papka) / f"{n}.json").read_text())["chart"]["result"][0]
        q, adj = r["indicators"]["quote"][0], r["indicators"]["adjclose"][0]["adjclose"]
        k = {}
        for s, o, h, l, c, a in zip(r["timestamp"], q["open"], q["high"], q["low"], q["close"], adj):
            if None not in (o, h, l, c, a):
                k[dt.datetime.fromtimestamp(s, ZoneInfo("America/New_York")).date()] = tuple(x * a / c for x in (o, max(o, h, c), min(o, l, c), c))
        v[n] = [k[x] for x in kunlar]
    return v


def ishonch_qayta(v, kunlar):
    """Ehtimollarni ishonch.py siz qayta hisoblaydi: {(kun o'rni, tiker): (Buy, Sell)} va {(kun, tiker): ATR}."""
    nomlar, X, y, kim, atrlar, yillar = list(KUNLIK), [], [], [], {}, [k.year for k in kunlar]
    for j, n in enumerate(nomlar):
        q = v[n]
        c = [x[3] for x in q]
        tr = [0.0] + [(max(q[i][1], c[i - 1]) - min(q[i][2], c[i - 1])) / c[i] for i in range(1, len(q))]
        for i in range(252, len(q)):
            atr = sum(tr[i - 19:i + 1]) / 20
            atrlar[i, n] = atr
            yuq, pas = max(x[1] for x in q[i - 19:i + 1]), min(x[2] for x in q[i - 19:i + 1])
            harakat = [(c[i] / (sum(c[i - 199:i + 1]) / 200) - 1) / atr / 14, (c[i] / c[i - 63] - 1) / atr / 8,
                       (c[i] / c[i - 252] - 1) / atr / 16, (c[i] / c[i - 5] - 1) / atr / 2, 2 * (c[i] - pas) / (yuq - pas) - 1]
            teb = atr / (sum(tr[i - 99:i + 1]) / 100) - 1
            for yon in (1, -1):
                ozi = [0.0] * 16
                ozi[j + 8 * (yon < 0)] = 1.0
                X.append([yon * x for x in harakat] + [teb, yon * teb] + ozi)
                foyda = tugadi = None
                if i + 1 < len(q):
                    e = q[i + 1][0]
                    stop, maqsad = e * (1 - yon * 2 * atr), e * (1 + yon * 2 * atr)
                    for k in range(i + 1, min(i + 22, len(q))):
                        o, h, l, _ = q[k]
                        if k == i + 21:
                            x = o
                        elif (l <= stop) if yon == 1 else (h >= stop):
                            x = min(o, stop) if yon == 1 else max(o, stop)
                        elif (h >= maqsad) if yon == 1 else (l <= maqsad):
                            x = maqsad
                        else:
                            continue
                        foyda, tugadi = yon * (x / e - 1) - 0.0005 * (1 + x / e) - 0.05 / 365 * (kunlar[k] - kunlar[i + 1]).days, k
                        break
                y.append(foyda)
                kim.append((i, n, yon, tugadi))
    X, natija = np.array(X), {}
    kun_i, tug = np.array([k[0] for k in kim]), np.array([10**9 if k[3] is None else k[3] for k in kim])
    yutdi = np.array([bool(f and f > 0) for f in y], float)
    for yil in range(2012, yillar[-1] + 1):
        bosh = yillar.index(yil)
        oqish, soro = tug < bosh, np.array([yillar[i] == yil for i in range(len(kunlar))])[kun_i]
        m, s = X[oqish, :7].mean(0), X[oqish, :7].std(0)
        Z = np.hstack([np.clip((X[:, :7] - m) / s, -3, 3), X[:, 7:]])
        A, w = Z[oqish], np.zeros(X.shape[1])
        for _ in range(12):  # vaznli eng kichik kvadratlar shaklida
            f = A @ w
            q = 1 / (1 + np.exp(-f))
            r = q * (1 - q)
            w = np.linalg.solve(A.T @ (A * r[:, None]) / 20 + 4 * np.eye(len(w)), A.T @ (r * f + yutdi[oqish] - q) / 20)
        for k, x in zip(np.flatnonzero(soro), 1 / (1 + np.exp(-Z[soro] @ w))):
            i, n, yon, _ = kim[k]
            natija.setdefault((i, n), {})[yon] = float(x)
    return natija, atrlar


def ishonch_daftar(v, kunlar, P, atrlar, bosh, oxir, toxtatish=None, chegara=0.5):
    """4- va 5-urinish hisobini xm.py siz, savdo-savdo foyda daftari bilan yuritadi: (pul, yopiladiganlar, ochiladiganlar)."""
    def tanla(i, pul):
        chiq = [n for n, p in ochiq.items() if i - p["i"] >= 19]
        nomzod = sorted(((max(e.values()), n, max(e, key=e.get)) for n in KUNLIK if n not in ochiq and (e := P.get((i, n)))), reverse=True)
        kir, band = {}, {KUNLIK[n] for n in ochiq}
        for ishonch, n, yon in nomzod:
            if ishonch >= chegara and KUNLIK[n] not in band and len(band) < 4:
                band.add(KUNLIK[n])
                kir[n] = {"yon": yon, "qiymat": pul * min(0.01 / (2 * atrlar[i, n]), 1.5), "masofa": 2 * atrlar[i, n]}
        return chiq, kir

    ochiq, tugagan, pul, choqqi, yopildi = {}, 0.0, 1.0, 1.0, False
    b = next((i for i, k in enumerate(kunlar) if k >= bosh), len(kunlar))
    chiq, kir = tanla(b - 1, 1.0)
    foyda = lambda p, x: p["yon"] * p["qiymat"] * (x / p["kirish"] - 1) - p["qiymat"] * 0.0005 - p["svop"]
    for i in range(b, len(kunlar)):
        if kunlar[i] > oxir:
            break
        for n, p in ochiq.items():
            p["svop"] += p["qiymat"] / p["kirish"] * v[n][i - 1][3] * 0.05 / 365 * (kunlar[i] - kunlar[i - 1]).days
        sotuv = {n: v[n][i][0] for n in chiq}
        for n, p in kir.items():
            x = v[n][i][0]
            ochiq[n] = p | {"kirish": x, "i": i, "svop": 0.0}
        for n, p in ochiq.items():
            (o, h, l, _), yon = v[n][i], p["yon"]
            stop, maqsad = p["kirish"] * (1 - yon * p["masofa"]), p["kirish"] * (1 + yon * p["masofa"])
            if n in sotuv:
                continue
            if (l <= stop) if yon == 1 else (h >= stop):
                sotuv[n] = min(o, stop) if yon == 1 else max(o, stop)
            elif (h >= maqsad) if yon == 1 else (l <= maqsad):
                sotuv[n] = maqsad
        for n, x in sotuv.items():
            p = ochiq.pop(n)
            tugagan += foyda(p, x) - p["qiymat"] * x / p["kirish"] * 0.0005
        pul = 1 + tugagan + sum(foyda(p, v[n][i][3]) for n, p in ochiq.items())
        choqqi = max(choqqi, pul)
        yopildi = yopildi or bool(toxtatish) and pul / choqqi - 1 <= -toxtatish
        chiq, kir = (list(ochiq), {}) if yopildi else tanla(i, pul)
    return pul, set(chiq), kir


def izlar():
    return {f: hashlib.sha256((BU / f).read_bytes()).hexdigest() for f in ("QOIDALAR.md", "dvigatel.py", "xm.py", "ishonch.py", "natija.json", "natija2.json", "natija3.json", "natija4.json", "natija5.json")}


def tekshir(papka, oxirgi, demo, rejalar, hisob, boshlandi, yakun, signal):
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
    v = xom4(papka, kunlar)
    P, atrlar = ishonch_qayta(v, kunlar)
    n4, n5 = (json.loads((BU / f"natija{i}.json").read_text()) for i in (4, 5))
    farq.append(abs(ishonch_daftar(v, kunlar, P, atrlar, dt.date(2012, 1, 3), MUHR_KUNI, chegara=0.65)[0] - n4["butun"]["yakun"]) * 1e4)
    ozim = ishonch_daftar(v, kunlar, P, atrlar, dt.date(2019, 1, 1), MUHR_KUNI)[0]
    farq.append(abs(ozim - yakun["I"]) * 1e4)
    # 5-urinishda ming savdo zanjiri bor: Yahoo dividend tuzatishini boshqacha yaxlitlasa bitta savdo o'zgarib, natija 6% gacha siljiydi
    farq.append(51 if abs(ozim / n5["ikkinchi"]["yakun"] - 1) > 0.15 or abs(n5["chiziq"][-1] - n5["ikkinchi"]["yakun"]) > 1e-4 else 0)
    band("Tarixiy sinov", max(farq) > 50 and f"farq ${max(farq):.0f}", f"qayta hisoblandi, mos (farq ${max(farq):.2f})")

    farq = [max(abs(qaror(t, kunlar, len(kunlar) - 1, u).get(n, 0) - {x["tiker"]: x["ulush"] for x in rejalar[u]}.get(n, 0))
                for n in [*NOMLAR, "BIL"]) for u in ("C", "F")]
    yomon = [u for u, r in rejalar.items() if abs(sum(x["ulush"] for x in r) - 1) > 0.005 or any(x["ulush"] < 0 for x in r)]
    begona = {x["tiker"] for r in rejalar.values() for x in r} - {*NOMLAR, "BIL"} or KRIPTO & {*NOMLAR}
    band("Bugungi reja", (max(farq) > 0.002 and "ulushlar mos emas") or (yomon and "ulushlar 100% emas") or (begona and "begona bozor bor"),
         "mos, qarz yo'q, kripto yo'q")

    ipul, chiq, kir = ishonch_daftar(v, kunlar, P, atrlar, dt.date.fromisoformat(demo["bosh"]), oxirgi, demo["toxtatish"])
    xm_yon = lambda n, yon: "Buy" if (yon == 1) != (n == "FXY") else "Sell"
    oxir = {n: P[len(kunlar) - 1, n] for n in KUNLIK}
    farq = max(abs(max(oxir[x["tiker"]].values()) - x["ishonch"]) for x in signal["kuzat"])
    teskari = [x["xm"] for x in signal["kuzat"] if abs(oxir[x["tiker"]][1] - oxir[x["tiker"]][-1]) > 0.002
               and x["yon"] != xm_yon(x["tiker"], max(oxir[x["tiker"]], key=oxir[x["tiker"]].get))]
    band("Ishonch foizi", (farq > 0.002 and f"farq {farq:.1%}") or (teskari and "tomon mos emas: " + ", ".join(teskari)) or
         (len(signal["kuzat"]) != len(KUNLIK) and "bozor yetishmaydi"), "8 bozorda qayta hisoblandi, mos")
    hajm = [abs(kir[x["tiker"]]["qiymat"] * kir[x["tiker"]]["masofa"] * demo["pul"] - x["xavf"]) for x in signal["kir"] if x["tiker"] in kir]
    band("Kunlik signal", ({(n, xm_yon(n, p["yon"])) for n, p in kir.items()} != {(x["tiker"], x["yon"]) for x in signal["kir"]} and "buyruqlar mos emas")
         or (chiq != {x["tiker"] for x in signal["ochiq"] if x["yopiladi"]} and "yopish mos emas") or (max(hajm, default=0) > 1 and "hajm mos emas"),
         f"qayta hisoblandi, mos ({len(kir)} ta yangi savdo)")

    if boshlandi:
        farq = [abs((ipul if h["kod"] == "I" else daftar(t, kunlar, h["kod"], dt.date.fromisoformat(demo["bosh"]), oxirgi, demo["toxtatish"])) * demo["pul"] - h["pul"]) for h in hisob]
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
