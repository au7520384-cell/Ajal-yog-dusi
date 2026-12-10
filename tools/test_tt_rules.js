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
//   - what a touchscreen needs, on top of the Laws (Dec 4, later: the racket lives ON THE TABLE): the finger gives only WHERE on the table the racket stands (across, and how far in front of its base line toward the net: finger up =
//     toward the net, finger down = back); the racket's HEIGHT is its own business (it rises and falls to the ball); the racket plays the ball when the ball comes to its FACE (a swept crossing of the plane it stands in) and is
//     within its reach across and up; a swipe is the stroke (power, side, spin), a racket that is only held gives a soft push; a toss that is not struck is tossed again (no point), after two the serve is made for the player;
//     an online player who does nothing for 22 s is served for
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
const racket = (F, k, z, lx) => { const P = F.TB.p[k]; P.z = P.tz = z; P.lx = P.lxp = P.tlx = lx === undefined ? F.T.TBT_K.pl : lx; };   // (across, and how far in front of its base line toward the net; the racket's height is its own: it rises to the ball by itself)
const swipe = (F, k, hz, hy) => { const P = F.TB.p[k]; P.hz = hz; P.hy = hy; P.hs = 0.15; };   // (what the server's `ainp` does with the finger's speed)
function rally(F, o) {   // the match is in a rally: last = who struck the ball, bn = the bounces on each half so far, rally = the strikes so far (1 = a serve)
  const TB = F.TB; TB.st = "rally"; TB.last = o.last; TB.bn = o.bn.slice(); TB.rally = o.rally; TB.net = !!o.net; TB.plan = null; TB.tossed = false; TB.stT = 1e9;
  Object.assign(TB.b, { vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }, o.b); racket(F, 0, 0); racket(F, 1, 0);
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
  ok(F.ev("paddle").length === 0 && p && p[1] === 0 && p[2] === "out", "no volley: a ball that has not bounced on my half is never struck by my racket, though the racket stands right at its path (it goes out: the point is mine)", [p, F.ev("paddle")]); }
// the EDGE (Dec 10, the owner: "in real table tennis the ball touches the table's white edge and wins the point"): a ball that clips the top of the edge of the receiver's half has landed there (ITTF); it leaves low or away and
// is hardly ever returned: the point is the hitter's, told as "edge". A ball that hits the SIDE of the table under the edge has not landed: out.
{ const F = fresh(), R = F.T.TBT_R, L2 = F.T.TBT_L / 2; rally(F, { last: 1, bn: [0, 0], rally: 3, b: { x: -L2 - 0.5 * R, y: 25, z: 60, vx: 0, vy: -150 } }); F.until(over, 300); const p = F.pt(), ed = F.ev("edge");
  ok(ed.length >= 1 && p && p[1] === 1 && p[2] === "edge" && F.ev("paddle").length === 0, "a ball that clips the edge of my half (its centre 1.1 cm beyond my end line) and is not returned is the hitter's point: 'edge' (the phones are told: ['edge', speed, x, y, z])", [p, ed]); }
{ const F = fresh(), R = F.T.TBT_R, L2 = F.T.TBT_L / 2; rally(F, { last: 1, bn: [0, 0], rally: 3, b: { x: -L2 - 0.5 * R, y: 25, z: 60, vx: 0, vy: -150 } }); F.until(F => F.ev("edge").length > 0, 300);
  ok(F.TB.bn[0] === 1 && F.TB.st === "rally", "...the edge counts as the ball's bounce on my half (the rally goes on: I may still return it)", [F.TB.bn, F.TB.st]); }
{ const F = fresh(), R = F.T.TBT_R, L2 = F.T.TBT_L / 2; rally(F, { last: 0, bn: [0, 0], rally: 3, b: { x: 60, y: -0.5 * R, z: F.T.TBT_W / 2 + 6, vx: 200, vy: 0, vz: -300 } }); F.until(over, 300); const p = F.pt();
  ok(F.ev("edge").length >= 1 && F.TB.bn[1] === 0 && p && p[1] === 1 && p[2] === "out", "a ball that hits the SIDE of the other half under its edge (a wide ball curving in, below the top) has not landed: it is out (the hitter loses the point), though it is heard", [p, F.TB.bn, F.ev("edge")]); }
{ const F = fresh(), R = F.T.TBT_R, L2 = F.T.TBT_L / 2; rally(F, { last: 1, bn: [1, 0], rally: 3, b: { x: -100, y: 25, z: 80, vx: -300, vy: 30 } }); F.until(over, 300); const p = F.pt();
  ok(p && p[2] === "miss", "a ball that bounced on the table itself and is not returned is still a plain 'miss' (not an edge)", p); }
// the second bounce on the receiver's half: a racket that is not at the ball has missed it ('double'); a racket that is at it steps in (a lunge: the ball is at its face or at most 28 cm in front of it) and plays it
// (the ball bounces the second time at about x = 105: racket 1 stands in the plane x = 162 - lx; the height is the racket's own)
for (const [what, z, lx, want] of [["too far back (45 cm behind the ball)", 0, 12, "double"], ["far to the side", 60, 40, "double"], ["20 cm behind it", 0, 37, "lunge"], ["right under it", 0, 57, "lunge"], ["8 cm to the side of it", 8, 37, "lunge"]]) {
  const F = fresh(); rally(F, { last: 0, bn: [0, 1], rally: 3, b: { x: 100, y: 3.3, z: 0, vx: 60, vy: 0 } }); racket(F, 1, z, lx);   // (y 3.3: the ball is 1.1 cm above the table, TBT_R 2.2: with the game's gravity (300) it comes down in 0.085 s, 5 cm on)
 F.until(f => over(f) || f.TB.last === 1, 300); const p = F.pt();
  if (want === "double") ok(p && p[1] === 0 && p[2] === "double", `a ball that bounces twice on his half with his racket ${what}: the hitter's point ('double')`, [p, F.TB.last]);
  else ok(!p && F.TB.last === 1 && F.TB.st === "rally" && F.TB.b.vx < 0, `a short ball that bounces twice with his racket ${what}: the racket steps in and plays it (a soft push back)`, [p, F.TB.last, F.TB.b.vx]);
}

