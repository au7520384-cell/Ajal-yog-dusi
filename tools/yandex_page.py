#!/usr/bin/env python3
"""The Yandex Games page (tools/build_yandex.py): patch(html) takes the light page of tools/build_web.py (BEFORE its static text is moved out of the markup) and gives the page for the Yandex zip.
What Yandex asks and where it is met: README, "Yandex Games". Every change is checked (sub): when index.html changes a line that is patched here the build stops and names it.
The parts: tools/yandex/head.js (SDK start, saved game), tools/yandex/layer.js (the game's own Yandex layer: offline modes, ads, GameplayAPI, screens without online / purchases), tools/yandex/layer.css, tools/yandex/texts.json (texts the game had in English only)."""
import html as H, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import portal_html, portal_pause, y8_page

NAME = "Royal Billiard 8"   # the name in the Yandex draft: the same everywhere (requirement 5.1)
NO_CITY = ["ist", "tas", "cas", "rio", "mos", "bkk", "jak", "mex", "lis"]   # their pictures show mosques, temples, churches, a statue of Christ (3.4.5: no religious images)
NO_AV = [309, 326, 329, 337, 363, 373, 424, 436, 447, 448, 454, 459, 462, 464, 465]   # avatars that are not offered here: religious clothes, skulls, a wizard and a goddess, two that look like known characters (3.4.5, 3.5)
NEW_EMOJI = ["🪙", "🥷", "🪑", "🧊", "🟢", "🟡", "🥰", "🥳", "🥶", "🥺", "🥿", "🧁", "🧩", "🧱", "🧹", "🧾", "🧿", "♟️"]   # the signs of 2018 and later that the page uses (Emoji 11+)
NO_GO = ["clubsScr", "friendsScr", "leader", "inbox", "liveScr", "openScr", "lbScr", "eloScr"]   # screens of the game server: nothing leads there


def _read(n): return open(os.path.join(HERE, "yandex", n), encoding="utf-8").read()


def labels_back(html):
    """tools/build_web.py has already moved the static labels out of the markup: put them back IN MEMORY, so the patches below can name them; tools/build_yandex.py moves all of them (ours too) out again before the page is written (CLAUDE.md rule 1)"""
    m = portal_html.SEN_RE.search(html); sen = json.loads(m.group(1))
    i = html.rindex("<meta http-equiv=", 0, m.start()); html = html[:i] + html[m.end():]
    S = portal_html.SEP
    html = re.sub(S + r"a(\d+)" + S, lambda k: H.escape(sen[int(k.group(1))], quote=False).replace('"', "&quot;"), html)
    return re.sub(S + r"(\d+)" + S, lambda k: H.escape(sen[int(k.group(1))], quote=False), html)


def js_code(s):
    """a script file without its full-line comments (they are for us, not for the package)"""
    return "\n".join(l for l in s.split("\n") if not l.lstrip().startswith("//")).strip() + "\n"


LOADER = """
<script>
(function () {
var go = function () {
  var t = document.getElementById("b8main"); if (!t) return;
  var s = document.createElement("script"); s.text = t.textContent; t.parentNode.removeChild(t);
  document.body.appendChild(s);
  if (document.readyState === "complete") { try { window.dispatchEvent(new Event("load")); } catch (e) {} }
};
(window.__B8_READY || Promise.resolve()).then(go, go);
})();
</script>"""


