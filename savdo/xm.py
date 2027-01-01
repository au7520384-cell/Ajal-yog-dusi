"""«Kunlik» usul (3-urinish): har kuni 8 bozorni tekshiradi, shart bo'lsa Buy/Sell, stop va hajmni hisoblaydi.
Haqiqiy buyurtma yubormaydi. Qoidalar: QOIDALAR.md, 3-urinish."""
import json
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd

# tiker: nom, guruh, XM dagi nomi, taxminiy narx manbasi, teskarimi, Micro hisobda 1 lot (Contract size, XM da tekshirish kerak)
BOZOR = {
    "GLD": ("Oltin", "metall", "GOLD", "GC=F", False, 1),
    "SLV": ("Kumush", "metall", "SILVER", "SI=F", False, 50),
    "USO": ("Neft", "neft", "OILCash", "CL=F", False, 100),
    "FXE": ("Yevro", "yevropa", "EURUSD", "EURUSD=X", False, 1000),
    "FXB": ("Funt", "yevropa", "GBPUSD", "GBPUSD=X", False, 1000),
    "FXY": ("Iyena", "iyena", "USDJPY", "JPY=X", True, 1000),
    "SPY": ("S&P 500", "indeks", "US500Cash", "^GSPC", False, 1),
    "QQQ": ("Nasdaq 100", "indeks", "US100Cash", "^NDX", False, 1),
}
TIK = list(BOZOR)
GURUH = [b[1] for b in BOZOR.values()]
KIRISH, CHIQISH, TREND, ATR_KUN, KUCH_KUN = 20, 10, 200, 20, 63
STOP_ATR, XAVF, ENG_KATTA, ENG_KOP = 2.0, 0.01, 1.5, 4
XARAJAT, SVOP = 0.0005, 0.05
TENG = 1e-6  # narx chegaraga aynan teng bo'lsa «baland» emas; Yahoo yaxlitlashi buni o'zgartirmasligi uchun


def oqi(papka, kunlar):
    """O, H, L, C jadvallari (dividend va split hisobga olingan), berilgan kunlar bo'yicha."""
    j = {k: {} for k in "ohlc"}
    for t in TIK:
        r = json.loads((Path(papka) / f"{t}.json").read_text())["chart"]["result"][0]
        q = r["indicators"]["quote"][0]
        kun = pd.to_datetime(r["timestamp"], unit="s", utc=True).tz_convert("America/New_York").normalize().tz_localize(None)
        x = pd.DataFrame({"o": q["open"], "h": q["high"], "l": q["low"], "c": q["close"],
                          "a": r["indicators"]["adjclose"][0]["adjclose"]}, index=kun)
        x = x[~x.index.duplicated(keep="last")].dropna()
        k = x.a / x.c
        j["o"][t], j["c"][t] = x.o * k, x.a
        j["h"][t], j["l"][t] = x[["o", "h", "c"]].max(axis=1) * k, x[["o", "l", "c"]].min(axis=1) * k
    return tuple(pd.DataFrame(j[k]).reindex(kunlar)[TIK] for k in "ohlc")


def belgilar(O, H, L, C):
    """Har kun yopilganda ma'lum bo'lgan narsalar: kirish belgisi (+1 / -1 / 0), chiqish chegaralari, ATR foizi, kuch."""
    oldin = C.shift(1)
    tr = np.maximum(H, oldin) - np.minimum(L, oldin)
    atr = tr.rolling(ATR_KUN).mean() / C
    orta = C.rolling(TREND).mean()
    tepa, tub = H.shift(1).rolling(KIRISH).max(), L.shift(1).rolling(KIRISH).min()
    belgi = ((C > tepa * (1 + TENG)) & (C > orta)).astype(int) - ((C < tub * (1 - TENG)) & (C < orta)).astype(int)
    return {"belgi": belgi, "atr": atr, "orta": orta, "tepa": tepa, "tub": tub,
            "past10": L.shift(1).rolling(CHIQISH).min() * (1 - TENG), "yuqori10": H.shift(1).rolling(CHIQISH).max() * (1 + TENG),
            "kuch": (C / C.shift(KUCH_KUN) - 1).abs() / atr}