// ---------------------------------------------------------------------------------------------- the racket stands ON THE TABLE and plays the ball when the ball comes to its face
// a ball flies at seat 0 after its bounce (it clears the end line at about 39 cm: no second bounce, so no lunge); the racket stands lx cm in front of its base line, at the z where the ball will cross its plane (+ an offset);
// its height is its own business. o.swing: the speed of a finger's swipe (cm/s), none = a racket that is only held
function incoming(o) {
  o = o || {}; const F = fresh({ mode: o.mode || "online", lv: o.lv || "mid", first: 1 }), T = F.T, TB = F.TB, P = TB.p[0];
  rally(F, { last: 1, bn: [1, 0], rally: 3, b: { x: -45, y: 36, z: 0, vx: -320, vy: 120 } });
  const lx = o.lx === undefined ? 35 : o.lx, c = T.tbtCross(T.tbtPath(0), 0, lx); if (!c) return null;
  racket(F, 0, c.z + (o.z || 0), lx); P.y = c.y;
  let hit = null, ymax = 0; for (let i = 0; i < 200 && TB.st === "rally"; i++) { if (o.swing) swipe(F, 0, 0, o.swing); const l0 = TB.last; F.step(); ymax = Math.max(ymax, P.y); if (TB.last === 0 && l0 === 1) { hit = { lx: P.ex, y: TB.fx ? TB.fx.y : null, py: P.y }; break; } }
  return { c, hit, st: TB.st, pt: F.pt(), F, ymax };
}
{ const F = fresh(), P = F.TB.p[0]; ok(!("ty" in P) && "tlx" in P && "tz" in P, "the racket has two inputs, `tz` (across) and `tlx` (along the table): there is no input for its height", Object.keys(P));
  ok(F.T.TBT_LX0 >= 10 && F.T.TBT_LX0 <= 25 && F.T.TBT_LX1 >= 140 && F.T.TBT_LX1 <= 162, "a player's racket can stand from just behind the END LINE (lx 25) - not 47 cm behind it, off the table (the owner, Dec 4) - to the net's side (lx " + F.T.TBT_LX0 + " .. " + F.T.TBT_LX1 + ")", [F.T.TBT_LX0, F.T.TBT_LX1]);
  ok(F.T.TBT_ZM >= 70 && F.T.TBT_ZM <= 85 && F.T.TBT_K.pl >= 25 && F.T.TBT_K.pl <= 45 && F.T.TBT_LXB < 0, "...at most " + F.T.TBT_ZM + " cm to either side (the table is 76), it waits OVER the table (lx " + F.T.TBT_K.pl + "); only the bot's racket may go further back (lx " + F.T.TBT_LXB + ")", [F.T.TBT_ZM, F.T.TBT_K.pl, F.T.TBT_LXB]); }
// where the racket stands, it plays the ball that comes to its face: at its base line, over the end line, over the table; the swipe or not, it is struck at the racket's own depth
for (const lx of [26, 40, 60, 90]) for (const sw of [0, 300]) {
  const r = incoming({ lx, swing: sw }); ok(r && r.hit && Math.abs(r.hit.lx - lx) <= 3 && r.F.TB.last === 0, `a racket ${lx} cm in front of its base line ${sw ? "swung" : "held"}: the ball that comes to its face is struck there (at lx ${r && r.hit ? r.hit.lx.toFixed(1) : "?"})`, r && [r.c, r.hit, r.st]);
}
// a racket that is only HELD returns the ball with a soft push: over the net, onto his half (the wrist makes the face): no fault of its own
for (const lx of [20, 35, 60]) {
  const r = incoming({ lx }); if (!r || !r.hit) { ok(false, "held racket at " + lx + ": no hit", r); continue; } const F = r.F; F.until(f => f.TB.bn[1] >= 1 || over(f), 300);
  ok(F.TB.bn[1] >= 1 && F.TB.st === "rally" && !F.pt(), `a racket that is only held (lx ${lx}) returns the ball with a soft push: it lands on his half, no fault`, [F.TB.bn, F.TB.st, F.pt()]);
}
// the offsets: the racket's head is 12.5 cm + the ball's radius 3.2 = 15.7 cm: the aperture is round across and up; here across
for (const [what, off, hit] of [["14 cm beside the ball", 14, true], ["-14 cm beside the ball (the other side)", -14, true], ["17.5 cm beside the ball (the head 12.5 + the ball's radius 3.2 = 15.7)", 17.5, false], ["30 cm beside the ball", 30, false]]) for (const lx of [35, 70]) {
  const r = incoming({ lx, z: off, swing: 300 }); ok(r && (r.hit !== null) === hit, `a swing with the racket ${what}, at lx ${lx}: ${hit ? "the ball is struck" : "the racket misses it"}`, r && [r.c, r.hit]);
}
{ // the HEIGHT is the racket's own: the ball crosses the racket's plane at about 40 cm, the racket (waiting at 22) has risen to it when the ball comes: at the hit its height is the ball's height (+- 2 cm)
  for (const lx of [20, 35, 70]) { const F = fresh({ first: 1 }), T = F.T, TB = F.TB, P = TB.p[0]; rally(F, { last: 1, bn: [1, 0], rally: 3, b: { x: -45, y: 36, z: 0, vx: -320, vy: 120 } });
    const c = T.tbtCross(T.tbtPath(0), 0, lx); racket(F, 0, c.z, lx); P.y = 22; let py = null, by = null; for (let i = 0; i < 200 && TB.st === "rally"; i++) { const l0 = TB.last; F.step(); if (TB.last === 0 && l0 === 1) { py = P.y; by = TB.fx.y; break; } }
    ok(py !== null && Math.abs(py - by) <= 2.5 && Math.abs(by - c.y) < 3, `the racket at lx ${lx} rises by itself from 22 cm to the ball (${c.y.toFixed(1)} cm there): at the hit it is at ${py !== null ? py.toFixed(1) : "?"} cm`, [py, by, c.y]); }
}
{ // the bot's levels forgive a little more (easy 19 cm, mid 17, hard 15.7): my racket against the three levels, a ball 16.5 cm beside it, and 18 cm
  const res = {}; for (const off of [16.5, 18]) for (const lv of ["easy", "mid", "hard"]) { const r = incoming({ mode: "bot", lv, z: off, swing: 300 }); res[off + lv] = !!(r && r.hit); }
  ok(res["16.5easy"] && res["16.5mid"] && !res["16.5hard"] && res["18easy"] && !res["18mid"] && !res["18hard"], "against the bot the reach of my racket is 19 / 17 / 15.7 cm (easy forgives, hard does not): a ball 16.5 cm off is hit on easy and mid, 18 cm off on easy only", res); }
