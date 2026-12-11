#!/usr/bin/env node
// The Elo rating of the online games (server/elo.js), alone and on the real server:  node server/test_elo.js   (B8_ROOT=<repo copy>; about 1 minute)
// The owner (Dec 11): "a rating like the world chess rating: it is not reset like the weekly one, the best stay on it and the others can pass them; 8-ball, 9-ball, shashka, chess, mafia,
// hockey, Ludo; ours is counted for the whole world, not only Uzbekistan".
//  - the numbers: E = 1 / (1 + 10^((Rb - Ra) / 400)); K 40 for the first 30 games, then 20, 10 from 2400; everybody starts at 1200; never below 100
//  - a duel moves both ratings at once and tells both phones ({t: "elo"}); a draw between equals moves nothing; a bot / an unknown / the same account / an unknown game moves nothing
//  - the same two accounts: at most 3 rated matches a day in one game (another game is counted on its own)
//  - Ludo: the winner beats every real player who lost, each pair 1 / (the losers) of a game; Mafia: a side against the average of the other; who left wins nothing but keeps his loss
//  - the 7-day change comes from the rating each day started with; the history keeps 8 days
//  - the table: only players with the minimum of games, best first, drawn again after its time (a game in between is not on it until then), the world or one country (rank, counts)
//  - on the real server: 8-ball (a played match, both phones agree) and 9-ball count; a match with no shot, two phones that disagree, a resignation before the 4th shot do not; the pair limit;
//    a shashka match played to its end by the rules counts (a win or a draw), a resignation after 8 moves counts, before it does not; a Ludo match of two people counts; /api/elo answers
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8823, base = `http://localhost:${P}`;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const near = (a, b, e = 0.06) => Math.abs(a - b) <= e;

