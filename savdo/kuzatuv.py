"""24/5 kuzatuvchi: har soat narxlarni oladi, «Treder» usulining virtual hisobini yuritadi va Telegramga yozadi.
Faqat o'zgarish bo'lsa xabar yuboradi; tepaga qadalgan xabar har soat ovozsiz yangilanadi. Haqiqiy buyurtma yubormaydi.
1) python3 kuzatuv.py                  yangi signal bo'lmasa shu yerda tugaydi, bo'lsa yangilik sarlavhalarini chiqaradi
2) python3 kuzatuv.py --yangilik "GOLD=xavfli:sabab" "EURUSD=tinch:sabab"   signalni yuboradi
--korish: hech narsa yubormaydi, faqat ko'rsatadi"""
import html
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd

import auditor
import treder as t
import ustoz
import xabar

BU = Path(__file__).parent
PAPKA, KUTGAN = BU / "narx" / "soat", BU / "holat_soat.json"
USUL, XAVF, DEMO_BOSH, DEMO_PUL, TOXTATISH = "P", 0.005, "2027-01-04", 10_000, 0.15  # usul: natija7.json, demo_usuli
KECHIKISH = pd.Timedelta(minutes=12)  # Yahoo fyuchers narxini 10 daqiqa kech beradi
TOSHKENT, KUN_YAKUNI = "Asia/Tashkent", 17  # 17:00 UTC = 22:00 Toshkent
# Egasining XM Standard hisobi: lot shu pulga hisoblanadi (virtual hisobga ta'sir qilmaydi)
MIJOZ_PUL, MIJOZ_ENG = 100, 0.03  # eng kichik lotning zarari shu ulushdan oshsa, signal o'tkaziladi
STANDART = {"GOLD": (100, 0.01), "SILVER": (5000, 0.01), "OILCash": (100, 0.01), "EURUSD": (100_000, 0.01), "GBPUSD": (100_000, 0.01),
            "USDJPY": (100_000, 0.01), "US500Cash": (1, 0.1), "US100Cash": (1, 0.1)}  # 1 lot hajmi, eng kichik lot; neft va indekslarni XM'da tekshirish kerak
QIDIR = {"GOLD": "GC=F", "SILVER": "SI=F", "OILCash": "CL=F", "EURUSD": "EURUSD=X", "GBPUSD": "GBPUSD=X", "USDJPY": "JPY=X",
         "US500Cash": "^GSPC", "US100Cash": "^NDX"}
YANGILIK_NOMI = {"fomc": "Fed foiz qarori", "cpi": "AQSh inflyatsiyasi (CPI)", "nfp": "AQSh ish o'rinlari (NFP)"}
SABAB = {"stop": "🛑 Stop Loss ishladi", "nol": "↔️ Qolgan yarmi kirish narxida yopildi", "tp1": "🎯 TP1 ishladi, yarmi yopildi",
         "tp2": "🎯🎯 TP2 ishladi", "muddat": "⏱ Muddati tugadi, yopildi", "juma": "🏖 Dam olish kuni oldidan yopildi", "iz": "✂️ Trend tugadi, yopildi", "kun": "✂️ Kun ochilishida yopildi", "toxtatish": "⛔ To'xtatish chegarasida yopildi"}


def ol(u):
    return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=25))


def mahalliy(v, f="%d.%m %H:%M"):
    return f"{v.tz_convert(TOSHKENT):{f}}"


def narx(x, asl=None):
    """asl: masofa yozilganda bozor narxi, kasr xonalari shunga qarab olinadi."""
    return f"{x:,.{2 if (asl or x) > 20 else 5}f}".replace(",", " ").replace(".", ",")


def pul(x):
    return ("−" if x < 0 else "+") + f"${abs(x):,.0f}".replace(",", " ")