def patch(html):
    def sub(old, new, n=1):
        nonlocal html
        have = html.count(old)
        if have != n: raise SystemExit(f"tools/yandex_page.py: {have} (not {n}) times in the page, the Yandex change does not fit any more: {old[:140]!r}")
        html = html.replace(old, new)

    def cut(a, b, new="", what=""):   # from the text a to the end of the text b
        nonlocal html
        if html.count(a) != 1: raise SystemExit(f"tools/yandex_page.py: {html.count(a)} times: {what or a[:100]!r}")
        i = html.index(a); j = html.index(b, i + len(a)) + len(b)
        html = html[:i] + new + html[j:]

    # ---- the head: the SDK first (1.19.1: exactly the documented tag), then our start script; nothing from another host (8.4, CSP)
    sub('<script>\n/* Telegram Mini App: Telegram keeps', '<script src="/sdk.js"></script>\n<script>window.__YXC=' + json.dumps({"nocity": {k: 1 for k in NO_CITY}, "noav": {k: 1 for k in NO_AV}, "nogo": {k: 1 for k in NO_GO}, "t": json.loads(_read("texts.json"))}, ensure_ascii=True, separators=(",", ":")) + ';\n' + js_code(_read("head.js")) + '</script>\n<script>\n/* Telegram Mini App: Telegram keeps')
    cut('<script>\n/* Telegram Mini App: Telegram keeps', '</script>\n')
    cut('<link rel="preconnect" href="https://fonts.googleapis.com">', 'display=swap" rel="stylesheet">\n')
    for l in ('<link rel="manifest" href="manifest.webmanifest">\n', '<link rel="icon" href="favicon-48.png" type="image/png" sizes="48x48">\n', '<link rel="apple-touch-icon" href="apple-touch-icon.png">\n', '<meta name="apple-mobile-web-app-capable" content="yes">\n', '<meta name="mobile-web-app-capable" content="yes">\n', '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n'): sub(l, "")
    sub("<title>Royal Billiard 8 — Masters League</title>", f"<title>{NAME}</title>")
    cut("<noscript>", "</noscript>", "<noscript>JavaScript is required to play.</noscript>")
    cut('<script>\n/* First visit, like a big mobile game', '</script>\n')   # (the site's download screen)
    # our own loading bar: from the first moment, in the platform's language
    sub("if (!portal || !/^https?:$/.test(location.protocol)) return;", "")
    sub('try { lang = (JSON.parse(localStorage.getItem("billiard8v2") || "{}").lang) || ""; } catch (e) {}', 'try { lang = (JSON.parse((window.__B8C || {})["billiard8v2"] || "{}").lang) || ""; } catch (e) {}')
    sub('if (!W[lang]) { var dv = (navigator.languages', 'if (window.__YX && window.__YX.bootLang) lang = window.__YX.bootLang();\n    if (!W[lang]) { var dv = (navigator.languages')

    # ---- what the build is: a portal build with its own start, no game server, no other site
    sub("const ON_PORTAL = /(^|\\.)y8\\.com$", "const PG_BUILD = true;\nconst ON_PORTAL = PG_BUILD || /(^|\\.)y8\\.com$")
    sub('server: "https://billiard8.onrender.com",', 'server: "",')
    sub('y8AppId: "6ad579a6abe0343702b12ba1",', 'y8AppId: "",'); sub('y8GameId: "288343",', 'y8GameId: "",')
    sub("function y8Init() {\n", "function y8Init() {\nreturn yandexInit();\n")
    sub('s.src = "https://cdn.y8.com/minimal-sdk/2-0/y8.min.js"; s.async = true;', "")
    sub("const NO_WORLD = false;", "const NO_WORLD = true;")
    sub('if (qs.get("server")) store.set("b8server", qs.get("server"));\n', "")
    sub('const BASE = (store.get("b8server", "") || (sameOrigin ? location.origin : CONFIG.server) || "").replace(/\\/$/, "");', 'const BASE = "";')

    # ---- the saved game: read by head.js before the game starts, written right after every change
    sub("const store = {\nget(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },\nset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },\n};",
        "const store = {\nget(k, d) { try { const v = window.__B8C[k]; return v ? JSON.parse(v) : d; } catch (e) { return d; } },\nset(k, v) { try { window.__b8Put(k, JSON.stringify(v)); } catch (e) {} },\ndel(k) { try { window.__b8Del(k); } catch (e) {} },\n};")
    sub('let pref = {}; try { pref = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}\nconst save = () => { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch (e) {} };', 'let pref = {};\nconst save = () => {};')
    sub('try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}', '')
    html = html.replace("localStorage.removeItem(", "store.del(")

    # ---- the language: the platform's (2.14); ru, en, tr
    m = re.findall(r"const LANGS = \{uz: .*?\};", html, re.S)
    if len(m) != 1: raise SystemExit("tools/yandex_page.py: LANGS moved")
    sub(m[0], 'const LANGS = {ru: "Русский", en: "English", tr: "Türkçe"};')
    sub("function detectLang() {\nconst saved = profile.lang;\nif (saved && LANGS[saved]) return saved;\n", "function detectLang() {\nreturn window.__YX.pick(profile);\n")
    sub('fn: () => { profile.lang = k; save(); applyLang(k);', 'fn: () => { profile.lang = k; profile.langOf = window.__YX.lang; save(); applyLang(k);')
    sub('function T(s) {\nif (LANG === "uz") return s;\n', 'function T(s) {\nconst yx = window.__YXC.t[s]; if (yx) return yx[LANG === "ru" ? 1 : LANG === "tr" ? 2 : 0];\n')

    # ---- content: cities
    sub("];\nCITIES.forEach(c => { const base = c.name;", "].filter(c => !window.__YXC.nocity[c.id]);\nCITIES.forEach(c => { const base = c.name;")

    # ---- flags of countries: none (they came from another site; a player's country is not asked)
    sub('e.src = "https://flagcdn.com/h40/" + cc.toLowerCase() + ".png"; } return e; }', 'e.bad = 1; } return e; }')
    m = re.findall(r'const flagHTML = \(cc, h = 18\) => .*', html)
    if len(m) != 1: raise SystemExit("tools/yandex_page.py: flagHTML moved")
    sub(m[0], 'const flagHTML = () => "";')

    # ---- the platform's pause and our own one (1.3, 1.19.4, 4.7): the tested code of the Y8 package
    for a, b in portal_pause.FRAME: sub(a, b)
    sub("if (HK.mode === \"online\") hkOnlineStep(dt); else hkStep(dt);", "if (HK.mode === \"online\") hkOnlineStep(dt); else if (!y8Stop()) hkStep(dt);")
    sub("const ldWait = ms => new Promise(r => setTimeout(r, ms));", "const ldWait = ms => new Promise(r => y8Later(r, ms));")
    sub("function ldLater(ms, fn) { const tok = LDU.tok; setTimeout(() => {", "function ldLater(ms, fn) { const tok = LDU.tok; y8Later(() => {")
    sub("if (C.last) C.left -= Math.min(250, now - C.last);", "if (C.last && !y8Stop()) C.left -= Math.min(250, now - C.last);")
    sub("if (SHU.mode === \"bot\" && G.side !== SHU.my) setTimeout(() => {", "if (SHU.mode === \"bot\" && G.side !== SHU.my) y8Later(() => {")
    sub("if (MCU.mode === \"bot\" && G.side !== MCU.my) setTimeout(() => {", "if (MCU.mode === \"bot\" && G.side !== MCU.my) y8Later(() => {")
    sub("master.gain.value = profile.muted ? 0 : level();", "master.gain.value = (profile.muted || window.__B8_MUTE) ? 0 : level();")
    sub("setMuted(m) { if (master) master.gain.setTargetAtTime(m ? 0 : level(), ac.currentTime, 0.02); },", "setMuted(m) { if (master) master.gain.setTargetAtTime(m || window.__B8_MUTE ? 0 : level(), ac.currentTime, 0.02); },")
    y = y8_page.Y8_JS; a, b = y.index("B8_PAUSE_MAX = Infinity;"), y.index("@@SCROLL@@")
    pause = portal_pause.PAUSE_JS + y[a:b] + y8_page.SCROLL_JS

    def psub(old, new):
        nonlocal pause
        if pause.count(old) != 1: raise SystemExit(f"tools/yandex_page.py: the shared pause code changed: {old[:90]!r}")
        pause = pause.replace(old, new)
    psub("const ad = !!Y8.busy, foc", "const ad = !!Y8.busy || window.__YX.paused, foc")   # (the platform says pause: its own full-screen ad, its windows, another tab)
    psub("let out = document.hidden || (y8Seen && !foc && !ad);", "let out = document.hidden || window.__YX.paused || (y8Seen && !foc && !ad);")

    # ---- links and shares: nothing leads out of the game
    sub("(/^https?:/.test(location.protocol) && !ON_PORTAL ? pubOrigin() + location.pathname : (Net.base || CONFIG.server) + \"/\")", '""', 5)
    sub("TG_LINK = c.tgLink || \"\";", "TG_LINK = \"\";")
    cut('<div id="hLegal">', '</div>', '<div id="hLegal"></div>')
    cut('<br><a href="/privacy" target="_blank"', '</div>`;', '</div>`;')

    # ---- no own full screen (the platform's page has its button), the canvas a little sharper on an ordinary monitor
    sub("function goFullscreen(force) {\n", "function goFullscreen(force) {\nif (PG_BUILD) return;\n")
    sub('let gq = DEV_GFX; try { gq = (profile.set && profile.set.gfx) || DEV_GFX; } catch (e) {}', 'let gq = "high"; try { gq = (profile.set && profile.set.gfx) || "high"; } catch (e) {}')
    sub("dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, ({low: 1.5, mid: 2, high: 2.5, ultra: 4})[gq] || 2.5) * dprAuto);", "dpr = Math.max(1, Math.min(Math.max(window.devicePixelRatio || 1, Math.min(2, 2560 / Math.max(vw, 1))), ({low: 1.5, mid: 2, high: 2.5, ultra: 4})[gq] || 2.5) * dprAuto);")
    sub("if (cv.width !== cw) cv.width = cw; if (cv.height !== ch) cv.height = ch; }", 'if (cv.width !== cw) cv.width = cw; if (cv.height !== ch) cv.height = ch; try { ctx.imageSmoothingQuality = "high"; } catch (e) {} }')
    sub('const SET_DEF = { gfx: DEV_GFX, fps: "90"', 'const SET_DEF = { gfx: "high", fps: "90"')

    # ---- ads (4.4, 4.5): an interstitial only from the button after a match (every 2nd, at least 90 s apart), a rewarded video only from its button
    sub("if (!ON_PORTAL || Y8.pre || !Y8.sdk || !Y8.adsReady || profile.adfree || !profile.tutDone || Y8.busy) return;", "if (PG_BUILD) return;   // (the platform shows its own ad when the game opens)")
    sub("const adNoWhy = () => !ON_PORTAL ?", "const adNoWhy = () => PG_BUILD || !ON_PORTAL ?")
    sub("function y8Achievement(id) {\n", "function y8Achievement(id) {\nif (PG_BUILD) return;\n")
    sub("function y8Score() {\n", "function y8Score() {\nif (PG_BUILD) return;\n")

    # ---- the loading screen: the percent only (the player's language is not known yet), our copy of the picture without the English line; the room behind the menus without dollars (tools/make_yandex_pics.py)
    sub('function show() { T.textContent = word + "… " + Math.round(p) + "%";', 'function show() { T.textContent = Math.round(p) + "%";')
    boot = re.search(r'<div id="boot" style="background-image:url\((img/[0-9a-f]+\.webp)\)">', html).group(1); sub(boot, "img/yx_splash.webp", html.count(boot))
    room = re.search(r'"shop_bg":"(img/[0-9a-f]+\.webp)"', html).group(1); sub(room, "img/yx_bg.webp", html.count(room))
    # 8.2.3: the pictures with a word drawn inside them -> the ones without it (tools/make_yandex_blank.py); the Ludo emblem says it in Russian to Russian players
    for key, at in (("cup_c1", ""), ("cup_c2", ""), ("cup_c3", ""), ("cup_c4", ""), ("ev_gs", ""), ("ch_card", ""), ("crown", r"GS_ART = \{[^}]*?")):
        name = re.search(at + r'"%s": ?"(img/[0-9a-f]+\.webp)"' % key, html).group(1); sub(name, "img/yx_%s.webp" % key, html.count(name))
    sub("IMG.ldpk_hdr", '(LANG === "ru" ? "img/yx_ldru.webp" : IMG.ldpk_hdr)')
    # 2.7: the ring of Las Vegas has dice and card suits on it (a casino's signs) -> the compass ring of a city this package leaves out
    ring = lambda k: re.search(r'"rg_%s":"(img/[0-9a-f]+\.webp)"' % k, html).group(1); sub(ring("veg"), ring("lis"), html.count(ring("veg")))

    # ---- the menu's own parts
    # ---- the pictures of the avatars that are not offered are not even in the package: their places show a neighbour's picture (the shop's "Frames" tab, an old save)
    for i in NO_AV:
        base, pre = (300, "pv") if i < 400 else (400, "ga"); ok = next(j for d in (2, -2, 1, -1, 4, -4, 6, -6, 3, -3, 8, -8) for j in [i + d] if j not in NO_AV and base <= j < base + (76 if base == 300 else 80))
        def pic(j): return re.search(r'"%s%d":"(img/[0-9a-f]+\.webp)"' % (pre, j - base), html)
        sub('"%s%d":"%s"' % (pre, i - base, pic(i).group(1)), '"%s%d":"%s"' % (pre, i - base, pic(ok).group(1)))

    patch_menu(sub, cut)
    # ---- 1.15 (Icy Tower was refused for it: the coin on its keys was an empty box): a sign younger than the system's emoji font (Windows 10 has none after 2019, the coin is of 2020) is drawn as a picture, on every device.
    #      The game's own stand-in for emoji (for Windows 7) does it, only for these signs; a text made by CSS cannot be replaced by it: the coin on a city's key becomes a background picture
    more = json.loads(_read("emoji.json")); have = json.loads(re.search(r"const EMO_IMG = (\{.*?\});", html).group(1))
    new = [e for e in [*have, *more] if e in NEW_EMOJI]; left = set(NEW_EMOJI) - set(new)
    if left: raise SystemExit(f"tools/yandex_page.py: no picture for {left}")
    sub('const EMO_IMG = {', 'const EMO_IMG = {' + json.dumps(more, ensure_ascii=False)[1:-1] + ",")
    sub('if (EMO_ON) (function () {\n', '(function () {\n')
    sub('(?:\\u200D\\p{Extended_Pictographic}(?:\\uFE0F|\\p{Emoji_Modifier})?)*/gu; } catch (e) { return; }', '(?:\\u200D\\p{Extended_Pictographic}(?:\\uFE0F|\\p{Emoji_Modifier})?)*/gu; if (!EMO_ON) RE = /' + "|".join(new) + '/gu; } catch (e) { return; }')
    sub('  for (const k in EMO_IMG) { const im = new Image(); im.src = EMO_IMG[k];', '  for (const k in EMO_IMG) { RE.lastIndex = 0; if (!RE.test(k)) continue; const im = new Image(); im.src = EMO_IMG[k];')
    sub('.city .cplay::after{content:" · 🪙 " attr(data-fee);', '.city .cplay::after{content:" · " attr(data-fee);padding-right:1.35em;background:url(' + have["🪙"] + ') right center/1.15em 1.15em no-repeat;', 2)

    # ---- the layer: after everything the game declares (a later function with the same name replaces the earlier one), before the lines that start the game
    layer = js_code(pause) + js_code(_read("layer.js"))
    if "</script" in layer: raise SystemExit("tools/yandex_page.py: a script tag inside the layer")
    sub("setTimeout(() => { try { (window.requestIdleCallback || setTimeout)(() => { try { Snd.init(); } catch (e) {} }); } catch (e) {} }, 2500);", layer + "setTimeout(() => { try { (window.requestIdleCallback || setTimeout)(() => { try { Snd.init(); } catch (e) {} }); } catch (e) {} }, 2500);")
    cut("if (/[?&]perf=1/.test(location.search)) {\n", "\n}\n")
    y8css = y8_page.CSS; pz = "".join(l + "\n" for l in y8css.split("\n") if l.startswith("#y8Pz"))
    if pz.count("#y8Pz") < 4: raise SystemExit("tools/yandex_page.py: the pause screen's styles moved")
    i = html.index("</head>"); html = html[:i] + "<style>" + pz + _read("layer.css") + "</style>\n" + html[i:]

    # ---- the game runs after the SDK and the saved game are here
    OPEN = '<script>\n"use strict";'; i = html.rfind(OPEN)
    if i < 0: raise SystemExit("tools/yandex_page.py: the main script moved")
    html = html[:i] + '<script id="b8main" type="text/plain">\n"use strict";' + html[i + len(OPEN):]
    j = html.rfind("</script>") + len("</script>"); html = html[:j] + LOADER + html[j:]
    check(html)
    return html


