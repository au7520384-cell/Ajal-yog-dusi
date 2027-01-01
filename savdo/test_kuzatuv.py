"""24/5 kuzatuvchini soatma-soat yurgizib, soxta Telegram bilan tekshiradi; Auditor buzilgan hisobni topishini ham sinaydi."""
import contextlib
import copy
import io
import json
import re
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

import auditor
import kuzatuv as k
import treder as t
from test_treder import sun

SOAT = pd.Timedelta(hours=1)
NARX = {"GOLD": 3500, "SILVER": 70, "OILCash": 80, "EURUSD": 1.05, "GBPUSD": 1.25, "USDJPY": 160, "US500Cash": 7300, "US100Cash": 27000}


class Soxta:
    """getChat, sendMessage, editMessageText, pinChatMessage ni eslab qoladi."""
    bor = True

    def __init__(self):
        self.xabarlar, self.qadalgan, self.yiqil, self.son = [], None, 0, 0

    def __call__(self, usul, **q):
        if usul == "getChat":
            return ({"pinned_message": self.qadalgan} if self.qadalgan else {}), "ok"
        if usul == "sendMessage" and "Tekshirildi:" not in q["text"] and self.yiqil:
            self.yiqil -= 1
            return None, "Telegram rad etdi (500)"
        oddiy = re.sub(r"<[^>]+>", "", q.get("text", ""))
        if usul == "sendMessage":
            assert len(q["text"]) < 4096 and q["text"].count("<b>") == q["text"].count("</b>")
            self.son += 1
            self.oxirgi = {"message_id": self.son, "text": oddiy}
            if "Tekshirildi:" not in oddiy:
                self.xabarlar.append(oddiy)
            return self.oxirgi, "yuborildi"
        if usul == "pinChatMessage":
            self.qadalgan = self.oxirgi
            return True, "ok"
        assert usul == "editMessageText" and q["message_id"] == self.qadalgan["message_id"]
        self.qadalgan = {"message_id": q["message_id"], "text": oddiy}
        return self.qadalgan, "yuborildi"


def yoz(papka, x):
    for n, d in x.items():
        d = d * (NARX[n] / d.c.iloc[0])
        for o, q in (("1h", d), ("5m", d.iloc[-400:])):
            (Path(papka) / f"{n}_{o}.json").write_text(json.dumps({"chart": {"result": [{"timestamp": [int(v.timestamp()) for v in q.index],
                "indicators": {"quote": [{"open": q.o.tolist(), "high": q.h.tolist(), "low": q.l.tolist(), "close": q.c.tolist()}]}}]}}))


def yur(urug, qadam=90):
    with contextlib.redirect_stdout(io.StringIO()):
        return _yur(urug, qadam)


def _yur(urug, qadam):
    """Bitta sun'iy bozorda oxirgi `qadam` soatni yurib chiqadi. (signal soni, kech soni, chiqish soni) ni qaytaradi."""
    x = sun(urug, 2300)
    with tempfile.TemporaryDirectory() as p:
        yoz(p, x)
        V = x["GOLD"].index
        k.DEMO_BOSH = str(V[-qadam - 1].date())
        bosh = pd.Timestamp(k.DEMO_BOSH, tz="UTC")
        bot, rng, kech = Soxta(), np.random.default_rng(urug), 0
        vaqtlar = [v + SOAT for v in V if v >= bosh]
        # voqea bo'lgan soatlar hammasi, jim soatlarning esa 15% i yuriladi (jim soatda xabar chiqmasligini ham tekshirish uchun)
        r0 = k.hisobla(vaqtlar[-1] + pd.Timedelta(minutes=17), p)[1]
        muhim = {vaqtlar[0], vaqtlar[-1]}
        for s in [*r0["savdolar"], *r0["ochiq"].values()]:
            muhim |= {s["vaqt"]} | {c["vaqt"] + q for c in s["chiqishlar"] for q in (0 * SOAT, SOAT)}
        vaqtlar = [v for v in vaqtlar if v in muhim or v.hour == k.KUN_YAKUNI or rng.random() < 0.15]
        for i, v in enumerate(vaqtlar):
            if i and i < len(vaqtlar) - 1 and rng.random() < 0.15:  # ish o'tkazib yuborildi
                kech += 1
                continue
            raqam, oldin = k.qadalgan(bot)
            h = k.yakunla(k.tuz(v + pd.Timedelta(minutes=17), oldin, raqam, p, spot=False), {"GOLD": ("xavfli", "Fed <qarori>")})
            bot.yiqil = int(rng.random() < 0.2)
            if k.yubor(bot, h):  # Telegram yiqildi: qayta urinish ham xuddi shuni yuborishi kerak
                raqam2, oldin2 = k.qadalgan(bot)
                assert oldin2 == oldin
                h = k.yakunla(k.tuz(v + pd.Timedelta(minutes=17), oldin2, raqam2, p, spot=False), {})
                assert k.yubor(bot, h) == 0
        raqam, oldin = k.qadalgan(bot)  # dam olish kuni yangi sham yo'q: xabar ham bo'lmasligi kerak
        h = k.yakunla(k.tuz(vaqtlar[-1] + pd.Timedelta(hours=9), oldin, raqam, p, spot=False), {})
        assert h["xabar"] == "" and "bozor yopiq" in h["holat"], h["xabar"]
        _, r, *_ = k.hisobla(vaqtlar[-1] + pd.Timedelta(minutes=17), p)
        m = "\n".join(bot.xabarlar)
        hammasi = [*r["savdolar"], *({"nom": n} | q for n, q in r["ochiq"].items())]
        signal, kechgan = len(re.findall(r"yangi signal", m)), len(re.findall(r"Siz kech qoldingiz", m))
        kutgan = sum(b[0] == "och" for b in r["kut"].values())
        # har savdo bir marta (signal yoki «kech»); ochilmay qolgan buyruq bo'lishi mumkin, shuning uchun signal ortiqroq bo'lishi mumkin
        assert len(hammasi) + kutgan <= signal + kechgan <= len(hammasi) + kutgan + 2, (urug, len(hammasi), kutgan, signal, kechgan)
        for s, belgi in k.SABAB.items():
            bor = sum(c["sabab"] == s for q in hammasi for c in q["chiqishlar"])
            assert m.count(belgi) == bor, (urug, s, m.count(belgi), bor)
        assert auditor.treder_tekshir(p, r, {n: (b[1], b[4], b[5]) for n, b in t.BOZOR.items()}, vaqtlar[-1] + pd.Timedelta(minutes=5), k.XAVF) == ""
        buzuq = buz(p, r, vaqtlar[-1]) if r["savdolar"] else 0
        return signal, kechgan, sum(len(q["chiqishlar"]) for q in hammasi), buzuq, kech, m


