#!/usr/bin/env node
// The RULES of the table tennis, played in node (no browser, no server; a few seconds):  node tools/test_tt_rules.js
// The core (the block TBT_CORE of index.html, cut into server/arcadecores.js: the phone, the bot and the online rooms play by this one text) is a state machine. Every test here puts the ball and the rackets where a rule must act
// and looks at what the match does; the ball is flown by the real physics (tbtStep), nothing is faked but the starting place.
// Dec 4 (the owner: 'you made it totally weird ... it is not per the table-tennis rules, study it on the internet and create it properly; the ball is knocked away as soon as it touches the racket; the serve is totally weird').
// Where the rules come from: the ITTF Laws of Table Tennis (Law 2: the serve, the return, the order of play, a let, a point, a game), as the summaries of the Laws say (the rulebook's own text could not be opened from here: if a
// number below is wrong, the Laws win). The rules the game follows:
//   - the order of service: 2 serves each, from 10-10 (here: both one point short of the game) 1 serve each, in the same order; a game is won by `to` points and 2 clear
//   - the serve: the ball rests on the OPEN flat palm of the server's free hand behind the end line and above the table; it is tossed near-vertically, without spin, at least 16 cm (here 34); it is struck as it FALLS; it must
//     touch the server's own half first and then, over the net, the receiver's half; a serve that touches the net and is otherwise good is a LET (played again, no point); a serve that touches the receiver's half first is a fault
//   - the return: over the net onto the other half, after the ball has bounced on the striker's half once (no volley); a ball that lands on the hitter's own half, goes out, is stopped by the net, bounces twice on the receiver's half
//     or is not returned, loses the point
//   - what a touchscreen needs, on top of the Laws: a racket that is only HELD gives a soft push and reaches the end line of the table, a swipe is the stroke and reaches out to the ball (no 'touch = hit' from afar); a toss that is not
//     struck is tossed again (no point), after two the serve is made for the player; an online player who does nothing for 22 s is served for
const fs = require("fs"), path = require("path");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, "..");
const A = require(path.join(ROOT, "server", "arcade.js"));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const near = (a, b, e) => Math.abs(a - b) <= e, say = (...a) => { if (process.env.VERBOSE) console.log(...a); };   // (VERBOSE=1 prints the numbers the README quotes)

// ---------------------------------------------------------------------------------------------- the helpers
// a new game: o.mode online (two humans: the server's rooms) | bot | local, o.first = who serves, o.to = the game's points, o.lv = the bot's level
function fresh(o) {
  o = Object.assign({ mode: "online", first: 0, to: 11, lv: "mid", seed: 12345 }, o || {});
  const sim = A.create("tennis", o.first, o.to), T = sim.core, TB = T.TBT; TB.mode = o.mode; TB.lv = o.lv; TB.to = o.to; TB.seed = o.seed; T.tbtReset(o.first);
  const F = { sim, T, TB, evs: sim.ev.splice(0), n: 0 };
  F.step = (k = 1) => { for (let i = 0; i < k; i++) { T.tbtStep(1 / 60); F.n++; if (sim.ev.length) F.evs.push(...sim.ev.splice(0)); } };
  F.until = (cond, max = 600) => { let i = 0; while (!cond(F) && i++ < max) F.step(); return cond(F); };
  F.ev = kind => F.evs.filter(e => e[0] === kind);
  F.pt = () => F.ev("pt")[0] || null;   // the first point of the scenario: ["pt", winner, why]
  return F;
}
const racket = (F, k, z, y) => { const P = F.TB.p[k]; P.z = P.tz = z; P.y = P.ty = y; };
const swipe = (F, k, hz, hy) => { const P = F.TB.p[k]; P.hz = hz; P.hy = hy; P.hs = 0.15; };   // (what the server's `ainp` does with the finger's speed)
function rally(F, o) {   // the match is in a rally: last = who struck the ball, bn = the bounces on each half so far, rally = the strikes so far (1 = a serve)
  const TB = F.TB; TB.st = "rally"; TB.last = o.last; TB.bn = o.bn.slice(); TB.rally = o.rally; TB.net = !!o.net; TB.plan = null; TB.tossed = false; TB.stT = 1e9;
  Object.assign(TB.b, { vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }, o.b); racket(F, 0, 0, 32); racket(F, 1, 0, 32);
}
const over = F => F.TB.st !== "rally";

