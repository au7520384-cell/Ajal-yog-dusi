#!/usr/bin/env python3
"""The changes that only the Y8 package gets (tools/build_y8.py calls patch() and patch_hall(); the website, the Android app and Playgama do not change).
Y8's written rules (docs.y8.com, "Game requirements" / "Iframe game hosting", read Dec 23) against the package that was made until v2.7:
  - "pause gameplay and mute audio when the player leaves the tab, loses focus or clicks outside the game": y8Tick() below, the overlay "Paused / Click to continue", the shared pause of tools/portal_pause.py;
    in a real-time online match only this player's own sound stops (the opponent's clock keeps running);
  - "the page must not scroll": the wheel and the scroll keys never reach Y8's page (the game's own lists still scroll);
  - "no external links / redirects": the Terms / Privacy / Refund links (they opened a 404 on Y8) are gone, the privacy text is a window of the game; every invite text carries the game's own Y8 page (+ the code) instead of our server;
  - "account features must use Y8 Account Login": Settings has a Y8 row; the Google / Facebook rows and the card-payment check are gone;
  - "remove test controls": the row "Sound test" is gone;
  - "complete, finished game": nothing says "Soon": the VIP packs (sold for money only, so nobody can get them on Y8) are not offered there, the 💎 window tells how premium things are opened on Y8 (the ads key of the shop),
    and the season pass, which costs 💎 only since Dec 22 (12), is opened with the same "watch N ads" rule as every other thing that has a dollar price (💎 700 = $14).
  - voice chat (Dec 24): the age question (16+), mute / block / report for each player: tools/y8_voice.py.
  - the four boxes: the game sells them for 💎 only since Jan 1, and 💎 cannot be had on Y8 (not sold, and never a prize): here they keep their 💵 keys (BOX_CASH).
Every replacement checks how many times its text is in the page: a change of index.html that moves one of them stops the build with the name of the place."""
import re, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import portal_pause, y8_voice, portal_banner

Y8_PAGE = "https://www.y8.com/games/billiard_8"   # our game's page on Y8

# the page must not scroll (used by the game's page and by the 3D chess hall in its frame)
SCROLL_JS = r'''function y8CanScroll(el, dx, dy) {   // is there something under the pointer / the focus that can still scroll that way?
  for (let e = el; e && e.nodeType === 1 && e !== document.documentElement; e = e.parentElement) {
    const s = getComputedStyle(e);
    if (dy && /auto|scroll/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1 && (dy < 0 ? e.scrollTop > 0 : e.scrollTop + e.clientHeight < e.scrollHeight - 1)) return true;
    if (dx && /auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1 && (dx < 0 ? e.scrollLeft > 0 : e.scrollLeft + e.clientWidth < e.scrollWidth - 1)) return true;
  }
  return false;
}
addEventListener("wheel", e => { if (!e.ctrlKey && !e.defaultPrevented && e.cancelable && !y8CanScroll(e.target, e.deltaX, e.deltaY)) e.preventDefault(); }, {passive: false});
addEventListener("keydown", e => {
  const d = {PageDown: [0, 1], PageUp: [0, -1], End: [0, 1], Home: [0, -1], ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0], " ": [0, 1]}[e.key], t = e.target;
  if (!d || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
  if (t && t.closest && t.closest(e.key === " " ? "input,textarea,select,[contenteditable],button,a" : "input,textarea,select,[contenteditable]")) return;   // (typing, a list box, a key pressed with the space bar)
  if (!y8CanScroll(t, d[0], d[1])) e.preventDefault();
});
'''

