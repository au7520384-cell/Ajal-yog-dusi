#!/usr/bin/env node
// The matches that "Start" finds (the random-opponent search) count on the weekly boards of all five games:  node server/test_bsearch_rating.js   (B8_ROOT=<repo copy>; about 1 minute)
// The owner (Dec 10), after the search was added: "Shashka shaxmat mafiya hokkey tennis hammasida aniq reyting ishlaydi aa" (= "the rating surely works in checkers, chess, mafia, hockey and tennis, right?").
// The table tennis is Ludo since Dec 10 (the owner: "Tennisni olib tashaver"), so its block plays a Ludo match found by Start.
// Every match here is started ONLY by the search (two or three lone hosts press Start, the server joins them), then played to a result the server vouches for
// (the same rules as server/test_gboard.js: legal moves, the server's own score, 3+ real Mafia players), and /api/gboard must show the win.
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8812, base = `http://localhost:${P}`;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const api = async (acct, p, body) => { const r = await fetch(base + p, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(acct ? { Authorization: `Bearer ${acct.id}:${acct.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
function client(acct, name) {
  const c = { name, acct, msgs: [], ws: null, auto: false, acted: new Set() };
  c.open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${P}/ws?id=${acct.id}&token=${acct.token}`); c.ws = ws; ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.t === "ast") return; c.msgs.push(m); if (m.t === "mview" && c.auto) c.play(m.v); }; ws.onopen = () => res(); ws.onerror = () => rej(new Error("ws")); });
  c.send = m => c.ws.send(JSON.stringify(m));
  c.last = t => [...c.msgs].reverse().find(m => m.t === t);
  c.wait = async (pred, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.msgs.find(pred); if (m) return m; await sleep(25); } return null; };
  c.clear = () => { c.msgs.length = 0; };
  c.room = async (game, extra) => { c.clear(); c.send({ t: "bcreate", game, cue: "start", tbl: "", ...(extra || {}) }); return c.wait(m => m.t === "broom" && m.game === game); };
  c.search = async (game, extra) => { const r = await c.room(game, extra); c.send({ t: "bstart" }); await c.wait(m => (m.t === "broom" && m.search === 1) || m.t === "bmatch", 3000); return r; };
  c.leave = async () => { c.send({ t: "bleave" }); await sleep(200); c.clear(); };
  c.play = v => {   // a simple Mafia player (as in test_gboard): its own part of every phase, once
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
(async () => {
  const R = require(path.join(ROOT, "server", "boardrules.js")).load();
  if (!R.ok) { console.log("the rules do not load:", R.why); process.exit(1); }
  const shMoves = n => { const G = R.shNew(), out = []; for (let i = 0; i < n; i++) { const mv = R.shGen(G.b, G.side)[0]; if (!mv || G.over) break; out.push(mv.path.slice()); R.shPlay(G, mv); } return out; };
  const MC = { fool: [[53, 45], [12, 28], [54, 38], [3, 39]], scholar: [[52, 36], [12, 28], [61, 34], [1, 18], [59, 31], [6, 21], [31, 13]] };   // Black mates in 4 plies / White mates in 7 plies
  const SH = shMoves(18);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8srchr-"));
  const env = { ...process.env, PORT: String(P), DATA_DIR: tmp, BROOM_GRACE_MS: "1500", BROOM_OPEN_GRACE_MS: "4000", ARC_TO_TEST: "1,2", MAFIA_SCALE: "0.03", LUDO_SCALE: "0.05" };
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env, stdio: ["ignore", "ignore", "pipe"] });
  let errs = ""; srv.stderr.on("data", d => { errs += d; });
  const up = async () => { for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/api/health")).ok) return true; } catch (e) {} await sleep(300); } return false; };
  ok(await up(), "the server starts");
  try {
    const cs = {}; for (const n of ["Ann", "Bob", "Cat", "Dan", "Eve", "Fay", "Gus", "Hal", "Ivy", "Jon"]) { const a = (await api(null, "/api/register", { name: n, avatar: 3 })).j; cs[n] = client(a, n); await cs[n].open(); }
    const gb = async (c, game) => (await api(c.acct, "/api/gboard?game=" + game)).j;
    const wins = async (c, game) => { const j = await gb(c, game); return j && j.me ? j.me.gw : -1; };
    // two lone hosts search; the second one's Start joins them: returns the match both got and the host (seat 0 = the earlier room's host)
    const pair = async (X, Y, game, extra) => {
      await X.search(game, extra); const sx = X.last("broom"); ok(sx && sx.search === 1, `${game}: the first lone host's Start searches`, sx);
      Y.clear(); X.clear(); await Y.search(game, extra);
      const mx = await X.wait(m => m.t === "bmatch", 5000), my = await Y.wait(m => m.t === "bmatch", 5000);
      ok(mx && my && mx.room === my.room && mx.game === game, `${game}: the second lone host's Start finds the first: one match for both (no code typed)`, [mx, my]);
      return mx;
    };
    const playMoves = async (match, byColor, moves) => {
      for (let i = 0; i < moves.length; i++) { const c = byColor(i % 2 === 0), other = byColor(i % 2 !== 0); c.send({ t: "bmove", path: moves[i] }); const got = await other.wait(m => m.t === "bmove" && m.n === i + 1 && m.room === match.room, 3000); if (!got) return false; }
      return true;
    };
    const seats = (match, X, Y) => { const white = match.first === 0 ? X : Y; return { white, black: white === X ? Y : X, byColor: w => w ? white : (white === X ? Y : X) }; };   // X is the host (seat 0)
    const { Ann: A, Bob: B, Cat: C, Dan: D, Eve: E, Fay: F, Gus: G, Hal: H, Ivy: I, Jon: J } = cs;

    // ------------------------------------------------------------------ checkers: 18 legal plies, then Black resigns: White's win
    { const m = await pair(A, B, "shashka"); const S = seats(m, A, B);
      ok(await playMoves(m, S.byColor, SH), "checkers (found by Start): 18 legal plies are relayed");
      S.black.send({ t: "bover", room: m.room, winner: m.first, why: "resign" }); await S.white.wait(x => x.t === "bend", 3000); await sleep(300);
      ok(await wins(S.white, "shashka") === 1 && await wins(S.black, "shashka") === 0, "checkers (found by Start): the winner gets ONE win on the checkers board", [S.white.name, await wins(S.white, "shashka"), await wins(S.black, "shashka")]);
      const b = await gb(A, "shashka"); ok(b.total === 1 && b.top[0].name === S.white.name, "...and the board lists him", b.top);
      await A.leave(); await B.leave(); }

    // ------------------------------------------------------------------ Magic Chess: a mate played move by move
    { const m = await pair(C, D, "magic"); const S = seats(m, C, D);
      ok(await playMoves(m, S.byColor, S.white === C ? MC.scholar : MC.fool), "chess (found by Start): the mate is played move by move");
      const winner = S.white === C ? S.white : S.black; winner.send({ t: "bover", room: m.room, winner: winner === S.white ? m.first : 1 - m.first, why: "mate" }); await C.wait(x => x.t === "bend", 3000); await sleep(300);
      ok(await wins(C, "magic") === 1 && await wins(D, "magic") === 0, "chess (found by Start): Cat (who mated) gets ONE win on the chess board, Dan none", [await wins(C, "magic"), await wins(D, "magic")]);
      await C.leave(); await D.leave(); }

    // ------------------------------------------------------------------ air hockey: the server's own goal
    { const m = await pair(E, F, "hockey", { to: 1 }); const att = m.first, atk = att === 0 ? E : F, dfn = att === 0 ? F : E, dir = att === 0 ? 1 : -1;
      ok(m.to === 1, "hockey (found by Start): a match to 1 goal (the test length)", m.to);
      dfn.send({ t: "ainp", x: dir * 92, z: -42 }); await sleep(1100); atk.send({ t: "ainp", x: -dir * 25, z: 0 });
      const e = await E.wait(x => x.t === "bend", 8000); await sleep(300);
      ok(e && e.why === "score" && e.winner === att, "hockey (found by Start): the server scores the goal and ends the match", e);
      ok(await wins(atk, "hockey") === 1 && await wins(dfn, "hockey") === 0, "hockey (found by Start): the scorer gets ONE win on the air hockey board", [atk.name, await wins(atk, "hockey"), await wins(dfn, "hockey")]);
      await E.leave(); await F.leave(); }

    // ------------------------------------------------------------------ Ludo (2 seats, quick mode): the server throws every die; both phones ask (lact roll / move a token) until one token is home
    { const m = await pair(G, H, "ludo", { n: 2, mode: "quick" }); ok(m && m.mode === "quick" && m.seats.length === 2, "ludo (found by Start): a 2-seat quick match", m && [m.mode, m.seats.length]);
      const seatOf = c => m.seats.findIndex(x => x && x.name === c.name); let acts = 0;
      const player = c => (async () => { let seen = 0; for (;;) { const v = [...c.msgs].reverse().find(x => x.t === "lview"); if (c.msgs.some(x => x.t === "bend")) return;
        if (v && v.seq !== seen) { seen = v.seq; const g = v.g, me = seatOf(c); if (!g.over && g.turn === me) { if (g.phase === "roll") { c.send({ t: "lact", k: "roll" }); acts++; } else if (g.phase === "move") { const ch = R.ldChoices(g); if (ch.length) { c.send({ t: "lact", k: "move", i: ch[ch.length - 1] }); acts++; } } } }
        await sleep(30); } })();
      const pg = player(G), ph = player(H); const e = await G.wait(x => x.t === "bend", 90000); await H.wait(x => x.t === "bend", 3000); await Promise.all([pg, ph]); await sleep(300);
      const last = [...G.msgs].reverse().find(x => x.t === "lview");
      ok(e && e.why === "home" && e.winner >= 0 && last && last.g.over && last.g.no >= 16, "ludo (found by Start): played to a token home (the server's own moves)", [e, last && last.g.no]);
      ok(acts > 10, "ludo: the phones' own taps (lact roll / move i) were played", acts);
      const w = e ? (m.seats[e.winner].name === "Gus" ? G : H) : null, l = w === G ? H : G;
      ok(w && await wins(w, "ludo") === 1 && await wins(l, "ludo") === 0, "ludo (found by Start): the winner gets ONE win on the Ludo board", [w && w.name, w && await wins(w, "ludo"), await wins(l, "ludo")]);
      await G.leave(); await H.leave(); }

    // ------------------------------------------------------------------ Mafia: three lone hosts press Start, the server gathers them, bots fill the rest
    { for (const c of [A, B, C]) { c.clear(); c.acted.clear(); c.auto = true; }
      const r0 = await A.search("mafia"); await B.search("mafia"); await C.search("mafia");
      const ma = await A.wait(x => x.t === "bmatch", 8000), mb = await B.wait(x => x.t === "bmatch", 8000), mc = await C.wait(x => x.t === "bmatch", 8000);
      ok(ma && mb && mc && ma.room === mb.room && mb.room === mc.room && ma.code === r0.code, "mafia: three lone hosts who press Start are gathered into ONE match (the first room)", [ma && ma.code, r0 && r0.code]);
      const roles = {}; for (const c of [A, B, C]) { const v = await c.wait(x => x.t === "mview", 5000); roles[c.name] = v && v.v.role; }
      const over = await A.wait(x => x.t === "mview" && x.v.phase === "over", 60000); await sleep(500);
      ok(over && over.v.winner, "mafia (found by Start): 3 people + bots play to the end", over && over.v.winner);
      const side = n => (roles[n] === "mafia") === (over.v.winner === "mafia");
      const mw = { Ann: await wins(A, "mafia"), Bob: await wins(B, "mafia"), Cat: await wins(C, "mafia") };
      ok(over && ["Ann", "Bob", "Cat"].every(n => mw[n] === (side(n) ? 1 : 0)), "mafia (found by Start): each real player on the WINNING side gets one win on the Mafia board", { roles, winner: over && over.v.winner, mw });
      for (const c of [A, B, C]) c.auto = false; await A.leave(); await B.leave(); await C.leave(); }

    // ------------------------------------------------------------------ alone against bots: no win (as before)
    { I.clear(); I.acted.clear(); I.auto = true; await I.room("mafia"); I.send({ t: "bstart", now: 1 }); const m = await I.wait(x => x.t === "bmatch", 3000);
      const over = await I.wait(x => x.t === "mview" && x.v.phase === "over", 60000); await sleep(400);
      ok(m && over && await wins(I, "mafia") === 0, "mafia alone with bots ('Start now (with bots)'): counts nothing (a win needs 3 real players)", [!!m, over && over.v.winner, await wins(I, "mafia")]);
      I.auto = false; await I.leave(); }

    // ------------------------------------------------------------------ the rating screen's data: every game has its board, the prizes 150 / 100 / 50 and the end of the week
    for (const g of ["shashka", "magic", "mafia", "hockey", "ludo"]) { const b = await gb(J, g); ok(b && b.game === g && Array.isArray(b.top) && String(b.prizes) === "150,100,50" && b.endsAt > Date.now(), `${g}: /api/gboard answers (board, prizes 150/100/50, end of the week)`, b); }
    ok(!/TypeError|ReferenceError/.test(errs), "the server logged no error", errs.slice(0, 500));
  } catch (e) { fail++; console.log("FAIL: exception", e && e.stack); }
  srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {}
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
