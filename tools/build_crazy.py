#!/usr/bin/env python3
"""Builds the CrazyGames variant: python3 tools/build_crazy.py [out_dir]  -> bilyard8-crazy.zip
Same game, but ads / cloud save / mute / loading+gameplay events go through the CrazyGames SDK v3.
No Google/Facebook login, no real-money shop, no legal links, no service worker.
PORTAL=gamemonetize GM_ID=<game id> python3 tools/build_crazy.py [out_dir]  -> bilyard8-gamemonetize.zip (GameMonetize SDK, interstitials, no rewarded video)
PORTAL=playgama python3 tools/build_crazy.py [out_dir]  -> bilyard8-playgama.zip: the same portal game on the Playgama Bridge SDK
(saves only through bridge.storage, language from the platform, ads / audio / pause / game_ready as the Playgama required steps ask)."""
import sys, zipfile, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(root, "index.html"), encoding="utf-8").read()

def sub(old, new, count=1):
    global src
    assert src.count(old) >= 1, "missing: " + old[:60]
    src = src.replace(old, new, count)

PG = os.environ.get("PORTAL", "crazy") == "playgama"
GM = os.environ.get("PORTAL", "crazy") == "gamemonetize"   # GameMonetize: PORTAL=gamemonetize GM_ID=<game id> python3 tools/build_crazy.py <dir> -> bilyard8-gamemonetize.zip
if GM and "SQUEEZE" not in os.environ: os.environ["SQUEEZE"] = "1"   # GameMonetize: the pictures are squeezed (PSNR >= 36 dB each, smooth ones untouched): the zip stays under the 35.2 MB that went through; SQUEEZE= (empty) switches it off (the tests do, for speed)
if GM and os.environ.get("SQUEEZE"):
    try: import numpy, PIL   # the squeeze skips a picture silently when these are missing: then the zip would be the unsqueezed 36 MB one, which GameMonetize did not apply
    except ImportError: sys.exit("GameMonetize build: the picture squeeze needs numpy and Pillow (try /usr/bin/python3); SQUEEZE= (empty) builds without it")