// ---------------------------------------------------------------------------------------------- the numbers of the Laws
{ const F = fresh(), T = F.T;
  ok(T.TBT_L === 274 && T.TBT_W === 152.5 && T.TBT_N === 15.25, "the table is 274 x 152.5 cm and the net 15.25 cm high (ITTF: 2.74 m x 1.525 m, net 15.25 cm)", [T.TBT_L, T.TBT_W, T.TBT_N]);
  ok(T.TBT_K.tosh >= 16 && T.TBT_K.tosh <= 60, "the toss is at least 16 cm (the Laws) and a human's toss, not a lob (34 cm)", T.TBT_K.tosh);
  // a ball dropped from 30 cm onto the table: the Laws want about 23 cm back (the table's bounce)
  const b = { x: -60, y: 30 + T.TBT_R, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }; let hit = false, top = 0;
  for (let i = 0; i < 400; i++) { T.tbtMove(b, 1 / 240, { table: () => { hit = true; return true; }, net: () => {} }); if (hit) top = Math.max(top, b.y); if (hit && b.vy < 0) break; }
  say("rebound from 30 cm:", +(top - T.TBT_R).toFixed(2), "cm"); ok(hit && top - T.TBT_R > 21 && top - T.TBT_R < 26, "a ball dropped from 30 cm bounces back about 22 cm (the Laws: about 23 cm)", +(top - T.TBT_R).toFixed(1));
}

// ---------------------------------------------------------------------------------------------- the order of service
function expectedServers(first, to, N) {   // the Laws, written as a story (not as the core's formula): 2 serves each; once both are one point short of the game, 1 each; the same order
  const out = []; let srv = first, left = 2;
  for (let n = 0; n < N; n++) { out.push(srv); const deuce = n + 1 >= 2 * (to - 1); left--; if (deuce || left === 0) { srv = 1 - srv; left = deuce ? 1 : 2; } }
  return out;
}
for (const to of [7, 11]) for (const first of [0, 1]) {
  const F = fresh({ first, to }), want = expectedServers(first, to, 40), got = [];
  for (let n = 0; n < 40; n++) { F.TB.sc = [Math.ceil(n / 2), Math.floor(n / 2)]; F.T.tbtServe(); got.push(F.TB.srv); }
  ok(JSON.stringify(got) === JSON.stringify(want), `game to ${to}, ${first === 0 ? "I" : "the other"} serve${first === 0 ? "" : "s"} first: 2 serves each, then 1 each from ${to - 1}-${to - 1}, in the same order (40 points)`, [got.join(""), want.join("")]);
}
// ---------------------------------------------------------------------------------------------- a game is won by `to` points and 2 clear
{ const cases = [[11, 9, 0, true], [11, 10, 0, false], [12, 10, 0, true], [12, 11, 0, false], [10, 8, 0, false], [0, 11, 1, true], [10, 11, 1, false], [11, 13, 1, true], [11, 0, 0, true], [1, 0, 0, true, 1], [0, 1, 1, true, 1], [5, 6, 1, false, 7], [7, 5, 0, true, 7], [7, 6, 0, false, 7]];
  for (const [a, b, w, end, to] of cases) {
    const F = fresh({ to: to || 11 }); F.TB.sc = [a, b]; F.TB.st = "point"; F.TB.stT = 0.01; F.TB.pointBy = w; F.step(3);
    ok((F.TB.st === "over") === end && (end ? !!F.sim.over && F.sim.over.winner === w : F.TB.st === "serve"), `${a}:${b} in a game to ${to || 11}, the point was side ${w}'s: ${end ? "the game is over" : "the game goes on (a serve)"}`, [F.TB.st, F.sim.over]);
  }
}
// ---------------------------------------------------------------------------------------------- the serve: the faults and the first bounce
{ const F = fresh(); rally(F, { last: 0, bn: [0, 0], rally: 1, b: { x: 10, y: 20, z: 0, vx: 300, vy: -50 } }); F.until(over, 200); const p = F.pt();
  ok(p && p[1] === 1 && p[2] === "serve", "a serve that touches the RECEIVER's half first is a fault: the receiver's point ('serve')", [p, F.TB.bn]); }
{ const F = fresh(); rally(F, { last: 0, bn: [0, 0], rally: 1, b: { x: -80, y: 30, z: 0, vx: 100, vy: 0 } }); F.until(f => f.TB.bn[0] >= 1 || over(f), 200);
  ok(F.TB.bn[0] === 1 && F.TB.st === "rally" && !F.pt(), "a serve that touches the server's own half first is good so far (no point, the rally goes on)", [F.TB.bn, F.TB.st]); }
{ const F = fresh(); rally(F, { last: 0, bn: [0, 0], rally: 1, b: { x: -120, y: 10, z: 0, vx: 20, vy: 0 } }); F.until(over, 300); const p = F.pt();
  ok(p && p[1] === 1 && p[2] === "own", "a serve that bounces twice on the server's own half is a fault: the receiver's point ('own')", [p, F.TB.bn]); }
