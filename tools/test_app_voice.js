#!/usr/bin/env node
// Mute / block / report in the voice chat of the ANDROID APP (tools/app_voice.py):  node tools/test_app_voice.js   (APP_WWW=<folder made by tools/build_android.sh>, default android/www, built when it is missing)
// The real server, two phone-sized Chromium pages with a fake microphone. Unlike the Y8 package (tools/test_y8_voice.js) nothing asks the age; Back (window.__rbBack) closes the window before anything else.
const { chromium } = require("playwright"), { spawn, execFileSync } = require("child_process"), http = require("http"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), OUT = process.env.OUT || "", P = +process.env.TEST_PORT || 8861;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log("ok:", m); } else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
const until = async (fn, to = 20000, step = 250) => { const t0 = Date.now(); while (Date.now() - t0 < to) { if (await fn()) return true; await sleep(step); } return false; };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".css": "text/css", ".woff2": "font/woff2" };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8appv-")), base = `http://localhost:${P}`, errs = [];
  const site = process.env.APP_WWW || path.join(ROOT, "android", "www"); if (!fs.existsSync(path.join(site, "index.html"))) execFileSync("bash", [path.join(ROOT, "tools", "build_android.sh")], { cwd: ROOT, stdio: "ignore" });
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const web = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]), f = path.join(site, u === "/" ? "index.html" : u); if (!f.startsWith(site) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => web.listen(0, r)); const wport = web.address().port;
  fs.mkdirSync(path.join(tmp, "data")); const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: path.join(tmp, "data"), BROOM_GRACE_MS: "20000", BROOM_TURN_MS: "90000" }, stdio: "ignore" });
  await until(() => fetch(base + "/api/health").then(r => r.ok).catch(() => false), 60000);
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  const mk = async (name, o = {}) => {
    const ctx = await b.newContext({ viewport: o.vp || { width: 844, height: 390 }, hasTouch: !o.desk, isMobile: !o.desk, locale: "en-US", permissions: ["microphone"], serviceWorkers: "block", deviceScaleFactor: OUT ? 2 : 1 }), p = await ctx.newPage(); p._ctx = ctx; p._name = name;
    p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 200)));
    await ctx.route(x => !/^http:\/\/localhost[:/]/.test(x.href) && !/^(data|blob):/.test(x.href), r => r.abort());
    await p.addInitScript(([n, srv, lang]) => { try { localStorage.setItem("b8guest", "1"); localStorage.setItem("b8server", JSON.stringify(srv)); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 60, lang, genderAsked: true, gender: "m", coins: 5000000, country: "UZ" })); } catch (e) {}
      const g = navigator.mediaDevices && navigator.mediaDevices.getUserMedia; window.__gum = 0; if (g) navigator.mediaDevices.getUserMedia = function (c) { window.__gum++; return g.call(navigator.mediaDevices, c); }; }, [name, base, o.lang || "en"]);
    await p.goto(`http://localhost:${wport}/index.html`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 }); await sleep(900);
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.__toasts = []; window.toast = (i, t, s) => window.__toasts.push(String(t)); });
    await p.evaluate(() => Net.ensure().then(() => Net.connect())).catch(() => {}); await sleep(500); p._uid = await p.evaluate(() => Net.id || (Net.user && Net.user.id) || "").catch(() => ""); return p;
  };
  const many = names => Promise.all(names.map(n => Array.isArray(n) ? mk(...n) : mk(n)));
  const view = p => p.evaluate(() => { const o = document.getElementById("y8V"); return o && o.classList.contains("on") ? Y8V.view : ""; });
  const tap = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel);
  const key = (p, name, a) => p.evaluate(([n, k]) => { const r = [...document.querySelectorAll("#y8V .y8vr[data-uid]")].find(x => x.querySelector("b").textContent.includes(n)); const b = r && r.querySelector(`[data-v="${k}"]`); if (b) b.click(); return !!b; }, [name, a]);
  const rows = p => p.evaluate(() => [...document.querySelectorAll("#y8V .y8vr[data-uid]")].map(r => r.querySelector("b").textContent + ":" + [...r.querySelectorAll("[data-v]")].map(b => b.dataset.v).join(",")));
  const V = p => p.evaluate(() => { const s = Voice.state(); return { ...s, elMuted: Voice.y8el ? Voice.y8el() : undefined, opp: y8vOpp() }; });
  const shot = async (p, n) => { if (OUT) await p.screenshot({ path: path.join(OUT, n + ".png") }); };
  const yes = async p => { await tap(p, '#y8V [data-v="yes"]'); await sleep(200); };
  const cs = p => p.evaluate(() => Cast.state());
  const closeW = p => tap(p, '#y8V [data-v="x"]');
  // the sound elements which carry another player's voice (the lobby and the rooms also keep a few spare ones, primed with silence: they have no _uid)
  const sounds = p => p.evaluate(() => { const all = [...document.querySelectorAll("audio")].filter(a => a.srcObject), own = all.filter(a => a._uid); return (LB || BR.R || (typeof TN !== "undefined" && TN.R) ? own : all).map(a => a.muted); });
  try {
    const [A, B] = [await mk("Alice"), await mk("Bob")];
    await Promise.all([A, B].map(p => p.evaluate(() => playCity(CITIES[0]))));
    await Promise.all([A, B].map(p => p.waitForFunction(() => game && game.net && !game.net.spec && !game.over && mode === "game", null, { timeout: 70000 }))); await sleep(900);
    await tap(B, "#gVoice");
    ok(await until(async () => (await V(B)).on && (await V(B)).mic, 10000) && await view(B) === "", "Bob's 🎤: on at once, no age question", [await V(B), await view(B)]);
    await tap(A, "#gVoice");
    ok(await until(async () => (await V(A)).pcs === "connected" && (await V(B)).pcs === "connected", 30000), "Alice's 🎤: the two talk", [await V(A), await V(B)]);
    await tap(A, "#gSpk"); ok(await until(async () => (await rows(A)).length === 1 && /Bob.*:mute,block,rep/.test((await rows(A))[0]), 8000), "🔊 opens the window: Bob with Mute, Block, Report", await rows(A)); await shot(A, "app_list");
    await key(A, "Bob", "mute"); await sleep(300); ok((await sounds(A)).length && (await sounds(A)).every(m => m), "Mute: Bob is silent at Alice's", await sounds(A));
    await key(A, "Bob", "mute"); await sleep(300); ok((await sounds(A)).some(m => !m), "Unmute: heard again", await sounds(A));
    const back = await A.evaluate(() => window.__rbBack()); await sleep(200);
    ok(back === "stay" && await view(A) === "" && await A.evaluate(() => !!(game && game.net && !game.over && mode === "game") && !document.getElementById("modal").classList.contains("on")), "Back closes the window, nothing else", back);
    await tap(A, "#gSpk"); await until(async () => (await rows(A)).length === 1, 6000); await key(A, "Bob", "block");
    ok(await until(async () => (await V(A)).pcs !== "connected" && (await V(B)).pcs !== "connected", 12000), "Block: the call ends on both phones", [await V(A), await V(B)]);
    await sleep(4000); ok((await V(A)).pcs !== "connected" && (await V(B)).pcs !== "connected", "... and does not come back by itself", [await V(A), await V(B)]);
    ok(await until(async () => /unblock,rep/.test((await rows(A))[0] || ""), 6000), "the row says Unblock now", await rows(A));
    await key(A, "Bob", "unblock"); await sleep(600); await closeW(A);
    if (!(await V(A)).on) await tap(A, "#gVoice");
    ok(await until(async () => (await V(A)).pcs === "connected", 30000), "Unblock: they can talk again", [await V(A), await V(B)]);
    await tap(A, "#gSpk"); await until(async () => (await rows(A)).length === 1, 6000); await key(A, "Bob", "rep"); await sleep(300);
    ok(await view(A) === "why" && await A.evaluate(() => document.querySelectorAll('#y8V [data-v^="w:"]').length) === 5, "Report asks why (5 reasons)"); await shot(A, "app_why");
    await tap(A, '#y8V [data-v="w:insult"]'); ok(await until(async () => await view(A) === "sent", 6000), "the report is sent");
    ok(await until(async () => (await V(A)).pcs !== "connected" && (await V(B)).pcs !== "connected", 12000), "... and the two do not hear each other any more", [await V(A), await V(B)]);
    await closeW(A); await A.evaluate(() => { game.over || endGame(0, "test"); }); await B.evaluate(() => { game.over || endGame(0, "test"); }); await sleep(2500);
    await A.evaluate(() => { try { toMenu("menu"); } catch (e) {} document.getElementById("modal").classList.remove("on"); go("settingsScr"); }); await sleep(900);
    ok(await A.evaluate(() => { const s = document.getElementById("setVoice"); if (!s) return false; s.scrollIntoView({ block: "center" }); return s.getClientRects().length > 0; }), "Settings has the row \"Voice chat\""); await shot(A, "app_settings");
    await tap(A, "#setVoice button"); ok(await until(async () => await view(A) === "list" && (await rows(A)).length >= 1, 8000), "... it opens the window; Bob is in the block list or the recent ones", await rows(A));
    await tap(A, '#y8V [data-v="blocked"]'); await sleep(400); ok(await view(A) === "blocked" && /Bob.*:unblock/.test((await rows(A))[0] || ""), "the block list has Bob", await rows(A)); await closeW(A);
  } catch (e) { fail++; console.log("FAIL: the test stopped:", e.stack.slice(0, 700)); }
  ok(!errs.length, "no page errors", errs.slice(0, 6));
  await b.close(); srv.kill(); web.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  console.log(`test_app_voice: ${pass} ok, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