ADS_TXT = {   # the 💎 window on Y8 (the game's 16 languages)
    "en": "Diamonds are not sold on Y8. Premium items open with ads here: press the 📺 key on the item in the shop.",
    "uz": "Y8'da olmos sotilmaydi. Bu yerda premium narsalar reklama bilan ochiladi: do'kondagi narsaning 📺 tugmasini bosing.",
    "ru": "На Y8 алмазы не продаются. Премиум-предметы здесь открываются за рекламу: нажмите кнопку 📺 на предмете в магазине.",
    "tr": "Y8'de elmas satılmaz. Premium eşyalar burada reklamla açılır: mağazada eşyanın üzerindeki 📺 tuşuna bas.",
    "es": "En Y8 no se venden diamantes. Aquí los objetos premium se abren con anuncios: pulsa el botón 📺 del objeto en la tienda.",
    "pt": "No Y8 não se vendem diamantes. Aqui os itens premium abrem com anúncios: toque no botão 📺 do item na loja.",
    "fr": "Les diamants ne sont pas vendus sur Y8. Ici, les objets premium s'ouvrent avec des pubs : appuie sur la touche 📺 de l'objet dans la boutique.",
    "de": "Auf Y8 werden keine Diamanten verkauft. Premium-Gegenstände öffnest du hier mit Werbung: Drücke im Shop die Taste 📺 am Gegenstand.",
    "id": "Di Y8 berlian tidak dijual. Item premium di sini dibuka dengan iklan: tekan tombol 📺 pada item di toko.",
    "ar": "لا يُباع الألماس على Y8. تُفتح العناصر المميزة هنا بمشاهدة الإعلانات: اضغط زر 📺 على العنصر في المتجر.",
    "hi": "Y8 पर हीरे नहीं बिकते। यहाँ प्रीमियम चीज़ें विज्ञापन देखकर खुलती हैं: दुकान में चीज़ का 📺 बटन दबाएँ।",
    "ko": "Y8에서는 다이아몬드를 판매하지 않습니다. 프리미엄 아이템은 광고로 열 수 있어요: 상점에서 아이템의 📺 버튼을 누르세요.",
    "ja": "Y8ではダイヤは販売していません。プレミアムアイテムは広告で開けます：ショップのアイテムの📺ボタンを押してください。",
    "zh": "Y8 上不出售钻石。这里的高级物品通过观看广告解锁：在商店中点击物品上的 📺 按钮。",
    "th": "Y8 ไม่ได้ขายเพชร ไอเท็มพรีเมียมที่นี่เปิดได้ด้วยการดูโฆษณา: กดปุ่ม 📺 ที่ไอเท็มในร้านค้า",
    "vi": "Trên Y8 không bán kim cương. Vật phẩm cao cấp ở đây được mở bằng quảng cáo: nhấn nút 📺 trên vật phẩm trong cửa hàng.",
}

# what the page keeps and where (server/server.js; the full text of the website is web/privacy): plain words, one screen, no link that leaves Y8
PRIVACY = [
    ("What we keep", "A random player ID, the name and country you choose, your avatar, coins, items, results, friends and club. If you log in with your Y8 account, also your Y8 nickname; the progress is then saved in your Y8 account too. No e-mail, phone number or address is asked."),
    ("Where", "On our game server, and in this browser's storage so that the game remembers you."),
    ("Online play", "Other players see your name, avatar, country, level and results. Messages you write in a chat are seen by the players there. Voice goes directly between the players and is not recorded."),
    ("Voice chat", f"Voice chat is for players aged {y8_voice.AGE} and over: the game asks once and keeps the answer only in this browser. The microphone is off until you switch it on. The speaker button opens the list of the players you can hear: you can mute, block or report each of them. Our server keeps whom you blocked until you unblock them or delete your account, and for 90 days who reported whom, when and for what reason. A player whom several others report loses voice chat for a day."),
    ("Ads", "Ads are shown by Y8 and its partners (such as Google). They may use cookies as Y8's own privacy policy describes."),
    ("Delete it", "Settings, \"Delete my account\" removes your profile, friends, club and results from our server for good."),
]


BOX_CASH = {"rare": [5, 14], "epic": [16, 44], "leg": [33, 89], "roy": [55, 148]}   # a box's 💵 price on Y8, [one, three]: what it was before the game's boxes became 💎 only (Jan 1)


def js_str(s):
    import json
    return json.dumps(s, ensure_ascii=True).replace("</", "<\\/")