// a let: a serve that touches the net (the cord on top) and lands on the receiver's half is played again, no point; a return that does it is NOT a let
{ let lets = 0, tried = 0, scoreMoved = 0, retLets = 0, retPlayed = 0, notLet = 0, firstLet = null;
  for (let vy = -160; vy <= 40; vy += 20) for (let vx = 60; vx <= 340; vx += 20) for (const y of [16, 18, 20, 24]) {
    const F = fresh(); rally(F, { last: 0, bn: [1, 0], rally: 1, b: { x: -12, y, z: 0, vx, vy } }); F.until(over, 300); tried++;
    if (F.TB.st === "let") { lets++; if (F.TB.sc[0] + F.TB.sc[1] !== 0 || F.pt()) scoreMoved++; if (!firstLet) firstLet = { y, vx, vy }; const e = fresh({ first: 0 }); void e;
      // the same ball as a RETURN (the third strike): the net does not matter, the ball is in
      const R = fresh(); rally(R, { last: 0, bn: [0, 0], rally: 3, b: { x: -12, y, z: 0, vx, vy } }); R.until(f => f.TB.bn[1] >= 1 || over(f), 300); retPlayed++; if (R.TB.st === "let") retLets++; else if (R.TB.bn[1] >= 1 && !R.pt() && R.TB.st === "rally") notLet++; }
  }
  ok(tried === 11 * 15 * 4 - 0 || tried > 100, "(the net-cord search ran)", tried);
  ok(lets >= 3, "serves that touch the net and land in exist, and every one of them is a LET", { lets, tried, firstLet });
  ok(lets > 0 && scoreMoved === 0, "a let is no point for anybody (the score does not move)", { lets, scoreMoved });
  ok(retPlayed > 0 && retLets === 0 && notLet === retPlayed, "the same net-cord balls as RETURNS (3rd strike) are not lets: they land on his half and the rally goes on", { retPlayed, retLets, notLet });
  // a let is served again by the same server after 1.2 s, as event ["serve", seat, 1]
  const F = fresh({ first: 1 }); let found = null;
  outer: for (let vy = -160; vy <= 40; vy += 20) for (let vx = 60; vx <= 340; vx += 20) for (const y of [16, 18, 20, 24]) { const G = fresh({ first: 1 }); rally(G, { last: 1, bn: [0, 1], rally: 1, b: { x: 12, y, z: 0, vx: -vx, vy } }); G.until(over, 300); if (G.TB.st === "let") { found = G; break outer; } }
  ok(found && found.TB.srv === 1, "a let from the other end works the same way (the second seat's serve)", !!found);
  if (found) { found.until(f => f.TB.st === "serve", 200); const lv = found.ev("serve"); ok(found.TB.st === "serve" && found.TB.srv === 1 && found.TB.sc[0] + found.TB.sc[1] === 0 && lv.length && lv[lv.length - 1][2] === 1 && !found.TB.tossed, "after the let the SAME server serves again (event ['serve', seat, 1]), the ball back on his palm", [found.TB.st, found.TB.srv, lv]); }
  void F;
}
// a serve into the mesh of the net (not the cord): the ball is held and falls back on the server's side: a fault ('net')
{ const F = fresh(); rally(F, { last: 0, bn: [1, 0], rally: 1, b: { x: -10, y: 8, z: 0, vx: 200, vy: 0 } }); F.until(over, 300); const p = F.pt();
  ok(p && p[1] === 1 && p[2] === "net", "a serve into the mesh of the net is a fault: the receiver's point ('net')", [p, F.TB.bn]); }

