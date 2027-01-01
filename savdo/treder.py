"""«Treder» usuli (6-urinish): bozorni har soat ko'radi, D1, H4 va H1 birga qaraladi, TP1 va TP2 bilan savdo qiladi.
Haqiqiy buyurtma yubormaydi. Qoidalar: QOIDALAR.md, 6-urinish."""
import json
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

# kalit: nom, guruh, XM nomi, Yahoo manbasi, 1 lot (Micro, XM da tekshirish kerak), taxminiy spred (narxda), teskari valyutami
BOZOR = {
    "GOLD": ("Oltin", "metall", "GC=F", 1, 0.45, False),
    "SILVER": ("Kumush", "metall", "SI=F", 50, 0.04, False),
    "OILCash": ("Neft", "neft", "CL=F", 100, 0.04, False),
    "EURUSD": ("Yevro", "yevropa", "EURUSD=X", 1000, 0.00018, False),
    "GBPUSD": ("Funt", "yevropa", "GBPUSD=X", 1000, 0.00022, False),
    "USDJPY": ("Iyena", "iyena", "JPY=X", 1000, 0.020, True),
    "US500Cash": ("S&P 500", "indeks", "ES=F", 1, 0.9, False),
    "US100Cash": ("Nasdaq 100", "indeks", "NQ=F", 1, 3.0, False),
}
NOM = list(BOZOR)
GURUH = [b[1] for b in BOZOR.values()]
SPRED = [b[4] for b in BOZOR.values()]
TESKARI = [b[5] for b in BOZOR.values()]
USULLAR = {"A": "Qaytish", "B": "Yorish", "C": "MACD", "D": "Oraliq", "E": "Kelishuv"}
VAQT = {"1h": ("1h", "4h", "24h"), "15m": ("15min", "1h", "4h"), "5m": ("5min", "15min", "1h")}
STOP_ATR, TP1, TP2, MUDDAT = 1.5, 1.0, 2.5, 120
XAVF, ENG_KATTA, ENG_KOP, KUNLIK = 0.01, 3.0, 4, 0.03
SIRPANISH, SVOP = 0.25, 0.05  # spredning choragi; yillik
YANGILIK = (pd.Timedelta(hours=2), pd.Timedelta(hours=1))
JUMA_KIRISH, JUMA_YOP = 18, 20  # UTC: shundan keyin kirilmaydi / hammasi yopiladi


def yukla(papka, oraliq="1h", muddat="730d", nomlar=NOM):
    papka = Path(papka)
    papka.mkdir(parents=True, exist_ok=True)

    def bir(n):
        u = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(BOZOR[n][2], safe='=')}?interval={oraliq}&range={muddat}"
        for urinish in range(3):
            try:
                x = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=40).read()
                if "timestamp" not in json.loads(x)["chart"]["result"][0]:
                    if oraliq == "1h":
                        raise ValueError(f"{n}: narx kelmadi")
                    x = b""  # bayram kunlari M5 kelmasligi mumkin, u faqat ko'rsatish uchun
                (papka / f"{n}_{oraliq}.json").write_bytes(x)
                return
            except Exception:
                if urinish == 2:
                    raise
                time.sleep(5 * (urinish + 1))
    with ThreadPoolExecutor(3) as p:
        list(p.map(bir, nomlar))


def oqi(papka, oraliq="1h", hozir=None):
    """Har bozor uchun tugagan shamlar (o, h, l, c), UTC. hozir berilsa: shu paytda hali tugamagan sham olinmaydi."""
    natija, uz = {}, pd.Timedelta(VAQT[oraliq][0])
    for n in NOM:
        matn = (Path(papka) / f"{n}_{oraliq}.json").read_text()
        if not matn:
            natija[n] = pd.DataFrame(columns=list("ohlc"), dtype=float)
            continue
        r = json.loads(matn)["chart"]["result"][0]
        q = r["indicators"]["quote"][0]
        x = pd.DataFrame({k[0]: q[k] for k in ("open", "high", "low", "close")},
                         index=pd.to_datetime(r["timestamp"], unit="s", utc=True).floor(uz)).astype(float).dropna()
        x = x[~x.index.duplicated(keep="first") & (x > 0).all(axis=1)]
        if hozir is not None:
            x = x[x.index + uz <= hozir]
        x["h"], x["l"] = x.max(axis=1), x.min(axis=1)
        natija[n] = x
    return natija


def ema(s, n):
    return s.ewm(span=n, adjust=False, min_periods=n).mean()


def wilder(s, n=14):
    return s.ewm(alpha=1 / n, adjust=False, min_periods=n).mean()


