#!/usr/bin/env node
// The weekly boards of the other games (shashka, chess, mafia, air hockey, Ludo), on the real server:  node server/test_gboard.js   (B8_ROOT=<repo copy>; about 3 minutes)
// The owner (Dec 2): "each game gets its own rating, a 7-day contest like the billiard one, prizes 1st 150, 2nd 100, 3rd 50, announced after the 7 days".
// A board counts WINS against real people that the SERVER itself vouched for. What is checked:
//  - /api/gboard?game=...: the shape (prizes, countdown, me, total), a bad game name, an empty board
//  - chess / shashka without a stake: a win counts when the server's shadow copy of the rules agrees (a mate) or when the phone resigns after enough moves; a phone that only SAYS it won, a resignation after a few moves,
//    a match with an illegal move, leaving, and a second report of the same match count nothing; the same two accounts give each other at most 3 wins a week
//  - a stake match (the server plays the rules itself) counts the same way
//  - air hockey / Ludo: only the server's own result counts (a goal / a token home; a resignation does not). (Ludo took the table tennis's place on Dec 10.)
//  - Mafia: every real player on the winning side counts, but only in a match of at least 3 real players
//  - the week closes: 150 / 100 / 50 TABLE COINS (the games' own currency, u.tc) for the top 3 of EVERY game, nothing for #4, the top ten and each player's own place are kept ("O'tgan hafta"), a prize is delivered once, the new week starts empty
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8812, base = `http://localhost:${P}`;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const api = async (acct, p, body) => { const r = await fetch(base + p, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(acct ? { Authorization: `Bearer ${acct.id}:${acct.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
function client(acct, name) {
  const c = { name, acct, msgs: [], ws: null, ast: [], auto: false, acted: new Set() };
  c.open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${P}/ws?id=${acct.id}&token=${acct.token}`); c.ws = ws; ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.t === "ast") { c.ast.push(m); if (c.ast.length > 60) c.ast.shift(); } else { c.msgs.push(m); if (m.t === "mview" && c.auto) c.play(m.v); } }; ws.onopen = () => res(); ws.onerror = () => rej(new Error("ws")); });
  c.send = m => c.ws.send(JSON.stringify(m));
  c.last = t => [...c.msgs].reverse().find(m => m.t === t);
  c.wait = async (pred, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.msgs.find(pred); if (m) return m; await sleep(25); } return null; };
  c.clear = () => { c.msgs.length = 0; c.ast.length = 0; };
  c.drop = () => { try { c.ws.close(); } catch (e) {} };
  c.play = v => {   // a simple Mafia player: its own part of every phase, once
    if (c.acted.has(v.phase + ":" + v.day) || v.you < 0 || !v.alive[v.you] || v.phase === "over") return; c.acted.add(v.phase + ":" + v.day);
    const al = v.alive.map((a, i) => a ? i : -1).filter(i => i >= 0), others = al.filter(i => i !== v.you), mates = v.mates || [];
    setTimeout(() => { try {
      if (v.phase === "night") { if (v.role === "mafia") c.send({ t: "mact", k: "kill", to: others.filter(i => !mates.includes(i))[0] }); else if (v.role === "doctor") c.send({ t: "mact", k: "save", to: v.lastSave === v.you ? others[0] : v.you }); else if (v.role === "sheriff") { const done = (v.found || []).map(f => f.seat); const t = others.find(i => !done.includes(i)); if (t !== undefined) c.send({ t: "mact", k: "check", to: t }); } }
      else if (v.phase === "day") c.send({ t: "mact", k: "ready" });
      else if (v.phase === "vote") { const m = (v.found || []).find(f => f.mafia && v.alive[f.seat]); const pool = others.filter(i => !mates.includes(i)); c.send({ t: "mact", k: "vote", to: m ? m.seat : pool[Math.floor(Math.random() * pool.length)] }); }
    } catch (e) {} }, 30 + Math.random() * 200);
  };
  return c;
}
const weekStart = t => { const d = new Date(t), day = (d.getUTCDay() + 6) % 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day); };
const iso = t => new Date(t).toISOString().slice(0, 10);
(async () => {
  const R = require(path.join(ROOT, "server", "boardrules.js")).load();
  if (!R.ok) { console.log("the rules do not load:", R.why); process.exit(1); }
  // ---- legal games made with the server's own rules
  const shMoves = n => { const G = R.shNew(), out = []; for (let i = 0; i < n; i++) { const mv = R.shGen(G.b, G.side)[0]; if (!mv || G.over) break; out.push(mv.path.slice()); R.shPlay(G, mv); } return out; };
  const MC = { fool: [[53, 45], [12, 28], [54, 38], [3, 39]], scholar: [[52, 36], [12, 28], [61, 34], [1, 18], [59, 31], [6, 21], [31, 13]] };   // Black mates in 4 plies / White mates in 7 plies
  for (const [k, mv, win] of [["fool", MC.fool, -1], ["scholar", MC.scholar, 1]]) { const G = R.mcNew(); for (const p of mv) { const m = R.mcFind(G, p); if (!m) { console.log("illegal move in", k, p); process.exit(1); } R.mcPlay(G, m); } ok(G.over && G.over.why === "mate" && G.over.winner === win, `the test game '${k}' is a mate for ${win > 0 ? "White" : "Black"}`, G.over); }
  const SH = shMoves(18); ok(SH.length === 18, "18 legal shashka plies for the test", SH.length);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8gb-"));
  const env = { ...process.env, PORT: String(P), DATA_DIR: tmp, BROOM_GRACE_MS: "1500", BROOM_OPEN_GRACE_MS: "3000", ARC_TO_TEST: "1,2", MAFIA_SCALE: "0.03", LUDO_SCALE: "0.05", WORLD_REQ_MS: "8000" };
  const up = async () => { for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/api/health")).ok) return true; } catch (e) {} await sleep(300); } return false; };
  const SO = process.env.GB_LOG ? ["ignore", "inherit", "inherit"] : "ignore";   // GB_LOG=1: show the server's own output
  let srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env, stdio: SO }); await up();
  const stop = async () => { srv.kill("SIGTERM"); await sleep(1200); };
  try {
    const acc = {}, cs = {}; for (const n of ["Ann", "Bob", "Cat", "Dan", "Eve"]) { acc[n] = (await api(null, "/api/register", { name: n, avatar: 3 })).j; cs[n] = client(acc[n], n); await cs[n].open(); }
    const { Ann: A, Bob: B, Cat: C, Dan: D, Eve: E } = cs;
    const gb = async (n, game) => (await api(acc[n], "/api/gboard?game=" + game)).j;
    const wins = async (n, game) => { const j = await gb(n, game); return j.me ? j.me.gw : -1; };

    // ------------------------------------------------------------------ the page of the board
    for (const game of ["shashka", "magic", "mafia", "hockey", "ludo"]) {
      const j = await gb("Ann", game);
      ok(j.game === game && JSON.stringify(j.prizes) === "[150,100,50]" && j.week === iso(weekStart(Date.now())) && j.endsAt === weekStart(Date.now()) + 7 * 864e5 && Array.isArray(j.top) && j.top.length === 0 && j.total === 0 && j.me && j.me.name === "Ann" && j.me.rank === null && j.me.gw === 0, `${game}: an empty board with the prizes 150 / 100 / 50, the week, the countdown and my own row`, j);
    }
    ok((await api(acc.Ann, "/api/gboard?game=billiard")).s === 400 && (await api(acc.Ann, "/api/gboard")).s === 400 && (await api(acc.Ann, "/api/gboard?game=__proto__")).s === 400, "an unknown game name is refused (400)");
    ok((await api(null, "/api/gboard?game=shashka")).s === 401, "the board needs an account (401)");

    // ------------------------------------------------------------------ helpers: a room, a match, a game played move by move
    const room = async (host, guest, game, stake) => {
      host.clear(); guest.clear(); host.send({ t: "bcreate", game, to: 1, ...(stake ? { stake } : {}), cue: "start", tbl: "" }); const r = await host.wait(m => m.t === "broom" && m.game === game);
      guest.send({ t: "bjoin", code: r.code, cue: "start", tbl: "" }); await guest.wait(m => m.t === "broom" && m.seats.every(Boolean)); return r;
    };
    const start = async (host, guest) => { host.clear(); guest.clear(); host.send({ t: "bstart" }); const a = await host.wait(m => m.t === "bmatch"), b = await guest.wait(m => m.t === "bmatch"); await sleep(150); return a; };
    const pace = async c => {   // the server's token bucket for "brematch": 4 in a burst, then one more every 5 seconds: the test asks only when a token is there
      const b = c.bk || (c.bk = { n: 4, t: Date.now() }), now = Date.now(); b.n = Math.min(4, b.n + (now - b.t) / 5000); b.t = now;
      if (b.n < 1.15) { const w = Math.ceil((1.15 - b.n) * 5000); await sleep(w); b.n = Math.min(4, b.n + w / 5000); b.t = Date.now(); } b.n -= 1;
    };
    const rematch = async (host, guest) => {
      await pace(host); await pace(guest); await sleep(300); host.clear(); guest.clear(); host.send({ t: "brematch" }); guest.send({ t: "brematch" }); const a = await host.wait(m => m.t === "bmatch", 6000); await guest.wait(m => m.t === "bmatch", 3000); await sleep(150);
      if (!a) console.log("NO REMATCH; host got", JSON.stringify(host.msgs.slice(-4)).slice(0, 600), "guest got", JSON.stringify(guest.msgs.slice(-4)).slice(0, 600));
      return a;
    };
    const leave = async (...cl) => { for (const c of cl) { c.send({ t: "bleave" }); } await sleep(350); };
    // plays `moves` (the side that has the move sends it); the white seat is `first`
    const playMoves = async (match, byColor, moves) => {
      for (let i = 0; i < moves.length; i++) { const c = byColor(i % 2 === 0), other = byColor(i % 2 !== 0); c.send({ t: "bmove", path: moves[i] }); const got = await other.wait(m => m.t === "bmove" && m.n === i + 1 && m.room === match.room, 3000); if (!got) return false; }
      return true;
    };
    const seatsOf = (match, X, Y) => { const white = match.first === 0 ? X : Y; return { white, black: white === X ? Y : X, byColor: w => w ? white : (white === X ? Y : X) }; };   // X is the host (seat 0)

    // ------------------------------------------------------------------ chess without a stake
    await room(A, B, "magic"); let m = await start(A, B), S = seatsOf(m, A, B);
    // a phone that only SAYS it won (no moves) counts nothing
    A.send({ t: "bover", room: m.room, winner: 0, why: "mate" }); await B.wait(m => m.t === "bend", 2000); await sleep(200);
    ok((await gb("Ann", "magic")).total === 0, "chess: a phone that says it won with no moves played counts nothing", await gb("Ann", "magic"));
    // a real mate: Ann wins as White or as Black
    m = await rematch(A, B); S = seatsOf(m, A, B);
    const annWhite = S.white === A; ok(await playMoves(m, S.byColor, annWhite ? MC.scholar : MC.fool), "chess: the mate is played move by move (relayed)");
    S.byColor(annWhite).send({ t: "bover", room: m.room, winner: annWhite ? m.first : 1 - m.first, why: "mate" }); await B.wait(m => m.t === "bend", 3000); await sleep(250);
    let ga = await gb("Ann", "magic");
    ok(ga.total === 1 && ga.top.length === 1 && ga.top[0].name === "Ann" && ga.top[0].gw === 1 && ga.me.rank === 1 && ga.me.gw === 1 && (await gb("Bob", "magic")).me.rank === null && (await gb("Bob", "magic")).me.gw === 0, "chess: the mate counts ONE win for the winner (board: Ann #1 with 1, Bob nothing)", { top: ga.top.map(x => [x.name, x.gw]), me: ga.me && [ga.me.rank, ga.me.gw] });
    S.byColor(annWhite).send({ t: "bover", room: m.room, winner: annWhite ? m.first : 1 - m.first, why: "mate" }); await sleep(300);
    ok(await wins("Ann", "magic") === 1, "chess: a second report of the same match counts nothing more");
    // the phone LIES about the winner: the server's rules decide (Bob claims the win Ann earned)
    m = await rematch(A, B); S = seatsOf(m, A, B); const bobWhite = S.white === B;
    await playMoves(m, S.byColor, bobWhite ? MC.scholar : MC.fool);   // Bob really mates...
    const loser = S.byColor(!bobWhite); loser.send({ t: "bover", room: m.room, winner: 1 - (loser === A ? 0 : 1) === m.first ? 0 : 1, why: "mate" });   // ...but the LOSER's phone reports it with the wrong winner
    await A.wait(m => m.t === "bend", 3000); await sleep(250);
    ok(await wins("Bob", "magic") === 1 && await wins("Ann", "magic") === 1, "chess: the winner is the server's (the rules), not what the reporting phone says: Bob gets his win", [await wins("Bob", "magic"), await wins("Ann", "magic")]);
    // the pair limit: Ann beats Bob again and again; only 3 wins a week count between the same two accounts
    for (let i = 0; i < 4; i++) {
      m = await rematch(A, B); if (!m) console.log("loop", i); S = seatsOf(m, A, B); const aw = S.white === A;
      await playMoves(m, S.byColor, aw ? MC.scholar : MC.fool); S.byColor(aw).send({ t: "bover", room: m.room, winner: aw ? m.first : 1 - m.first, why: "mate" }); await B.wait(m => m.t === "bend", 3000); await sleep(200);
    }
    ok(await wins("Ann", "magic") === 3, "chess: the same two accounts give each other at most 3 wins a week (Ann beat Bob 5 times: 3 count)", await wins("Ann", "magic"));
    ok(await wins("Bob", "magic") === 1, "...and Bob's own win over Ann is a separate pair: it still counts", await wins("Bob", "magic"));
    await leave(A, B);
    // another opponent: Ann beats Cat (a new pair) and it counts
    await room(A, C, "magic"); m = await start(A, C); S = seatsOf(m, A, C); { const aw = S.white === A; await playMoves(m, S.byColor, aw ? MC.scholar : MC.fool); S.byColor(aw).send({ t: "bover", room: m.room, winner: aw ? m.first : 1 - m.first, why: "mate" }); await C.wait(m => m.t === "bend", 3000); await sleep(250); }
    ok(await wins("Ann", "magic") === 4, "chess: a win over a NEW opponent (Cat) still counts (4)", await wins("Ann", "magic"));
    await leave(A, C);

    // ------------------------------------------------------------------ shashka without a stake: a resignation counts only after enough moves, only on a legal game
    await room(A, B, "shashka"); m = await start(A, B); S = seatsOf(m, A, B);
    ok(await playMoves(m, S.byColor, SH.slice(0, 4)), "shashka: 4 legal plies are relayed");
    B.send({ t: "bover", room: m.room, winner: 0, why: "resign" }); await A.wait(m => m.t === "bend", 2000); await sleep(200);
    ok((await gb("Ann", "shashka")).total === 0, "shashka: a resignation after only 4 moves counts nothing", await gb("Ann", "shashka"));
    m = await rematch(A, B); S = seatsOf(m, A, B);
    ok(await playMoves(m, S.byColor, SH), "shashka: 18 legal plies are relayed");
    S.byColor(false).send({ t: "bover", room: m.room, winner: m.first, why: "resign" }); await A.wait(m => m.t === "bend", 3000); await sleep(250);   // Black resigns: White wins
    let gs = await gb("Ann", "shashka");
    ok(gs.total === 1 && gs.top[0].name === (S.white === A ? "Ann" : "Bob") && gs.top[0].gw === 1, "shashka: a resignation after 18 legal moves counts one win for the OTHER player (White)", gs.top.map(x => [x.name, x.gw]));
    // a match with an illegal move in it counts nothing even when the resignation comes after enough moves
    m = await rematch(A, B); S = seatsOf(m, A, B);
    { const bad = SH.slice(); bad[6] = [0, 63]; await playMoves(m, S.byColor, bad); S.byColor(false).send({ t: "bover", room: m.room, winner: m.first, why: "resign" }); await A.wait(m => m.t === "bend", 3000); await sleep(250); }
    ok((await gb("Ann", "shashka")).total === 1, "shashka: a match with an illegal move in it counts nothing (the server's shadow rules refuse it)", (await gb("Ann", "shashka")).total);
    // leaving a match is not a win
    m = await rematch(A, B); S = seatsOf(m, A, B); await playMoves(m, S.byColor, SH); await leave(B); await sleep(1800);
    ok((await gb("Ann", "shashka")).total === 1, "shashka: leaving after many moves is not a counted win", (await gb("Ann", "shashka")).total);
    await leave(A);

    // ------------------------------------------------------------------ a stake match: the server plays the rules itself
    await room(C, D, "magic", 3); m = await start(C, D); S = seatsOf(m, C, D);
    { const cw = S.white === C; ok(await playMoves(m, S.byColor, cw ? MC.scholar : MC.fool), "stake chess: the mate is played"); const e = await C.wait(m => m.t === "bend", 4000);
      ok(e && e.why === "mate" && e.stake === 3 && e.winner === (cw ? m.first : 1 - m.first), "stake chess: the server ends the match by the rules (mate)", e); await sleep(300);
      ok(await wins("Cat", "magic") === 1 && await wins("Dan", "magic") === 0, "stake chess: the winner (Cat: she mated, as White or as Black) gets the win on the chess board, Dan none", [await wins("Cat", "magic"), await wins("Dan", "magic"), cw]); }
    await leave(C, D);
    // a resignation after 18 moves in a stake shashka match counts, one after 4 does not
    await room(C, D, "shashka", 3); m = await start(C, D); S = seatsOf(m, C, D); await playMoves(m, S.byColor, SH.slice(0, 4)); D.send({ t: "bover", room: m.room, why: "resign" }); await C.wait(m => m.t === "bend", 3000); await sleep(250);
    ok((await gb("Cat", "shashka")).me.gw === 0 && (await gb("Dan", "shashka")).me.gw === 0, "stake shashka: a resignation after 4 moves counts nothing", [(await gb("Cat", "shashka")).me.gw, (await gb("Dan", "shashka")).me.gw]);
    m = await rematch(C, D); S = seatsOf(m, C, D); await playMoves(m, S.byColor, SH); S.byColor(false).send({ t: "bover", room: m.room, why: "resign" }); await C.wait(m => m.t === "bend", 3000); await sleep(300);
    ok((await wins(S.white === C ? "Cat" : "Dan", "shashka")) === 1, "stake shashka: a resignation after 18 moves counts one win for the other player", [await wins("Cat", "shashka"), await wins("Dan", "shashka")]);
    await leave(C, D);

    // ------------------------------------------------------------------ air hockey: the server's own score counts, a resignation does not
    const hockey = async (X, Y) => {   // X hosts; the server serves the puck to seat `first`, that seat shoots it into the other's goal (first goal wins: this test only)
      const r = await room(X, Y, "hockey"); const mm = await start(X, Y); const att = mm.first, atk = att === 0 ? X : Y, dfn = att === 0 ? Y : X, dir = att === 0 ? 1 : -1;
      dfn.send({ t: "ainp", x: dir * 92, z: -42 }); await sleep(1100); atk.send({ t: "ainp", x: -dir * 25, z: 0 });
      const e = await X.wait(m => m.t === "bend", 8000); await sleep(250); return { e, att, atkName: atk.name, dfnName: dfn.name };
    };
    { const h = await hockey(D, E);
      ok(h.e && h.e.why === "score" && h.e.winner === h.att, "hockey: the server scores the goal and ends the match", h.e);
      ok(await wins(h.atkName, "hockey") === 1 && await wins(h.dfnName, "hockey") === 0, "hockey: the scorer gets ONE win on the air hockey board, the other nothing", [await wins(h.atkName, "hockey"), await wins(h.dfnName, "hockey")]);
      await leave(D, E); }
    // a resignation (or leaving) in an arcade match is not a win
    await room(D, E, "hockey"); m = await start(D, E); E.send({ t: "bover", room: m.room, why: "resign" }); { const e = await D.wait(m => m.t === "bend", 3000); ok(e && e.winner === 0, "hockey: a resignation ends the match for the other seat", e); } await sleep(250);
    ok(await wins("Dan", "hockey") + await wins("Eve", "hockey") === 1, "hockey: ...but a resignation counts nothing", [await wins("Dan", "hockey"), await wins("Eve", "hockey")]);
    await leave(D, E);

    // ------------------------------------------------------------------ Ludo: the server throws every die and moves every token; a token home is the server's own result
    { D.clear(); E.clear(); D.send({ t: "bcreate", game: "ludo", n: 2, mode: "quick", cue: "start", tbl: "" }); const rl = await D.wait(m => m.t === "broom" && m.game === "ludo");
      E.send({ t: "bjoin", code: rl.code, cue: "start", tbl: "" }); await E.wait(m => m.t === "broom" && m.seats.every(Boolean)); m = await start(D, E);
      const seatOf = c => m.seats.findIndex(x => x && x.name === c.name); let on = true;
      const player = c => (async () => { let seen = 0; while (on) { const v = [...c.msgs].reverse().find(x => x.t === "lview");
        if (v && v.seq !== seen && !v.g.over && v.g.turn === seatOf(c)) { seen = v.seq; if (v.g.phase === "roll") c.send({ t: "lact", k: "roll" }); else if (v.g.phase === "move") { const ch = R.ldChoices(v.g); if (ch.length) c.send({ t: "lact", k: "move", i: ch[0] }); } }
        await sleep(30); } })();
      player(D); player(E); const el = await D.wait(m => m.t === "bend", 90000); on = false; await sleep(300);
      ok(el && el.why === "home" && el.winner >= 0, "ludo: the match is played to a token home (the server's dice and moves)", el);
      const lw = el ? m.seats[el.winner].name : "";
      ok(el && await wins(lw, "ludo") === 1 && await wins(lw === "Dan" ? "Eve" : "Dan", "ludo") === 0, "ludo: the winner gets ONE win on the Ludo board", [await wins("Dan", "ludo"), await wins("Eve", "ludo")]);
      await leave(D, E); }

    // ------------------------------------------------------------------ Mafia: every real player on the winning side counts, in a match of 3 or more real players
    A.clear(); B.clear(); C.clear(); A.send({ t: "bcreate", game: "mafia", cue: "start" }); const rm0 = await A.wait(m => m.t === "broom" && m.game === "mafia");
    for (const c of [B, C]) { c.send({ t: "bjoin", code: rm0.code }); await c.wait(m => m.t === "broom"); }
    for (const c of [A, B, C]) { c.clear(); c.acted.clear(); c.auto = true; } A.send({ t: "bstart" });
    const roles = {}; for (const c of [A, B, C]) roles[c.name] = (await c.wait(m => m.t === "mview")).v.role;
    const over = await A.wait(m => m.t === "mview" && m.v.phase === "over", 45000); await sleep(400);
    ok(over && over.v.winner, "mafia: a match of 3 people + 2 bots is played to the end", over && over.v.winner);
    const side = n => (roles[n] === "mafia") === (over.v.winner === "mafia");
    const mw = { Ann: await wins("Ann", "mafia"), Bob: await wins("Bob", "mafia"), Cat: await wins("Cat", "mafia") };
    ok(["Ann", "Bob", "Cat"].every(n => mw[n] === (side(n) ? 1 : 0)), "mafia: each real player on the WINNING side gets one win, the others none", { roles, winner: over && over.v.winner, mw });
    const tp = await gb("Ann", "mafia"); ok(tp.total === ["Ann", "Bob", "Cat"].filter(side).length, "mafia: the board lists exactly the winners", tp.top.map(x => [x.name, x.gw]));
    for (const c of [A, B, C]) c.auto = false; await leave(A, B, C);
    // only 2 real people (the rest are bots): no win
    D.clear(); E.clear(); D.send({ t: "bcreate", game: "mafia" }); const rm1 = await D.wait(m => m.t === "broom" && m.game === "mafia"); E.send({ t: "bjoin", code: rm1.code }); await E.wait(m => m.t === "broom");
    for (const c of [D, E]) { c.clear(); c.acted.clear(); c.auto = true; } D.send({ t: "bstart" });
    const over2 = await D.wait(m => m.t === "mview" && m.v.phase === "over", 45000); await sleep(400);
    ok(over2 && (await wins("Dan", "mafia")) === 0 && (await wins("Eve", "mafia")) === 0, "mafia: 2 real people against bots count nothing (at least 3 real players are needed)", [await wins("Dan", "mafia"), await wins("Eve", "mafia")]);
    for (const c of [D, E]) c.auto = false; await leave(D, E);
    for (const c of Object.values(cs)) c.drop();
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  await stop();

  // ------------------------------------------------------------------ the week closes: 150 / 100 / 50 for the top 3 of every game
  // last week's database: the boards of the games are filled by hand (like the live server filled them), the server is started (it closes the old week at start)
  const now = Date.now(), cur = weekStart(now), prev = iso(cur - 7 * 864e5), file = path.join(tmp, "db.json");
  const PL = ["Ann", "Bob", "Cat", "Dan", "Eve"], acct = {}, db = { users: {}, codes: {}, purchases: {}, meta: { state: { week: prev } }, clubs: {}, dms: {}, p2p: {} };
  // wins: shashka Ann 9 / Bob 7 / Cat 7 (Bob won first) / Dan 2 / Eve 1;  mafia Eve 5 / Dan 4 / Cat 1;  hockey Bob 3;  ludo nobody;  magic Cat 2 / Ann 2 (Ann won first)
  const W = { Ann: { shashka: 9, magic: 2 }, Bob: { shashka: 7, hockey: 3 }, Cat: { shashka: 7, mafia: 1, magic: 2 }, Dan: { shashka: 2, mafia: 4 }, Eve: { shashka: 1, mafia: 5 } };
  const AT = { Ann: { shashka: 5, magic: 100 }, Bob: { shashka: 10, hockey: 5 }, Cat: { shashka: 20, mafia: 3, magic: 200 }, Dan: { shashka: 4, mafia: 9 }, Eve: { shashka: 7, mafia: 6 } };
  PL.forEach((n, i) => { const nn = String(i).padStart(2, "0"), id = ("g" + nn).padEnd(16, "a"), token = ("t" + nn + "g").padEnd(48, "k"), code = ("G" + nn).padEnd(7, "Z"); acct[n] = { id, token };
    db.users[id] = { id, token, code, name: n, avatar: 3, frame: 0, level: 6, xp: 0, won: 0, wins: 0, games: 0, friends: [], referredBy: null, referrals: [], grants: [], inbox: [], gifted: {}, created: now - 20 * 864e5, lastSeen: now - 6 * 864e5, country: "UZ", league: 0,
      gw: { week: prev, w: W[n], at: AT[n], vs: {} } }; db.codes[code] = id; });
  fs.writeFileSync(file, JSON.stringify(db));
  srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env, stdio: SO }); await up();
  try {
    const sync = async n => (await api(acct[n], "/api/sync", { name: n, country: "UZ" })).j;
    const g = {}; for (const n of PL) g[n] = await sync(n);
    const cash = n => (g[n].grants || []).filter(x => x.kind === "gweekly").map(x => x.from + ":" + x.tc).sort().join();   // (the prize is in the table coins: grant.tc)
    ok(cash("Ann") === "#1 magic:150,#1 shashka:150", "Ann: 150 table coins for shashka #1 (9 wins) and 150 for chess #1 (2 wins, tied with Cat, but she got them first)", cash("Ann"));
    ok(cash("Bob") === "#1 hockey:150,#2 shashka:100", "Bob: shashka #2 (7 wins, reached before Cat) = 100, and the only one on the air hockey board = #1 = 150", cash("Bob"));
    ok(cash("Cat") === "#2 magic:100,#3 mafia:50,#3 shashka:50", "Cat: chess #2 (100), mafia #3 (50), shashka #3 (50)", cash("Cat"));
    ok(cash("Dan") === "#2 mafia:100" && cash("Eve") === "#1 mafia:150", "mafia: Eve #1 (150), Dan #2 (100); shashka #4 and #5 (Dan, Eve) get nothing", [cash("Dan"), cash("Eve")]);
    ok(PL.every(n => (g[n].grants || []).filter(x => x.kind === "gweekly").every(x => x.coins === 0 && x.cash === 0 && x.tc > 0)), "the grant only tells the player: table coins (tc), no cash and no coins in it (the phone must not add them again)", PL.map(n => cash(n)));
    // the coins are in the wallet (u.tc: the 12 of the start + the prizes), written in the history as "gweekly"
    const bal = { Ann: 12 + 150 + 150, Bob: 12 + 150 + 100, Cat: 12 + 100 + 50 + 50, Dan: 12 + 100, Eve: 12 + 150 };
    ok(PL.every(n => g[n].tc === bal[n]), "the wallet of every winner: 12 (start) + the prizes: Ann 312, Bob 262, Cat 212, Dan 112, Eve 162", PL.map(n => n + ":" + g[n].tc).join());
    const wl = (await api(acct.Ann, "/api/tc")).j;
    ok(wl.tc === 312 && wl.log.filter(x => x.k === "gweekly").map(x => x.g + ":" + x.d).sort().join() === "#1 magic:150,#1 shashka:150", "/api/tc: the balance 312 and the history says the two prizes (kind gweekly, '#1 shashka' / '#1 magic')", wl);
    ok(!PL.some(n => (g[n].grants || []).some(x => x.kind === "gweekly" && /ludo/.test(x.from))), "ludo: nobody won, nobody is paid");
    const again = await sync("Ann"); ok(!(again.grants || []).some(x => x.kind === "gweekly") && again.tc === 312, "a delivered prize is not delivered again (the wallet stays 312)", [again.grants, again.tc]);
    // the "last week" page of each game
    const lw = (await api(acct.Dan, "/api/gboard/lastweek?game=shashka")).j;
    ok(lw.lastWeek && lw.lastWeek.week === prev && lw.lastWeek.top.map(x => x.name).join() === "Ann,Bob,Cat,Dan,Eve" && lw.lastWeek.top[0].won === 9 && JSON.stringify(lw.prizes) === "[150,100,50]", "O'tgan hafta (shashka): the top ten of the week that ended, best first (ties: the earlier win)", lw.lastWeek);
    ok(lw.me && lw.me.rank === 4 && lw.me.won === 2 && lw.me.prize === 0, "...and Dan's own place: #4 with 2 wins, no prize", lw.me);
    const lwm = (await api(acct.Eve, "/api/gboard/lastweek?game=mafia")).j; ok(lwm.me && lwm.me.rank === 1 && lwm.me.prize === 150 && lwm.lastWeek.top.map(x => x.name).join() === "Eve,Dan,Cat", "O'tgan hafta (mafia): Eve #1 with the prize 150, the list Eve, Dan, Cat", lwm);
    const lwt = (await api(acct.Eve, "/api/gboard/lastweek?game=ludo")).j; ok(lwt.lastWeek && lwt.lastWeek.top.length === 0 && lwt.me === null, "O'tgan hafta (ludo): nobody played: an empty list, no place for anybody", lwt);
    ok((await api(acct.Eve, "/api/gboard/lastweek?game=nope")).s === 400, "an unknown game on the 'last week' page is refused");
    const all = (await api(acct.Eve, "/api/gboard/lastweek")).j;   // without a game: all five at once (the window with the five tabs)
    ok(all.week === prev && JSON.stringify(all.prizes) === "[150,100,50]" && ["shashka", "magic", "mafia", "hockey", "ludo"].every(k => Array.isArray(all.games[k])) && all.games.mafia.map(x => x.name).join() === "Eve,Dan,Cat" && all.games.hockey.map(x => x.name).join() === "Bob" && all.games.ludo.length === 0, "O'tgan hafta without a game name: the top ten of all five games in one answer", all);
    ok(all.me.mafia && all.me.mafia.rank === 1 && all.me.mafia.prize === 150 && all.me.shashka.rank === 5 && all.me.shashka.won === 1 && !all.me.hockey && !all.me.ludo, "...and Eve's own place in every game she played (nothing for hockey / Ludo)", all.me);
    // the new week starts empty
    for (const game of ["shashka", "magic", "mafia", "hockey", "ludo"]) { const j = (await api(acct.Ann, "/api/gboard?game=" + game)).j; ok(j.total === 0 && j.me.gw === 0 && j.me.rank === null && j.week === iso(cur), `${game}: the new week's board starts empty`, j); }
    // the sync answer carries last week's place of every game (the page shows "O'tgan hafta" once)
    ok(g.Ann.gLast && g.Ann.gLast.week === prev && g.Ann.gLast.g.shashka && g.Ann.gLast.g.shashka.rank === 1 && g.Ann.gLast.g.shashka.prize === 150 && g.Ann.gLast.g.magic.rank === 1, "/api/sync carries gLast: Ann's place and prize in every game she played last week", g.Ann.gLast);
    ok(g.Eve.gLast && g.Eve.gLast.g.mafia.rank === 1 && g.Eve.gLast.g.shashka.rank === 5 && g.Eve.gLast.g.shashka.prize === 0, "...Eve: mafia #1, shashka #5 without a prize", g.Eve.gLast);
    // a win in the new week starts that player's new count; last week's place stays readable
    ok((await api(acct.Ann, "/api/gboard/lastweek?game=shashka")).j.me.rank === 1, "last week's place is still readable after the new week began");
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  await stop(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {}
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