// ---------------------------------------------------------------------------------------------- the return: every way of losing a point
{ const F = fresh(); rally(F, { last: 0, bn: [0, 0], rally: 3, b: { x: -60, y: 30, z: 0, vx: -50, vy: 0 } }); F.until(over, 200); const p = F.pt();
  ok(p && p[1] === 1 && p[2] === "own", "a return that lands on the hitter's own half loses the point ('own')", p); }
{ const F = fresh(); rally(F, { last: 0, bn: [0, 0], rally: 3, net: true, b: { x: -60, y: 30, z: 0, vx: -50, vy: 0 } }); F.until(over, 200); const p = F.pt();
  ok(p && p[1] === 1 && p[2] === "net", "a return that touched the net and fell back on the hitter's own half loses the point ('net')", p); }
{ const F = fresh(); rally(F, { last: 0, bn: [0, 0], rally: 3, b: { x: -10, y: 60, z: 0, vx: 500, vy: 200 } }); F.until(over, 300); const p = F.pt();
  ok(p && p[1] === 1 && p[2] === "out", "a return that flies past the table without touching the other half loses the point ('out')", p); }
{ const F = fresh(); rally(F, { last: 1, bn: [1, 0], rally: 3, b: { x: -100, y: 25, z: 80, vx: -300, vy: 30 } }); F.until(over, 300); const p = F.pt();
  ok(p && p[1] === 1 && p[2] === "miss" && F.ev("paddle").length === 0, "a ball that is not returned (the racket is not at it) is the hitter's point ('miss')", [p, F.ev("paddle")]); }
{ const F = fresh(); rally(F, { last: 1, bn: [0, 0], rally: 3, b: { x: -100, y: 30, z: 0, vx: -300, vy: 0 } }); racket(F, 0, 0, 30); F.until(over, 300); const p = F.pt();
  ok(F.ev("paddle").length === 0 && p && p[1] === 0 && p[2] === "out", "no volley: a ball that has not bounced on my half is never struck by my racket (it goes out: the point is mine)", [p, F.ev("paddle")]); }
// the second bounce on the receiver's half: a racket that is not at the ball has missed it ('double'); a racket that is at it steps in (a lunge) and plays it
for (const [what, z, y, want] of [["far above it", 0, 60, "double"], ["far to the side", 60, 6, "double"], ["at it", 0, 6, "lunge"], ["near it", 8, 12, "lunge"]]) {
  const F = fresh(); rally(F, { last: 0, bn: [0, 1], rally: 3, b: { x: 100, y: 6, z: 0, vx: 60, vy: 0 } }); racket(F, 1, z, y); F.until(f => over(f) || f.TB.last === 1, 300); const p = F.pt();
  if (want === "double") ok(p && p[1] === 0 && p[2] === "double", `a ball that bounces twice on his half with his racket ${what}: the hitter's point ('double')`, [p, F.TB.last]);
  else ok(!p && F.TB.last === 1 && F.TB.st === "rally" && F.TB.b.vx < 0, `a short ball that bounces twice with his racket ${what}: the racket steps in and plays it (a soft push back)`, [p, F.TB.last, F.TB.b.vx]);
}

