#!/usr/bin/env python3
"""Ludo cards: the country's name beside the flag, the player's name beside the gift key (the owner, Dec 11:
"Qara bayroqlar yonida isimlar turibdiyu isimni o'rniga davlatlarni nomi yoziladi isimlar esa sovg'a jo'natish qutichani oldiga yoziladi"
= "look, the names stand beside the flags: the countries' names go there instead, and the names go beside the gift box").
 - top row: the flag and the country (countryName: in the player's language); a player with no country keeps his name there (one phone: "1-o'yinchi")
 - bottom row, beside the 🎁 / 💬 key: the name, and under it in small letters what was there (🤖 Bot, my coins, out, connection lost, the colour)
Run once from the repo root: python3 tools/ludo_card_country.py  (it stops if it was applied)."""
import pathlib, sys
f = pathlib.Path("index.html"); s = f.read_text(encoding="utf-8")
if 'class="ld-pn"' in s: sys.exit("already applied")
def rep(old, new):
    global s
    assert s.count(old) == 1, (s.count(old), old[:90]); s = s.replace(old, new)
# (the lines have fixed heights: an emoji name or a smaller long country does not make one card taller or shorter than the others)
# the key of a card: the language too (the country's name is in it)
rep('''p.away, LDU.ava, ldSoc()].join("|");''', '''p.away, LDU.ava, ldSoc(), LANG].join("|");''')
rep('''      el.querySelector(".ld-nm b").textContent = ldName(s);
''', '''      { const nb = el.querySelector(".ld-nm b"), t = p.cc ? countryName(p.cc) || ldName(s) : ldName(s), n = [...t].length; nb.textContent = t; nb.classList.toggle("lg", n > 11 && n <= 16); nb.classList.toggle("xl", n > 16); }   // (the owner, Dec 11: the country beside the flag, the name beside the gift key; a long country name in smaller letters)
''')
rep('''h = mc ? `<span class="coin"></span>${fmt(profile.coins || 0)}` : esc(st.dataset.t || ""); if (st.dataset.h !== h)''',
    '''sub = mc ? `<span class="coin"></span>${fmt(profile.coins || 0)}` : esc(st.dataset.t || ""), h = p.cc ? `<b class="ld-pn">${esc(ldName(s))}</b><small>${sub}</small>` : sub; if (st.dataset.h !== h)''')