// a ball that moves away from the racket (toward the other end) is never hit by it
{ const F = fresh(); rally(F, { last: 0, bn: [1, 0], rally: 3, b: { x: -140, y: 20, z: 0, vx: 200, vy: 0 } }); racket(F, 0, 0, 20); swipe(F, 0, 0, 400); F.step(20); ok(F.TB.last === 0 && F.ev("paddle").length === 0, "a ball that is flying away from my racket is not struck by it again", F.ev("paddle")); }

// ---------------------------------------------------------------------------------------------- the racket SLIDES ALONG THE TABLE (Dec 4, the owner: 'when the ball is placed in front of the net the racket rises instead of going next to it ...
// push the racket toward the net and it goes toward the net, pull down and it goes away from the net; make it easy for me, but like a real championship')
{ // the finger's two numbers drive the racket along the table and across it: toward the net (tlx up) and back (tlx down); its height never follows a finger: it stays where it waits (22 cm) while no ball comes
  const F = fresh({ mode: "online", first: 1 }), TB = F.TB, P = TB.p[0]; let ymax = 0, ymin = 99; const run = n => { for (let i = 0; i < n; i++) { F.step(); ymax = Math.max(ymax, P.y); ymin = Math.min(ymin, P.y); } };
  P.tlx = 100; run(60); const a = P.lx; P.tlx = 30; run(60); const b = P.lx; P.tlx = 150; P.tz = 40; run(60); const c = [P.lx, P.z]; P.tlx = -40; run(60); const d = P.lx; P.tz = 500; run(60); const e = P.z; P.tz = -500; run(60); const e2 = P.z;
  ok(near(a, 100, 1) && near(b, 30, 1) && near(c[0], 150, 1) && near(c[1], 40, 1), "the finger's `tlx` moves the racket along the table (up the screen = toward the net: 100 -> 30 -> 150 cm in front of its base line), `tz` across", [a, b, c]);
  ok(near(e, F.T.TBT_ZM, 0.5) && near(e2, -F.T.TBT_ZM, 0.5), "a finger far to the side of the table keeps the racket at most " + F.T.TBT_ZM + " cm from the middle (it does not leave the table's side)", [e, e2]);
  ok(near(d, F.T.TBT_LX0, 1), "pulled right back, the racket stops just behind the end line (lx " + F.T.TBT_LX0 + "), it does not go on to the screen's edge", d);
  ok(ymax - 22 < 0.01 && 22 - ymin < 0.01, "while no ball comes the racket's height stays at its waiting height (22 cm) wherever it stands on the table: pushing it toward the net does not lift it", [ymin, ymax]);
  P.tlx = 1000; run(60); ok(P.lx <= F.T.TBT_LX1 + 1e-9, "a finger far beyond the table's end cannot take the racket past the net's side (lx <= " + F.T.TBT_LX1 + ")", P.lx);
}
// a ball that comes WIDE of the table (it bounced near my left corner and flies on to the left: it crosses my racket's plane about 100 cm from the middle). The owner, Dec 10: "I go for the ball at the corner and the racket does
// not get there": a racket that stops at the table's side (TBT_ZM) cannot reach it; now, while that ball is coming and the finger is out on that side, it reaches out (at most TBT_ZW) and plays it
function wide(tz, o) {
  o = o || {}; const F = fresh({ mode: "online", first: 1 }), T = F.T, TB = F.TB, P = TB.p[0]; rally(F, { last: 1, bn: [1, 0], rally: 3, b: { x: -45, y: 36, z: -55, vx: -320, vy: 120, vz: -150 } });
  const c = T.tbtCross(T.tbtPath(0), 0, 35); racket(F, 0, -40, 35); P.tz = tz; let zmax = 0, hit = null;
  for (let i = 0; i < 200 && TB.st === "rally"; i++) { if (o.swing) swipe(F, 0, 0, o.swing); const l0 = TB.last; F.step(); zmax = Math.max(zmax, Math.abs(P.z)); if (TB.last === 0 && l0 === 1) { hit = { z: TB.fx.z }; break; } }
  return { c, hit, zmax, F, st: TB.st };
}
{ const T = fresh().T, a = wide(-140), b = wide(-72), c = wide(60), d = wide(-140, { swing: 300 }), e = wide(-100);
  ok(a.c && a.c.z < -T.TBT_ZM - T.TBT_PR + 2 && a.c.z > -T.TBT_ZW - 10, "the ball of this test crosses my racket's plane " + (a.c ? Math.round(-a.c.z) : "?") + " cm to the left: beyond the reach of a racket at the table's side (" + T.TBT_ZM + " + " + T.TBT_PR + "), within " + T.TBT_ZW, a.c);
  ok(T.TBT_ZW > T.TBT_ZM + 20 && T.TBT_ZW <= 115, "a racket may reach out " + (T.TBT_ZW - 76) + " cm beside the table for such a ball (TBT_ZW " + T.TBT_ZW + "; at rest it stays within TBT_ZM " + T.TBT_ZM + ")", [T.TBT_ZM, T.TBT_ZW]);
  ok(a.hit && a.zmax > T.TBT_ZM + 5 && a.zmax <= T.TBT_ZW + 1e-9, "a finger far out on the left: the racket reaches out to the wide ball (to " + Math.round(a.zmax) + " cm) and plays it", [a.hit, a.zmax, a.st]);
  ok(e.hit && e.zmax > T.TBT_ZM + 5 && Math.abs(e.zmax - 100) < 1, "a finger out beside the table where the ball comes (100 cm): the racket follows it there and plays the ball", [e.hit, e.zmax]);
  ok(!b.hit && b.zmax <= T.TBT_ZM + 1e-9, "a finger at the table's edge (72 cm) keeps the racket at the table: it does not aim at the wide ball by itself (two rackets waving at the edges must still lose points)", [b.hit, b.zmax]);
  ok(!c.hit && c.zmax <= T.TBT_ZM + 1e-9, "a finger on the OTHER side: the racket does not run out after the ball by itself (the player chose the wrong side)", [c.hit, c.zmax]);
  ok(d.hit && d.F.TB.last === 0, "swung, the wide ball is returned as well", [d.hit, d.st]);
}
{ // a finger far to the side while the ball goes to the OTHER racket (or no ball comes): the racket still stops at the table's side
  const F = fresh({ mode: "online", first: 1 }), TB = F.TB, P = TB.p[0]; rally(F, { last: 0, bn: [0, 0], rally: 3, b: { x: -100, y: 30, z: -60, vx: 320, vy: 100, vz: -100 } }); P.tz = -500; F.step(40);
  ok(Math.abs(P.z) <= F.T.TBT_ZM + 1e-9, "while my own ball flies away from me a finger far to the side keeps my racket at the table's side (" + F.T.TBT_ZM + ")", P.z); }