Y8_JS = r'''// ==== Y8 package only (tools/y8_page.py) ====
@@PAUSE@@
B8_PAUSE_MAX = Infinity;   // (a player may stay outside the game for as long as they like: the match waits for the click on "Continue")
// Y8: "pause gameplay and mute audio when the player switches tabs, minimizes the window, or clicks outside the game". Away = the tab is hidden, or the game had the focus and lost it. A page that never had the focus is not "away".
var y8Seen = false, y8Away = false, y8Held = false, y8AdOn = false, y8Q = [], y8OutAt = 0;
function y8Solo() {   // a match that can stand still: against the bot, practice, two players on one screen (an online match goes on: the opponent is playing)
  try {
    if (HK.on && HK.mode !== "online") return HK.st !== "over";
    if (LDU.on && LDU.mode !== "online") return !!LDU.G && !LDU.G.over;
    if (SHU.on && SHU.mode !== "online") return !!SHU.G && !SHU.G.over;
    if (MCU.on && MCU.mode !== "online") return !!MCU.G && !MCU.G.over;
    return mode === "game" && !!game && !game.net && !game.over && !game.demo;
  } catch (e) { return false; }
}
function y8Stop() { return y8Held || (y8AdOn && y8Solo()); }   // the match stands still now: the pause screen is up, or an ad is on
function y8Later(fn, ms) { return setTimeout(() => { if (y8Stop()) y8Q.push(fn); else fn(); }, ms); }   // a bot's timer: what comes due during the pause happens after it
function y8Sync() {
  const s = y8Stop();
  if (s) b8Pause(true); else if (b8PauseAt) b8Pause(false);
  if (s !== y8Sync.was) { y8Sync.was = s; try { if (MCU.on && MCU.use3d) wzPost({t: "pause", on: s}); } catch (e) {} if (!s) { const q = y8Q; y8Q = []; for (const f of q) try { f(); } catch (e) { console.error("y8 timer", e); } } }
}
function y8Mute(on) {   // silence apart from the player's own switch: coming back never turns on a sound that the player turned off
  window.__B8_MUTE = on;
  try { Snd.setMuted(!!profile.muted || !!Y8.busy); } catch (e) {}
  for (const f of [() => Mus.tick(), wzSnd]) try { f(); } catch (e) {}
  for (const a of document.querySelectorAll("audio")) { if (on) { if (!a.muted) { a._y8 = 1; a.muted = true; } } else if (a._y8) { a._y8 = 0; a.muted = false; } }   // (the voices of the other players)
}
function y8Pause() {   // the pause screen: the match stands still behind it until the player says "go on"
  if (y8Held) return; y8Held = true;
  try { input.charging = false; input.drag = null; input.power = 0; HK.ptr = {}; } catch (e) {}
  let ov = document.getElementById("y8Pz");
  if (!ov) {
    ov = document.createElement("div"); ov.id = "y8Pz";
    ov.innerHTML = '<div class="y8pb"><i></i><i></i></div><h2></h2><p></p><button class="btn green"></button>';
    for (const ev of ["pointerdown", "pointerup", "pointermove", "touchstart", "touchend", "mousedown", "mouseup"]) ov.addEventListener(ev, e => e.stopPropagation());
    ov.addEventListener("click", e => { e.stopPropagation(); e.preventDefault(); y8Go(); });
    document.body.appendChild(ov);
  }
  ov.querySelector("h2").textContent = T("Pauza"); ov.querySelector("p").textContent = T("Davom etish uchun bosing"); ov.querySelector("button").textContent = T("Davom etish");
  ov.classList.add("on"); y8Sync();
}
function y8Go() {
  if (!y8Held) return; y8Held = false;
  const ov = document.getElementById("y8Pz"); if (ov) ov.classList.remove("on");
  try { window.focus(); } catch (e) {}
  if (!document.hasFocus()) y8Seen = false;   // (a touch browser that gives a frame no focus: the player is here, the match goes on)
  y8Tick(); y8Sync();
}
function y8Tick() {   // several times a second, and at once when the page says that something changed
  if (typeof Y8 === "undefined") return;
  const ad = !!Y8.busy, foc = document.hasFocus(), now = performance.now();
  if (ad !== y8AdOn) { y8AdOn = ad; if (!ad && !foc) y8Seen = false; y8Sync(); }   // (an ad may have taken the focus: closing it does not bring up the pause screen)
  if (foc) y8Seen = true;
  let out = document.hidden || (y8Seen && !foc && !ad);
  if (out && !document.hidden) { if (!y8OutAt) y8OutAt = now; if (now - y8OutAt < 120) out = false; } else if (!out) y8OutAt = 0;   // (the focus moves between the game and the 3D chess hall in its frame: not away)
  if (out !== y8Away) { y8Away = out; y8Mute(out); }
  if (out && !ad && y8Solo()) y8Pause();
  if (y8Held && !y8Solo()) { y8Held = false; const ov = document.getElementById("y8Pz"); if (ov) ov.classList.remove("on"); y8Sync(); }   // (the match is gone: nothing to continue)
}
addEventListener("blur", () => { y8Tick(); setTimeout(y8Tick, 140); }); addEventListener("focus", () => setTimeout(y8Tick, 0)); document.addEventListener("visibilitychange", y8Tick); setInterval(y8Tick, 250);
document.addEventListener("pointerdown", () => { if (!document.hasFocus()) { try { window.focus(); } catch (e) {} setTimeout(() => { if (!document.hasFocus()) { y8Seen = false; y8Tick(); } }, 0); } else y8Tick(); }, true);
addEventListener("keydown", e => { if (!y8Held) return; e.stopImmediatePropagation(); if (e.key === "Enter" || e.key === " " || e.key === "Escape") { e.preventDefault(); if (!e.repeat) y8Go(); } }, true);
addEventListener("keyup", e => { if (y8Held) e.stopImmediatePropagation(); }, true);
@@SCROLL@@
// Y8's frame does not hand on the browser's share sheet (allow='autoplay' only): navigator.share is there and refuses without a word, so "Invite" did nothing. Without it the game copies the text and says so.
if (window.top !== window.self) for (const k of ["share", "canShare"]) try { Object.defineProperty(navigator, k, {value: undefined, configurable: true}); } catch (e) {}
@@BANNER@@// ---- the 💎 window: 💎 are not sold on Y8, premium things open with ads
const Y8_ADS_TXT = @@ADSTXT@@;
const Y8_BOX_CASH = @@BOXCASH@@;   // the 💵 prices of the shop's boxes, [one, three]
function y8Gems(short) {
  openModal({icon: "", title: short ? T("Olmos yetmaydi!") : "💎", text: Y8_ADS_TXT[LANG] || Y8_ADS_TXT.en, buttons: [{label: T("Bepul mukofotlar"), cls: "green", fn: () => { go("shop"); buildShop("free"); }}, {label: T("Yopish"), cls: "gray", fn: () => {}}]});
}
// ---- the season pass costs 💎 only (the owner, Dec 22) and Y8 has no 💎: here it follows Y8's own rule for everything that has a dollar price, "watch N ads" (💎 700 = $14), kept for 7 days
const Y8_PASS = "pass_now", y8PassUsd = () => PASS_GEMS / 50;
const y8PassTxt = () => `📺 ${adProg(Y8_PASS, y8PassUsd())}/${adsFor(y8PassUsd())}`;
function y8PassAd() {
  if (!profile.adfree && !(Y8.sdk && Y8.adsReady)) return toast("📺", T("Reklama hozir mavjud emas"), adNoWhy());
  y8Rewarded("unlock-pass", () => {
    const p = passState(); if (p.prem) return;
    profile.adBuy = profile.adBuy || {}; const e = adEntry(Y8_PASS, y8PassUsd()) || {n: 0, s: adDayNo()}, n = e.n + 1, need = adsFor(y8PassUsd());
    if (n >= need) { delete profile.adBuy[Y8_PASS]; p.prem = true; save(); Snd.win(); burst(); updatePassDot(); } else { profile.adBuy[Y8_PASS] = {n, s: e.s}; save(); toast("📺", n + " / " + need, T("7 kun ichida")); }
    buildPass();
  });
}
// ---- Settings: the account is the Y8 account (Y8: "account features must use Y8 Account Login"); no other sign-in, no payment check, no test control (the build number at the bottom is plain text: a tap on it opened a self-check)
function y8Settings() {
  for (const id of ["setLogin", "setSwitch", "setPay", "setLab"]) { const r = $(id) && $(id).closest(".setrow"); if (r) r.remove(); }
  const at = $("setKey") && $("setKey").closest(".setrow");
  if (at && Y8.sdk) {
    const d = document.createElement("div"); d.className = "setrow"; d.id = "setY8";
    d.innerHTML = Y8.user ? `<b>Y8</b><span class="muted">✅ ${esc(Y8.user.nickname || "Y8")}</span>` : `<b>${T("Y8 bilan kiring — o'yiningiz bulutda saqlanadi")}</b><button class="btn green" style="padding:6px 14px">${T("Kirish")}</button>`;
    const b = d.querySelector("button"); if (b) b.onclick = () => { try { Snd.click(); Y8.sdk.login(); } catch (e) {} };
    at.parentNode.insertBefore(d, at);
  }
  if (at) {   // the voice chat's window: after a match a player can still be reported or blocked, or unblocked
    const d = document.createElement("div"); d.className = "setrow"; d.id = "setVoice";
    d.innerHTML = `<b>${esc(y8vT("ttl"))}</b><button class="btn blue" style="padding:6px 14px">${esc(y8vT("mute"))} · ${esc(y8vT("block"))} · ${esc(y8vT("rep"))}</button>`;
    d.querySelector("button").onclick = () => { try { Snd.click(); } catch (e) {} y8vOpen(); };
    at.parentNode.insertBefore(d, at);
  }
  const p = $("setPriv"); if (p) p.onclick = y8Privacy;
}
function y8Privacy() {
  const rows = @@PRIVACY@@;
  openModal({icon: "", title: T("Maxfiylik siyosati"), text: "", extra: `<div class="y8pv" lang="en">${rows.map(([h, t]) => `<h4>${esc(h)}</h4><p>${esc(t)}</p>`).join("")}</div>`, buttons: [{label: T("Yopish"), cls: "gray", fn: () => {}}]});
}
'''