GM_ID = os.environ.get("GM_ID", "esjcoyx21kbp842me139bq7bsc5vspio")
GM_HEAD = r'''<script>
// GameMonetize SDK: SDK_GAME_PAUSE / SDK_GAME_START come around every ad (the game is silent and does not take input while an ad is on)
window.__gmN = {ready: 0, pause: 0, start: 0, asked: 0, other: ""};   // what the SDK did (shown at the end of the Settings page: "GM sdk .. ready .. asked .. shown ..")
window.SDK_OPTIONS = {gameId: "%s", onEvent: function (a) {
  try { var n = window.__gmN; if (a.name === "SDK_GAME_PAUSE") { n.pause++; window.__B8_MUTE = true; if (window.__gmAd) window.__gmAd("pause"); }
  else if (a.name === "SDK_GAME_START") { n.start++; window.__B8_MUTE = false; if (window.__gmAd) window.__gmAd("start"); }
  else if (a.name === "SDK_READY") { window.__gmReady = true; n.ready = 1; } else { n.other = String(a.name); if (a.name === "AD_CANCELED" || a.name === "AD_ERROR") n.err = (n.err | 0) + 1; } } catch (e) {}
}};
(function (a, b, c) { var d = a.getElementsByTagName(b)[0]; a.getElementById(c) || (a = a.createElement(b), a.id = c, a.src = "https://api.gamemonetize.com/sdk.js", d.parentNode.insertBefore(a, d)); })(document, "script", "gamemonetize-sdk");
</script>''' % GM_ID
PG_HEAD = r'''<script src="https://bridge.playgama.com/v2/stable/playgama-bridge.js"></script>
<script>
// Playgama: the Bridge is the first script; the game code runs only after bridge.initialize() and the saved keys are loaded (see the b8main loader at the end of the page)
(function () {
var KEYS = ["billiard8v2", "bilyard8v2", "b8guest", "b8acct", "b8finv", "b8server", "b8pn", "b8kb"];
var C = window.__B8C = {}, dirty = {}, timer = 0, B = window.bridge, live = false;
function flush() {
  clearTimeout(timer); timer = 0;
  var ks = Object.keys(dirty); if (!ks.length || !live) return; dirty = {};
  var setK = [], setV = [], del = [];
  ks.forEach(function (k) { if (k in C) { setK.push(k); setV.push(C[k]); } else del.push(k); });
  try { if (setK.length) B.storage.set(setK, setV).catch(function () {}); if (del.length) B.storage.delete(del).catch(function () {}); } catch (e) {}
}
function mark(k) { dirty[k] = 1; if (!timer) timer = setTimeout(flush, 4000); }   // changes are gathered: one write every few seconds at most, never per frame
window.__b8Put = function (k, v) { C[k] = v; mark(k); };
window.__b8Del = function (k) { delete C[k]; mark(k); };
window.__b8Flush = flush;
addEventListener("pagehide", flush); document.addEventListener("visibilitychange", function () { if (document.hidden) flush(); });
window.__B8_READY = (B ? B.initialize() : Promise.reject(new Error("no bridge"))).then(function () {
  live = true;
  try { window.__B8_LANG = String(B.platform.language || "").toLowerCase().slice(0, 2); } catch (e) {}
  return B.storage.get(KEYS);
}).then(function (vals) {
  KEYS.forEach(function (k, i) { var v = vals && vals[i]; if (v !== null && v !== undefined) C[k] = typeof v === "string" ? v : JSON.stringify(v); });
}).catch(function (e) { console.warn("Playgama Bridge:", e); });
})();
</script>'''
sub("<head>", '<head>\n' + (PG_HEAD if PG else GM_HEAD if GM else '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>'))
# portal mode on: no card shop, no Google/Facebook, no service worker, server taken from CONFIG
sub("const ON_PORTAL = /(^|\\.)y8\\.com$", "const CRAZY_BUILD = true;\nconst ON_PORTAL = CRAZY_BUILD || /(^|\\.)y8\\.com$")
sub("function y8Init() {\n", "function y8Init() {\nif (CRAZY_BUILD) return " + ("playgamaInit" if PG else "gamemonetizeInit" if GM else "crazyInit") + "();\n")
# The 3D table tennis (README "Table tennis in 3D"): the Playgama zip carries tt3d/ (three.js, the bat, the ball: 0.9 MB) and the page draws 3D bats there (the owner, Dec 5, a screenshot of Y8: "look at the tennis on Y8":
# a portal page without the files draws the flat flag discs). GameMonetize (and CrazyGames) keep false: no files, the flat picture, nothing is fetched.
TT_FILES = ["three.min.js", "paddle.glb", "ball.glb"]
if PG: sub("const TB3_PORTAL_FILES = false;", "const TB3_PORTAL_FILES = true;")
# The WORLD CHAT (index.html NO_WORLD): ON in the Playgama and GameMonetize zips like everywhere else (the owner, Dec 5: "in the lobby of shashka, chess, mafia, hockey, tennis I cannot post the lobby to the world chat"); only a CrazyGames zip keeps it off
# (that portal is not in use and its chat rules were never checked).
if not PG and not GM: sub("const NO_WORLD = false;", "const NO_WORLD = true;")
else: assert "const NO_WORLD = false;" in src, "the world chat switch (NO_WORLD) is gone from the page"
CRAZY_JS = r'''
function crazyInit() {
const CG = () => window.CrazyGames && window.CrazyGames.SDK;
const bye = () => Promise.resolve();
let playing = false;
const run = async () => {
const sdk = CG(); if (!sdk) return;
try { await sdk.init(); } catch (e) { console.warn("CrazyGames init failed", e); return; }
try { sdk.game.loadingStart(); } catch (e) {}
Y8.sdk = {
showAd(o) {
return new Promise(resolve => {
const type = o.type === "reward" ? "rewarded" : "midgame";
let got = false;
sdk.ad.requestAd(type, {
adStarted: () => { try { o.beforeAd && o.beforeAd(); } catch (e) {} },
adFinished: () => { got = true; o.adViewed && o.adViewed(); o.adBreakDone && o.adBreakDone(); resolve(); },
adError: () => { o.adDismissed && o.adDismissed(); o.adBreakDone && o.adBreakDone(); resolve(); },
});
});
},
saveData(o) { try { sdk.data.setItem(o.key, o.value); } catch (e) {} return bye(); },
loadData(o) { try { return Promise.resolve(sdk.data.getItem(o.key)); } catch (e) { return Promise.resolve(null); } },
awardAchievement: bye, saveLeaderboardScore: bye, trackCustomEvent: bye, showAchievements: bye, showLeaderboard: bye, login() {},
};
Y8.adsReady = true; Y8.user = {nickname: ""};
cloudSaveHook = y8QueueSave;
y8LoadCloud();
updateY8Ui();
try {
const apply = s => { if (!s) return; if (typeof s.muteAudio === "boolean") Snd.setMuted(s.muteAudio || !!profile.muted); document.body.classList.toggle("nochat", !!s.disableChat); };
apply(sdk.game.settings); sdk.game.addSettingsChangeListener(apply);
} catch (e) {}
try { sdk.game.loadingStop(); } catch (e) {}
// the lobby (index.html) reports its life cycle here: created -> invite link + button, open(joinable?) -> room update, leave
lobbyHook = (ev, code, joinable) => {
if (ev === "created") crazyInvite(code);
else if (ev === "open") { crazyRoom(code, joinable); try { if (joinable) sdk.game.showInviteButton({roomId: code}); else sdk.game.hideInviteButton(); } catch (e) {} }
else if (ev === "leave") { crazyInviteHide(); crazyLeave(); }
};
// invite link: a friend who opens it lands straight in the lobby (IsInstantMultiplayer)
try {
const rid = String(sdk.game.getInviteParam("roomId") || sdk.game.getInviteParam("roomName") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
if (rid.length >= 3) setTimeout(() => lobbyJoin(rid), 3000);
else if (sdk.game.isInstantMultiplayer) setTimeout(() => lobbyCreate(), 3000);   // party leader: straight into a fresh lobby, no menus
} catch (e) {}
window.addEventListener("pagehide", () => { try { sdk.game.leftRoom(); } catch (e) {} });
try {
sdk.game.addJoinRoomListener(q => { const id = String((q && (q.roomId || q.roomName)) || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8); if (id.length >= 3) lobbyJoin(id); });
} catch (e) {}
setInterval(() => {
try { if (mode === "game" && !playing) { playing = true; sdk.game.gameplayStart(); } else if (mode !== "game" && playing) { playing = false; sdk.game.gameplayStop(); } } catch (e) {}
}, 1000);
};
if (CG()) run(); else window.addEventListener("load", run, {once: true});
}
'''
CRAZY_JS += r'''
function crazyInvite(code) {
try {
const g = window.CrazyGames.SDK.game;
const link = g.inviteLink({roomId: code}); lobbyLink = link;
try { navigator.clipboard.writeText(link).catch(() => {}); } catch (e) {}
g.showInviteButton({roomId: code});
crazyRoom(code, true);
} catch (e) {}
}
function crazyRoom(code, joinable) {
try { window.CrazyGames.SDK.game.updateRoom({roomId: code, isJoinable: !!joinable, inviteParams: {roomId: code}}); } catch (e) {}
}
function crazyLeave() { try { window.CrazyGames.SDK.game.leftRoom(); } catch (e) {} }
function crazyInviteHide() { try { window.CrazyGames.SDK.game.hideInviteButton(); } catch (e) {} }
'''
PG_JS = r'''
function playgamaInit() {
const B = window.bridge; if (!B || !B.platform) return;
const P = B.platform, A = B.advertisement || {}, EV = B.EVENT_NAME || {};
const bye = () => Promise.resolve();
let cur = null;   // the ad on screen: {kind, handle(state)}
const achSent = new Set();
const onState = kind => state => { try { if (cur && cur.kind === kind) cur.handle(String(state)); } catch (e) {} };
try { A.on(EV.INTERSTITIAL_STATE_CHANGED, onState("interstitial")); A.on(EV.REWARDED_STATE_CHANGED, onState("rewarded")); } catch (e) {}
Y8.sdk = {
// the game's own ad hook: type "reward" = rewarded video (a reward only in the "rewarded" state), anything else = an interstitial at a natural pause (Bridge decides when one is really shown)
showAd(o) {
return new Promise(resolve => {
const kind = o.type === "reward" ? "rewarded" : "interstitial";
let supported = false; try { supported = !!(kind === "rewarded" ? A.isRewardedSupported : A.isInterstitialSupported); } catch (e) {}
const call = () => kind === "rewarded" ? A.showRewarded() : A.showInterstitial(o.name === "game-start" ? "game_start" : "between_matches");   // the ad when the game opens has its own placement
let over = false, guard = 0;
const end = () => { if (over) return; over = true; cur = null; clearTimeout(guard); try { o.adBreakDone && o.adBreakDone(); } catch (e) {} resolve(); };
if (!supported) { try { o.adDismissed && o.adDismissed(); } catch (e) {} return end(); }
let rewarded = false;
cur = {kind, handle: s => {
if (s === "opened") { try { o.beforeAd && o.beforeAd(); } catch (e) {} }
else if (s === "rewarded") { rewarded = true; try { o.adViewed && o.adViewed(); } catch (e) {} }
else if (s === "closed") end();
else if (s === "failed") { if (!rewarded) { try { o.adDismissed && o.adDismissed(); } catch (e) {} } end(); }
}};
guard = setTimeout(end, 120000);
const fire = () => { try { call(); } catch (e) { end(); } };
// Bridge refuses an interstitial that is asked BEFORE the game has said "game_ready" (state "failed", nothing shown; Bridge 2.4.3 AdvertisementModule.show): the entry ad is asked a moment after the logo goes and the game_ready message follows it by a few hundred ms, so it waits for that message (at most ~9 s: game_ready goes out within 7.4 s whatever happens)
if (kind === "interstitial" && !Y8.gameReady) { let n = 0; const wait = () => { if (Y8.gameReady || ++n > 90) fire(); else setTimeout(wait, 100); }; wait(); } else fire();
});
},
saveData: bye, loadData: bye, trackCustomEvent: bye,
// achievements: the game unlocks each one once; Bridge tracks them (locally on Playgama, natively on Y8 / Lagged, ids in the config)
awardAchievement(o) { try { const k = String(o.achievementKey || ""); if (k && !achSent.has(k) && B.achievements) { achSent.add(k); return Promise.resolve(B.achievements.unlock(k)).catch(() => {}); } } catch (e) {} return bye(); }, showAchievements: bye, showLeaderboard: bye, login() {},
// the total winnings go to the platform's leaderboard where there is one (Facebook, Yandex, Y8 ... through Playgama); on Playgama itself the type is "not_available" (nothing is sent) unless the config carries the Bridge SaaS public token:
// then Bridge reports "in_game" and setScore goes to Playgama's own leaderboard service (see PG_SAAS_TOKEN below)
saveLeaderboardScore(o) { try { const L = B.leaderboards; if (L && L.type && L.type !== "not_available") return Promise.resolve(L.setScore("main", Math.max(0, Math.floor(+o.points || 0)))).catch(() => {}); } catch (e) {} return bye(); },
};
let rewardedOk = false; try { rewardedOk = !!A.isRewardedSupported; } catch (e) {}
Y8.adsReady = rewardedOk;   // the reward buttons show only where rewarded video exists
Y8.startAds = "bridge";   // an interstitial request before a solo match too (Bridge decides whether one really shows)
Y8.user = {nickname: ""};
updateY8Ui();
// audio: start muted when the platform says so, follow its audio and pause events (tab switch, an ad opening)
let audioOn = P.isAudioEnabled !== false, paused = false;
const applyAudio = () => { window.__B8_MUTE = !audioOn || paused; try { Snd.setMuted(!!profile.muted); } catch (e) {} };   // __B8_MUTE: the platform's silence, kept apart from the player's own mute switch
applyAudio();
try { P.on(EV.AUDIO_STATE_CHANGED, en => { audioOn = en !== false; applyAudio(); }); } catch (e) {}
try { P.on(EV.PAUSE_STATE_CHANGED, p => { paused = !!p; if (paused) { try { input.charging = false; input.drag = null; input.power = 0; } catch (e) {} } b8Pause(paused, () => { paused = false; applyAudio(); }); applyAudio(); }); } catch (e) {}
// the first playable frame: the logo splash is gone and the game accepts input
let sent = false; Y8.gameReady = false;   // (Y8.gameReady turns true right after the message went out: an interstitial asked earlier waits for it, see showAd)
const ready = () => { if (sent) return; sent = true; try { const r = P.sendMessage("game_ready"); if (r && r.catch) r.catch(() => {}); } catch (e) {} Y8.gameReady = true; setTimeout(pgAchSync, 2000); };
const t0 = Date.now(), iv = setInterval(() => { if (!document.getElementById("boot") || Date.now() - t0 > 7000) { clearInterval(iv); setTimeout(ready, 400); } }, 250);
}
// A REAL pause. The platform's pause message (an ad is on, the tab is hidden, the platform's own menu is open; Playgama's certification asks "Did the game pause?") used to silence the game only. Now a solo / bot / practice match STANDS STILL:
// the balls, the bot's thinking and shot, the turn clock (its number and its ring), the intro and the banners all wait, and go on from the same moment when the platform says "go on" (the clocks of the match are moved on by the time that passed).
// An ONLINE match (G.net) is only silenced: the opponent's clock keeps running and one side cannot stop the table. frame() asks b8Frz() (patched in by tools/build_crazy.py, Playgama only).
var b8PauseAt = 0, b8PauseSince = 0, b8PauseTimer = 0, B8_PAUSE_MAX = 180000;
function b8Pause(on, release) {
  if (on) {
    if (!b8PauseAt) b8PauseAt = b8PauseSince = performance.now();
    // a "go on" message that never comes must not freeze the solo matches for good: a visible page that has been paused for minutes (no ad lasts that long) goes on by itself
    if (!b8PauseTimer) b8PauseTimer = setInterval(() => { if (b8PauseAt && document.visibilityState === "visible" && performance.now() - b8PauseSince > B8_PAUSE_MAX) { b8Pause(false); try { release && release(); } catch (e) {} } }, 1000);
    return;
  }
  b8Frz(); b8PauseAt = 0; clearInterval(b8PauseTimer); b8PauseTimer = 0;
}
function b8Frz() {   // true while the match stands still; every call also moves the match's clocks on by the time that has passed since the last call, so the turn clock shows the same number before and after the pause
  if (!b8PauseAt) return false;
  const G = game; if (!G || G.net) return false;
  const now = performance.now(), d = now - b8PauseAt; b8PauseAt = now;
  if (d > 0) {
    G.turnStart += d;
    if (G.intro) G.intro.t0 += d;
    if (G.banner) G.banner.t0 += d;
    if (G.pill) G.pill.until += d;
    for (const b of G.bubbles) if (b) { b.until += d; if (b.t0) b.t0 += d; }
    if (G.venue && G.venue.t0) G.venue.t0 += d;
    if (G.movingSince) G.movingSince += d;
    if (G.handUntil) G.handUntil += d;
  }
  return true;
}
// Achievements (Playgama's Bridge docs: declare them in the config - id / name / description, see tools/pg_achievements.json - and unlock each one ONCE, when it is earned; Bridge keeps them for the platform; they are not asked back, the game's own window shows them).
// The 9 main ones go through the game's unlock() -> y8Achievement() -> awardAchievement (above); the 62 of the second set (profile.ach2, checkAch()) go through pgAch() (patched in); what a player earned BEFORE this build is sent once (profile.pgAchSync).
function pgAch(id) { try { if (Y8.sdk && id) return Y8.sdk.awardAchievement({achievementKey: String(id)}); } catch (e) {} }
function pgAchSync() {
  try {
    if (profile.pgAchSync === 1) return;
    Object.keys(profile.ach || {}).concat(Object.keys(profile.ach2 || {})).forEach(pgAch);
    profile.pgAchSync = 1; save();
  } catch (e) {}
}
// Playgama's leaderboard in "in_game" mode (bridge.leaderboards.type === "in_game"; the certification step "Leaderboards" said "Leaderboard entries were not requested"): the platform keeps the scores (setScore, see saveLeaderboardScore above)
// and the GAME draws the table from getEntries(id). The leaderboard screen then has a "Playgama" tab, and it is the one that opens first, so the entries are asked for when the screen opens.
// In every other mode (not_available, native_popup, no Bridge) nothing changes: no tab, no request. The game's own server leaderboard stays in its other tabs.
var PG_LB_ID = "main";
function pgLbOn() { try { const L = window.bridge && window.bridge.leaderboards; return !!L && String(L.type) === "in_game" && typeof L.getEntries === "function"; } catch (e) { return false; } }
function pgLbOpen() {   // the leaderboard screen is opening
  const on = pgLbOn(), t = document.getElementById("lbPgTab"); if (t) t.style.display = on ? "" : "none";
  if (on) lbScope = "pg"; else if (lbScope === "pg") lbScope = "world";
}
function pgLbHead() { const c = document.querySelector("#leader .lbcols"); if (c) c.style.display = lbScope === "pg" ? "none" : ""; }   // (its "weekly winnings" label is for the game's own tabs)
function pgLeader() {
  const list = $("lbList"), tok = pgLeader.tok = (pgLeader.tok | 0) + 1, alive = () => tok === pgLeader.tok && lbScope === "pg";
  $("lbInfo").innerHTML = '<div class="lbemb"><span>🎮</span></div><div><div class="ttl">Playgama</div></div>';
  list.innerHTML = `<div class="muted" style="text-align:center;padding:20px">${T("Yuklanmoqda…")}</div>`; lbDecoFit();
  const L = window.bridge.leaderboards, won = Math.max(0, Math.floor(+profile.won || 0));
  if (won > 0) { try { Promise.resolve(L.setScore(PG_LB_ID, won)).catch(() => {}); } catch (e) {} }   // the player's total winnings go with the visit (they also go after a match), so he is in the table; the entries are not held back by it
  let p; try { p = Promise.resolve(L.getEntries(PG_LB_ID)); } catch (e) { p = Promise.reject(e); }
  p.then(en => {
    if (!alive()) return;
    // Bridge SaaS hands over the backend's JSON as it is (it does not look at the HTTP status): a table inside a wrapper is used, an object without a table (an error answer, e.g. the leaderboard is not created in the dashboard yet) counts as no connection
    if (en && typeof en === "object" && !Array.isArray(en)) { const w = ["entries", "data", "items", "results", "leaderboard", "rows"].map(k => en[k]).find(Array.isArray); if (!w) throw new Error("no table"); en = w; }
    en = Array.isArray(en) ? en : [];
    const ea = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
    let mine = ""; try { mine = String(window.bridge.player.id); } catch (e) {}
    const rows = en.slice(0, 100).map((e, i) => {
      e = e || {}; const rk = e.rank > 0 ? e.rank | 0 : i + 1, nm = e.name ? String(e.name) : "", url = /^https:\/\//.test(String(e.photo || "")) ? String(e.photo) : "";
      let h = 0; for (const ch of String(e.id == null ? nm : e.id)) h = (h * 31 + ch.charCodeAt(0)) % 997;
      const av = url ? `<img src="${ea(url)}" alt="" referrerpolicy="no-referrer" style="width:var(--lbav);height:var(--lbav);border-radius:50%;object-fit:cover" onerror="this.replaceWith(document.createTextNode('👤'))">` : avHTML(h % 12, 0, 40);
      const mdl = rk <= 3 ? `<i class="lbmd" style="background-image:${lbMedalURL(rk - 1)}"></i>` : `<span class="rkn">${fmt(rk)}</span>`;
      return `<div class="lbr${rk <= 3 ? " r" + rk : ""}${mine && e.id != null && String(e.id) === mine ? " me" : ""}"><div class="rk">${mdl}</div><div class="avc">${av}</div><span></span><span></span><div class="nm"><div><b>${ea(nm || "?")}</b></div></div><div class="amt">${fmtS(+e.score || 0)} <span class="coin"></span></div></div>`;
    }).join("");
    list.innerHTML = rows || `<div class="muted" style="text-align:center;padding:20px">${T("Hali yo'q")}</div>`; lbDecoFit();
  }).catch(() => { if (alive()) { list.innerHTML = `<div class="muted" style="text-align:center;margin-bottom:10px">📡 ${T("Server bilan aloqa yo'q. Internetni tekshiring.")}</div>`; lbDecoFit(); } });
}
'''
GM_JS = r'''
function gamemonetizeInit() {
const bye = () => Promise.resolve();
let last = 0, waiter = null;
Y8.sdk = {
// GameMonetize has no rewarded video, only interstitials (sdk.showBanner()). An interstitial between matches / at game open: at most one every 90 s; the game goes on when the SDK says SDK_GAME_START (or after a safety timeout).
// A "reward" key (the 📺 keys: extra spin, unlock ...) uses the same interstitial and pays ONLY when the SDK really showed an ad (SDK_GAME_PAUSE came, then SDK_GAME_START): the SDK itself refuses a second ad inside its own gap (130 s on GameMonetize's domains:
// it answers SDK_GAME_START at once, without a pause), then the key says "no ad now" and pays nothing. The SDK cannot tell a watched ad from a skipped one: any shown ad counts.
showAd(o) {
return new Promise(resolve => {
const reward = o.type === "reward";
if (!reward && Date.now() - last < 90000) { try { o.adDismissed && o.adDismissed(); } catch (e) {} return resolve(); }
if (!reward) last = Date.now();
let over = false, shown = false; const err0 = (window.__gmN && window.__gmN.err) | 0; try { window.__gmN.asked++; } catch (e) {}
const end = () => { if (over) return; over = true; waiter = null;
if (reward && !shown) { try { Y8.lastWhy = last ? "next ad in ~" + Math.max(5, Math.round(130 - (Date.now() - last) / 1000)) + " s" : "no ad came"; o.adDismissed && o.adDismissed(); } catch (e) {} }
else if (reward) { try { o.adViewed && o.adViewed(); } catch (e) {} }
try { o.adBreakDone && o.adBreakDone(reward && !shown ? {breakStatus: "frequencyCapped"} : undefined); } catch (e) {} resolve(); };
// when the VIDEO ad has no fill the SDK cancels it (SDK_GAME_START, no pause), tries once more and then shows its own DISPLAY ad (#promo: black screen, "You can skip this in N secs"; it sends no event at all): a key waits a few seconds for that screen
// and pays when the player has closed it (the screen covers the game, so it cannot be dodged); the other asks do not wait
let watching = false; const promoWatch = () => watching;
const watchPromo = () => { watching = true; let t = 0; const iv = setInterval(() => { t += 250; const el = document.getElementById("promo") || document.getElementById("promo-new"), up = !!el && getComputedStyle(el).display !== "none";
if (over) return clearInterval(iv);
if (up && !shown) { shown = true; last = Date.now(); try { o.beforeAd && o.beforeAd(); } catch (e) {} }
if (shown && !up) { clearInterval(iv); return end(); }   // (closed)
if (!shown && t > 9000) { clearInterval(iv); end(); }   // (no second ad came)
if (t > 60000) { clearInterval(iv); end(); } }, 250); };
waiter = s => { if (s === "pause" && !shown) { shown = true; last = Date.now(); try { o.beforeAd && o.beforeAd(); } catch (e) {} } else if (s === "start") { if (reward && !shown && ((window.__gmN.err | 0) > err0)) watchPromo(); else end(); } };   // (only after an ad error: a refusal inside the SDK's gap has none and ends at once)
setTimeout(end, 60000);
const fire = () => { try { window.sdk.showBanner(); } catch (e) { return end(); } setTimeout(() => { if (!shown && !promoWatch()) end(); }, reward ? 7000 : 4000); };   // (no ad came: nothing to wait for; a key waits a little longer for the ad request)
// the game's own entry ad can be asked before the SDK script has arrived (it loads from GameMonetize): wait for it up to 6 s, then go on without an ad
let n = 0; const wait = () => { if (window.sdk && window.sdk.showBanner) return fire(); if (++n > 24) return end(); setTimeout(wait, 250); };
wait();
});
},
saveData: bye, loadData: bye, trackCustomEvent: bye, awardAchievement: bye, showAchievements: bye, showLeaderboard: bye, saveLeaderboardScore: bye, login() {},
};
window.__gmAd = s => { if (waiter) waiter(s); };
setInterval(() => { try { const bl = document.getElementById("setBuild"); if (!bl) return; const n = window.__gmN || {};
bl.textContent = bl.textContent.replace(/ · GM sdk.*$/, "") + " · GM sdk " + (window.sdk && window.sdk.showBanner ? "ok" : "none") + " ready " + (n.ready ? "ok" : "no") + " asked " + (n.asked | 0) + " shown " + (n.pause | 0) + (n.other ? " (" + n.other + ")" : ""); } catch (e) {} }, 2000);
Y8.adsReady = true;   // the 📺 keys work through an interstitial (see showAd): they pay only when the SDK really showed an ad
Y8.user = {nickname: ""};
updateY8Ui();
}
'''
sub("function y8LoadCloud() {", (PG_JS if PG else GM_JS if GM else CRAZY_JS) + "function y8LoadCloud() {")
# keep the player's own name; no Y8 nickname
sub('String(Y8.user.nickname || "O\'yinchi"', 'String((!CRAZY_BUILD && Y8.user.nickname) || "O\'yinchi"')
sub('"☁️", T("Saqlangan o\'yin yuklandi"), "Y8")', '"☁️", T("Saqlangan o\'yin yuklandi"), CRAZY_BUILD ? "" : "Y8")')
# invite: the portal allows no link to another site (the page on Render), so the friend-code share carries the code only
sub('const web = (/^https?:/.test(location.protocol)', 'const web = CRAZY_BUILD ? "" : (/^https?:/.test(location.protocol)')
# lobby invite through the CrazyGames invite link / button
# chat stays (typed + phrases + voice) but every typed line goes through a swear filter, in and out; SDK disableChat hides all of it
FILTER_JS = r'''
const BAD_RE = /(f+u+c+k+|sh[i1]+t|b[i1]tch|a+ssh[o0]le|d[i1]ck|c[u]nt|n[i1]gg|wh[o0]re|sl[u]t|bastard|х[уy]+[йяеёию]|п[и1]зд|бл[яa]+[дт]|[еe]б[аaуyлн]|[еe]бать|сук[аи]|муд[аа]к|гандон|п[и1]д[оа]р|\bsik\b|\bsikay|qo.?t[oa]q|jalab|onangni|ammangni|nomussiz|\bkot\b|\bharom[iy]\b)/gi;
const cleanChat = s => String(s || "").replace(BAD_RE, m => "*".repeat(m.length));
'''
sub("function sendChat(msg) {", FILTER_JS + "function sendChat(msg) {\nif (CRAZY_BUILD) msg = cleanChat(msg);")
sub('const msg = String(m.msg || "").slice(0, 40); bubble(1, msg, 5000);', 'const msg = (CRAZY_BUILD ? cleanChat : String)(String(m.msg || "").slice(0, 40)); bubble(1, msg, 5000);')   # (the opponent's line is cleaned on the portals: the bubble, the chat log and the unread dot all get the cleaned text)
sub('<head>', '<head>\n<style>.nochat #gChat,.nochat #gVoice,.nochat #chatPanel,.nochat #cheerBar,.nochat #lbChat,.nochat #lbChatG,.nochat .lbchb{display:none!important}\n/* the portal has its own sign-in: no Google / Facebook / account switching / recovery-key rows in Settings */\n.setrow:has(#setLogin),.setrow:has(#setSwitch),.setrow:has(#setKey),.setrow:has(#setRecover){display:none!important}</style>')
# default language: the device language (English stays English); the country-based guess is for the standalone game only
sub('const cl = CC_LANG[profile.country || detectCountry()];', 'const cl = CRAZY_BUILD ? "" : CC_LANG[profile.country || detectCountry()];')
# the portal brings its own full-screen button and shows no outside pages: no own full-screen buttons / auto full screen, no legal links in Settings
if PG or GM:   # Playgama's page has no full-screen button of its own (GameMonetize: the owner asked for them back, Nov 20: "did you remove the full-screen one?" - the else branch below is for CrazyGames, which brings its own): the game keeps its two (menu bar, in a match); no automatic full screen on the first tap, only on the button.
    # They stay hidden where the browser does not allow full screen for the game's frame (document.fullscreenEnabled false). On a phone the button also turns the screen to landscape.
    sub("function goFullscreen(force) {\n", "function goFullscreen(force) {\nif (CRAZY_BUILD && !force) return;\n")
    sub("const can = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen); fb.style.display", "const can = document.fullscreenEnabled !== false && !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen); fb.style.display")
    sub('$("fsBtn").onclick = toggleFullscreen;', '$("fsBtn").onclick = toggleFullscreen; if (document.fullscreenEnabled === false) $("fsBtn").style.display = "none";')
