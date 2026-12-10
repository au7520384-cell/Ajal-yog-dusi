#!/usr/bin/env node
// TABLE TENNIS PHYSICS on its own (no browser, no server):  node tools/test_tt_physics.js   (a few seconds; B8_ROOT=<repo copy>)
// The owner (Dec 2 / 3): "you hit the ball yourself and give the stroke yourself; hit to the wrong side and the ball flies out; your swipe says how hard; like real table tennis, with spin; perfect physics and maths".
// What is proved here is the core that the phone and the server share (the block TBT_CORE of index.html, cut into server/arcadecores.js by tools/build_cores.js):
//  - the ball: gravity, air drag, the Magnus force (a top spin ball dives, a back spin one floats, a side spin one curves); the bounce on the table with friction (top spin kicks forward, back spin slows, a spin about the
//    travel axis kicks sideways, a rolling ball is not changed, nothing gains energy); the net (the mesh holds the ball, the cord throws it up and it may fall over; the posts are not in the way)
//  - the racket: a face with a normal meets the ball at its own velocity (a block gives back 0.8, a racket that comes adds its speed, a closed face sends the ball down, an open one up, a brush up gives top spin,
//    down back spin, sideways side spin, a ball that goes away from the face is not hit, nothing is faster than 1450 cm/s or spins faster than 900 rad/s)
//  - the stroke (the swipe -> the racket's velocity -> the wrist -> the ball): a gentle swipe is a legal return, a moderate loop too, a swipe too hard to the side goes wide, a chop that is too hard dies short or flies long, a loop that
//    is too hard goes into the net more and more often (the hand is less true the faster it moves), the landing the game predicts (the aim ring) is the landing of the ball, a wrist that cannot clear the net says so
//  - the player can lose a point in every way a player can: in, net, out (tens of random swipes of every strength and direction)
const fs = require("fs"), path = require("path");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."); let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 500) : ""); } };
const A = require(path.join(ROOT, "server", "arcadecores.js"));
const T = A.tennis({ sfx() {}, point() {}, serve() {}, launch() {}, over() {} });
const { TBT, TBT_N, TBT_R, TBT_K, TBT_LV, TBT_XP, TBT_L, TBT_W, tbtAir, tbtTableBounce, tbtStrike, tbtNorm, tbtMove, tbtStroke, tbtRnd } = T;
const ball = (x, y, z, vx, vy, vz, wx = 0, wy = 0, wz = 0) => ({ x, y, z, vx, vy, vz, wx, wy, wz });
const bounce = b => { const c = Object.assign({}, b); c.y = TBT_R; tbtTableBounce(c); return c; };
const spd = b => Math.hypot(b.vx, b.vy, b.vz), ang = b => Math.atan2(b.vy, Math.hypot(b.vx, b.vz));
let rs = 4242; const rnd = () => (rs = (rs * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;   // (the test's own dice)
const fly = (b, secs, ev) => { const c = Object.assign({}, b), n = Math.round(secs * 240); for (let i = 0; i < n; i++) tbtMove(c, 1 / 240, ev); return c; };

// ---------------------------------------------------------------------------------------------- the table
{
  const v0 = ball(0, 5, 0, 600, -300, 0), plain = bounce(v0), ts = bounce(Object.assign({}, v0, { wz: -400 })), bs = bounce(Object.assign({}, v0, { wz: 400 })), roll = bounce(Object.assign({}, v0, { wz: -300 }));
  ok(Math.abs(plain.vy - 258) < 3, "a ball without spin leaves the table with 0.86 of its vertical speed (300 -> 258 cm/s)", plain.vy);
  ok(plain.vx < 600 && plain.vx > 450 && spd(plain) < spd(v0), "...the table's grip slows it a little along the table, and it is slower than it came (nothing gains energy)", [plain.vx, spd(plain), spd(v0)]);
  ok(ts.vx > plain.vx + 25 && bs.vx <= plain.vx + 1e-6, "top spin kicks the ball forward off the table; back spin does not (a ball without spin and a back spin ball both slide on the table: the grip is at its limit for both, so they lose the same speed)", [ts.vx, plain.vx, bs.vx]);
  ok(ang(ts) < ang(plain) - 0.05 && ang(bs) >= ang(plain) - 1e-9, "...so a top spin ball leaves FLATTER than a ball without spin (it runs low and fast), a back spin ball is not flatter", [ang(ts), ang(plain), ang(bs)]);
  ok(Math.abs(ts.wz) < 400 && ts.wz < 0 && bs.wz < 400 && bs.wz > 0 && plain.wz < 0, "the table takes spin away (it does not reverse it at this speed), and a ball without spin leaves with a little top spin (it was dragged forward by the table)", [ts.wz, bs.wz, plain.wz]);
  ok(Math.abs(roll.vx - 600) < 0.5 && Math.abs(roll.wz + 300) < 0.5, "a ball that already rolls (no sliding at the touching point) is not changed by the grip", [roll.vx, roll.wz]);
  const sa = bounce(Object.assign({}, v0, { wx: 300 })), sb = bounce(Object.assign({}, v0, { wx: -300 }));
  ok(Math.abs(sa.vz) > 10 && Math.abs(sa.vz + sb.vz) < 1e-6 && Math.abs(sa.vz) > Math.abs(plain.vz), "a spin about the travel axis makes the ball jump sideways, to the other side for the other spin", [sa.vz, sb.vz]);
  let worstE = 0, rowsE = 0; for (let i = 0; i < 400; i++) { const b = ball(0, 5, 0, (rnd() - 0.5) * 1400, -(60 + rnd() * 700), (rnd() - 0.5) * 600, (rnd() - 0.5) * 1600, (rnd() - 0.5) * 1600, (rnd() - 0.5) * 1600), o = bounce(b); const en = q => spd(q) * spd(q) + (2 / 3) * 4 * (q.wx * q.wx + q.wy * q.wy + q.wz * q.wz), e1 = en(b), e2 = en(o); if (e2 > e1 + 1e-6) { rowsE++; worstE = Math.max(worstE, e2 - e1); } }   // (twice the energy per unit mass: v^2 + 2/3 r^2 w^2, r = 2 cm)
  ok(rowsE === 0, "400 random balls with random spins: the bounce never gives the ball energy (its motion plus its spin: a fast top spin ball may kick forward, but it pays with its spin)", { rowsE, worstE });
}

// ---------------------------------------------------------------------------------------------- the air
{
  const fall = fly(ball(0, 500, 0, 0, 0, 0), 0.2);
  const G = T.TBT_G;
  ok(Math.abs(fall.vy + 0.2 * G) < 0.035 * 0.2 * G + 2, `a ball that is dropped gains ${G} cm/s of speed per second (0.2 s: ${(0.2 * G).toFixed(0)} cm/s; the real game of Ping Pong Fury falls at about 300, the old 760 was a heavy ball)`, fall.vy);
  const f1 = fly(ball(-130, 500, 0, 1000, 0, 0), 0.3);
  ok(f1.vx < 1000 * 0.8, "air drag: a ball at 1000 cm/s loses a fifth of its speed in 0.3 s", f1.vx);
  const l0 = ball(-130, 40, 0, 600, 100, 0), pn = fly(l0, 0.3), pt = fly(Object.assign({}, l0, { wz: -400 }), 0.3), pb = fly(Object.assign({}, l0, { wz: 400 }), 0.3);
  ok(pt.y < pn.y - 1 && pb.y > pn.y + 1, "the Magnus force: a top spin ball flies lower than a ball without spin, a back spin ball higher (0.3 s)", [pt.y, pn.y, pb.y]);
  const sl = fly(Object.assign({}, l0, { wy: 300 }), 0.3), sr = fly(Object.assign({}, l0, { wy: -300 }), 0.3);
  ok(sl.z < -5 && sr.z > 5 && Math.abs(sl.z + sr.z) < 0.5, "a side spin ball curves sideways (to the other side for the other spin), as far as the Magnus force says", [sl.z, sr.z]);
  const sp = fly(ball(-130, 3000, 0, 0, 0, 0, 0, 0, -400), 1);
  ok(Math.abs(sp.wz) < 360 && Math.abs(sp.wz) > 345, "the spin fades slowly in the air (about 11 % a second: 400 -> 355 rad/s)", sp.wz);
}

// ---------------------------------------------------------------------------------------------- the racket
{
  const inc = ball(-150, 30, 0, -500, 0, 0), hit = (vr, th, ps, k, b) => { const c = Object.assign({}, b || inc), r = tbtStrike(c, vr, tbtNorm(k || 0, th, ps)); return Object.assign(c, { hit: r }); };
  const blk = hit([0, 0, 0], 0, 0), drv = hit([300, 0, 0], 0, 0), clo = hit([0, 0, 0], -0.3, 0), opn = hit([0, 0, 0], 0.3, 0);
  ok(blk.hit && Math.abs(blk.vx - 400) < 1 && Math.abs(blk.vy) < 1e-6, "a racket that stands still gives the ball back 0.8 of its speed (500 -> 400)", blk);
  ok(drv.hit && Math.abs(drv.vx - (300 + 0.8 * 800)) < 2, "a racket that comes at 300 cm/s adds its speed: it leaves at 300 + 0.8 * (500 + 300)", drv.vx);
  ok(clo.vy < -30 && opn.vy > 30, "a closed face sends the ball down, an open face up", [clo.vy, opn.vy]);
  const up = hit([300, 900, 0], -0.15, 0), dn = hit([200, -900, 0], 0.4, 0), side = hit([300, 0, 900], 0, 0.1), side2 = hit([300, 0, -900], 0, -0.1);
  ok(up.wz < -50 && dn.wz > 50, "a racket that brushes UP gives top spin (wz < 0: the ball rolls forward), one that brushes DOWN back spin (wz > 0)", [up.wz, dn.wz]);
  ok(Math.abs(side.wy) > 40 && Math.abs(side.wy + side2.wy) < 1, "a racket that brushes sideways gives side spin, the other way the other spin", [side.wy, side2.wy]);
  const far = hit([0, 0, 0], 0, 0, 0, ball(-150, 30, 0, 500, 0, 0));
  ok(far.hit === false && far.vx === 500, "a ball that goes away from the face is not hit", far);
  const wild = hit([5000, 3000, 3000], -0.2, 0.3), wmag = Math.hypot(wild.wx, wild.wy, wild.wz);
  ok(spd(wild) <= TBT_K.vmax + 1e-6 && wmag <= TBT_K.wmax + 1e-6 && spd(wild) > TBT_K.vmax - 1, "nothing is faster than 1450 cm/s and nothing spins faster than 900 rad/s, however hard the racket moves", [spd(wild), wmag]);
  const m0 = hit([300, 0, 0], 0, 0, 1, ball(150, 30, 0, 500, 0, 0)), m1 = hit([-300, 0, 0], 0, 0, 1, ball(150, 30, 0, 500, 0, 0));
  ok(m1.hit && Math.abs(m1.vx + 940) < 2 && m0.hit && Math.abs(m0.vx - 140) < 2, "the racket at the far end is the same racket turned round: its face looks toward -X; coming forward (toward -X) at 300 cm/s it gives 300 + 0.8 * 800 = 940 cm/s, going back it gives the ball only 140", [m1.vx, m0.vx]);
}

// ---------------------------------------------------------------------------------------------- the net
{
  const evs = []; const ev = { table: () => true, net: t => evs.push(t) };
  const mesh = fly(ball(-8, 5, 0, 400, 0, 0), 0.3, ev);
  ok(evs.includes(1) && mesh.x < 0 && mesh.vx <= 0, "a low ball that comes against the net is held by the mesh (it falls back on its own side)", [evs, mesh.x, mesh.vx]);
  evs.length = 0; const over = fly(ball(-8, 40, 0, 400, 50, 0), 0.2, ev);
  ok(evs.length === 0 && over.x > 0, "a ball that goes high over the net does not touch it", [evs, over.x]);
  evs.length = 0; const side = fly(ball(-8, 8, 100, 400, 0, 0), 0.2, ev);
  ok(evs.length === 0 && side.x > 0, "a ball that goes around the post (outside the net) is not stopped", [evs, side.x]);
  let cordPass = 0, cordBack = 0, cordN = 0; for (let i = 0; i < 60; i++) { evs.length = 0; const y0 = TBT_N - 1 + i * 0.08, e = []; const b = fly(ball(-8, y0, 0, 300 + (i % 5) * 20, 0, 0), 0.5, { table: () => true, net: t => e.push(t) }); if (e.includes(2)) { cordN++; if (b.x > 0) cordPass++; else cordBack++; } }
  ok(cordN >= 10 && cordPass >= 2 && cordBack >= 2, "a ball that clips the cord on top is thrown up: some fall over, some fall back (the net-cord ball)", { cordN, cordPass, cordBack });
}

// ---------------------------------------------------------------------------------------------- the stroke
// one return: my racket (k = 0) is at the ball, the swipe is (sz, sy) cm/s in the racket's plane; the ball is flown to its first contact with the table: {how: "in" | "net" | "own" | "out", x, z}
function land(k, b, sz, sy, o) {
  const dir = k === 0 ? 1 : -1, zt = Math.max(-150, Math.min(150, 66 * sz / 380)), c = Object.assign({}, b), r = tbtStroke(k, c, sz, sy, zt, Object.assign({ c: TBT_K.cl }, o || {}));
  let lx = null, lz = null, mesh = 0; for (let s = 0; s < 1500 && lx === null && c.y > -30; s++) tbtMove(c, 1 / 240, { table: () => { lx = c.x; lz = c.z; return false; }, net: t => { if (t === 1) mesh++; } });
  let how, out = ""; if (mesh) how = "net"; else if (lx === null) { how = "out"; out = Math.abs(c.z) > TBT_W / 2 ? "wide" : "long"; } else if (lx * dir < 0) how = "own"; else if (Math.abs(lz) > TBT_W / 2) { how = "out"; out = "wide"; } else if (Math.abs(lx) > TBT_L / 2) { how = "out"; out = "long"; } else how = "in";
  return { how, out, x: lx, z: lz, ball: c, r };
}
const incoming = k => { const dir = k === 0 ? 1 : -1; return ball(-dir * (TBT_XP - 30 - rnd() * 50), 12 + rnd() * 36, (rnd() - 0.5) * 120, dir * -(260 + rnd() * 200), (rnd() - 0.5) * 60, (rnd() - 0.5) * 80); };
function rate(kind, S, N, o) {
  const g = { in: 0, net: 0, own: 0, out: 0 };
  for (let i = 0; i < N; i++) {
    const b = incoming(0); let sz, sy;
    if (kind === "gentle") { const a = (rnd() - 0.5) * 1.2; sz = S * Math.sin(a); sy = S * Math.cos(a); } else if (kind === "loop") { const a = (rnd() - 0.5) * 0.8; sz = S * Math.sin(a); sy = S * Math.cos(a); }
    else if (kind === "side") { sz = (rnd() < 0.5 ? -1 : 1) * S; sy = 100; } else if (kind === "chop") { sz = 0; sy = -S; }
    g[land(0, b, sz, sy, o).how]++;
  }
  return { g, inRate: g.in / N };
}
{
  TBT.seed = 31337;
  const gentle = rate("gentle", 220, 200), loopM = rate("loop", 400, 200), loopH = rate("loop", 850, 300), loop600 = rate("loop", 600, 300), side = rate("side", 800, 200), chop = rate("chop", 800, 200);
  ok(gentle.inRate >= 0.95, "a gentle swipe (220 cm/s, any direction up to 70 degrees) is a legal return (95 %+ of 200 balls)", gentle);
  ok(loopM.inRate >= 0.97, "a moderate loop (400 cm/s) is a legal return (97 %+): a top spin ball is a safe shot", loopM);
  ok(side.inRate <= 0.1 && side.g.out >= 0.85 * 200, "a swipe to the side that is too hard (800 cm/s) sends the ball out wide (85 %+ out, at most 10 % in)", side);
  ok(chop.inRate <= 0.6 && chop.g.own + chop.g.out >= 0.4 * 200, "a chop that is too hard (800 cm/s down) is risky (at most 60 % in): the racket drives the ball down so hard that no face clears the net, it goes back past my own end or dies on my own half (the racket's forward speed in a chop is capped, so a normal chop of up to 450 cm/s is safe)", chop);
  const chop450 = rate("chop", 450, 200), chop600 = rate("chop", 600, 200);
  ok(chop450.inRate >= 0.9 && chop600.inRate >= 0.65 && chop600.inRate < chop450.inRate && chop.inRate < chop600.inRate, "a chop that a hand really makes is legal: 450 cm/s down 90 %+ in, 600 cm/s 65 %+ in, and the harder the chop the riskier (the owner, Dec 4: the spin comes from the racket's own movement, by physics)", [chop450.inRate, chop600.inRate, chop.inRate]);
  ok(loopH.inRate >= 0.8 && loopH.inRate <= 0.995 && loopH.g.out + loopH.g.net + loopH.g.own >= 0.005 * 300, "a POWER swipe (850 cm/s forward, Dec 10: the owner, \"the stroke must take its power from the hand\") is in 80 - 99.5 % of the time: the wrist eases a smash at a ball it cannot bring down on the table, the hand's untrueness at such a swipe is the risk that stays (until Dec 10 the whole swipe lifted the ball: 50 - 92 % in, a slow loop)", loopH);
  ok(loopH.inRate < loopM.inRate && loop600.inRate <= loopM.inRate + 0.001 && loopH.inRate <= loop600.inRate + 0.001, "the faster the hand, the less true: forward swipes at 400 / 600 / 850 cm/s are in as often or more often the slower they are, and the hardest less often than the moderate", [loopM.inRate, loop600.inRate, loopH.inRate]);
  const noNz = rate("loop", 850, 300, { nz: 0 });
  ok(noNz.inRate >= 0.97, "(without the hand's noise the same loops are all in: the misses above are the hand's, not the maths)", noNz);
}
// the aim ring: the landing the game predicts (tbtStroke with pre) is where the ball lands when the swing is true (nz: 0)
{
  TBT.seed = 99; let n = 0, fails = 0, bad = 0, ins = 0, worst = 0;
  for (let i = 0; i < 300; i++) {
    const k = i % 2, dir = k === 0 ? 1 : -1, b = ball(-dir * (TBT_XP - 30 - tbtRnd() * 50), 6 + tbtRnd() * 50, (tbtRnd() - 0.5) * 120, dir * -(250 + tbtRnd() * 250), (tbtRnd() - 0.5) * 120, (tbtRnd() - 0.5) * 100, 0, 0, (tbtRnd() - 0.5) * 300);
    const S = tbtRnd() * 450, a = (tbtRnd() - 0.5) * 3, sz = S * Math.sin(a), sy = S * Math.cos(a), zt = Math.max(-150, Math.min(150, 66 * sz / 380));
    const pre = tbtStroke(k, Object.assign({}, b), sz, sy, zt, { c: TBT_K.cl, pre: true }); if (pre.fail) { fails++; continue; } n++;
    const t = pre.t; if (!t || !(t.yn > TBT_N + TBT_R)) { bad++; continue; }
    const c = Object.assign({}, b); tbtStroke(k, c, sz, sy, zt, { c: TBT_K.cl, nz: 0 }); let lx = null, lz = null, touched = 0; for (let s = 0; s < 1200 && lx === null; s++) tbtMove(c, 1 / 240, { table: () => { lx = c.x; lz = c.z; return false; }, net: () => { touched++; } });
    if (t.how === "in" && !touched && lx !== null) { ins++; worst = Math.max(worst, Math.hypot(lx - t.xl, lz - t.zl)); } }
  ok(n >= 250 && bad === 0 && ins >= 200 && worst < 3, "300 swipes at 300 different balls (both ends, any height, side, speed, spin): the face the wrist finds clears the net, and the ball lands where the prediction said (within 3 cm)", { n, fails, bad, ins, worst: +worst.toFixed(2) });
  ok(fails <= 0.06 * 300, "...and a ball that is too low or too late for any face (a net fault for sure) is rare: at most 6 % of those random balls", fails);
}
// the spin a stroke gives, at both ends
{
  TBT.seed = 5;
  const b0 = ball(-140, 26, 0, -420, 10, 0), b1 = ball(140, 26, 0, 420, 10, 0);
  const l0 = land(0, b0, 0, 400, { nz: 0 }), c0 = land(0, b0, 0, -250, { nz: 0 }), l1 = land(1, b1, 0, 400, { nz: 0 }), c1 = land(1, b1, 0, -250, { nz: 0 });
  const spin = (k, b, sy) => { const c = Object.assign({}, b); tbtStroke(k, c, 0, sy, 0, { c: TBT_K.cl, nz: 0 }); return c.wz; };
  const s0u = spin(0, b0, 400), s0d = spin(0, b0, -250), s1u = spin(1, b1, 400), s1d = spin(1, b1, -250);
  ok(s0u < -100 && s0d > 50, "my racket: a swipe up gives top spin (wz < -100), a swipe down back spin (wz > 50)", [s0u, s0d]);
  ok(s1u > 100 && s1d < -50, "the racket at the other end is mirrored: a swipe up gives top spin there too (wz > 100 toward -X), a swipe down back spin", [s1u, s1d]);
  ok(l0.how === "in" && l1.how === "in", "a loop of 400 cm/s from either end lands in", [l0.how, l1.how]);
}
// every way of losing a point is possible: random swipes of every strength and direction at random balls
{
  TBT.seed = 8; const g = { in: 0, net: 0, own: 0, out: 0 }; let n = 0, outWide = 0, outLong = 0;
  for (let i = 0; i < 2000; i++) { const b = incoming(i % 2), S = rnd() * 900, a = rnd() * 6.2832, sz = S * Math.sin(a), sy = S * Math.cos(a), r = land(i % 2, b, sz, sy); g[r.how]++; n++; if (r.out === "wide") outWide++; else if (r.out === "long") outLong++; }
  ok(g.in >= 0.3 * n && g.out >= 0.1 * n && g.own + g.net >= 5, "2000 random swipes at random balls (every direction, 0 - 900 cm/s): the ball is in, short or in the net, and out: every way of losing a point happens (and 30 %+ are good; since Dec 10 a hard swipe forward is a power stroke the wrist keeps over the net - its misses are long - so the net is the rally's: below)", g);
  ok(outWide >= 0.03 * n && outLong >= 0.01 * n, "...out wide (off the side of the table: 3 %+) and out long (past the end: 1 %+, a hard chop) both happen", { outWide, outLong });
}
// Dec 10: the POWER of the hand (the owner: "we cannot give power to the stroke: the player must be able to give it with the hand's movement"). Until then the ball left at most at vh (520 cm/s) whatever the swipe, and a faster swipe
// up the screen only brushed the ball up harder: the wrist had to close the face over it and the ball left SLOWER (280 cm/s at the fastest swipe, 390 at a moderate one). Now the swipe FORWARD past the one that gives vh is
// the racket going forward: the ball leaves up to vpw (950); the wrist eases a smash it cannot bring down on the table; a chop and a swipe across are not power; the bot's strokes keep their level's vm.
{
  TBT.seed = 77; const sp = (sy, sz, n, o) => { let a = 0, m = 0; for (let i = 0; i < n; i++) { const b = incoming(0), c = Object.assign({}, b), r = tbtStroke(0, c, sz || 0, sy, 0, Object.assign({ c: TBT_K.cl, nz: 0 }, o || {})); a += Math.hypot(c.vx, c.vy, c.vz); m = Math.max(m, r.pw || 0); } return { v: Math.round(a / n), pw: +m.toFixed(2) }; };
  const v = [250, 383, 600, 900].map(S => sp(S, 0, 120)); TBT.seed = 78;
  ok(v[1].v > v[0].v && v[2].v > v[1].v + 60 && v[3].v > v[2].v + 60 && v[3].v >= 1.6 * v[0].v && v[3].v >= 700, "the harder the swipe forward, the faster the ball: 250 / 383 / 600 / 900 cm/s give faster and faster balls, the hardest 1.6 x the gentle one and 700 cm/s or more (it was 280 - 390: a faster swipe only lifted the ball)", v);
  ok(v[0].pw === 0 && v[1].pw === 0 && v[3].pw >= 0.9, "...a swipe up to the one that gives vh (383 cm/s) is the plain stroke (pw 0); the hardest is a full power stroke", v.map(q => q.pw));
  const chop = sp(-800, 0, 80), side = sp(100, 800, 80), bot = sp(900, 0, 80, { vm: TBT_LV.hard.vm });
  ok(chop.pw === 0 && side.pw === 0 && chop.v <= TBT_K.vh + 120, "a hard chop (800 cm/s down) and a hard swipe across (800 cm/s) are not power strokes (a hard chop is a hard back spin, a hard swipe across is out wide, as before)", { chop, side });
  ok(bot.pw === 0 && bot.v <= TBT_LV.hard.vm + 40, "the bot's strokes (o.vm: its level's fastest ball) are never power strokes", bot);
  const g = { in: 0, net: 0, out: 0, own: 0 }; TBT.seed = 79; for (let i = 0; i < 300; i++) { const a = (rnd() - 0.5) * 0.5; g[land(0, incoming(0), 900 * Math.sin(a), 900 * Math.cos(a)).how]++; }
  ok(g.in >= 0.8 * 300 && g.in < 300, "the hardest swipe forward (900 cm/s) at 300 random balls is in 80 %+ of the time and not always: a power stroke is a risk", g);
}
// the edge of the table (the owner, Dec 10: "in real table tennis the ball touches the table's white edge and wins the point"): a ball whose centre is just off the table, at its height, touches the EDGE; the top of the edge is a good
// ball (it counts as landing on that half, ITTF) and the ball leaves at the angle of the touch - low or aside -; the side under the edge is not (out)
{
  const drop = (x, z, vx, vy, vz) => { const b = ball(x, 30, z, vx, vy, vz); const ev = []; for (let i = 0; i < 2000 && b.y > -40 && ev.length < 3; i++) tbtMove(b, 1 / 480, { table: (vin, e) => { ev.push({ e: e || 0, x: +b.x.toFixed(1), y: +b.y.toFixed(1), vx: +b.vx.toFixed(0), vy: +b.vy.toFixed(0) }); return true; }, side: () => ev.push({ side: 1 }), net() {} }); return ev; };
  const L2 = TBT_L / 2, W2 = TBT_W / 2;
  const top = drop(L2 - 100, 0, 300, -50, 0);
  ok(top.length && top[0].e === 0 && top[0].x < L2, "a ball that comes down on the table is a plain bounce (e = 0)", top);
  const rim = drop(L2 + 0.5 * TBT_R, 0, 0, -300, 0), past = drop(L2 + TBT_R + 0.3, 0, 0, -300, 0), wide = drop(-60, W2 + 0.5 * TBT_R, 0, -300, 0);
  ok(rim.length && rim[0].e === 1 && rim[0].vx > 20 && rim[0].vy > 0, "a ball whose centre comes straight down 1.1 cm beyond the end line touches the TOP of the edge: a bounce of its own kind (e = 1), and it leaves up and AWAY from the table (the angle of the touch)", rim);
  ok(wide.length && wide[0].e === 1, "...the same along the side line (the white side line is the edge too)", wide);
  ok(past.every(q => !q.e && !q.side), "a ball whose centre comes down just clear of the edge (2.5 cm beyond the end line: more than its radius) never touches the table", past);
  const under = drop(L2 + 8, 0, -300, 0, 0); under.length = 0; { const b = ball(L2 + 8, -0.5 * TBT_R, 0, -300, 0, 0); for (let i = 0; i < 200 && !under.length; i++) tbtMove(b, 1 / 480, { table: (vin, e) => { under.push({ e: e || 0 }); return true; }, side: () => under.push({ side: 1 }), net() {} }); }
  ok(under.length && under[0].side === 1, "a ball that flies into the SIDE of the table under its top edge touches the side: it is not a bounce on the table (out)", under);
  let gain = 0; for (let i = 0; i < 200; i++) { const b = ball(L2 + (rnd() - 0.3) * 4, 0.5 + rnd() * 3, (rnd() - 0.5) * 100, (rnd() - 0.5) * 900, -rnd() * 600, (rnd() - 0.5) * 300); const s0 = spd(b); let hit = false; tbtMove(b, 1 / 480, { table: () => { hit = true; return true; }, side: () => { hit = true; }, net() {} }); if (hit && spd(b) > s0 + 1e-6) gain++; }
  ok(gain === 0, "the edge never makes a ball faster (200 random touches)", gain);
}
console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
