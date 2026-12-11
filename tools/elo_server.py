#!/usr/bin/env python3
"""Dec 11: the Elo rating of the online games (server/elo.js) is fed by the matches the server vouches for, and served at GET /api/elo.
Run once from the repo root; it refuses to run twice."""
import sys
p = "server/server.js"; s = open(p, encoding="utf-8").read()
if "function eloBoard(" in s: sys.exit("already applied")
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:100]); s = s.replace(a, b)

# the module
rep('''const ARC = require("./arcade.js");''', '''const ARC = require("./arcade.js");
const ELO = require("./elo.js").create({getDb: () => db, markDirty, push: (uid, m) => { const w = clients.get(uid); if (w && w.readyState === 1) wsSend(w, m); },   // the Elo rating of the online games (server/elo.js): a rated match tells both phones their new rating ({t: "elo"})
  row: u => { const p = publicUser(u); return {id: p.id, name: p.name, avatar: p.avatar, frame: p.frame, level: p.level, country: p.country, club: p.club, cb: p.cb}; }});''')

# billiards: a 1-on-1 match of the queue, a lobby, a tournament or a cup (8-ball or 9-ball)
rep('''  if (lu) lu.games++;
  markDirty();''', '''  if (lu) lu.games++;
  try { if (w && l && w.uid && l.uid && reason !== "timeout" && (reason === "normal" || (room.sn[0] | 0) + (room.sn[1] | 0) >= 4)) ELO.duel(room.rule === "nine" ? "nine" : "eight", w.uid, l.uid, 1); } catch (e) { console.error("elo:", e.message); }   // (Elo: a resignation / leaving counts after the first shots; a cup's lottery does not)
  markDirty();''')

# board / arcade matches
rep('''function mfCount(r) {''', '''const ELO_BOARD = new Set(["shashka", "magic", "hockey"]);
function eloBoard(r, winner, natural) {   // Elo: a 1-on-1 board / arcade match the server vouches for (winner: a seat, -1 a draw). natural: ended by the rules / the score; a resignation, the clock, a draw by agreement or leaving counts after the first moves (8 moves, 2 goals)
  if (r.max !== 2 || !ELO_BOARD.has(r.game) || !r.id || r.eloDone === r.id || (winner !== 0 && winner !== 1 && winner !== -1)) return;
  const played = r.arc ? r.arc.points() : r.moves.length;
  if (!natural && played < (r.arc ? 2 : 8)) return;
  r.eloDone = r.id; ELO.duel(r.game, r.uids[0], r.uids[1], winner === 0 ? 1 : winner === 1 ? 0 : 0.5);
}
function eloOver(r, seat, why) {   // Elo: a phone says a board match without a stake is over: the server's shadow copy of the rules decides it (a win or a draw), or the phone resigns
  if (r.max !== 2 || r.stake || r.arc) return;
  if (r.sg && !r.sgBad && r.sg.over) { const o = r.sg.over; return eloBoard(r, o.winner === 0 ? -1 : o.winner > 0 ? r.first : 1 - r.first, true); }
  if (String(why) === "resign") eloBoard(r, 1 - seat, false);
}
function eloMafia(r) {   // Elo: a Mafia match with at least GW_MAFIA_MIN real players: the winning side against the losing one (who left: no win, a loss stays a loss)
  const mf = r.mf; if (!mf || mf.eloDone || !mf.g.over) return; mf.eloDone = true;
  if (!mf.hum || mf.hum.length < GW_MAFIA_MIN) return;
  const g = mf.g, win = g.over.winner, A = [], B = [];
  for (const x of mf.hum) ((g.role[x.i] === "mafia") === (win === "mafia") ? A : B).push(x.uid);
  ELO.sides("mafia", A, B, mf.gone);
}
function eloLudo(r) {   // Elo: a Ludo match won by a real player against at least one other real player (after the first turns; a player who left loses)
  const L = r.ld; if (!L || L.eloDone || !L.g.over) return; L.eloDone = true;
  const g = L.g, x = L.part.find(p => p.i === g.over.winner);
  if (!x || L.part.length < 2 || L.left.has(x.uid) || (g.no | 0) < 8) return;
  ELO.ludo(x.uid, L.part.filter(p => p !== x).map(p => p.uid));
}
function mfCount(r) {''')
rep('''  try { gwBoard(r, winner, why); } catch (e) { console.error("game board:", e.message); }''',
    '''  try { gwBoard(r, winner, why); } catch (e) { console.error("game board:", e.message); }
  try { eloBoard(r, winner, r.arc ? why === "score" && !!r.arc.over : r.g ? !!r.g.over : false); } catch (e) { console.error("elo:", e.message); }''')
rep('''    try { gwOver(r, seat, m.why); } catch (e) { console.error("game board:", e.message); }''',
    '''    try { gwOver(r, seat, m.why); } catch (e) { console.error("game board:", e.message); }
    try { eloOver(r, seat, m.why); } catch (e) { console.error("elo:", e.message); }''')
rep('''  if (stakeLeft) { r.seats[i] = null; bSettle(r, 1 - i, why === "away" ? "away" : "left"); }''',
    '''  if (stakeLeft) { r.seats[i] = null; bSettle(r, 1 - i, why === "away" ? "away" : "left"); }
  else if (was && r.max === 2 && r.uids[1 - i]) { try { eloBoard(r, 1 - i, false); } catch (e) { console.error("elo:", e.message); } }   // (Elo: leaving a match without a stake loses it, after the first moves)''')
rep('''if (g.over) { mfSettle(r); try { mfCount(r); } catch (e) { console.error("mafia board:", e.message); } }''',
    '''if (g.over) { mfSettle(r); try { mfCount(r); } catch (e) { console.error("mafia board:", e.message); } try { eloMafia(r); } catch (e) { console.error("elo:", e.message); } }''')
rep('''if (g.over) { ldSettle(r); try { ldCount(r); } catch (e) { console.error("ludo board:", e.message); }''',
    '''if (g.over) { ldSettle(r); try { ldCount(r); } catch (e) { console.error("ludo board:", e.message); } try { eloLudo(r); } catch (e) { console.error("elo:", e.message); }''')

# the API
rep('''  "GET /api/gboard"(req, u) {   // the weekly board of one of the other games''', '''  "GET /api/elo"(req, u) {   // the Elo table of one game (?game= eight / nine / shashka / magic / mafia / hockey / ludo) for the world or one country (?cc=UZ): drawn every 15 minutes; this player's own numbers are live
    const q = new URL(req.url, "http://x").searchParams, v = ELO.view(String(q.get("game") || ""), String(q.get("cc") || "").toUpperCase(), u);
    return v || [400, {error: "bad_game"}];
  },
  "GET /api/gboard"(req, u) {   // the weekly board of one of the other games''')
open(p, "w", encoding="utf-8").write(s); print("ok")
