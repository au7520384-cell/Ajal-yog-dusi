#!/usr/bin/env node
// Live: a watcher sees EVERY shot of both players, also after one of them was away while the other potted several balls:  node tools/test_live_count.js [hidden] [cut] [last] [hand]   (all: ~5 min; or each in its own terminal with its own TEST_PORT, ~1.5 min)
// B8_ROOT=<repo copy>; OLD_PAGE=<index.html of an older version>: the two PLAYERS have that version, only the watcher has the new one (the phones that have not been updated yet): what the watcher sees is checked.
// The owner (Dec 26, watching two players with one ball left each): "the balls change places again; one shoots when it is his turn, the other one does not".
// Cause: each phone counts the shots of the match itself (G.shotNo). A phone in the background (the tab is hidden, a call, the screen locked: no pictures, but the messages still come) or back after a lost connection got several
// shots of the opponent at once and kept only the last one (one place, G.pendingShot): its count stayed behind for the rest of the match. The watcher takes a shot with a lower number for an old one and dropped every shot of
// that player, only his final table came: the balls "changed places" and he "did not shoot". The other player dropped his tables and his time-outs too.
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), WANT = process.argv.slice(2), OLD = !!process.env.OLD_PAGE;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8lc-")), P = +process.env.TEST_PORT || 8399, base = `http://localhost:${P}`, errs = [];
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, MATCH_GRACE_MS: "40000" }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) { if (await fetch(base + "/api/health").then(r => r.ok).catch(() => 0)) break; await sleep(200); }
  if (OLD) {   // the same server behind a second port that gives the older page
    const http = require("http"), net = require("net"), page = fs.readFileSync(process.env.OLD_PAGE);
    const px = http.createServer((q, r) => { if (q.url === "/") { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return r.end(page); } q.pipe(http.request({ port: P, host: "localhost", path: q.url, method: q.method, headers: q.headers }, a => { r.writeHead(a.statusCode, a.headers); a.pipe(r); }).on("error", () => r.destroy())); });
    px.on("upgrade", (q, c, head) => { const u = net.connect(P, "localhost", () => { u.write(`${q.method} ${q.url} HTTP/1.1\r\n` + q.rawHeaders.map((h, i) => i % 2 ? h + "\r\n" : h + ": ").join("") + "\r\n"); u.write(head); u.pipe(c); c.pipe(u); }); for (const x of [u, c]) { x.on("error", () => { u.destroy(); c.destroy(); }); x.on("close", () => { u.destroy(); c.destroy(); }); } });
    px.listen(P + 100); px.unref();
  }
  const b = await chromium.launch();
  try {
    const mk = async name => {
      const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, locale: "en-US" }), p = await ctx.newPage();
      await ctx.route(/flagcdn|googleapis|gstatic/, r => r.abort());
      p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 160)));
      await p.addInitScript(n => {
        localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 5000000 }));
        const raf = window.requestAnimationFrame.bind(window), held = []; window.__hide = false;   // __hide: a hidden tab draws no picture (requestAnimationFrame stands still), its messages still come
        window.requestAnimationFrame = f => raf(t => window.__hide ? held.push(f) : f(t));
        window.__show = () => { window.__hide = false; for (const f of held.splice(0)) raf(f); };
      }, name);
      await p.goto((OLD && name !== "Watcher" ? `http://localhost:${P + 100}` : base) + "/", { waitUntil: "commit" });
      await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 }); await sleep(500);   // (a first visit of the built page fetches about 3300 files: 20 s alone, more with three pages at once)
     
      const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {});
      await p.evaluate(() => { window.__sh = []; const o = doShoot; doShoot = function (pw, rm) { const r = o.apply(this, arguments); if (game && game.net) __sh.push([game.net.spec ? game.shotBy : seatOf(game.shotBy), game.shotNo]); return r; };
        window.__jump = 0; const oa = applyState; applyState = function (m) { const G = game; if (G && G.net && !G.moving && !G.strike) m.balls.forEach((s, i) => { const q = G.balls[i]; if (q && (!!q.out !== !!s[2] || (!q.out && Math.hypot(q.x - s[0], q.y - s[1]) > 1))) __jump++; }); return oa.apply(this, arguments); }; });
      p._name = name; return p;
    };
    const [A, B, W] = await Promise.all(["Alice", "Bob", "Watcher"].map(mk)), all = [A, B, W];
    const snap = p => p.evaluate(() => { const G = game; return { cur: G.net.spec ? G.cur : seatOf(G.cur), moving: !!(G.moving || G.strike || G.pendingState || G.pendingShot || (G.specQ && G.specQ.length) || (G.rq && G.rq.length) || (G.replayQ && G.replayQ.length)), over: !!G.over, no: G.shotNo | 0, balls: G.balls.map(q => q.out ? null : [+q.x.toFixed(1), +q.y.toFixed(1)]) }; });
    const dist = (x, y) => { let m = 0; x.balls.forEach((q, i) => { const r = y.balls[i]; if (!q || !r) { if (!!q !== !!r) m = 999; return; } m = Math.max(m, Math.hypot(q[0] - r[0], q[1] - r[1])); }); return +m.toFixed(1); };
    const settle = async (ps, max = 20000) => { const t0 = Date.now(); let still = 0; while (Date.now() - t0 < max) { const s = await Promise.all(ps.map(snap)); still = s.some(x => x.moving) ? 0 : still + 1; if (still >= 3) return true; await sleep(150); } return false; };
    const start = async (watch = true) => {
      for (const p of all) await p.evaluate(() => { try { $("modal").classList.remove("on"); } catch (e) {} if (game && game.net && game.net.spec) leaveSpectate(); else if (game && game.net && !game.over) Net.send({ t: "resign" }); });
      await sleep(400); for (const p of all) await p.evaluate(() => { try { $("modal").classList.remove("on"); } catch (e) {} if (mode !== "menu") toMenu(); }); await sleep(500);
      await A.evaluate(() => playCity(CITIES[0])); await sleep(200); await B.evaluate(() => playCity(CITIES[0]));
      for (const p of [A, B]) await p.waitForFunction(() => game && game.net && !game.net.spec && !game.over && mode === "game" && !introOn(game), null, { timeout: 40000 });
      const room = await A.evaluate(() => game.net.room);
      if (watch) await join(room);
      return room;
    };
    const join = async room => { await W.evaluate(r => joinSpectate(r), room); await W.waitForFunction(r => game && game.net && game.net.spec && game.net.room === r && mode === "game", room, { timeout: 15000 }); };
    // the same table on every phone: the player of `seat` has easy balls at the corner pockets (solids), the other one his stripes in the middle
    const table = async (seat, ps = all) => { for (const p of ps) await p.evaluate(st => {
      const G = game, cs = G.pockets.filter(q => Math.abs(q.y - FH / 2) > FH * 0.3 && (q.x < FW * 0.2 || q.x > FW * 0.8)), at = { 1: [cs[0], 34], 2: [cs[1], 34], 3: [cs[2], 34], 4: [cs[3], 34] };
      G.isBreak = false; G.ballInHand = false; G.tray = [];
      for (const q of G.balls) { q.vx = q.vy = q.wx = q.wy = q.wz = 0; q.ox = q.oy = 0; q.out = ![0, 1, 2, 3, 4, 8, 9, 10].includes(q.n); if (q.n === 0) { q.x = FW * 0.5; q.y = FH * 0.5; }
        const a = at[q.n]; if (a) { const dx = FW / 2 - a[0].x, dy = FH / 2 - a[0].y, d = Math.hypot(dx, dy); q.x = a[0].x + dx / d * (a[1] + R); q.y = a[0].y + dy / d * (a[1] + R); } if (q.n === 8) { q.x = FW * 0.5; q.y = R * 1.3; } if (q.n === 9) { q.x = FW * 0.42; q.y = FH - R * 1.3; } if (q.n === 10) { q.x = FW * 0.58; q.y = FH - R * 1.3; } }
      const loc = G.net.spec ? st : localOf(st); G.groups[loc] = "solid"; G.groups[1 - loc] = "stripe"; if (groupOf(1) !== "solid") { G.groups[loc] = groupOf(1); G.groups[1 - loc] = groupOf(9); }
      if (G.cur !== loc) { G.cur = loc; nextTurn(true); }
    }, seat); };
    const pot = (p, n, pow = 0.34) => p.evaluate(([n, pow]) => { const G = game; if (!canControl()) return false; const c = G.balls[0], t = G.balls.find(q => q.n === n); if (!t || t.out) return false; const pk = G.pockets.slice().sort((x, y) => Math.hypot(x.x - t.x, x.y - t.y) - Math.hypot(y.x - t.x, y.y - t.y))[0], dx = pk.x - t.x, dy = pk.y - t.y, d = Math.hypot(dx, dy), gx = t.x - dx / d * 2 * R, gy = t.y - dy / d * 2 * R, cd = Math.atan2(dy, dx) + (dx * dy > 0 ? 0.5 : -0.5); c.x = gx - Math.cos(cd) * 200; c.y = gy - Math.sin(cd) * 200;   // (the cue ball is put down for a cut of 30 degrees, so it does not follow into the pocket: the shot carries its place to the other phones)
      G.spin = { x: 0, y: 0 }; G.elev = 0; G.angle = cd; requestShot(pow); return true; }, [n, pow]);
    const miss = p => p.evaluate(() => { const G = game; if (!canControl()) return false; const c = G.balls[0], t = G.balls.find(q => q.n === 8); G.spin = { x: 0, y: 0 }; G.elev = 0; G.angle = Math.atan2(t.y - c.y, t.x - c.x) + 0.5; requestShot(0.16); return true; });
    const clean = () => Promise.all(all.map(p => p.evaluate(() => { __sh.length = 0; __jump = 0; })));
    const run = async (name, away, back) => {
      if (WANT.length && !WANT.includes(name)) return;
      await start(); await table(0);
      const seatA = await A.evaluate(() => game.net.seat), O = seatA === 0 ? A : B, F = O === A ? B : A;   // O: seat 0 has the easy balls and shoots on; F: the phone that is away meanwhile
      await clean(); await away(F, O);
      let n = 0; for (const k of [1, 2, 3]) { if (await pot(O, k)) n++; await sleep(300); await settle([O]); await sleep(250); }
      const so = await snap(O); ok(n === 3 && so.cur === 0 && so.no === 3, `${name}: the player pots three balls in a row (the test's own table)`, { n, cur: so.cur, no: so.no, out: so.balls.slice(0, 5) });
      await back(F, O); await settle(all, 30000); await sleep(400);
      let s = await Promise.all(all.map(snap));
      if (!OLD) ok(s.every(x => x.no === 3), `${name}: every phone has counted the same number of shots`, { A: s[0].no, B: s[1].no, watcher: s[2].no });
      if (!OLD) ok(dist(s[0], s[1]) < 0.2 && dist(s[0], s[2]) < 0.2, `${name}: the three tables are the same when he is back`, { ab: dist(s[0], s[1]), aw: dist(s[0], s[2]) });
      // from now on both play: the watcher must see each shot of both
      for (const p of all) await p.evaluate(() => { __jump = 0; });
      const by = [0, 0];
      for (let k = 0; k < 5; k++) { s = await Promise.all([O, F].map(snap)); const p = s[0].cur === 0 ? O : F; if (await miss(p)) by[p === O ? 0 : 1]++; await sleep(300); await settle(all); await sleep(300); }
      s = await Promise.all(all.map(snap)); const wsh = await W.evaluate(() => __sh.slice()), seen = i => wsh.filter(x => x[0] === i).length, J = await W.evaluate(() => __jump);
      ok(by[0] >= 2 && by[1] >= 2, `${name}: both players shot again`, by);
      ok(seen(0) === n + by[0], `${name}: the watcher saw every shot of the other player`, { shot: n + by[0], seen: seen(0) });
      ok(seen(1) === by[1], `${name}: the watcher saw every shot of the player who was away`, { shot: by[1], seen: seen(1), all: wsh });
      ok(J === 0, `${name}: no ball changed its place without a shot on the watcher's screen`, J);
      ok(dist(s[0], s[1]) < 0.2 && dist(s[0], s[2]) < 0.2 && (OLD || (s[0].no === s[1].no && s[0].no === s[2].no)) && s[0].cur === s[1].cur && s[0].cur === s[2].cur, `${name}: tables, turn and count are the same at the end`, { ab: dist(s[0], s[1]), aw: dist(s[0], s[2]), no: s.map(x => x.no), cur: s.map(x => x.cur) });
    };
    await run("hidden", F => F.evaluate(() => { __hide = true; }), F => F.evaluate(() => __show()));
    await run("cut", async F => {   // the connection is really lost (checked) and the seat is taken again before anything is measured
      await F.context().setOffline(true); await F.evaluate(() => { window.__drop = 0; window.__dropT = setInterval(() => { if (!Net.open) __drop++; }, 100); document.dispatchEvent(new Event("visibilitychange")); });
      const cut = await F.waitForFunction(() => !Net.open, null, { timeout: 15000 }).then(() => true, () => false); ok(cut, "cut: the phone's connection is lost");
    }, async F => {
      await F.context().setOffline(false); const back = await F.waitForFunction(() => Net.open && !recov, null, { timeout: 30000 }).then(() => true, () => false); ok(back, "cut: the phone is back in the match", await F.evaluate(() => ({ open: Net.open, recov: !!recov, over: game && game.over }))); await sleep(800);
    });
    // "each had one ball left, one shoots when it is his turn, the other one does not": with one own ball left, and with the 8 alone, both phones can shoot, in both seats, and the watcher sees it
    if (!WANT.length || WANT.includes("last")) {
      const pots = [];
      for (const left of ["one", "eight"]) { await start(); await clean();
        for (const st of [0, 1]) {
          await table(st); for (const p of all) await p.evaluate(one => { for (const q of game.balls) q.out = !(q.n === 0 || q.n === 8 || (one && (q.n === 4 || q.n === 10))); }, left === "one"); await sleep(300);
          const seat0 = await A.evaluate(() => game.net.seat), p = seat0 === st ? A : B, can = await p.evaluate(() => canControl()), w0 = await W.evaluate(() => __sh.length), shot = await miss(p); await sleep(300); await settle(all); await sleep(300);
          const s = await Promise.all(all.map(snap)), w = await W.evaluate(i => __sh.slice(i), w0); pots.push([left, st, can, shot, w, dist(s[0], s[1]), dist(s[0], s[2])]);
        } }
      ok(pots.every(x => x[2] && x[3] && x[4].length === 1 && x[4][0][0] === x[1] && x[5] < 0.2 && x[6] < 0.2), "last: with one ball (or only the 8) left each player can shoot on his turn and the watcher sees it", pots);
    }
    // two fouls in a row: the cue ball the second player had carried to a spot and shot from must stay where it stopped. It used to slide back to that spot on the watcher's screen (G.cueTo was left from before the shot)
    // and stayed there while the next player did nothing.
    if (!WANT.length || WANT.includes("hand")) {
      await start(); await table(0); const O = await A.evaluate(() => game.net.seat) === 0 ? A : B, F = O === A ? B : A;
      await miss(O); await sleep(300); await settle(all); await sleep(500);
      const can = await F.evaluate(() => { const G = game, c = G.balls[0]; if (!canControl() || !G.ballInHand) return false; const s = freeSpot(FW * 0.3, FH * 0.3); c.x = s.x; c.y = s.y; return true; }); await sleep(900);
      const w1 = (await snap(W)).balls[0], f1 = (await snap(F)).balls[0]; ok(can && Math.hypot(w1[0] - f1[0], w1[1] - f1[1]) < 1, "hand: the watcher sees where the player puts the cue ball", { can, w1, f1 });
      await O.evaluate(() => { const o = Net.send; Net.send = m => m.t === "aim" ? undefined : o(m); });   // (the next player does nothing: no aims from him)
      await miss(F); await sleep(300); await settle(all); await sleep(900);
      const s = await Promise.all([F, O, W].map(snap)); ok(s[0].cur === s[2].cur && dist(s[0], s[1]) < 0.2 && dist(s[0], s[2]) < 0.2, "hand: after a second foul the cue ball stays where it stopped on the watcher's screen", { players: s[0].balls[0], other: s[1].balls[0], watcher: s[2].balls[0], cur: s.map(x => x.cur) });
    }
    ok(errs.length === 0, "no page errors", errs.slice(0, 4));
  } finally { await b.close(); srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