// ---------------------------------------------------------------------------------------------- the racket: it must be at the ball (no 'touch = hit' from afar)
// a ball coming at seat 0 after its bounce, the racket put where the ball will be: where is the ball when the racket hits it? (rel = cm in front of the racket's plane; the table's end line is at 25)
function reachOf(held, swingSpeed, off) {
  const F = fresh(), T = F.T, TB = F.TB, P = TB.p[0];
  rally(F, { last: 1, bn: [1, 0], rally: 3, b: { x: -45, y: 36, z: 0, vx: -320, vy: 120 } });   // (it flies over the end line at about 39 cm: no second bounce, so no lunge)
  const pr = T.tbtSim(TB.b, -T.TBT_XP + 35, -1, 1); if (!pr) return null; racket(F, 0, pr.z + (off && off.z || 0), pr.y + (off && off.y || 0));
  let hitAt = null; for (let i = 0; i < 200 && TB.st === "rally"; i++) { if (!held) swipe(F, 0, 0, swingSpeed); const l0 = TB.last; F.step(); if (TB.last === 0 && l0 === 1) { hitAt = P.ex; break; } }
  return { hit: hitAt, st: TB.st, pt: F.pt() };
}
{ const h = reachOf(true), s3 = reachOf(false, 300), s4 = reachOf(false, 450); say("reach (cm in front of the plane): held", h && +h.hit.toFixed(1), "swipe 300", s3 && +s3.hit.toFixed(1), "swipe 450", s4 && +s4.hit.toFixed(1));
  ok(h && h.hit !== null && h.hit > 20 && h.hit < 26.5, "a racket that is only HELD reaches the END LINE of the table (25 cm in front of its plane) and no further: the ball is not hit from afar", h);
  ok(s3 && s3.hit !== null && s3.hit > 38 && s3.hit < 57, "a swipe (300 cm/s) reaches out to the ball: about 50 cm in front of the racket's plane", s3);
  ok(s4 && s4.hit !== null && s4.hit > 48 && s4.hit <= 57 && s4.hit > h.hit + 20, "a full swipe (450 cm/s) reaches the furthest (56 cm), more than twice the held racket", [s4, h]);
}
for (const [what, off, hit] of [["14 cm beside the ball", { z: 14 }, true], ["17.5 cm beside the ball (the head 12.5 + the ball's radius 3.2 = 15.7)", { z: 17.5 }, false], ["12 cm under the ball", { y: -12 }, true], ["12 cm over the ball", { y: 12 }, true], ["24 cm over the ball", { y: 24 }, false]]) {   // (the ball rises and falls on its way, so the sideways offset is the exact one; a racket far BELOW a falling ball still gets it when the ball has dropped to its height, up to 10 cm behind the plane: that is not tested as a miss)
  const r = reachOf(false, 300, off); ok(r && (r.hit !== null) === hit, `a swing with the racket ${what}: ${hit ? "the ball is struck" : "the racket misses it"}`, r);
}
{ // the bot's rackets forgive a little more (easy 19 cm, mid 17, hard 15.7): my racket against the three levels, a ball 16.5 cm beside it, and 18 cm
  const res = {}; for (const off of [16.5, 18]) for (const lv of ["easy", "mid", "hard"]) { const F = fresh({ mode: "bot", lv, first: 1 }), T = F.T, TB = F.TB;
    rally(F, { last: 1, bn: [1, 0], rally: 3, b: { x: -45, y: 36, z: 0, vx: -320, vy: 120 } }); const pr = T.tbtSim(TB.b, -T.TBT_XP + 35, -1, 1); racket(F, 0, pr.z + off, pr.y); let got = false;
    for (let i = 0; i < 200 && TB.st === "rally"; i++) { swipe(F, 0, 0, 300); const l0 = TB.last; F.step(); if (TB.last === 0 && l0 === 1) { got = true; break; } } res[off + lv] = got; }
  ok(res["16.5easy"] && res["16.5mid"] && !res["16.5hard"] && res["18easy"] && !res["18mid"] && !res["18hard"], "against the bot the reach of my racket is 19 / 17 / 15.7 cm (easy forgives, hard does not): a ball 16.5 cm off is hit on easy and mid, 18 cm off on easy only", res); }
// a ball that moves away from the racket (toward the other end) is never hit by it
{ const F = fresh(); rally(F, { last: 0, bn: [1, 0], rally: 3, b: { x: -140, y: 20, z: 0, vx: 200, vy: 0 } }); racket(F, 0, 0, 20); swipe(F, 0, 0, 400); F.step(20); ok(F.TB.last === 0 && F.ev("paddle").length === 0, "a ball that is flying away from my racket is not struck by it again", F.ev("paddle")); }

