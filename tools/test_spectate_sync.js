#!/usr/bin/env node
// A watcher of a live match stays on the players' table:  node tools/test_spectate_sync.js   (B8_ROOT=<repo copy>; ~3 min, 3 browsers + the game server)
// The owner (Dec 12, a screen recording of Live on Y8): "the player freezes, then the balls change places again" and "PLAYER WINS!" in the middle of a shot.
// Cause: a phone that comes back from the background (the app was hidden, an ad, the screen locked) sends the table it had before it froze (its own time-out: a `state` with FEWER shots than were played meanwhile).
// The players' phones drop it (turnClash), the watcher took it: the balls went back to the old places, the next shot was played on that wrong table and they jumped again.
//  1) normal play: after every shot the watcher's own replay ends exactly where the players' tables are (the state that follows moves no ball)
//  2) one player's page FREEZES on his turn (the debugger stops all its scripts: no aims, no clock), the other phone takes the turn, shoots; the frozen page wakes up and sends its old table:
//     the watcher does not move a ball for it, is told why the cue stood still (TIME'S UP! with the name), and the three tables stay the same to the end
//  3) a player closes the game: the watcher is told "<name> lost connection - waiting…", after the grace "<WINNER> WINS!" with "<name> left the match" under it, no other banner covers it, and he goes back to the Live list
//  4) a default name ("O'yinchi4321") is shown in the interface language ("Player4321") in all of these
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, "..");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8ss-")), P = +process.env.TEST_PORT || 8397, base = `http://localhost:${P}`, errs = [];
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, MATCH_GRACE_MS: "5000" }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch();
  try {
    const mk = async name => {
      const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, locale: "en-US" }), p = await ctx.newPage();
      p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 160)));
      await p.addInitScript(n => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 5000000 })); }, name);
      await p.goto(base + "/", { waitUntil: "commit" });
      await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 }); await sleep(800);
      const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(500); p._name = name; return p;
    };
    const A = await mk("Alice"), B = await mk("O'yinchi4321"), W = await mk("Watcher");
    await W.evaluate(() => {   // what the watcher does: every table he takes (how far it moves his balls), every banner / pill he shows
      window.__ev = []; const rec = (k, x) => __ev.push({ t: Math.round(performance.now()), k, ...x });
      const oa = applyState; applyState = function (m) { const G = game; let mx = 0; if (G && G.balls && !G.moving && !G.strike) m.balls.forEach((s, i) => { const q = G.balls[i]; if (!q) return; if (!!q.out !== !!s[2]) mx = Math.max(mx, 999); else if (!q.out) mx = Math.max(mx, Math.hypot(q.x - s[0], q.y - s[1])); }); rec("state", { mx: +mx.toFixed(1), no: m.no, from: m.from }); return oa.apply(this, arguments); };
      const ob = setBanner; setBanner = function (t, c, s) { rec("banner", { text: String(T(t)), sub: s ? String(T(s)) : "", shown: !(game && (game.demo || game.specDone)) }); return ob.apply(this, arguments); };
      const op = setPill; setPill = function (t, ms) { rec("pill", { text: String(T(t)) }); return op.apply(this, arguments); };
    });
    const snap = p => p._frozen ? Promise.resolve(null) : p.evaluate(() => { const G = game; return { cur: G.cur, moving: !!(G.moving || G.strike), over: !!G.over, no: G.shotNo | 0, room: G.net && G.net.room, balls: G.balls.map(q => q.out ? null : [+q.x.toFixed(1), +q.y.toFixed(1)]) }; });
    const dist = (x, y) => { let m = 0; x.balls.forEach((q, i) => { const r = y.balls[i]; if (!q || !r) { if (!!q !== !!r) m = 999; return; } m = Math.max(m, Math.hypot(q[0] - r[0], q[1] - r[1])); }); return +m.toFixed(1); };
    const turnOf = async () => ((await snap(A)).cur === 0 ? A : B);
    const shoot = p => p.evaluate(() => { const G = game; if (!canControl()) return false; const t = legalTargets(0)[0] || G.balls.find(q => !q.out && q.n); const c = G.balls[0]; G.angle = Math.atan2(t.y - c.y, t.x - c.x) + (Math.random() - 0.5) * 0.04; requestShot(G.isBreak ? 0.7 : 0.3 + Math.random() * 0.3); return true; });
    const settle = async ps => { for (let i = 0; i < 240; i++) { const s = await Promise.all(ps.map(snap)); if (!s.some(x => x && x.moving)) { await sleep(900); return; } await sleep(150); } };
    const evs = () => W.evaluate(() => __ev.splice(0));
    let room = null;
    const live = async () => { const s = await Promise.all([A, B].map(p => p.evaluate(() => mode === "game" && !!game && !game.over && game.net && game.net.room))); return s[0] && s[0] === room && s[1] === room; };
    const start = async () => {   // a new match of the two players, the third one watching it
      if (room) {   // (the last match is over: everybody back to the menu)
        await sleep(2500);
        for (const p of [A, B, W]) await p.evaluate(() => { try { $("modal").classList.remove("on"); } catch (e) {} if (game && game.net && game.net.spec) leaveSpectate(); else if (mode !== "menu") toMenu(); });
        await sleep(2500);
      }
      await A.evaluate(() => playCity(CITIES[0])); await sleep(300); await B.evaluate(() => playCity(CITIES[0]));
      for (const p of [A, B]) await p.waitForFunction(() => game && game.net && !game.net.spec && !game.over && mode === "game" && !introOn(game), null, { timeout: 60000 });
      room = await A.evaluate(() => game.net.room);
      await W.evaluate(r => joinSpectate(r), room);
      await W.waitForFunction(r => game && game.net && game.net.spec && game.net.room === r && mode === "game", room, { timeout: 20000 });
      await evs();
    };
    // a match can end by itself (a random shot pots the 8): the part is played again in a new match (at most 4 times)
    const tries = async (name, fn) => { for (let i = 0; i < 4; i++) { if (!room || !(await live())) await start(); const r = await fn(); if (r !== "ended") return r; console.log(`  (${name}: the match ended by itself, again)`); } ok(false, name + ": the match always ended by itself"); return null; };
    // ---- 1) normal play
    await tries("normal play", async () => {
      for (let k = 0; k < 4; k++) { const p = await turnOf(); await shoot(p); await sleep(300); await settle([A, B, W]); if (!(await live())) return "ended"; }
      const moved = (await evs()).filter(e => e.k === "state" && e.mx > 1);
      const [a1, b1, w1] = await Promise.all([A, B, W].map(snap));
      ok(!moved.length, "normal play: the watcher's replay of every shot ends where the players' tables are (no state moves a ball)", moved);
      ok(dist(a1, b1) === 0 && dist(a1, w1) === 0 && a1.no === 4 && w1.no === 4, "the three tables are the same after 4 shots", { ab: dist(a1, b1), aw: dist(a1, w1), no: [a1.no, b1.no, w1.no] });
    });
    // ---- 2) a page freezes on its turn
    await tries("frozen page", async () => {
      for (let k = 0; k < 2; k++) { const p = await turnOf(); await shoot(p); await sleep(300); await settle([A, B, W]); if (!(await live())) return "ended"; }
      await evs();
      const F = await turnOf(), O = F === A ? B : A, fName = await W.evaluate(i => pname(game.players[i].name), await F.evaluate(() => game.net.seat));   // (whoever asked for the match first sits in seat 0: not always A)
      for (const p of [F, O]) await p.evaluate(() => { game.turnLimit = 4; game.turnStart = performance.now(); });   // (a short clock: the frozen page's own time-out fires as soon as it wakes up, the other phone takes the turn after 4 + 8 s)
      const cdp = await F.context().newCDPSession(F); await cdp.send("Debugger.enable"); await cdp.send("Debugger.pause"); F._frozen = true;
      let took = false; for (let i = 0; i < 80 && !took; i++) { const o = await snap(O); took = o.cur === 0 && !o.moving; if (!took) await sleep(400); }
      ok(took, "the other phone takes the turn of the frozen one");
      await shoot(O); await sleep(300); await settle([O, W]);
      await cdp.send("Debugger.resume"); F._frozen = false; await sleep(5000);
      if (!(await live())) return "ended";
      for (let k = 0; k < 4; k++) { const p = await turnOf(); if (!(await shoot(p))) { await sleep(1500); continue; } await sleep(300); await settle([A, B, W]); if (!(await live())) return "ended"; }
      await sleep(1500);
      const e2 = await evs(), jumps = e2.filter(e => e.k === "state" && e.mx > 1), tu = e2.find(e => e.k === "banner" && e.text === "TIME'S UP!");
      const [a2, b2, w2] = await Promise.all([A, B, W].map(snap));
      ok(!jumps.length, "the frozen page wakes up with its old table: the watcher moves no ball for it, and none jumps after the next shots", jumps);
      ok(tu && tu.sub === fName, "the watcher is told why the cue stood still: TIME'S UP! with the name of the frozen player", { tu, fName });
      ok(dist(a2, b2) === 0 && dist(a2, w2) === 0 && a2.no === w2.no, "the three tables are the same at the end", { ab: dist(a2, b2), aw: dist(a2, w2), no: [a2.no, b2.no, w2.no] });
    });
    // ---- 3) a player closes the game
    await settle([A, B, W]);
    if (!(await live())) await start();
    await W.evaluate(() => { __ev.length = 0; });
    await B.context().close();
    const pill = await W.waitForFunction(() => __ev.find(e => e.k === "pill" && /lost connection/.test(e.text)), null, { timeout: 15000 }).then(h => h.jsonValue(), () => null);
    ok(pill && pill.text === "Player4321 lost connection — waiting…", "the watcher is told the player's connection dropped (his default name in English)", pill);
    const end = await W.waitForFunction(() => __ev.find(e => e.k === "banner" && /WINS/.test(e.text)), null, { timeout: 20000 }).then(h => h.jsonValue(), () => null);
    ok(end && end.text === "ALICE WINS!" && end.sub === "Player4321 left the match", "after the grace: ALICE WINS! with 'Player4321 left the match' under it", end);
    await sleep(1200);
    const after = await W.evaluate(() => ({ banner: game && game.banner ? [String(game.banner.text), String(game.banner.sub || "")] : null, later: __ev.filter(e => e.k === "banner" && !/WINS/.test(e.text) && e.shown) }));
    ok(after.banner && after.banner[0] === "ALICE WINS!" && !after.later.length, "no other banner covers the result (a shot still rolling here used to put 'PLAYER: SOLIDS' over it)", after);
    const left = await W.waitForFunction(() => mode === "menu", null, { timeout: 12000 }).then(() => true, () => false);
    ok(left, "the watcher goes back to the Live list after the result");
    ok(errs.length === 0, "no page errors", errs.slice(0, 4));
  } finally { await b.close(); srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