CSS = '''<style id="y8css">#hLegal,#hLimEnds,.gemchip .plus,#vcElite{display:none!important}#setBuild{pointer-events:none;text-decoration:none!important}
#y8Pz{position:fixed;inset:0;z-index:2147482000;display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:rgba(3,8,24,.78);color:#fff;text-align:center;cursor:pointer;touch-action:none}
#y8Pz.on{display:flex}#y8Pz h2{margin:0;font:800 40px/1.1 var(--fh,system-ui);color:#ffe27a;text-shadow:0 3px 8px #000}#y8Pz p{margin:0 0 6px;font:600 18px/1.3 system-ui,sans-serif;color:#dfe8ff}
#y8Pz .btn{font-size:22px;padding:10px 34px;pointer-events:none}#y8Pz .y8pb{display:flex;gap:16px}#y8Pz .y8pb i{width:18px;height:56px;border-radius:6px;background:linear-gradient(#ffe9a8,#e2a82a);box-shadow:0 3px 10px #000a}
#modal .panel:has(.vipclub){max-width:min(740px,94vw)!important;width:auto!important}
.y8pv{text-align:left;max-height:46vh;overflow:auto;padding:0 6px;font:15px/1.45 system-ui,sans-serif}.y8pv h4{margin:10px 0 2px;color:#ffe27a;font-size:16px}.y8pv p{margin:0;color:#dfe8ff}</style>
'''