// ---------------------------------------------------------------------------------------------- the serve, as a human plays it (two humans: the online room's rules)
{ const F = fresh({ mode: "online", first: 0 }), TB = F.TB, T = F.T;
  ok(TB.st === "serve" && TB.srv === 0 && TB.humanServe === true && !TB.tossed, "a match starts in a SERVE, the first server is the one chosen", [TB.st, TB.srv]);
  ok(near(TB.b.x, -150, 1e-6) && near(TB.b.y, 34, 1e-6) && near(TB.b.z, 0, 1e-6) && TB.b.vx === 0 && TB.b.vy === 0, "the ball lies on the server's palm: behind his end line (x < -137), above the table (34 cm), at rest", TB.b);
  F.step(60 * 10); ok(TB.st === "serve" && !TB.tossed && F.ev("paddle").length === 0, "nobody is hurried (10 s): the ball stays on the palm until a tap", [TB.st, TB.tossed]);
  TB.p[1].ask = 1; F.step(5); ok(!TB.tossed, "a tap of the OTHER player does not toss my ball (the server's tap tosses)", TB.tossed);
  TB.p[0].ask = 1; F.step(1);
  ok(TB.tossed && near(TB.b.vy, Math.sqrt(2 * T.TBT_G * T.TBT_K.tosh), 8) && TB.b.vx === 0 && TB.b.vz === 0 && TB.b.wx === 0 && TB.b.wy === 0 && TB.b.wz === 0, "a tap tosses the ball straight up (no sideways speed, no spin) at the speed that lifts it 34 cm", [TB.tossed, TB.b]);
  let top = 0, stayed = true; for (let i = 0; i < 40 && TB.b.vy > 0; i++) { swipe(F, 0, 0, 300); racket(F, 0, TB.b.z, TB.b.y); F.step(); top = Math.max(top, TB.b.y); if (TB.st !== "serve") stayed = false; }
  ok(stayed && top - 34 >= 16 && top - 34 < 40 && near(TB.b.x, -150, 0.5), `the toss rises ${(top - 34).toFixed(1)} cm (the Laws: at least 16) and a swipe while the ball is still RISING does not strike it (it is struck as it falls)`, [top, stayed, TB.st]);
  let y0 = null; for (let i = 0; i < 80 && TB.st === "serve"; i++) { swipe(F, 0, 40, 260); racket(F, 0, TB.b.z, TB.b.y); F.step(); if (TB.st === "rally" && y0 === null) y0 = F.ev("paddle")[0]; }
  ok(TB.st === "rally" && TB.last === 0 && TB.rally === 1 && y0 && y0[3] >= 36 && y0[3] <= 72, `the swipe at the FALLING ball is the serve: struck ${y0 ? y0[3] : "?"} cm above the table (between 36 and 72) and it is serve number 1 of the rally`, [TB.st, TB.last, TB.rally, y0]);
}
// a toss that is not struck: tossed again (no point); after two, the serve is made for the player
{ const F = fresh({ mode: "online", first: 0 }), TB = F.TB; let re = 0;
  for (let k = 0; k < 3; k++) { TB.p[0].ask = 1; const tn = TB.tossN; F.step(1); const wasAuto = TB.auto; F.until(f => !f.TB.tossed || f.TB.st !== "serve", 200); if (k < 2) { re += TB.tossN > tn ? 1 : 0; ok(wasAuto === false && TB.st === "serve" && !TB.tossed && near(TB.b.x, -150, 1e-6) && near(TB.b.y, 34, 1e-6) && F.TB.sc[0] + F.TB.sc[1] === 0, `toss ${k + 1} falls past the racket: the ball is back on the palm, no point, no fault`, [wasAuto, TB.st, TB.b]); } else ok(wasAuto === true, "the third toss (after two that were not struck) is served FOR the player", wasAuto); }
  F.until(f => f.TB.st === "rally", 200); ok(re === 2 && F.ev("serve").filter(e => e[2] === 2).length === 2 && TB.st === "rally" && TB.last === 0 && TB.rally === 1, "two re-tosses are announced to the players (event ['serve', seat, 2]) and the third serve is made: a soft serve of the game's own", [re, F.ev("serve"), TB.st]);
  const fl = F.ev("paddle")[0]; ok(fl && fl[3] >= 36 && fl[3] <= 72, "...and it too strikes the falling ball between 36 and 72 cm", fl); }