// a short ball (the opponent drops it just over the net: it bounces a second time 59 cm from the net): the racket slides along the table to it and does NOT rise
function drop(o) {   // o: the finger's depth `lx` and across `z`; the ball bounces first at x = -30 and a second time at about x = -59 (lx 103)
  const F = fresh({ mode: o.mode || "online", first: 1 }), TB = F.TB, T = F.T, P = TB.p[0]; rally(F, { last: 1, bn: [1, 0], rally: 3, b: { x: -30, y: 6, z: 0, vx: -60, vy: 65 } }); racket(F, 0, o.z || 0, o.lx); const sr = T.tbtStretch(T.tbtPath(0), 0);
  let ymax = 0, lxMax = 0, hit = null; for (let i = 0; i < 200 && TB.st === "rally"; i++) { const l0 = TB.last; F.step(); ymax = Math.max(ymax, P.y); lxMax = Math.max(lxMax, P.lx); if (TB.last === 0 && l0 === 1) { hit = { lx: P.ex, y: TB.fx.y }; break; } }
  return { F, hit, ymax, lxMax, pt: F.pt(), st: TB.st, sr };
}
for (const lx of [12, 60, 100, 125, 150]) { const r = drop({ lx });
  ok(r.hit && r.hit.lx > 95 && r.F.TB.last === 0 && r.F.TB.st === "rally", `a drop shot over the net, the finger at lx ${lx} (${lx < 60 ? "back at the base line" : lx < 110 ? "half way" : "near the net"}): the racket slides to the ball (it is struck at lx ${r.hit ? r.hit.lx.toFixed(0) : "?"}) and plays it`, [r.hit, r.pt, r.st]);
  ok(r.ymax < 26, `...and it does not RISE to do it: its height stays ${r.ymax.toFixed(1)} cm at most (the ball is at ${r.hit ? r.hit.y.toFixed(0) : "?"} cm)`, r.ymax); }
{ const r = drop({ lx: 12 }); ok(r.sr && r.hit && r.hit.lx >= r.sr.lo - 1 && r.hit.lx <= r.sr.hi + 1, "the racket plays the short ball inside the stretch of its flight where it can be played (hi " + (r.sr ? r.sr.hi.toFixed(0) : "?") + " .. lo " + (r.sr ? r.sr.lo.toFixed(0) : "?") + ")", [r.sr, r.hit]); }
{ const r = drop({ lx: 12, z: 25 }); ok(!r.hit && r.pt && r.pt[1] === 1 && r.pt[2] === "double", "...but across the table the finger still matters: 25 cm beside the short ball the racket does not get it ('double': the hitter's point)", [r.hit, r.pt]); }
{ const r = drop({ lx: 12, z: 12 }); ok(r.hit, "...12 cm beside it is still inside the racket's head (15.7): played", r.hit); }
// the playable-stretch assist (a ball's picture and its shadow are not at one place on the screen: a finger a little too far forward or back still has the racket where the ball goes): the depth the finger asks for is moved INTO the stretch
{ const F = fresh({ mode: "online", first: 1 }), T = F.T, TB = F.TB, P = TB.p[0]; rally(F, { last: 1, bn: [1, 0], rally: 3, b: { x: -30, y: 6, z: 0, vx: -110, vy: 90 } }); F.step(2); const sr = T.tbtStretch(TB.path, 0); ok(sr && sr.hi > sr.lo, "a short ball has a stretch of its flight a racket can play (tbtStretch): hi > lo", sr);
  const goals = [-20, 12, 60, 110, 150].map(l => { P.tlx = l; return +T.tbtGoal(0).l.toFixed(1); });
  ok(sr && goals.every(g => g >= sr.lo + 5.9 && g <= sr.hi - 5.9), "whatever depth the finger asks (-20 .. 150), the racket is sent to a depth inside the stretch (" + (sr ? sr.lo.toFixed(0) : "?") + " .. " + (sr ? sr.hi.toFixed(0) : "?") + " minus 6 cm each side)", [goals, sr]);
  P.tlx = (sr.lo + sr.hi) / 2 + 2; ok(near(T.tbtGoal(0).l, P.tlx, 1e-9), "a finger already inside the stretch is not moved (where in the stretch is the finger's choice)", [T.tbtGoal(0).l, P.tlx]);
  // the bot's racket is placed by the bot itself: not moved by it
  const B = fresh({ mode: "bot", lv: "mid", first: 0 }); rally(B, { last: 0, bn: [0, 1], rally: 3, b: { x: 30, y: 6, z: 0, vx: 110, vy: 90 } }); B.TB.plan = { z: 0, l: 150, at: 0 }; B.step(2); const sb = B.T.tbtStretch(B.TB.path, 1);
  ok(sb && 150 > sb.hi - 6 && near(B.T.tbtGoal(1).l, 150, 1e-9), "the bot's own racket is not moved by the assist (it plans its own depth: 150 asked, 150 gone to, though the stretch ends at " + (sb ? sb.hi.toFixed(0) : "?") + ")", [B.T.tbtGoal(1).l, sb]);
}
// the stretch is only ever INSIDE the racket's own range of depths (lx from TBT_LX0 to TBT_LX1): a high ball that flies on far behind the table is not chased there (found Dec 4 by tools/test_tennis_play.js: a ball 105 cm up that came
// down 320 cm behind the table was 'returned' by a racket that had run 160 cm back: its stretch began where the ball had come down to 80 cm, far beyond anything a racket can stand at)
{ const F = fresh({ mode: "online", first: 1 }), T = F.T, TB = F.TB, P = TB.p[0]; rally(F, { last: 1, bn: [1, 0], rally: 3, b: { x: -100, y: 105, z: 0, vx: -250, vy: 300 } }); racket(F, 0, 0, 12);
  let lmin = 99, lmax = -99; for (let i = 0; i < 400 && TB.st === "rally"; i++) { F.step(); lmin = Math.min(lmin, P.lx); lmax = Math.max(lmax, P.lx); }
  ok(lmin >= T.TBT_LX0 - 1e-9 && lmax <= T.TBT_LX1 + 1e-9, "a high ball that flies on over the end line (105 cm up) does not make the racket run after it: it stays between lx " + T.TBT_LX0 + " and " + T.TBT_LX1, [lmin, lmax]);
  ok(TB.last === 1 && F.pt() && F.pt()[1] === 1 && F.pt()[2] === "miss", "...the ball is missed (a point for the one who hit it)", [TB.last, F.pt()]); }
{ let n = 0, bad = 0, rs = 7; const rnd = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff; };
  for (let i = 0; i < 300; i++) { const F = fresh({ mode: "online", first: 1, seed: 100 + i }), T = F.T, TB = F.TB; rally(F, { last: 1, bn: [1, 0], rally: 3, b: { x: -120 + rnd() * 100, y: 5 + rnd() * 120, z: (rnd() - 0.5) * 140, vx: -100 - rnd() * 600, vy: (rnd() - 0.3) * 400, vz: (rnd() - 0.5) * 200 } });
    const path = T.tbtPath(0), sr = T.tbtStretch(path, 0), nr = T.tbtNear(path, 0, 12); TB.path = path; TB.pathK = 0; n++;
    const g = T.tbtGoal(0).l, L0 = T.TBT_LX0, L1 = T.TBT_LX1;
    if ((sr && (sr.hi > L1 || sr.lo < L0)) || (nr && (nr.x < -T.TBT_XP + L0 - 1e-9 || nr.x > -T.TBT_XP + L1 + 1e-9)) || g < L0 - 1e-9 || g > L1 + 1e-9) bad++; }
  ok(n === 300 && bad === 0, "for 300 random balls the stretch, the nearest crossing and the racket's goal depth are always inside the racket's own range of depths (lx 18 .. 150)", { n, bad }); }