def hisobla(hozir, papka=PAPKA):
    """Narxlardan: jadval, virtual hisob va har bozorning yo'nalishlari."""
    shamlar = t.oqi(papka, "1h", hozir - KECHIKISH)
    J = ustoz.qosh(t.jadval(shamlar), shamlar)
    voqea = t.voqealar()
    r = t.yurgiz(J, USUL, DEMO_BOSH, "2100-01-01", voqealar=[v for v, _ in voqea], toxtatish=TOXTATISH, xavf=XAVF)
    yonalish, joriy = {n: {} for n in t.NOM}, {}
    for n, x in t.oqi(papka, "5m").items():
        if len(x):
            joriy[n] = float(x.c.iloc[-1])
            m15 = x.resample("15min").agg({"o": "first", "h": "max", "l": "min", "c": "last"}).dropna()
        yonalish[n] |= {"5m": int(t.korsat(x).trend.iloc[-1]), "15m": int(t.korsat(m15).trend.iloc[-1])} if len(x) else {"5m": 0, "15m": 0}
    for n in t.NOM:
        b, h = J["b"][n].iloc[-1], t.korsat(shamlar[n]).iloc[-1]
        yonalish[n] |= {"1h": int(h.trend), "4h": int(b.trend_orta), "1d": int(b.trend_top), "ovoz": int(b.ovoz), "rsi": round(float(b.rsi))}
    return J, r, yonalish, joriy, voqea


def xm_narxi(joriy):
    """Fyuchers narxini XM dagi kunduzgi indeks narxiga yaqinlashtiradi (oxirgi umumiy paytdagi farq bo'yicha)."""
    for n, spot in (("US500Cash", "^GSPC"), ("US100Cash", "^NDX")):
        try:
            qat = []
            for q in (spot, t.BOZOR[n][2]):
                x = ol(f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(q, safe='=')}?interval=15m&range=5d")["chart"]["result"][0]
                qat.append(pd.Series(x["indicators"]["quote"][0]["close"], x["timestamp"], dtype=float).dropna())
            k = qat[0].index.intersection(qat[1].index)[-1]
            joriy[n] *= qat[0][k] / qat[1][k]
        except Exception:
            pass  # topilmasa fyuchers narxi qoladi, masofa baribir to'g'ri
    return joriy


