"""holat.json dan qisqa xulosa va kunlik signal (nima, qancha lot, stop qayerda) tuzib, Telegram botga yuboradi. Savdo qilmaydi va buyruq qabul qilmaydi.
Kerak: SAVDO_BOT_TOKEN va SAVDO_CHAT_ID (muhit sozlamasida, kodda emas). Ko'rish: python3 xabar.py --korish
--xato: faqat xato bo'lsa yuboradi (kundalik signal endi kuzatuv.py dan keladi)"""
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
    kir = [] if s["yopiq"] else s["kir"]
    if s["yopiq"]:
        q.append("🏖 <b>AQSh bozori bugun yopiq</b> (yoki narx kelmadi). Yangi savdoga kirmang.")
    if kir:
        vaqt = "<b>hozir</b>, bozor narxida" if s["hozir"] else f"{s['kirish_kuni']} kuni soat <b>{s['soat']}</b> (Toshkent), bozor narxida"
        q.append(f"<b>Yangi savdo.</b> Kirish: {vaqt}" + (" (dastlabki, ungacha o'zgarishi mumkin)" if s["dastlabki"] else ""))
    if kir:
        q.append("❗️ <b>Lot faqat XM Micro hisob uchun.</b> Belgi nomi oxirida «micro» bo'lmasa (masalan, EURUSDmicro), bu lotni yozmang: 100 baravargacha katta bo'lib ketishi mumkin.")
    for x in kir:
        q.append(f"\n{'🟢' if x['yon'] == 'Buy' else '🔴'} <b>{x['yon']} {x['xm']}</b> ({e(x['nom'], False)}), ishonch {x['ishonch']:.0%}")
        if "lot" not in x:
            q.append(f"Stop {n(x['masofa'] * 100, 1)}% uzoqda. Joriy narx olinmadi, bu savdoga kirmang.")
        elif not x["lot"]:
            q.append("Hajm 0,1 lotdan kam chiqdi, bu savdoni o'tkazib yuboring (kirmang).")
        else:
            p, d, buy = x["narx"], x["stop"], x["yon"] == "Buy"
            f = lambda v: f"{v:,.{2 if p > 20 else 4}f}".replace(",", " ").replace(".", ",")
            sl, tp = (p - d, p + d) if buy else (p + d, p - d)
            q.append(f"Lot: <b>{n(x['lot'], 1)}</b> (Micro, Contract size {x['contract']} bo'lsa)")
            q.append(f"➡️ Kirish: <b>{x['yon']}</b>, narx ≈ <b>{f(p)}</b>")
            q.append(f"🛑 Stop Loss: <b>{f(sl)}</b> (ishlasa −{pul(x['xavf'])})")
            q.append(f"🎯 Take Profit: <b>{f(tp)}</b> (ishlasa +{pul(x['xavf'])} atrofida)")
            q.append(f"<i>XM'da narx boshqa bo'lsa: SL = narx {'−' if buy else '+'} {f(d)}, TP = narx {'+' if buy else '−'} {f(d)}</i>")
    if kir or s["ochiq"]:
        q.append(f"\n⏱ {s['muddat']} savdo kunida SL ham, TP ham ishlamasa, bot «Yoping» deb yozadi. SL va TP ni surmang.")
        q.append(f"⛔ $10 000 hisob <b>{pul(s['toxtash'])}</b> ga tushsa, hammasini yoping va savdoni to'xtating.")
    if kir:
        t = h["sinov"]["ishonch"]
        q.append(f"\n⚠️ Faqat demoda. Tarixda bunday {t['savdolar']} ta savdoning {t['yutuq']:.0%} i foydali bo'lgan, {pul(10000)} dan {pul(t['yakun'] * 10000)} qolgan (2012–2026).")
    elif not s["yopiq"]:
        q.append(f"<b>{'Bugun yangi savdo yo‘q' if s['ochiq'] else 'Bugun kirilmaydi, kutamiz'}.</b> Eng yuqori ishonch:")
        q += [f"{x['yon']} {x['xm']}: {x['ishonch']:.0%}" for x in s["kuzat"][:3]]
    ushla = [f"{x['yon']} {x['xm']} {pul(x['foyda'])}" for x in s["ochiq"] if not x["yopiladi"]]
    return q + (["\nUshlab turamiz: " + ", ".join(ushla) + " (SL va TP o'zgarmaydi)"] if ushla else [])


def matn(h):
    """h = holat.json yoki None (kunlik ish yiqilgan bo'lsa)."""
    if not h:
        return "⛔ <b>Savdo ofisi</b>\nBugungi yangilanish bajarilmadi. Sababi Claude'dagi vazifa xabarida."
    e, a, q = html.escape, h["agentlar"], []
    for n in ("Ma'lumot", "Auditor", "Kuzatuvchi", "Xavf"):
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
    h = json.loads(HOLAT.read_text()) if HOLAT.exists() else None
    if "--xato" in sys.argv and h and not any(h["agentlar"][a]["holat"] == "xato" for a in ("Ma'lumot", "Auditor", "Direktor", "Kuzatuvchi")):
        print("Xato yo'q, xabar kerak emas")
        return 0
    t = matn(h)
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
