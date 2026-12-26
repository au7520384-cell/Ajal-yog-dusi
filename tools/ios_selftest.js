/* The simulator test of the iPhone app (tools/build_ios.sh with IOS_TEST=1; .github/workflows/ios.yml). It runs inside the page: seeds a player, opens the games one after another, measures, and writes
   lines "RBTEST <what> <json>" to the console, which Capacitor copies to the Mac's log. After "RBTEST shot <name>" the Mac takes a picture of the simulator (tools/ios_sim.sh). */
(function () {
  "use strict";
  var log = function (k, v) { console.log("RBTEST " + k + " " + JSON.stringify(v === undefined ? null : v)); }, sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); }, errs = 0;
  var bad = function (m) { if (errs++ < 25) log("error", String(m).slice(0, 300)); };
  addEventListener("error", function (e) { bad(e.message ? e.message + " @" + (e.lineno || 0) : "resource " + (e.target && (e.target.src || e.target.href) || "").slice(0, 120)); }, true);
  addEventListener("unhandledrejection", function (e) { bad("promise: " + (e.reason && (e.reason.message || e.reason))); });
  try { if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en", cash: 640, coins: 9e6, level: 24, xp: 300, wins: 90, country: "US" })); } catch (e) { bad(e); }
  var t0 = Date.now(), until = async function (f, ms) { for (var t = Date.now(); Date.now() - t < ms;) { try { if (f()) return true; } catch (e) {} await sleep(150); } return false; };
  /* the Mac takes a picture (it can need a minute on GitHub's machines): the page stays where it is until tools/ios_sim.py says how many pictures are done; without that answer (a browser) it goes on after 6 s */
  /* ... and it stands still meanwhile (no new frames, CSS animations paused, the 3D chess frame too): the simulator of a GitHub Mac could not finish a picture of a moving page (6 of 11 were missing on Dec 25) */
  var held = null, raf = window.requestAnimationFrame.bind(window), hold = function (on) {
    var w = [window], f = document.getElementById("wzFrame"); try { if (f && f.contentWindow && f.contentWindow.document.body) w.push(f.contentWindow); } catch (e) {}
    if (on) { held = []; w.forEach(function (x) { var own = x === window ? raf : x.requestAnimationFrame.bind(x); x.__raf = x.__raf || own; x.requestAnimationFrame = function (cb) { if (held) { held.push([x, cb]); return 0; } return x.__raf(cb); }; }); }
    else { var q = held || []; held = null; q.forEach(function (o) { try { o[0].__raf(o[1]); } catch (e) {} }); }
    w.forEach(function (x) { try { var d = x.document, s = d.getElementById("rbHold"); if (on && !s) { s = d.createElement("style"); s.id = "rbHold"; s.textContent = "*,*::before,*::after{animation-play-state:paused!important}"; d.head.appendChild(s); } else if (!on && s) s.remove(); } catch (e) {} });
  };
  var shots = 0, shot = async function (n) { hold(true); await sleep(300); try { await take(n); } finally { hold(false); await sleep(200); } }, take = async function (n) {
    log("shot", n); shots++; var t = Date.now(), asked = false; await sleep(2500);
    while (Date.now() - t < 130000) { try { var r = await fetch("http://localhost:8792/"); asked = true; if (+(await r.text()) >= shots) return; } catch (e) { if (!asked && Date.now() - t > 6000) return; } await sleep(1000); }
  };
  var fps = function (ms) { return new Promise(function (r) { var n = 0, a = performance.now(), worst = 0, last = a, f = function (t) { n++; worst = Math.max(worst, t - last); last = t; if (t - a > ms) r({ fps: Math.round(n * 1000 / (t - a)), worst: Math.round(worst) }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }); };
  var home = async function () { try { document.querySelectorAll(".modal.on,#modal.on").forEach(function (m) { m.classList.remove("on"); }); go("home"); } catch (e) { bad("home: " + e.message); } await sleep(1500); };
  var step = async function (name, open, ready, wait) {
    try { document.getElementById("modal").classList.remove("on"); open(); } catch (e) { log("step", { name: name, ok: false, why: String(e.message).slice(0, 160) }); return; }
    var ok = ready ? await until(ready, 60000) : true; await sleep(wait || 4000); try { document.getElementById("modal").classList.remove("on"); } catch (e) {}
    var f = await fps(4000); log("step", { name: name, ok: ok, fps: f.fps, worst: f.worst }); await shot(name);
  };
  var run = async function () {
    var up = await until(function () { return typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"); }, 180000);
    log("start", { ok: up, ms: Date.now() - t0 }); if (!up) { await shot("no_start"); log("done", { errs: errs }); return; }
    var gl = null; try { gl = document.createElement("canvas").getContext("webgl2") || document.createElement("canvas").getContext("webgl"); } catch (e) {}
    var cs = document.createElement("div"); cs.style.cssText = "position:fixed;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)"; document.body.appendChild(cs); var pad = getComputedStyle(cs).padding; cs.remove();
    log("env", { href: location.href, secure: isSecureContext, subtle: !!(window.crypto && crypto.subtle), mic: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), rtc: !!window.RTCPeerConnection, gl: gl ? (gl instanceof (window.WebGL2RenderingContext || Object) ? 2 : 1) : 0,
      audio: !!(window.AudioContext || window.webkitAudioContext), share: !!navigator.share, sw: "serviceWorker" in navigator, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, safe: pad, lang: document.documentElement.lang, app: !!(window.Capacitor && Capacitor.isNativePlatform()), plat: window.Capacitor && Capacitor.getPlatform(), ua: navigator.userAgent });
    await sleep(2000); await shot("first");
    try { var g = document.getElementById("lsGuest"); if (g) g.click(); } catch (e) { bad(e); } await sleep(3000);
    await until(function () { return Net.online || Net.acct; }, 20000); try { log("net", { base: Net.base, online: !!Net.online, acct: !!Net.acct }); } catch (e) { log("net", String(e.message)); }
    try { var h = await fetch("https://billiard8.onrender" + ".com/api/health"); log("live", { status: h.status }); } catch (e) { log("live", { why: String(e.message) }); }   // (only a question "are you there": nothing is written on the live server)
    await home(); await shot("home");
    await step("billiards", function () { startMatch("ai", CITIES[11], botPlayer(1, 4)); }, function () { return typeof game !== "undefined" && game && canControl(); }, 1500);
    try {   // the gold words over the table: kept at 0.6 s of their 1.8 s until the picture is taken
      setBanner("BREAK ZARBASI", "#ffe27a", "32 km/h · 8.9 m/s"); var b = game.banner, keep = setInterval(function () { b.t0 = performance.now() - 600; }, 30); await sleep(1500); log("words", { on: game.banner === b }); await shot("billiards_words"); clearInterval(keep); await sleep(1500);
    } catch (e) { bad("words: " + e.message); }
    try { requestShot(0.9); await sleep(700); var f = await fps(3000); log("break", f); await shot("billiards_break"); } catch (e) { bad("break: " + e.message); }
    await home(); await step("cities", function () { go("cities"); }, null, 2500); await home(); await step("leader", function () { go("leader"); }, null, 2500); await home(); await step("wheel", function () { go("wheelScr"); }, null, 2500);
    try { var wv = document.querySelector(".lwview").getBoundingClientRect(), ws = document.querySelector(".lwstage").getBoundingClientRect(); log("units", { cq: window.__cq, wheel_window: [Math.round(wv.width), Math.round(wv.height)], wheel_scene: [Math.round(ws.width), Math.round(ws.height)] }); } catch (e) { bad("units: " + e.message); }
    await home(); await step("profile", function () { go("profileScr"); }, null, 2500);
    await home(); await step("shop", function () { go("shop"); }, null, 3000);
    await home(); await step("checkers", function () { shStartBot("easy"); }, null, 5000);
    await home(); await step("ludo", function () { ldGo({ mode: "bot", n: 4, gm: "classic" }); }, null, 5000);
    await home(); await step("hockey", function () { hkOpen({ mode: "bot", lv: "easy", to: 7 }); }, function () { return HK.on; }, 5000);
    await home(); await step("chess3d", function () { wzOpen({ mode: "bot", lv: "easy", my: 1, pl: [shPlayerMe(), shBotPlayer("easy")] }); }, function () { return WZ.ready; }, 9000);
    try { log("chess3d_state", { ok: WZ.ok, why: WZ.why || "", ready: !!WZ.ready }); } catch (e) {}
    log("done", { errs: errs, ms: Date.now() - t0 });
  };
  if (!/[?&]look=1/.test(location.search)) addEventListener("load", function () { run().catch(function (e) { bad("run: " + e.message); log("done", { errs: errs }); }); });
})();
