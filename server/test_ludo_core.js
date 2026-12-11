#!/usr/bin/env node
// The rules of Ludo (the block LD_CORE of index.html, cut into server/boardcores.js by tools/build_cores.js):  node server/test_ludo_core.js   (a few seconds, no server)
// The same copy plays the phone's bot / one-phone matches and judges the server's online rooms, so it is checked once here:
//  - 3 600 whole matches (classic / quick / kill x 2 / 3 / 4 players, the bots of the three levels): every match ends, no move is refused, no capture on a safe square, every place is legal
//  - the bots' levels: four equal bots share the wins, the hard bot beats the easy one
//  - the rules one by one: a 6 brings a token out (and rolls again), no move = the turn passes, an exact roll home (+ a roll), the kill mode's shut home column, the safe stars, a capture (+ a roll),
//    three 6s lose the turn, a roll out of time is refused, the last player left wins, the quick mode starts on the board and ends with the first token home
const C = require("./boardcores.js")();
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 400) : ""); } };
const { ldNew, ldRoll, ldMove, ldLegal, ldChoices, ldBot, ldAbs, ldOut, LD_SAFE, LD_HOME } = C;

// ---------------------------------------------------------------- whole matches between the bots
{ let games = 0, ended = 0, refused = 0, safeCut = 0, badPos = 0, r51 = 0, caps = 0, maxNo = 0, totNo = 0;
  for (const mode of ["classic", "quick", "kill"]) for (const n of [2, 3, 4]) for (let g = 0; g < 400; g++) {
    const G = ldNew(n, mode); let guard = 0; games++;
    while (!G.over && guard++ < 20000) {
      if (G.phase === "roll") { ldRoll(G, 1 + Math.floor(Math.random() * 6)); continue; }
      const t = ldBot(G, ["easy", "mid", "hard"][G.turn % 3]); if (t < 0 || !ldMove(G, t)) { refused++; break; }
      for (const e of G.ev) if (e.k === "cut") { caps++; if (LD_SAFE.includes(ldAbs(G, e.s, e.at))) safeCut++; }
      for (const tk of G.tok) for (const q of tk) { if (q < -1 || q > LD_HOME || !Number.isInteger(q)) badPos++; if (q === 51 && mode !== "kill") r51++; }
    }
    if (G.over) { ended++; totNo += G.no; maxNo = Math.max(maxNo, G.no); }
  }
  ok(ended === games, "every match between the bots ends (" + games + " matches)", { games, ended });
  ok(refused === 0, "the bot always has a legal move in the move phase and it is accepted", refused);
  ok(safeCut === 0 && caps > 1000, "captures happen (" + caps + "), never on a safe square", { caps, safeCut });
  ok(badPos === 0 && r51 === 0, "every token's place is legal (-1 .. 57; the square before its start only in the kill mode)", { badPos, r51 });
  console.log("  matches", games, "moves avg", (totNo / ended).toFixed(1), "max", maxNo);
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
console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