// a racket that stands where the ball CAN'T come (in front of its bounce) is not helped by the assist from a ball that is not coming to it
{ const F = fresh({ mode: "online", first: 1 }), T = F.T, TB = F.TB, P = TB.p[0]; P.tlx = 90; F.step(2); ok(near(T.tbtGoal(0).l, 90, 1e-9), "with no ball coming to it the racket stands where the finger says (no assist)", T.tbtGoal(0).l); }
// the contact is a SWEPT crossing of the racket's plane: a ball so fast that it jumps over the 10 cm window between two checks (here a slow phone: 15 frames a second, 23 cm per check) is still played
{ const F = fresh({ mode: "online", first: 1 }), T = F.T, TB = F.TB; rally(F, { last: 1, bn: [1, 0], rally: 3, b: { x: -117, y: 30, z: 0, vx: -1400, vy: 0 } }); racket(F, 0, 0, 40); TB.p[0].y = 30; T.tbtStep(1 / 15);
  ok(TB.last === 0 && TB.st === "rally", "a 1400 cm/s ball that goes through the racket's plane between two checks 23 cm apart is still struck (swept crossing), it does not fly through the racket", [TB.last, TB.st, TB.b.x]); }
// the ball can't be played from the front: a ball that has not yet come to the racket's plane, even right in front of it, waits for the plane
{ const F = fresh({ mode: "online", first: 1 }), TB = F.TB; rally(F, { last: 1, bn: [1, 0], rally: 3, b: { x: -80, y: 30, z: 0, vx: -60, vy: 0 } }); racket(F, 0, 0, 12); F.step(3); ok(TB.last === 1, "a ball still in front of the racket (30 cm before its plane) is not struck from afar: the racket plays it when it comes to its face", [TB.last, TB.b.x]); }