rep('''#ldScr .ld-card .ld-st .coin{width:14px;height:14px;vertical-align:-3px;margin-right:2px}
''', '''#ldScr .ld-card .ld-st .coin{width:14px;height:14px;vertical-align:-3px;margin-right:2px}
#ldScr .ld-card .ld-st .ld-pn{display:block;font:800 min(15px,calc(var(--ava) * .1 + 6px))/1.15 system-ui;height:1.15em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#ldScr .ld-card .ld-st small{display:block;font:700 10px/1.15 system-ui;height:1.15em;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#ldScr .ld-card .ld-st small .coin{width:12px;height:12px;vertical-align:-2px}#ldScr .ld-card.rt .ld-st{text-align:right}
#ldScr .ld-card .ld-nm b.lg{font-size:calc((var(--ava) * .17 + 3px) * .84);line-height:calc((var(--ava) * .17 + 3px) * 1.15)}#ldScr .ld-card .ld-nm b.xl{font-size:calc((var(--ava) * .17 + 3px) * .7);line-height:calc((var(--ava) * .17 + 3px) * 1.15)}   /* (the country's name on top, the player's name beside the 🎁 / 💬 key: the owner, Dec 11) */
''')
# the countries' Uzbek names: a browser has none (Chromium gives "Ghana" for "uz": 166 of the 199 names were English), so the game keeps CLDR's own (made by Node's full ICU:
# new Intl.DisplayNames(["uz"], {type: "region"}); the short form for HK, MO, PS, US); every other language keeps the browser's names
CC_UZ = "AF:Afgʻoniston|AL:Albaniya|DZ:Jazoir|AD:Andorra|AO:Angola|AG:Antigua va Barbuda|AR:Argentina|AM:Armaniston|AU:Avstraliya|AT:Avstriya|AZ:Ozarbayjon|BS:Bagama orollari|BH:Bahrayn|BD:Bangladesh|BB:Barbados|BY:Belarus|BE:Belgiya|BZ:Beliz|BJ:Benin|BT:Butan|BO:Boliviya|BA:Bosniya va Gertsegovina|BW:Botsvana|BR:Braziliya|BN:Bruney|BG:Bolgariya|BF:Burkina-Faso|BI:Burundi|KH:Kambodja|CM:Kamerun|CA:Kanada|CV:Kabo-Verde|CF:Markaziy Afrika Respublikasi|TD:Chad|CL:Chili|CN:Xitoy|CO:Kolumbiya|KM:Komor orollari|CG:Kongo – Brazzavil|CD:Kongo – Kinshasa|CR:Kosta-Rika|CI:Kot-d’Ivuar|HR:Xorvatiya|CU:Kuba|CY:Kipr|CZ:Chexiya|DK:Daniya|DJ:Jibuti|DM:Dominika|DO:Dominikan Respublikasi|EC:Ekvador|EG:Misr|SV:Salvador|GQ:Ekvatorial Gvineya|ER:Eritreya|EE:Estoniya|SZ:Svazilend|ET:Efiopiya|FJ:Fiji|FI:Finlandiya|FR:Fransiya|GA:Gabon|GM:Gambiya|GE:Gruziya|DE:Germaniya|GH:Gana|GR:Gretsiya|GD:Grenada|GT:Gvatemala|GN:Gvineya|GW:Gvineya-Bisau|GY:Gayana|HT:Gaiti|HN:Gonduras|HK:Gonkong|HU:Vengriya|IS:Islandiya|IN:Hindiston|ID:Indoneziya|IR:Eron|IQ:Iroq|IE:Irlandiya|IL:Isroil|IT:Italiya|JM:Yamayka|JP:Yaponiya|JO:Iordaniya|KZ:Qozogʻiston|KE:Keniya|KI:Kiribati|KW:Quvayt|KG:Qirgʻiziston|LA:Laos|LV:Latviya|LB:Livan|LS:Lesoto|LR:Liberiya|LY:Liviya|LI:Lixtenshteyn|LT:Litva|LU:Lyuksemburg|MO:Makao|MG:Madagaskar|MW:Malavi|MY:Malayziya|MV:Maldiv orollari|ML:Mali|MT:Malta|MH:Marshall orollari|MR:Mavritaniya|MU:Mavrikiy|MX:Meksika|FM:Mikroneziya|MD:Moldova|MC:Monako|MN:Mongoliya|ME:Chernogoriya|MA:Marokash|MZ:Mozambik|MM:Myanma (Birma)|NA:Namibiya|NR:Nauru|NP:Nepal|NL:Niderlandiya|NZ:Yangi Zelandiya|NI:Nikaragua|NE:Niger|NG:Nigeriya|KP:Shimoliy Koreya|MK:Shimoliy Makedoniya|NO:Norvegiya|OM:Ummon|PK:Pokiston|PW:Palau|PS:Falastin|PA:Panama|PG:Papua – Yangi Gvineya|PY:Paragvay|PE:Peru|PH:Filippin|PL:Polsha|PT:Portugaliya|PR:Puerto-Riko|QA:Qatar|RO:Ruminiya|RU:Rossiya|RW:Ruanda|KN:Sent-Kits va Nevis|LC:Sent-Lyusiya|VC:Sent-Vinsent va Grenadin|WS:Samoa|SM:San-Marino|ST:San-Tome va Prinsipi|SA:Saudiya Arabistoni|SN:Senegal|RS:Serbiya|SC:Seyshel orollari|SL:Syerra-Leone|SG:Singapur|SK:Slovakiya|SI:Sloveniya|SB:Solomon orollari|SO:Somali|ZA:Janubiy Afrika Respublikasi|KR:Janubiy Koreya|SS:Janubiy Sudan|ES:Ispaniya|LK:Shri-Lanka|SD:Sudan|SR:Surinam|SE:Shvetsiya|CH:Shveytsariya|SY:Suriya|TW:Tayvan|TJ:Tojikiston|TZ:Tanzaniya|TH:Tailand|TL:Timor-Leste|TG:Togo|TO:Tonga|TT:Trinidad va Tobago|TN:Tunis|TR:Turkiya|TM:Turkmaniston|TV:Tuvalu|UG:Uganda|UA:Ukraina|AE:Birlashgan Arab Amirliklari|GB:Buyuk Britaniya|US:AQSH|UY:Urugvay|UZ:Oʻzbekiston|VU:Vanuatu|VA:Vatikan|VE:Venesuela|VN:Vyetnam|YE:Yaman|ZM:Zambiya|ZW:Zimbabve"
rep('''function countryName(cc) {
''', '''const CC_UZ = Object.fromEntries("''' + CC_UZ + '''".split("|").map(x => x.split(":")));   // (the countries' Uzbek names: a browser's are English, Chromium gave "Ghana" for 166 of 199; tools/ludo_card_country.py)
function countryName(cc) {
if (LANG === "uz" && CC_UZ[cc]) return CC_UZ[cc];
''')
f.write_text(s, encoding="utf-8"); print("ok")