def patch_menu(sub, cut):
    """what the player sees in the menus: the parts that need the game server, accounts, money or a video element are taken out, their places get the offline parts of the game"""
    # ---- the top bar and the home screen (5 keys: Pass, Shop, Cues, Trophy road, Minigames)
    sub('<button class="nb nb-blue" data-go="clubsScr" title="Klub"><img class="nbf" data-img="home_club" alt="">Klub</button>\n', '')
    sub('data-go="shop" data-tab="offers" title="Do\'kon"', 'data-go="shop" data-tab="avatars" title="Do\'kon"')
    sub('<button class="nb nb-blue" data-go="leader" title="Reyting"><img class="nbf" data-img="home_rank" alt="">Reyting</button>', '<button class="nb nb-blue" data-go="roadScr" title="Kubok yo\'li"><img class="nbf" data-img="home_rank" alt="">Kuboklar</button>')
    sub('<button class="iconbtn" id="codeBtn" title="Kod bilan qo\'shilish">🔑</button>\n', '')
    cut('<button class="hs" data-go="inbox"', '</button>', '<button class="hbt hbt-blue hbt-top yxguide" id="hGuide" style="left:180px;top:4px"><span class="hbe">❓</span><b>Qoidalar</b><i id="dotMail" style="display:none"></i></button>')
    cut('<button class="hbt hbt-cyan" data-go="friendsScr"', '</button>', '<button class="hbt hbt-cyan" data-go="freeScr" style="left:176px;top:566px"><img data-img="home_coin" alt=""><b>Bepul</b><i class="dot" id="dotFr" style="display:none">!</i></button>')
    cut('<button class="hbt hbt-purple hbt-tv" id="hWatch"', '</button>', '<button class="hbt hbt-purple" id="hWatch" style="left:424px;top:566px"><span class="hbe">🎓</span><b>Darslar</b></button>')
    cut('<button class="hbt hbt-blue" id="hInvite"', '</button>', '<button class="hbt hbt-blue" id="hInvite" style="left:300px;top:566px"><img data-img="fr_wheel" alt=""><b>G\'ildirak</b></button>')
    cut('<button class="hs hmc" id="hLimited">', '</button>', '<button class="hs hmc" id="hLimited"><img class="hmci" data-img="home_c_lim" alt=""><span class="hlim">Kiylar</span><span class="htime" id="hLimEnds" style="display:none"></span></button>')
    sub('$("hWatch").onclick = () => go("liveScr");', '$("hWatch").onclick = () => proPickLesson(); $("hGuide").onclick = yxGuide;')
    sub('$("hInvite").onclick = () => { if (!shareInvite()) go("friendsScr"); };', '$("hInvite").onclick = () => hasTry("wheel") ? go("wheelScr") : noTries("wheel", () => go("wheelScr"));')
    sub('$("hLimited").onclick = vipOpen;', '$("hLimited").onclick = () => go("shop", "cues");')
    sub('$("y8Lb").onclick = () =>', 'if ($("y8Lb")) $("y8Lb").onclick = () =>')
    cut('<button class="btn orange y8ad" id="y8Lb"', '</button>')
    cut('{ const wv = $("hWatchV"); if (wv) {', 'observe(wv); } catch (e) {} } }')
    cut('<button class="tab" data-tab="stickers">', '</button>')
    cut('<button data-tab="offers">', '</button>')
    sub("function go(id, opt) {\n", "function go(id, opt) {\nif (window.__YXC.nogo[id]) id = \"home\";\n")

    # ---- cities and tables
    cut('<div class="crow"><span>${T("O\'yinchilar onlayn")}</span>', "</div>\n")
    cut('Net.api("/api/online").then(r => { if (tok !== citiesTok) return; online = r;', "setOnline(el); });")
    sub('G.bot = type === "ai" && !net && !!players[1].isAI;', 'G.bot = type === "ai" && !net && !!players[1].isAI && !yxPaid; yxPaid = false;')

    # ---- avatars, frames, limited editions, prizes
    sub("const randAv = () => {", "const randAv = () => { let i; do { i = randAv0(); } while (window.__YXC.noav[i]); return i; }, randAv0 = () => {")
    sub("const randPortrait = g => PV + 2 * (Math.random() * (PV_N / 2) | 0) + (g === \"f\" ? 1 : 0);", "const randPortrait = g => { let i; do { i = PV + 2 * (Math.random() * (PV_N / 2) | 0) + (g === \"f\" ? 1 : 0); } while (window.__YXC.noav[i]); return i; };")
    sub("const AV_SHOP = () => [...Array.from({length: PV_N}, (_, k) => PV + k), ...Array.from({length: GA_N}, (_, k) => GA + k)];", "const AV_SHOP = () => [...Array.from({length: PV_N}, (_, k) => PV + k), ...Array.from({length: GA_N}, (_, k) => GA + k)].filter(i => !window.__YXC.noav[i]);")
    sub("const avName = i => T(avName0(i));", 'const avName = i => isPortrait(i) ? T("Avatar") + " " + (i - PV + 1) : T(avName0(i));')
    sub("const PASS_AV = [12, 25, 17, 22, 38, 5, 9, 30, 41, 47, 33, 20, 14, 44, 28, 36];", "const PASS_AV = [12, 25, 17, 22, 38, 5, 9, 30, 41, 43, 33, 20, 14, 44, 28, 27];")
    cut("const EDITION_CAP = {l_brz: 5000,", "pf_opl: 300};", "const EDITION_CAP = {};")
    sub('function edLine(id) {', 'function edLine(id) {   if (!EDITION_CAP[id]) return "";')
    cut('<div class="tblhead">💀 ${T("Qo\'rqinchli ramkalar")}</div>', 'id="vfGrid"></div>', '<div id="hfGrid" style="display:none"></div><div id="vfGrid" style="display:none"></div>')
    sub('const normRew = r => r && r.k === "gems" ? {k: "coins", v: r.v * GEM_TO_COINS} : r;', 'const normRew = r => r && r.k === "gems" && !r.dia ? {k: "gems", v: Math.max(5, Math.round(r.v * GEM_TO_DIA)), dia: 1} : r;')   # (there is nothing to buy here: 💎 come from the prizes and from rewarded videos)
    sub('else if (r.k === "cash") profile.cash = (profile.cash || 0) + r.v;\nelse if (r.k === "spin") profile.wheelTries += r.v;', 'else if (r.k === "cash") profile.cash = (profile.cash || 0) + r.v;\nelse if (r.k === "gems") profile.gems = (profile.gems || 0) + r.v;\nelse if (r.k === "spin") profile.wheelTries += r.v;')
    sub('else if (r.k === "frame") { if (!profile.frames.includes(r.i)) profile.frames.push(r.i);', 'else if (r.k === "frame") { if (profile.frames.includes(r.i)) addCoins(20000); else profile.frames.push(r.i);')
    sub('{k: "scratch", v: 2 + (k / 30 | 0) * 2}', '{k: "lucky", v: 2 + (k / 60 | 0)}')
    sub('{k: "scratch", v: 1}, {k: "coins"', '{k: "lucky", v: 1}, {k: "coins"'); sub('{k: "scratch", v: 2}, {k: "lucky", v: 3}', '{k: "lucky", v: 2}, {k: "gold", v: 1}')
    sub('const fr = n => ({k: "frame", i: FRAMES.findIndex(f => f.id === "pp_" + (n % 16))});', 'const fr = n => n < 9 ? {k: "frame", i: FRAMES.findIndex(f => f.id === "pf_" + ["brz", "slv", "gld", "rgd", "plt", "sap", "emr", "rby", "ame"][n])} : {k: "frame", i: 2 + (n - 9) % 7};')
    sub('PASS_CUE_DEF.map(([name, a, b, sh, col, l1, l2, l3], i) => { const c', 'PASS_CUE_DEF.map(([name, a, b, sh, col, l1, l2, l3], i) => { const D = {bats: "stars", blood: "fire", teeth: "gems", skulls: "wave", claws: "lightning", eyes: "gems", webs: "crystal", bones: "marble", runes: "circuit", thorns: "vines"}; l1 = D[l1] || l1; l2 = D[l2] || l2; l3 = D[l3] || l3; name = {1: "Yoqut nuri", 14: "Yulduz yo\'li"}[i] || name; const c')
    sub('["horror", "💀 " + T("Qo\'rqinchli")]', '["horror", "🔥 " + T("Afsonaviy")]'); sub('["country", "Davlat"], ["owned", "Meniki"]]', '["owned", "Meniki"]]')
    sub('({standard: "🎱 ", horror: "💀 ", victory:', '({standard: "🎱 ", horror: "🔥 ", victory:')
    cut('{label: `📺 ${adSteps("box")}/${BOX_ADS}`', "() => openSurpriseBox())},")

    sub("function y8StartAdOk() {", "function y8StartAdOk() { return false;")   # (no ad of ours before a match: the platform shows its own at the start, ours come at the end of a match, on the player's tap)

    sub("frame: b.frame, cc: cc(), bot: true", 'frame: b.frame, cc: "", bot: true')   # (Ludo's bots: their names, not a random country's)

    sub("${Y8.sdk && !TG_LAUNCH && !igkApp() ? `<div class=\"card\"", "${false ? `<div class=\"card\"")   # 1.2: no login of another site (the profile's "Log in with Y8" row: Y8.sdk is this layer's ad object here)

    cut("const adNoWhy = () => ", ";", 'const adNoWhy = () => T("Birozdan keyin yana urinib ko\'ring");')   # 1.14: no technical words of an ad network under "no ad now"

    cut('${card(frI("inv"), "Do\'stlarni taklif qiling"', '"friends")}', "")   # (no friends list here: nobody to invite)

    sub('</span> · ${T("kuniga 2 marta")}`, "Ko\'rish", "ad")', '</span> · ${T("kuniga 2 marta")}`, "Reklama ko\'rish", "ad")')

    # ---- the cups of a city: "Кубок «Лондон»", not "Лондон Кубок"; the regional cups are open to everybody (no countries here)
    sub('get name() { return ct.name + " " + T("Kubogi"); }', 'get name() { return T("{0} Kubogi").replace("{0}", ct.name); }')

    sub('if (!w.open) return `${T("Ochiladi")}: ${leftTxt(w.left)}`;', 'if (!w.open) return `${T("Ochilishiga")}: ${leftTxt(w.left)}`;')
    sub('`${T("Qatnashdingiz")} · ${T("Ochiladi")}: ${leftTxt(w.next)}`', '`${T("Qatnashdingiz")} · ${T("Ochilishiga")}: ${leftTxt(w.next)}`')

    sub('if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("unsupported");', 'throw new Error("unsupported");')   # no voice chat here: the microphone is never asked for

    sub('${pcImg(20)} ${m.perks} ${T("bo\'lak")}</div>${oddsLink("mbox")}', '${pcImg(20)} ×${m.perks}</div>${oddsLink("mbox")}')   # "1 деталей" is wrong in Russian

    sub('const nm = String(G.city.name || "").toUpperCase(), sb = ', 'const nm = T(String(G.city.name || "")).toUpperCase(), sb = ')   # the Grandmaster table's lettering
    sub('T("OMADLI ZARBA")', 'T(goldenMode ? "Oltin zarba" : "Omadli zarba").toUpperCase()', 2)   # the Golden Shot has its own name over the table
    sub('pname(o.name) + (o.isAI ? " 🤖" : "")', 'pname(o.name)')   # (the robot stands in front of the name already)
    sub('openModal({icon: "🔒", title: "Grandmaster", text: `${T("45 kubok', 'openModal({icon: "🔒", title: T("Grandmaster"), text: `${T("45 kubok')
    sub('ctx.fillText(T("ANIQ"), f.x + f.w / 2, f.y - 14);', 'ctx.fillText(T("ANIQ"), f.x + f.w / 2, f.y - 14, f.w + 4);')   # the panel stands at the screen's edge: its words may not be wider than it (1.10)
    sub('ctx.fillText(show ? T("▲▼ bur") : "", f.x + f.w / 2, f.y + f.h + 10);', 'ctx.fillText(show ? T("▲▼ bur") : "", f.x + f.w / 2, f.y + f.h + 10, f.w + 6);')

    # ---- buttons that start a video say so (4.5)
    sub('const dblTxt = (c, tag) => tag === "win" ? "📺 ×2" : `📺 ×2 +${fmt(c)} 🪙`;', 'const dblTxt = c => `▶ ${T("Video ko\'rish")}: +${fmt(c)} 🪙`;')
    sub('<button class="btn green" id="mVid">🪙 ${fmt(VID_COINS)} 📺</button><button class="btn green" id="mCash">💵 1 📺</button>', '<button class="btn green" id="mVid">▶ ${T("Video ko\'rish")}: +${fmt(VID_COINS)} 🪙</button><button class="btn green" id="mCash">▶ ${T("Video ko\'rish")}: +1 💵</button>')
    sub('y8Rewarded("try-cue", go2);', 'openModal({icon: "🎱", title: cueName(c), text: T("Bugun bu kiyni bepul sinab ko\'rdingiz."), buttons: [...(yxAdOk() ? [{label: `▶ ${T("Video ko\'rish")}: ${T("yana bir marta sinash")}`, cls: "green", fn: () => y8Rewarded("try-cue", go2)}] : []), {label: "Yopish", cls: "gray", fn: () => {}}]});')
    sub('y8Rewarded("try-table", go2);', 'openModal({icon: "🎱", title: T(t.name), text: T("Bugun bu stolni bepul sinab ko\'rdingiz."), buttons: [...(yxAdOk() ? [{label: `▶ ${T("Video ko\'rish")}: ${T("yana bir marta sinash")}`, cls: "green", fn: () => y8Rewarded("try-table", go2)}] : []), {label: "Yopish", cls: "gray", fn: () => {}}]});')

    # ---- the lists of ways to play: without the online rows; chess is plain chess; air hockey without countries
    sub("function proPickList(icon, title, text, items, onPick) {", 'function proPickList(icon, title, text, items, onPick) { items = items.filter(x => x.id !== "online" && x.id !== "search");')
    sub('proPickList("✨", "Sehrli shaxmat", "Oddiy shaxmat qoidalari, sehrli donalar: har bir yeyish — sehr.", [', 'proPickList("♟", "Shaxmat", "Klassik shaxmat qoidalari.", [')
    cut('else { const mine = ctryCode({country: profile.country}) || "UZ"', "countryName(other)]; }", 'else { HK.cc = ["", ""]; HK.flags = ["", ""]; HK.names = [pname(profile.name), T(o.mode === "bot" ? "Bot" : "Do\'st")]; }')
    sub("if (WZ.ok !== null || WZ.asking) return; WZ.asking = true;", 'WZ.ok = false; WZ.why = "portal"; return;')
    sub('const MR_BAN = "img/86d2566ed810c2.webp";', 'const MR_BAN = "";')

    # ---- sound: only Web Audio, no music file (1.6.1: no system player in the phone's notification shade)
    sub('const MENU_MUSIC = "a/9983150a11be0f.mp3";', 'const MENU_MUSIC = "";')
    sub('el = new Audio();', 'el = {play() { return Promise.resolve(); }, pause() {}};')

    # ---- words painted by the code in English (8.2.3) and "soon" (1.15)
    sub('T("token")}`, "Showdown"), 4200);', 'T("token")}`, T("Haftalik sinov")), 4200);')
    sub('${card("e-red", "sd", "ev_sd", "Showdown", ', '${card("e-red", "sd", "ev_sd", T("Haftalik sinov"), ')
    sub('p && p.isAI ? "🤖 AI" : ""; };', 'p && p.isAI ? "🤖 " + T("Bot") : ""; };')
    sub("`TRICK SHOT  ${TK.i + 1}/${TR_SET.length}`", '`${T("Trick shot")}  ${TK.i + 1}/${TR_SET.length}`')
    sub('<div class="hk-t">AIR HOCKEY</div>', '<div class="hk-t">${T("Aeroxokkey")}</div>')
    sub("`${kmh(ms)} km/h · ${ms.toFixed(1)} m/s`", '`${kmh(ms)} ${T("km/h")} · ${ms.toFixed(1)} ${T("m/s")}`')
    sub('`${kmh(t.ms)} km/h${t.coins', '`${kmh(t.ms)} ${T("km/h")}${t.coins'); sub('<span>${kmh(t.ms)} km/h · ${t.ms.toFixed(1)} m/s</span>', '<span>${kmh(t.ms)} ${T("km/h")} · ${t.ms.toFixed(1)} ${T("m/s")}</span>')
    sub('kmh(best) + " km/h"', 'kmh(best) + " " + T("km/h")'); sub('best.toFixed(2) + " m/s"', 'best.toFixed(2) + " " + T("m/s")'); sub('kmh(profile.bestBreak) + " km/h"', 'kmh(profile.bestBreak) + " " + T("km/h")')
    sub('toast("♞", `+${pts} ${T("ochko")} · +${won ? 5 + ci : 1} ${T("token")}`', 'toast("♞", `♞ +${pts} · 🎟 +${won ? 5 + ci : 1}`')
    sub('<div class="pplogo">POOL<br><small>PASS</small></div>', '<div class="pplogo" style="font-size:20px">👑<br><small>${T("Premium")}</small></div>')

    # ---- 1.10, the panel above the table: the word of the practice was wider than its box and lay on the avatar; in 9-ball the seven places for "my balls" (nobody has a group there) went under the strip of the nine balls
    sub('ctx.fillText(G.type === "pvp" ? "VS" : G.type === "watch" || G.type === "spec" ? T("● JONLI") : T("MASHQ"), cx,', 'if (!/^(pvp|watch|spec)$/.test(G.type)) { const w = ctx.measureText(T("MASHQ")).width; if (w > 88) ctx.font = `${Math.floor(21 * 88 / w)}px ${FONT}`; }\nctx.fillText(G.type === "pvp" ? "VS" : G.type === "watch" || G.type === "spec" ? T("● JONLI") : T("MASHQ"), cx,')
    # the plate stands above the two portraits: a wide frame covered the last letter of the word, and a prize of 9 figures was wider than the plate
    sub('hudPanel(G, 0, -1);\nif (G.type !== "practice") hudPanel(G, 1, 1);\n', '')
    sub('hudPart(G, "mid", cx - 80, -10, cx + 80, 116, 1000,', 'hudPanel(G, 0, -1);\nif (G.type !== "practice") hudPanel(G, 1, 1);\nhudPart(G, "mid", cx - 80, -10, cx + 80, 116, 1000,')
    sub('ctx.fillStyle = "#ffe27a"; ctx.font = `20px ${FONT}`; ctx.fillText(fmt(G.pot), cx, 74);', 'ctx.fillStyle = "#ffe27a"; ctx.font = `20px ${FONT}`; { const w = ctx.measureText(fmt(G.pot)).width; if (w > 92) ctx.font = `${Math.floor(20 * 92 / w)}px ${FONT}`; } ctx.fillText(fmt(G.pot), cx, 74);')
    sub('ctx.save(); ctx.fillStyle = "#a7b2cc"; ctx.font = `20px ${FONT}`; ctx.textAlign = "left";', 'ctx.save(); ctx.fillStyle = "#fff"; ctx.shadowColor = "#000"; ctx.shadowBlur = 5; ctx.font = `20px ${FONT}`; ctx.textAlign = "left";')
    sub("const cleared = g && remaining(g) === 0;\nfor (let k = 0; k < 7; k++) {", 'const cleared = g && remaining(g) === 0;\nfor (let k = 0; k < (G.rule === "nine" ? 0 : 7); k++) {')
    # ---- 1.10, the list of rewards after a match: the name of a box (two lines in Russian) lay on the frame of its row
    sub('d.className = "rrow" + (r.neg ? " neg" : "");', 'd.className = "rrow" + (r.neg ? " neg" : "") + (/^[^<>]{9,}$/.test(r.t) ? " yxlong" : "");')

    # ---- the prize picture above the table was a gold disk with a notched edge: a casino chip (2.7: casino = 18+). The game's own smooth coin with a crown stands there
    sub('"coin":"img/73c75342e395b8.webp"', '"coin":"img/c109e5f0e7cf14.webp"')

    sub('x.past ? T("Tugadi") : T("Tez orada")}</small>', 'x.past ? T("Tugadi") : "⏱ " + hms(x.t - Date.now())}</small>')

    # ---- nothing is asked from a server
    sub("async function loadNews() {\n", "async function loadNews() {\nreturn;\n")
    sub("function buildSettings() {\n", "function buildSettings0() {\n"); sub("function buildProfile() {\n", "function buildProfile0() {\n")
    sub("function checkAch() {\n", "function checkAch() {\nyxLeague();\n")

    # ---- the content filter runs before the first screen
    early = js_code(_read("early.js"))
    sub("if (!profile.countryManual) { const cc = detectCountry(); if (cc && cc !== profile.country) { profile.country = cc; save(); } }\n", early)