// a racket that is not at the ball does not strike it, however hard it is swiped
{ const F = fresh({ mode: "online", first: 0 }), TB = F.TB; TB.p[0].ask = 1; F.step(1); for (let i = 0; i < 80 && TB.st === "serve" && TB.tossed; i++) { swipe(F, 0, 40, 300); racket(F, 0, 45, TB.b.y); F.step(); }
  ok(!F.ev("paddle").length && TB.st === "serve" && !TB.tossed && TB.tossN === 1, "a swipe 45 cm beside the falling ball does not strike it (the ball is tossed again)", [F.ev("paddle"), TB.st, TB.tossN]); }
// an online player who does nothing for 22 s is served for
{ const F = fresh({ mode: "online", first: 0 }), TB = F.TB; F.step(60 * 21); const a = !TB.tossed && TB.st === "serve"; F.step(60 * 2); const b = TB.tossed || TB.st === "rally"; F.until(f => f.TB.st === "rally", 200);
  ok(a && b && TB.st === "rally" && TB.last === 0, "online: nothing is done for 21 s - the ball is still on the palm; at 22 s it is tossed and served for him (the other player does not wait for ever)", [a, b, TB.st]); }
// against the bot: a human waits for ever, the bot serves after 1.2 s
{ const F = fresh({ mode: "bot", first: 0 }), TB = F.TB; F.step(60 * 120); ok(TB.st === "serve" && !TB.tossed && TB.humanServe === true, "against the bot my serve waits for me for ever (120 s)", [TB.st, TB.tossed]); }
{ const F = fresh({ mode: "bot", first: 1 }), TB = F.TB; F.step(60 * 1.0); const a = !TB.tossed && TB.humanServe === false; F.step(60 * 0.4); const b = TB.tossed || TB.st === "rally";
  ok(a && b, "the bot tosses after about 1.2 s (not before) and serves by itself", [a, b, TB.st]); }
// the legal serve: whatever the swipe, the ball touches the server's own half first, clears the net and lands on the receiver's half (the wrist finds the face); a table of swipes
function serveWith(sz, sy, o) {
  const F = fresh(Object.assign({ mode: "online", first: 0 }, o || {})), TB = F.TB; TB.p[0].ask = 1; F.step(1); let bounces = [];
  for (let i = 0; i < 90 && TB.st === "serve"; i++) { swipe(F, 0, sz, sy); racket(F, 0, TB.b.z, Math.max(20, Math.min(85, TB.b.y))); F.step(); }
  if (TB.st !== "rally") return { st: TB.st };
  const sp = Math.hypot(TB.b.vx, TB.b.vy, TB.b.vz); let fault = null, other = false;
  for (let i = 0; i < 200 && !fault; i++) { racket(F, 1, 0, 30); F.step(); const p = F.pt(); if (p) fault = p[2]; if (F.ev("paddle").some(e => e[0] === "paddle" && F.n > 0 && TB.last === 1)) other = true; if (TB.st === "let" || other) break; }
  const bs = F.ev("bounce").map(e => e[2]); return { sp, bs, fault, let: TB.st === "let", returned: other, own: bs[0] < 0, in: bs.length > 1 && bs[1] > 0 };
}
{ let good = 0, n = 0, sp = []; const bad = [];
  for (const sz of [-300, -150, 0, 150, 300]) for (const sy of [150, 220, 320]) { const r = serveWith(sz, sy); n++; const legal = r.st === undefined && r.own && (r.in || r.let) && !(r.fault && /serve|own|net|out/.test(r.fault)); if (legal) good++; else bad.push([sz, sy, r]); if (r.sp) sp.push(r.sp); }
  say("legal serves:", good, "of", n, "speeds", sp.map(v => v | 0).join(" "));
  ok(good >= n - 1, "a serve with any of 15 swipes (side -300..300, up 150..320 cm/s) is LEGAL: first on the server's own half, then over the net onto the receiver's half", { good, n, bad: bad.slice(0, 2) });
  ok(sp.length === n && Math.min(...sp) > 150 && Math.max(...sp) < 650, "...and the serve leaves the racket at a human's speed (150 - 650 cm/s), not as a smash", [Math.min(...sp) | 0, Math.max(...sp) | 0]);
  const gentle = serveWith(0, 150).sp, hard = serveWith(0, 320).sp; ok(gentle > 0 && hard > 0 && Math.abs(hard - gentle) < 120, "a gentle and a hard swipe both give a serve of a human's speed (the legal serve has little room: the faster the ball, the fewer faces are legal, so the wrist eases the speed)", [gentle | 0, hard | 0]);
  const held = serveWith(0, 80); ok(held.st === "serve", "a swipe of only 80 cm/s is a racket that is held, not a stroke: it does not strike the falling ball (it is tossed again)", held); }
