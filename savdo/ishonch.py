"""«Cheklovsiz» usuli (5-urinish): har bozor uchun Buy va Sell foydada tugash ehtimolini hisoblaydi va har kuni eng yuqorilarini
oladi. 50% dan past bo'lsa kirilmaydi (4-urinishda chegara 65% edi). Model har yil boshida faqat tugagan savdolardan o'rganadi. Qoidalar: QOIDALAR.md."""
import numpy as np
import pandas as pd

import xm

CHEGARA, MUDDAT, BOSH_YIL = 0.50, 20, 2012
PRIOR = 0.5  # standartlangan koeffitsiyentning kutilgan kattaligi (juda katta xulosalarni ushlab turadi)


def belgi_jadvali(O, H, L, C):
    """X[kun, bozor, tomon, xususiyat]; faqat shu kun yopilguncha ma'lum narxlardan. Tomon 0 = Buy, 1 = Sell."""
    oldin = C.shift(1)
    tr = (np.maximum(H, oldin) - np.minimum(L, oldin)) / C
    atr = tr.rolling(xm.ATR_KUN).mean()
    h, l = H.rolling(20).max(), L.rolling(20).min()
    yonli = [(C / C.rolling(200).mean() - 1) / atr / 14, (C / C.shift(63) - 1) / atr / 8, (C / C.shift(252) - 1) / atr / 16,
             (C / C.shift(5) - 1) / atr / 2, 2 * (C - l) / (h - l) - 1]
    teb = atr / tr.rolling(100).mean() - 1
    m, X = len(xm.TIK), []
    for yon in (1, -1):
        doimiy = np.zeros((len(C), m, 2 * m))
        doimiy[:, range(m), [j + (yon < 0) * m for j in range(m)]] = 1
        X.append(np.concatenate([np.stack([yon * x.to_numpy() for x in yonli] + [teb.to_numpy(), yon * teb.to_numpy()], -1), doimiy], -1))
    return np.stack(X, 2), atr


def savdo_natijasi(O, H, L, C, atr, xarajat=xm.XARAJAT, svop=xm.SVOP):
    """Har kun yopilgandan keyin ochilgan Buy / Sell ning xarajatdan keyingi foydasi (ulushda) va yopilgan kun o'rni."""
    kunlar, (o, h, l), a = C.index, (x.to_numpy() for x in (O, H, L)), atr.to_numpy()
    n, m = o.shape
    foyda, tugadi = np.full((n, m, 2), np.nan), np.full((n, m, 2), n + 10**6)
    vaqt = kunlar.to_numpy().astype("datetime64[D]").astype(int)
    i = np.arange(n - 1)
    kir, mas = o[1:], xm.STOP_ATR * a[:-1]
    for k, yon in enumerate((1, -1)):
        stop, maqsad = kir * (1 - yon * mas), kir * (1 + yon * mas)
        for q in range(MUDDAT + 1):
            d = i + 1 + q
            bor = d < n
            dd = np.minimum(d, n - 1)
            ochiq = bor[:, None] & np.isnan(foyda[:-1, :, k]) & ~np.isnan(mas)
            if q == MUDDAT:
                x, t = o[dd], ochiq
            else:
                s = l[dd] <= stop if yon > 0 else h[dd] >= stop
                g = h[dd] >= maqsad if yon > 0 else l[dd] <= maqsad
                x = np.where(s, (np.minimum if yon > 0 else np.maximum)(o[dd], stop), maqsad)
                t = ochiq & (s | g)
            r = yon * (x / kir - 1) - xarajat * (1 + x / kir) - svop / 365 * (vaqt[dd] - vaqt[i + 1])[:, None]
            foyda[:-1, :, k][t] = r[t]
            tugadi[:-1, :, k][t] = np.broadcast_to(dd[:, None], t.shape)[t]
    return foyda, tugadi


def organ(X, y):
    """Ridge logistik regressiya (Nyuton usuli). Ustma-ust tushgan savdolar uchun vazn 1/20."""
    v, A = 1 / MUDDAT, np.eye(X.shape[1]) / PRIOR**2
    w = np.zeros(X.shape[1])
    for _ in range(30):
        p = 1 / (1 + np.exp(-X @ w))
        qadam = np.linalg.solve(v * (X * (p * (1 - p))[:, None]).T @ X + A, v * X.T @ (y - p) - A @ w)
        w += qadam
        if np.abs(qadam).max() < 1e-10:
            break
    return w


def ehtimol(narx, bosh_yil=BOSH_YIL):
    """P[kun, bozor, tomon]: o'sha yil boshigacha tugagan savdolardan o'rgangan model bergan ehtimol."""
    X, atr = belgi_jadvali(*narx)
    foyda, tugadi = savdo_natijasi(*narx, atr)
    yaxshi = ~np.isnan(X).any(-1)
    yil, P = narx[3].index.year.to_numpy(), np.full(X.shape[:3], np.nan)
    for y in range(bosh_yil, yil[-1] + 1):
        kim = yaxshi & (tugadi < np.searchsorted(yil, y))  # shu yil boshlanguncha tugagan savdolar
        qayer = yaxshi & (yil == y)[:, None, None]
        if not qayer.any():
            continue
        x = X[kim].copy()
        orta, olch = x[:, :7].mean(0), x[:, :7].std(0)
        x[:, :7] = np.clip((x[:, :7] - orta) / olch, -3, 3)
        w = organ(x, (foyda[kim] > 0).astype(float))
        z = X[qayer].copy()
        z[:, :7] = np.clip((z[:, :7] - orta) / olch, -3, 3)
        P[qayer] = 1 / (1 + np.exp(-z @ w))
    return P, atr, foyda


def belgilar(narx, chegara=CHEGARA):
    """xm.yurgiz uchun belgilar: kirish tomoni va ishonch."""
    P, atr, foyda = ehtimol(narx)
    C = narx[3]
    q = np.nan_to_num(P)
    tomon = np.where(q[:, :, 0] >= q[:, :, 1], 1, -1)
    eng = q.max(-1)
    jad = lambda x: pd.DataFrame(x, index=C.index, columns=C.columns)
    b = {"belgi": jad(np.where(eng >= chegara, tomon, 0)), "atr": atr, "kuch": jad(eng), "tomon": jad(tomon),
         "past10": jad(np.zeros(C.shape)), "yuqori10": jad(np.zeros(C.shape))}  # kanal bo'yicha chiqish bu usulda yo'q
    return b, P, foyda
