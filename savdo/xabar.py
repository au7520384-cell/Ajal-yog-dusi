"""holat.json dan qisqa xulosa tuzib, Telegram botga yuboradi. Savdo qilmaydi va buyruq qabul qilmaydi.
Kerak: SAVDO_BOT_TOKEN va SAVDO_CHAT_ID (muhit sozlamasida, kodda emas). Ko'rish: python3 xabar.py --korish"""
import html
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ASOS = "https://api.telegram.org"
OFIS = "https://claude.ai/artifact/YELC3ogyh75chFfovy8QLW"
HOLAT = Path(__file__).parent / "holat.json"


def matn(h):
    """h = holat.json yoki None (kunlik ish yiqilgan bo'lsa)."""
    if not h:
        return "⛔ <b>Savdo ofisi</b>\nBugungi yangilanish bajarilmadi. Sababi Claude'dagi vazifa xabarida."
    e, a, q = html.escape, h["agentlar"], []
    for n in ("Ma'lumot", "Auditor", "Xavf"):
        if a[n]["holat"] in ("xato", "ogoh"):
            q.append(f"{'⛔' if a[n]['holat'] == 'xato' else '⚠️'} <b>{e(n, False)}:</b> {e(a[n]['qisqa'], False)}")
    if q:
        q.append("")
    q.insert(0, f"📊 <b>Savdo ofisi</b> · narxlar {h['narx_kuni']}")
    r = h["reyting"]
    q.append(f"Kirish mumkin: <b>{sum(x['ochiq'] for x in r)} / {len(r)}</b> bozor")
    b = max(r, key=lambda x: x["kuch"])
    q.append(f"Eng kuchlisi: {e(b['nom'], False)} ({b['kuch']:+.1%}), " + ("kirish sharti bajarilgan" if b["ochiq"] else "lekin kirish sharti bajarilmagan"))
    q.append("")
    if h["demo_boshlandi"]:
        q.append("<b>Demo hisoblar</b> (virtual pul)")
        for x in h["hisob"]:
            pul = f"{x['pul']:,.0f}".replace(",", " ")
            q.append(f"{e(x['nom'], False)}: ${pul}" + (" ⛔ to'xtatilgan" if x["toxtagan"] else ""))
    else:
        q.append(e(a["Savdo"]["qisqa"], False))
    if a["Auditor"]["holat"] == "faol":
        q.append(f"\n✅ Auditor: {e(a['Auditor']['qisqa'], False)}")
    return "\n".join(q)


def yubor(token, chat, text):
    s = json.dumps({"chat_id": chat, "text": text, "parse_mode": "HTML",
                    "reply_markup": {"inline_keyboard": [[{"text": "Ofisni ochish", "url": OFIS}]]}}).encode()
    r = urllib.request.Request(f"{ASOS}/bot{token}/sendMessage", s, {"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(r, timeout=20) as j:
            return json.load(j)["ok"], "yuborildi"
    except urllib.error.HTTPError as x:
        try:
            sabab = json.load(x).get("description", "")
        except ValueError:
            sabab = ""
        return False, f"Telegram rad etdi ({x.code}): {sabab}"
    except Exception as x:  # manzilda token bor, shuning uchun xatoning faqat turi aytiladi
        return False, f"Telegramga ulanib bo'lmadi ({type(x).__name__})"


def main():
    t = matn(json.loads(HOLAT.read_text()) if HOLAT.exists() else None)
    if "--korish" in sys.argv:
        print(t)
        return 0
    token, chat = os.environ.get("SAVDO_BOT_TOKEN", "").strip(), os.environ.get("SAVDO_CHAT_ID", "").strip()
    if not token or not chat:
        print("Telegram hali sozlanmagan, xabar yuborilmadi")
        return 0
    ok, sabab = yubor(token, chat, t)
    print("Telegram:", sabab)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