// ====================================================================================== 1. the module alone (a database in memory)
function unit() {
  process.env.ELO_MIN_GAMES = "3"; process.env.ELO_SNAP_MS = "300"; process.env.ELO_PAIR_DAY = "3";
  delete require.cache[require.resolve(path.join(ROOT, "server", "elo.js"))];
  const M = require(path.join(ROOT, "server", "elo.js"));
  const db = { users: {}, meta: {} }, pushed = [];
  const E = M.create({ getDb: () => db, markDirty: () => {}, push: (uid, m) => pushed.push([uid, m]), row: u => ({ id: u.id, name: u.name, country: u.country || "" }) });
  const mk = (id, cc) => (db.users[id] = { id, name: id.toUpperCase(), country: cc || "" });
  ok(E.expect(1200, 1200) === 0.5 && near(E.expect(1600, 1200), 0.909, 0.001) && near(E.expect(1200, 1600), 0.091, 0.001), "the expected score (Elo)", [E.expect(1600, 1200)]);
  ok(E.kOf({ n: 0, r: 1200 }) === 40 && E.kOf({ n: 29, r: 2500 }) === 40 && E.kOf({ n: 30, r: 2399 }) === 20 && E.kOf({ n: 30, r: 2400 }) === 10, "K: 40 for the first 30 games, then 20, 10 from 2400 (FIDE)");
  ok(E.MIN_GAMES === 3 && E.PAIR_DAY === 3 && E.SNAP_MS === 300 && E.START === 1200 && E.GAMES.join() === "eight,nine,shashka,magic,mafia,hockey,ludo", "the settings and the 7 games", [E.MIN_GAMES, E.GAMES]);

  for (const [id, cc] of [["a", "UZ"], ["b", "UZ"], ["c", "TR"], ["d", "RU"], ["e", "UZ"], ["f", ""], ["g", "KZ"], ["h", "KZ"]]) mk(id, cc);
  const x = E.duel("eight", "a", "b", 1);
  ok(x && x.a.r === 1220 && x.a.d === 20 && x.b.r === 1180 && x.b.d === -20 && x.a.n === 1 && x.a.s === 1 && x.b.s === 0, "two new players: the winner +20, the loser -20 (K 40, E 0.5)", x);
  ok(db.users.a.elo.eight.r === 1220 && db.users.a.elo.eight.w === 1 && db.users.b.elo.eight.l === 1 && !db.users.a.elo.nine, "the ratings are kept on the accounts, one per game", db.users.a.elo);
  ok(pushed.length === 2 && pushed[0][0] === "a" && pushed[0][1].t === "elo" && pushed[0][1].game === "eight" && pushed[0][1].r === 1220 && pushed[0][1].d === 20 && pushed[0][1].min === 3 && pushed[1][0] === "b" && pushed[1][1].d === -20, "both phones are told at once ({t: elo, game, r, d, n, min})", pushed);
  const y = E.duel("eight", "a", "b", 1), wantA = 1220 + 40 * (1 - E.expect(1220, 1180));
  ok(y && near(db.users.a.elo.eight.r, Math.round(wantA * 10) / 10) && near(db.users.a.elo.eight.r + db.users.b.elo.eight.r, 2400, 0.11), "the favourite wins: fewer points (and what one takes the other loses, the same K)", [db.users.a.elo.eight.r, db.users.b.elo.eight.r]);
  const z = E.duel("eight", "b", "a", 1);
  ok(z && z.a.d > 20, "the outsider wins: more than 20 points", z);
  ok(E.duel("eight", "a", "b", 1) === null, "the 4th rated match of the same pair in a day does not count");
  ok(E.tag("a", "eight") === Math.round(db.users.a.elo.eight.r) && E.tag("c", "eight") === 1200 && E.tag("bot:x", "eight") === undefined && E.tag("zz", "eight") === undefined && E.tag("a", "snooker") === undefined, "tag(): the rating next to a name (a new player 1200, a bot / no account / an unknown game: none)", [E.tag("a", "eight"), E.tag("c", "eight")]);
  ok(E.duel("nine", "a", "b", 1) !== null, "...another game of the same pair is counted on its own");
  ok(E.duel("eight", "a", "bot:x", 1) === null && E.duel("eight", "a", "nobody", 1) === null && E.duel("eight", "a", "a", 1) === null && E.duel("snooker", "a", "c", 1) === null, "a bot, an unknown account, the same account, an unknown game: nothing");
  const dr = E.duel("shashka", "c", "d", 0.5);
  ok(dr && dr.a.r === 1200 && dr.a.d === 0 && dr.b.r === 1200 && db.users.c.elo.shashka.d === 1 && db.users.c.elo.shashka.n === 1, "a draw between equals moves nothing (but it is a game, a draw)", dr);
  // the floor
  db.users.e.elo = { hockey: { r: 100, n: 50, w: 0, l: 50, d: 0, pk: 1200, at: 0, h: [] } };
  E.duel("hockey", "c", "e", 1); ok(db.users.e.elo.hockey.r === 100, "never below 100", db.users.e.elo.hockey);
  // the 7-day change, the history
  const today = M.dayOf();
  ok(E.d7({ r: 1300, h: [[today - 10, 1000], [today - 5, 1250], [today, 1290]] }) === 50 && E.d7({ r: 1300, h: [[today - 9, 1000]] }) === 0 && E.d7(null) === 0, "the 7-day change: from the rating its first day in the last 7 started with");
  db.users.f.elo = { magic: { r: 1250, n: 40, w: 30, l: 10, d: 0, pk: 1250, at: 0, h: [[today - 20, 900], [today - 8, 1000], [today - 7, 1100], [today - 1, 1240]] } };
  E.duel("magic", "f", "g", 1); const h = db.users.f.elo.magic.h;
  ok(h.length === 3 && h[0][0] === today - 7 && h[h.length - 1][0] === today && h[h.length - 1][1] === 1250, "a game adds the day (with the rating it started with) and drops what is older than 8 days", h);

  // Ludo: one winner, three real losers of equal rating
  pushed.length = 0;
  for (const id of ["a", "b", "c", "d"]) db.users[id].elo.ludo = undefined;
  const L = E.ludo("a", ["b", "c", "d", "bot:1"]);
  ok(L && near(db.users.a.elo.ludo.r, 1220, 0.11) && ["b", "c", "d"].every(id => near(db.users[id].elo.ludo.r, 1193.3, 0.11)) && db.users.a.elo.ludo.n === 1 && db.users.b.elo.ludo.n === 1, "Ludo: the winner beats every real loser, each pair a third of a game (+20 / -6.7)", ["a", "b", "c", "d"].map(id => db.users[id].elo.ludo.r));
  ok(pushed.length === 4 && pushed.every(p => p[1].game === "ludo"), "Ludo: the four phones are told", pushed.map(p => p[0]));
  const L1 = E.ludo("b", ["c"]); ok(L1 && L1.a && L1.b && db.users.b.elo.ludo.n === 2, "Ludo of two people: a duel");
  ok(E.ludo("a", ["bot:1", "bot:2"]) === null && E.ludo("bot:1", ["a"]) === null, "Ludo against bots only, or won by a bot: nothing");

  // Mafia: two sides
  const S = E.sides("mafia", ["a", "b"], ["c", "d", "bot:5"], new Set(["b", "d"]));
  ok(S && db.users.a.elo.mafia.r === 1220 && !db.users.b.elo.mafia && db.users.c.elo.mafia.r === 1180 && db.users.d.elo.mafia.r === 1180, "Mafia: the winners +20 against the losers' average; who left wins nothing, a loss stays a loss", S);
  ok(E.sides("mafia", ["bot:1"], ["a"]) === null, "Mafia: no real player on a side: nothing");
  ok(db.meta.elo.g.eight === 3 && db.meta.elo.g.nine === 1 && db.meta.elo.g.ludo === 2 && db.meta.elo.c.eight.UZ === 3 && db.meta.elo.c.ludo.TR === 2 && db.meta.elo.c.mafia.UZ === 1, "the number of rated matches: the world's and every country's that had a player in it", db.meta.elo);

  // the table
  for (let i = 0; i < 3; i++) E.duel("shashka", "g", "h", 1);   // g: 3 games (on the table), h: 3 games
  E.duel("shashka", "c", "g", 0);  // c: 2 games, g 4
  const v = E.view("shashka", "", db.users.c);
  ok(v && v.game === "shashka" && v.cc === "" && v.min === 3 && v.every === 300 && v.next === v.at + 300 && v.start === 1200, "/api/elo's view: the game, the scope, the minimum, when it is drawn again", v);
  ok(v.top.length === 2 && v.top[0].id === "g" && v.top[0].rank === 1 && v.top[1].id === "h" && v.top[1].rank === 2 && v.top[0].r > v.top[1].r && v.top[0].n === 4 && v.top[0].wp === 100 && v.top[1].wp === 0, "only players with the minimum of games, the best first (rank, rating, games, win %)", v.top);
  ok(v.stats.players === 4 && v.stats.rated === 2 && v.stats.games === db.meta.elo.g.shashka, "the counts: players with a game, rated players, rated matches", v.stats);
  ok(v.me && v.me.id === "c" && v.me.rank === null && v.me.n === 2 && v.me.need === 1 && v.me.r === Math.round(db.users.c.elo.shashka.r), "my card: my live rating, no place yet, one more game to go", v.me);
  ok(v.all.shashka && v.all.shashka.n === 2 && v.all.hockey && v.all.hockey.n === 1 && v.all.mafia.r === 1180 && v.all.eight === null && v.all.magic === null, "my other games: rating and games (null: never played)", v.all);
  const vk = E.view("shashka", "KZ", db.users.g);
  ok(vk.cc === "KZ" && vk.top.length === 2 && vk.top.every(r => r.country === "KZ") && vk.stats.players === 2 && vk.stats.rated === 2 && vk.me.rank === 1, "one country: its players only, its counts, my place in it", vk);
  ok(E.view("shashka", "TR", null).top.length === 0 && E.view("shashka", "TR", null).me === null, "a country with nobody rated: an empty table");
  ok(E.view("chess", "", null) === null, "an unknown game: no view");
  E.duel("shashka", "c", "d", 1);   // c: 3 games now
  const v2 = E.view("shashka", "", db.users.c);
  ok(v2.at === v.at && v2.top.length === 2 && v2.me.n === 3 && v2.me.rank === null && v2.me.need === 0, "the table waits for its time (a new game is not on it yet), my own numbers are live", [v2.top.length, v2.me]);
  return sleep(350).then(() => {
    const v3 = E.view("shashka", "", db.users.c);
    ok(v3.at > v.at && v3.top.length === 3 && v3.top.some(r => r.id === "c") && v3.me.rank >= 1, "...after its time the table is drawn again: the new player is on it", v3.top.map(r => [r.id, r.r]));
  });
}

