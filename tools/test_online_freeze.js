#!/usr/bin/env node
// The owner's four complaints of Dec 21, on the page:  node tools/test_online_freeze.js   (B8_ROOT=<repo copy>; SHOT=dir saves pictures; PART=1|2|3 runs one part; about a minute; the real server + Chromium phones)
//  1 "when it is his turn it sometimes freezes": a move lost on the way out or in comes by itself, a phone in the background is said on the other one's screen, a match the server does not know any more ends in a window,
//    two minutes without a move = "wait or take the win", a reloaded page goes straight back into its match, "again" with nobody there says so
//  2 "the one who made the lobby sees who came in and can put him out": the ✕ of a seat in every kind of room (board, Mafia, Ludo, 2v2, billiards lobby), only for the host; the removed player is told and cannot come back;
//    Join in the world chat goes straight in
//  3 the Android app: Invite opens the phone's "send to" window (a fake plugin here), Back closes one thing at a time and asks before a match is left, the ads are asked for with ?app=2, 5 taps on the ID line show the app log
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), SHOT = process.env.SHOT || "", P0 = +process.env.TEST_PORT || 8871, PART = process.env.PART || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const until = async (fn, to = 15000, step = 150) => { const t0 = Date.now(); while (Date.now() - t0 < to) { if (await fn()) return true; await sleep(step); } return false; };
const errs = []; let b;
async function server(port, env = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8of-")), base = `http://localhost:${port}`;
  const start = () => spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(port), DATA_DIR: tmp, ...env }, stdio: "ignore" });
  const s = { base, tmp, srv: start(), up: () => until(() => fetch(base + "/api/health").then(r => r.ok).catch(() => false), 60000, 200), async restart() { s.srv.kill("SIGKILL"); await sleep(400); s.srv = start(); await s.up(); }, stop() { try { s.srv.kill("SIGKILL"); } catch (e) {} setTimeout(() => { try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {} }, 300); } };
  await s.up(); return s;
}
async function phone(s, name, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", deviceScaleFactor: SHOT ? 2 : 1, hasTouch: true, isMobile: true, serviceWorkers: "block" }), p = await ctx.newPage(); p._ctx = ctx; p._name = name;
  p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 240)));
  if (o.pre) await p.addInitScript(o.pre);
  await p.addInitScript(n => {
    window.__WZ_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("b8_hd", "off");
    if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" }));
    // the wire, for the tests: __dropOut / __dropIn = kinds of messages that get lost (a number: how many)
    const W = window.WebSocket; window.__dropOut = {}; window.__dropIn = {}; window.__socks = 0;
    window.WebSocket = class extends W { constructor(...a) { super(...a); window.__socks++; window.__ws = this; this.addEventListener("message", e => { let t = ""; try { t = JSON.parse(e.data).t; } catch (x) {} if (window.__dropIn[t] > 0) { window.__dropIn[t]--; e.stopImmediatePropagation(); } }); }
      send(d) { let t = ""; try { t = JSON.parse(d).t; } catch (x) {} if (window.__dropOut[t] > 0) { window.__dropOut[t]--; return; } super.send(d); } };
    Object.defineProperty(document, "hidden", { configurable: true, get: () => !!window.__hid });
  }, name);
  await p.goto(s.base + "/", { waitUntil: "commit" }); await ready(p); return p;
}
async function ready(p) {
  await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
  await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.__toasts = []; const o = window.toast; window.toast = (i, t, x) => { window.__toasts.push(String(t)); }; });
  await sleep(700); await p.evaluate(() => Net.ensure().then(() => Net.connect()));
}
const shot = (p, n) => SHOT ? p.screenshot({ path: path.join(SHOT, n + ".png") }) : 0;
const modal = p => p.evaluate(() => document.getElementById("modal").classList.contains("on") ? { t: document.getElementById("mTitle").textContent, x: (document.getElementById("mText") || {}).textContent || "", b: [...document.querySelectorAll("#mBtns button")].map(e => e.textContent.trim()) } : null);
const btn = (p, re) => p.evaluate(r => { const e = [...document.querySelectorAll("#mBtns button")].find(x => new RegExp(r, "i").test(x.textContent)); if (e) e.click(); return !!e; }, re);
const toasts = p => p.evaluate(() => window.__toasts.splice(0));
const code = p => p.evaluate(() => (document.querySelector("#brRoom .tn-codev") || {}).textContent || "");
// (free: a room without a stake, as the portals and older app versions make it: only there the waiting player is asked after two minutes - a match for coins has the server's clock)
const room = async (p, game, free) => { await p.evaluate(g => { toMenu("mini"); shRoomOpen(g); }, game); await sleep(300); await p.evaluate(f => { const a = tcPickFor, b = tcGate; if (f) { tcPickFor = () => 0; tcGate = async () => true; setTimeout(() => { tcPickFor = a; tcGate = b; }, 3000); } BR.busy = 0; document.querySelector('#brRoom [data-a="create"]').click(); }, !!free); await until(async () => /^[A-Z2-9]{4}$/.test(await code(p)), 8000); return code(p); };
const join = async (p, game, c) => { await p.evaluate(g => { toMenu("mini"); shRoomOpen(g); }, game); await sleep(300); await p.evaluate(x => { BR.busy = 0; document.querySelector("#brRoom .tn-code").value = x; document.querySelector('#brRoom [data-a="join"]').click(); }, c); };
const seats = p => p.evaluate(() => BR.R ? BR.R.seats.filter(Boolean).length : 0);
const V = p => p.evaluate(() => { const g = brGame(); if (!g) return null; const G = g.U.G, N = g.U.net; return { id: g.id, ply: G.moves.length, mv: JSON.stringify(G.moves), turn: (G.side > 0 ? N.first : 1 - N.first) === N.seat && !G.over, over: G.over ? G.over.why : "", busy: g.U.busy, un: !!N.un, n: N.n, room: N.room, msg: (document.querySelector("#shScr .sh-msg") || {}).textContent || "" }; });
const start = async (A, B, game, free) => { await join(B, game, await room(A, game, free)); await until(async () => await seats(A) === 2, 8000); await A.evaluate(() => document.querySelector('#brRoom [data-a="start"]').click()); return until(async () => (await V(A)) && (await V(B)), 10000); };
// one legal move by the phone whose turn it is (through the game's own code for a finished tap)
const move = p => p.evaluate(() => { const l = shGen(SHU.G.b, SHU.G.side), m = l[Math.floor(l.length / 2)]; for (const c of m.path) document.querySelector(`#shBoard .sq[data-i="${c}"]`).click(); });
const turnOf = async (A, B) => (await V(A)).turn ? [A, B] : [B, A];
const same = (A, B, n) => async () => { const x = await V(A), y = await V(B); return x && y && x.ply === n && y.ply === n && x.mv === y.mv && !x.busy && !y.busy; };

