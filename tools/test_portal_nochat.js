#!/usr/bin/env node
// NO table-coin stakes and NO world chat on Y8 and Playgama:  node tools/test_portal_nochat.js   (B8_ROOT=<repo copy>; OUT=<folder for screenshots>; about 3 - 4 minutes)
// It builds the Y8 page (tools/build_y8.py), the Playgama page and the GameMonetize page (tools/build_crazy.py) into the temp folder, starts the REAL server (server/server.js) and plays each page in a phone-sized
// Chromium (Y8: referred from y8.com, so the page knows it is on a portal; Playgama: with a mock Bridge). The plain page (the website / Telegram / the Android app) is the control: there everything must still be.
// The owner (Dec 5, two screenshots of a portal build - Air hockey "Online" room, Table tennis room P8T2 - and the question "did you take the money betting and posting lobbies to the world chat out of Y8 and Playgama?").
// The stakes (the table coin, tcPortal()) were already hidden on every portal. The WORLD CHAT was only off in the CRAZY_BUILD pages (Playgama / GameMonetize / CrazyGames), NOT on Y8, and the billiards lobby's
// "Dunyo chatiga yuborish" key had no guard anywhere. What is checked, per portal page:
//  - the flags: ON_PORTAL, tcPortal() true; brWorldOk() false; NO_WORLD true; the Y8 page says Y8_ZIP = true, the others false (the website / Telegram / app keep the world chat); the HTML is English (CLAUDE.md rule 1)
//  - the home screen has no world-chat button; a tap on it opens nothing; WorldChat.open() opens nothing; WorldChat.postLobby / postBoard / postTeam send nothing
//  - the room windows of shashka, Magic Chess, Mafia, Air hockey and Table tennis: no stake chips, no wallet key, no stake banner, no world key - before and after the room is made (the host's window)
//  - the billiards lobby (the host): no "Dunyo chatiga yuborish" key
//  - the page never asks the server anything under /api/world, and has no page errors
// The control (the plain page, no portal): the chat button is there and opens the chat, the room windows have the stake chips, the wallet key and the world key, the lobby has its key (the test would catch a check that is blind).
const { chromium } = require("playwright"), { spawn } = require("child_process"), http = require("http"), path = require("path"), fs = require("fs"), os = require("os"), cp = require("child_process");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), TMP = fs.mkdtempSync(path.join(os.tmpdir(), "b8nochat-")), OUT = process.env.OUT || TMP, P = +process.env.TEST_PORT || 8818;
const SHOTS = !!process.env.OUT;   // (OUT=<folder>: pictures of the home screen, a room and the lobby of every portal page)
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
const until = async (fn, to = 15000, step = 150) => { const t0 = Date.now(); while (Date.now() - t0 < to) { if (await fn()) return true; await sleep(step); } return false; };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".css": "text/css", ".woff2": "font/woff2" };
const run = (args, env = {}) => cp.execFileSync("python3", args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 27 }).toString();
const serve = dir => new Promise(res => {
  const srv = http.createServer((req, rs) => {
    const [pth] = req.url.split("?"), u = decodeURIComponent(pth), f = path.join(dir, u === "/" ? "index.html" : u);
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); return rs.end(); }
    rs.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(rs);
  });
  srv.listen(0, () => res({ srv, port: srv.address().port }));
});
// the Playgama Bridge as the platform gives it (no ads here, nothing is saved; the profile comes from its storage)
const MOCK = store => `(function () {
  var L = {}; function on(ev, cb) { (L[ev] = L[ev] || []).push(cb); }
  var EV = {INTERSTITIAL_STATE_CHANGED: "is", REWARDED_STATE_CHANGED: "rs", AUDIO_STATE_CHANGED: "as", PAUSE_STATE_CHANGED: "ps"}, S = ${JSON.stringify(store)};
  window.bridge = {EVENT_NAME: EV, initialize: function () { return Promise.resolve(); },
    storage: {get: function (ks) { return Promise.resolve(ks.map(function (k) { return k in S ? S[k] : null; })); }, set: function () { return Promise.resolve(); }, delete: function () { return Promise.resolve(); }},
    platform: {language: "en", isAudioEnabled: true, on: on, sendMessage: function () { return Promise.resolve(); }},
    advertisement: {isInterstitialSupported: false, isRewardedSupported: false, on: on, showInterstitial: function () {}},
    achievements: {unlock: function () { return Promise.resolve(); }}, leaderboards: {type: "not_available"}};
})();`;
const GAMES = ["shashka", "magic", "mafia", "hockey", "tennis"];

