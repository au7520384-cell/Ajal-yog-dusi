"""«Ustoz» agenti: kuchli trederlarning ochiq yozilgan usullari, aniq qoidaga aylantirilgan (7-urinish).
Kim, qayerdan olingan va manba qanchalik ishonchli: TREDERLAR.md. Qoidalar: QOIDALAR.md, 7-urinish."""
import numpy as np
import pandas as pd

import treder as t

USULLAR = {"L": "Luk: trendda qaytish", "N": "Nill: haftalik zona", "W": "Williams: kunlik yorish", "R": "Raschke: ADX qaytish", "P": "Perdices: RSI farqi"}
ENG_KICHIK = 0.15  # SL o'rtacha kunlik harakatning shuncha qismidan yaqin bo'lmaydi, aks holda spred yeb qo'yadi


def kunlik(x):
    """Kunlik shamlar (22:00 UTC da almashadi) va o'rtacha kunlik harakat, faqat tugagan kunlar."""
    k = x.resample("24h", offset=pd.Timedelta(hours=22)).agg({"o": "first", "h": "max", "l": "min", "c": "last"}).dropna()
    d = pd.DataFrame({"oraliq": k.h - k.l, "adr": (k.h - k.l).rolling(20).mean(), "c": k.c, "e9": t.ema(k.c, 9)})
    d.index = d.index + pd.Timedelta(hours=24)
    return d.reindex(x.index + pd.Timedelta(hours=1), method="ffill").set_axis(x.index)


def zona(x, ulush=0.7, bolak=50):
    """Oldingi haftaning qiymat zonasi: narx eng ko'p turgan joy (poc) va vaqtning 70% i o'tgan oraliq (val, vah)."""
    hafta = (x.index + pd.Timedelta(hours=2)).tz_localize(None).to_period("W")
    z = {}
    for w, g in x.groupby(hafta):
        past, tepa = g.l.min(), g.h.max()
        chet = np.linspace(past, tepa, bolak + 1)
        son = ((g.l.to_numpy()[:, None] <= chet[1:]) & (g.h.to_numpy()[:, None] >= chet[:-1])).sum(0)
        a = b = int(son.argmax())
        while son[a:b + 1].sum() < ulush * son.sum():
            chap, ong = son[a - 1] if a else -1, son[b + 1] if b + 1 < bolak else -1
            a, b = (a - 1, b) if chap >= ong else (a, b + 1)
        p = int(son.argmax())
        z[w] = (chet[a], (chet[p] + chet[p + 1]) / 2, chet[b + 1])
    jad = pd.DataFrame(z, index=["val", "poc", "vah"]).T.sort_index().shift(1)
    return jad.reindex(hafta).set_axis(x.index)


def ko_zgu(x):
    """Narxni teskari aylantiradi: Sell qoidasi Buy qoidasining aynan ko'zgusi bo'lishi uchun."""
    return pd.DataFrame({"o": -x.o, "h": -x.l, "l": -x.h, "c": -x.c}, index=x.index)