else:
    sub("function goFullscreen(force) {\n", "function goFullscreen(force) {\nif (CRAZY_BUILD) return;\n")
    sub('<button class="iconbtn" id="fsBtn" title="To\'liq ekran">⛶</button>', '')
    sub('<button class="gbtn gray" id="gFs" title="To\'liq ekran">⛶</button>', '')
    sub('$("fsBtn").onclick = toggleFullscreen;', 'if ($("fsBtn")) $("fsBtn").onclick = toggleFullscreen;')
    sub('{ const fb = $("gFs"); const can = ', '{ const fb = $("gFs"); if (!fb) { /* CrazyGames: no own full-screen button */ } else { const can = ')
    sub('document.addEventListener("webkitfullscreenchange", sync); }', 'document.addEventListener("webkitfullscreenchange", sync); } }')
sub('<br><a href="/privacy" target="_blank" style="color:#8fc4ff">${T("Maxfiylik siyosati")}</a> · <a href="/terms" target="_blank" style="color:#8fc4ff">${T("Foydalanish shartlari")}</a> · <a href="/refund" target="_blank" style="color:#8fc4ff">${T("Refund")}</a></div>`;', '</div>`;')
# language: English first (CrazyGames requires English; reviewers must not meet another language by chance). The other languages stay one tap away in Settings.
sub("function detectLang() {\nconst saved = profile.lang;\nif (saved && LANGS[saved]) return saved;\n", "function detectLang() {\nconst saved = profile.lang;\nif (saved && LANGS[saved]) return saved;\n" + ("if (CRAZY_BUILD) { const l = window.__B8_LANG; return l && LANGS[l] ? l : \"en\"; }\n" if PG else "if (CRAZY_BUILD) return \"en\";\n"))   # Playgama: the platform's language is the source language; CrazyGames: English first
# hide Y8-only UI
sub("${Y8.sdk && !TG_LAUNCH ? `<div class=\"card\"", "${!CRAZY_BUILD && Y8.sdk && !TG_LAUNCH ? `<div class=\"card\"")
sub('<button class="btn orange y8ad" id="y8Lb" style="display:none;padding:8px 14px;font-size:16px">🏆 Y8</button>', '')
sub('$("y8Lb").onclick =', 'if ($("y8Lb")) $("y8Lb").onclick =')
sub('<div id="hLegal"><a href="/terms" target="_blank">Terms of Service</a> · <a href="/privacy" target="_blank">Privacy Policy</a> · <a href="/refund" target="_blank">Refund Policy</a></div>', '<div id="hLegal"></div>')