def patch(html):
    """the Y8 page (the light build, before its static text is moved out of the markup): every change, each one checked"""
    import json

    def sub(old, new, n=1):
        nonlocal html
        have = html.count(old)
        if have != n: raise SystemExit(f"tools/y8_page.py: {have} (not {n}) times in the page, the Y8 change does not fit any more: {old[:110]!r}")
        html = html.replace(old, new)

    # -- the pause
    for a, b in portal_pause.FRAME: sub(a, b)
    sub("if (HK.mode === \"online\") hkOnlineStep(dt); else hkStep(dt);", "if (HK.mode === \"online\") hkOnlineStep(dt); else if (!y8Stop()) hkStep(dt);")
    sub("const ldWait = ms => new Promise(r => setTimeout(r, ms));", "const ldWait = ms => new Promise(r => y8Later(r, ms));")
    sub("function ldLater(ms, fn) { const tok = LDU.tok; setTimeout(() => {", "function ldLater(ms, fn) { const tok = LDU.tok; y8Later(() => {")
    sub("if (C.last) C.left -= Math.min(250, now - C.last);", "if (C.last && !y8Stop()) C.left -= Math.min(250, now - C.last);")
    sub("if (SHU.mode === \"bot\" && G.side !== SHU.my) setTimeout(() => {", "if (SHU.mode === \"bot\" && G.side !== SHU.my) y8Later(() => {")
    sub("if (MCU.mode === \"bot\" && G.side !== MCU.my) setTimeout(() => {", "if (MCU.mode === \"bot\" && G.side !== MCU.my) y8Later(() => {")
    # -- the silence, apart from the player's own switch
    sub("master.gain.value = profile.muted ? 0 : level();", "master.gain.value = (profile.muted || window.__B8_MUTE) ? 0 : level();")
    sub("setMuted(m) { if (master) master.gain.setTargetAtTime(m ? 0 : level(), ac.currentTime, 0.02); },", "setMuted(m) { if (master) master.gain.setTargetAtTime(m || window.__B8_MUTE ? 0 : level(), ac.currentTime, 0.02); },")
    sub("audioEl.muted = MicHub.spkOff();", "audioEl.muted = MicHub.spkOff() || !!window.__B8_MUTE;", 2)
    y8_voice.apply(sub)   # (after the line above: the same places)
    # -- links: nothing leads out of Y8
    sub("(/^https?:/.test(location.protocol) && !ON_PORTAL ? pubOrigin() + location.pathname : (Net.base || CONFIG.server) + \"/\")", js_str(Y8_PAGE), 5)
    sub("TG_LINK = c.tgLink || \"\";", "TG_LINK = \"\";")
    sub("copyText(`${text} ${link}`).then(ok => toast(\"🔗\"", "copyText(`${text} ${code} ${link}`).then(ok => toast(\"🔗\"")   # (Y8's page does not hand ?join= on to the game's frame: the friend types / pastes the code, so the code itself is in the text)
    sub("(lobbyLink && lobbyLink.includes(code) ? lobbyLink : lobbyDefaultLink(code)) : location.href;", "lobbyDefaultLink(code) : " + js_str(Y8_PAGE) + ";")
    m = re.findall(r'<div id="hLegal">.*?</div>', html, re.S)
    if len(m) != 1: raise SystemExit("tools/y8_page.py: the legal links of the home screen moved")
    sub(m[0], '<div id="hLegal"></div>')
    m = re.findall(r'<br><a href="/privacy" target="_blank".*?\$\{T\("Refund"\)\}</a></div>`;', html)
    if len(m) != 1: raise SystemExit("tools/y8_page.py: the legal links of Settings moved")
    sub(m[0], '<br><span id="setPriv" style="color:#8fc4ff;cursor:pointer;text-decoration:underline">${T("Maxfiylik siyosati")}</span></div>`;')
    # -- the account
    sub("$(\"setRecover\").onclick = recoverAccount;\n}", "$(\"setRecover\").onclick = recoverAccount;\ny8Settings();\n}")
    sub("if (on && on.id === \"profileScr\") buildProfile();", "if (on && on.id === \"profileScr\") buildProfile(); else if (on && on.id === \"settingsScr\") buildSettings();")
    sub("async function loginUI(first, cfg, mode) {", "async function loginUI(first, cfg, mode) {\nif (Y8.sdk) { try { Y8.sdk.login(); } catch (e) {} } return;   // (Y8: the only sign-in is the Y8 account)")
    # -- nothing that says "Soon"
    # (the home screen's VIP card covers a card that is painted into the background picture, "Ends in: 2d 1h 49m": it stays, and opens the premium cues, which can be got on Y8)
    sub("<span class=\"hlim\">VIP</span>", "<span class=\"hlim\">Premium</span>")
    sub("$(\"hLimited\").onclick = vipOpen;", "$(\"hLimited\").onclick = () => { cueCat = \"premium\"; go(\"shop\"); buildShop(\"cues\"); };")
    sub("function openDiamondStore(short) {", "function openDiamondStore(short) {\nreturn y8Gems(short);")
    sub("<div class=\"tblhead\">♛ ${T(\"VIP ramkalar\")} <small>${T(\"VIP to'plamlar bilan birga beriladi\")}</small></div>", "${profile.frames.some(i => (FRAMES[i] || {}).vip) ? `<div class=\"tblhead\">♛ ${T(\"VIP ramkalar\")}</div>` : \"\"}")
    sub("if (!f.vip) return;\nconst owned = profile.frames.includes(i),", "if (!f.vip || !profile.frames.includes(i)) return;\nconst owned = profile.frames.includes(i),")
    sub("const list = TABLE_SKINS(), owned = list.filter(ownsTable).length;", "const list = TABLE_SKINS().filter(t => !t.vip || ownsTable(t)), owned = list.filter(ownsTable).length;")
    sub("<div class=\"card\" style=\"display:flex;align-items:center;gap:12px;margin-top:10px;cursor:pointer\" id=\"eliteBtn\">", "<div class=\"card\" style=\"display:none\" id=\"eliteBtn\">")   # (the Elite shop takes 💎 only)
    sub("<br><small><span class=\"gem\"></span> ${fmt(PASS_GEMS)}</small></button>", "<br><small>${y8PassTxt()}</small></button>")
    sub("if ((profile.gems || 0) < PASS_GEMS) return gemShort();", "return y8PassAd();")
    # -- the boxes: 💎 cannot be had on Y8, so here they are bought with 💵 as before (see BOX_CASH)
    boxes = re.findall(r'\{id: "(\w+)", n: "[^"]*", perks: \d', html)
    if sorted(boxes) != sorted(BOX_CASH): raise SystemExit(f"tools/y8_page.py: the boxes of the shop are {boxes}: each needs its 💵 price in BOX_CASH")
    sub('<button class="btn blue" data-mb="${m.id},1">1 · 💎 ${fmt(m.gems[0])}</button><button class="btn green" data-mb="${m.id},3">3 · 💎 ${fmt(m.gems[1])}</button>',
        '<button class="btn purple" data-mb="${m.id},1">1 · <span class="cash"></span> ${fmt(Y8_BOX_CASH[m.id][0])}</button><button class="btn purple" data-mb="${m.id},3">3 · <span class="cash"></span> ${fmt(Y8_BOX_CASH[m.id][1])}</button>')
    sub('const price = m.gems[n === 3 ? 1 : 0]; if ((profile.gems || 0) < price) return gemShort(); paidSpend("gems", price);',
        'const price = Y8_BOX_CASH[m.id][n === 3 ? 1 : 0]; if ((profile.cash || 0) < price) return toast("😕", T("Pul yetmaydi"), T(m.n)); paidSpend("cash", price);')
    # -- the code and the styles of the above
    js = Y8_JS.replace("@@BANNER@@", portal_banner.y8_js()).replace("@@PAUSE@@", portal_pause.PAUSE_JS).replace("@@SCROLL@@", SCROLL_JS).replace("@@ADSTXT@@", json.dumps(ADS_TXT, ensure_ascii=True)).replace("@@BOXCASH@@", json.dumps(BOX_CASH)).replace("@@PRIVACY@@", json.dumps(PRIVACY, ensure_ascii=True))
    if "</script" in js or "@@" in js: raise SystemExit("tools/y8_page.py: a broken piece of script")
    sub("function y8LoadCloud() {", js + y8_voice.script() + "function y8LoadCloud() {")
    if html.count("</head>") < 1: raise SystemExit("tools/y8_page.py: no </head>")
    return html.replace("</head>", CSS + y8_voice.CSS + "</head>", 1)