// ---------------------------------------------------------------------------------------------- a human with a finger (core only): the match is playable
// the simulated finger looks at the ball's flight (tbtPath), after a reaction time puts the racket (tz, tlx) where the ball will come, with an error of its own (6 cm across, a depth between 10 and 40 cm), and swipes through the ball
function human(o) {
  o = Object.assign({ lv: "easy", to: 5, seed: 1, rt: 0.22, sig: 6, depth: [10, 40], swipe: 220, aim: 120, idle: false, first: 0, steps: 60 * 1800 }, o || {});
  const F = fresh({ mode: "bot", lv: o.lv, to: o.to, seed: o.seed, first: o.first }), TB = F.TB, T = F.T, P = TB.p[0];
  let rs = o.seed * 7919 + 13; const r = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff; }, g = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(6.2832 * r());
  let cool = 0.4, eps = 0, lxf = 12, aimz = 0, hitT = 0, prevLast = -2, hits = 0, max = 0;
  for (let n = 0; n < o.steps && TB.st !== "over"; n++) {
    if (!o.idle) {
      if (TB.st === "serve" && TB.srv === 0) { if (!TB.tossed) { cool -= 1 / 60; if (cool <= 0) { P.ask = 1; cool = 0.6; } P.tz = 0; P.tlx = 12; } else if (TB.b.vy < 0 && TB.b.y < 66) { P.hz = (r() - 0.5) * 2 * o.aim; P.hy = o.swipe; P.hs = 0.1; } }
      else if (TB.st === "rally") {
        if (TB.last === 1 && prevLast !== 1) { eps = g() * o.sig; lxf = o.depth[0] + r() * (o.depth[1] - o.depth[0]); aimz = (r() - 0.5) * 2 * o.aim; hitT = TB.t; }
        if (TB.last === 1 && TB.path && TB.pathK === 0 && TB.t - hitT >= o.rt) { const c = T.tbtNear(TB.path, 0, lxf); if (c) { P.tz = c.z + eps; P.tlx = lxf; const tt = c.t - TB.pathAge; if (tt < 0.13 && tt > -0.05) { P.hz = aimz; P.hy = o.swipe; P.hs = 0.1; } } }
      } else { P.tz = 0; P.tlx = 12; }
    } else { P.tz = 0; P.tlx = 12; }
    const l0 = TB.last; prevLast = TB.st === "rally" ? TB.last : -2; F.step(); if (TB.st === "rally" && TB.last === 0 && l0 !== 0) hits++; max = Math.max(max, P.y);
  }
  return { sc: TB.sc.slice(), over: TB.st === "over", hits, steps: F.n, ymax: max };
}
{ const rows = {}, t0 = Date.now(); for (const lv of ["easy", "mid"]) { rows[lv] = []; for (let seed = 1; seed <= 6; seed++) rows[lv].push(human({ lv, seed })); }
  const won = lv => rows[lv].filter(m => m.over && m.sc[0] > m.sc[1]).length, pts = lv => rows[lv].reduce((a, m) => a + m.sc[0], 0), opp = lv => rows[lv].reduce((a, m) => a + m.sc[1], 0);
  say("human vs easy:", won("easy") + "/6", pts("easy") + ":" + opp("easy"), "mid:", won("mid") + "/6", pts("mid") + ":" + opp("mid"), (Date.now() - t0) + " ms");
  ok(won("easy") === 6 && pts("easy") >= 3 * opp("easy"), "a simulated finger (reaction 0.22 s, 6 cm of error across, any depth 10..40) wins 6 games of 6 to 5 against the EASY bot", rows.easy.map(m => m.sc.join(":")));
  ok(won("mid") >= 5, "...and at least 5 of 6 against the MID bot (a championship player's level is hard: it is not the test)", rows.mid.map(m => m.sc.join(":")));
  ok(rows.easy.concat(rows.mid).every(m => m.over), "every one of these matches ends (nobody gets stuck in a serve or a rally)", rows.easy.concat(rows.mid).map(m => m.steps));
  ok(rows.easy.concat(rows.mid).every(m => m.hits >= 5), "and they are rallies: the human returns at least 5 balls in every game", rows.easy.concat(rows.mid).map(m => m.hits));
}
// an idle player (the racket stays in the middle of its end line) loses: the game is not played by itself (the bot serves; in a game to 2, 2 points are 2 serves)
{ const rows = []; for (let seed = 1; seed <= 6; seed++) rows.push(human({ lv: "mid", seed, to: 2, first: 1, idle: true, steps: 60 * 200 }));
  ok(rows.every(m => m.over) && rows.reduce((a, m) => a + m.sc[1], 0) >= 10 && rows.reduce((a, m) => a + m.sc[0], 0) <= 2, "a player who does nothing loses (6 games to 2 against mid: the bot wins at least 10 of the 12 points)", rows.map(m => m.sc.join(":"))); }

// ---------------------------------------------------------------------------------------------- the serve, as a human plays it (two humans: the online room's rules)
{ const F = fresh({ mode: "online", first: 0 }), TB = F.TB, T = F.T;
  ok(TB.st === "serve" && TB.srv === 0 && TB.humanServe === true && !TB.tossed, "a match starts in a SERVE, the first server is the one chosen", [TB.st, TB.srv]);
  ok(near(TB.b.x, T.tbtPalm(0).x, 1e-6) && TB.b.x < -137 && TB.b.x > -150 && near(TB.b.y, 34, 1e-6) && near(TB.b.z, 0, 1e-6) && TB.b.vx === 0 && TB.b.vy === 0, "the ball is held at the server's free hand: just behind his end line (x < -137, the Laws), above the table (34 cm), at rest", TB.b);
  F.step(60 * 10); ok(TB.st === "serve" && !TB.tossed && F.ev("paddle").length === 0, "nobody is hurried (10 s): the ball stays on the palm until a tap", [TB.st, TB.tossed]);
  TB.p[1].ask = 1; F.step(5); ok(!TB.tossed, "a tap of the OTHER player does not toss my ball (the server's tap tosses)", TB.tossed);
  TB.p[0].ask = 1; F.step(1);
  ok(TB.tossed && near(TB.b.vy, Math.sqrt(2 * T.TBT_G * T.TBT_K.tosh), 8) && TB.b.vx === 0 && TB.b.vz === 0 && TB.b.wx === 0 && TB.b.wy === 0 && TB.b.wz === 0, "a tap tosses the ball straight up (no sideways speed, no spin) at the speed that lifts it 34 cm", [TB.tossed, TB.b]);
  let top = 0, stayed = true; for (let i = 0; i < 40 && TB.b.vy > 30; i++) { swipe(F, 0, 0, 300); racket(F, 0, TB.b.z); F.step(); top = Math.max(top, TB.b.y); if (TB.st !== "serve") stayed = false; }   // (a swipe at every step of the climb, the racket right at the ball: the ball is not struck until it turns and falls)
  ok(stayed && top - 34 >= 16 && top - 34 < 40 && near(TB.b.x, T.tbtPalm(0).x, 0.5), `the toss rises ${(top - 34).toFixed(1)} cm (the Laws: at least 16) and a swipe while the ball is still RISING does not strike it (it is struck as it falls)`, [top, stayed, TB.st]);
  let y0 = null; for (let i = 0; i < 80 && TB.st === "serve"; i++) { swipe(F, 0, 40, 260); racket(F, 0, TB.b.z); F.step(); if (TB.st === "rally" && y0 === null) y0 = F.ev("paddle")[0]; }
  ok(TB.st === "rally" && TB.last === 0 && TB.rally === 1 && y0 && y0[3] >= 20 && y0[3] <= 72, `the swipe at the FALLING ball is the serve: struck ${y0 ? y0[3] : "?"} cm above the table (between 20 and 72) and it is serve number 1 of the rally`, [TB.st, TB.last, TB.rally, y0]);
}
// a toss that is not struck: tossed again (no point); after two, the serve is made for the player
{ const F = fresh({ mode: "online", first: 0 }), TB = F.TB; let re = 0;
  for (let k = 0; k < 3; k++) { TB.p[0].ask = 1; const tn = TB.tossN; F.step(1); const wasAuto = TB.auto; F.until(f => !f.TB.tossed || f.TB.st !== "serve", 200); if (k < 2) { re += TB.tossN > tn ? 1 : 0; ok(wasAuto === false && TB.st === "serve" && !TB.tossed && near(TB.b.x, F.T.tbtPalm(0).x, 1e-6) && near(TB.b.y, 34, 1e-6) && F.TB.sc[0] + F.TB.sc[1] === 0, `toss ${k + 1} falls past the racket: the ball is back at the server's hand, no point, no fault`, [wasAuto, TB.st, TB.b]); } else ok(wasAuto === true, "the third toss (after two that were not struck) is served FOR the player", wasAuto); }
  F.until(f => f.TB.st === "rally", 200); ok(re === 2 && F.ev("serve").filter(e => e[2] === 2).length === 2 && TB.st === "rally" && TB.last === 0 && TB.rally === 1, "two re-tosses are announced to the players (event ['serve', seat, 2]) and the third serve is made: a soft serve of the game's own", [re, F.ev("serve"), TB.st]);
  const fl = F.ev("paddle")[0]; ok(fl && fl[3] >= 20 && fl[3] <= 72, "...and it too strikes the falling ball between 20 and 72 cm", fl); }
