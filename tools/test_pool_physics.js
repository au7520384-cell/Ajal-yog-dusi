#!/usr/bin/env node
// Do the balls obey the laws of physics?  node tools/test_pool_physics.js   (about 40 s; B8_ROOT=<repo copy>)
// The owner (Dec 24): "make sure that the balls falling into the pockets, touching the cushions, everything works by the laws of physics and mathematics".
//  - a hit of two balls keeps the momentum, never makes energy, and sends the ball that is hit along the line of the centres (the guide line), whatever the speed: a hit used to be noticed too late, and a hard thin cut left up to 13 degrees beside that line
//  - the 90 degree rule (cue ball without spin) and the 30 degree rule (rolling cue ball); a struck ball slides, then rolls at 5/7 of its speed, after the time and the way that friction gives; a rolling ball slows down evenly
//  - a cushion never makes energy, treats left / right / top / bottom alike; no ball leaves through a cushion, no ball passes through another; a ball falls only when its centre is over the hole, and once
//  - the same shot ends in the same place at 60, 90, 120 and 144 pictures a second; the old way of reckoning (G.pv = 1: matches with older versions, and the break) still gives the old numbers
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, "..");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; if (process.env.VERBOSE) console.log("ok  ", m, x !== undefined ? JSON.stringify(x) : ""); } else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, q.url.split("?")[0] === "/" ? "index.html" : decodeURIComponent(q.url.split("?")[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch(), errs = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, locale: "en-US" })).newPage(); p.on("pageerror", e => errs.push(e.message.slice(0, 200)));
    await p.addInitScript(() => { localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "A", tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 5000 })); });
    await p.route(u => !/localhost/.test(String(u)), r => r.abort());
    await p.goto(`http://localhost:${srv.address().port}/index.html`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(800);
    await p.evaluate(() => {
      window.D = 180 / Math.PI; window.ball = (n, x, y, vx = 0, vy = 0, roll = true) => ({ n, x, y, vx, vy, wx: roll ? -vy / R : 0, wy: roll ? vx / R : 0, wz: 0, z: 0, vz: 0, out: false, p: [0, 0, 1], q: [1, 0, 0] });
      window.tab = (balls, o) => ({ balls, pockets: POCKETS, demo: true, shot: { firstHit: null, potted: [], rails: 0 }, sinking: [], tray: [], sparks: [], type: "ai", simSeed: 1, players: [], cur: 0, ...o });
      window.en = b => b.out ? 0 : .5 * (b.vx * b.vx + b.vy * b.vy) + .2 * R * R * (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz);
      window.dif = (a, b) => { let d = (a - b) % 360; return d > 180 ? d - 360 : d < -180 ? d + 360 : d; };
    });
    // ---- 1. two balls
    const hit = await p.evaluate(() => {
      const rd = seededRandom(11), r = { mom: 0, up: 0, head: 0 };
      for (let i = 0; i < 4000; i++) { const an = rd() * 6.283, a = ball(1, 0, 0, (rd() - .5) * 80, (rd() - .5) * 80, false), b = ball(2, Math.cos(an) * 2 * R, Math.sin(an) * 2 * R, (rd() - .5) * 80, (rd() - .5) * 80, false); for (const x of [a, b]) { x.wx = (rd() - .5) * 4; x.wy = (rd() - .5) * 4; x.wz = (rd() - .5) * 4; }
        const px = a.vx + b.vx, py = a.vy + b.vy, e = en(a) + en(b); collideBalls(a, b, Math.cos(an), Math.sin(an)); r.mom = Math.max(r.mom, Math.hypot(a.vx + b.vx - px, a.vy + b.vy - py)); r.up = Math.max(r.up, en(a) + en(b) - e); }
      const a = ball(1, 0, 0, 20, 0, false), b = ball(2, 2 * R, 0); collideBalls(a, b, 1, 0); r.head = [a.vx, b.vx]; return r;
    });
    ok(hit.mom < 1e-9, "a hit of two balls keeps the momentum", hit.mom); ok(hit.up < 1e-9, "... and never makes energy", hit.up); ok(Math.abs(hit.head[1] - 19.5) < 1e-9 && Math.abs(hit.head[0] - 0.5) < 1e-9, "a full hit passes the speed on (97.5 %)", hit.head);
    // ---- 2. the ball that is hit leaves along the line of the centres (what the guide line shows); friction between the balls (0.06) may throw it at most atan 0.06 = 3.4 degrees
    const cut = await p.evaluate(() => {
      const out = []; for (const v of [6, 15, 30, 45, 60]) for (const c of [0, 15, 30, 45, 60, 75]) { let mx = 0, e = 0; for (let k = 0; k < 9; k++) {
        const s = Math.sin(c / D) * 2 * R, a = ball(0, 200, 250 + s, v, 0, false), b = ball(1, 300 + k * v / 72 + k * .37, 250), G = tab([a, b], { pv: 2 }); let u = v; for (let i = 0; i < 120 && !b.vx; i++) { u = Math.hypot(a.vx, a.vy); physicsFrame(G); }   // (u: how fast the cue ball arrives, the cloth has slowed it down)
        const want = Math.atan2(-s, Math.sqrt(4 * R * R - s * s)) * D; mx = Math.max(mx, Math.abs(dif(Math.atan2(b.vy, b.vx) * D, want))); e = Math.max(e, Math.abs(Math.hypot(b.vx, b.vy) - .975 * u * Math.cos(c / D))); } out.push([v, c, +mx.toFixed(2), +e.toFixed(2)]); } return out; });
    ok(cut.every(c => c[2] <= 3.5), "the ball that is hit leaves along the guide line (throw 3.4 degrees at most) at every speed and cut", cut.filter(c => c[2] > 3.5)); ok(cut.every(c => c[3] < .55), "... with the speed the law gives (0.975 v cos a; the cloth takes up to 0.25 u from each ball in the step of the hit)", cut.filter(c => c[3] >= .55));
    // ---- 3. the 90 and the 30 degree rule
    const rule = await p.evaluate(() => { const go = (c, roll, f) => { const s = Math.sin(c / D) * 2 * R, a = ball(0, 200, 250 + s, 25, 0, roll), b = ball(1, 260, 250), G = tab([a, b], { pv: 2, pockets: null }); for (let i = 0; i < 60 && !b.vx; i++) physicsFrame(G); const at = [a.vx, a.vy]; for (let i = 0; i < f; i++) physicsFrame(G); return { a: Math.atan2(f ? a.vy : at[1], f ? a.vx : at[0]) * D, b: Math.atan2(b.vy, b.vx) * D }; };
      return { stun: [20, 30, 45, 60].map(c => { const r = go(c, false, 0); return +Math.abs(dif(r.a, r.b)).toFixed(1); }), roll: [15, 25, 30, 35, 45].map(c => +Math.abs(go(c, true, 25).a).toFixed(1)) }; });
    ok(rule.stun.every(a => a > 82 && a <= 91), "cue ball without spin: the two balls part at a right angle", rule.stun); ok(rule.roll.slice(1, 4).every(a => a > 27 && a < 37), "rolling cue ball, about half a ball: it turns by about 30 degrees", rule.roll);
    // ---- 4. sliding, rolling
    const slide = await p.evaluate(() => { const r = {}; for (const v0 of [10, 25, 40]) { const b = ball(0, 500, 20, 0, v0, false), G = tab([b], { pockets: null }); let t = 0; const y0 = b.y, g = MU_S * GU; while (Math.abs(b.vy - -R * b.wx) > 1e-6 && t < 400) { b.y = 0 + b.y; if (b.y > 400) { G.off = (G.off || 0) + b.y - 100; b.y = 100; } physicsFrame(G); t++; } r[v0] = { v: b.vy / v0, t, wantT: 2 * v0 / 7 / g, way: b.y + (G.off || 0) - y0, wantWay: 12 * v0 * v0 / 49 / g }; }
      const b = ball(0, 500, 100, 0, 9.5), G = tab([b], { pockets: null }), v = []; for (let i = 0; i < 40; i++) { v.push(b.vy); physicsFrame(G); if (b.y > 380) b.y = 100; } r.dec = [Math.min(...v.slice(1).map((x, i) => v[i] - x)), Math.max(...v.slice(1).map((x, i) => v[i] - x)), MU_R * GU]; return r; });
    for (const v0 of [10, 25, 40]) { const s = slide[v0]; ok(Math.abs(s.v - 5 / 7) < .012 && Math.abs(s.t - s.wantT) <= 1.5 && Math.abs(s.way / s.wantWay - 1) < .06, `a struck ball (${v0}) slides, then rolls at 5/7 of its speed, after the time and way of the law`, s); }
    ok(Math.abs(slide.dec[0] - slide.dec[2]) < 1e-9 && Math.abs(slide.dec[1] - slide.dec[2]) < 1e-9, "a rolling ball slows down evenly (0.014 g)", slide.dec);
    // ---- 5. cushions
    const rail = await p.evaluate(() => { const go = (side, inc, v) => { const a = inc / D, n = [[0, 1], [0, -1], [1, 0], [-1, 0]][side], t = [n[1], -n[0]], c = [[300, R + 60], [300, FH - R - 60], [R + 60, 250], [FW - R - 60, 250]][side], b = ball(1, c[0], c[1], -n[0] * v * Math.cos(a) + t[0] * v * Math.sin(a), -n[1] * v * Math.cos(a) + t[1] * v * Math.sin(a)), G = tab([b], { pv: 2 }), e = en(b); for (let i = 0; i < 60; i++) { physicsFrame(G); if (b.vx * n[0] + b.vy * n[1] > 0) break; } return { out: Math.atan2(Math.abs(b.vx * t[0] + b.vy * t[1]), b.vx * n[0] + b.vy * n[1]) * D, k: Math.hypot(b.vx, b.vy) / v, e: en(b) / e }; };
      const r = { same: 0, e: 0, tab: [] }; for (const v of [8, 25, 60]) for (const inc of [0, 20, 45, 64]) { const q = [0, 1, 2, 3].map(s => go(s, inc, v)); r.same = Math.max(r.same, Math.max(...q.map(x => x.out)) - Math.min(...q.map(x => x.out))); r.e = Math.max(r.e, ...q.map(x => x.e)); r.tab.push([v, inc, +q[0].out.toFixed(1), +q[0].k.toFixed(2)]); } return r; });
    ok(rail.e < 1, "a cushion never makes energy", rail.e); ok(rail.same < 1.2, "all four cushions throw the ball back alike", rail.same); ok(rail.tab.every(x => Math.abs(x[2] - x[1]) < 12 && x[3] > .55 && x[3] < .95), "... at about the angle it came in, with 55-95 % of its speed", rail.tab);
    // ---- 6. whole shots: nothing through a cushion or another ball, a ball falls only over the hole, once; nothing makes energy
    const shots = await p.evaluate(() => {
      const r = { n: 0, deep: 0, out: [], notOver: [], twice: 0, up: 0, pots: 0, nan: 0, never: 0, rest: 9 }, op = onPot, ah = ballHits; let G = null;
      onPot = (g, b, h) => { if (g === G) { r.pots++; const d = Math.hypot(b.x - h.hx, b.y - h.hy); if (d > h.hr + .01 && b.x > 0 && b.x < FW && b.y > 0 && b.y < FH) r.notOver.push([+b.x.toFixed(1), +b.y.toFixed(1), +(d - h.hr).toFixed(2)]); if (g.shot.potted.includes(b.n)) r.twice++; } return op(g, b, h); };
      ballHits = (g, balls) => { ah(g, balls); if (g !== G) return; for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) { const a = balls[i], b = balls[j]; if (a.out || b.out) continue; const dz = (a.z || 0) - (b.z || 0), q = 4 * R * R - dz * dz; if (q > 0) r.deep = Math.max(r.deep, Math.sqrt(q) - Math.hypot(a.x - b.x, a.y - b.y)); } };
      for (let s = 1; s <= 220; s++) { const rd = seededRandom(s * 7919), balls = []; for (let n = 0; n < 9; n++) { let b; do b = ball(n, 30 + rd() * (FW - 60), 30 + rd() * (FH - 60)); while (balls.some(o => Math.hypot(o.x - b.x, o.y - b.y) < 2 * R + 1)); balls.push(b); }
        const a = rd() * 6.283, v = 15 + rd() * 55; Object.assign(balls[0], { vx: Math.cos(a) * v, vy: Math.sin(a) * v }); applyStrike(balls[0], rd() - .5, rd() - .5, .7, 0); G = tab(balls, { pv: 2, simSeed: s }); let E = 1e9, f = 0;
        for (; f < 1500; f++) { physicsFrame(G); let e = 0, air = false; for (const b of balls) { if (!(isFinite(b.x) && isFinite(b.y))) r.nan++; e += en(b); if (!b.out && b.z) air = true; if (!b.out && !(b.z > 0) && !holeAt(POCKETS, b, 14) && (b.x < R - 1 || b.x > FW - R + 1 || b.y < R - 1 || b.y > FH - R + 1) && !JAW_TIPS.some(t => Math.hypot(b.x - t[0], b.y - t[1]) < R + t[2] + 26)) r.out.push([s, f, b.n, +b.x.toFixed(1), +b.y.toFixed(1)]); } if (!air && e > E * 1.0005 + .3) r.up++; E = air ? 1e9 : e; if (!anyMoving(balls)) break; }
        if (f >= 1500) r.never++; r.n++; for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) if (!balls[i].out && !balls[j].out) r.rest = Math.min(r.rest, Math.hypot(balls[i].x - balls[j].x, balls[i].y - balls[j].y) - 2 * R); }
      onPot = op; ballHits = ah; r.out = r.out.slice(0, 5); return r; });
    ok(shots.nan === 0 && shots.never === 0 && shots.n === 220 && shots.pots > 40, `${shots.n} random shots (${shots.pots} balls fell): every one comes to rest`, shots);
    ok(shots.deep < .02, "no ball ever sinks into another", shots.deep); ok(shots.out.length === 0, "no ball leaves through a cushion", shots.out); ok(shots.notOver.length === 0 && shots.twice === 0, "a ball falls only when its centre is over the hole, and once", shots.notOver.slice(0, 5)); ok(shots.up === 0, "nothing makes energy on the way", shots.up); ok(shots.rest > -.001, "at rest no two balls lie in each other", shots.rest);
    // ---- 7. a cue ball that must hit a ball does not pass through it, however fast
    const thru = await p.evaluate(() => { let miss = 0; for (let k = 0; k < 400; k++) { const v = 20 + k % 80, off = (k * 37 % 61 - 30) / 30 * (2 * R - .6), a = ball(0, 200 + k % 13, 250 + off, v, 0), b = ball(1, 420, 250), G = tab([a, b], { pv: 2, pockets: null }); for (let i = 0; i < 40; i++) { physicsFrame(G); if (b.vx || b.vy) break; } if (!b.vx && !b.vy) miss++; } return miss; });
    ok(thru === 0, "a ball never flies through another one (20-100 u a step, grazing hits too)", thru);
    // ---- 8. the picture's rate does not change the shot, and the break and the old reckoning are untouched
    const rate = await p.evaluate(async () => { const raf = window.requestAnimationFrame; window.requestAnimationFrame = f => f === frame ? 0 : raf.call(window, f); await new Promise(r => setTimeout(r, 200)); const res = {};
      for (const hz of [60, 90, 120, 144]) { startMatch("practice", CITIES[0]); const G = game; G.intro = null; G.balls = rack(5); G.balls[0].y = 230; G.isBreak = false; G.simSeed0 = 9; G.shotNo = 0; G.ballInHand = false; G.moving = false; G.angle = Math.atan2(250 - 230, 470); G.spin = { x: .2, y: -.3 }; let t = 1e7; for (let i = 0; i < 8; i++) { t += 1000 / hz; frame(t); } G.strike = { t: 0, power: .8 }; let n = 0; while ((G.strike || G.moving) && n++ < 144 * 15) { t += 1000 / hz; frame(t); } res[hz] = G.balls.map(b => b.x.toFixed(9) + "," + b.y.toFixed(9) + (b.out ? "x" : "")).join(" "); res["pv" + hz] = G.pv; }
      return res; });
    ok(rate[60] === rate[90] && rate[60] === rate[120] && rate[60] === rate[144], "the same shot ends in the same place at 60, 90, 120 and 144 pictures a second"); ok(rate.pv60 === 2, "a shot of an offline table is played with the exact reckoning", rate.pv60);
    const old = await p.evaluate(() => { const run = (balls, pv) => { const G = tab(balls, { pv, simSeed: 7 }); for (let f = 0; f < 1500; f++) { physicsFrame(G); if (!anyMoving(balls)) break; } return balls.map(b => b.out ? "x" : b.x.toFixed(2) + "," + b.y.toFixed(2)).join(" "); };
      const a = [ball(0, 200, 262, 30, 0, false), ball(1, 420, 250), ball(2, 700, 120)], c = [ball(0, 300, 400, 14, -22), ball(3, 380, 290)]; return { a: run(a, 1), c: run(c, 1), brk: physOf({ isBreak: true }), off: physOf({}), net: physOf({ net: {} }), net2: physOf({ net: { pv: 2 } }), team: physOf({ tnet: { seat: 0, seats: [{ uid: 1 }, { uid: 2 }, null, { uid: 4, gone: true }] } }), team2: physOf({ tnet: { seat: 0, pv: [, true], seats: [{ uid: 1 }, { uid: 2 }, null, { uid: 4, gone: true }] } }) }; });
    if (process.env.PRINT) console.log(JSON.stringify(old));
    ok(old.a === "716.94,33.30 74.13,265.57 353.55,110.81" && old.c === "343.58,314.07 45.89,100.61", "the old reckoning (pv 1) gives the numbers of the older versions", [old.a, old.c]);
    ok(old.brk === 1 && old.off === 2 && old.net === 1 && old.net2 === 2 && old.team === 1 && old.team2 === 2, "which reckoning: break old, offline exact, online exact only when every phone of the match knows it", old);
    // ---- 9. the foul "no ball hit a cushion" (Jan 1): only a cushion AFTER the first contact counts, as in the real rule and as in 9-ball
    const foulR = await p.evaluate(() => {
      const play = steps => { startMatch("pvp", CITIES[0]); const G = game; G.intro = null; G.balls = rack(5); G.isBreak = false; G.groups = [null, null]; G.cur = 0; G.ballInHand = false; G.moving = false;
        G.shot = { firstHit: null, potted: [], ownBefore: -1, rails: 0, power: .5 };
        for (const s of steps) if (s === "rail") onRail(G, G.balls[0], 3); else G.shot.firstHit = 1;
        resolveShot(); return [G.cur, !!G.ballInHand]; };
      return { before: play(["rail", "hit"]), after: play(["hit", "rail"]), both: play(["rail", "hit", "rail"]), none: play(["hit"]) };
    });
    ok(foulR.before[0] === 1 && foulR.before[1], "a cushion only BEFORE the first contact is a foul (turn and ball in hand to the other player)", foulR.before);
    ok(!foulR.after[1] && !foulR.both[1], "a cushion after the first contact is no foul", [foulR.after, foulR.both]);
    ok(foulR.none[0] === 1 && foulR.none[1], "no cushion at all is a foul", foulR.none);
    ok(errs.length === 0, "no page errors", errs.slice(0, 3));
  } finally { await b.close(); srv.close(); }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
