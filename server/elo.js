"use strict";
// ---------------------------------------------------------------- the Elo rating of the online games (the owner, Dec 11, with a screenshot of another app's national rating:
// "a rating like this, counted like the world chess rating: it is not reset to 0 like the weekly one, the best stay on it and the others can pass them; 8-ball, 9-ball, shashka, chess,
// mafia, hockey, Ludo; ours is counted for the whole world, not only Uzbekistan"). The weekly boards stay as they are: this is an addition.
// Every game has its own rating. Everybody starts at 1200. A match against real people that the server vouches for moves it at once: the winner takes points from the loser, more when the
// loser was the stronger one (the expected score of the Elo system: E = 1 / (1 + 10^((Rb - Ra) / 400))). K, the size of a step, is FIDE's: 40 for the first 30 games, then 20, 10 from 2400.
// Ludo (2-4 players): the winner beats each other real player once, every pair counting 1 / (the number of losers) of a game. Mafia: a player's opponents are the real players of the other
// side, as one player with their average rating. A player who leaves a match is not saved from its loss (he gets no win either).
// The table (the top 100 of the world or of one country, the number of players / games / rated players) is drawn again every 15 minutes, like the table of the screenshot;
// a player's own rating is always the live one. On the table: players with at least MIN_GAMES rated games. The same two accounts move each other's rating at most PAIR_DAY times a day.
const GAMES = ["eight", "nine", "shashka", "magic", "mafia", "hockey", "ludo"];
const START = 1200, FLOOR = 100, TOP = 100;
const MIN_GAMES = +process.env.ELO_MIN_GAMES || 10, PAIR_DAY = +process.env.ELO_PAIR_DAY || 3, SNAP_MS = +process.env.ELO_SNAP_MS || 15 * 60e3;
const dayOf = (t = Date.now()) => Math.floor(t / 864e5);
const kOf = e => e.n < 30 ? 40 : e.r < 2400 ? 20 : 10;
const expect = (ra, rb) => 1 / (1 + Math.pow(10, (rb - ra) / 400));
const r1 = x => Math.round(x * 10) / 10;

