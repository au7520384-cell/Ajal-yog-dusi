#!/usr/bin/env node
// The server's copy of the arcade games:  node server/test_arcadecores.js   (a few seconds, no server, no browser)
// server/arcadecores.js is cut out of index.html by tools/build_cores.js (the blocks HK_CORE and TBT_CORE): the phone and the server must play by the SAME physics and rules, so the file must be exactly what the page says.
// It must also run on its own (no DOM): a puck and a ball move, goals and points are counted, a match ends at its limit, and server/arcade.js sends the state 30 times per second of game time.
const fs = require("fs"), path = require("path");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."); let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 400) : ""); } };
const { buildArcade } = require(path.join(ROOT, "tools", "build_cores.js")), have = fs.readFileSync(path.join(ROOT, "server", "arcadecores.js"), "utf8");
ok(buildArcade() === have, "server/arcadecores.js is exactly what index.html says (if not: run  node tools/build_cores.js  and commit the file)");
ok(!/\b(document|window|localStorage|performance\.now)\b/.test(have.replace(/\/\/[^\n]*/g, "")), "the cores do not touch the page (no document / window / localStorage / performance.now)");
const A = require(path.join(ROOT, "server", "arcade.js"));
ok(A.lengthOf("hockey", 3) === 3 && A.lengthOf("hockey", 7) === 7 && A.lengthOf("hockey", 4) === 5 && A.lengthOf("tennis", 11) === 11 && A.lengthOf("tennis", 5) === 7 && A.lengthOf("tennis", "7") === 7 && A.lengthOf("tennis", 0) === 7, "the lengths a host may choose: hockey 3 / 5 / 7 goals, tennis 3 / 7 / 11 points; anything else is the default");
// hockey: random wild mallets for 5 minutes of game time at 30 fps: no NaN, the puck on the table, goals and the end of a match
{ const sim = A.create("hockey", 0, 3), seen = { goal: 0, hit: 0, wall: 0, horn: 0, over: 0 }, snaps = []; let bad = 0, t = 0, rs = 7; const rnd = () => (rs = (rs * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 60 * 300 && !sim.over; i++) { if (i % 20 === 0) for (const k of [0, 1]) sim.input(k, { x: (rnd() - 0.5) * 200, z: (rnd() - 0.5) * 100 }); t += 1000 / 60; A.advance(sim, sim.last + 1000 / 60, s => snaps.push(s)); }
  for (const s of snaps) { for (const e of s.ev || []) seen[e[0]] = (seen[e[0]] || 0) + 1; const p = s.pk; if (!p.every(Number.isFinite) || Math.abs(p[1]) > 47 || Math.abs(p[0]) > 104) bad++; }
  ok(bad === 0, "hockey: 5 minutes of wild mallets, the state is always a number and the puck on the table", bad);
  ok(seen.goal >= 1 && seen.hit > 10 && seen.wall > 10 && seen.horn >= 1, "hockey: hits, walls, goals and the horn are events of the state", seen);
  ok(sim.over && (sim.over.winner === 0 || sim.over.winner === 1) && Math.max(...sim.sc()) === 3 && seen.over === 1, "hockey: the match ends when a side has 3 goals, once", [sim.over, sim.sc(), seen.over]);
  ok(snaps.length > 30 && snaps.every(s => s.g === "hockey" && s.ml.length === 2) && Math.abs(snaps.length - sim.n / 2) <= 1, "hockey: a state goes out every 2nd step (30 a second)", [snaps.length, sim.n]); }
// the inputs: a word, null, a huge number, NaN and an unknown seat are refused
{ const sim = A.create("hockey", 0, 3); ok(sim.input(0, { x: -50, z: 10 }) && !sim.input(0, { x: "5", z: 1 }) && !sim.input(0, { x: null, z: 1 }) && !sim.input(0, { x: 1e9, z: 0 }) && !sim.input(0, { x: NaN, z: 0 }) && !sim.input(2, { x: 0, z: 0 }) && !sim.input(0, {}), "hockey: only two finite numbers are a finger"); }
{ const sim = A.create("tennis", 0, 3); ok(sim.input(1, { z: 20, d: 30 }) && !sim.input(1, { z: "1", d: 1 }) && !sim.input(1, { z: null, d: 1 }) && !sim.input(1, { z: 1e9, d: 0 }) && !sim.input(1, { z: 0, d: 1e9 }) && !sim.input(1, { z: 20, y: 30 }) && !sim.input(5, { z: 0, d: 0 }), "tennis: only two finite numbers are a finger: z across and d along the table (a message with a height instead of d is refused)"); }
// tennis, wild: one racquet jumps from side to side every 0.1 s (a swipe of 1300 cm/s: far too hard, the balls fly out), the other moves every 0.1 s too, but calmly (30 cm across, 20 - 80 deep): no NaN, points, the end of a match
{ const sim = A.create("tennis", 1, 3), seen = {}, snaps = []; let bad = 0, i = 0, ws = 5; const wr = () => (ws = (ws * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;   // (a seeded jump. TWO racquets that both jump like that hit EVERY ball out: the server wins every point, the serve changes after each one at deuce and the match never ends - it ended before only by luck, when a racquet that stood 22 cm behind the end line sometimes missed; the match needs one side that gives a point away now and then)
  while (i < 60 * 900 && !sim.over) { if (i % 6 === 0) for (const k of [0, 1]) sim.input(k, k === 0 ? { z: (wr() < 0.5 ? 1 : -1) * 70, d: wr() * 150 - 20, tp: 1 } : { z: (wr() < 0.5 ? 1 : -1) * 30, d: 20 + wr() * 60, tp: 1 }); i++; A.advance(sim, sim.last + 1000 / 60, s => snaps.push(s)); }
  for (const s of snaps) { for (const e of s.ev || []) seen[e[0]] = (seen[e[0]] || 0) + 1; if (!s.b.every(Number.isFinite) || s.b.length !== 9 || !s.p.every(p => p.length === 8 && p.every(Number.isFinite)) || ![0, 1].includes(s.ts)) bad++; }
  ok(bad === 0, "tennis: the state is always a number (the ball with its spin, the rackets with their reach)", bad);
  ok(seen.paddle >= 3 && seen.point >= 3 && seen.serve >= 1 && seen.pt >= 3, "tennis: a serve, a paddle and a point are events of the state", seen);
  ok(sim.over && Math.max(...sim.sc()) >= 3 && Math.abs(sim.sc()[0] - sim.sc()[1]) >= 2 && seen.over === 1, "tennis: the match ends when a side has 3 points and leads by two, once", [sim.over, sim.sc()]);
  ok(snaps.length > 30 && Math.abs(snaps.length - sim.n / 2) <= 1, "tennis: a state goes out every 2nd step", [snaps.length, sim.n]); }
// tennis, sane: each player puts the racket where the ball will come (the core's own prediction) and swipes gently up at it (hz hy: the finger's speed): rallies with bounces, nets, the end of a match
{ const sim = A.create("tennis", 0, 7), T = sim.core, TB = T.TBT, seen = {}, snaps = [], rl = []; let bad = 0, last = 0, rs = 11; const rnd = () => (rs = (rs * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, side = [0, 0], cur = [0, 0];   // (cur: the side of the swipe of each racket, drawn once for each ball: they aim at random, some go wide)
  for (let i = 0; i < 60 * 900 && !sim.over; i++) {
    for (const k of [0, 1]) {
      const P = TB.p[k], dir = k === 0 ? 1 : -1, h = { z: P.tz, d: P.tlx, hz: 0, hy: 0 };
      if (TB.st === "serve" && TB.srv === k) { h.tp = 1; h.hz = 40; h.hy = 230; if (TB.tossed) h.z = TB.b.z; }   // (a tap tosses the ball, the swipe is at it as it falls)
      else if (TB.st === "rally" && TB.last === 1 - k && TB.b.vx * dir < 0 && TB.bn[k] <= 1) { const c = TB.path && TB.pathK === k ? T.tbtNear(TB.path, k, 25) : null; if (c) { h.z = c.z; h.d = 25; } if (side[k] !== TB.rally) { side[k] = TB.rally; cur[k] = (rnd() - 0.5) * 1000; } h.hz = cur[k]; h.hy = 250; }   // (the finger puts the racket where the ball will come: 25 cm in front of its base line)
      sim.input(k, h);
    }
    const r0 = TB.rally; A.advance(sim, sim.last + 1000 / 60, s => snaps.push(s)); if (TB.st === "point" && r0 > 0 && TB.rally !== last) { rl.push(TB.rally); last = TB.rally; } if (TB.st === "serve") last = 0;
  }
  for (const s of snaps) for (const e of s.ev || []) seen[e[0]] = (seen[e[0]] || 0) + 1;
  ok(seen.paddle > 20 && seen.bounce > 20 && seen.point >= 7 && seen.serve >= 7, "tennis, sane players: many paddles and bounces, points and serves are events", seen);
  const longest = Math.max(0, ...rl); ok(rl.length >= 5 && longest >= 3, "tennis, sane players: there are real rallies (a ball is returned at least twice)", { rallies: rl.length, longest });
  ok(sim.over && Math.max(...sim.sc()) >= 7 && Math.abs(sim.sc()[0] - sim.sc()[1]) >= 2, "tennis, sane players: the match ends at 7 points with two clear", [sim.over, sim.sc()]); }
// tennis: the hand's speed (hz hy) of an input is the swipe; non-finite ones are ignored (the racket's own speed is then the swing)
{ const sim = A.create("tennis", 0, 3), P = sim.core.TBT.p[1]; ok(sim.input(1, { z: 10, d: 30, hz: 300, hy: -120 }) && P.hz === 300 && P.hy === -120 && P.hs > 0, "tennis: hz hy are the hand's speed", [P.hz, P.hy, P.hs]);
  ok(sim.input(1, { z: 10, d: 30, hz: NaN, hy: 5 }) && P.hs === 0, "tennis: a hand speed that is not a number is ignored", P.hs);
  ok(sim.input(1, { z: 10, d: 30, hz: 1e9, hy: -1e9 }) && P.hz === 3000 && P.hy === -3000, "tennis: a huge hand speed is capped", [P.hz, P.hy]); }
// a stalled server does not run the match in a burst: at most 0.1 s of catching up
{ const sim = A.create("hockey", 0, 3); sim.last = 1000; const out = []; A.advance(sim, 61000, s => out.push(s)); ok(sim.n <= 7 && out.length <= 4, "a minute of stall is 0.1 s of game", [sim.n, out.length]); }
// tennis: the ball that touches the net says how fast it came (the 6th element of the "net" event, cm/s): the phone shakes the net by it (the net is part of the hall's picture: it has no mesh to move)
{ const run = (vx, y) => { const sim = A.create("tennis", 0, 3), T = sim.core, B = T.TBT; B.st = "rally"; B.last = 0; B.bn = [1, 0]; B.net = false; Object.assign(B.b, { x: -30, y, z: 5, vx, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
    let e = null; for (let i = 0; i < 90 && !e; i++) { sim.step(1 / 60); e = sim.ev.find(x => x[0] === "net") || null; } return e; };
  const slow = run(220, 12), fast = run(600, 8), cord = run(500, 15.5);
  ok(slow && slow.length === 6 && fast && fast.length === 6 && slow[1] === 1 && fast[1] === 1 && Number.isInteger(slow[5]) && Number.isInteger(fast[5]), "tennis: a ball into the net is a \"net\" event with SIX elements [\"net\", kind (1 = the mesh), x, y, z, impact speed] (the 6th is new: a phone that does not know it ignores it)", [slow, fast]);
  ok(slow && fast && slow[5] >= 170 && slow[5] <= 250 && fast[5] >= 450 && fast[5] <= 620 && fast[5] > 2.2 * slow[5], "...the impact speed is the speed of the ball against the net (220 -> about 220, 600 -> about 580 cm/s: the harder the ball, the more the net shakes)", [slow && slow[5], fast && fast[5]]);
  ok(cord === null || cord.length === 6, "...and the cord's touch (the ball over the net's top, near it) has the same shape when it comes", cord); }
console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
