#!/usr/bin/env node
// The rules of Ludo (the block LD_CORE of index.html, cut into server/boardcores.js by tools/build_cores.js):  node server/test_ludo_core.js   (a few seconds, no server)
// The same copy plays the phone's bot / one-phone matches and judges the server's online rooms, so it is checked once here:
//  - 3 600 whole matches (classic / quick / kill x 2 / 3 / 4 players, the bots of the three levels): every match ends, no move is refused, no capture on a safe square, every place is legal
//  - the bots' levels: four equal bots share the wins, the hard bot beats the easy one
//  - the rules one by one: a 6 brings a token out (and rolls again), no move = the turn passes, an exact roll home (+ a roll), the kill mode's shut home column, the safe stars, a capture (+ a roll),
//    three 6s lose the turn, a roll out of time is refused, the last player left wins, the quick mode starts on the board and ends with the first token home
//  - the modes of Dec 11: hunt (the first capture wins, no home column), wall (two tokens = a wall nobody else passes), blitz (the points, the time-up)
const C = require("./boardcores.js")();
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 400) : ""); } };
const { ldNew, ldRoll, ldMove, ldLegal, ldChoices, ldBot, ldAbs, ldOut, ldPath, ldPts, ldTimeUp, ldWallAt, LD_SAFE, LD_HOME, LD_MODES, LD_PCUT, LD_PHOME } = C;

// ---------------------------------------------------------------- whole matches between the bots
{ let games = 0, ended = 0, refused = 0, safeCut = 0, badPos = 0, r51 = 0, caps = 0, maxNo = 0, totNo = 0, huntHome = 0, huntBad = 0, walls = 0, wallPass = 0, blitzBad = 0; const why = {};
  for (const mode of LD_MODES) for (const n of [2, 3, 4]) for (let g = 0; g < 400; g++) {
    const G = ldNew(n, mode); let guard = 0, rolls = 0; games++;
    while (!G.over && guard++ < 20000) {
      if (mode === "blitz" && rolls >= 40 + (g % 80)) { ldTimeUp(G); break; }   // (the clock: after 40 .. 119 rolls)
      if (G.phase === "roll") { ldRoll(G, 1 + Math.floor(Math.random() * 6)); rolls++; continue; }
      const s = G.turn, W = new Set(); if (mode === "wall") for (let a = 0; a < 52; a++) if (ldWallAt(G, s, a)) W.add(a);   // (the others' walls before the move)
      walls += W.size ? 1 : 0;
      const t = ldBot(G, ["easy", "mid", "hard"][G.turn % 3]); if (t < 0 || !ldMove(G, t)) { refused++; break; }
      for (const e of G.ev) {
        if (e.k === "cut") { caps++; if (LD_SAFE.includes(ldAbs(G, e.s, e.at))) safeCut++; }
        if (e.k === "move" && W.size) for (const q of e.path) if (q <= 51 && W.has(ldAbs(G, e.s, q))) wallPass++;
      }
      if (mode === "hunt" && (G.ev.some(e => e.k === "cut") !== !!G.over)) huntBad++;
      for (const tk of G.tok) for (const q of tk) { if (q < -1 || q > LD_HOME || !Number.isInteger(q)) badPos++; if (q === 51 && mode !== "kill" && mode !== "hunt") r51++; if (q > 51 && mode === "hunt") huntHome++; }
    }
    if (G.over) { ended++; totNo += G.no; maxNo = Math.max(maxNo, G.no); why[mode + ":" + G.over.why] = (why[mode + ":" + G.over.why] || 0) + 1;
      if (mode === "blitz") { const P = G.over.pts; if (!P || P.length !== n || P[G.over.winner] !== Math.max(...P) || P.some((p, s) => p !== ldPts(G, s))) blitzBad++; } }
  }
  ok(ended === games, "every match between the bots ends (" + games + " matches, all " + LD_MODES.length + " modes)", { games, ended });
  ok(refused === 0, "the bot always has a legal move in the move phase and it is accepted", refused);
  ok(safeCut === 0 && caps > 1000, "captures happen (" + caps + "), never on a safe square", { caps, safeCut });
  ok(badPos === 0 && r51 === 0, "every token's place is legal (-1 .. 57; the square before its start only in the kill and hunt modes)", { badPos, r51 });
  ok(huntHome === 0 && huntBad === 0 && why["hunt:hunt"] === 1200, "hunt: no token ever goes into a home column, and every match ends exactly at its first capture", { huntHome, huntBad, why });
  ok(walls > 1000 && wallPass === 0, "wall: walls are made (" + walls + " moves next to one) and no token ever passes or lands on another player's wall", { walls, wallPass });
  ok(blitzBad === 0 && why["blitz:points"] > 1000, "blitz: the clock ends the match, the winner has the most points, the points are the ones of ldPts", { blitzBad, why });
  console.log("  matches", games, "moves avg", (totNo / ended).toFixed(1), "max", maxNo, JSON.stringify(why));
}
// ---------------------------------------------------------------- the bots' levels: equal bots share the wins, the hard bot beats the easy one
{ const play = (n, lv) => { const G = ldNew(n, "classic"); let guard = 0; while (!G.over && guard++ < 20000) { if (G.phase === "roll") ldRoll(G, 1 + Math.floor(Math.random() * 6)); else ldMove(G, ldBot(G, lv[G.turn])); } return G.over ? G.over.winner : -1; };
  const w = [0, 0, 0, 0]; for (let g = 0; g < 800; g++) { const x = play(4, ["mid", "mid", "mid", "mid"]); if (x >= 0) w[x]++; }
  ok(w.every(x => x > 120 && x < 300), "4 equal bots: every seat wins about a quarter (the first to roll has no big edge)", w);
  let hard = 0; for (let g = 0; g < 600; g++) if (play(2, ["easy", "hard"]) === 1) hard++;
  ok(hard > 330, "the hard bot beats the easy one more often than not (" + hard + " / 600)", hard);
}