async function part1() {
  const s = await server(P0), A = await phone(s, "Ann"), B = await phone(s, "Bob");
  try {
    ok(await start(A, B, "shashka", true), "a shashka match runs on both phones");
    let [m, o] = await turnOf(A, B); await move(m); ok(await until(same(A, B, 1), 6000), "a move goes over"); ok(await until(async () => !(await V(m)).un, 3000), "...and the server's answer (bmok) is noted");
    // lost on the way out
    [m, o] = await turnOf(A, B); await m.evaluate(() => { __dropOut.bmove = 1; }); await move(m); let t0 = Date.now();
    ok(await until(same(A, B, 2), 9000), "a move that got lost on its way to the server is sent again by itself", [await V(A), await V(B)]); console.log("  lost out: seen after", Date.now() - t0, "ms");
    // lost on the way in (the opponent's phone)
    [m, o] = await turnOf(A, B); await o.evaluate(() => { __dropIn.bmove = 1; }); await move(m); t0 = Date.now();
    ok(await until(same(A, B, 3), 12000), "a move that got lost on its way to the opponent comes with the next check", [await V(A), await V(B)]); console.log("  lost in: seen after", Date.now() - t0, "ms");
    // the connection dies with the move in it
    [m, o] = await turnOf(A, B); await m.evaluate(() => { __dropOut.bmove = 1; }); await move(m); await m.evaluate(() => __ws.close());
    ok(await until(same(A, B, 4), 15000), "the connection breaks with a move in it: it is there after the reconnection", [await V(A), await V(B)]);
    // two askers at once: one connection
    ok(await A.evaluate(async () => { __ws.close(); await new Promise(r => setTimeout(r, 60)); const n = __socks; await Promise.all([Net.connect(), Net.connect(), Net.connect()]); return __socks - n; }) <= 1, "three parts of the page asking for a connection at the same moment open one");
    await sleep(1500); [m, o] = await turnOf(A, B); await move(m); ok(await until(same(A, B, 5), 12000), "the match goes on after it", [await V(A), await V(B)]);
    // in the background
    await toasts(A); await toasts(B); [m, o] = await turnOf(A, B);
    await m.evaluate(() => { window.__hid = true; document.dispatchEvent(new Event("visibilitychange")); });
    ok(await until(async () => /another app/i.test((await V(o)).msg), 5000), "the opponent's game is in the background: the board says so instead of 'the opponent is thinking'", await V(o));
    ok((await toasts(o)).some(t => /another app/i.test(t)), "...and a note"); await shot(o, "1_hidden");
    await m.evaluate(() => { window.__hid = false; document.dispatchEvent(new Event("visibilitychange")); });
    ok(await until(async () => !/another app/i.test((await V(o)).msg), 5000) && (await toasts(o)).some(t => /back/i.test(t)), "he is back: the note goes");
    // the claim
    ok(!(await modal(o)), "no window yet");
    await o.evaluate(() => { SHU.net.mvAt = Date.now() - 125e3; });
    ok(await until(async () => /2 minutes/.test(((await modal(o)) || {}).t || ""), 4000), "two minutes without a move: wait or take the win", await modal(o)); await shot(o, "1_claim");
    await btn(o, "^Wait"); await sleep(1500); ok(!(await modal(o)), "Wait: the window goes and does not come back at once");
    // a reload in the middle
    const before = await V(m); await m.reload({ waitUntil: "commit" }); await m.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await m.evaluate(() => { window.__toasts = []; window.toast = (i, t) => { window.__toasts.push(String(t)); }; });
    ok(await until(async () => { const v = await V(m); return v && v.ply === before.ply && v.mv === before.mv; }, 25000), "the game was closed and opened again: it is back in the match by itself", [before, await V(m)]); await shot(m, "1_back");
    [m, o] = await turnOf(A, B); await move(m); ok(await until(same(A, B, 6), 10000), "...and the match goes on", [await V(A), await V(B)]);
    // the server is started again (a deploy): the match is gone
    await s.restart();
    for (const p of [A, B]) ok(await until(async () => /room (is |was )?closed|closed/i.test(((await modal(p)) || {}).t || ""), 25000), p._name + ": the server does not know the match any more: a window says so (the board used to stand still for ever)", [await modal(p), await V(p)]);
    await shot(A, "1_dead"); for (const p of [A, B]) await btn(p, "Menu"); await sleep(500);
    ok(await A.evaluate(() => !document.getElementById("shScr").classList.contains("on") && !BR.code && !brGame()), "Menu leaves the board");
    // a new match; the end while one phone is cut off; "again" with nobody there
    ok(await start(A, B, "shashka"), "a new match after it", [await V(A), await V(B)]);
    await B.evaluate(() => { document.querySelector('#shScr [data-a="exit"]').click(); }); await sleep(300); await btn(B, "Exit|Leave");
    ok(await until(async () => !!(await modal(A)), 8000), "Bob leaves: Ann has won", await modal(A)); await sleep(400);
    ok(await btn(A, "Again|Rematch|Play again"), "Ann presses 'again'", await modal(A)); await sleep(600);
    ok(/left/i.test(((await modal(A)) || {}).t || ""), "nobody is there: it says the opponent left (it used to wait for ever)", await modal(A)); await btn(A, "Menu"); await sleep(300);
    ok(await A.evaluate(() => store.get("b8run", null)) === null, "no match is remembered after the end");
  } catch (e) { fail++; console.log("EXCEPTION 1", e && e.stack || e); }
  for (const p of [A, B]) await p._ctx.close(); s.stop();
}
async function part2() {
  const s = await server(P0 + 1, { MAFIA_SCALE: "0.08" }), A = await phone(s, "Ann"), B = await phone(s, "Bob"), C = await phone(s, "Cat");
  const kicks = p => p.evaluate(() => [...document.querySelectorAll("#brRoom.on [data-a=kick], #tnRoom.on [data-a=kick], #lbScr.on [data-kick]")].map(e => { const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { w: Math.round(r.width), top: !!(t && t.closest("[data-a=kick],[data-kick]") === e) }; }));
  try {
    for (const [game, name] of [["shashka", "checkers"], ["mafia", "Mafia"], ["ludo", "Ludo"]]) {
      const c = await room(A, game); await toasts(A); ok((await kicks(A)).length === 0, name + ": an empty room has no ✕");
      await join(B, game, c); ok(await until(async () => await seats(A) === 2, 8000), name + ": Bob is in");
      ok((await toasts(A)).some(t => /Bob joined/i.test(t)), name + ": the host is told who came in");
      const k = await kicks(A); ok(k.length === 1 && k[0].w >= 26 && k[0].top, name + ": one ✕, at Bob's seat, it can be touched", k); ok((await kicks(B)).length === 0, name + ": the guest has none"); await shot(A, "2_" + game);
      await A.evaluate(() => document.querySelector("#brRoom [data-a=kick]").click()); await sleep(250);
      ok(/Remove Bob/.test(((await modal(A)) || {}).t || ""), name + ": the ✕ asks first", await modal(A)); await btn(A, "Remove");
      ok(await until(async () => /removed you/i.test(((await modal(B)) || {}).t || ""), 6000), name + ": Bob is told", await modal(B)); if (game === "shashka") await shot(B, "2_kicked");
      ok(await until(async () => await seats(A) === 1, 5000) && await B.evaluate(() => !BR.code && !document.getElementById("brRoom").classList.contains("on")), name + ": the seat is free, his window is closed");
      await btn(B, "OK"); await join(B, game, c); ok(await until(async () => /removed you/i.test(((await modal(B)) || {}).t || ""), 6000) && await seats(A) === 1, name + ": he cannot come back into this room", await modal(B)); await btn(B, "OK");
      if (game === "shashka") { await join(C, game, c); ok(await until(async () => await seats(A) === 2, 8000), "somebody else can come in"); await C.evaluate(() => { shLeaveOnline(); brClose(); }); }
      await A.evaluate(() => { shLeaveOnline(); brClose(); }); await B.evaluate(() => { shLeaveOnline(); brClose(); }); await sleep(300);
    }
    // a player leaves a room and at once looks for an opponent: the search leads him back into the same room (its last news were ignored for 4 s: his phone stayed in the menu while the other one was in the match)
    const q = await room(A, "shashka"); await join(C, "shashka", q); await until(async () => await seats(A) === 2, 8000); await C.evaluate(() => { shLeaveOnline(); brClose(); }); await until(async () => await seats(A) === 1, 5000);
    await A.evaluate(() => document.querySelector('#brRoom [data-a="start"]').click()); await room(C, "shashka"); await C.evaluate(() => document.querySelector('#brRoom [data-a="start"]').click());
    ok(await until(async () => { const [x, y] = [await V(A), await V(C)]; return x && y && await C.evaluate(() => BR.code) === q; }, 9000), "left a room, searched at once, matched with the same room: both phones are in the match", [await V(A), await V(C)]);
    for (const p of [C, A]) { await p.evaluate(() => { shLeaveOnline(); shClose(); }); await sleep(500); await p.evaluate(() => document.getElementById("modal").classList.remove("on")); }
    // the world chat: straight in
    const c = await room(A, "shashka"); await A.evaluate(() => document.querySelector('#brRoom [data-a="world"]').click()); await sleep(700);
    await B.evaluate(() => WorldChat.open()); ok(await until(() => B.evaluate(() => !!document.querySelector("#wLobList [data-w]")), 6000), "the room is in the world chat"); await toasts(A);
    await B.evaluate(() => document.querySelector("#wLobList [data-w]").click());
    ok(await until(async () => await seats(A) === 2 && await B.evaluate(() => BR.code) === c, 6000), "Join in the world chat goes straight in, nobody is asked");
    ok(await A.evaluate(() => !document.querySelector("#wReq .wrq")) && (await toasts(A)).some(t => /Bob joined/.test(t)), "...the host only gets the news"); await shot(A, "2_world");
    await A.evaluate(() => document.querySelector("#brRoom [data-a=kick]").click()); await sleep(250); await btn(A, "Remove"); await until(async () => !!(await modal(B)), 5000); await btn(B, "OK"); await toasts(B);
    await B.evaluate(() => WorldChat.open()); await sleep(900); await B.evaluate(() => document.querySelector("#wLobList [data-w]").click());
    ok(await until(async () => (await toasts(B)).some(t => /removed you/i.test(t)), 5000) && await seats(A) === 1, "a removed player's Join in the world chat is refused, with the reason");
    await B.evaluate(() => WorldChat.close()); await A.evaluate(() => { shLeaveOnline(); brClose(); }); await sleep(300);
    // 2v2
    await A.evaluate(() => { toMenu("mini"); tnOpen(); }); await sleep(400); await A.evaluate(() => { TN.busy = 0; document.querySelector('#tnRoom [data-a="create"]').click(); }); await until(() => A.evaluate(() => !!TN.R), 8000);
    const tc = await A.evaluate(() => TN.code); await B.evaluate(x => { toMenu("mini"); tnInvite(x); }, tc);
    ok(await until(() => A.evaluate(() => TN.R && TN.R.seats.filter(Boolean).length === 2), 12000), "2v2: Bob is in"); await sleep(300);
    const tk = await kicks(A); ok(tk.length === 1 && tk[0].top && (await kicks(B)).length === 0, "2v2: the ✕ is the host's only", tk); await shot(A, "2_team");
    await A.evaluate(() => document.querySelector("#tnRoom [data-a=kick]").click()); await sleep(250); await btn(A, "Remove");
    ok(await until(async () => /removed you/i.test(((await modal(B)) || {}).t || ""), 6000) && await A.evaluate(() => TN.R.seats.filter(Boolean).length === 1) && await B.evaluate(() => !TN.code), "2v2: Bob is out and told", await modal(B)); await btn(B, "OK");
    await A.evaluate(() => { try { Net.send({ t: "tleave" }); } catch (e) {} TN.R = null; TN.code = ""; tnClose(); }); await sleep(300);
    // the billiards lobby
    await A.evaluate(() => { toMenu("home"); lobbyCreate(null, [], { pub: true }); }); ok(await until(() => A.evaluate(() => !!(LB && LB.code && LB.players && LB.players.length)), 10000), "a billiards lobby");
    const lc = await A.evaluate(() => LB.code); await toasts(A); await B.evaluate(x => { toMenu("home"); lobbyJoin(x); }, lc);
    ok(await until(() => A.evaluate(() => LB.players.length === 2), 10000) && (await toasts(A)).some(t => /Bob joined/.test(t)), "lobby: Bob is in, the host is told"); await sleep(400);
    const lk = await kicks(A); ok(lk.length === 1 && lk[0].top && (await kicks(B)).length === 0, "lobby: the ✕ is the host's only", lk); await shot(A, "2_lobby");
    await A.evaluate(() => document.querySelector("#lbScr [data-kick]").click()); await sleep(250); await btn(A, "Remove");
    ok(await until(async () => /removed you/i.test(((await modal(B)) || {}).t || ""), 6000) && await A.evaluate(() => LB.players.length === 1) && await B.evaluate(() => !LB && !document.getElementById("lbScr").classList.contains("on")), "lobby: Bob is out and told", await modal(B)); await shot(B, "2_lobby_kicked");
  } catch (e) { fail++; console.log("EXCEPTION 2", e && e.stack || e); }
  for (const p of [A, B, C]) await p._ctx.close(); s.stop();
}
async function part3() {
  const s = await server(P0 + 2), app = () => {
    const A = window.__app = { share: [], ok: true, cfg: [] };
    window.Capacitor = { isNativePlatform: () => true, Plugins: { RbAds: { async init() { return { inited: true }; }, async ready() { return { inited: true, rewarded: false, interstitial: false, appOpen: false }; }, async banner() { return { shown: false }; } }, RbApp: { async share(x) { A.share.push(x); return A.ok ? { ok: true } : { ok: false, error: "none" }; }, async diag() { return { exits: ["2026-12-21 10:00 CRASH java.lang.IllegalStateException"], last: "at RbAdsPlugin" }; } } } };
    try { delete Navigator.prototype.share; } catch (e) {}
    const f = window.fetch; window.fetch = (u, ...a) => { if (/auth\/config/.test(String(u && u.url || u))) A.cfg.push(String(u && u.url || u)); return f(u, ...a); };
  };
  const A = await phone(s, "Ann", { pre: app }), B = await phone(s, "Bob");
  const back = p => p.evaluate(() => window.__rbBack());
  try {
    ok(await until(() => A.evaluate(() => __app.cfg.some(u => /[?&]app=2/.test(u))), 9000), "the app asks for its ads with ?app=2 (the plugin that does not close the app)", await A.evaluate(() => __app.cfg));
    const c = await room(A, "shashka"); await A.evaluate(() => document.querySelector('#brRoom [data-a="share"]').click()); await sleep(500);
    const sh = await A.evaluate(() => __app.share); ok(sh.length === 1 && (sh[0].text + sh[0].url).includes(c), "Invite opens the phone's 'send to' window with the room's link (it only copied the text before)", [sh, await modal(A)]);
    await A.evaluate(() => { __app.ok = false; window.__copied = ""; navigator.clipboard.writeText = t => { window.__copied = t; return Promise.resolve(); }; }); await toasts(A);
    await A.evaluate(x => navigator.share({ title: "t", text: "hello", url: "https://x.y/" + x }), c); await sleep(300);
    ok((await A.evaluate(() => window.__copied)).includes(c) && (await toasts(A)).some(t => /copied/i.test(t)), "no app to send with: the text is copied and that is said");
    ok(await B.evaluate(() => typeof rbApp === "function" && !rbApp()), "a browser has no app plugin (nothing changes there)");
    // Back
    await A.evaluate(() => { document.getElementById("modal").classList.remove("on"); __app.ok = true; });
    ok(await back(A) === "stay" && await A.evaluate(() => !document.getElementById("brRoom").classList.contains("on")), "Back in the room window closes it"); 
    await A.evaluate(() => { if (BR.code) { shLeaveOnline(); brClose(); } document.getElementById("modal").classList.remove("on"); });
    ok(await start(A, B, "shashka"), "a match");
    ok(await back(A) === "stay" && !!(await modal(A)) && await A.evaluate(() => document.getElementById("shScr").classList.contains("on")), "Back in a match asks (it used to close the whole app)", await modal(A)); await shot(A, "3_back");
    ok(await back(A) === "stay" && !(await modal(A)) && !(await V(A)).over, "Back again closes the question, the match runs on");
    await A.evaluate(() => { document.querySelector('#shScr [data-a="exit"]').click(); }); await sleep(250); await btn(A, "Exit|Leave"); await sleep(700); await A.evaluate(() => { document.getElementById("modal").classList.remove("on"); shClose(); brClose(); });
    for (const [open, id] of [["shStartLocal()", "shScr"], ["hkOpen({mode: 'bot', lv: 'easy', to: 3})", "hkScr"]]) {
      const r = await A.evaluate(o => { try { toMenu("mini"); (0, eval)(o); return ""; } catch (e) { return e.message; } }, open); await sleep(500);
      ok(!r, id + " opens", r);
      ok(await back(A) === "stay", id + ": Back stays in the game"); await sleep(250); await btn(A, "Exit|Leave|Yes"); await sleep(400); await A.evaluate(i => { document.getElementById("modal").classList.remove("on"); const e = document.getElementById(i); if (e && e.classList.contains("on")) (i === "shScr" ? shClose : hkClose)(); }, id);
    }
    await A.evaluate(() => { toMenu("shop"); }); await sleep(400); ok(await back(A) === "stay" && await until(() => A.evaluate(() => (document.querySelector(".screen.on") || {}).id === "home"), 3000), "Back in the shop goes home", await A.evaluate(() => (document.querySelector(".screen.on") || {}).id));
    ok(await back(A) === "stay" && await back(A) === "exit", "home: the first Back says 'once more', the second one leaves");
    // the app log
    await A.evaluate(() => { toMenu("settingsScr"); }); await sleep(500);
    for (let i = 0; i < 5; i++) await A.evaluate(() => { const l = document.getElementById("setBuild").parentNode; l.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); await sleep(400);
    ok(/App log/.test(((await modal(A)) || {}).t || "") && await A.evaluate(() => /IllegalStateException/.test(document.getElementById("modal").textContent)), "5 taps on the ID line of Settings: the app's notes of why it was closed", await modal(A)); await shot(A, "3_log");
  } catch (e) { fail++; console.log("EXCEPTION 3", e && e.stack || e); }
  for (const p of [A, B]) await p._ctx.close(); s.stop();
}
(async () => {
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  b = await chromium.launch();
  const parts = [part1, part2, part3].filter((f, i) => !PART || PART === String(i + 1)); await Promise.all(parts.map(f => f()));   // (each part has its own server and phones)
  ok(errs.length === 0, "no page errors", errs.slice(0, 6));
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} process.exit(fail ? 1 : 0);
})();