def buz(p, r, v):
    """Hisobga ataylab xato kiritadi, Auditor har birini topishi shart."""
    def narx(s): s["kirish"] *= 1.0005
    def foyda(s): s["chiqishlar"][-1]["narx"] *= 1.001
    def xavf(s): s["dona0"] *= 2
    def jami(s): s["foyda"] += 0.001
    for f in (narx, foyda, xavf, jami):
        q = copy.deepcopy(r)
        f(q["savdolar"][0])
        assert auditor.treder_tekshir(p, q, {n: (b[1], b[4], b[5]) for n, b in t.BOZOR.items()}, v + pd.Timedelta(minutes=5), k.XAVF), f.__name__
    q = copy.deepcopy(r)
    q["chiziq"].iloc[-1] += 0.001
    assert "hisob mos emas" in auditor.treder_tekshir(p, q, {n: (b[1], b[4], b[5]) for n, b in t.BOZOR.items()}, v + pd.Timedelta(minutes=5), k.XAVF)
    return 5


def main():
    with ProcessPoolExecutor(4) as p:
        n = list(p.map(yur, range(21, 29)))
    jami = [sum(x[i] for x in n) for i in range(5)]
    assert jami[0] >= 10 and jami[1] >= 1 and jami[2] >= 10 and jami[3] >= 20, jami
    m = "\n".join(x[5] for x in n)
    for q in ("🛑 Stop Loss:", "🎯 TP1:", "🎯 TP2:", "Standard hisob, $100", "Yangilik o'qilmadi", "Yangilik xavfli, kirmang: Fed &lt;qarori&gt;", "Stop Loss'ini kirish narxingizga suring", "🌙 Kun yakuni"):
        assert q in m, q
    # lot: Standard hisob, egasining puliga qarab
    nol = {q: 0 for q in ("1d", "4h", "1h", "15m", "5m")} | {"rsi": 50}
    def bir(n, yon, d, p, pul):
        x = k.signal(n, ("och", yon, d, None, d, 2.5 * d), {n: p}, {n: nol}, pul)
        return x, "\n".join(k.signal_matni(x, {}))
    x, m = bir("OILCash", -1, 0.67, 81.45, 100)  # 0,01 lot = 1 barrel
    assert x["lot"] == 0.01 and x["bolak"] == 1 and "1 ta savdo, 0,01 lot" in m and "−$0,67 (0,7%)" in m and "SL = narx + 0,67" in m and "82,12" in m, m
    x, m = bir("GOLD", 1, 39.2, 3589.0, 100)  # 0,01 lot = 1 untsiya, $39 zarar: ochilmaydi
    assert not x["bolak"] and "o'tkazib yuboring" in m and "$39,20 yo'qotadi (39%)" in m and "kamida $1 350" in m and "ta savdo" not in m, m
    x, m = bir("EURUSD", 1, 0.0025, 1.05, 10_000)  # $50 xavf / $2,5 = 20 qadam: 0,1 + 0,1
    assert x["lot"] == 0.1 and x["bolak"] == 2 and abs(x["xavf"] - 50) < 1e-6 and "2 ta savdo, har biri 0,10 lot" in m, m
    x, m = bir("USDJPY", 1, 0.32, 160.0, 100)  # 1000 dollar * 0,32 / 160 = $2
    assert x["bolak"] == 1 and abs(x["xavf"] - 2) < 1e-9 and abs(x["sl"] - 159.68) < 1e-9, x
    for n in t.NOM:  # zarar hech qachon chegaradan oshmaydi
        for pul in (20, 100, 1000, 50_000):
            for d in (0.001, 0.004, 0.02):
                x = bir(n, 1, d * NARX[n], NARX[n], pul)[0]
                assert x["xavf"] <= pul * k.MIJOZ_ENG + 1e-9 and (x["lot"] == 0 or x["lot"] >= x["qadam"]), x
    print("hammasi o'tdi: signal {}, kech {}, chiqish {}, ataylab xato {}, o'tkazib yuborilgan soat {}".format(*jami))


if __name__ == "__main__":
    main()