def korsat(x):
    """Bitta vaqt oralig'i uchun indikatorlar."""
    c, d = x.c, x.c.diff()
    oldin = c.shift(1)
    atr = wilder(pd.concat([x.h - x.l, (x.h - oldin).abs(), (x.l - oldin).abs()], axis=1).max(axis=1))
    rsi = 100 - 100 / (1 + wilder(d.clip(lower=0)) / wilder(-d.clip(upper=0)).replace(0, 1e-12))
    up, dn = x.h.diff(), -x.l.diff()
    pdi = wilder(up.where((up > dn) & (up > 0), 0.0)) / atr
    ndi = wilder(dn.where((dn > up) & (dn > 0), 0.0)) / atr
    macd = ema(c, 12) - ema(c, 26)
    orta, og = c.rolling(20).mean(), c.rolling(20).std(ddof=0)
    e20, e50 = ema(c, 20), ema(c, 50)
    return pd.DataFrame({"c": c, "atr": atr, "rsi": rsi, "adx": wilder((pdi - ndi).abs() / (pdi + ndi).replace(0, np.nan) * 100),
                         "hist": macd - ema(macd, 9), "orta": orta, "past": orta - 2 * og, "yuqori": orta + 2 * og, "e20": e20, "e50": e50,
                         "trend": ((c > e50) & (e20 > e50)).astype(int) - ((c < e50) & (e20 < e50)).astype(int),
                         "tepa": x.h.shift(1).rolling(24).max(), "tub": x.l.shift(1).rolling(24).min()})


def katta(x, asos, uz):
    """x dan kattaroq sham yasaydi va har kichik sham yopilganda ma'lum bo'lgan oxirgi TUGAGAN katta shamni qaytaradi."""
    siljish = pd.Timedelta(hours=22) if uz == "24h" else pd.Timedelta(0)
    k = x.resample(uz, offset=siljish).agg({"o": "first", "h": "max", "l": "min", "c": "last"}).dropna()
    y = korsat(k)
    y.index = y.index + pd.Timedelta(uz)  # sham tugagan payt
    oxir = x.index + pd.Timedelta(asos)
    return y.reindex(oxir, method="ffill").set_axis(x.index)


def belgilar(x, oraliq="1h"):
    """Har sham yopilgandagi belgilar: har usul uchun +1 / −1 / 0, stop masofasi va kuch."""
    asos, orta, top = VAQT[oraliq]
    h, m, d = korsat(x), katta(x, asos, orta), katta(x, asos, top)
    trend = d.trend.where(d.trend == m.trend, 0).fillna(0)
    r, o = h.rsi, h.shift(1)
    ovoz = sum(np.sign(v).fillna(0) for v in (d.trend, m.e20 - m.e50, m["hist"], h.e20 - h.e50, h["hist"], r - 50, x.c - h.orta))
    b = pd.DataFrame(0, index=x.index, columns=list(USULLAR))
    for yon in (1, -1):
        t = trend == yon
        rs, ors = (r, o.rsi) if yon > 0 else (100 - r, 100 - o.rsi)
        b.loc[t & (ors < 40) & (rs >= 40), "A"] = yon
        b.loc[t & ((x.c > h.tepa) if yon > 0 else (x.c < h.tub)) & (m.adx >= 20), "B"] = yon
        b.loc[t & (h["hist"] * yon > 0) & (o["hist"] * yon <= 0) & rs.between(45, 70), "C"] = yon
        b.loc[(m.adx < 20) & ((x.c < h.past) if yon > 0 else (x.c > h.yuqori)) & (rs < 30), "D"] = yon
        b.loc[(ovoz * yon >= 6) & (ovoz.shift(1) * yon < 6) & (rs < 70), "E"] = yon
    b["masofa"], b["kuch"], b["ovoz"] = STOP_ATR * m.atr, m.adx, ovoz
    b["trend_top"], b["trend_orta"], b["rsi"] = d.trend, m.trend, r
    return b


def jadval(shamlar, oraliq="1h"):
    """Hamma bozorni bitta vaqt jadvaliga teradi."""
    b = {n: belgilar(x, oraliq) for n, x in shamlar.items()}
    vaqt = sorted(set().union(*(x.index for x in shamlar.values())))
    ol = lambda f: pd.DataFrame({n: f(n) for n in NOM}).reindex(vaqt).to_numpy()
    J = {"vaqt": pd.DatetimeIndex(vaqt), "b": b, "uz": pd.Timedelta(VAQT[oraliq][0])}
    J |= {k: ol(lambda n: shamlar[n][k]) for k in "ohlc"}
    J |= {k: ol(lambda n: b[n][k]) for k in ("masofa", "kuch")}
    J["belgi"] = {u: np.nan_to_num(ol(lambda n: b[n][u])).astype(int) for u in USULLAR}
    J["reja"] = {}  # usulning o'z SL/TP masofalari va chiqish qoidasi (ustoz.py qo'shadi); yo'q bo'lsa umumiysi
    return J