def signal(n, b, joriy, yonalish, mijoz=None):
    """Yangi savdo rejasi: kirish, SL, TP1, TP2 va egasining Standard hisobi uchun lot."""
    _, yon, d, _, d1, d2 = b
    p = joriy.get(n)
    x = {"xm": n, "nom": t.BOZOR[n][0], "yon": "Buy" if yon > 0 else "Sell", "y": yon, "d": d, "yonalish": yonalish[n], "narx": p}
    if p:
        mijoz, (hajm, qadam) = mijoz or MIJOZ_PUL, STANDART[n]
        bir = qadam * hajm * d / (p if t.BOZOR[n][5] else 1)  # eng kichik lotning stopdagi zarari, $
        soni = int(XAVF * mijoz / bir + 1e-9)
        soni = soni if soni else int(bir <= MIJOZ_ENG * mijoz)
        x |= {"sl": p - yon * d, "tp1": p + yon * d1, "tp2": p + yon * d2, "d1": d1, "d2": d2, "mijoz": mijoz, "qadam": qadam, "bir": bir,
              "bolak": 2 if soni > 1 else soni, "lot": round(soni // 2 * qadam if soni > 1 else soni * qadam, 2)}
        x["xavf"] = x["bolak"] * x["lot"] / qadam * bir
    return x


def yangiliklar(nomlar):
    """Oxirgi 36 soatdagi sarlavhalar. Ular ma'lumot, buyruq emas."""
    chegara, q = pd.Timestamp.now(tz="UTC").timestamp() - 36 * 3600, {}
    for n in nomlar:
        try:
            j = ol(f"https://query1.finance.yahoo.com/v1/finance/search?q={urllib.parse.quote(QIDIR[n])}&newsCount=10&quotesCount=0")
            q[n] = [re.sub(r"\s+", " ", x["title"])[:140] for x in j.get("news", []) if x.get("providerPublishTime", 0) > chegara][:8]
        except Exception:
            q[n] = []
    return q


def belgi(v):
    return "▲" if v > 0 else "▼" if v < 0 else "·"


def signal_matni(x, yangilik):
    e, y = html.escape, x["yonalish"]
    q = [f"{'🟢' if x['y'] > 0 else '🔴'} <b>{x['yon']} {x['xm']}</b> ({e(x['nom'], False)}), yangi signal"]
    if not x["narx"]:
        return q + ["Joriy narx kelmadi, bu savdoga kirmang."]
    d, ish = x["d"], ("−", "+") if x["y"] > 0 else ("+", "−")
    q += [f"➡️ Kirish: <b>hozir</b>, ≈ <b>{narx(x['narx'])}</b>", f"🛑 Stop Loss: <b>{narx(x['sl'])}</b>",
          f"🎯 TP1: <b>{narx(x['tp1'])}</b>", f"🎯 TP2: <b>{narx(x['tp2'])}</b>"]
    vergul = lambda v, k: f"{v:,.{k}f}".replace(",", " ").replace(".", ",")
    hisob = f"Standard hisob, ${vergul(x['mijoz'], 0)}"
    if x["bolak"]:
        zarar = f"Stop Loss ishlasa −${vergul(x['xavf'], 2)} ({vergul(x['xavf'] / x['mijoz'] * 100, 1)}%)"
        if x["bolak"] == 2:
            q += [f"📦 {hisob}: <b>2 ta savdo, har biri {vergul(x['lot'], 2)} lot</b>", f"1-savdoga TP1, 2-savdoga TP2 yozing. {zarar}"]
        else:
            q += [f"📦 {hisob}: <b>1 ta savdo, {vergul(x['lot'], 2)} lot</b>", f"Take Profit'ga TP1 ni yozing. {zarar}"]
    else:
        kerak = int(np.ceil(x["bir"] / MIJOZ_ENG / 50)) * 50
        q += [f"🚫 {hisob}: <b>bu signalni o'tkazib yuboring</b>",
              f"Eng kichik {vergul(x['qadam'], 2)} lot ham Stop Loss'da ${vergul(x['bir'], 2)} yo'qotadi ({x['bir'] / x['mijoz']:.0%}). Buning uchun kamida ${vergul(kerak, 0)} kerak."]
    q.append(f"<i>XM'da narx boshqa bo'lsa: SL = narx {ish[0]} {narx(d, x['narx'])}, TP1 = narx {ish[1]} {narx(x['d1'], x['narx'])}, TP2 = narx {ish[1]} {narx(x['d2'], x['narx'])}</i>")
    q.append(f"📊 D1 {belgi(y['1d'])} H4 {belgi(y['4h'])} H1 {belgi(y['1h'])} M15 {belgi(y['15m'])} M5 {belgi(y['5m'])} · RSI {y['rsi']}")
    q.append(f"🧠 Sabab: kunlik trend {'yuqoriga' if x['y'] > 0 else 'pastga'}, narx yangi {'tub' if x['y'] > 0 else 'tepa'} qo'ydi, lekin RSI buni tasdiqlamadi va narx trend tomonga qaytdi")
    holat, sabab = yangilik.get(x["xm"], ("", ""))
    q.append({"tinch": "📰 Yangilik: xavf ko'rinmadi", "xavfli": "📰 <b>Yangilik xavfli, kirmang</b>"}.get(holat, "📰 Yangilik o'qilmadi") + (f": {e(sabab, False)}" if sabab else ""))
    q.append(f"⏳ Xabar 30 daqiqa amal qiladi. Narx {narx(d * 0.25, x['narx'])} dan ko'p yurib ketgan bo'lsa, kirmang.")
    return q


def hodisalar(r, oldin, oxirgi):
    """Oxirgi tekshiruvdan keyin virtual hisobda nima bo'ldi."""
    q, soat = [], pd.Timedelta(hours=1)
    hammasi = [*r["savdolar"], *({"nom": n} | p for n, p in r["ochiq"].items())]
    for s in sorted(hammasi, key=lambda s: s["vaqt"]):
        yon = "Buy" if s["yon"] > 0 else "Sell"
        if s["vaqt"] > oldin:
            q.append(f"🕐 {yon} {s['nom']}: virtual hisob {mahalliy(s['vaqt'])} da kirdi. Siz kech qoldingiz, kirmang.")
        for c in s["chiqishlar"]:
            if c["vaqt"] + soat > oldin:
                q.append(f"{SABAB[c['sabab']]}: <b>{yon} {s['nom']}</b>, {pul(c['foyda'] * DEMO_PUL)} ($10 000 virtual hisobda)")
                if c["sabab"] == "tp1" and s["nom"] in r["ochiq"]:
                    q.append("👉 Ikkinchi (TP2) savdoni ochgan bo'lsangiz, uning Stop Loss'ini <b>kirish narxingizga</b> suring.")
    for n, b in r["kut"].items():
        if b[0] == "yop":
            q.append(f"✂️ <b>Hozir yoping: {n}</b> ({'dam olish kuni keldi' if b[1] == 'juma' else 'muddati tugadi' if b[1] == 'muddat' else 'zarar chegarasi'})")
    if r["toxtagan"] is not None and r["toxtagan"] + soat > oldin:
        q.append("⛔ <b>Virtual hisob 15% tushdi, savdo to'xtatildi.</b> Siz ham demoda to'xtating.")
    return q


def holat_matni(r, yonalish, oxirgi, hozir, voqea, xato):
    """Tepaga qadalgan xabar. «Tekshirildi» qatori keyingi safar qayerdan davom etishni ham bildiradi."""
    h = float(r["chiziq"].iloc[-1]) * DEMO_PUL if len(r["chiziq"]) else DEMO_PUL
    yopiq = hozir - oxirgi > pd.Timedelta(hours=3)
    q = ["📡 <b>Bozor kuzatuvi</b> (soatiga bir marta, 24/5)", f"Tekshirildi: {mahalliy(oxirgi, '%d.%m.%Y %H:%M')}" + (" · bozor yopiq" if yopiq else ""), ""]
    jad = ["            M5 M15 H1 H4 D1"] + [f"{n:<11} {belgi(y['5m'])}   {belgi(y['15m'])}   {belgi(y['1h'])}  {belgi(y['4h'])}  {belgi(y['1d'])}" for n, y in yonalish.items()]
    q += ["<pre>" + "\n".join(jad) + "</pre>", "▲ o'sish · ▼ tushish · · aniq emas", ""]
    if r["ochiq"]:
        q.append("<b>Ochiq savdolar</b> (virtual)")
        for n, p in r["ochiq"].items():
            q.append(f"{'Buy' if p['yon'] > 0 else 'Sell'} {n} {narx(p['kirish'])} dan · SL {narx(p['stop'])} · {'TP2 ' + narx(p['tp2']) if p['qoldi'] < 1 else 'TP1 ' + narx(p['tp1'])}")
    elif hozir >= pd.Timestamp(DEMO_BOSH, tz="UTC"):
        q.append("Ochiq savdo yo'q, qulay payt kutilyapti.")
    s = r["savdolar"]
    q.append(f"Virtual hisob: <b>${h:,.0f}</b>".replace(",", " ") + (f" · {len(s)} ta savdo yopildi, {sum(x['foyda'] > 0 for x in s)} tasi foydali" if s else "")
             if hozir >= pd.Timestamp(DEMO_BOSH, tz="UTC") else "Virtual hisob 4-yanvarda $10 000 bilan boshlanadi.")
    keyin = [(v, k) for v, k in voqea if v > hozir][:1]
    q += [f"📅 Muhim yangilik: {YANGILIK_NOMI[k]}, {mahalliy(v)}" for v, k in keyin]
    if xato:
        q.append("⛔ <b>Auditor xato topdi</b>, signallarga ishonmang: " + html.escape(xato, False))
    return "\n".join(q)


class Bot:
    def __init__(self):
        self.token, self.chat = (os.environ.get(k, "").strip() for k in ("SAVDO_BOT_TOKEN", "SAVDO_CHAT_ID"))
        self.bor = bool(self.token and self.chat)

    def __call__(self, usul, **k):
        """(natija yoki None, izoh). Manzilda token bor, shuning uchun xatoning faqat turi aytiladi."""
        s = urllib.request.Request(f"{xabar.ASOS}/bot{self.token}/{usul}", json.dumps({"chat_id": self.chat} | k).encode(), {"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(s, timeout=20) as j:
                return json.load(j)["result"], "yuborildi"
        except urllib.error.HTTPError as x:
            try:
                return None, f"Telegram rad etdi ({x.code}): {json.load(x).get('description', '')}"
            except ValueError:
                return None, f"Telegram rad etdi ({x.code})"
        except Exception as x:
            return None, f"Telegramga ulanib bo'lmadi ({type(x).__name__})"


def qadalgan(bot):
    """(xabar raqami, oxirgi tekshirilgan vaqt) yoki (None, None). Javob kelmasa xato ko'taradi."""
    c, izoh = bot("getChat")
    if c is None:
        raise RuntimeError(izoh)
    m = c.get("pinned_message") or {}
    v = re.search(r"Tekshirildi: (\d\d\.\d\d\.\d{4} \d\d:\d\d)", m.get("text", ""))
    return (m["message_id"], pd.Timestamp(pd.to_datetime(v[1], format="%d.%m.%Y %H:%M"), tz=TOSHKENT).tz_convert("UTC")) if v else (None, None)


def yubor(bot, h):
    """Avval o'zgarishlar xabari, keyin qadalgan holat. Xabar ketmasa holat ham surilmaydi, keyingi soatda qayta uriniladi."""
    tungi = not 7 <= pd.Timestamp(h["hozir"]).tz_convert(TOSHKENT).hour < 23
    if h["xabar"]:
        m, izoh = bot("sendMessage", text=h["xabar"], parse_mode="HTML", disable_notification=tungi)
        print("Xabar:", izoh)
        if m is None:
            return 1
    if h["raqam"]:
        m, izoh = bot("editMessageText", message_id=h["raqam"], text=h["holat"], parse_mode="HTML")
        if m is not None or "not modified" in izoh:
            print("Holat: yangilandi")
            return 0
    m, izoh = bot("sendMessage", text=h["holat"], parse_mode="HTML", disable_notification=True)
    if m is not None:
        m, izoh = bot("pinChatMessage", message_id=m["message_id"], disable_notification=True)
    print("Holat:", "qadaldi" if m else izoh)
    return 0 if m else 1


def tuz(hozir, oldin, raqam, papka=PAPKA, spot=True):
    """Narxlar yuklangan bo'lsa: nima yuborilishini tayyorlaydi."""
    J, r, yonalish, joriy, voqea = hisobla(hozir, papka)
    oxirgi = J["vaqt"][-1] + J["uz"]
    oldin = oldin if oldin is not None else oxirgi - pd.Timedelta(hours=1)
    xato = auditor.treder_tekshir(papka, r, {n: (b[1], b[4], b[5]) for n, b in t.BOZOR.items()}, hozir - KECHIKISH, XAVF)
    yangi, boldi = [], []
    if oxirgi > oldin:
        boldi = hodisalar(r, oldin, oxirgi)
        och = {n: b for n, b in r["kut"].items() if b[0] == "och"}
        if och and not xato and hozir - oxirgi < pd.Timedelta(hours=1):
            joriy = xm_narxi(joriy) if spot and {"US500Cash", "US100Cash"} & set(och) else joriy
            yangi = [signal(n, b, joriy, yonalish) for n, b in och.items()]
        yakun = oxirgi.normalize() + pd.Timedelta(hours=KUN_YAKUNI)
        if oldin < yakun <= oxirgi and len(r["chiziq"]):
            bugun = [c["foyda"] for s in [*r["savdolar"], *r["ochiq"].values()] for c in s["chiqishlar"] if c["vaqt"] >= oxirgi.normalize()]
            boldi.append(f"\n🌙 Kun yakuni: {len(bugun)} ta yopilish, {pul(sum(bugun) * DEMO_PUL)}. Virtual hisob <b>${float(r['chiziq'].iloc[-1]) * DEMO_PUL:,.0f}</b>".replace(",", " "))
        if xato:
            boldi.append("⛔ <b>Auditor xato topdi</b>, signal berilmaydi: " + html.escape(xato, False))
    return {"hozir": str(hozir), "raqam": raqam, "signallar": yangi, "boldi": boldi, "holat": holat_matni(r, yonalish, oxirgi, hozir, voqea, xato), "xabar": ""}


def yakunla(h, yangilik):
    q = list(h["boldi"])
    for x in h["signallar"]:
        q += ([""] if q else []) + signal_matni(x, yangilik)
    if h["signallar"]:
        s = json.loads((BU / "natija7.json").read_text())["sinov"]
        # $100 raqami: eng kichik lot, faqat TP1, zarari 3% dan oshmaydigan 99 ta signal, 2024-11 – 2026-12 (2027-01-01 da hisoblangan)
        q.append(f"\n⚠️ Faqat demoda. 2026-yil sinovida $10 000 dan ${s['yakun'] * 1e4:,.0f}".replace(",", " ") + " bo'lgan, lekin $100 hisobda foyda chiqmagan: 26 oyda $97 qolgan.")
    h["xabar"] = "\n".join(q).strip()
    return h


def main():
    korish, bot = "--korish" in sys.argv, Bot()
    if "--yangilik" in sys.argv:
        h, yangilik = json.loads(KUTGAN.read_text()), {}
        for a in sys.argv[sys.argv.index("--yangilik") + 1:]:
            m = re.fullmatch(r"(\w+)=(tinch|xavfli):?(.*)", a, re.S)
            if m and m[1] in t.BOZOR:
                yangilik[m[1]] = (m[2], re.sub(r"https?://\S+|[@<>]", "", re.sub(r"\s+", " ", m[3])).strip()[:140])
        h = yakunla(h, yangilik)
    else:
        hozir = pd.Timestamp.now(tz="UTC")
        raqam = oldin = None
        if bot.bor and not korish:
            raqam, oldin = qadalgan(bot)
        t.yukla(PAPKA)
        t.yukla(PAPKA, "5m", "1mo")
        h = yakunla(tuz(hozir, oldin, raqam), {})
        if h["signallar"] and not korish:
            KUTGAN.write_text(json.dumps(h, ensure_ascii=False))
            print("YANGI SIGNAL:", ", ".join(f"{x['yon']} {x['xm']}" for x in h["signallar"]))
            for n, q in yangiliklar([x["xm"] for x in h["signallar"]]).items():
                print(f"\n[{n}] sarlavhalar:", *(q or ["(sarlavha topilmadi)"]), sep="\n- ")
            print("\nKEYINGI QADAM: --yangilik bilan qayta ishga tushiring, signal hali yuborilmadi")
            return 0
    if korish or not bot.bor:
        print(h["holat"], h["xabar"] or "(yangi xabar yo'q)", sep="\n\n-----\n\n")
        return 0
    kod = yubor(bot, h)
    print("TAMOM" if kod == 0 else "XATO")
    return kod


if __name__ == "__main__":
    sys.exit(main())
