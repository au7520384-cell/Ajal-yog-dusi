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
    for q in ("🛑 Stop Loss:", "🎯 TP1:", "🎯 TP2:", "2 ta bir xil savdo", "Yangilik o'qilmadi", "Yangilik xavfli, kirmang: Fed &lt;qarori&gt;", "Stop Loss'ni kirish narxingizga suring", "🌙 Kun yakuni"):
        assert q in m, q
    # hajm, zarar va masofa: neftda 0,3 + 0,3 lot = 60 barrel, 0,67 $ masofa, ~$40
    x = k.signal("OILCash", ("och", -1, 0.67, None, 0.67, 1.675), 10_000, {"OILCash": 81.45}, {"OILCash": {q: 0 for q in ("1d", "4h", "1h", "15m", "5m")} | {"rsi": 50}})
    m = "\n".join(k.signal_matni(x, {}))
    assert x["yarim"] == 0.3 and "ishlasa −$40" in m and "30 barrel" in m and "SL = narx + 0,67, TP1 = narx − 0,67, TP2 = narx − 1,68" in m and "82,12" in m and "79,78" in m.replace("79,77", "79,78"), m
    x = k.signal("USDJPY", ("och", 1, 0.32, None, 0.32, 0.8), 10_000, {"USDJPY": 160.0}, {"USDJPY": {q: 0 for q in ("1d", "4h", "1h", "15m", "5m")} | {"rsi": 50}})
    assert x["yarim"] == 12.5 and abs(x["xavf"] - 50) < 1e-6 and abs(x["sl"] - 159.68) < 1e-9, x
    print("hammasi o'tdi: signal {}, kech {}, chiqish {}, ataylab xato {}, o'tkazib yuborilgan soat {}".format(*jami))


if __name__ == "__main__":
    main()