UMUMIY = {"ulush": 0.5, "iz": None, "kunda": False, "juma": True, "muddat": MUDDAT}


def yurgiz(J, usul, bosh, oxir, voqealar=(), kopaytir=1.0, belgi=None, toxtatish=None, xavf=XAVF):
    """$1 dan boshlab hisob. Qaror sham yopilganda, savdo shu bozorning keyingi shami ochilishida.
    Bitta shamda stop ham, maqsad ham tegsa, stop deb sanaladi. TP1 da yarmi yopilib, stop kirish narxiga suriladi."""
    V = J["vaqt"]
    i0, i1 = V.searchsorted(pd.Timestamp(bosh, tz="UTC")), V.searchsorted(pd.Timestamp(oxir, tz="UTC"))
    O, H, L, C, K = (J[k][i0:i1].tolist() for k in ("o", "h", "l", "c", "kuch"))
    reja = UMUMIY | J.get("reja", {}).get(usul, {})
    M = reja.get("masofa", J["masofa"])[i0:i1]
    P1, P2 = (reja[k][i0:i1].tolist() if k in reja else (M * x).tolist() for k, x in (("tp1", TP1), ("tp2", TP2)))
    M, IZ = M.tolist(), None if reja["iz"] is None else reja["iz"][i0:i1].tolist()
    S = (J["belgi"][usul] if belgi is None else belgi)[i0:i1].tolist()
    T = V[i0:i1]
    tugash = T + J["uz"]
    voqea = np.zeros(len(T), bool)
    for v in voqealar:  # keyingi sham ochilishi yangilikka yaqin bo'lsa kirilmaydi
        voqea |= (tugash >= v - YANGILIK[0]) & (tugash <= v + YANGILIK[1])
    juma = tugash.dayofweek == 4
    kirmaydi = voqea | (juma & (tugash.hour >= JUMA_KIRISH)) | (tugash.dayofweek >= 5)
    yopadi = (juma & (tugash.hour >= JUMA_YOP)) | (tugash.dayofweek == 5)
    kun = (T + pd.Timedelta(hours=2)).normalize().tolist()  # savdo kuni 22:00 UTC da almashadi
    xar = [s * (1 + SIRPANISH) / 2 * kopaytir for s in SPRED]
    yangi_kun = [not k or kun[k] != kun[k - 1] for k in range(len(kun))]
    kunlik_svop = SVOP * kopaytir / 365 / 24
    naqd, ochiq, kut, savdolar, chiziq = 1.0, {}, {}, [], []
    choqqi, toxtadi, kun0, kun_bosh = 1.0, None, None, 1.0
    oxirgi = [None] * len(NOM)

    def yop(j, narx, i, ulush, sabab):
        nonlocal naqd
        p = ochiq[j]
        dona = p["dona0"] * ulush
        soat = (T[i] - p["vaqt"]).total_seconds() / 3600
        f = dona * (p["yon"] * (narx - p["kirish"]) - xar[j]) - dona * p["kirish"] * kunlik_svop * soat
        f = f / narx if TESKARI[j] else f
        naqd += f
        p["foyda"] += f
        p["qoldi"] -= ulush
        p["chiqishlar"].append({"vaqt": T[i], "narx": narx, "ulush": ulush, "sabab": sabab, "foyda": f})
        if p["qoldi"] < 1e-9:
            savdolar.append(ochiq.pop(j) | {"nom": NOM[j], "chiqdi": T[i], "sabab": sabab})

    for i in range(len(T)):
        if kun[i] != kun0:
            kun0, kun_bosh = kun[i], chiziq[-1] if chiziq else 1.0
        for j in range(len(NOM)):
            o = O[i][j]
            if o != o:
                continue
            b = kut.pop(j, None)
            if b and b[0] == "yop" and j in ochiq:
                yop(j, o, i, ochiq[j]["qoldi"], b[1])
            elif b and b[0] == "och" and T[i] - b[3] <= J["uz"]:  # bozor yopilib qolgan bo'lsa buyruq bekor
                _, yon, d, _, d1, d2 = b
                kirish = o + yon * xar[j]
                dona = min(xavf * kun_bosh / d, ENG_KATTA * kun_bosh / o)
                dona = dona * o if TESKARI[j] else dona  # USDJPY: zarar iyenada, dollarga o'giriladi
                ochiq[j] = {"yon": yon, "dona0": min(dona, ENG_KATTA * kun_bosh) if TESKARI[j] else dona, "kirish": kirish, "masofa": d,
                            "stop": kirish - yon * d, "tp1": kirish + yon * d1, "tp2": kirish + yon * d2, "qoldi": 1.0,
                            "vaqt": T[i], "sham": 0, "foyda": 0.0, "kapital": kun_bosh, "chiqishlar": []}
            p = ochiq.get(j)
            if p and reja["kunda"] and yangi_kun[i] and p["vaqt"] < T[i] and p["yon"] * (o - p["kirish"]) > xar[j]:
                yop(j, o, i, p["qoldi"], "kun")  # Williams: birinchi foydali kun ochilishida
                p = None
            if p:
                y, past, yuq = p["yon"], L[i][j], H[i][j]
                p["sham"] += 1
                if (past <= p["stop"]) if y > 0 else (yuq >= p["stop"]):
                    yop(j, min(o, p["stop"]) if y > 0 else max(o, p["stop"]), i, p["qoldi"], "stop" if p["qoldi"] == 1 else "nol")
                elif p["qoldi"] < 1 and ((yuq >= p["tp2"]) if y > 0 else (past <= p["tp2"])):
                    yop(j, p["tp2"], i, p["qoldi"], "tp2")
                elif p["qoldi"] == 1 and ((yuq >= p["tp1"]) if y > 0 else (past <= p["tp1"])):
                    yop(j, p["tp1"], i, reja["ulush"], "tp1")
                    p["stop"] = p["kirish"]
            oxirgi[j] = C[i][j]
        suz = 0.0
        for j, p in ochiq.items():
            f = p["dona0"] * p["qoldi"] * (p["yon"] * (oxirgi[j] - p["kirish"]) - xar[j])
            suz += f / oxirgi[j] if TESKARI[j] else f
        kapital = naqd + suz
        chiziq.append(kapital)
        choqqi = max(choqqi, kapital)
        if toxtatish and not toxtadi and kapital / choqqi - 1 <= -toxtatish:
            toxtadi = T[i]
        for j, p in ochiq.items():
            iz = IZ and p["qoldi"] < 1 and IZ[i][j] == IZ[i][j] and p["yon"] * (oxirgi[j] - IZ[i][j]) < 0
            dam = yopadi[i] and reja["juma"]
            if toxtadi or dam or iz or p["sham"] >= reja["muddat"]:
                kut[j] = ("yop", "toxtatish" if toxtadi else "juma" if dam else "iz" if iz else "muddat")
        if toxtadi or kirmaydi[i] or kapital / kun_bosh - 1 <= -KUNLIK:
            continue
        band = {GURUH[j] for j in ochiq} | {GURUH[j] for j, b in kut.items() if b[0] == "och"}
        joy = ENG_KOP - len(ochiq) - sum(b[0] == "och" for b in kut.values())
        for j in sorted((j for j in range(len(NOM)) if S[i][j] and M[i][j] == M[i][j] and K[i][j] == K[i][j] and j not in ochiq), key=lambda j: -K[i][j]):
            if joy > 0 and GURUH[j] not in band:
                kut[j] = ("och", S[i][j], M[i][j], tugash[i], P1[i][j], P2[i][j])
                band.add(GURUH[j])
                joy -= 1
    return {"chiziq": pd.Series(chiziq, index=T), "savdolar": savdolar, "toxtagan": toxtadi,
            "ochiq": {NOM[j]: p for j, p in ochiq.items()}, "kut": {NOM[j]: b for j, b in kut.items()}}


def xulosa(r):
    s, f = r["savdolar"], [x["foyda"] / x["kapital"] for x in r["savdolar"]]
    yut, yoq = sum(v for v in f if v > 0), -sum(v for v in f if v < 0)
    ch = r["chiziq"]
    return {"savdolar": len(s), "yutuq": round(float(np.mean([v > 0 for v in f])), 3) if f else 0, "pf": round(yut / yoq, 3) if yoq else 0,
            "yakun": round(float(ch.iloc[-1]), 4), "pasayish": round(float((ch / np.maximum(ch.cummax(), 1)).min() - 1), 4)}


def voqealar(fayl=Path(__file__).parent / "kalendar.json"):
    """AQShning eng muhim yangiliklari (Fed qarori, inflyatsiya, ish o'rinlari) vaqti, UTC."""
    soat = {"fomc": "14:00", "cpi": "08:30", "nfp": "08:30"}
    k = json.loads(Path(fayl).read_text())
    return sorted((pd.Timestamp(f"{d} {soat[t]}", tz="America/New_York").tz_convert("UTC"), t) for t in soat for d in k[t])