// ====================================================================================== 2. on the real server
const api = async (p, body, acct) => (await fetch(base + p, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(acct ? { Authorization: "Bearer " + acct.id + ":" + acct.token } : {}) }, body: body ? JSON.stringify(body) : undefined })).json();
function client(acct, name) {
  const c = { name, acct, msgs: [], ws: null, seat: -1, auto: false };
  c.open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${P}/ws?id=${acct.id}&token=${acct.token}`); c.ws = ws; ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.t === "ast") return; c.msgs.push(m); if (m.t === "lview" && c.auto) c.lplay(m); }; ws.onopen = () => res(); ws.onerror = () => rej(new Error("ws")); });
  c.send = m => c.ws.send(JSON.stringify(m));
  c.last = t => [...c.msgs].reverse().find(m => m.t === t);
  c.all = t => c.msgs.filter(m => m.t === t);
  c.wait = async (pred, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.msgs.find(pred); if (m) return m; await sleep(20); } return null; };
  c.clear = () => { c.msgs.length = 0; };
  return c;
}
let R = null;
async function server() {
  R = require(path.join(ROOT, "server", "boardrules.js")).load();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8elo-"));
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, ELO_MIN_GAMES: "1", ELO_SNAP_MS: "500", ELO_PAIR_DAY: "3", LUDO_SCALE: "0.06", BROOM_GRACE_MS: "800", BROOM_OPEN_GRACE_MS: "1500" }, stdio: ["ignore", "ignore", "pipe"] });
  let errs = ""; srv.stderr.on("data", d => { errs += d; });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch (e) {} await sleep(250); }
  try {
    const cs = [];
    for (const [n, cc] of [["Ann", "UZ"], ["Bob", "UZ"], ["Cat", "TR"], ["Dan", "UZ"]]) { const a = await api("/api/register", { name: n, avatar: 3 }); await api("/api/sync", { country: cc }, a); cs.push(client(a, n)); }
    for (const c of cs) await c.open();
    const [A, B, C, D] = cs;
    const elo = async (c, game, cc) => api(`/api/elo?game=${game}${cc ? "&cc=" + cc : ""}`, null, c.acct);

    // ---------------------------------------------------------------- billiards: the queue, a match, the result
    async function pool(x, y, { rule, shots = 2, end = "agree", resign = -1 } = {}) {   // x and y meet in the queue and play: end "agree" (both say x won) / "disagree" / "resign" (seat `resign` gives up)
      x.clear(); y.clear();
      x.send({ t: "queue", city: "lon", cue: "start", ...(rule ? { rule } : {}) }); await x.wait(m => m.t === "queued");
      y.send({ t: "queue", city: "lon", cue: "start", ...(rule ? { rule } : {}) });
      const mx = await x.wait(m => m.t === "match", 4000), my = await y.wait(m => m.t === "match", 4000);
      if (!mx || !my) return { err: "no match" };
      for (let i = 0; i < shots; i++) { const s = i % 2 ? y : x; s.send({ t: "shot", a: 1, p: 0.5 }); await sleep(30); }
      if (end === "agree") { x.send({ t: "result", winner: mx.seat }); y.send({ t: "result", winner: mx.seat }); }
      else if (end === "disagree") { x.send({ t: "result", winner: mx.seat }); y.send({ t: "result", winner: my.seat }); }
      else (resign === 0 ? x : y).send({ t: "resign" });
      const e = await x.wait(m => m.t === "end", 7000); await sleep(150);
      return { e, mx, my, ex: x.last("elo"), ey: y.last("elo") };
    }
    let g = await pool(A, B);
    ok(g.e && g.e.reason === "normal" && g.mx.rule !== "nine", "8-ball: a played match ends normally", g.e);
    ok(g.ex && g.ex.game === "eight" && g.ex.r === 1220 && g.ex.d === 20 && g.ex.n === 1 && g.ey && g.ey.r === 1180 && g.ey.d === -20, "8-ball: both phones are told their new Elo at once (+20 / -20)", [g.ex, g.ey]);
    g = await pool(A, B, { shots: 0 });
    ok(g.e && !g.ex && !g.ey, "8-ball: a match without a single shot does not count", [g.e, g.ex]);
    ok(g.mx && Array.isArray(g.mx.elo) && g.mx.elo[g.mx.seat] === 1220 && g.mx.elo[1 - g.mx.seat] === 1180 && JSON.stringify(g.my.elo) === JSON.stringify(g.mx.elo), "8-ball: the match message tells both phones both ratings (shown next to the names)", [g.mx && g.mx.elo, g.mx && g.mx.seat]);
    g = await pool(A, B, { end: "disagree" });
    ok(g.e && !g.ex && !g.ey, "8-ball: the two phones disagree about the winner: it does not count", [g.e, g.ex]);
    g = await pool(A, B, { end: "resign", resign: 1, shots: 3 });
    ok(g.e && g.e.reason === "resign" && !g.ex && !g.ey, "8-ball: a resignation before the 4th shot does not count", [g.e, g.ex]);
    g = await pool(A, B, { end: "resign", resign: 1, shots: 4 });
    ok(g.e && g.e.reason === "resign" && g.ex && g.ex.d > 0 && g.ex.n === 2 && g.ey && g.ey.d < 0, "8-ball: a resignation after the first shots counts (a win for the other)", [g.ex, g.ey]);
    g = await pool(A, B); ok(g.ex && g.ex.n === 3, "8-ball: the 3rd rated match of the pair today counts", g.ex);
    g = await pool(A, B); ok(g.e && !g.ex && !g.ey, "8-ball: the 4th match of the same pair today does not", [g.e, g.ex]);
    g = await pool(C, D); ok(g.ex && g.ex.game === "eight" && g.ex.r === 1220, "8-ball: other players are counted as usual", g.ex);
    g = await pool(C, A, { rule: "nine" });
    ok(g.mx && JSON.stringify(g.mx.elo) === "[1200,1200]", "9-ball: the match message carries the 9-ball ratings (not the 8-ball ones)", g.mx && g.mx.elo);
    ok(g.mx && g.mx.rule === "nine" && g.ex && g.ex.game === "nine" && g.ex.r === 1220 && g.ey && g.ey.game === "nine" && g.ey.r === 1180, "9-ball: its own rating (the 8-ball one does not move)", [g.ex, g.ey]);

    await sleep(600);
    let v = await elo(A, "eight");
    ok(v && v.game === "eight" && v.cc === "" && v.min === 1 && v.every === 500 && v.stats.players === 4 && v.stats.rated === 4 && v.stats.games === 4, "/api/elo 8-ball, the world: 4 players, 4 rated matches", v && v.stats);
    ok(v && v.top.length === 4 && v.top[0].name === "Ann" && v.top[0].rank === 1 && v.top.every((r, i) => !i || v.top[i - 1].r >= r.r) && v.top.every(r => r.id && r.avatar !== undefined && r.n >= 1 && typeof r.d7 === "number" && typeof r.wp === "number"), "the world table: the best first, with the name, avatar, games, 7 days, win %", v && v.top);
    ok(v && v.me && v.me.name === "Ann" && v.me.rank === 1 && v.me.n === 3 && v.me.w === 3 && v.me.wp === 100 && v.me.need === 0 && v.all.eight.n === 3 && v.all.nine && v.all.nine.r === 1180 && v.all.shashka === null, "my card: rank 1, 3 games, all won, my 9-ball rating, no shashka yet", v && { me: v.me, all: v.all });
    const t0 = v.top.find(r => r.name === "Bob"); ok(t0 && t0.country === "UZ" && t0.d7 === t0.r - 1200, "the 7-day change of a player who started today = his rating - 1200", t0);
    const vu = await elo(B, "eight", "uz");
    ok(vu && vu.cc === "UZ" && vu.top.every(r => r.country === "UZ") && vu.top.length === 3 && vu.stats.players === 3 && vu.me.rank === vu.top.findIndex(r => r.name === "Bob") + 1, "/api/elo ?cc=uz: Uzbekistan's players only, my place among them", vu && { top: vu.top.map(r => r.name), st: vu.stats, me: vu.me && vu.me.rank });
    const bad = await fetch(base + "/api/elo?game=snooker", { headers: { Authorization: "Bearer " + A.acct.id + ":" + A.acct.token } });
    ok(bad.status === 400, "an unknown game: 400", bad.status);
    const anon = await fetch(base + "/api/elo?game=nine"); ok(anon.status === 401, "without an account: 401 (the game always has one)", anon.status);
    const v9 = await elo(C, "nine"); ok(v9 && v9.top.length === 2 && v9.top[0].name === "Cat" && v9.me.rank === 1 && v9.stats.games === 1, "/api/elo 9-ball: its own table", v9 && v9.top);

    // ---------------------------------------------------------------- shashka: a room of two friends
    async function board(x, y) {
      x.clear(); y.clear(); x.send({ t: "bcreate", game: "shashka", cue: "start" }); const r0 = await x.wait(m => m.t === "broom");
      y.send({ t: "bjoin", code: r0.code }); await x.wait(m => m.t === "broom" && m.seats[1]);
      x.clear(); y.clear(); x.send({ t: "bstart" });
      const ma = await x.wait(m => m.t === "bmatch"); await y.wait(m => m.t === "bmatch");
      const W = ma.first === 0 ? x : y, Bk = W === x ? y : x; return { ma, W, Bk, code: r0.code };
    }
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    async function moves(m, n) {   // n legal moves (n = Infinity: to the end of the match by the rules) - the server's shadow copy plays the same moves
      const G = R.shNew(); let k = 0;
      while (!G.over && k < n) {
        const legal = R.shGen(G.b, G.side); if (!legal.length) break;
        const mv = legal[Math.floor(rnd() * legal.length)], mover = G.side === 1 ? m.W : m.Bk, other = mover === m.W ? m.Bk : m.W;
        R.shPlay(G, mv); k++; mover.send({ t: "bmove", path: mv.path });
        if (!(await other.wait(q => q.t === "bmove" && q.n === k, 3000))) return { G, k, err: "no relay " + k };
      }
      return { G, k };
    }
    let m = await board(A, B), pl = await moves(m, Infinity);
    ok(pl.G.over && !pl.err, "shashka: a match played by the rules to its end", { over: pl.G.over, k: pl.k, err: pl.err });
    const wseat = pl.G.over.winner === 0 ? -1 : pl.G.over.winner > 0 ? m.ma.first : 1 - m.ma.first;
    m.W.send({ t: "bover", room: m.ma.room, winner: wseat, why: pl.G.over.why }); await A.wait(q => q.t === "bend", 3000); await sleep(200);
    const ea = A.last("elo"), eb = B.last("elo");
    ok(ea && eb && ea.game === "shashka" && eb.game === "shashka" && (wseat < 0 ? ea.d === 0 && eb.d === 0 && ea.s === 0.5 : (wseat === 0 ? ea.d === 20 && eb.d === -20 : ea.d === -20 && eb.d === 20)), "shashka: the end by the rules counts (the server's own copy of the rules decided it)", { wseat, ea, eb, why: pl.G.over.why });
    A.send({ t: "bleave" }); B.send({ t: "bleave" }); await sleep(300);
    m = await board(C, D); pl = await moves(m, 7); C.clear(); D.clear();
    m.W.send({ t: "bover", room: m.ma.room, winner: m.W === C ? 1 : 0, why: "resign" }); await C.wait(q => q.t === "bend", 3000); await sleep(200);
    ok(!pl.err && !C.last("elo") && !D.last("elo"), "shashka: a resignation after 7 moves does not count", pl.err);
    C.send({ t: "bleave" }); D.send({ t: "bleave" }); await sleep(300);
    m = await board(C, D); pl = await moves(m, 8); C.clear(); D.clear();
    const res = m.W; res.send({ t: "bover", room: m.ma.room, winner: res === C ? 1 : 0, why: "resign" }); await C.wait(q => q.t === "bend", 3000); await sleep(200);
    const winner = res === C ? D : C, ew = winner.last("elo"), el = res.last("elo");
    ok(!pl.err && ew && el && ew.game === "shashka" && ew.d === 20 && el.d === -20, "shashka: a resignation after 8 moves counts: a win for the other", [pl.err, ew, el]);
    C.send({ t: "bleave" }); D.send({ t: "bleave" }); await sleep(300);
    m = await board(A, B);
    { const sa = m.ma.seats.find(q => q && q.name === "Ann"), sb = m.ma.seats.find(q => q && q.name === "Bob"), rb = m.ma.seats.find(q => q && q.name === "Bob");
      ok(sa && sb && sa.elo === ea.r && sb.elo === eb.r && rb, "shashka: the room's seats carry each player's shashka rating (shown next to the names)", [sa && sa.elo, sb && sb.elo, ea.r, eb.r]); }
    pl = await moves(m, 3); A.clear(); B.clear();
    m.W.send({ t: "bover", room: m.ma.room, winner: m.W === A ? 0 : 1, why: "stuck" }); await A.wait(q => q.t === "bend", 3000); await sleep(200);
    ok(!A.last("elo") && !B.last("elo"), "shashka: a phone that claims a win the rules do not show: nothing", [A.last("elo"), B.last("elo")]);
    A.send({ t: "bleave" }); B.send({ t: "bleave" }); await sleep(300);

    // ---------------------------------------------------------------- Ludo: two people, a friendly quick match to its end
    {
      A.clear(); B.clear(); A.send({ t: "bcreate", game: "ludo", cue: "start", tbl: "", n: 2, mode: "quick" }); const r0 = await A.wait(q => q.t === "broom" && q.game === "ludo");
      B.send({ t: "bjoin", code: r0.code, cue: "start", tbl: "" }); await A.wait(q => q.t === "broom" && q.seats.every(Boolean), 3000);
      A.clear(); B.clear(); A.send({ t: "bstart" });
      const mA = await A.wait(q => q.t === "bmatch", 4000);
      const seatOf = c => mA.seats.findIndex(s => s && s.name === c.name);
      for (const c of [A, B]) {
        c.seat = seatOf(c); c.auto = true;
        c.lplay = vw => { const G = vw.g; if (G.over || G.turn !== c.seat) return; setTimeout(() => { if (G.phase === "roll") c.send({ t: "lact", k: "roll" }); else if (G.phase === "move") { const ch = R.ldChoices(G); if (ch.length) c.send({ t: "lact", k: "move", i: ch[ch.length - 1] }); } }, 15); };
      }
      const v0 = await A.wait(q => q.t === "lview", 3000); if (v0) { A.lplay(v0); B.lplay(v0); }
      const e = await A.wait(q => q.t === "bend", 120000); await sleep(300); A.auto = B.auto = false;
      const lv = [...A.msgs].reverse().find(q => q.t === "lview" && q.g.over);
      const W = e && e.winner === A.seat ? A : B, L = W === A ? B : A, ew2 = W.last("elo"), el2 = L.last("elo");
      const counts = lv && (lv.g.no | 0) >= 8;
      ok(e && e.why === "home" && lv, "Ludo: a friendly match of two people is played to its end", e);
      ok(counts && ew2 && ew2.game === "ludo" && ew2.d === 20 && el2 && el2.d === -20, "Ludo: the winner +20, the loser -20 (a quick match lasts more than the first 8 turns)", { no: lv && lv.g.no, ew2, el2 });
      A.send({ t: "bleave" }); B.send({ t: "bleave" }); await sleep(300);
    }
    await sleep(600);
    v = await elo(C, "shashka");
    ok(v && v.top.length >= 2 && v.stats.games === 2 + 0 && v.me && v.me.n === 1, "/api/elo shashka: the two rated matches, my one game", v && { st: v.stats, me: v.me });
    v = await elo(A, "ludo"); ok(v && v.stats.games === 1 && v.stats.players === 2 && v.top.length === 2 && v.me.n === 1, "/api/elo ludo: the match, both players", v && v.stats);
    ok(!/elo:/.test(errs), "the server logged no Elo error", errs.slice(0, 400));
  } finally { srv.kill(); }
}

(async () => {
  try { await unit(); await server(); } catch (e) { fail++; console.log("FAIL: crashed", e && e.stack || e); }
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
