#!/usr/bin/env node
// The WORLD CHAT on Y8, Playgama and GameMonetize:  node tools/test_portal_world.js   (B8_ROOT=<repo copy>; OUT=<folder for screenshots>; about 5 minutes)
// It builds the Y8 page (tools/build_y8.py), the Playgama, the GameMonetize and the CrazyGames page (tools/build_crazy.py) into the temp folder, starts the REAL server (server/server.js) and plays each page in a
// phone-sized Chromium (Y8: referred from y8.com, so the page knows it is on a portal; Playgama: with a mock Bridge). The plain page (the website / Telegram / the Android app) is the control.
// The owner (Dec 5, twice): the Air hockey / Table tennis "Online" room windows of a portal build had no way to post the room to the world chat, and "in the lobby of shashka, chess, mafia, hockey, tennis
// I cannot post the lobby to the world chat". Cause: brWorldOk() (the room window's 🌐 key) also asked for !NO_SOCIAL, and NO_SOCIAL is on in every portal page (that flag is about social-network OUT-LINKS: the world
// chat has none); the Playgama / GameMonetize pages (CRAZY_BUILD) had no world chat window at all. A first fix on Dec 5 took the chat OUT of the portals: that was the opposite of what he asked, and is gone.
// What is checked:
//  - the pages: Y8 / Playgama / GameMonetize say NO_WORLD = false, the CrazyGames page says NO_WORLD = true (the one build without a world chat), no page has the Y8_ZIP flag of the wrong fix; the HTML is English (CLAUDE.md rule 1)
//  - every portal page: the flags (ON_PORTAL, brWorldOk() true, NO_WORLD false), the 🌐 button on the home screen opens the chat, a line one portal player writes reaches another
//  - the room windows of shashka, Magic Chess, Mafia, Air hockey and Ludo (Ludo took the table tennis's place on Dec 10) (Y8 and Playgama: all five; GameMonetize: shashka and Ludo) and the billiards lobby: the host has the 🌐 key, a tap posts it
//    (the server says 200), the OTHER player's world chat window lists the card (the game, the seats, the host; the code is not in the list), Join asks the host, a "yes" puts both in the room
//  - the stakes (the table coin, tcPortal()) are still hidden on the portals: no chips, no wallet key, no banner (the three chips of Air hockey are the match length, Ludo's are the players and the mode); the 📤 invite key is still
//    hidden (it opens Telegram / web links: NO_SOCIAL); no page errors
// The control (the plain page): everything is there as before, the stake chips, the wallet key and the world key (the test would catch a check that is blind).
const { chromium } = require("playwright"), { spawn } = require("child_process"), http = require("http"), path = require("path"), fs = require("fs"), os = require("os"), cp = require("child_process");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), TMP = fs.mkdtempSync(path.join(os.tmpdir(), "b8world-")), OUT = process.env.OUT || TMP, P = +process.env.TEST_PORT || 8819;
const SHOTS = !!process.env.OUT;   // (OUT=<folder>: pictures of the room windows with the 🌐 key and of the world chat window with the posted card, one set per portal page)
if (SHOTS) fs.mkdirSync(OUT, { recursive: true });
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
const GAMES = ["shashka", "magic", "mafia", "hockey", "ludo"], SEATS = { shashka: 2, magic: 2, mafia: 8, hockey: 2, ludo: 4 };   // (Ludo took the table tennis's place on Dec 10; its room window opens with 4 seats)
// who posts what: the server lets one player post 3 times in 2 minutes (its own flood limit), so a portal page gets two hosts: [host A's posts, host B's posts]; "lobby" is the billiards lobby.
// The guest also JOINS the first post of host A (ask -> yes -> both in the room). GameMonetize: one host, a sample of three.
const PLAN = { y8: [["shashka", "magic", "mafia"], ["hockey", "ludo", "lobby"]], playgama: [["shashka", "magic", "mafia"], ["hockey", "ludo", "lobby"]], gamemonetize: [["shashka", "ludo", "lobby"]] };