HOSTS = r"(?:account\.y8\.com|accounts\.google\.com|billiard8\.onrender\.com|connect\.facebook\.net|localhost|sad\.adsgram\.ai|t\.me|telegram\.org|twitter\.com|www\.facebook\.com|www\.instagram\.com|www\.tiktok\.com)"


def no_hosts(html):   # 8.4: no address of another site is left in the page, not even in code that never runs
    return re.sub(r"https?://" + HOSTS + r"(?![a-z0-9.-])", "#", html)


def check(html):
    body = html[html.index('id="b8main"'):]
    for bad in ("localStorage", "sessionStorage", "indexedDB", "document.cookie"):
        if bad in body: raise SystemExit("tools/yandex_page.py: the game must save only through head.js, found " + bad)


def check_files(out):
    """what Yandex checks in the archive itself: names without spaces / Cyrillic, 100 MB unpacked, index.html in the root, no SDK file inside, no other host named in the page"""
    total = 0
    for dp, _, fn in os.walk(out):
        for f in fn:
            rel = os.path.relpath(os.path.join(dp, f), out); total += os.path.getsize(os.path.join(dp, f))
            if not re.fullmatch(r"[A-Za-z0-9_./-]+", rel): raise SystemExit("a file name Yandex refuses: " + rel)
            if f == "sdk.js": raise SystemExit("sdk.js must not be in the archive")
    if total > 100 * 1048576: raise SystemExit("more than 100 MB unpacked")
    html = open(os.path.join(out, "index.html"), encoding="utf-8").read()
    hosts = {}
    for m in re.finditer(r"(?:https?:|wss?:|[\"'`(])//((?:[a-z0-9-]+\.)+[a-z]{2,})", html, re.I): hosts[m.group(1).lower()] = hosts.get(m.group(1).lower(), 0) + 1
    if set(hosts) - {"www.w3.org"}: raise SystemExit("another site is named in the page: %s" % hosts)   # (w3.org: the names of SVG)
