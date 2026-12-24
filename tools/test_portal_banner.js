#!/usr/bin/env node
// The home screen's banner of the Playgama and Y8 packages (tools/portal_banner.py, the owner, Dec 24: "bungayam banner o'rnat y8 gayam") on the two built packages, with a stand-in for each portal's SDK.
//   node tools/test_portal_banner.js                 (builds both; about 3 minutes)
//   PG_ZIP=<bilyard8-playgama.zip> Y8_DIR=<built Y8 site> node tools/test_portal_banner.js
// Checked: on eight screen sizes the banner stands on the home screen and lies on NO key or card (checked against the rects of everything clickable, not only by the page's own test); it goes away for a window,
// another screen, a toast, an ad, a match, an Ad-Free player and a portrait (turned) phone, and comes back after them; Y8's banner keeps to Y8's own rules (not on a timer, a game without approval is left alone).
const { chromium } = require("playwright"), { spawnSync } = require("child_process"), http = require("http"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = path.resolve(__dirname, "..");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 500) : ""); } };
const SIZES = [[844, 390], [915, 412], [932, 430], [740, 360], [667, 375], [568, 320], [1280, 720], [1920, 1080]];
const OLD = { name: "Old", tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 5000000, cash: 5 };
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".gif": "image/gif", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".mp4": "video/mp4" };

const PG_MOCK = (store) => `(function () {
  var L = {}; function on(ev, cb) { (L[ev] = L[ev] || []).push(cb); } function emit(ev, v) { (L[ev] || []).forEach(function (f) { f(v); }); }
  var EV = {INTERSTITIAL_STATE_CHANGED: "is", REWARDED_STATE_CHANGED: "rs", AUDIO_STATE_CHANGED: "as", PAUSE_STATE_CHANGED: "ps", ADVANCED_BANNERS_STATE_CHANGED: "abs"}, S = ${JSON.stringify(store)};
  window.__ban = []; window.__up = "";   // __ban: every call in order; __up: the placement shown now ("" = none)
  window.__emit = emit;
  window.bridge = {EVENT_NAME: EV, initialize: function () { return Promise.resolve(); },
    storage: {get: function (ks) { return Promise.resolve(ks.map(function (k) { return k in S ? S[k] : null; })); }, set: function () { return Promise.resolve(); }, delete: function () { return Promise.resolve(); }},
    platform: {language: "en", isAudioEnabled: true, on: on, sendMessage: function () { return Promise.resolve(); }},
    advertisement: {isInterstitialSupported: true, isRewardedSupported: false, isAdvancedBannersSupported: true, on: on,
      showInterstitial: function () { setTimeout(function () { emit(EV.INTERSTITIAL_STATE_CHANGED, "opened"); }, 50); setTimeout(function () { emit(EV.INTERSTITIAL_STATE_CHANGED, "closed"); }, 1500); },
      showRewarded: function () {},
      showAdvancedBanners: function (p) { window.__ban.push("show:" + p); window.__up = p; },
      hideAdvancedBanners: function () { window.__ban.push("hide"); window.__up = ""; }},
    achievements: {unlock: function () { return Promise.resolve(); }}, leaderboards: {type: "not_available"}};
})();`;

const Y8_STUB = `window.__ads = []; window.__req = []; window.__clr = []; window.__code = window.__initCode || "";
window.y8 = {sdk: () => ({init: (a, o) => { setTimeout(() => o.onReady && o.onReady(), 300); }, onAuth: () => {}, getPlatformLocale: () => Promise.resolve("en"),
  showAd: o => { o.beforeAd && o.beforeAd(); return new Promise(r => setTimeout(() => { o.adViewed && o.adViewed(); o.adBreakDone && o.adBreakDone({breakStatus: "viewed"}); r(); }, 80)); },
  requestBanner: q => { const el = document.getElementById(q.id), r = el.getBoundingClientRect(); window.__req.push({id: q.id, w: q.width, h: q.height, ew: r.width, eh: r.height, vis: getComputedStyle(el).display !== "none"});
    if (window.__code) return Promise.reject({code: window.__code}); el.innerHTML = '<iframe style="width:100%;height:100%;border:0"></iframe>'; return Promise.resolve(); },
  clearBanner: id => { window.__clr.push(id); const el = document.getElementById(id); if (el) el.innerHTML = ""; }, clearAllBanners: () => {},
  loadData: () => Promise.resolve(null), saveData: () => Promise.resolve(), saveLeaderboardScore: () => Promise.resolve(), awardAchievement: () => Promise.resolve(), trackCustomEvent: () => {}}),
  emitReadyEvent: () => window.dispatchEvent(new Event("y8sdk.ready"))};`;