// a swing at the falling ball: the racket goes to the ball by itself (the finger only decides on which side of it, up to 12 cm: a deliberate leniency: a toss falls where it falls and the finger cannot see the depth); a racket that is not swung does not strike it
{ const F = fresh({ mode: "online", first: 0 }), TB = F.TB, P = TB.p[0]; TB.p[0].ask = 1; F.step(1); let dz = null; for (let i = 0; i < 80 && TB.st === "serve" && TB.tossed; i++) { swipe(F, 0, 40, 300); P.tz = 45; F.step(); if (TB.st === "rally" && dz === null) dz = Math.abs(P.z - TB.fx.z); }   // (the finger is 45 cm to the side: only P.tz says so, the racket itself walks)
  ok(F.ev("paddle").length === 1 && TB.st === "rally" && dz !== null && dz <= 12.5 && dz > 3, `a swing with the finger 45 cm beside the falling ball: the racket comes to the ball by itself and serves (it is ${dz === null ? "?" : dz.toFixed(1)} cm beside it, at most 12)`, [F.ev("paddle"), TB.st, dz]); }
{ const F = fresh({ mode: "online", first: 0 }), TB = F.TB, P = TB.p[0]; F.step(60);
  ok(near(P.z, F.T.TBT_K.rz, 0.5) && near(P.lx, F.T.TBT_K.pl, 0.5) && P.lx > 25 && P.pkM === 0 && P.vz === 0, "the server's racket waits beside the ball, OVER the table (" + F.T.TBT_K.rz + " cm to the side, lx " + F.T.TBT_K.pl + ": in front of the end line, not behind it) and its own walk there is no stroke (no swipe is remembered)", [P.z, P.lx, P.pkM]);
  TB.p[0].ask = 1; F.step(120); ok(TB.st === "serve" && F.ev("paddle").length === 0 && TB.tossN === 1, "a toss made at once, with no finger swipe at all, falls past the racket: the racket's own moving is not mistaken for a stroke (it is tossed again)", [TB.st, TB.tossN, F.ev("paddle")]); }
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
  for (let i = 0; i < 90 && TB.st === "serve"; i++) { swipe(F, 0, sz, sy); racket(F, 0, TB.b.z); F.step(); }
  if (TB.st !== "rally") return { st: TB.st };
  const sp = Math.hypot(TB.b.vx, TB.b.vy, TB.b.vz); let fault = null, other = false;
  for (let i = 0; i < 200 && !fault; i++) { racket(F, 1, 0, 12); F.step(); const p = F.pt(); if (p) fault = p[2]; if (F.ev("paddle").some(e => e[0] === "paddle" && F.n > 0 && TB.last === 1)) other = true; if (TB.st === "let" || other) break; }
  const bs = F.ev("bounce").map(e => e[2]); return { sp, bs, fault, let: TB.st === "let", returned: other, own: bs[0] < 0, in: bs.length > 1 && bs[1] > 0 };
}
{ let good = 0, n = 0, sp = []; const bad = [];
  for (const sz of [-300, -150, 0, 150, 300]) for (const sy of [150, 220, 320]) { const r = serveWith(sz, sy); n++; const legal = r.st === undefined && r.own && (r.in || r.let) && !(r.fault && /serve|own|net|out/.test(r.fault)); if (legal) good++; else bad.push([sz, sy, r]); if (r.sp) sp.push(r.sp); }
  say("legal serves:", good, "of", n, "speeds", sp.map(v => v | 0).join(" "));
  ok(good >= n - 1, "a serve with any of 15 swipes (side -300..300, up 150..320 cm/s) is LEGAL: first on the server's own half, then over the net onto the receiver's half", { good, n, bad: bad.slice(0, 2) });
  ok(sp.length === n && Math.min(...sp) > 150 && Math.max(...sp) < 650, "...and the serve leaves the racket at a human's speed (150 - 650 cm/s), not as a smash", [Math.min(...sp) | 0, Math.max(...sp) | 0]);
  const gentle = serveWith(0, 150).sp, hard = serveWith(0, 320).sp; ok(gentle > 0 && hard > 0 && Math.abs(hard - gentle) < 120, "a gentle and a hard swipe both give a serve of a human's speed (the legal serve has little room: the faster the ball, the fewer faces are legal, so the wrist eases the speed)", [gentle | 0, hard | 0]);
  const held = serveWith(0, 40); ok(held.st === "serve", "a swipe of only 40 cm/s is a racket that is held, not a stroke: it does not strike the falling ball (it is tossed again)", held);
  const slow = serveWith(0, 85); ok(slow.st === undefined && slow.own && (slow.in || slow.let), "...but a slow swipe of 85 cm/s IS a serve (the owner, Dec 4: 'I cannot hit': a real finger's flick is slower and shorter than 140 cm/s; a rally stroke still needs the full swipe), and a legal one", slow); }