# first open: straight onto the table (practice) with the skippable pulsing-marks tutorial, no menus in the way (CrazyGames quality guideline: onboarding in gameplay)
sub("try { loginSplash(); } catch (e) {}\nrequestAnimationFrame(frame);", "try { loginSplash(); } catch (e) {}\nif (!profile.tutDone && !(profile.games | 0)) setTimeout(() => { try { if (mode !== \"game\" && !$(\"modal\").classList.contains(\"on\")) startMatch(\"practice\", CITIES[0]); } catch (e) {} }, 1500);\nrequestAnimationFrame(frame);")

# sharper picture on portals (reviewers judge the game in a small iframe on an ordinary 1x monitor): the canvas is drawn at about twice the page size (never above ~2560 px wide unless the screen itself is denser)
# and shrunk by the browser, graphics level High by default, high-quality image smoothing
sub('let gq = DEV_GFX; try { gq = (profile.set && profile.set.gfx) || DEV_GFX; } catch (e) {}', 'let gq = "high"; try { gq = (profile.set && profile.set.gfx) || "high"; } catch (e) {}')
sub("dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, ({low: 1.5, mid: 2, high: 2.5, ultra: 4})[gq] || 2.5) * dprAuto);", "dpr = Math.max(1, Math.min(Math.max(window.devicePixelRatio || 1, Math.min(2, 2560 / Math.max(vw, 1))), ({low: 1.5, mid: 2, high: 2.5, ultra: 4})[gq] || 2.5) * dprAuto);")
sub("if (cv.width !== cw) cv.width = cw; if (cv.height !== ch) cv.height = ch; }", 'if (cv.width !== cw) cv.width = cw; if (cv.height !== ch) cv.height = ch; try { ctx.imageSmoothingQuality = "high"; } catch (e) {} }')
sub('const SET_DEF = { gfx: DEV_GFX, fps: "90"', 'const SET_DEF = { gfx: "high", fps: "90"')
# Playgama-only patches
sub('<head>', '<head>\n<style>.chanonly{display:none!important}</style>')   # the channel name switch and the channel row mean nothing on a portal
if GM:   # the SDK's pause (an ad is on) silences the game; interstitials at natural pauses, no rewarded video
    # the ad when the game opens (once per visit, new players too, not for ad-free players): GameMonetize's check wants to SEE an ad shown through the SDK, and this ad used to wait for rewarded video (Y8.adsReady), which GameMonetize does not have, so it never came (the owner's Verify screenshot, Nov 17: "no ad")
    sub("if (!ON_PORTAL || Y8.pre || !Y8.sdk || !Y8.adsReady || profile.adfree || !profile.tutDone || Y8.busy) return;", "if (!ON_PORTAL || Y8.pre || !Y8.sdk || profile.adfree || Y8.busy) return;")
    sub("master = ac.createGain(); master.gain.value = profile.muted ? 0 : level();", "master = ac.createGain(); master.gain.value = (profile.muted || window.__B8_MUTE) ? 0 : level();")
    sub("setMuted(m) { if (master) master.gain.setTargetAtTime(m ? 0 : level(), ac.currentTime, 0.02); },", "setMuted(m) { if (master) master.gain.setTargetAtTime(m || window.__B8_MUTE ? 0 : level(), ac.currentTime, 0.02); },")
    sub("if (Y8.sdk && Y8.adsReady && Y8.matches % (Y8.every || 2) === 0 && Date.now() - Y8.lastBreak > 90000 && !profile.adfree && (!Y8.app || (profile.tutDone && (profile.games | 0) >= 3))) {", "if (Y8.sdk && Y8.matches % (Y8.every || 2) === 0 && Date.now() - Y8.lastBreak > 90000 && !profile.adfree) {")
    sub("if (!Y8.sdk || !Y8.adsReady || Y8.busy) return resolve(false);", 'if (!Y8.sdk || (type === "reward" && !Y8.adsReady) || Y8.busy) return resolve(false);')
    sub('!Y8.adsReady ? "sdk-not-ready"', '!Y8.adsReady ? "no-rewarded-video-here"')   # (GameMonetize has banner ads only: the 📺 keys cannot work, and the line under the toast must not read like a fault)
