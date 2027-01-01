"""Soxta Telegram serveri bilan sinaydi: haqiqiy Telegramga hech narsa yuborilmaydi."""
import contextlib
import copy
import io
import json
import os
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import xabar

TOKEN, KELDI = "111:MAXFIY-SINOV", []


class Soxta(BaseHTTPRequestHandler):
    def do_POST(self):
        j = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        KELDI.append((self.path, j))
        ok = j["chat_id"] == "77"
        s = json.dumps({"ok": ok} if ok else {"ok": False, "description": "Bad Request: chat not found"}).encode()
        self.send_response(200 if ok else 400)
        self.end_headers()
        self.wfile.write(s)

    def log_message(self, *a):
        pass


def ishla(token, chat):
    os.environ.update(SAVDO_BOT_TOKEN=token, SAVDO_CHAT_ID=chat)
    f = io.StringIO()
    with contextlib.redirect_stdout(f), contextlib.redirect_stderr(f):
        kod = xabar.main()
    assert "MAXFIY" not in f.getvalue(), "token chiqib ketdi"
    return kod, f.getvalue()


sys.argv = ["xabar.py"]
os.environ["no_proxy"] = os.environ["NO_PROXY"] = "127.0.0.1"
asl = json.loads(xabar.HOLAT.read_text())
srv = HTTPServer(("127.0.0.1", 0), Soxta)
threading.Thread(target=srv.serve_forever, daemon=True).start()
xabar.ASOS = f"http://127.0.0.1:{srv.server_port}"

assert ishla("", "")[0] == 0 and not KELDI, "sozlanmagan bo'lsa yubormaydi"
kod, chiq = ishla(TOKEN, "77")
assert kod == 0 and KELDI[-1][0] == f"/bot{TOKEN}/sendMessage" and asl["narx_kuni"] in KELDI[-1][1]["text"]
kod, chiq = ishla(TOKEN, "5")
assert kod == 1 and "chat not found" in chiq
srv.shutdown(); srv.server_close()
kod, chiq = ishla(TOKEN, "77")
assert kod == 1 and "ulanib bo'lmadi" in chiq

h = copy.deepcopy(asl)
h["demo_boshlandi"] = True
h["hisob"][0].update(pul=12345.6, toxtagan="2027-02-01")
h["agentlar"]["Auditor"].update(holat="xato", qisqa="Xato topildi: <Demo> & narx")
t = xabar.matn(h)
assert "$12 346 ⛔" in t and "&lt;Demo&gt; &amp; narx" in t and "✅" not in t and t.index("Auditor") < t.index("Demo hisoblar")
h["agentlar"]["Direktor"]["holat"] = "xato"
asos = {"tiker": "GLD", "nom": "Oltin", "xm": "GOLD", "yon": "Sell", "masofa": .04, "xavf": 100.0, "contract": 1, "ishonch": .67}
h["signal"]["kir"] = [asos | {"narx": 3533.6, "stop": 141.34, "lot": 0.7},
                      asos | {"nom": "S&P 500", "xm": "US500Cash", "yon": "Buy", "narx": 7300.0, "stop": 219.0, "lot": 0.0},
                      asos | {"nom": "Neft", "xm": "OILCash", "yon": "Buy", "masofa": .06}]
h["signal"]["ochiq"] = [{"xm": "EURUSD", "yon": "Sell", "yopiladi": True, "foyda": -35.2}, {"xm": "USDJPY", "yon": "Buy", "yopiladi": False, "foyda": 80.0}]
h["signal"].update(yopiq=False, hozir=True, soat="19:35", toxtash=8500, muddat=20)
h["signal"]["tugadi"] = [{"xm": "SILVER", "yon": "Sell", "sabab": "stop", "foyda": -101.4}]
t = xabar.matn(h)
assert "Bugun savdo qilinmaydi" in t and "Lot:" not in t, "xato bo'lsa buyruq chiqmaydi"
h["agentlar"]["Direktor"]["holat"] = "ogoh"
t = xabar.matn(h)
assert "Sell GOLD</b> (Oltin), ishonch 67%" in t and "Lot: <b>0,7</b>" in t and "Stop Loss: <b>3 674,94</b> (ishlasa −$100)" in t and "Take Profit: <b>3 392,26</b>" in t and "SL = narx + 141,34, TP = narx − 141,34" in t
assert "Kirish: <b>hozir</b>" in t and "<b>$8 500</b> ga tushsa" in t
assert t.count("kirmang") == 2 and "Stop 6,0%" in t and "S&amp;P" in t and "Faqat demoda" in t and "Micro hisob uchun" in t
assert "Yoping:</b> Sell EURUSD (hozir −$35)" in t and "Ushlab turamiz: Buy USDJPY $80" in t and "Stop ishladi: Sell SILVER, −$101" in t
h3 = copy.deepcopy(h)
h3["signal"]["yopiq"] = True
assert "bozori bugun yopiq" in xabar.matn(h3) and "Lot:" not in xabar.matn(h3)
h2 = copy.deepcopy(h)
h2["signal"].update(kir=[], ochiq=[], tugadi=[])
assert "kutamiz" in xabar.matn(h2) and "Eng yuqori ishonch" in xabar.matn(h2)
with tempfile.TemporaryDirectory() as d:
    xabar.HOLAT = Path(d) / "yoq.json"
    assert "bajarilmadi" in xabar.matn(None)
print("hammasi o'tdi\n--- bugungi xabar:\n" + xabar.matn(asl) + "\n--- demo yurganda, xato bilan:\n" + t)