(async () => {
  // ------------------------------------------------------------------ 1) the pages
  const y8dir = process.env.Y8_SITE || path.join(TMP, "y8"), pgdir = path.join(TMP, "pg"), gmdir = path.join(TMP, "gm");
  let pgsite = process.env.PG_SITE || path.join(pgdir, "crazy_site"), gmsite = process.env.GM_SITE || path.join(gmdir, "crazy_site");
  if (!process.env.Y8_SITE) run([path.join(ROOT, "tools", "build_y8.py"), y8dir]);
  if (!process.env.PG_SITE) run([path.join(ROOT, "tools", "build_crazy.py"), pgdir], { PORTAL: "playgama", INLINE_UNDER: "6000" });
  if (!process.env.GM_SITE) run([path.join(ROOT, "tools", "build_crazy.py"), gmdir], { PORTAL: "gamemonetize", INLINE_UNDER: "6000", SQUEEZE: "" });
  const SITES = { y8: y8dir, playgama: pgsite, gamemonetize: gmsite };
  for (const [name, dir] of Object.entries(SITES)) {
    const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
    ok(/<html\b[^>]*\blang="en"/i.test(html.slice(0, 2000)) && !/lang="uz"/i.test(html.slice(0, 4000)), `the ${name} page's HTML is English (lang="en", CLAUDE.md rule 1)`);
    const want = name === "y8" ? "true" : "false";
    ok(html.includes(`const Y8_ZIP = ${want};`) && !html.includes(`const Y8_ZIP = ${want === "true" ? "false" : "true"};`), `the ${name} page says Y8_ZIP = ${want} (only the Y8 upload carries the flag)`);
  }
  { const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), web = fs.existsSync(path.join(ROOT, "web", "index.html")) ? fs.readFileSync(path.join(ROOT, "web", "index.html"), "utf8") : "";
    ok(html.includes("const Y8_ZIP = false;"), "the source index.html says Y8_ZIP = false (the website, Telegram and the Android app keep the world chat)");
    ok(!web || web.includes("const Y8_ZIP = false;"), "the website build web/ says Y8_ZIP = false"); }

  // ------------------------------------------------------------------ 2) the real server and the browser
  const tmp = path.join(TMP, "data"); fs.mkdirSync(tmp); const base = `http://localhost:${P}`;
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, MAFIA_SCALE: "0.08", WORLD_REQ_MS: "8000", BROOM_TURN_MS: "90000" }, stdio: "ignore" });
  await until(() => fetch(base + "/api/health").then(r => r.ok).catch(() => false), 60000, 300);
  const b = await chromium.launch(), errs = [], servers = [];
  const PROF = { name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" };
  // kind: "y8" | "playgama" | "gamemonetize" | "site"; the page is opened like the portal opens it
  const open = async (kind, dir) => {
    const s = await serve(dir); servers.push(s.srv);
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: "block" }), p = await ctx.newPage(), reqs = [];
    p.on("request", r => reqs.push(r.url())); p.on("pageerror", e => errs.push(kind + ": " + e.message.slice(0, 240)));
    await ctx.route(x => !/^http:\/\/localhost[:/]/.test(x.href) && !/^(data|blob):/.test(x.href), r => r.abort());
    if (kind === "playgama") await ctx.route("https://bridge.playgama.com/**", r => r.fulfill({ contentType: "text/javascript", body: MOCK({ billiard8v2: JSON.stringify(PROF), b8server: JSON.stringify(base), b8guest: "1" }) }));
    await p.addInitScript(([pf, srvUrl]) => { window.__WZ_OFF = true; try { localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify(pf)); localStorage.setItem("b8server", JSON.stringify(srvUrl)); } catch (e) {} }, [PROF, base]);
    await p.goto(`http://localhost:${s.port}/index.html`, { waitUntil: "commit", referer: kind === "y8" ? "https://www.y8.com/" : undefined });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.__toasts = []; window.toast = (i, t, s) => window.__toasts.push(String(t) + " | " + String(s || "")); });
    await sleep(1200); p._ctx = ctx; p._reqs = reqs; p._kind = kind; return p;
  };
  const worldReqs = p => p._reqs.filter(u => /\/api\/world/.test(u));
  const VIS = `const vis = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden";`;
  const flags = p => p.evaluate(() => ({ portal: ON_PORTAL, crazy: typeof CRAZY_BUILD !== "undefined", tcPortal: tcPortal(), worldOk: brWorldOk(), noWorld: typeof NO_WORLD !== "undefined" ? NO_WORLD : null, y8zip: typeof Y8_ZIP !== "undefined" ? Y8_ZIP : null }));
  const world = p => p.evaluate(async (vis0) => {
    const vis = new Function("el", vis0 + "return vis(el);"), wait = ms => new Promise(r => setTimeout(r, ms)), o = { btn: vis(document.getElementById("hWorld")) };
    document.getElementById("hWorld").click(); await wait(500); o.tap = document.getElementById("wChat").classList.contains("on"); try { WorldChat.close(); } catch (e) {}
    WorldChat.open(); await wait(500); o.api = document.getElementById("wChat").classList.contains("on") && WorldChat.state().open; try { WorldChat.close(); } catch (e) {}
    return o;
  }, VIS);
  const room = async (p, game) => {
    await p.evaluate(g => { toMenu("mini"); shRoomOpen(g); }, game);
    if (!await until(() => p.evaluate(() => document.getElementById("brRoom").classList.contains("on")), 8000)) return { open: false };
    await sleep(900);   // (the wallet / chips are drawn a moment after the window)
    const grab = () => p.evaluate(() => ({ acts: [...document.querySelectorAll("#brRoom [data-a]")].map(x => x.dataset.a), chips: document.querySelectorAll("#brRoom [data-tcp]").length, box: !!document.querySelector("#brRoom .tcs"), wallet: !!document.querySelector("#brRoom [data-tcw]"), len: document.querySelectorAll("#brRoom [data-arcto]").length, banner: !!document.querySelector("#brRoom .tcb"), stake: (BR.R && BR.R.stake) | 0, globe: /🌐 (Dunyo chati|World chat)/i.test(document.getElementById("brRoom").textContent) }));
    const pre = await grab(), has = await p.evaluate(() => !!document.querySelector('#brRoom [data-a="create"]'));
    let post = null;
    if (has) {
      await p.evaluate(() => document.querySelector('#brRoom [data-a="create"]').click());
      if (await until(() => p.evaluate(() => /^[A-Z2-9]{4}$/.test((document.querySelector("#brRoom .tn-codev") || {}).textContent || "")), 10000)) { await sleep(500); post = await grab(); }
    }
    await p.evaluate(() => { try { shLeaveOnline(); } catch (e) {} try { brClose(); } catch (e) {} }); await sleep(600);
    return { open: true, create: has, pre, post };
  };
  const lobby = async p => {
    await p.evaluate(() => { toMenu("mini"); lbTablesOpen(); }); await sleep(600);
    const chooser = await p.evaluate(() => document.querySelectorAll("#lbBody .lbt").length);
    if (!chooser) return { chooser: 0 };
    await p.evaluate(() => document.querySelector("#lbBody .lbt").click());
    const made = await p.waitForFunction(() => typeof LB !== "undefined" && LB && !LB.pending && LB.code, null, { timeout: 40000 }).then(() => true, () => false);
    await sleep(600);
    const o = await p.evaluate(() => ({ made: !!(LB && LB.code), host: !!(LB && LB.role === "host"), world: !!document.getElementById("lbWorld"), worldShown: !!document.getElementById("lbWorld") && document.getElementById("lbWorld").getClientRects().length > 0, pubT: !!document.getElementById("lbPubT") }));
    await p.evaluate(() => { try { lbDrop(); } catch (e) {} }); await sleep(500);
    return { chooser, ...o, made };
  };
  try {
    // ---------------------------------------------------------------- the control: the plain page (the website / Telegram / the app): everything is there
    { const p = await open("site", ROOT), f = await flags(p);
      ok(f.portal === false && f.tcPortal === false && f.worldOk === true && f.noWorld === false, "control (the plain page): not a portal, the world chat and the stakes are on", f);
      await p.evaluate(() => Net.ensure().then(() => Net.connect())); await sleep(400);
      const w = await world(p); ok(w.btn && w.tap && w.api, "control: the 🌐 button is on the home screen, a tap opens the world chat, WorldChat.open() opens it", w);
      ok(worldReqs(p).length > 0, "control: the open chat asked the server for /api/world", worldReqs(p).length);
      for (const g of GAMES) { const r = await room(p, g);
        ok(r.open && r.pre.chips >= 10 && r.pre.wallet, `control: the ${g} room window has the stake chips and the wallet key`, r.pre);
        ok(r.post && r.post.acts.includes("world") && r.post.globe, `control: the ${g} room of the host has the 🌐 world-chat key`, r.post); }
      const l = await lobby(p); ok(l.made && l.host && l.world && l.worldShown, "control: the host of a billiards lobby has the \"world chat\" key (lbWorld)", l);
      await p._ctx.close(); }

    // ---------------------------------------------------------------- the portals
    for (const kind of ["y8", "playgama", "gamemonetize"]) {
      const p = await open(kind, SITES[kind]), f = await flags(p), tag = kind;
      ok(f.portal === true && f.tcPortal === true && f.worldOk === false && f.noWorld === true && f.y8zip === (kind === "y8"), `${tag}: a portal page: stakes off (tcPortal), world chat off (brWorldOk false, NO_WORLD true)`, f);
      await p.evaluate(() => Net.ensure().then(() => Net.connect())).catch(() => {}); await sleep(400);
      if (SHOTS) await p.screenshot({ path: path.join(OUT, `nochat_${kind}_home.png`) });
      const w = await world(p);
      ok(w.btn === false && w.tap === false && w.api === false, `${tag}: no 🌐 button on the home screen, a tap opens nothing, WorldChat.open() opens nothing`, w);
      await p.evaluate(async () => { for (const f of [WorldChat.postLobby, WorldChat.postBoard, WorldChat.postTeam]) { try { await f(null); } catch (e) {} } });   // (a stale call from anywhere must not reach the server either)
      for (const g of GAMES) { const r = await room(p, g);
        ok(r.open && r.create, `${tag}: the ${g} room window opens and has its Create key`, r);
        const bad = x => x && (x.chips > 0 || x.box || x.wallet || x.banner || x.stake > 0 || x.globe || x.acts.includes("world"));
        ok(!bad(r.pre) && !bad(r.post), `${tag}: the ${g} room window has no stake chips, no wallet key, no stake banner, no world-chat key (before and after the room is made)`, r);
        ok(r.post && r.post.acts.includes("copy") && r.post.acts.includes("start"), `${tag}: the ${g} room of the host still works (code + start)`, r.post);
        if (g === "hockey" || g === "tennis") ok(r.pre && r.pre.len === 3, `${tag}: the ${g} room still has its 3 length chips (goals / points: that is the match length, not a stake)`, r.pre);
        if (SHOTS && g === "hockey") { /* (picture taken below, while the room is open) */ } }
      if (SHOTS) { await p.evaluate(() => { toMenu("mini"); shRoomOpen("tennis"); }); await sleep(900); await p.evaluate(() => document.querySelector('#brRoom [data-a="create"]').click()); await sleep(1500); await p.screenshot({ path: path.join(OUT, `nochat_${kind}_tennis_room.png`) }); await p.evaluate(() => { try { shLeaveOnline(); brClose(); } catch (e) {} }); await sleep(500); }
      const l = await lobby(p);
      ok(l.made && l.host && l.world === false, `${tag}: the host of a billiards lobby has no "send to the world chat" key`, l);
      if (SHOTS) { await p.evaluate(() => { toMenu("mini"); lbTablesOpen(); }); await sleep(500); await p.evaluate(() => document.querySelector("#lbBody .lbt").click()); await sleep(2500); await p.screenshot({ path: path.join(OUT, `nochat_${kind}_lobby.png`) }); await p.evaluate(() => { try { lbDrop(); } catch (e) {} }); }
      ok(worldReqs(p).length === 0, `${tag}: the page never asked the server for /api/world (nothing is polled, nothing is posted)`, worldReqs(p));
      await p._ctx.close();
    }
    ok(errs.length === 0, "no page errors", errs.slice(0, 6));
  } catch (e) { fail++; console.log("EXCEPTION:", e && e.stack || e); }
  await b.close(); try { srv.kill(); } catch (e) {} for (const s of servers) try { s.close(); } catch (e) {}
  console.log(`\nno world chat / no stakes on the portals: ${pass} passed, ${fail} failed   (screenshots: ${OUT})`); process.exit(fail ? 1 : 0);
})();