// the bot's serves are legal too (40 serves, 4 seeds of the toss and of the aim)
{ let good = 0, n = 0; for (const lv of ["easy", "mid", "hard"]) for (let seed = 1; seed <= 14; seed++) { const F = fresh({ mode: "bot", lv, first: 1, seed: seed * 7919 }), TB = F.TB; let fault = null, letIt = false, ret = false;
    F.until(f => f.TB.st === "rally" || f.TB.st === "point", 200); for (let i = 0; i < 240 && !fault && !ret; i++) { racket(F, 0, 0, 12); F.step(); const p = F.pt(); if (p) fault = p[2]; if (TB.st === "let") { letIt = true; break; } if (TB.last === 0 && F.ev("paddle").length > 1) ret = true; }
    n++; if (!fault || letIt || fault === "miss" || fault === "double") good++; }
  say("bot serves legal:", good, "of", n);
  ok(good >= n - 1, "the bot's own serves (3 levels x 14 seeds) are legal: a fault is a rare slip, not a rule of its own", { good, n }); }

// ---------------------------------------------------------------------------------------------- the protocol of an online room (server/arcade.js)
{ const sim = A.create("tennis", 0, 7), T = sim.core, TB = T.TBT, P0 = TB.p[0], P1 = TB.p[1];
  ok(sim.input(1, { z: 0, d: 12, tp: 1 }) && P1.ask === 0, "online: a tap `tp` of the seat that does NOT serve is ignored", P1.ask);
  ok(sim.input(0, { z: 0, d: 12, tp: 1 }) && P0.ask === 1, "online: the server's tap `tp` asks for the toss", P0.ask);
  const s0 = A.full(sim); ok(s0.ts === 0 && s0.s === "serve" && s0.p.length === 2 && s0.p.every(p => p.length === 8 && p.every(Number.isFinite)), "the state carries `ts` (tossed 0/1) and the racket's reach `lx` as the 8th number of each racket", [s0.ts, s0.p]);
  let snaps = []; for (let i = 0; i < 4; i++) A.advance(sim, sim.last + 1000 / 60, s => snaps.push(s)); const s1 = A.full(sim);
  ok(s1.ts === 1 && TB.tossed, "after the toss the state says `ts` 1 (the phones draw the ball in the air and the palm goes)", [s1.ts, TB.tossed]);
  sim.input(0, { z: 0, d: 12, tp: 1 }); ok(P0.ask === 0, "online: a tap after the toss asks for nothing", P0.ask);
  const ev = snaps.flatMap(s => s.ev || []); ok(true, "(events seen: " + ev.map(e => e[0]).join(",") + ")");
  const sim2 = A.create("tennis", 1, 7); ok(A.full(sim2).sv === 1, "the server's seat is in the state (`sv`)", A.full(sim2).sv);
}
// the racket's two numbers: `z` (across) and `d` (how far in front of its base line toward the net); a message without `d` (an old client that sends a height) is refused; the finger's speed `hz hy` is the swipe for 0.15 s
{ const sim = A.create("tennis", 1, 7), T = sim.core, TB = T.TBT, P0 = TB.p[0]; const run = n => { for (let i = 0; i < n; i++) A.advance(sim, sim.last + 1000 / 60, () => {}); };
  ok(sim.input(0, { z: 30, d: 90 }) && P0.tz === 30 && P0.tlx === 90 && P0.hs === 0, "online: `ainp {z, d}` sets where the racket should stand on the table (z across, d along toward the net)", [P0.tz, P0.tlx, P0.hs]);
  run(30); const s = A.full(sim); ok(near(s.p[0][0], 30, 1) && near(s.p[0][7], 90, 1) && near(s.p[0][1], 22, 0.5), "the state sends the racket where it is: z 30, height 22 (its own), lx 90 (8th number)", s.p[0]);
  ok(!sim.input(0, { z: 0, y: 30 }) && !sim.input(0, { z: 0, d: NaN }) && !sim.input(0, { z: 0, d: 999 }) && !sim.input(0, { z: "a", d: 5 }) && P0.tz === 30 && P0.tlx === 90, "online: a message without `d` (a height instead), a `d` that is not a number or beyond 400 cm, a `z` that is not a number: refused, the racket stays as it was", [P0.tz, P0.tlx]);
  sim.input(0, { z: 0, d: 12, hz: 80, hy: 300 }); ok(P0.hs === 0.15 && P0.hz === 80 && P0.hy === 300, "online: `hz hy` (the finger's own speed, cm/s) is the swipe for 0.15 s", [P0.hs, P0.hz, P0.hy]);
  sim.input(0, { z: 0, d: 12, hz: 1e9, hy: -1e9 }); ok(P0.hz === 3000 && P0.hy === -3000, "online: the finger's speed is capped at 3000 cm/s (a lying client cannot smash)", [P0.hz, P0.hy]);
  sim.input(0, { z: 0, d: 12 }); ok(P0.hs === 0, "online: a message without a swipe clears it (the racket's own speed is the fallback)", P0.hs); }
// the serve event: [serve, seat] at the start, [serve, seat, 2] when the toss is not struck
{ const sim = A.create("tennis", 0, 7), TB = sim.core.TBT; const evs = []; const run = n => { for (let i = 0; i < n; i++) A.advance(sim, sim.last + 1000 / 60, s => evs.push(...(s.ev || []))); };
  sim.input(0, { z: 0, d: 12, tp: 1 }); run(120); const sv = evs.filter(e => e[0] === "serve"); ok(sv.some(e => e.length === 3 && e[1] === 0 && e[2] === 2), "the phones are told when a toss fell past the racket: ['serve', seat, 2] (the hint 'tap again')", sv); }

console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