(async () => {
  // ------------------------------------------------------------------ 1) the pages
  const y8dir = process.env.Y8_SITE || path.join(TMP, "y8"), pgdir = path.join(TMP, "pg"), gmdir = path.join(TMP, "gm"), crdir = path.join(TMP, "cr");
  const pgsite = process.env.PG_SITE || path.join(pgdir, "crazy_site"), gmsite = process.env.GM_SITE || path.join(gmdir, "crazy_site"), crsite = process.env.CR_SITE || path.join(crdir, "crazy_site");
  if (!process.env.Y8_SITE) run([path.join(ROOT, "tools", "build_y8.py"), y8dir]);
  if (!process.env.PG_SITE) run([path.join(ROOT, "tools", "build_crazy.py"), pgdir], { PORTAL: "playgama", INLINE_UNDER: "6000" });
  if (!process.env.GM_SITE) run([path.join(ROOT, "tools", "build_crazy.py"), gmdir], { PORTAL: "gamemonetize", INLINE_UNDER: "6000", SQUEEZE: "" });
  if (!process.env.CR_SITE && !process.env.NO_CRAZY) run([path.join(ROOT, "tools", "build_crazy.py"), crdir], { PORTAL: "crazy", INLINE_UNDER: "6000" });
  const SITES = { y8: y8dir, playgama: pgsite, gamemonetize: gmsite };
  for (const [name, dir] of Object.entries(SITES)) {
    const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
    ok(/<html\b[^>]*\blang="en"/i.test(html.slice(0, 2000)) && !/lang="uz"/i.test(html.slice(0, 4000)), `the ${name} page's HTML is English (lang="en", CLAUDE.md rule 1)`);
    ok(html.includes("const NO_WORLD = false;") && !html.includes("const NO_WORLD = true;"), `the ${name} page says NO_WORLD = false (the world chat is on)`);
    ok(!/Y8_ZIP/.test(html), `the ${name} page has no Y8_ZIP flag (the first, wrong fix of Dec 5 is gone)`);
  }
  if (fs.existsSync(path.join(crsite, "index.html"))) { const html = fs.readFileSync(path.join(crsite, "index.html"), "utf8");
    ok(html.includes("const NO_WORLD = true;") && !html.includes("const NO_WORLD = false;"), "the CrazyGames page says NO_WORLD = true (the one build without a world chat: that portal is not in use, its chat rules were never checked)"); }
  { const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), web = fs.existsSync(path.join(ROOT, "web", "index.html")) ? fs.readFileSync(path.join(ROOT, "web", "index.html"), "utf8") : "";
    ok(html.includes("const NO_WORLD = false;") && !/Y8_ZIP/.test(html) && html.includes("const brWorldOk = () => !NO_WORLD;"), "the source index.html: NO_WORLD = false, brWorldOk() = !NO_WORLD (not tied to NO_SOCIAL), no Y8_ZIP");
    ok(!web || (web.includes("const NO_WORLD = false;") && !/Y8_ZIP/.test(web)), "the website build web/ says NO_WORLD = false"); }

  // ------------------------------------------------------------------ 2) the real server and the browser
  const tmp = path.join(TMP, "data"); fs.mkdirSync(tmp); const base = `http://localhost:${P}`;
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, MAFIA_SCALE: "0.08", WORLD_REQ_MS: "8000", BROOM_TURN_MS: "90000" }, stdio: "ignore" });
  await until(() => fetch(base + "/api/health").then(r => r.ok).catch(() => false), 60000, 300);
  const b = await chromium.launch(), errs = [], servers = [];
  // kind: "y8" | "playgama" | "gamemonetize" | "site"; the page is opened like the portal opens it; name = the player (every browser context is its own guest account)
  const open = async (kind, dir, name) => {
    const PROF = { name, tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" };
    const s = await serve(dir); servers.push(s.srv);
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true, serviceWorkers: "block" }), p = await ctx.newPage(), reqs = [];
    p._posts = []; p._bad = []; p._name = name; p._kind = kind; p._ctx = ctx; p._reqs = reqs;
    p.on("request", r => reqs.push(r.url())); p.on("pageerror", e => errs.push(`${kind}/${name}: ` + e.message.slice(0, 240)));
    p.on("response", r => { const q = r.request(); if (q.method() === "POST" && /\/api\/world\/lobby/.test(r.url())) p._posts.push(r.status()); if (r.status() >= 400 && /\/api\//.test(r.url())) p._bad.push(`${r.status()} ${q.method()} ${r.url().replace(/^.*?\/api/, "/api").split("?")[0]}`); });
    await ctx.route(x => !/^http:\/\/localhost[:/]/.test(x.href) && !/^(data|blob):/.test(x.href), r => r.abort());
    if (kind === "playgama") await ctx.route("https://bridge.playgama.com/**", r => r.fulfill({ contentType: "text/javascript", body: MOCK({ billiard8v2: JSON.stringify(PROF), b8server: JSON.stringify(base), b8guest: "1" }) }));
    await p.addInitScript(([pf, srvUrl]) => { window.__WZ_OFF = true; try { localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify(pf)); localStorage.setItem("b8server", JSON.stringify(srvUrl)); } catch (e) {} }, [PROF, base]);
    await p.goto(`http://localhost:${s.port}/index.html`, { waitUntil: "commit", referer: kind === "y8" ? "https://www.y8.com/" : undefined });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.__toasts = []; window.toast = (i, t, s) => window.__toasts.push(String(t) + " | " + String(s || "")); });
    await sleep(1200); await p.evaluate(() => Net.ensure().then(() => Net.connect())).catch(() => {}); await sleep(500); return p;
  };
  const worldReqs = p => p._reqs.filter(u => /\/api\/world/.test(u));
  const flags = p => p.evaluate(() => ({ portal: ON_PORTAL, crazy: typeof CRAZY_BUILD !== "undefined", tcPortal: tcPortal(), worldOk: brWorldOk(), noWorld: typeof NO_WORLD !== "undefined" ? NO_WORLD : null, noSocial: NO_SOCIAL, y8zip: typeof Y8_ZIP !== "undefined" }));
  // the 🌐 button of the home screen: visible, a tap opens the chat window, WorldChat.open() too (the window is left open: the caller closes it)
  const homeChat = p => p.evaluate(async () => {
    const vis = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden", wait = ms => new Promise(r => setTimeout(r, ms)), o = { btn: vis(document.getElementById("hWorld")) };
    document.getElementById("hWorld").click(); await wait(700); o.tap = document.getElementById("wChat").classList.contains("on") && WorldChat.state().open;
    try { WorldChat.close(); } catch (e) {} WorldChat.open(); await wait(500); o.api = document.getElementById("wChat").classList.contains("on") && WorldChat.state().open;
    return o;
  });
  const cards = p => p.evaluate(() => [...document.querySelectorAll("#wLobList .wlc")].map(c => ({ t: (c.querySelector(".wlt") || {}).textContent || "", host: (c.querySelector(".wln b") || {}).textContent || "", btn: (c.querySelector("button[data-w]") || {}).textContent || "", dis: !!(c.querySelector("button[data-w]") || {}).disabled })));
  // (the server lets one player read /api/world 12 times in 6 s - the open chat window polls it too - and answers "slow down" beyond that: null = ask again a moment later)
  const lobbies = p => p.evaluate(() => Net.api("/api/world").then(r => ({ lobbies: r.lobbies || [], raw: JSON.stringify(r) }))).catch(() => null);
  const lobbiesOk = async p => { for (let i = 0; i < 8; i++) { const w = await lobbies(p); if (w) return w; await sleep(1200); } return { lobbies: [], raw: "" }; };
  const goneFor = (p, hn) => until(async () => { const w = await lobbies(p); return !!w && !w.lobbies.some(x => x.name === hn); }, 14000, 1000);
  const leave = p => p.evaluate(() => { try { shLeaveOnline(); } catch (e) {} try { brClose(); } catch (e) {} try { lbDrop(); } catch (e) {} });
  const grab = p => p.evaluate(() => ({ acts: [...document.querySelectorAll("#brRoom [data-a]")].map(x => x.dataset.a), chips: document.querySelectorAll("#brRoom [data-tcp]").length, box: !!document.querySelector("#brRoom .tcs"), wallet: !!document.querySelector("#brRoom [data-tcw]"), len: document.querySelectorAll("#brRoom [data-arcto]").length, ldn: document.querySelectorAll("#brRoom [data-ldn]").length, ldm: document.querySelectorAll("#brRoom [data-ldm]").length, banner: !!document.querySelector("#brRoom .tcb"), stake: (BR.R && BR.R.stake) | 0, globe: /🌐 (Dunyo chati|World chat)/i.test(document.getElementById("brRoom").textContent) }));
  const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(OUT, name) }); };
  const gameTitle = (p, g) => p.evaluate(g => { const gi = (typeof BGLIST !== "undefined" && BGLIST.find(x => x.id === g)) || (typeof ARC_GAMES !== "undefined" && ARC_GAMES[g]) || (g === "ludo" ? { name: "Ludo" } : { name: g }); return T(gi.name); }, g);

  // the host opens a room of `game` and posts it to the world chat with the 🌐 key; the other player's world chat window lists the card; `join`: he asks, the host says yes, both are in the room
  const postRoom = async (kind, H, G, game, join) => {
    const tag = `${kind}: ${game}`, hn = H._name;
    await leave(H); await sleep(300);
    await H.evaluate(g => { toMenu("mini"); shRoomOpen(g); }, game);
    ok(await until(() => H.evaluate(() => document.getElementById("brRoom").classList.contains("on")), 8000), `${tag}: the room window opens`);
    await sleep(900);
    const hasCreate = await H.evaluate(() => !!document.querySelector('#brRoom [data-a="create"]')); ok(hasCreate, `${tag}: the window has its "Open a room" key`);
    if (!hasCreate) return;
    const pre = await grab(H);
    await H.evaluate(() => document.querySelector('#brRoom [data-a="create"]').click());
    const made = await until(() => H.evaluate(() => /^[A-Z2-9]{4}$/.test((document.querySelector("#brRoom .tn-codev") || {}).textContent || "")), 10000); ok(made, `${tag}: the room is made (a 4-letter code)`);
    if (!made) return;
    await sleep(600);
    const code = await H.evaluate(() => document.querySelector("#brRoom .tn-codev").textContent), post = await grab(H);
    const key = await H.evaluate(() => { const k = document.querySelector('#brRoom [data-a="world"]'); return k ? { shown: k.getClientRects().length > 0, dis: k.disabled, txt: k.textContent.trim() } : null; });
    ok(key && key.shown && !key.dis, `${tag}: the host's room window has the 🌐 key`, { key, post });
    const bad = x => x && (x.chips > 0 || x.box || x.wallet || x.banner || x.stake > 0);
    ok(!bad(pre) && !bad(post), `${tag}: the stakes are still hidden here (no chips, no wallet key, no banner)`, { pre, post });
    // 📤 is on a portal too since Dec 10 (README "Dec 10: the room windows ..."): it shares the TEXT with the code only, never a link out of the portal
    const sh = await H.evaluate(async () => { const got = []; try { Object.defineProperty(navigator, "share", { value: d => { got.push(JSON.stringify(d)); return Promise.resolve(); }, configurable: true }); } catch (e) {} await brShare(); return got[0] || ""; });
    ok(post.acts.includes("share") && sh.includes(code) && !/https?:|t\.me|\?b=/.test(sh), `${tag}: the 📤 invite key shares the code only (no link out of the portal)`, { acts: post.acts, sh });
    if (game === "hockey") ok(pre.len === 3, `${tag}: the three chips are the match length (goals), not stakes`, pre);
    if (game === "ludo") ok(pre.ldn === 2 && pre.ldm === 6 && !pre.chips && !pre.wallet && !pre.stake, `${tag}: the chips are the players (2 / 4) and the mode (6: Classic, Quick, Capture, 1 hit, Wall, Blitz), not stakes`, pre);
    if (SHOTS && (game === "ludo" || game === "hockey" || game === "shashka")) await shot(H, `world_${kind}_${game}_room.png`);
    if (!key) { await leave(H); return; }
    const n0 = H._posts.length;
    await H.evaluate(() => { window.__toasts = []; document.querySelector('#brRoom [data-a="world"]').click(); });
    ok(await until(() => H._posts.length > n0, 8000), `${tag}: a tap on 🌐 sends the post to the server`);
    ok(H._posts[H._posts.length - 1] === 200, `${tag}: the server took the post (200)`, H._posts.slice(-3));
    ok(await until(() => H.evaluate(() => window.__toasts.some(t => /world chat|Dunyo chati/i.test(t))), 4000), `${tag}: a note tells the host the room went to the world chat`, await H.evaluate(() => window.__toasts));
    const w = await lobbiesOk(G), L = w.lobbies.find(x => x.name === hn && x.game === game);
    ok(L && L.kind === "board" && L.open === true && L.n === 1 && L.max === SEATS[game], `${tag}: the world list carries the card (a board room, 1 of ${SEATS[game]}, open, ${hn}'s)`, w.lobbies);
    ok(!w.raw.includes(code), `${tag}: the room's code is not in what the world chat sends to everybody`);
    await G.evaluate(() => { try { WorldChat.close(); } catch (e) {} WorldChat.open(); });
    const title = await gameTitle(G, game);
    ok(await until(async () => (await cards(G)).some(c => c.host === hn && c.t.includes(title) && /Join/.test(c.btn) && !c.dis), 9000), `${tag}: the other player's world chat window lists the card ("${title}", ${hn}, a Join key)`, await cards(G));
    if (SHOTS && (game === "ludo" || game === "hockey" || game === "shashka")) await shot(G, `world_${kind}_${game}_card.png`);
    if (join) {
      await G.evaluate(h => { const c = [...document.querySelectorAll("#wLobList .wlc")].find(x => x.textContent.includes(h)); c.querySelector("[data-w]").click(); }, hn);
      ok(await until(() => H.evaluate(() => !!document.querySelector("#wReq .wrq .y")), 8000), `${tag}: Join asks the host (a yes / no banner over his room window)`);
      await H.evaluate(() => document.querySelector("#wReq .wrq .y").click());
      ok(await until(() => G.evaluate(() => !!(document.getElementById("brRoom") && document.getElementById("brRoom").classList.contains("on")) && !!BR.code), 12000), `${tag}: yes: the other player's room window opens`);
      ok(await G.evaluate(c => BR.code === c, code), `${tag}: he is in the host's room (the code came only with the yes)`);
      ok(await until(async () => (await Promise.all([H, G].map(x => x.evaluate(() => document.querySelectorAll("#brRoom .tn-seat:not(.free)").length)))).every(n => n === 2), 8000), `${tag}: both phones show the two seats taken`);
      await leave(G);
    } else await G.evaluate(() => { try { WorldChat.close(); } catch (e) {} });
    await leave(H);
    ok(await goneFor(G, hn), `${tag}: the host leaves: the card is gone`);
    await sleep(400);
  };
  // the billiards lobby: the host's "send to the world chat" key
  const postLobby = async (kind, H, G) => {
    const tag = `${kind}: billiards lobby`, hn = H._name;
    await leave(H); await sleep(300);
    await H.evaluate(() => { toMenu("mini"); lbTablesOpen(); }); await sleep(700);
    const ch = await H.evaluate(() => document.querySelectorAll("#lbBody .lbt").length); ok(ch > 0, `${tag}: the table chooser opens`, ch);
    if (!ch) return;
    await H.evaluate(() => document.querySelector("#lbBody .lbt").click());
    const made = await H.waitForFunction(() => typeof LB !== "undefined" && LB && !LB.pending && LB.code, null, { timeout: 40000 }).then(() => true, () => false); ok(made, `${tag}: the host's lobby is made`);
    if (!made) return;
    await sleep(800);
    const key = await H.evaluate(() => { const k = document.getElementById("lbWorld"); return k ? { shown: k.getClientRects().length > 0, dis: k.disabled } : null; });
    ok(key && key.shown && !key.dis, `${tag}: the host has the "send to the world chat" key (lbWorld)`, key);
    if (SHOTS) await shot(H, `world_${kind}_lobby.png`);
    if (key) {
      const n0 = H._posts.length;
      await H.evaluate(() => { window.__toasts = []; document.getElementById("lbWorld").click(); });
      ok(await until(() => H._posts.length > n0, 8000), `${tag}: a tap sends the post to the server`);
      ok(H._posts[H._posts.length - 1] === 200, `${tag}: the server took the post (200)`, H._posts.slice(-3));
      ok(await until(() => H.evaluate(() => window.__toasts.some(t => /world chat|Dunyo chati/i.test(t))), 4000), `${tag}: a note tells the host the lobby went to the world chat`, await H.evaluate(() => window.__toasts));
      const w = await lobbiesOk(G), L = w.lobbies.find(x => x.name === hn && !x.kind);
      ok(!!L && L.open !== false, `${tag}: the world list carries the lobby card (a billiards lobby, ${hn}'s)`, w.lobbies);
      await G.evaluate(() => { try { WorldChat.close(); } catch (e) {} WorldChat.open(); });
      ok(await until(async () => (await cards(G)).some(c => c.host === hn && /Join/.test(c.btn) && !c.dis), 9000), `${tag}: the other player's world chat window lists it with a Join key`, await cards(G));
      await G.evaluate(() => { try { WorldChat.close(); } catch (e) {} });
    }
    await leave(H);
    ok(await goneFor(G, hn), `${tag}: the host leaves: the card is gone`);
    await sleep(400);
  };
  // a line one player writes in the world chat reaches the other (the chat itself works on the portal page)
  const chatLine = async (kind, A, B, text) => {
    await B.evaluate(() => { try { WorldChat.close(); } catch (e) {} WorldChat.open(); }); await sleep(600);
    await A.evaluate(t => { try { WorldChat.close(); } catch (e) {} WorldChat.open(); const i = document.getElementById("wChatIn"); i.value = t; document.getElementById("wChatGo").click(); }, text);
    ok(await until(() => B.evaluate(t => document.getElementById("wChatLog").textContent.includes(t), text), 10000), `${kind}: a line written in the world chat reaches the other portal player`);
    await shot(B, `world_${kind}_chat.png`);
    await A.evaluate(() => WorldChat.close()); await B.evaluate(() => WorldChat.close());
  };
  try {
    // ---------------------------------------------------------------- the control: the plain page (the website / Telegram / the app): everything is there
    { const p = await open("site", ROOT, "Ctl"), f = await flags(p);
      ok(f.portal === false && f.tcPortal === false && f.worldOk === true && f.noWorld === false, "control (the plain page): not a portal, the world chat and the stakes are on", f);
      const w = await homeChat(p); ok(w.btn && w.tap && w.api, "control: the 🌐 button is on the home screen and opens the world chat", w);
      ok(worldReqs(p).length > 0, "control: the open chat asked the server for /api/world", worldReqs(p).length); await p.evaluate(() => WorldChat.close());
      for (const g of GAMES) {
        await p.evaluate(g => { toMenu("mini"); shRoomOpen(g); }, g); await until(() => p.evaluate(() => document.getElementById("brRoom").classList.contains("on")), 8000); await sleep(900);
        const pre = await grab(p); await p.evaluate(() => document.querySelector('#brRoom [data-a="create"]').click());
        await until(() => p.evaluate(() => /^[A-Z2-9]{4}$/.test((document.querySelector("#brRoom .tn-codev") || {}).textContent || "")), 10000); await sleep(500); const post = await grab(p);
        ok(pre.chips >= 10 && pre.wallet, `control: the ${g} room window has the stake chips and the wallet key`, pre);
        ok(post.acts.includes("world") && post.globe && post.acts.includes("share"), `control: the ${g} room of the host has the 🌐 key and the 📤 invite key`, post);
        await leave(p); await sleep(500); }
      await p.evaluate(() => { toMenu("mini"); lbTablesOpen(); }); await sleep(700); await p.evaluate(() => document.querySelector("#lbBody .lbt").click());
      await p.waitForFunction(() => typeof LB !== "undefined" && LB && !LB.pending && LB.code, null, { timeout: 40000 }).catch(() => {}); await sleep(800);
      ok(await p.evaluate(() => !!document.getElementById("lbWorld") && document.getElementById("lbWorld").getClientRects().length > 0), "control: the host of a billiards lobby has the \"world chat\" key (lbWorld)");
      await leave(p); await p._ctx.close(); }

    // ---------------------------------------------------------------- the portals
    for (const kind of ["y8", "playgama", "gamemonetize"]) {
      const plan = PLAN[kind], A = await open(kind, SITES[kind], "Ann"), G = await open(kind, SITES[kind], "Bob"), B = plan[1] ? await open(kind, SITES[kind], "Dan") : null;
      for (const p of [A, G]) {
        const f = await flags(p);
        ok(f.portal === true && f.noSocial === true && f.tcPortal === true && f.worldOk === true && f.noWorld === false && f.y8zip === false, `${kind}/${p._name}: a portal page: out-links off (NO_SOCIAL), stakes off (tcPortal), the world chat ON (brWorldOk true, NO_WORLD false)`, f);
        const w = await homeChat(p);
        ok(w.btn === true && w.tap === true && w.api === true, `${kind}/${p._name}: the 🌐 button is on the home screen, a tap opens the world chat, WorldChat.open() too`, w);
        ok(worldReqs(p).length > 0, `${kind}/${p._name}: the open chat asks the server for /api/world`, worldReqs(p).length);
        if (p === A) await shot(p, `world_${kind}_home_chat.png`);
        await p.evaluate(() => WorldChat.close()); }
      await chatLine(kind, A, G, "hello from " + kind);
      for (let i = 0; i < plan.length; i++) {
        const host = i ? B : A;
        for (let j = 0; j < plan[i].length; j++) { const what = plan[i][j]; if (what === "lobby") await postLobby(kind, host, G); else await postRoom(kind, host, G, what, i === 0 && j === 0); }
      }
      for (const p of [A, G, B]) if (p) { if (p._bad.length) console.log(`note: ${kind}/${p._name} got API errors:`, [...new Set(p._bad)].join(" | ")); await p._ctx.close(); }
    }
    ok(errs.length === 0, "no page errors", errs.slice(0, 6));
  } catch (e) { fail++; console.log("EXCEPTION:", e && e.stack || e); }
  await b.close(); try { srv.kill(); } catch (e) {} for (const s of servers) try { s.close(); } catch (e) {}
  console.log(`\nworld chat on the portals: ${pass} passed, ${fail} failed   (screenshots: ${OUT})`); process.exit(fail ? 1 : 0);
})();