if PG:
    # saving only through Bridge Storage: the game's one save point (store) reads a cache filled from bridge.storage BEFORE the game starts; writes go back in batches
    sub("const store = {\nget(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },\nset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },\n};",
        "const store = {\nget(k, d) { try { const v = window.__B8C[k]; return v ? JSON.parse(v) : d; } catch (e) { return d; } },\nset(k, v) { try { window.__b8Put(k, JSON.stringify(v)); } catch (e) {} },\ndel(k) { try { window.__b8Del(k); } catch (e) {} },\n};")
    # the start-up download screen (the light site's cache + HD pack) uses localStorage / sessionStorage and a service worker: a portal page has none of it (the page is one light file set in a frame)
    i = src.find('<script>\n/* First visit, like a big mobile game'); assert i > 0, "start-up download script not found"
    j = src.find("</script>", i) + len("</script>"); src = src[:i] + src[j:]
    # the logo loading bar reads the saved language: from the Bridge cache here
    sub('try { lang = (JSON.parse(localStorage.getItem("billiard8v2") || "{}").lang) || ""; } catch (e) {}', 'try { lang = (JSON.parse((window.__B8C || {})["billiard8v2"] || "{}").lang) || ""; } catch (e) {}')
    # the voice-chat preference (no voice chat on the portal) is not saved anywhere
    sub('let pref = {}; try { pref = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}\nconst save = () => { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch (e) {} };', 'let pref = {};\nconst save = () => {};')
    # "Delete my account": forget the Bridge-stored keys
    sub('try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}', 'try { Object.keys(window.__B8C || {}).forEach(k => window.__b8Del(k)); window.__b8Flush(); } catch (e) {}')
    src = src.replace("localStorage.removeItem(", "store.del(")
    for bad in ("localStorage", "sessionStorage", "indexedDB", "document.cookie"):
        assert bad not in src, "the Playgama build must not touch " + bad
    # the platform's silence (audio off / paused) also holds for a sound engine that starts later, and survives the game's own setMuted calls
    sub("master = ac.createGain(); master.gain.value = profile.muted ? 0 : level();", "master = ac.createGain(); master.gain.value = (profile.muted || window.__B8_MUTE) ? 0 : level();")
    sub("setMuted(m) { if (master) master.gain.setTargetAtTime(m ? 0 : level(), ac.currentTime, 0.02); },", "setMuted(m) { if (master) master.gain.setTargetAtTime(m || window.__B8_MUTE ? 0 : level(), ac.currentTime, 0.02); },")
    # a REAL pause (b8Pause / b8Frz in PG_JS): while the platform says "pause" a solo / bot match does not step (physics, the bot, its clocks), its animation clocks stand and the bot does not think; an online match is only silenced (b8Frz answers false for it)
    for _old, _new in (("try { update(); watchdog(); } catch (e) { onFrameError(e); }", "try { if (!b8Frz()) { update(); watchdog(); } } catch (e) { onFrameError(e); }"),
                       ("try { if (game && game.aiGen) aiStep(game); render(); }", "try { if (game && game.aiGen && !b8Frz()) aiStep(game); render(); }"),
                       ("FXS = Math.min(3, Math.max(0, (now - lastDraw) / STEP_MS)); lastDraw = now;", "FXS = Math.min(3, Math.max(0, (now - lastDraw) / STEP_MS)); lastDraw = now; if (b8Frz()) FXS = 0;")):
        assert src.count(_old) == 1, "the game's frame loop changed, the pause patch does not fit: " + _old[:60]
        sub(_old, _new)
    # the second set of achievements (profile.ach2, awarded in checkAch) goes to the platform too, each once (pgAch in PG_JS; the 9 main ones already do through unlock() -> y8Achievement())
    sub("fresh.forEach((a, k) => { profile.ach2[a.id] = Date.now() + k; });", "fresh.forEach((a, k) => { profile.ach2[a.id] = Date.now() + k; pgAch(a.id); });")
    # Playgama's leaderboard in "in_game" mode (pgLbOn / pgLbOpen / pgLeader in PG_JS): a "Playgama" tab on the leaderboard screen, hidden unless the platform says in_game; the screen opens on it and asks the platform for the entries (getEntries)
    sub('<button class="tab" data-lb="clubs">🛡 Klub ligalari</button>\n</div>', '<button class="tab" data-lb="clubs">🛡 Klub ligalari</button><button class="tab" data-lb="pg" id="lbPgTab" style="display:none">🎮 Playgama</button>\n</div>')
    sub('if (id === "leader") buildLeader();', 'if (id === "leader") { pgLbOpen(); buildLeader(); }')
    sub('clearInterval(lbTimer);\nNet.sync().then(r => { if (!r) throw new Error("offline");', 'clearInterval(lbTimer); pgLbHead();\nif (lbScope === "pg") return pgLeader();\nNet.sync().then(r => { if (!r) throw new Error("offline");')
    # ads: no own counters or timers, Bridge decides when an interstitial is really shown; the reward gate stays only for rewarded video
    sub("if (Y8.sdk && Y8.adsReady && Y8.matches % (Y8.every || 2) === 0 && Date.now() - Y8.lastBreak > 90000 && !profile.adfree && (!Y8.app || (profile.tutDone && (profile.games | 0) >= 3))) {", "if (Y8.sdk && !profile.adfree) {")
    sub("if (!Y8.sdk || !Y8.adsReady || Y8.busy) return resolve(false);", 'if (!Y8.sdk || (type === "reward" && !Y8.adsReady) || Y8.busy) return resolve(false);')
    # the ad when the game opens (once per visit, not for ad-free players; unlike Y8 also for a brand new player: the Playgama sandbox plays are mostly new players and it wants ~0.3 ad shows per play) does not wait for rewarded video support: Bridge decides whether an interstitial really shows
    sub("if (!ON_PORTAL || Y8.pre || !Y8.sdk || !Y8.adsReady || profile.adfree || !profile.tutDone || Y8.busy) return;", "if (!ON_PORTAL || Y8.pre || !Y8.sdk || profile.adfree || Y8.busy) return;")
    # an ad when the player presses the lobby button ("Do'st bilan"): the ad is asked for, the lobby screen opens when it is over or after 1.5 s at the latest (a skipped ad never keeps the player waiting)
    sub('$("tWithFr").onclick = () => go("withFrScr");', '$("tWithFr").onclick = () => { let opened = false; const open = () => { if (!opened) { opened = true; go("withFrScr"); } }; if (Y8.sdk && !profile.adfree && !Y8.busy) { setTimeout(open, 1500); y8Ad("next", "lobby").then(open); } else open(); };')
    # the game code waits for bridge.initialize() + the stored keys: it sits in a text/plain block and a loader runs it afterwards
    OPEN = '<script>\n"use strict";'
    i = src.rfind(OPEN); assert i > 0, "main script not found"
    src = src[:i] + '<script id="b8main" type="text/plain">\n"use strict";' + src[i + len(OPEN):]
    j = src.rfind("</script>") + len("</script>")
    LOADER = """
<script>
(function () {
var go = function () {
  var t = document.getElementById("b8main"); if (!t) return;
  var s = document.createElement("script"); s.text = t.textContent; t.parentNode.removeChild(t);
  document.body.appendChild(s);
  if (document.readyState === "complete") { try { window.dispatchEvent(new Event("load")); } catch (e) {} }   // the game listens for "load": it may be over by now
};
(window.__B8_READY || Promise.resolve()).then(go, go);
})();
</script>"""
    src = src[:j] + LOADER + src[j:]
