#!/usr/bin/env node
// Online Ludo, on the real server:  node server/test_ludo.js   (B8_ROOT=<repo copy>; about 1.5 minutes)
// The owner (Dec 10): Ludo in place of the table tennis, "2 play / 4 play", an online search like checkers / chess / mafia / hockey, coins like the other games.
// The SERVER throws every die (crypto) and plays every move on its own copy of the rules (LD_CORE of index.html, cut into server/boardcores.js); a phone only asks (`lact`) and draws (`lview`).
//  - bcreate: 2 or 4 seats, the mode (classic / quick / kill / hunt / wall / blitz; anything else = classic); the rest of a Ludo room is a board game room (code, jcode)
//  - hunt: the first capture ends the match; blitz: the server's clock (lview.end) ends it by the points, a stake blitz is paid and counted
//  - Start with free seats searches; searching rooms of the same seats, mode and stake become one (the earliest keeps its code); a friendly room is topped up with bots after the gather time
//  - lact: only the seat whose turn it is, only roll in the roll phase, only a legal token (the field `i`) in the move phase; anything else changes nothing
//  - a turn that runs out is played for the seat; the third in a row a friendly seat is played by a bot until its player taps again; a stake seat is out
//  - leaving: a friendly seat is taken by a bot (the match goes on); a stake seat is out; the last player left wins
//  - a stake match never has bots, holds every entry, pays the winner 90% of the pool; a match ended by leaving in its first moves moves no coins
//  - (Dec 11 (2)) ldchat / ldgift: a line of the match chat and a thrown gift go to the other seats only (no markup, 40 characters, a known gift to a seat in the room), a flood is cut
//  - the weekly board counts a win by bringing the tokens home against another real player; bresume brings back the match and its state
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8815, base = `http://localhost:${P}`;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const api = async (acct, p, body) => { const r = await fetch(base + p, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(acct ? { Authorization: `Bearer ${acct.id}:${acct.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const R = require(path.join(ROOT, "server", "boardrules.js")).load();
function client(acct, name) {
  const c = { name, acct, msgs: [], ws: null, auto: false, seat: -1, acts: 0 };
  c.open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${P}/ws?id=${acct.id}&token=${acct.token}`); c.ws = ws;
    ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.t === "ast") return; c.msgs.push(m); if (m.t === "lview" && c.auto) c.play(m); }; ws.onopen = () => res(); ws.onerror = () => rej(new Error("ws")); });
  c.send = m => c.ws.send(JSON.stringify(m));
  c.last = t => [...c.msgs].reverse().find(m => m.t === t);
  c.wait = async (pred, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.msgs.find(pred); if (m) return m; await sleep(20); } return null; };
  c.clear = () => { c.msgs.length = 0; };
  c.bal = async () => (await api(acct, "/api/tc")).j;
  c.room = async (extra) => { c.clear(); c.send({ t: "bcreate", game: "ludo", cue: "start", tbl: "", ...(extra || {}) }); return c.wait(m => m.t === "broom" && m.game === "ludo"); };
  c.leave = async () => { c.auto = false; c.send({ t: "bleave" }); await sleep(250); c.clear(); };
  c.play = v => {   // a phone that taps on its own turn: the dice, then the last legal choice
    const g = v.g; if (g.over || g.turn !== c.seat) return;
    setTimeout(() => { if (g.phase === "roll") { c.send({ t: "lact", k: "roll" }); c.acts++; } else if (g.phase === "move") { const ch = R.ldChoices(g); if (ch.length) { c.send({ t: "lact", k: "move", i: ch[ch.length - 1] }); c.acts++; } } }, 15);
  };
  return c;
}
(async () => {
  if (!R.ok) { console.log("the rules do not load:", R.why); process.exit(1); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8ludo-"));
  const env = { ...process.env, PORT: String(P), DATA_DIR: tmp, BROOM_GRACE_MS: "1500", BROOM_OPEN_GRACE_MS: "4000", LUDO_SCALE: "0.06" };   // (a turn 900 ms, the gather time 1.2 s)
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env, stdio: ["ignore", "ignore", "pipe"] });
  let errs = ""; srv.stderr.on("data", d => { errs += d; });
  const up = async () => { for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/api/health")).ok) return true; } catch (e) {} await sleep(300); } return false; };
  ok(await up(), "the server starts");
  try {
    const acc = {}, cs = {}; for (const n of ["Ann", "Bob", "Cat", "Dan", "Eve", "Fay"]) { acc[n] = (await api(null, "/api/register", { name: n, avatar: 3 })).j; cs[n] = client(acc[n], n); await cs[n].open(); }
    const { Ann: A, Bob: B, Cat: C, Dan: D, Eve: E, Fay: F } = cs;
    const wins = async c => { const j = (await api(c.acct, "/api/gboard?game=ludo")).j; return j && j.me ? j.me.gw : -1; };
    const views = c => c.msgs.filter(m => m.t === "lview");
    const lastView = c => c.last("lview");
    const seatIn = (m, c) => m.seats.findIndex(s => s && s.name === c.name);

    // ------------------------------------------------------------------ the room: 2 or 4 seats, the mode
    const r2 = await A.room({ n: 2, mode: "quick" });
    ok(r2 && r2.max === 2 && r2.mode === "quick" && r2.state === "open" && /^[A-Z2-9]{4}$/.test(r2.code) && r2.stake === 0, "bcreate ludo n:2 quick: a 2-seat room, the mode, a code, no stake", r2);
    C.send({ t: "jcode", codes: [r2.code] }); const jc = await C.wait(m => m.t === "jcode");
    ok(jc && jc.kind === "broom" && jc.game === "ludo", "the one code box finds a Ludo room (jcode)", jc);
    await A.leave();
    const r4 = await A.room({ n: 3, mode: "nonsense" });
    ok(r4 && r4.max === 4 && r4.mode === "classic", "any other seat count is 4, any other mode is classic", r4 && [r4.max, r4.mode]);
    await A.leave();
    const rk = await A.room({ n: 4, mode: "kill" }); ok(rk && rk.max === 4 && rk.mode === "kill", "the kill mode is kept", rk && rk.mode); await A.leave();

    // ------------------------------------------------------------------ friendly 4 seats: two lone searchers become one room, the bots fill the rest
    const ra = await A.room({ n: 4, mode: "classic" }); A.send({ t: "bstart" });
    const sa = await A.wait(m => m.t === "broom" && m.search === 1, 3000); ok(sa && sa.code === ra.code, "a lone host's Start (free seats) searches", sa);
    const rb = await B.room({ n: 4, mode: "classic" }); B.clear(); B.send({ t: "bstart" });
    const mA = await A.wait(m => m.t === "bmatch", 8000), mB = await B.wait(m => m.t === "bmatch", 8000);
    ok(mA && mB && mA.room === mB.room && mA.code === ra.code && mA.game === "ludo" && mA.mode === "classic", "the second searcher is moved into the earlier room (its code), and after the gather time the match starts", [mA && mA.code, ra.code, rb && rb.code]);
    ok(mA && mA.seats.length === 4 && mA.seats.filter(s => s && String(s.uid).startsWith("bot:")).length === 2 && seatIn(mA, A) >= 0 && seatIn(mA, B) >= 0, "4 seats: the two people and two bots (a bot has a name, a flag)", mA && mA.seats);
    ok(mA && mA.seats.every(s => s && s.name && (!String(s.uid).startsWith("bot:") || s.country)), "every bot seat has a name and a country", mA && mA.seats);
    A.seat = seatIn(mA, A); B.seat = seatIn(mA, B);
    const v0 = await A.wait(m => m.t === "lview", 3000);
    ok(v0 && v0.g.n === 4 && v0.g.mode === "classic" && v0.g.tok.every(t => t.join() === "-1,-1,-1,-1") && v0.bot.filter(Boolean).length === 2 && v0.tl > 0, "the first lview: 4 seats, every token in its yard, two bot seats, the turn's time", v0 && { n: v0.g.n, bot: v0.bot, tl: v0.tl });
    // the taps: only the seat whose turn it is, only the right phase, only a legal token in the field i
    { const t0 = Date.now(); let tested = false;
      while (!tested && Date.now() - t0 < 20000) {
        const v = lastView(A); if (!v || v.g.over) { await sleep(30); continue; }
        const g = v.g, mine = g.turn === A.seat ? A : g.turn === B.seat ? B : null, other = mine === A ? B : A;
        if (!mine || g.phase !== "roll" || Date.now() > v.until - 500) { await sleep(30); continue; }
        const n0 = views(A).length; other.send({ t: "lact", k: "roll" }); mine.send({ t: "lact", k: "move", i: 0 }); mine.send({ t: "lact", k: "fly" }); await sleep(250);
        const same = views(A).length === n0; mine.send({ t: "lact", k: "roll" }); const after = await A.wait(m => m.t === "lview" && m.seq > v.seq, 1500);
        ok(same, "the other seat's roll, a move in the roll phase and an unknown tap change nothing (no new lview)", views(A).length - n0);
        ok(after && after.g.ev[0] && after.g.ev[0].k === "roll" && after.g.ev[0].s === g.turn && after.g.ev[0].d >= 1 && after.g.ev[0].d <= 6, "the seat whose turn it is rolls: the server throws 1 .. 6", after && after.g.ev);
        tested = true;
      }
      ok(tested, "a person's roll turn came (to test the taps)"); }
    // the move phase: the field `t` (the message's kind) is not the token; a token that cannot move is refused; a legal one moves
    { const t0 = Date.now(); let tested = false;
      while (!tested && Date.now() - t0 < 30000) {
        const v = lastView(A); if (!v || v.g.over) { await sleep(30); continue; }
        const g = v.g, mine = g.turn === A.seat ? A : g.turn === B.seat ? B : null;
        if (!mine) { await sleep(30); continue; }
        if (g.phase === "roll") { if (Date.now() < v.until - 300) { mine.send({ t: "lact", k: "roll" }); await mine.wait(m => m.t === "lview" && m.seq > v.seq, 1500); } else await sleep(30); continue; }
        const legal = R.ldLegal(g), bad = [0, 1, 2, 3].find(t => !legal.includes(t));
        if (g.phase !== "move" || legal.length < 1 || bad === undefined || Date.now() > v.until - 500) { await sleep(30); continue; }
        const n0 = views(A).length; mine.send({ t: "lact", k: "move", i: bad }); mine.send({ t: "lact", k: "move", i: "2" }); mine.send({ t: "lact", k: "move", i: 7 }); await sleep(250);
        ok(views(A).length === n0, "a token that may not move, a token as a string, token 7: refused (no new lview)", views(A).length - n0);
        mine.send({ t: "lact", k: "move", i: legal[0] }); const after = await A.wait(m => m.t === "lview" && m.seq > v.seq, 1500);
        ok(after && after.g.ev[0] && after.g.ev[0].k === "move" && after.g.ev[0].t === legal[0] && after.g.no === g.no + 1, "a legal token in the field i is moved by the server (the move counter goes up)", after && after.g.ev);
        tested = true;
      }
      ok(tested, "a person's move turn with a token that cannot move came (to test the field i)"); }
    // a seat whose player does nothing: every turn is played for it, the third in a row a bot plays it; one tap and it is his again
    { A.auto = true; const t0 = Date.now(); let botOn = null;
      while (Date.now() - t0 < 30000) { const v = lastView(A); if (v && v.bot[B.seat]) { botOn = v; break; } if (v && v.g.over) break; await sleep(40); }
      ok(botOn, "Bob taps nothing: after three turns that ran out his seat is played by a bot (lview.bot)", botOn && botOn.bot);
      let back = null; const t1 = Date.now();
      while (botOn && Date.now() - t1 < 30000) { const v = lastView(B); if (v && v.g.over) break; if (v && v.g.turn === B.seat && v.g.phase === "roll" && v.bot[B.seat]) { B.send({ t: "lact", k: "roll" }); const n = await B.wait(m => m.t === "lview" && m.seq > v.seq, 1500); if (n && !n.bot[B.seat] && n.g.ev[0] && n.g.ev[0].k === "roll" && n.g.ev[0].s === B.seat) { back = n; break; } } await sleep(10); }
      ok(back, "...he taps the dice on his turn (before the bot): the seat is his again (lview.bot false)", back && back.bot); }
    // leaving a friendly match: a bot takes the seat, the match goes on for the other person
    { B.auto = false; B.send({ t: "bleave" }); const v = await A.wait(m => m.t === "lview" && m.bot[B.seat] && m.seq > (lastView(A) || { seq: 0 }).seq - 1, 4000);
      const br = A.last("broom"); await sleep(400);
      ok(v && br && br.seats[B.seat] && String(br.seats[B.seat].uid).startsWith("bot:") && br.state === "run", "Bob leaves the friendly match: a bot takes his seat and the match goes on", br && br.seats[B.seat]);
      const n0 = views(A).length; await sleep(1500); ok(views(A).length > n0, "...the states keep coming to Ann", views(A).length - n0);
      // resume: Ann's phone drops and comes back
      A.auto = false; A.ws.close(); await sleep(400); const A2 = client(acc.Ann, "Ann"); await A2.open(); A2.send({ t: "bresume", code: ra.code });
      const m2 = await A2.wait(m => m.t === "bmatch", 3000), v2 = await A2.wait(m => m.t === "lview", 3000);
      ok(m2 && m2.room === mA.room && v2 && v2.room === mA.room && v2.g.n === 4, "a phone that dropped comes back (bresume): the match and its whole state", [m2 && m2.room, v2 && v2.g.n]);
      cs.Ann = A2; A2.seat = A.seat;
      A2.send({ t: "bleave" }); await sleep(400); A2.clear(); A2.send({ t: "bresume", code: ra.code }); const gone = await A2.wait(m => m.t === "berr", 2000);
      ok(gone && gone.why === "none", "the last person leaves the match with the bots: the room is closed", gone);
      B.clear(); }
    const A3 = cs.Ann;
    // a friendly quick match alone against three bots ("Start now"): played to its end; it gives no weekly win; the room is a waiting room again without the bots
    { const rq = await A3.room({ n: 4, mode: "quick" }); A3.clear(); A3.send({ t: "bstart", now: 1 });
      const mq = await A3.wait(m => m.t === "bmatch", 3000); A3.seat = mq ? seatIn(mq, A3) : -1;
      ok(mq && mq.code === rq.code && mq.seats.filter(s => s && String(s.uid).startsWith("bot:")).length === 3, "alone, 'Start now': three bots at once", mq && mq.seats);
      A3.auto = true; const v = await A3.wait(m => m.t === "lview", 3000); if (v) { ok(v.g.mode === "quick" && v.g.tok.every(t => t.join() === "0,0,0,0"), "the quick mode: every token starts on its start square", v.g.tok); A3.play(v); }
      const e = await A3.wait(m => m.t === "bend", 90000); await sleep(300);
      ok(e && e.room === mq.room && e.why === "home" && e.winner >= 0, "the friendly quick match is played to its end (the first token home)", e);
      ok(await wins(A3, "ludo") === 0, "a match against bots only gives no weekly win", await wins(A3, "ludo"));
      const br2 = [...A3.msgs].reverse().find(m => m.t === "broom" && m.state === "open");
      ok(br2 && br2.seats.every(s => !s || !String(s.uid).startsWith("bot:")) && br2.seats[0], "after the match the room is a waiting room again, without the bots", br2 && br2.seats);
      ok(A3.acts > 3, "...and Ann's own taps were played", A3.acts);
      await A3.leave(); }

    // ------------------------------------------------------------------ a stake match: no bots, both entries held, the winner 90%
    { const w0 = [(await C.bal()).tc, (await D.bal()).tc]; ok(w0.join() === "12,12", "both players start with 12 table coins", w0);
      const rc = await C.room({ n: 2, mode: "quick", stake: 5 }); ok(rc && rc.stake === 5 && rc.max === 2, "a 2-seat stake room: 5 coins each", rc);
      C.send({ t: "bstart" }); await C.wait(m => m.t === "broom" && m.search === 1, 3000);
      await D.room({ n: 2, mode: "quick", stake: 5 }); D.clear(); D.send({ t: "bstart" });
      const mc = await C.wait(m => m.t === "bmatch", 5000), md = await D.wait(m => m.t === "bmatch", 5000);
      ok(mc && md && mc.room === md.room && mc.stake === 5 && mc.seats.every(s => s && !String(s.uid).startsWith("bot:")), "two stake searchers (same seats, mode, stake) are one match at once: no bots", mc && mc.seats);
      const h = [await C.bal(), await D.bal()]; ok(h[0].tc === 7 && h[0].hold === 5 && h[1].tc === 7 && h[1].hold === 5, "both entries are held (12 - 5 = 7, 5 held)", h.map(x => [x.tc, x.hold]));
      C.seat = seatIn(mc, C); D.seat = seatIn(mc, D); C.auto = D.auto = true; const v = await C.wait(m => m.t === "lview", 3000); if (v) { C.play(v); D.play(v); }
      const e = await C.wait(m => m.t === "bend", 90000); await D.wait(m => m.t === "bend", 3000); await sleep(400);
      ok(e && e.why === "home" && e.stake === 5 && e.pay && e.void === 0, "the stake match ends by a token home: bend has the stake and the payments", e);
      const W = e && (e.winner === C.seat ? C : D), L = W === C ? D : C, w1 = [await W.bal(), await L.bal()];
      ok(e && e.pay[e.winner] === 4 && e.pay[1 - e.winner] === -5, "the payments: the winner +4 (9 of the pool of 10), the loser -5", e && e.pay);
      ok(w1[0].tc === 16 && w1[1].tc === 7 && w1[0].hold === 0 && w1[1].hold === 0, "the wallets: the winner 16, the loser 7, nothing held", w1.map(x => [x.tc, x.hold]));
      ok(await wins(W, "ludo") === 1 && await wins(L, "ludo") === 0, "the weekly Ludo board: the winner gets one win (tokens home against a real player)", [await wins(W, "ludo"), await wins(L, "ludo")]);
      await C.leave(); await D.leave(); }

    // ------------------------------------------------------------------ a stake match left at once: nobody loses a coin; a stake seat that leaves is out
    { const w0 = [(await E.bal()).tc, (await F.bal()).tc];
      const re = await E.room({ n: 2, mode: "classic", stake: 3 }); F.clear(); F.send({ t: "bjoin", code: re.code, cue: "start", tbl: "" }); await F.wait(m => m.t === "broom" && m.seats.every(Boolean), 3000);
      E.clear(); E.send({ t: "bstart" }); const me = await E.wait(m => m.t === "bmatch", 3000); await F.wait(m => m.t === "bmatch", 3000);
      ok(me && me.stake === 3 && me.seats.length === 2, "a friend joins the stake room by its code; Start with every seat full starts at once", me);
      const h = [await E.bal(), await F.bal()]; ok(h[0].hold === 3 && h[1].hold === 3, "both entries held", h.map(x => [x.tc, x.hold]));
      F.send({ t: "bleave" }); const e = await E.wait(m => m.t === "bend", 5000); await sleep(400);
      ok(e && e.winner === seatIn(me, E) && e.void === 1 && (e.why === "left" || e.why === "away"), "Fay leaves at once: Ann... Eve is the winner, but in the first moves nothing is paid (void)", e);
      const w1 = [await E.bal(), await F.bal()]; ok(w1[0].tc === w0[0] && w1[1].tc === w0[1] && !w1[0].hold && !w1[1].hold, "...both wallets are as they were, nothing held", [w0, w1.map(x => [x.tc, x.hold])]);
      ok(await wins(E, "ludo") === 0, "a win by the other leaving is not a weekly win", await wins(E, "ludo"));
      await E.leave(); }

    // ------------------------------------------------------------------ a stake seat that lets its turns run out is out (its entry stays in the pool)
    { const re = await E.room({ n: 2, mode: "classic", stake: 3 }); F.clear(); F.send({ t: "bjoin", code: re.code, cue: "start", tbl: "" }); await F.wait(m => m.t === "broom" && m.seats.every(Boolean), 3000);
      E.clear(); E.send({ t: "bstart" }); const me = await E.wait(m => m.t === "bmatch", 3000); E.seat = seatIn(me, E); F.seat = seatIn(me, F); E.auto = true; const v = await E.wait(m => m.t === "lview", 3000); if (v) E.play(v);
      const e = await E.wait(m => m.t === "bend", 40000); const lv = [...E.msgs].reverse().find(m => m.t === "lview" && m.g.over);
      ok(e && e.winner === E.seat && e.why === "time" && lv && lv.g.out[F.seat] && !lv.bot[F.seat], "Fay taps nothing in a stake match: after three turns that ran out her seat is out (no bot), Eve wins", [e, lv && lv.g.out]);
      await sleep(300); const w = [await E.bal(), await F.bal()]; ok(!w[0].hold && !w[1].hold && (e.void ? w[0].tc + w[1].tc === 24 : w[0].tc + w[1].tc === 24 - 1), "the coins are settled (void: both back; else the winner took 90% of the pool)", [e && e.void, w.map(x => [x.tc, x.hold])]);
      await E.leave(); await F.leave(); }

    // ------------------------------------------------------------------ a stake room never has bots: alone it cannot start; with two of four it starts with two
    { const rs = await A3.room({ n: 4, mode: "quick", stake: 3 }); A3.send({ t: "bstart" }); await A3.wait(m => m.t === "broom" && m.search === 1, 3000);
      A3.clear(); A3.send({ t: "bstart", now: 1 }); const er = await A3.wait(m => m.t === "berr", 2000);
      ok(er && er.why === "min" && er.need === 2, "a stake room with one player: 'Start now' is refused (min 2, no bots)", er);
      B.clear(); B.send({ t: "bjoin", code: rs.code, cue: "start", tbl: "" }); await B.wait(m => m.t === "broom" && m.seats.filter(Boolean).length === 2, 3000);
      A3.clear(); A3.send({ t: "bstart", now: 1 }); const m = await A3.wait(x => x.t === "bmatch", 3000), v = await A3.wait(x => x.t === "lview", 3000);
      ok(m && v && v.g.n === 2 && v.bot.every(b => !b) && v.part === 2, "two of four seats, Start now: the stake match is played by the two (no bot seats)", v && { n: v.g.n, bot: v.bot, part: v.part });
      await A3.leave(); await B.leave(); }

    // ------------------------------------------------------------------ the modes of Dec 11: hunt (the first capture wins), wall, blitz (the server's clock, the points)
    { for (const md of ["hunt", "wall", "blitz"]) { const r = await A3.room({ n: 2, mode: md }); ok(r && r.mode === md, `the ${md} mode is kept`, r && r.mode); await A3.leave(); }
      await A3.room({ n: 4, mode: "hunt" }); A3.clear(); A3.send({ t: "bstart", now: 1 });
      const mh = await A3.wait(m => m.t === "bmatch", 3000); A3.seat = mh ? seatIn(mh, A3) : -1; A3.auto = true; const v = await A3.wait(m => m.t === "lview", 3000);
      if (v) { ok(v.g.mode === "hunt" && v.g.tok.every(t => t.join() === "0,0,0,0"), "hunt: the tokens start on their start squares", v.g.tok); A3.play(v); }
      const e = await A3.wait(m => m.t === "bend", 90000); const lv = [...A3.msgs].reverse().find(m => m.t === "lview" && m.g.over);
      ok(e && e.why === "hunt" && lv && lv.g.ev.some(x => x.k === "cut" && x.by === e.winner) && lv.g.tok.every(t => t.every(q => q <= 51)), "hunt against three bots: the match ends at the first capture, the capturer wins; no token went into a home column", [e, lv && lv.g.ev]);
      await A3.leave(); }
    { const g0 = [await wins(C), await wins(D)];
      const rc = await C.room({ n: 2, mode: "blitz", stake: 3 }); D.clear(); D.send({ t: "bjoin", code: rc.code, cue: "start", tbl: "" }); await D.wait(m => m.t === "broom" && m.seats.every(Boolean), 3000);
      C.clear(); D.clear(); C.send({ t: "bstart" }); const mc = await C.wait(m => m.t === "bmatch", 3000); await D.wait(m => m.t === "bmatch", 3000); const t0 = Date.now();
      C.seat = seatIn(mc, C); D.seat = seatIn(mc, D); C.auto = D.auto = true; const v = await C.wait(m => m.t === "lview", 3000); if (v) { C.play(v); D.play(v); }
      ok(v && v.g.mode === "blitz" && v.end > v.now + 10000 && v.end < v.now + 25000, "blitz: the lview carries the end of the match's clock (300 s x LUDO_SCALE)", v && [v.end - v.now]);
      const e = await C.wait(m => m.t === "bend", 60000); const dt = Date.now() - t0; await D.wait(m => m.t === "bend", 3000); await sleep(400);
      const lv = [...C.msgs].reverse().find(m => m.t === "lview" && m.g.over), best = lv && lv.g.over.pts ? Math.max(...lv.g.over.pts) : -1;
      ok(e && e.why === "points" && dt > 15000 && lv && lv.g.over.pts.length === 2 && lv.g.over.pts[e.winner] === best && lv.g.ev.some(x => x.k === "time"), "a blitz stake match of two people: the server's clock ends it, the most points win", [e, dt, lv && lv.g.over]);
      ok(e && e.void === 0 && e.pay && e.pay[e.winner] === 2 && e.pay[1 - e.winner] === -3, "...won by the points it is paid (not void): +2 / -3 (5 of the pool of 6)", e && e.pay);
      const W = e && (e.winner === C.seat ? C : D); ok(W && await wins(W) === (W === C ? g0[0] : g0[1]) + 1, "...and it is a weekly win", W && [await wins(W), g0]);
      await C.leave(); await D.leave(); }


    // ------------------------------------------------------------------ Dec 11 (2): the match chat and the gift center: the server passes them to the OTHER seats only, cleaned and checked
    { const rc = await C.room({ n: 2, mode: "classic" }); D.clear(); D.send({ t: "bjoin", code: rc.code, cue: "start", tbl: "" }); await D.wait(m => m.t === "broom" && m.seats.every(Boolean), 3000);
      C.clear(); D.clear(); C.send({ t: "bstart" }); const mc = await C.wait(m => m.t === "bmatch", 3000); await D.wait(m => m.t === "bmatch", 3000);
      C.seat = seatIn(mc, C); D.seat = seatIn(mc, D); await sleep(200); C.clear(); D.clear();
      C.send({ t: "ldchat", msg: "<i>hi</i> " + "x".repeat(80) }); const lc = await D.wait(m => m.t === "ldchat", 2000); await sleep(200);
      ok(lc && lc.s === C.seat && lc.room === mc.room && !/[<>]/.test(lc.msg) && lc.msg.length <= 40 && /^ihi\/i x/.test(lc.msg), "ldchat: the other seat gets the line (the sender's seat, no markup, at most 40 characters)", lc);
      ok(!C.msgs.some(m => m.t === "ldchat"), "...the sender does not get its own line back");
      C.send({ t: "ldgift", to: D.seat, g: "tomato" }); const lg = await D.wait(m => m.t === "ldgift", 2000);
      ok(lg && lg.s === C.seat && lg.to === D.seat && lg.g === "tomato" && lg.room === mc.room, "ldgift: a gift to a seat reaches the others", lg);
      await sleep(2100); D.clear();
      for (const bad of [{ to: -1, g: "knife" }, { to: C.seat, g: "rose" }, { to: 9, g: "rose" }, { to: "1", g: "rose" }, { to: -2, g: "rose" }]) C.send({ t: "ldgift", ...bad });
      await sleep(400); ok(!D.msgs.some(m => m.t === "ldgift"), "an unknown gift, a gift to oneself, to a seat not in the room, a seat that is not a number: not passed on", D.msgs.filter(m => m.t === "ldgift"));
      await sleep(2100); D.clear(); for (let i = 0; i < 9; i++) C.send({ t: "ldgift", to: -1, g: "rose" }); await sleep(500);
      const n = D.msgs.filter(m => m.t === "ldgift").length; ok(n >= 1 && n <= 5, "a flood of gifts is cut (at most 5 in 2 s): " + n + " of 9 passed", n);
      await sleep(1600); D.clear(); for (let i = 0; i < 10; i++) C.send({ t: "ldchat", msg: "spam " + i }); await sleep(500);
      const k = D.msgs.filter(m => m.t === "ldchat").length; ok(k >= 1 && k <= 6, "a flood of chat lines is cut (at most 6 in 1.5 s): " + k + " of 10 passed", k);
      await C.leave(); await D.leave(); }
    // ------------------------------------------------------------------ the weekly board answers for Ludo
    { const b = (await api(A3.acct, "/api/gboard?game=ludo")).j; ok(b && b.game === "ludo" && String(b.prizes) === "150,100,50" && b.total >= 1, "/api/gboard?game=ludo: the board, the prizes 150 / 100 / 50, the win of the stake match", b); }
    ok(!/TypeError|ReferenceError|SyntaxError/.test(errs), "the server logged no error", errs.slice(0, 600));
  } catch (e) { fail++; console.log("FAIL: exception", e && e.stack); }
  srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {}
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
