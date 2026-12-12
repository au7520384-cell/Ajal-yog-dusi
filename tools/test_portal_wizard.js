#!/usr/bin/env node
// The 3D Wizard Chess in a PORTAL zip (Dec 12, the owner's Playgama screenshot: the portals showed only the flat board; tools/wizard_portal.py).
//   node tools/test_portal_wizard.js            builds the Playgama zip (PORTAL=playgama tools/build_crazy.py)
//   PG_ZIP=<zip> node tools/test_portal_wizard.js   checks a zip that is already built
//  - the zip carries wizard-chess/ (index.html lang=en, three.min.js, ok.json, fonts/); the game finds it on the portal (WZ.ok) and opens the hall in its frame (ready)
//  - nothing is asked outside the zip (no Google Fonts: the hall's fonts come from wizard-chess/fonts/ and are really used)
//  - the platform's silence reaches the hall: window.__B8_MUTE (an ad, the Playgama pause) -> {t: "sound", on: false} -> the hall's AudioContext is suspended; back -> running
//  - the flat board (the fallback) labels a turned board right: Black at the bottom reads h..a along the bottom row and 8 at the bottom; White reads a1 at the bottom left; the same on the checkers board
const { chromium } = require("playwright"), { spawnSync } = require("child_process"), http = require("http"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = path.resolve(__dirname, "..");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
const until = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch (e) {} await sleep(150); } return false; };
const MOCK = store => `(function () {
  var L = {}; function on(ev, cb) { (L[ev] = L[ev] || []).push(cb); } function emit(ev, v) { (L[ev] || []).forEach(function (f) { f(v); }); }
  var EV = {INTERSTITIAL_STATE_CHANGED: "is", REWARDED_STATE_CHANGED: "rs", AUDIO_STATE_CHANGED: "as", PAUSE_STATE_CHANGED: "ps"}, S = ${JSON.stringify(store)};
  window.__emit = emit;
  window.bridge = {EVENT_NAME: EV, initialize: function () { return Promise.resolve(); },
    storage: {get: function (ks) { return Promise.resolve(ks.map(function (k) { return k in S ? S[k] : null; })); }, set: function () { return Promise.resolve(); }, delete: function () { return Promise.resolve(); }},
    platform: {language: "en", isAudioEnabled: true, on: on, sendMessage: function () { return Promise.resolve(); }},
    advertisement: {isInterstitialSupported: false, isRewardedSupported: false, on: on, showInterstitial: function () {}},
    achievements: {unlock: function () { return Promise.resolve(); }}, leaderboards: {type: "not_available"}};
})();`;
const MIME = {".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".woff2": "font/woff2", ".css": "text/css", ".txt": "text/plain"};

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8pgw-")); let zip = process.env.PG_ZIP;
  if (!zip) {
    const r = spawnSync("/usr/bin/python3", [path.join(ROOT, "tools", "build_crazy.py"), path.join(tmp, "out")], { env: { ...process.env, PORTAL: "playgama", INLINE_UNDER: "6000" }, encoding: "utf8", maxBuffer: 1 << 26 });
    ok(r.status === 0, "the Playgama build is made", (r.stderr || "").slice(-400)); if (r.status) { console.log(`pass ${pass}, fail ${fail}`); process.exit(1); }
    zip = path.join(tmp, "out", "bilyard8-playgama.zip");
  }
  const dir = path.join(tmp, "site"); fs.mkdirSync(dir); ok(spawnSync("/usr/bin/python3", ["-m", "zipfile", "-e", zip, dir]).status === 0, "the zip unpacks");
  const wz = path.join(dir, "wizard-chess"), wzHtml = fs.existsSync(path.join(wz, "index.html")) ? fs.readFileSync(path.join(wz, "index.html"), "utf8") : "";
  const fonts = fs.existsSync(path.join(wz, "fonts")) ? fs.readdirSync(path.join(wz, "fonts")) : [];
  ok(fs.existsSync(path.join(wz, "three.min.js")) && /"v"\s*:\s*1/.test(fs.existsSync(path.join(wz, "ok.json")) ? fs.readFileSync(path.join(wz, "ok.json"), "utf8") : "") && /^<!doctype html>\s*<html lang="en">/i.test(wzHtml) && fonts.includes("fonts.css") && fonts.filter(f => f.endsWith(".woff2")).length >= 10,
    "the zip carries the 3D chess page: wizard-chess/index.html (lang=en), three.min.js, ok.json, fonts/", fonts.length);
  ok(!/fonts\.(googleapis|gstatic)\.com/.test(wzHtml) && !/https?:\/\/(?!localhost)[^"' )]*\.(css|woff2?|js)\b/.test(wzHtml), "the 3D page asks nothing outside the zip (no Google Fonts, no CDN)");
  ok(!/if \(ON_PORTAL\) \{ WZ\.ok = false; WZ\.why = "portal"/.test(fs.readFileSync(path.join(dir, "index.html"), "utf8")), "the game no longer refuses the 3D page on a portal");

  const srv = http.createServer((q, s) => { let f = path.join(dir, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); s.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const base = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] }), errs = [], outside = [], got = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, locale: "en-US", serviceWorkers: "block" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 160)));
    p.on("response", r => { if (/wizard-chess\//.test(r.url())) got.push([r.url().replace(base, ""), r.status()]); });
    await ctx.route("https://bridge.playgama.com/**", r => r.fulfill({ contentType: "text/javascript", body: MOCK({ billiard8v2: JSON.stringify({ name: "Me", tutDone: true, games: 3, lang: "en", genderAsked: true, gender: "m", coins: 50000, adfree: true }) }) }));
    await ctx.route(x => !x.href.startsWith(base) && !/^(data|blob):/.test(x.href) && !/^https:\/\/bridge\.playgama\.com\//.test(x.href), r => { outside.push(r.request().url().slice(0, 100)); return r.abort(); });
    await ctx.addInitScript(() => {
      if (!/wizard-chess/.test(location.pathname)) return;
      window.__wcTest = true; window.__wcMaxDt = 0.5; window.__wcPR = 0.5; window.__msgs = [];
      addEventListener("message", e => { if (e.data && e.data.wc === 1) window.__msgs.push(e.data); });
      const AC = window.AudioContext; window.__acs = []; window.AudioContext = class extends AC { constructor(...a) { super(...a); window.__acs.push(this); } };
    });
    await p.goto(base, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 90000 }).catch(() => {});
    ok(await p.evaluate(() => typeof ON_PORTAL !== "undefined" && ON_PORTAL === true), "the page knows it is on a portal (ON_PORTAL)");
    ok(await until(async () => (await p.evaluate(() => WZ.ok)) === true, 25000), "on the portal the game finds the 3D page in its zip (WZ.ok)", await p.evaluate(() => [WZ.ok, WZ.why]));
    // a bot game as White: the hall opens in the frame
    await p.evaluate(() => { toMenu("mini"); mcOpen({ mode: "bot", lv: "easy", my: 1, pl: [{ name: "Me", avatar: 5, frame: 0 }, { name: "Bot", avatar: 3, frame: 12 }] }); });
    ok(await until(async () => await p.evaluate(() => WZ.ready === true && document.getElementById("wzScr").classList.contains("on") && MCU.use3d === true), 120000), "a game against the computer opens the 3D hall (the frame said ready), not the flat board");
    const fr = () => p.frames().find(f => /wizard-chess\/index\.html/.test(f.url()));
    ok(!!fr() && /embed=1/.test(fr().url()) && /mode=ai/.test(fr().url()), "the frame is the zip's wizard-chess/index.html in embed mode against the computer", fr() && fr().url());
    const fnt = await fr().evaluate(async () => { await document.fonts.ready; const loaded = [...document.fonts].filter(f => f.status === "loaded").map(f => f.family.replace(/"/g, "") + " " + f.weight); return { cor: loaded.some(x => /^Cormorant SC /.test(x)), ale: loaded.some(x => /^Alegreya Sans /.test(x)), loaded }; });
    ok(fnt.cor && fnt.ale, "the hall's own fonts are loaded from the zip (Cormorant SC, Alegreya Sans)", fnt);
    ok(got.some(([u, s]) => /wizard-chess\/fonts\/fonts\.css$/.test(u) && s === 200) && got.some(([u, s]) => /\.woff2$/.test(u) && s === 200) && !got.some(([, s]) => s >= 400), "fonts.css and the woff2 files come from the zip, nothing of the hall is missing", got.filter(([, s]) => s >= 400));
    // the platform's silence
    await sleep(800); const box = await p.evaluate(() => { const r = document.getElementById("wzFrame").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.15]; });
    await p.mouse.click(box[0], box[1]);   // (the hall's sound starts on the first touch)
    ok(await until(async () => await fr().evaluate(() => window.__acs.length > 0 && window.__acs[0].state === "running"), 8000), "a touch in the hall starts its sound (its AudioContext runs)", await fr().evaluate(() => window.__acs.map(a => a.state)));
    await p.evaluate(() => { window.__B8_MUTE = true; });
    ok(await until(async () => await fr().evaluate(() => window.__msgs.some(m => m.t === "sound" && m.on === false) && window.__acs[0].state === "suspended"), 5000), "the platform says silence (window.__B8_MUTE: an ad, the Playgama pause): the hall gets {t: sound, on: false} and its sound stops (suspended)", await fr().evaluate(() => [window.__msgs.filter(m => m.t === "sound"), window.__acs.map(a => a.state)]));
    await p.evaluate(() => { window.__B8_MUTE = false; });
    ok(await until(async () => await fr().evaluate(() => window.__msgs.filter(m => m.t === "sound").slice(-1)[0].on === true && window.__acs[0].state === "running"), 5000), "the silence ends: {t: sound, on: true}, the hall's sound runs again", await fr().evaluate(() => [window.__msgs.filter(m => m.t === "sound"), window.__acs.map(a => a.state)]));
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + "/pg_wizard_hall.png" });
    await p.evaluate(() => document.querySelector('#wzScr [data-a="exit"]').click()); await sleep(500);
    ok(await p.evaluate(() => !document.getElementById("wzScr").classList.contains("on") && document.getElementById("wzFrame").src === "about:blank" && WZ.snd === null), "the exit key closes the hall (and stops telling it about the sound)");
    // the flat board (the fallback): the labels of a turned board
    const labels = () => p.evaluate(() => { const cells = [...document.querySelectorAll("#mcBoard .sq")].map(e => ({ l: e.dataset.l, x: parseFloat(e.style.left), y: parseFloat(e.style.top) }));
      const bottom = cells.filter(c => c.y > 80).sort((a, b) => a.x - b.x).map(c => c.l), left = cells.filter(c => c.x < 1).sort((a, b) => a.y - b.y).map(c => c.l); return { bottom, left }; });
    await p.evaluate(() => { mcOpen2d({ mode: "bot", lv: "easy", my: -1, pl: [{ name: "Bot", avatar: 3, frame: 0 }, { name: "Me", avatar: 5, frame: 0 }] }); }); await sleep(600);
    let L = await labels();
    ok(L.bottom.join() === "h8,g,f,e,d,c,b,a" && L.left.join() === "1,2,3,4,5,6,7,h8", "chess as Black (the board turned): the bottom row reads h g f e d c b a, the left column 1 at the top ... 8 at the bottom (was a..h / 8..1)", L);
    ok(await p.evaluate(() => { const k = [...document.querySelectorAll("#mcPcs .mp")].find(e => e.innerHTML && parseFloat(e.style.top) > 80 && /b/.test(e.className)); return !!k; }), "...and Black's pieces stand on that bottom row");
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + "/pg_flat_black.png" });
    await p.evaluate(() => { mcClose(); mcOpen2d({ mode: "bot", lv: "easy", my: 1, pl: [{ name: "Me", avatar: 5, frame: 0 }, { name: "Bot", avatar: 3, frame: 0 }] }); }); await sleep(600);
    L = await labels();
    ok(L.bottom.join() === "a1,b,c,d,e,f,g,h" && L.left.join() === "8,7,6,5,4,3,2,a1", "chess as White: a1 at the bottom left, as before", L);
    await p.evaluate(() => mcClose());
    const shLabels = () => p.evaluate(() => { const cells = [...document.querySelectorAll("#shBoard .sq")].map(e => ({ l: e.dataset.l, x: parseFloat(e.style.left), y: parseFloat(e.style.top) }));
      return { bottom: cells.filter(c => c.y > 80).sort((a, b) => a.x - b.x).map(c => c.l), left: cells.filter(c => c.x < 1).sort((a, b) => a.y - b.y).map(c => c.l) }; });
    await p.evaluate(() => shOpen({ mode: "bot", lv: "easy", my: -1, pl: [{ name: "Bot", avatar: 3, frame: 0 }, { name: "Me", avatar: 5, frame: 0 }] })); await sleep(600);
    L = await shLabels();
    ok(L.bottom.join() === "h8,g,f,e,d,c,b,a" && L.left.join() === "1,2,3,4,5,6,7,h8", "checkers as Black: the same turned labels", L);
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + "/pg_checkers_black.png" });
    // (the game page itself still asks Google Fonts for its own Lilita One / Nunito, as every build before: README "Dec 12 (3)", a separate step; the 3D hall asks nothing)
    ok(outside.filter(u => !/flagcdn\.com|onrender\.com|\/api\/|wss?:|fonts\.googleapis\.com\/css2\?family=Lilita\+One/.test(u)).length === 0, "nothing else was asked outside the zip (only the game's server, the flags and the game page's own font, as before)", outside.slice(0, 8));
    ok(!outside.some(u => /Alegreya|Cormorant|IM\+Fell|fonts\.gstatic/.test(u)), "the 3D hall asks no Google Fonts", outside.filter(u => /fonts\./.test(u)));
    ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  } catch (e) { ok(false, "the test ran to its end", String(e && e.stack || e).slice(0, 600)); }
  await b.close(); srv.close();
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