function create({getDb, markDirty = () => {}, push = () => {}, row = u => ({name: u.name, country: u.country || ""}), isBot = uid => String(uid || "").startsWith("bot:")}) {
  const pairs = new Map(); let pairDay = dayOf();
  const snaps = new Map();   // game -> {at, list, idx, stats, cc: {CC: {players, rated, games}}, rows: Map(scope -> rows)}
  const meta = () => { const D = getDb(), m = D.meta = D.meta || {}; const e = m.elo = m.elo || {g: {}, c: {}}; e.g = e.g || {}; e.c = e.c || {}; return e; };
  const get = (u, game) => (u && u.elo && u.elo[game]) || null;
  const ensure = (u, game) => { const E = u.elo = u.elo || {}; return E[game] = E[game] || {r: START, n: 0, w: 0, l: 0, d: 0, pk: START, at: 0, h: []}; };
  const d7 = (e, now = Date.now()) => { if (!e) return 0; const d0 = dayOf(now) - 6, x = e.h.find(q => q[0] >= d0); return x ? Math.round(e.r - x[1]) : 0; };   // (h: [day, the rating that day started with], only days with a game)
  const user = uid => uid && !isBot(uid) ? getDb().users[uid] || null : null;
  function pairOk(game, a, b, take) {   // the same two accounts: at most PAIR_DAY rated matches a day in one game (no trading points)
    const d = dayOf(); if (d !== pairDay) { pairs.clear(); pairDay = d; }
    const k = game + "|" + [a.id, b.id].sort().join("|"), n = pairs.get(k) | 0;
    if (n >= PAIR_DAY) return false; if (take) pairs.set(k, n + 1); return true;
  }
  function move(u, game, delta, s, now) {   // s: 1 a win, 0 a loss, .5 a draw
    const e = ensure(u, game), d = dayOf(now), before = e.r;
    if (!e.h.length || e.h[e.h.length - 1][0] !== d) e.h.push([d, e.r]);
    while (e.h.length && e.h[0][0] < d - 7) e.h.shift();
    e.r = Math.max(FLOOR, r1(e.r + delta)); e.n++; e.at = now; e.pk = Math.max(e.pk || START, e.r);
    if (s === 1) e.w++; else if (s === 0) e.l++; else e.d++;
    return {game, r: Math.round(e.r), d: Math.round(e.r) - Math.round(before), n: e.n, s, min: MIN_GAMES};
  }
  function counted(game, users) {   // one more rated match of this game (the world's count, and once for every country that had a player in it)
    const M = meta(); M.g[game] = (M.g[game] | 0) + 1; const c = M.c[game] = M.c[game] || {};
    for (const cc of new Set(users.map(u => u.country || "").filter(Boolean))) c[cc] = (c[cc] | 0) + 1;
    markDirty();
  }
  const tell = (u, x) => { try { push(u.id, {t: "elo", ...x}); } catch (e) {} };
  // a 1-on-1 match: s is the score of `a` (1 / .5 / 0)
  function duel(game, uidA, uidB, s) {
    if (!GAMES.includes(game)) return null;
    const a = user(uidA), b = user(uidB); if (!a || !b || a === b || !pairOk(game, a, b, true)) return null;
    const ea = ensure(a, game), eb = ensure(b, game), E = expect(ea.r, eb.r), ka = kOf(ea), kb = kOf(eb), now = Date.now();
    const xa = move(a, game, ka * (s - E), s, now), xb = move(b, game, kb * ((1 - s) - (1 - E)), 1 - s, now);
    counted(game, [a, b]); tell(a, xa); tell(b, xb); return {a: xa, b: xb};
  }
  // Ludo: the winner and the real players who lost (2-4 at the table; a bot does not count)
  function ludo(uidWin, uidsLost) {
    const w = user(uidWin), L = [...new Set(uidsLost)].map(user).filter(u => u && u !== w); if (!w || !L.length) return null;
    if (L.length === 1) return duel("ludo", w.id, L[0].id, 1);
    const ew = ensure(w, "ludo"), base = L.map(u => ensure(u, "ludo").r), now = Date.now(), share = 1 / L.length;
    let dw = 0; const dl = L.map((u, i) => { const E = expect(ew.r, base[i]); dw += kOf(ew) * share * (1 - E); return kOf(ensure(u, "ludo")) * share * (0 - (1 - E)); });
    const out = {w: move(w, "ludo", dw, 1, now), l: L.map((u, i) => move(u, "ludo", dl[i], 0, now))};
    counted("ludo", [w, ...L]); tell(w, out.w); L.forEach((u, i) => tell(u, out.l[i])); return out;
  }
  // a game of two sides (Mafia): A won; `gone` (uids) left before the end: no win for them, a loss stays a loss
  function sides(game, uidsA, uidsB, gone = new Set()) {
    const A = [...new Set(uidsA)].map(user).filter(Boolean), B = [...new Set(uidsB)].map(user).filter(Boolean); if (!A.length || !B.length) return null;
    const avg = xs => xs.reduce((t, u) => t + (get(u, game) ? get(u, game).r : START), 0) / xs.length, ra = avg(A), rb = avg(B), now = Date.now(), out = [];
    for (const [team, opp, s] of [[A, rb, 1], [B, ra, 0]]) for (const u of team) {
      if (s === 1 && gone.has(u.id)) continue;
      const e = ensure(u, game), x = move(u, game, kOf(e) * (s - expect(e.r, opp)), s, now); out.push([u, x]);
    }
    counted(game, [...A, ...B]); for (const [u, x] of out) tell(u, x); return out.map(([u, x]) => ({uid: u.id, ...x}));
  }
  // ---- the table
  function snap(game, force) {
    let S = snaps.get(game); const now = Date.now();
    if (S && !force && now - S.at < SNAP_MS) return S;
    const all = Object.values(getDb().users).filter(u => u && u.elo && u.elo[game] && u.elo[game].n > 0), M = meta(), cc = {};
    for (const u of all) { const c = u.country || ""; if (!c) continue; const x = cc[c] = cc[c] || {players: 0, rated: 0, games: (M.c[game] || {})[c] | 0}; x.players++; if (u.elo[game].n >= MIN_GAMES) x.rated++; }
    const list = all.filter(u => u.elo[game].n >= MIN_GAMES).sort((a, b) => b.elo[game].r - a.elo[game].r || b.elo[game].n - a.elo[game].n || (a.elo[game].at | 0) - (b.elo[game].at | 0));
    S = {at: now, list, cc, stats: {players: all.length, rated: list.length, games: M.g[game] | 0}, scoped: new Map()};
    snaps.set(game, S); return S;
  }
  function scoped(S, game, c) {   // the ranked list of one country (or the world: ""), with the rows of its top 100 as they were when the table was drawn
    let x = S.scoped.get(c); if (x) return x;
    const list = c ? S.list.filter(u => (u.country || "") === c) : S.list, idx = new Map(list.map((u, i) => [u.id, i]));
    const rows = list.slice(0, TOP).map((u, i) => { const e = u.elo[game]; return {...row(u), rank: i + 1, r: Math.round(e.r), n: e.n, d7: d7(e, S.at), wp: Math.round(100 * e.w / Math.max(1, e.n))}; });
    x = {list, idx, rows}; S.scoped.set(c, x); return x;
  }
  function mine(u, game, c) {   // this player's live numbers, and his place on the table as it was drawn
    const e = get(u, game), S = snap(game), sc = scoped(S, game, c), at = sc.idx.get(u.id);
    if (!e) return {r: START, n: 0, w: 0, l: 0, d: 0, d7: 0, wp: 0, pk: START, rank: null, need: MIN_GAMES};
    return {r: Math.round(e.r), n: e.n, w: e.w, l: e.l, d: e.d, d7: d7(e), wp: Math.round(100 * e.w / Math.max(1, e.n)), pk: Math.round(e.pk || e.r), rank: at === undefined ? null : at + 1, need: Math.max(0, MIN_GAMES - e.n)};
  }
  function view(game, c, u) {
    if (!GAMES.includes(game)) return null;
    c = /^[A-Z]{2}$/.test(String(c || "")) ? String(c) : "";
    const S = snap(game), sc = scoped(S, game, c), st = c ? S.cc[c] || {players: 0, rated: 0, games: (meta().c[game] || {})[c] | 0} : S.stats;
    const all = {}; if (u) for (const g of GAMES) { const e = get(u, g); all[g] = e ? {r: Math.round(e.r), n: e.n} : null; }
    return {game, cc: c, at: S.at, next: S.at + SNAP_MS, every: SNAP_MS, min: MIN_GAMES, start: START, stats: {players: st.players, games: st.games, rated: st.rated},
      top: sc.rows, me: u ? {...row(u), ...mine(u, game, c)} : null, all};
  }
  // the rating shown next to a player's name in a match / room (a new player: START; a bot or no account: undefined)
  const tag = (uid, game) => { if (!GAMES.includes(game)) return undefined; const u = user(uid); if (!u) return undefined; const e = get(u, game); return e ? Math.round(e.r) : START; };
  return {GAMES, START, MIN_GAMES, PAIR_DAY, SNAP_MS, expect, kOf, get, d7, duel, ludo, sides, snap, view, mine, tag};
}
module.exports = {create, GAMES, START, expect, kOf, dayOf};