PG_ACH = [("first_win", "First Win"), ("double", "Double Pot"), ("breakpot", "Power Break"), ("runout", "Clean Table"), ("champ", "Tournament Champion"), ("lucky", "Bullseye"), ("streak7", "Loyal Player"), ("rich", "Rich"), ("collector", "Collector")]   # the game's Y8_ACH table
import json
# every achievement of the game (the 9 main ones + the 62 of the second set), English name + description as the game shows them: tools/pg_achievements.js writes the file, tools/test_playgama_achievements.js checks it is current. The Y8 names (PG_ACH) stay for the first nine
_ach = json.load(open(os.path.join(root, "tools", "pg_achievements.json"), encoding="utf-8"))
assert all(k in [a["id"] for a in _ach] for k, _ in PG_ACH), "tools/pg_achievements.json lacks a main achievement"
# "initialInterstitialDelay": 0 - Bridge's own default refuses EVERY interstitial in the first 30 s after game_ready (state "failed", no ad: the owner's "Playgamada kirganda reklama qo'ymayapti"), and the game's entry ad is asked right when it opens
_cfg = {"advertisement": {"minimumDelayBetweenInterstitial": 60, "initialInterstitialDelay": 0, "interstitial": {"placements": [{"id": "between_matches"}, {"id": "game_start"}]}},
        "leaderboards": [{"id": "main", "isMain": True}],
        "achievements": [dict({"id": a["id"], "name": a["name"], "description": a["description"]}, **({"y8": {"achievement": dict(PG_ACH)[a["id"]], "achievementkey": a["id"]}} if a["id"] in dict(PG_ACH) else {})) for a in _ach]}
