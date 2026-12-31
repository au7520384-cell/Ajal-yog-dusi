"""Savdo dvigateli: narx, kuch bo'yicha tanlash va hisob. Haqiqiy buyurtma yubormaydi."""
import json
import time
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd

BOZORLAR = {
    "GLD": "Oltin", "SLV": "Kumush", "USO": "Neft", "FXE": "Yevro", "FXB": "Funt",
    "FXY": "Iyena", "SPY": "AQSh aksiyalari (S&P 500)", "QQQ": "AQSh texnologiya (Nasdaq 100)",
    "TLT": "AQSh obligatsiyalari",
}
PUL = "BIL"
TIKERLAR = [*BOZORLAR, PUL]
BOSHQA = ["EFA", "EEM", "EWJ", "VNQ", "IEF", "LQD", "DBA", "DBB", "FXA", PUL]  # faqat 6-shart uchun
N = len(BOZORLAR)
MUDDATLAR = (63, 126, 252)
ORTACHA = 200
XARAJAT = 0.0005


def yukla(papka, yangila=True, tikerlar=TIKERLAR):
    """Yahoo Finance dan kunlik narxlarni JSON holida saqlaydi."""
    papka = Path(papka)
    papka.mkdir(parents=True, exist_ok=True)
    for t in tikerlar:
        f = papka / f"{t}.json"
        if f.exists() and not yangila:
            continue
        url = (f"https://query1.finance.yahoo.com/v8/finance/chart/{t}"
               f"?period1=1000000000&period2={int(time.time())}&interval=1d&events=div%2Csplit")
        so = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        data = urllib.request.urlopen(so, timeout=40).read()
        json.loads(data)["chart"]["result"][0]["timestamp"]
        f.write_bytes(data)
        time.sleep(0.5)


def oqi(papka, tikerlar=TIKERLAR):
    """(ochilish, yopilish) jadvallari: dividend va split hisobga olingan, umumiy kunlar."""
    och, yop = {}, {}
    for t in tikerlar:
        r = json.loads((Path(papka) / f"{t}.json").read_text())["chart"]["result"][0]
        q = r["indicators"]["quote"][0]
        kun = (pd.to_datetime(r["timestamp"], unit="s", utc=True)
               .tz_convert("America/New_York").normalize().tz_localize(None))
        d = pd.DataFrame({"o": q["open"], "c": q["close"],
                          "a": r["indicators"]["adjclose"][0]["adjclose"]}, index=kun)
        d = d[~d.index.duplicated(keep="last")].dropna()
        och[t], yop[t] = d.o * d.a / d.c, d.a
    o, c = pd.DataFrame(och).dropna(), pd.DataFrame(yop).dropna()
    kunlar = o.index.intersection(c.index)
    return o.loc[kunlar, tikerlar], c.loc[kunlar, tikerlar]


def kuch(c):
    return sum(c / c.shift(m) - 1 for m in MUDDATLAR) / len(MUDDATLAR)


def ruxsat(c):
    """Qaysi bozorga kirish mumkin: puldan kuchli va 200 kunlik o'rtachadan baland."""
    k = kuch(c)
    b = [t for t in c if t != PUL]
    return k[b].gt(k[PUL], axis=0) & (c[b] > c[b].rolling(ORTACHA).mean())


def oy_oxiri(kunlar):
    """Oyning oxirgi savdo kunlari o'rni. Tugallanmagan oxirgi oy kirmaydi."""
    oy = kunlar.to_period("M")
    return np.flatnonzero(oy[:-1] != oy[1:])