def buy(x, asl):
    """Faqat Buy tomoni. asl: haqiqiy narx (teskari aylantirilmagan) dagi trend belgisi uchun tayyor ma'lumot."""
    c, kun, z = x.c, kunlik(x), zona(x)
    h4 = t.katta(x, "1h", "4h")
    k4 = x.resample("4h").agg({"o": "first", "h": "max", "l": "min", "c": "last"}).dropna()
    q4 = pd.DataFrame({"h": k4.h, "e21": t.ema(k4.c, 21), "adx0": h4.adx.reindex(k4.index)})
    q4.index = q4.index + pd.Timedelta(hours=4)
    q4 = q4.reindex(x.index + pd.Timedelta(hours=1), method="ffill").set_axis(x.index)
    adx, adx_old = h4.adx, h4.adx.shift(4)
    rsi = t.korsat(x).rsi
    past = lambda n: x.l.rolling(n).min()
    kes = lambda chegara: (c > chegara) & (c.shift(1) <= chegara.shift(1))
    trend = asl  # D1 yo'nalishi shu tomonga
    bosh = {}

    def yoz(u, shart, sl, eng_katta, tp1, tp2, iz=None):
        sl = np.maximum(sl, ENG_KICHIK * kun.adr)
        shart = shart & (sl <= eng_katta * kun.adr) & sl.notna()
        bosh[u] = {"belgi": shart.fillna(False), "masofa": sl, "tp1": tp1(sl) if callable(tp1) else tp1, "tp2": tp2(sl) if callable(tp2) else tp2, "iz": iz}

    bir = pd.Series(1.0, index=x.index)
    # Luk: trendda EMA21 ga qaytib, oldingi H4 shamining tepasidan o'tganda. 3R da 15% yopiladi, qolgani kunlik EMA9 gacha
    yoz("L", trend & (past(12) <= q4.e21) & (c > q4.e21) & kes(q4.h), c - past(12), 0.5, lambda s: 3 * s, bir * np.inf, kun.e9)
    # Nill: narx haftalik zonadan pastga chiqib, yana ichiga qaytganda. TP1 zonaning markazi, TP2 yuqori cheti
    n_sl = np.maximum(c - past(24), ENG_KICHIK * kun.adr)
    yoz("N", (past(24) < z.val) & kes(z.val) & (z.poc - c >= 0.5 * n_sl) & (z.vah > z.poc), c - past(24), 1.0, z.poc - c, z.vah - c)
    # Williams: kun ochilishidan oldingi kun oralig'ining yarmicha yurganda, kuniga birinchi marta
    savdo_kuni = pd.Series((x.index + pd.Timedelta(hours=2)).normalize(), index=x.index)
    daraja = x.o.groupby(savdo_kuni).transform("first") + 0.5 * kun.oraliq
    ustida = (c > daraja).astype(int)
    yoz("W", (ustida == 1) & (ustida.groupby(savdo_kuni).cumsum() == 1), 0.5 * kun.oraliq, 2.0, bir * np.inf, bir * np.inf)
    # Raschke: kuchli trend (ADX > 30 va o'syapti), EMA20 ga tegib, oxirgi 4 soat tepasidan o'tganda. TP1 oldingi tepa
    tepa4 = x.h.shift(1).rolling(4).max()
    cho = x.h.rolling(40).max() - c
    yoz("R", (h4.trend == 1) & (adx > 30) & (adx > adx_old) & (past(4) <= h4.e20) & (c > tepa4), c - past(8), 1.0,
        lambda s: cho.where(cho >= 0.5 * s, s), bir * np.inf, h4.e20)
    # Perdices: trend tomonda narx yangi tub qo'ygan, RSI esa yo'q
    eski_tub, eski_rsi = x.l.shift(12).rolling(48).min(), rsi.shift(12).rolling(48).min()
    yoz("P", trend & (past(12) < eski_tub) & (rsi.rolling(12).min() > eski_rsi + 3) & (c > x.h.shift(1).rolling(3).max()), c - past(12), 1.0, lambda s: s, lambda s: 2.5 * s)
    return bosh


CHIQISH = {"L": {"ulush": 0.15, "juma": False, "muddat": 240}, "N": {}, "W": {"kunda": True, "muddat": 72}, "R": {"juma": False}, "P": {}}


def qosh(J, shamlar):
    """J jadvaliga besh ustoz usulini qo'shadi."""
    q = {u: {k: {} for k in ("belgi", "masofa", "tp1", "tp2", "iz")} for u in USULLAR}
    for n, x in shamlar.items():
        d = J["b"][n].trend_top
        b, s = buy(x, d == 1), buy(ko_zgu(x), d == -1)
        for u in USULLAR:
            bb, ss = b[u]["belgi"], s[u]["belgi"] & ~b[u]["belgi"]
            q[u]["belgi"][n] = bb.astype(int) - ss.astype(int)
            for k in ("masofa", "tp1", "tp2"):
                q[u][k][n] = b[u][k].where(bb, s[u][k])
            if b[u]["iz"] is not None:
                q[u]["iz"][n] = b[u]["iz"]
    ol = lambda a: pd.DataFrame(a).reindex(J["vaqt"])[t.NOM].to_numpy()
    for u in USULLAR:
        J["belgi"][u] = np.nan_to_num(ol(q[u]["belgi"])).astype(int)
        J["reja"][u] = CHIQISH[u] | {k: ol(q[u][k]) for k in ("masofa", "tp1", "tp2")} | {"iz": ol(q[u]["iz"]) if q[u]["iz"] else None}
    return J