# Playgama's own leaderboard service (Bridge SaaS, wiki: Bridge SDK -> SaaS): the PUBLIC token of the game's card in the developer dashboard (Bridge SaaS section, at the top of the page; it is meant to sit in the game files).
# With it, Bridge 2.4.x turns the SaaS leaderboards on for the platforms playgama / playgama_sandbox / standalone by itself (their `saas` check: platform in that list AND a public token): bridge.leaderboards.type becomes "in_game",
# setScore / getEntries go to Playgama's backend (api.playgama.com/api/bridge/v1) instead of the platform, which has no leaderboard of its own ("playgama" is under "does not support" in the leaderboards docs).
# The token comes from the environment (PG_SAAS_TOKEN) or from tools/pg_saas_token.txt (one line, committed: it is public by design); neither = no `saas` block = the build of before.
# `qa_tool` is NOT listed (the wiki's example lists it): the QA tool plays the leaderboard step itself, through its own platform bridge (it sets the type "in_game" / "not supported" and sees the getEntries / setScore messages);
# with SaaS on for it the calls would go to the backend instead and the tool would never see them. PG_SAAS_QA=1 adds it back (only if Playgama says the tool needs it).
def _pg_saas_token():
    t = os.environ.get("PG_SAAS_TOKEN")
    if t is None:
        f = os.path.join(root, "tools", "pg_saas_token.txt")
        t = open(f, encoding="utf-8").read() if os.path.exists(f) else ""
    t = t.strip()
    if t and not re.fullmatch(r"[A-Za-z0-9_.\-]{8,200}", t):
        sys.exit("PG_SAAS_TOKEN / tools/pg_saas_token.txt: this does not look like a public token (8-200 letters, digits, - _ . only, no spaces; got %d characters)" % len(t))   # (the value itself is not echoed)
    return t
import re
_tok = _pg_saas_token() if PG else ""   # (the other portals neither read the file nor care what it holds)
if _tok:
    _cfg["saas"] = {"publicToken": _tok}
    if os.environ.get("PG_SAAS_QA") == "1": _cfg["saas"]["leaderboards"] = {"platforms": ["playgama", "qa_tool"]}
PG_CONFIG = json.dumps(_cfg, indent=2) + "\n"