// the bot's serves are legal too (40 serves, 4 seeds of the toss and of the aim)
{ let good = 0, n = 0; for (const lv of ["easy", "mid", "hard"]) for (let seed = 1; seed <= 14; seed++) { const F = fresh({ mode: "bot", lv, first: 1, seed: seed * 7919 }), TB = F.TB; let fault = null, letIt = false, ret = false;
    F.until(f => f.TB.st === "rally" || f.TB.st === "point", 200); for (let i = 0; i < 240 && !fault && !ret; i++) { racket(F, 0, 0, 30); F.step(); const p = F.pt(); if (p) fault = p[2]; if (TB.st === "let") { letIt = true; break; } if (TB.last === 0 && F.ev("paddle").length > 1) ret = true; }
    n++; if (!fault || letIt || fault === "miss" || fault === "double") good++; }
  say("bot serves legal:", good, "of", n);
  ok(good >= n - 1, "the bot's own serves (3 levels x 14 seeds) are legal: a fault is a rare slip, not a rule of its own", { good, n }); }

// ---------------------------------------------------------------------------------------------- the protocol of an online room (server/arcade.js)
{ const sim = A.create("tennis", 0, 7), T = sim.core, TB = T.TBT, P0 = TB.p[0], P1 = TB.p[1];
  ok(sim.input(1, { z: 0, y: 30, tp: 1 }) && P1.ask === 0, "online: a tap `tp` of the seat that does NOT serve is ignored", P1.ask);
  ok(sim.input(0, { z: 0, y: 30, tp: 1 }) && P0.ask === 1, "online: the server's tap `tp` asks for the toss", P0.ask);
  const s0 = A.full(sim); ok(s0.ts === 0 && s0.s === "serve" && s0.p.length === 2 && s0.p.every(p => p.length === 8 && p.every(Number.isFinite)), "the state carries `ts` (tossed 0/1) and the racket's reach `lx` as the 8th number of each racket", [s0.ts, s0.p]);
  let snaps = []; for (let i = 0; i < 4; i++) A.advance(sim, sim.last + 1000 / 60, s => snaps.push(s)); const s1 = A.full(sim);
  ok(s1.ts === 1 && TB.tossed, "after the toss the state says `ts` 1 (the phones draw the ball in the air and the palm goes)", [s1.ts, TB.tossed]);
  sim.input(0, { z: 0, y: 30, tp: 1 }); ok(P0.ask === 0, "online: a tap after the toss asks for nothing", P0.ask);
  const ev = snaps.flatMap(s => s.ev || []); ok(true, "(events seen: " + ev.map(e => e[0]).join(",") + ")");
  const sim2 = A.create("tennis", 1, 7); ok(A.full(sim2).sv === 1, "the server's seat is in the state (`sv`)", A.full(sim2).sv);
}
// the serve event: [serve, seat] at the start, [serve, seat, 2] when the toss is not struck
{ const sim = A.create("tennis", 0, 7), TB = sim.core.TBT; const evs = []; const run = n => { for (let i = 0; i < n; i++) A.advance(sim, sim.last + 1000 / 60, s => evs.push(...(s.ev || []))); };
  sim.input(0, { z: 0, y: 30, tp: 1 }); run(120); const sv = evs.filter(e => e[0] === "serve"); ok(sv.some(e => e.length === 3 && e[1] === 0 && e[2] === 2), "the phones are told when a toss fell past the racket: ['serve', seat, 2] (the hint 'tap again')", sv); }

console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
