"""holat.json dan qisqa xulosa va kunlik signal (nima, qancha lot, stop qayerda) tuzib, Telegram botga yuboradi. Savdo qilmaydi va buyruq qabul qilmaydi.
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


def pul(x):
    return ("−" if x < 0 else "") + f"${abs(x):,.0f}".replace(",", " ")


def signal(h):
    """Bugungi buyruqlar. Direktor to'xtatgan bo'lsa (Auditor xatosi, eski narx) buyruq ko'rsatilmaydi."""
    s, e, n = h["signal"], html.escape, lambda x, k: f"{x:.{k}f}".replace(".", ",")
    if h["agentlar"]["Direktor"]["holat"] == "xato":
        return ["⛔ <b>Bugun savdo qilinmaydi</b>, avval xato tuzatiladi."]
    q = [f"{'🔔 Stop ishladi' if x['sabab'] == 'stop' else '🎯 Maqsadga yetdi'}: {x['yon']} {x['xm']}, {pul(x['foyda'])}" for x in s["tugadi"]]
    q += [f"✂️ <b>Yoping:</b> {x['yon']} {x['xm']} (hozir {pul(x['foyda'])})" for x in s["ochiq"] if x["yopiladi"]]
    if s["kir"]:
        q.append(f"<b>Yangi savdo</b>, kirish kuni {s['kirish_kuni']}" + (" (dastlabki, ungacha o'zgarishi mumkin)" if s["dastlabki"] else ""))
    if s["kir"]:
        q.append("❗️ <b>Lot faqat XM Micro hisob uchun.</b> Belgi nomi oxirida «micro» bo'lmasa (masalan, EURUSDmicro), bu lotni yozmang: 100 baravargacha katta bo'lib ketishi mumkin.")
    for x in s["kir"]:
        q.append(f"\n{'🟢' if x['yon'] == 'Buy' else '🔴'} <b>{x['yon']} {x['xm']}</b> ({e(x['nom'], False)}), ishonch {x['ishonch']:.0%}")
        if "lot" not in x:
            q.append(f"Stop {n(x['masofa'] * 100, 1)}% uzoqda. Joriy narx olinmadi, lot hisoblanmadi, kirmang.")
        elif not x["lot"]:
            q.append("Hajm 0,1 lotdan kam chiqdi, kirmang.")
        else:
            m, buy = n(x["stop"], 2 if x["narx"] > 20 else 4), x["yon"] == "Buy"
            q.append(f"Lot: <b>{n(x['lot'], 1)}</b> (Micro, Contract size {x['contract']} bo'lsa)")
            q.append(f"Stop: kirish narxidan <b>{m}</b> {'pastda' if buy else 'yuqorida'} (−{pul(x['xavf'])})")
            q.append(f"Foyda maqsadi: <b>{m}</b> {'yuqorida' if buy else 'pastda'}")
    if s["kir"]:
        t = h["sinov"]["ishonch"]
        q.append(f"\n⚠️ Faqat demoda. Tarixda bunday {t['savdolar']} ta savdoning {t['yutuq']:.0%} i foydali bo'lgan, {pul(10000)} dan {pul(t['yakun'] * 10000)} qolgan (2012–2026).")
    else:
        q.append(f"<b>{'Bugun yangi savdo yo‘q' if s['ochiq'] else 'Bugun kirilmaydi, kutamiz'}.</b> Eng yuqori ishonch:")
        q += [f"{x['yon']} {x['xm']}: {x['ishonch']:.0%}" for x in s["kuzat"][:3]]
    ushla = [f"{x['yon']} {x['xm']} {pul(x['foyda'])}" for x in s["ochiq"] if not x["yopiladi"]]
    return q + (["\nUshlab turamiz: " + ", ".join(ushla)] if ushla else [])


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
    q += [*signal(h), ""]
    if h["demo_boshlandi"]:
        q.append("<b>Demo hisoblar</b> (virtual pul)")
        for x in h["hisob"]:
            q.append(f"{e(x['nom'], False)}: {pul(x['pul'])}" + (" ⛔ to'xtatilgan" if x["toxtagan"] else ""))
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