// everything a finger can press on the home screen and in the top bar, as rects; the banner's box must touch none of them
const CLICKABLE = () => [...document.querySelectorAll("#home *, #nav *")].filter(e => {
  const s = getComputedStyle(e); if (s.cursor !== "pointer" || s.pointerEvents === "none" || s.visibility === "hidden" || +s.opacity === 0) return false;
  if (e.parentElement && getComputedStyle(e.parentElement).cursor === "pointer") return false;   // (the key itself, not what is drawn in it)
  const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0;
}).map(e => { const r = e.getBoundingClientRect(); return { n: e.tagName + "#" + e.id + "." + String(e.className).slice(0, 30), x: r.left, y: r.top, w: r.width, h: r.height }; });
const overlaps = (b, list) => list.filter(r => r.x < b.x + b.w - 1 && r.x + r.w > b.x + 1 && r.y < b.y + b.h - 1 && r.y + r.h > b.y + 1);

const serve = (dir, port) => new Promise(res => { const s = http.createServer((q, r) => {
  if (q.url === "/host") { r.writeHead(200, { "Content-Type": "text/html" }); return r.end(`<!doctype html><body style="margin:0;overflow:hidden"><iframe src="http://127.0.0.1:${port}/index.html" style="display:block;border:0;width:100vw;height:100vh"></iframe>`); }   // (served here, not by a route: Chromium keeps a made-up page from loading 127.0.0.1)
  let f = path.join(dir, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; if (!f.startsWith(dir)) { r.writeHead(404); return r.end(); }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(d); }); }); s.listen(port, () => res(s)); });

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8ban-")); const py = (args, env) => spawnSync("/usr/bin/python3", args, { cwd: ROOT, env: { ...process.env, ...env }, encoding: "utf8", maxBuffer: 1 << 26 });
  let zip = process.env.PG_ZIP, y8dir = process.env.Y8_DIR;
  if (!zip) { const r = py([path.join(ROOT, "tools", "build_playgama.py"), path.join(tmp, "pg")], { INLINE_UNDER: "6000" }); if (r.status) { console.log(r.stderr); process.exit(1); } zip = path.join(tmp, "pg", "bilyard8-playgama.zip"); }
  if (!y8dir) { y8dir = path.join(tmp, "y8"); const r = py([path.join(ROOT, "tools", "build_y8.py"), y8dir]); if (r.status) { console.log(r.stderr); process.exit(1); } }
  const pgdir = path.join(tmp, "site"); fs.mkdirSync(pgdir); ok(py(["-m", "zipfile", "-e", zip, pgdir]).status === 0, "the Playgama zip unpacks");
  const cfg = JSON.parse(fs.readFileSync(path.join(pgdir, "playgama-bridge-config.json"), "utf8")), places = (cfg.advertisement || {}).advancedBanners || {};
  const pct = s => parseFloat(s), pgBox = (name, W, H) => { const l = places[name].default[0]; return { x: pct(l.left) * W / 100, y: pct(l.top) * H / 100, w: pct(l.width) * W / 100, h: pct(l.height) * H / 100 }; };
  ok(Object.keys(places).length > 0 && Object.values(places).every(p => p.default && p.default.length === 1 && ["left", "width", "top", "height"].every(k => /^\d+(\.\d+)?%$/.test(p.default[0][k]))), "the config has the banner placements, in percent", places);

  const b = await chromium.launch(), errs = [];
  const srvP = await serve(pgdir, 8697), srvY = await serve(y8dir, 8698);
  const openPg = async (w, h, prof, name) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: "en-US", serviceWorkers: "block" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 160)));
    await ctx.route(u => !/^http:\/\/localhost:8697\//.test(u.href) && !/^(data|blob):/.test(u.href), r => r.abort());
    await ctx.route("https://bridge.playgama.com/**", r => r.fulfill({ contentType: "text/javascript", body: PG_MOCK({ billiard8v2: JSON.stringify(prof) }) }));
    await p.goto("http://localhost:8697/index.html", { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 90000 });
    return p;
  };
  const openY8 = async (w, h, prof, name, code) => {   // as on y8.com: the game stands in a frame of another origin (the Y8 SDK is started only there)
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: "en-US", serviceWorkers: "block" }), pg = await ctx.newPage();
    pg.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 160)));
    await ctx.route(u => !/^http:\/\/(localhost|127\.0\.0\.1):8698\//.test(u.href) && !/^(data|blob):/.test(u.href), r => r.abort());
    await ctx.route(u => /cdn\.y8\.com/.test(u.href), r => r.fulfill({ contentType: "text/javascript", body: Y8_STUB }));
    await pg.addInitScript(([pr, c]) => { window.__initCode = c; try { if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify(pr)); } catch (e) {} }, [prof, code || ""]);
    await pg.goto("http://localhost:8698/host", { waitUntil: "commit" });
    const fr = () => pg.frames().find(f => f.url().startsWith("http://127.0.0.1:8698/"));
    let ready = false; for (let i = 0; i < 900 && !ready; i++) { ready = !!fr() && await fr().evaluate(() => typeof profile !== "undefined" && !!document.getElementById("home") && !document.getElementById("boot")).catch(() => false); if (!ready) await sleep(100); }
    if (!ready) throw new Error(name + ": the game did not open in the frame: " + pg.frames().map(f => f.url()).join(" "));
    return { evaluate: (f, a) => fr().evaluate(f, a), setViewportSize: s => pg.setViewportSize(s), context: () => ctx };
  };
  const pgUp = p => p.evaluate(() => window.__up);
  const y8Up = p => p.evaluate(() => { const e = document.getElementById("y8ban"); return !!e && getComputedStyle(e).display !== "none" && e.children.length > 0; });
  const waitFor = async (fn, ms) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(300)) if (await fn()) return true; return false; };

  // ---- the two portals on eight screens: the banner is there, on the home screen, over no key
  for (const [w, h] of SIZES) {
    await Promise.all([(async () => {
    const p = await openPg(w, h, OLD, `pg ${w}x${h}`);
    ok(await waitFor(async () => !!(await pgUp(p)), 30000), `Playgama ${w}x${h}: the banner is shown on the home screen`, await p.evaluate(() => window.__ban));
    const n = await pgUp(p); if (n) { const box = pgBox(n, w, h), over = overlaps(box, await p.evaluate(CLICKABLE)); ok(over.length === 0 && box.w >= 320 && box.h >= 50, `Playgama ${w}x${h}: it lies on no key and is at least 320x50`, { n, box, over }); }
    await p.context().close();
    })(), (async () => {
    const q = await openY8(w, h, OLD, `y8 ${w}x${h}`);
    ok(await waitFor(() => y8Up(q), 30000), `Y8 ${w}x${h}: the banner is shown on the home screen`, await q.evaluate(() => window.__req));
    if (await y8Up(q)) { const box = await q.evaluate(() => { const r = document.getElementById("y8ban").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }), over = overlaps(box, await q.evaluate(CLICKABLE)), rq = await q.evaluate(() => window.__req.slice());
      ok(over.length === 0 && box.x >= 0 && box.y >= 0 && box.x + box.w <= w && box.y + box.h <= h, `Y8 ${w}x${h}: it lies on no key and is on the screen`, { box, over });
      ok(rq.length === 1 && [[728, 90], [468, 60], [320, 50]].some(s => s[0] === rq[0].w && s[1] === rq[0].h) && rq[0].vis && rq[0].ew >= rq[0].w && rq[0].eh >= rq[0].h, `Y8 ${w}x${h}: one request, a size Y8 sells, into a visible element of that size`, rq); }
    await q.context().close();
    })()]);
  }

  // ---- it goes away and comes back
  const flow = async (kind, p, up) => {
    const gone = async (name, act, back) => {
      await act(); ok(await waitFor(async () => !(await up(p)), 6000), `${kind}: ${name}: the banner goes away`);
      if (back) { await back(); ok(await waitFor(async () => await up(p), 30000), `${kind}: ${name}: and comes back`); }
    };
    ok(await waitFor(async () => await up(p), 30000), `${kind}: shown at first`);
    await gone("a window", () => p.evaluate(() => openModal({ title: "x", text: "y", buttons: [{ label: "OK", fn: () => {} }] })), () => p.evaluate(() => document.getElementById("modal").classList.remove("on")));
    await gone("another screen", () => p.evaluate(() => go("shop")), () => p.evaluate(() => go("home")));
    await gone("a toast over it", () => p.evaluate(() => toast("T", "one", "two")), () => Promise.resolve());
    await gone("a match", () => p.evaluate(() => { mode = "game"; }), () => p.evaluate(() => { mode = "menu"; }));
    await gone("an ad on screen", () => p.evaluate(() => { Y8.busy = true; }), () => p.evaluate(() => { Y8.busy = false; }));
    await gone("an Ad-Free player", () => p.evaluate(() => { profile.adfree = true; }), () => p.evaluate(() => { profile.adfree = false; }));
    await gone("a portrait (turned) phone", () => p.setViewportSize({ width: 390, height: 844 }), () => p.setViewportSize({ width: 844, height: 390 }));
  };
  let p = await openPg(844, 390, OLD, "pg flow"); await flow("Playgama", p, async q => !!(await pgUp(q)));
  const calls = await p.evaluate(() => window.__ban); ok(calls.filter(c => c.startsWith("show:")).length <= 9, "Playgama: the banner is not asked again and again (one show per return to the home screen)", calls); await p.context().close();
  p = await openPg(844, 390, { ...OLD, adfree: true }, "pg adfree"); await sleep(12000); ok((await p.evaluate(() => window.__ban.length)) === 0, "Playgama: a player who bought no-ads gets no banner"); await p.context().close();
  p = await openPg(844, 390, {}, "pg new"); await sleep(6000); ok((await p.evaluate(() => window.__ban.length)) === 0, "Playgama: a brand new player in the practice match gets no banner"); await p.context().close();

  p = await openY8(844, 390, OLD, "y8 flow"); await flow("Y8", p, y8Up);
  const rq = await p.evaluate(() => window.__req.length); ok(rq <= 3, "Y8: coming back within 30 s asks no new banner (the one there shows again)", rq);
  // long after the last request: a passing message is no break (nothing new is asked), coming back to the home screen is one (a new banner is asked)
  await p.setViewportSize({ width: 844, height: 390 }); await waitFor(async () => await y8Up(p), 30000); await sleep(3000);
  const count = () => p.evaluate(() => window.__req.length), age = () => p.evaluate(() => { y8BanAsked = Date.now() - 200000; });
  let n0 = await count(); await age(); await p.evaluate(() => toast("T", "one", "two"));
  await waitFor(async () => !(await y8Up(p)), 6000); await waitFor(async () => await y8Up(p), 30000); await sleep(1500);
  ok((await count()) === n0, "Y8: a message passing over the banner asks no new one", [n0, await count()]);
  n0 = await count(); await age(); await p.evaluate(() => go("shop")); await waitFor(async () => !(await y8Up(p)), 6000); await p.evaluate(() => go("home"));
  await waitFor(async () => await y8Up(p), 30000); await sleep(1500);
  ok((await count()) === n0 + 1, "Y8: back on the home screen after a long while: one new banner is asked", [n0, await count()]); await p.context().close();
  p = await openY8(844, 390, OLD, "y8 unapproved", "bannersUnavailable"); await sleep(14000); const u = await p.evaluate(() => ({ n: window.__req.length, shown: !!document.getElementById("y8ban") && getComputedStyle(document.getElementById("y8ban")).display !== "none" }));
  ok(u.n === 1 && !u.shown, "Y8 without banner approval (bannersUnavailable): asked once, then left alone, nothing shown", u); await p.context().close();
  p = await openY8(844, 390, { ...OLD, adfree: true }, "y8 adfree"); await sleep(12000); ok((await p.evaluate(() => window.__req.length)) === 0, "Y8: a player who bought no-ads gets no banner"); await p.context().close();

  ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  await b.close(); srvP.close(); srvY.close(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {}
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