// ---------------------------------------------------------------- the rules one by one
{ let G = ldNew(2, "classic");
  ok(!ldRoll(G, 7) && !ldRoll(G, 0) && G.phase === "roll", "a throw that is not 1 .. 6 is refused");
  ldRoll(G, 3); ok(G.turn === 1 && G.phase === "roll", "all tokens in the yard and no 6: the turn passes");
  ok(!ldMove(G, 0), "a move in the roll phase is refused");
  G = ldNew(2, "classic"); ldRoll(G, 6); ok(G.phase === "move" && ldChoices(G).length === 1 && ldLegal(G).length === 4, "a 6: any token may come out (one choice: the move can be made for the player)", ldChoices(G));
  ldMove(G, 0); ok(G.tok[0][0] === 0 && G.turn === 0 && G.phase === "roll", "the token is on its start square and the 6 rolls again");
  G = ldNew(2, "classic"); G.tok[0][0] = 54; ldRoll(G, 4); ok(G.turn === 1, "a roll past home cannot be moved: the turn passes");
  G = ldNew(2, "classic"); G.tok[0][0] = 54; ldRoll(G, 3); ok(ldMove(G, 0) && G.tok[0][0] === LD_HOME && G.turn === 0, "the exact roll brings the token home, and rolls again");
  G = ldNew(2, "kill"); G.tok[0][0] = 48; ldRoll(G, 5); ldMove(G, 0); ok(G.tok[0][0] === 1, "kill mode: no capture yet, the token goes round again", G.tok[0][0]);
  G = ldNew(2, "kill"); G.kills[0] = 1; G.tok[0][0] = 48; ldRoll(G, 5); ldMove(G, 0); ok(G.tok[0][0] === 54, "kill mode: after a capture the home column is open", G.tok[0][0]);
  G = ldNew(2, "classic"); G.tok[0][0] = 10; G.tok[1][0] = (13 + 52 - 26) % 52; ldRoll(G, 3); ldMove(G, 0);
  ok(LD_SAFE.includes(13) && G.tok[1][0] === (13 + 52 - 26) % 52 && G.tok[0][0] === 13, "no capture on a safe square (both tokens stay)", G.tok);
  G = ldNew(2, "classic"); G.tok[0][0] = 10; G.tok[1][0] = (12 + 52 - 26) % 52; ldRoll(G, 2); ldMove(G, 0);
  ok(G.tok[1][0] === -1 && G.turn === 0 && G.kills[0] === 1 && G.ev.some(e => e.k === "cut"), "a capture sends the token to its yard and rolls again", G);
  G = ldNew(2, "classic"); ldRoll(G, 6); ldMove(G, 0); ldRoll(G, 6); ldMove(G, 0); ldRoll(G, 6); ok(G.turn === 1, "three 6s in a row: the turn is lost");
  G = ldNew(4, "classic"); ldOut(G, 0); ok(G.turn === 1 && !G.over, "a player who leaves is skipped"); ldOut(G, 1); ldOut(G, 2); ok(G.over && G.over.winner === 3, "the last player left wins", G.over);
  G = ldNew(2, "quick"); ok(G.tok.every(t => t.every(q => q === 0)), "quick mode: the tokens start on their start squares");
  G.tok[1][2] = 55; G.turn = 1; ldRoll(G, 2); ldMove(G, 2); ok(G.over && G.over.winner === 1, "quick mode: the first token home wins", G.over);
  G = ldNew(2, "classic"); ok(G.cols.join() === "0,2", "2 players sit in opposite corners (red, yellow)");
}
// ---------------------------------------------------------------- the modes of Dec 11 one by one (seat 0 = red, its progress p is the track square; seat 1 = yellow, track square = (p + 26) % 52)
{ const yel = a => (a + 52 - 26) % 52;   // yellow's progress on track square a
  let G = ldNew(2, "hunt"); ok(G.tok.every(t => t.every(q => q === 0)), "hunt: the tokens start on their start squares");
  G.tok[0][0] = 48; ldRoll(G, 5); ldMove(G, 0); ok(G.tok[0][0] === 1 && !G.over, "hunt: the home column stays shut, the token goes round again", G.tok[0][0]);
  G = ldNew(2, "hunt"); G.tok[0][0] = 10; G.tok[1][0] = yel(12); ldRoll(G, 2); ldMove(G, 0);
  ok(G.over && G.over.winner === 0 && G.over.why === "hunt" && G.tok[1][0] === -1, "hunt: the first capture wins the match", G.over);
  G = ldNew(2, "hunt"); G.tok[0][0] = 10; G.tok[1][0] = yel(13); ldRoll(G, 3); ldMove(G, 0); ok(!G.over && G.tok[1][0] === yel(13), "hunt: no capture on a safe square, so no win", G.over);
  G = ldNew(2, "wall"); G.tok[0] = [10, -1, -1, -1]; G.tok[1] = [yel(12), yel(12), -1, -1];
  ok(ldWallAt(G, 0, 12) && !ldWallAt(G, 1, 12), "wall: two yellow tokens on one square are a wall for red (not for yellow)");
  ok(!ldPath(G, 0, 0, 2) && !ldPath(G, 0, 0, 4) && ldPath(G, 0, 0, 1), "wall: red can neither land on it (2) nor pass it (4); 1 is fine");
  ldRoll(G, 3); ok(G.turn === 1 && G.ev.some(e => e.k === "none"), "wall: the only token is stopped by the wall: no move, the turn passes", G.ev);
  G = ldNew(2, "wall"); G.tok[0] = [8, 10, 10, -1]; ok(ldPath(G, 0, 0, 4), "wall: a player's own wall does not stop his tokens");
  G = ldNew(2, "wall"); G.tok[0] = [10, -1, -1, -1]; G.tok[1] = [yel(12), -1, -1, -1]; ldRoll(G, 2); ldMove(G, 0); ok(G.tok[1][0] === -1, "wall: a single token is captured as usual", G.tok[1]);
  G = ldNew(2, "wall"); G.tok[1] = [yel(0), yel(0), -1, -1]; ldRoll(G, 6); ok(!ldLegal(G).length || G.turn === 0 && G.phase === "roll", "wall: a wall on red's start square keeps red's tokens in the yard", G);
  G = ldNew(2, "classic"); G.tok[0] = [10, -1, -1, -1]; G.tok[1] = [yel(12), yel(12), -1, -1]; ok(!ldWallAt(G, 0, 12) && ldPath(G, 0, 0, 4), "the classic mode has no walls");
  G = ldNew(2, "blitz"); ok(G.tok.every(t => t.every(q => q === 0)) && ldPts(G, 0) === 0, "blitz: the tokens start on their start squares, 0 points");
  ldRoll(G, 4); ldMove(G, 0); ok(ldPts(G, 0) === 4, "blitz: every step is a point", ldPts(G, 0));
  G = ldNew(2, "blitz"); G.tok[0][0] = 10; G.tok[1][0] = yel(12); const before = ldPts(G, 1); ldRoll(G, 2); ldMove(G, 0);
  ok(ldPts(G, 0) === 12 + LD_PCUT && ldPts(G, 1) === before - yel(12), "blitz: a capture is " + LD_PCUT + " more, the captured token loses its steps", [ldPts(G, 0), ldPts(G, 1), before]);
  G = ldNew(2, "blitz"); G.tok[0][1] = LD_HOME; ok(ldPts(G, 0) === LD_HOME + LD_PHOME, "blitz: a token home is its steps and " + LD_PHOME + " more", ldPts(G, 0));
  G = ldNew(2, "blitz"); G.tok[0][0] = 5; G.tok[1][0] = 9; ok(ldTimeUp(G) && G.over.winner === 1 && G.over.why === "points" && String(G.over.pts) === "5,9" && G.phase === "over", "blitz: when the time is up the most points win", G.over);
  ok(!ldTimeUp(G) && !ldRoll(G, 3), "...it ends once; nothing is played after it");
  G = ldNew(2, "blitz"); G.tok[0][0] = 7; G.tok[1][0] = 7; G.kills[1] = 0; G.kills[0] = 0; G.tok[1][1] = 0; ok(ldTimeUp(G) && G.over.winner === 0, "blitz: equal points, equal captures and homes: the first seat", G.over);
  G = ldNew(2, "blitz"); G.kills[0] = 1; G.tok[1][0] = LD_PCUT + 1; ok(ldTimeUp(G) && G.over.winner === 1 && String(G.over.pts) === String([LD_PCUT, LD_PCUT + 1]), "blitz: the captures are in the points", G.over);
  G = ldNew(2, "blitz"); G.kills[1] = 1; G.tok[0][0] = LD_PCUT; ok(ldTimeUp(G) && G.over.winner === 1 && String(G.over.pts) === String([LD_PCUT, LD_PCUT]), "blitz: equal points: more captures win", G.over);
  G = ldNew(2, "blitz"); G.tok[0] = [LD_HOME, LD_HOME, LD_HOME, 55]; ldRoll(G, 2); ldMove(G, 3); ok(G.over && G.over.why === "home" && G.over.winner === 0 && G.over.pts && G.over.pts.length === 2, "blitz: all four tokens home before the time wins at once (with the points)", G.over);
  G = ldNew(2, "classic"); ok(!ldTimeUp(G) && !G.over, "the time-up is for the blitz only");
}
console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