def ulushlar(c, variant, rng=None, kunlar=None):
    """Har oy oxiridagi (yoki berilgan kunlardagi) maqsad ulushlar: {kun o'rni: ulushlar, oxirgisi pul}."""
    b = [t for t in c if t != PUL]
    k, r = kuch(c)[b].to_numpy(), ruxsat(c).to_numpy()
    kunlik = c[b].pct_change().to_numpy()
    ovoz = sum((c / c.shift(m) - 1)[b].gt((c / c.shift(m) - 1)[PUL], axis=0) for m in MUDDATLAR).to_numpy() / 3
    nechta = {"A": 2, "B": 1, "C": 2, "D": N, "E": N, "F": 4}[variant]
    natija = {}
    for i in oy_oxiri(c.index) if kunlar is None else kunlar:
        if i < max(MUDDATLAR):
            continue
        oyna = kunlik[i - 59:i + 1]
        teb = oyna.std(axis=0, ddof=1)
        ball = k[i] / teb if variant == "F" else k[i]
        ball = ball if rng is None else rng.random(N)
        tartib = [j for j in np.argsort(-ball) if r[i, j]][:nechta]
        w = np.zeros(N + 1)
        w[tartib] = 1 / nechta
        if variant == "E":
            w[:N] = ovoz[i] / teb / (1 / teb).sum()
        elif variant == "F" and tartib:
            w[tartib] = 1 / teb[tartib] / (1 / teb[tartib]).sum() * len(tartib) / nechta
        if variant in "CEF" and w[:N].any():
            tebranish = (oyna @ w[:N]).std(ddof=1) * np.sqrt(252)
            w[:N] *= min(1.0, 0.10 / tebranish)
        w[N] = 1 - w[:N].sum()
        natija[int(i)] = w
    return natija


def hisobla(o, c, maqsad, bosh, oxir, xarajat=XARAJAT):
    """Kunlik kapital chizig'i. Qaror i-kun yopilganda, savdo i+1-kun ochilishida."""
    O, C = o.to_numpy(), c.to_numpy()
    b, e = c.index.searchsorted(pd.Timestamp(bosh)), c.index.searchsorted(pd.Timestamp(oxir), "right")
    oldingi = [i for i in maqsad if i < b]
    reja = {b: maqsad[max(oldingi)]} if oldingi else {b: np.eye(N + 1)[N]}
    reja.update({i + 1: w for i, w in maqsad.items() if b <= i and i + 1 < e})
    kunlar = sorted(reja)
    kapital, dona, savdo, aylanma = np.empty(e - b), None, 0, 0.0
    for t, keyin in zip(kunlar, [*kunlar[1:], e]):
        eski = np.zeros(N + 1) if dona is None else dona * O[t]
        jami = 1.0 if dona is None else eski.sum()
        farq = np.abs(reja[t] * jami - eski)
        narxi = farq.sum() * xarajat
        savdo += int((farq[:N] > 0.005 * jami).sum())
        aylanma += farq.sum() / jami
        dona = reja[t] * (jami - narxi) / O[t]
        kapital[t - b:keyin - b] = C[t:keyin] @ dona
    return pd.Series(kapital, index=c.index[b:e]), savdo, aylanma


def himoyali(o, c, maqsad, bosh, oxir, chegara):
    """hisobla, lekin cho'qqidan `chegara` ga tushsa ertasi kuni hammasi pulga o'tadi va savdo to'xtaydi."""
    s, savdo, aylanma = hisobla(o, c, maqsad, bosh, oxir)
    past = np.flatnonzero(s / np.maximum(s.cummax(), 1.0) - 1 <= -chegara)
    if not len(past):
        return s, savdo, None
    j = c.index.get_loc(s.index[past[0]])
    yangi = {i: w for i, w in maqsad.items() if i < j} | {j: np.eye(N + 1)[N]}
    s, savdo, aylanma = hisobla(o, c, yangi, bosh, oxir)
    return s, savdo, c.index[j]


def olchov(s, pul):
    """Yillik daromad, tebranish, Sharpe (puldan ustun qismi) va eng katta pasayish."""
    r = s.pct_change().dropna()
    p = pul.reindex(s.index).pct_change().dropna()
    yil = (s.index[-1] - s.index[0]).days / 365.25
    cho = s / np.maximum(s.cummax(), 1.0) - 1
    ust = r - p
    return {"yillik": float((s.iloc[-1] / s.iloc[0]) ** (1 / yil) - 1),
            "tebranish": float(r.std() * np.sqrt(252)),
            "sharpe": float(ust.mean() / ust.std() * np.sqrt(252)) if ust.std() > 0 else 0.0,
            "pasayish": float(cho.min()), "yakun": float(s.iloc[-1])}
