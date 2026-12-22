#!/usr/bin/env node
// A voice call that is closed WHILE IT IS BEING MADE never leaves two players deaf to each other:  node tools/test_voice_stuck.js   (B8_ROOT=<repo copy>, TEST_PORT; about 1 minute)
// Dec 22: in test_lobby_8 (8 phones, a busy computer) one pair of the 28 never connected, in ten minutes of retries. A browser NEVER answers createOffer / setLocalDescription of a call that is closed
// meanwhile, so the "an offer is being made" flag (busy / negotiating) stayed on for good and no later try could start. It happens when the other phone (re)starts its voice, or hangs up and comes back,
// in the moment this phone makes its offer (the slower the phone, the longer that moment). All four voices had it: billiards 1 vs 1, the watchers (Cast), the lobby's room, the rooms of the other games.
// Here the moment is hit exactly: right after the page calls createOffer, it gets the message the server relays in that case.
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, "..");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log("ok:", m); } else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8vs-")), P = +process.env.TEST_PORT || 8747, base = `http://localhost:${P}`, errs = [];
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  const mk = async name => {
    const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, locale: "en-US", permissions: ["microphone"] }), p = await ctx.newPage(); p._ctx = ctx;
    p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 200)));
    await p.addInitScript(n => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 5000000 })); }, name);
    await p.goto(base + "/", { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 }); await sleep(600);
    const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(400);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on");
      window.__hits = 0;
      window.__atOffer = (oneWay, fn) => {   // once: right after the page has asked the browser for an offer (oneWay: the call to a watcher), fn runs
        const R = RTCPeerConnection.prototype, o = R.createOffer;
        R.createOffer = function (...a) { const pr = o.apply(this, a), t = this.getTransceivers()[0]; if ((!!t && t.direction === "sendonly") === oneWay) { R.createOffer = o; window.__hits++; fn(); } return pr; }; };
      Net.ensure().then(() => Net.connect()); });
    return p;
  };
  const until = async (fn, to = 20000, step = 300) => { const t0 = Date.now(); while (Date.now() - t0 < to) { if (await fn()) return true; await sleep(step); } return false; };
  const hits = p => p.evaluate(() => { const h = window.__hits; window.__hits = 0; return h; });
  try {
    const [A, B, W] = await Promise.all(["Alice", "Bob", "Wendy"].map(mk));
    // ------------------------------------------------------------------ 1) billiards 1 vs 1: the other player hangs up and comes back in that moment
    await Promise.all([A, B].map(p => p.evaluate(() => playCity(CITIES[0]))));
    await Promise.all([A, B].map(p => p.waitForFunction(() => { const G = typeof game !== "undefined" ? game : null; return G && G.net && !G.net.spec && !G.over && mode === "game"; }, null, { timeout: 70000 })));
    const caller = await A.evaluate(() => game.net.seat) === 0 ? A : B, other = caller === A ? B : A, room = await A.evaluate(() => game.net.room);
    await caller.evaluate(() => window.__atOffer(false, () => { Voice.onSignal({ k: "bye" }); Voice.onSignal({ k: "ready" }); }));
    for (const p of [other, caller]) await p.evaluate(() => { if (!Voice.state().on) document.getElementById("gVoice").click(); });
    const v1 = () => Promise.all([A, B].map(p => p.evaluate(() => Voice.state().pcs)));
    ok(await until(async () => (await v1()).every(s => s === "connected"), 25000), "billiards 1 vs 1: the two hear each other", await v1());
    ok(await hits(caller) === 1, "... and the moment was hit");
    // ------------------------------------------------------------------ 2) a watcher asks again in that moment
    await caller.evaluate(() => window.__atOffer(true, () => { const s = Cast.state(); Cast.onSignal({ room: s.play.slice(2), from: s.subs[0].cid, k: "hello" }); }));
    await W.evaluate(r => joinSpectate(r), room);
    const seat = await caller.evaluate(() => game.net.seat), v2 = () => W.evaluate(() => Cast.state());
    ok(await until(async () => (await v2()).heard.some(h => h.seat === seat && h.pcs === "connected"), 30000), "a watcher hears the player", [await v2(), await caller.evaluate(() => Cast.state())]);
    ok(await hits(caller) === 1, "... and the moment was hit");
    await Promise.all([A, B, W].map(p => p._ctx.close()));

    // ------------------------------------------------------------------ 3) the lobby's voice room: the other phone starts its voice again in that moment
    const [C, D] = await Promise.all(["Carl", "Dora"].map(mk));
    await C.evaluate(() => lobbyCreate(CITIES[0].id, [])); await C.waitForFunction(() => LB && !LB.pending && LB.code, null, { timeout: 60000 });
    const code = await C.evaluate(() => LB.code);
    await D.evaluate(c => lobbyJoin(c), code); await D.waitForFunction(() => LB && !LB.pending && LB.players.length === 2, null, { timeout: 60000 }); await until(() => C.evaluate(() => LB.players.length === 2), 8000);
    const ids = await Promise.all([C, D].map(p => p.evaluate(() => String(lbMe())))), first = ids[0] < ids[1] ? C : D, uid = first === C ? ids[1] : ids[0];
    await first.evaluate(u => window.__atOffer(false, () => LobbyVoice.onSignal({ from: u, k: "hello", d: { m: false, r: 1 } })), uid);
    for (const p of [C, D]) await p.evaluate(() => document.getElementById("lbVoice").click());
    const v3 = () => Promise.all([C, D].map(p => p.evaluate(() => Object.values(LobbyVoice.state().peers).map(x => x.pc))));
    ok(await until(async () => (await v3()).every(s => s.length === 1 && s[0] === "connected"), 25000), "the lobby's voice room: the two hear each other", await v3());
    ok(await hits(first) === 1, "... and the moment was hit");
    await Promise.all([C, D].map(p => p.evaluate(() => { try { lbDrop(); } catch (e) {} toMenu("mini"); }))); await sleep(800);

    // ------------------------------------------------------------------ 4) the room of a board game (checkers; chess, Mafia, hockey, Ludo and 2v2 use the same voice)
    await C.evaluate(() => shRoomOpen("shashka")); await sleep(600);
    await C.evaluate(() => document.querySelector('#brRoom [data-a="create"]').click());
    await until(() => C.evaluate(() => /^[A-Z2-9]{4}$/.test((document.querySelector("#brRoom .tn-codev") || {}).textContent || "")), 8000);
    const bc = await C.evaluate(() => document.querySelector("#brRoom .tn-codev").textContent);
    await D.evaluate(() => shRoomOpen("shashka")); await sleep(500);
    await D.evaluate(c => { document.querySelector("#brRoom .tn-code").value = c; document.querySelector('#brRoom [data-a="join"]').click(); }, bc);
    ok(await until(async () => (await Promise.all([C, D].map(p => p.evaluate(() => !!(BR.R && BR.R.seats.filter(Boolean).length === 2))))).every(Boolean), 10000), "both are in the checkers room");
    const id2 = await Promise.all([C, D].map(p => p.evaluate(() => String(brMy())))), f2 = id2[0] < id2[1] ? C : D, u2 = f2 === C ? id2[1] : id2[0];
    await f2.evaluate(u => window.__atOffer(false, () => RV.onSignal({ from: u, k: "hello", d: { m: false, r: 1 } })), u2);
    for (const p of [C, D]) await p.evaluate(() => { if (!RV.state().want) RV.start(); });
    const v4 = () => Promise.all([C, D].map(p => p.evaluate(() => RV.state().peers.map(x => x.live))));
    ok(await until(async () => (await v4()).every(s => s.length === 1 && s[0]), 25000), "the checkers room: the two hear each other", await v4());
    ok(await hits(f2) === 1, "... and the moment was hit");
    ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  } finally { await b.close(); srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