def patch_hall(html):
    """wizard-chess/index.html of the Y8 zip: the pause of the game outside stops the hall (its clock, the computer's move) and the wheel / the scroll keys do not scroll Y8's page"""
    def sub(old, new):
        nonlocal html
        if html.count(old) != 1: raise SystemExit(f"tools/y8_page.py: {html.count(old)} times in the 3D chess page: {old[:90]!r}")
        html = html.replace(old, new)
    sub("if(gameOver||busy||aiPending||introRunning) return;\n  if(!force", "if(gameOver||busy||aiPending||introRunning||window.__y8Stop) return;\n  if(!force")
    sub("setTimeout(()=>{\n    if(d.id!==searchId) return;\n    aiPending=false; updateHUD();", "setTimeout(function due(){\n    if(d.id!==searchId) return;\n    if(window.__y8Stop){ setTimeout(due,150); return; }   // (the computer's move waits for the end of the pause)\n    aiPending=false; updateHUD();")
    sub("if(window.__wcFreeze){ dt=window.__wcStep||0; window.__wcStep=0; }", "if(window.__wcFreeze){ dt=window.__wcStep||0; window.__wcStep=0; }\n  if(window.__y8Stop) dt=0;")
    sub("else if(d.t==='sound'){ sfx.ext(!d.on); }", "else if(d.t==='sound'){ sfx.ext(!d.on); }\n    else if(d.t==='pause'){ window.__y8Stop=!!d.on; if(!d.on) maybeAI(); }")
    at = html.rfind("</body>")
    if at < 0: raise SystemExit("tools/y8_page.py: no </body> in the 3D chess page")
    return html[:at] + "<script>\n" + SCROLL_JS + "</script>\n" + html[at:]