def yurgiz(narx, b, bosh, oxir, belgi=None, xarajat=XARAJAT, svop=SVOP, toxtatish=None, muddat=None):
    """$1 dan boshlab kunma-kun hisob. Qaror yopilishda, savdo keyingi ochilishda.
    muddat berilsa: foyda maqsadi stop bilan bir xil masofada va shuncha kundan keyin yopiladi.
    Qaytaradi: kapital chizig'i, tugagan savdolar, ochiq savdolar, ertangi buyruqlar, to'xtagan kun."""
    kunlar = narx[3].index
    i0, i1 = kunlar.searchsorted(pd.Timestamp(bosh)), kunlar.searchsorted(pd.Timestamp(oxir), "right")
    O, H, L, C = (x.to_numpy().tolist() for x in narx)
    S = (b["belgi"].to_numpy() if belgi is None else belgi).tolist()
    A, P, Y, K = (b[k].to_numpy().tolist() for k in ("atr", "past10", "yuqori10", "kuch"))
    tungi = [0, *np.diff(kunlar.to_numpy()).astype("timedelta64[D]").astype(int).tolist()]
    naqd, ochiq, savdolar, chiziq, choqqi, toxtadi = 1.0, {}, [], [], 1.0, None

    def yop(j, narxi, i, sabab):
        nonlocal naqd
        p = ochiq.pop(j)
        naqd += p["dona"] * narxi - abs(p["dona"]) * narxi * xarajat
        foyda = p["dona"] * (narxi - p["kirish"]) - abs(p["dona"]) * (narxi + p["kirish"]) * xarajat - p["svop"]
        savdolar.append({"tiker": TIK[j], "yon": p["yon"], "kirdi": p["kun"], "chiqdi": kunlar[i], "kirish": p["kirish"],
                         "chiqish": narxi, "foyda": foyda, "hisob": p["hisob"], "sabab": sabab})

    def qaror(i, kapital):
        """i-kun yopilgandagi buyruqlar: (yopiladiganlar, ochiladiganlar [(j, yon, ulush)])."""
        chiq = [j for j, p in ochiq.items() if (i - p["i"] + 1 >= muddat if muddat else
                                                    C[i][j] < P[i][j] if p["yon"] > 0 else C[i][j] > Y[i][j])]
        band, joy, kir = {GURUH[j] for j in ochiq}, ENG_KOP - len(ochiq), []
        for j in sorted((j for j in range(len(TIK)) if S[i][j] and j not in ochiq and K[i][j] == K[i][j]), key=lambda j: -K[i][j]):
            if joy and GURUH[j] not in band:
                kir.append((j, S[i][j], min(XAVF / (STOP_ATR * A[i][j]), ENG_KATTA) * kapital, STOP_ATR * A[i][j]))
                band.add(GURUH[j])
                joy -= 1
        return chiq, kir

    chiq, kir = qaror(i0 - 1, 1.0) if i0 else ([], [])
    for i in range(i0, i1):
        for j, p in ochiq.items():  # tunab qolgan savdo uchun svop
            haq = abs(p["dona"]) * C[i - 1][j] * svop / 365 * tungi[i]
            naqd -= haq
            p["svop"] += haq
        for j in chiq:
            yop(j, O[i][j], i, "chiqish")
        for j, yon, qiymat, masofa in kir:
            dona = yon * qiymat / O[i][j]
            naqd -= dona * O[i][j] + qiymat * xarajat
            ochiq[j] = {"yon": yon, "dona": dona, "kirish": O[i][j], "stop": O[i][j] * (1 - yon * masofa), "kun": kunlar[i], "i": i,
                        "maqsad": O[i][j] * (1 + yon * masofa),
                        "svop": 0.0, "hisob": qiymat, "masofa": masofa}
        for j, p in list(ochiq.items()):
            if p["yon"] > 0 and L[i][j] <= p["stop"]:
                yop(j, min(O[i][j], p["stop"]), i, "stop")
            elif p["yon"] < 0 and H[i][j] >= p["stop"]:
                yop(j, max(O[i][j], p["stop"]), i, "stop")
            elif muddat and (H[i][j] >= p["maqsad"] if p["yon"] > 0 else L[i][j] <= p["maqsad"]):
                yop(j, p["maqsad"], i, "maqsad")
        kapital = naqd + sum(p["dona"] * C[i][j] for j, p in ochiq.items())
        chiziq.append(kapital)
        choqqi = max(choqqi, kapital)
        if toxtatish and not toxtadi and kapital / choqqi - 1 <= -toxtatish:
            toxtadi = kunlar[i]
        chiq, kir = (list(ochiq), []) if toxtadi else qaror(i, kapital)
    return {"chiziq": pd.Series(chiziq, index=kunlar[i0:i1]), "savdolar": savdolar, "toxtagan": toxtadi,
            "ochiq": [{"tiker": TIK[j], **p} for j, p in ochiq.items()], "chiq": [TIK[j] for j in chiq],
            "kir": [{"tiker": TIK[j], "yon": y, "qiymat": q, "masofa": m} for j, y, q, m in kir]}


def narx_ol():
    """XM narxiga yaqin joriy narxlar (indeks, fyuchers va valyuta). Topilmagani tushib qoladi, xabar foizda chiqadi."""
    natija = {}
    for t, b in BOZOR.items():
        try:
            so = urllib.request.Request(f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(b[3], safe='=')}?range=1mo&interval=1d",
                                        headers={"User-Agent": "Mozilla/5.0"})
            natija[t] = float(json.load(urllib.request.urlopen(so, timeout=20))["chart"]["result"][0]["meta"]["regularMarketPrice"])
        except Exception:
            pass
    return natija


def buyruq(k, kapital, narx):
    """Signalni XM tiliga o'giradi: nom, Buy/Sell, stop masofasi, Micro lot (pastga yaxlitlanadi)."""
    nom, _, xm, _, teskari, lot1 = BOZOR[k["tiker"]]
    p, qiymat = narx.get(k["tiker"]), k["qiymat"] * kapital
    x = {"tiker": k["tiker"], "nom": nom, "xm": xm, "yon": "Buy" if (k["yon"] > 0) != teskari else "Sell",
         "masofa": round(k["masofa"], 5), "xavf": round(qiymat * k["masofa"], 2), "contract": lot1}
    if p:
        x |= {"narx": p, "stop": p * k["masofa"], "lot": int(qiymat / (lot1 if teskari else lot1 * p) * 10 + 1e-9) / 10}
    return x