# light build: every embedded picture becomes a real file in img/ (no base64 growth, and a picture is only downloaded when the game actually shows it)
import re, hashlib, base64
IMGS = {}
def _ext(mt): return {"webp": "webp", "png": "png", "jpeg": "jpg", "jpg": "jpg", "gif": "gif", "svg+xml": "svg"}[mt]
SQ_P = float(os.environ.get("SQ_P", "36")); SQ_B = float(os.environ.get("SQ_B", "4"))   # per-picture safety check (PSNR dB / worst 16x16 block error)
def _ok(a, b):
    import numpy as np
    e = np.abs(a.astype(np.int16) - b.astype(np.int16)).astype(np.float32)
    mse = (e ** 2).mean()
    if mse == 0: return True
    psnr = 10 * np.log10(65025 / mse)
    h, w = e.shape[:2]; h -= h % 16; w -= w % 16
    if h == 0 or w == 0: return psnr >= SQ_P
    bl = e[:h, :w].mean(axis=2).reshape(h // 16, 16, w // 16, 16).mean(axis=(1, 3))
    return psnr >= SQ_P and np.percentile(bl, 99.5) <= SQ_B
def _squeeze(raw):
    # lowest webp quality whose result still passes the check against the original; smooth pictures (table felt) fail it and stay untouched
    try:
        import io
        import numpy as np
        from PIL import Image
        im = Image.open(io.BytesIO(raw)); im.load()
        if getattr(im, "is_animated", False): return raw
        im = im.convert("RGBA"); a = np.asarray(im)
        # smooth pictures (felt, soft shadows) show stair-step blotches when squeezed: keep them as they are
        lum = a[:, :, :3].mean(axis=2); h, w = lum.shape; h -= h % 16; w -= w % 16
        if h and w and (lum[:h, :w].reshape(h // 16, 16, w // 16, 16).std(axis=(1, 3)) < 4).mean() >= float(os.environ.get("SQ_FLAT", "0.5")): return raw
        for q in (60, 70, 80, 90):
            b = io.BytesIO(); im.save(b, "WEBP", quality=q, method=4); nb = b.getvalue()
            if len(nb) >= len(raw) * 0.9: return raw
            if _ok(a, np.asarray(Image.open(io.BytesIO(nb)).convert("RGBA"))): return nb
        return raw
    except Exception:
        return raw
def _file(m):
    mt, raw = m.group(1), base64.b64decode(m.group(2))
    if mt == "webp" and os.environ.get("SQUEEZE"): raw = _squeeze(raw)   # off by default: it left blocky patches on table felt
    if os.environ.get("SINGLE") or len(raw) < int(os.environ.get("INLINE_UNDER", "0")):   # INLINE_UNDER=6000: small pictures stay inside index.html (CrazyGames allows at most 1500 files)
        return "data:image/%s;base64,%s" % (mt, base64.b64encode(raw).decode())
    name = "img/" + hashlib.sha1(raw).hexdigest()[:14] + "." + _ext(mt)
    IMGS[name] = raw
    return name
src = re.sub(r"data:image/(webp|png|jpeg|jpg|gif);base64,([A-Za-z0-9+/=]+)", _file, src)
# the table-rail / cue-art tables hold bare base64 WebP strings ("UklGR..."), about half of the page: files as well (the page turns a path or base64 into a source with W64(), as in build_web.py)
# Playgama build (or BARE_WEBP=1): the page drops from ~10 MB to ~5 MB, those pictures load only when a screen shows them
def _bare(m):
    raw = base64.b64decode(m.group(1))
    if len(raw) < int(os.environ.get("INLINE_UNDER", "0")): return m.group(0)
    name = "img/" + hashlib.sha1(raw).hexdigest()[:14] + ".webp"
    IMGS[name] = raw
    return '"' + name + '"'
if PG or GM or os.environ.get("BARE_WEBP"): src = re.sub(r'"(UklGR[A-Za-z0-9+/=]{300,})"', _bare, src)

# The page's raw HTML is English (the portal's ad network judges the language from it: Y8, Nov 16; tools/portal_html.py); the game puts its Uzbek static labels back when it starts. UZ_HTML=1 keeps the plain page.
out = sys.argv[1] if len(sys.argv) > 1 else root
sys.path.insert(0, os.path.join(root, "tools")); import portal_html
if os.environ.get("UZ_HTML") and not portal_html.plain_allowed(out): sys.exit("UZ_HTML=1 (Uzbek labels in the HTML) is for the tests only: the output folder must be in the temp folder. A portal page is always English (CLAUDE.md).")
if not os.environ.get("UZ_HTML"):
    src, _moved = portal_html.english_static(src); _left = portal_html.leftover(src)
    if _left or _moved < 50: sys.exit(f"the page's HTML is not English: {_moved} pieces moved, left over: {_left[:5]}")
    print("static text moved out of the markup:", _moved, "(lang=en)")
if GM:
    # GameMonetize's SDK carries its own jQuery on window.$ and calls it through the bare name $ (showBanner: $.getJSON("datax.json", ...) -> the ad request; the fallback ad: $("<style>")...).
    # The game's own helper  const $ = id => document.getElementById(id)  sits in the same global scope and hides it: every call of the SDK's $ failed inside the SDK's own try/catch, no ad was ever
    # requested (asked 1, shown 0), while a game without a $ of its own (Icy Tower) got its ads.  In this build the game's helper is called $b8 (README, "GameMonetize: why no ad came").
    import jsrename
    assert "$b8" not in src, "the new name $b8 is already used in the page"
    _before = len(src)
    src, _n = jsrename.rename_in_page(src, "$", "$b8", strip=True)   # (the comments go too: GameMonetize did not apply an upload whose index.html was 6.1 MB, it did apply 5.8 MB and 3.9 MB: README, "GameMonetize ... applied late")
    if _n < 500 or "const $b8 = id => document.getElementById(id);" not in src: sys.exit(f"GameMonetize: the game's $ helper was not renamed properly ({_n} tokens)")
    _bad = re.findall(r"""\bon\w+\s*=\s*["'][^"']*\$\(""", src)
    if _bad: sys.exit("GameMonetize: an inline handler in the markup still calls $(: " + _bad[0][:80])
    print("GameMonetize: the game's $ helper is $b8 now:", _n, "tokens; comments stripped: index.html", _before, "->", len(src), "bytes")
    if len(src) > 5_800_000: print("WARNING: index.html is over 5.8 MB: GameMonetize has not applied an upload with a 6.1 MB index.html (5.77 MB was applied)")
os.makedirs(out, exist_ok=True)
z = os.path.join(out, "bilyard8-playgama.zip" if PG else "bilyard8-gamemonetize.zip" if GM else "bilyard8-crazy.zip")
with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
    zf.writestr("index.html", src)
    if PG: zf.writestr("playgama-bridge-config.json", PG_CONFIG)   # next to index.html, as the Playgama required steps ask
    for n, raw in IMGS.items(): zf.writestr(n, raw)
    if PG:
        for f in TT_FILES: zf.write(os.path.join(root, "tt3d", f), "tt3d/" + f)
    for f in []:   # index.html only: the portal rejects uploads with other file types
        p = os.path.join(root, f)
        if os.path.exists(p): zf.write(p, f)
open(os.path.join(out, "playgama_index.html" if PG else "gamemonetize_index.html" if GM else "crazy_index.html"), "w", encoding="utf-8").write(src)
os.makedirs(os.path.join(out, "crazy_site", "img"), exist_ok=True)
open(os.path.join(out, "crazy_site", "index.html"), "w", encoding="utf-8").write(src)
for n, raw in IMGS.items(): open(os.path.join(out, "crazy_site", n), "wb").write(raw)
if PG:
    os.makedirs(os.path.join(out, "crazy_site", "tt3d"), exist_ok=True)
    for f in TT_FILES: open(os.path.join(out, "crazy_site", "tt3d", f), "wb").write(open(os.path.join(root, "tt3d", f), "rb").read())
print(len(IMGS), "images,", sum(map(len, IMGS.values())), "bytes; index.html", len(src.encode()))
print(z, os.path.getsize(z))
