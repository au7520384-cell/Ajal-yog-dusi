#!/usr/bin/env node
// Watching a board game from the Live screen, on the real server:  node server/test_bspec.js   (B8_ROOT=<repo copy>; ~25 s)
// The owner (Dec 12): "shashka, chess, mafia, hockey and Ludo must be watchable from Live too".
//  - GET /api/live?all=1 lists the running board / arcade matches (the game, the match id, the players, bots marked) and NEVER the room's code; the old call (no all=1) lists only the 8-ball matches as before
//  - bspec {room: the match id}: the watcher gets the match (bspec: the seats without uid / code, who moves first) and its state (shashka / chess: bsync, Ludo: lview, hockey: ast, Mafia: the PUBLIC view, no role)
//  - then the moves of both seats, the Ludo views / chat / gifts, the hockey snapshots, the Mafia views; the seats (bsroom: who is away); the players and watchers get the number of watchers (bspecs)
//  - the end: bend reaches the watcher and he is let go (a rematch in the same room is not sent to him); a room closed in the middle: bend "closed"
//  - a player cannot watch his own match or another one while he plays; bunspec / spectate (8-ball) / a closed socket give the place up
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8797, base = `http://localhost:${P}`;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const api = async (p, body, a) => (await fetch(base + p, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { headers: a ? { Authorization: "Bearer " + a.id + ":" + a.token } : {} })).json();
function client(acct, name) {
  const c = { name, acct, msgs: [], ws: null };
  c.open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${P}/ws?id=${acct.id}&token=${acct.token}`); c.ws = ws; ws.onmessage = ev => c.msgs.push(JSON.parse(ev.data)); ws.onopen = () => res(); ws.onerror = () => rej(new Error("ws")); });
  c.send = m => c.ws.send(JSON.stringify(m));
  c.wait = async (pred, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.msgs.find(pred); if (m) return m; await sleep(25); } return null; };
  c.all = t => c.msgs.filter(m => m.t === t); c.last = t => c.all(t).pop();
  c.clear = () => { c.msgs.length = 0; };
  c.drop = () => new Promise(res => { try { c.ws.onclose = () => res(); c.ws.close(); } catch (e) { res(); } setTimeout(res, 1000); });
  return c;
}
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8bs-"));
  const env = { ...process.env, PORT: String(P), DATA_DIR: tmp, BROOM_GRACE_MS: "1500", BROOM_OPEN_GRACE_MS: "3000", LUDO_SCALE: "0.06", MAFIA_SCALE: "0.05", ARC_TO_TEST: "1,2" };
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env, stdio: ["ignore", "ignore", "pipe"] });
  let errs = ""; srv.stderr.on("data", d => { errs += d; });
  await sleep(2200);
  try {
    const mk = async n => { const a = await api("/api/register", { name: n, avatar: 3, country: "UZ" }); const c = client(a, n); await c.open(); return c; };
    const A = await mk("Ann"), B = await mk("Bob"), W = await mk("Wat"), W2 = await mk("Wa2");
    const live = async (q, who) => (await api("/api/live" + q, null, (who || W).acct));

    // ------------------------------------------------------------------ shashka: the list, joining, the moves of both seats
    A.send({ t: "bcreate", game: "shashka", cue: "start" }); const r0 = await A.wait(m => m.t === "broom");
    B.send({ t: "bjoin", code: r0.code }); await A.wait(m => m.t === "broom" && m.seats[1]);
    A.clear(); B.clear(); A.send({ t: "bstart" });
    const ma = await A.wait(m => m.t === "bmatch"); const room = ma.room, first = ma.first, Wh = first === 0 ? A : B, Bk = first === 0 ? B : A;
    Wh.send({ t: "bmove", path: [40, 33] }); await Bk.wait(m => m.t === "bmove");
    const L1 = await live("?all=1"), e1 = (L1.live || []).find(x => x.room === room);
    ok(e1 && e1.game === "shashka" && e1.p.length === 2 && e1.p.map(x => x.name).sort().join() === "Ann,Bob" && e1.specs === 0 && !JSON.stringify(L1).includes(r0.code), "GET /api/live?all=1 lists the shashka match (the game, the match id, both players) and never the room's code", L1);
    const L0 = await live("");
    ok(!(L0.live || []).some(x => x.room === room), "the old call (no all=1, an old page) does not list it", L0);
    ok(L1.countries && L1.countries.UZ >= 2, "the players' countries are counted for the chips", L1.countries);

    A.clear(); B.clear();
    A.send({ t: "bspec", room }); ok((await A.wait(m => m.t === "nobspec"))?.why === "busy", "a player of the match cannot watch it (busy: he plays)");
    W.send({ t: "bspec", room: "no-such-match" }); ok(!!(await W.wait(m => m.t === "nobspec")), "an unknown match: nobspec"); W.clear();
    W.send({ t: "bspec", room });
    const sp = await W.wait(m => m.t === "bspec"), sy = await W.wait(m => m.t === "bsync");
    ok(sp && sp.room === room && sp.game === "shashka" && sp.first === first && sp.seats.length === 2 && sp.seats.every(s => s && s.uid === undefined && s.code === undefined) && sp.code === undefined && sp.specs === 1, "the watcher gets the match: seats without uid / code, no room code, who has White", sp);
    ok(sy && sy.room === room && sy.moves.length === 1 && sy.moves[0].join() === "40,33", "... and the moves so far (bsync)", sy);
    const cnt = await A.wait(m => m.t === "bspecs"), cntB = await B.wait(m => m.t === "bspecs");
    ok(cnt && cnt.n === 1 && cnt.room === room && cntB && cntB.n === 1, "both players see that one person is watching (bspecs)", [cnt, cntB]);
    Bk.send({ t: "bmove", path: [17, 26] }); const wm1 = await W.wait(m => m.t === "bmove" && m.n === 2);
    ok(wm1 && wm1.path.join() === "17,26" && wm1.from === 1 - first && wm1.room === room, "Black's move reaches the watcher (seat, number, match id)", wm1);
    Wh.send({ t: "bmove", path: [42, 35] }); const wm2 = await W.wait(m => m.t === "bmove" && m.n === 3);
    ok(wm2 && wm2.from === first, "... and White's", wm2);

    // a second watcher, who leaves again
    W2.send({ t: "bspec", room }); await W2.wait(m => m.t === "bsync");
    ok((await A.wait(m => m.t === "bspecs" && m.n === 2)), "a second watcher: 2");
    W2.send({ t: "bunspec" }); ok((await A.wait(m => m.t === "bspecs" && m.n === 1)), "he leaves (bunspec): 1 again");
    W2.clear(); Bk.send({ t: "bmove", path: [21, 28] }); await W.wait(m => m.t === "bmove" && m.n === 4); await sleep(150);
    ok(!W2.last("bmove"), "the one who left gets no more moves");

    // a player's connection drops and comes back: the watcher sees who is away
    W.clear(); await B.drop();
    const aw = await W.wait(m => m.t === "bsroom" && m.seats[1] && m.seats[1].away === 1);
    ok(aw && aw.room === room && aw.seats.every(s => s && s.uid === undefined), "Bob's connection drops: the watcher is told (bsroom, seat 1 away, no uid)", aw);
    const B2 = client(B.acct, "Bob2"); await B2.open(); B2.send({ t: "bresume", code: r0.code });
    const bk = await W.wait(m => m.t === "bsroom" && m.seats[1] && m.seats[1].away === 0);
    ok(!!bk, "he comes back: away 0 again", bk);
    const Bk2 = Bk === B ? B2 : A, Wh2 = Wh === B ? B2 : A;

    // the end: a resignation (a phone's report) reaches the watcher; a rematch is not sent to him
    W.clear(); Wh2.send({ t: "bover", room, winner: 1 - first, why: "resign" });
    const be = await W.wait(m => m.t === "bend");
    ok(be && be.room === room && be.winner === 1 - first && be.why === "resign", "the end reaches the watcher (bend: winner, why)", be);
    A.send({ t: "brematch" }); B2.send({ t: "brematch" }); const re = await A.wait(m => m.t === "bmatch" && m.room !== room);
    W.clear(); (Wh2 === A ? B2 : A).send({ t: "bmove", path: [40, 33] }); (Wh2 === A ? A : B2).send({ t: "bmove", path: [40, 33] }); await sleep(300);
    ok(re && !W.last("bmove") && !W.last("bmatch"), "a rematch in the same room is not sent to the watcher (he was let go at the end)", W.msgs);
    void Bk2;

    // ------------------------------------------------------------------ Ludo (2 seats, a bot): the state, the views, the chat, a room closed in the middle
    const C = await mk("Cem");
    C.send({ t: "bcreate", game: "ludo", n: 2, mode: "quick", cue: "start" }); await C.wait(m => m.t === "broom" && m.game === "ludo");
    C.send({ t: "bstart", now: 1 }); const lm = await C.wait(m => m.t === "bmatch" && m.game === "ludo", 4000);
    ok(!!lm, "a Ludo match with a bot starts", lm);
    const L2 = await live("?all=1"), e2 = (L2.live || []).find(x => x.room === lm.room);
    ok(e2 && e2.game === "ludo" && e2.p.length === 2 && e2.p.filter(x => x.bot).length === 1 && e2.mode === "quick", "the Ludo match is listed, its bot marked", e2);
    W.clear(); W.send({ t: "bspec", room: lm.room });
    const ls = await W.wait(m => m.t === "bspec"), lv = await W.wait(m => m.t === "lview");
    ok(ls && ls.game === "ludo" && ls.max === 2 && ls.seats.filter(s => s && s.bot).length === 1, "the watcher gets the Ludo match (the bot marked)", ls);
    ok(lv && lv.room === lm.room && lv.g && Array.isArray(lv.g.pos || lv.g.tok || lv.g.t || []) , "... and its state (lview)", lv && Object.keys(lv));
    const n0 = W.all("lview").length; C.send({ t: "lact", k: "roll" }); await sleep(3000);
    ok(W.all("lview").length > n0, "the next views reach him while the match goes on", W.all("lview").length);
    C.send({ t: "ldchat", msg: "salom" }); C.send({ t: "ldgift", g: "rose", to: 1 });
    const lc = await W.wait(m => m.t === "ldchat"), lg = await W.wait(m => m.t === "ldgift");
    ok(lc && lc.msg === "salom" && lc.s === 0 && lg && lg.g === "rose" && lg.to === 1, "the Ludo chat and a gift reach the watcher", [lc, lg]);
    W.clear(); C.send({ t: "bleave" });
    const lc2 = await W.wait(m => m.t === "bend");
    ok(lc2 && lc2.room === lm.room && lc2.why === "closed", "the only person leaves (the room closes): the watcher gets bend 'closed'", lc2);

    // ------------------------------------------------------------------ Mafia (1 person + 4 bots): the PUBLIC view, never a role
    const D = C;
    D.send({ t: "bcreate", game: "mafia", cue: "start" }); await D.wait(m => m.t === "broom" && m.game === "mafia");
    D.send({ t: "bstart", now: 1 }); const mm = await D.wait(m => m.t === "bmatch" && m.game === "mafia", 4000);
    ok(!!mm, "a Mafia match with bots starts", mm);
    const L3 = await live("?all=1"), e3 = (L3.live || []).find(x => x.room === mm.room);
    ok(e3 && e3.game === "mafia" && e3.p.length === 5 && e3.p.filter(x => x.bot).length === 4, "the Mafia match is listed (5 seats, 4 bots)", e3);
    W.clear(); W.send({ t: "bspec", room: mm.room });
    const ms = await W.wait(m => m.t === "bspec"), mv = await W.wait(m => m.t === "mview");
    ok(ms && ms.game === "mafia" && ms.seats.filter(Boolean).length === 5, "the watcher gets the Mafia match", ms);
    ok(mv && mv.v && mv.v.you === -1 && mv.v.role === "" && mv.v.mates === undefined && mv.v.roles === undefined && mv.v.found === undefined && mv.st === 0, "... and the PUBLIC view: you -1, no role, no partners, no roles of the others", mv && mv.v);
    const k0 = W.all("mview").length; await sleep(2500);
    const later = W.all("mview");
    ok(later.length > k0 && later.every(m => m.v.you === -1 && !m.v.role && (m.v.roles === undefined || m.v.winner)), "the next views reach him, still without a role (the roles only when the game is over)", later.length);
    W.clear(); D.send({ t: "bleave" });
    const me = await W.wait(m => m.t === "bend", 4000);
    ok(me && me.room === mm.room && me.why === "closed", "the only person leaves: bend 'closed'", me);

    // ------------------------------------------------------------------ hockey: the snapshots, the end
    const E = await mk("Eva"), F = await mk("Fil");
    E.send({ t: "bcreate", game: "hockey", to: 2, cue: "start", tbl: "" }); const rh = await E.wait(m => m.t === "broom" && m.game === "hockey");
    F.send({ t: "bjoin", code: rh.code }); await E.wait(m => m.t === "broom" && m.seats[1]);
    E.send({ t: "bstart" }); const hm = await E.wait(m => m.t === "bmatch" && m.game === "hockey");
    W.clear(); W.send({ t: "bspec", room: hm.room });
    const hs = await W.wait(m => m.t === "bspec"), hf = await W.wait(m => m.t === "ast" && m.full);
    ok(hs && hs.game === "hockey" && hs.to === 2 && hf && hf.room === hm.room, "the watcher gets the hockey match and a full snapshot", [hs, hf && Object.keys(hf)]);
    await sleep(600); ok(W.all("ast").length >= 5, "the snapshots keep coming", W.all("ast").length);
    // a player of a running match cannot watch another one
    E.send({ t: "bspec", room: room }); ok(!!(await E.wait(m => m.t === "nobspec")), "a player of a running hockey match cannot watch another");
    W.clear(); F.send({ t: "bover", room: hm.room, why: "resign" });
    const he = await W.wait(m => m.t === "bend");
    ok(he && he.room === hm.room && he.winner === 0 && he.why === "resign", "a resignation ends it for the watcher too (bend)", he);

    // ------------------------------------------------------------------ a closed socket / the 8-ball spectate give the place up
    const G1 = E, H1 = F; G1.clear(); H1.clear();
    await sleep(300); G1.send({ t: "bcreate", game: "magic", cue: "start" }); const rg = await G1.wait(m => m.t === "broom" && m.game === "magic");
    H1.send({ t: "bjoin", code: rg.code }); await G1.wait(m => m.t === "broom" && m.seats[1]); G1.clear(); G1.send({ t: "bstart" });
    const gm = await G1.wait(m => m.t === "bmatch" && m.game === "magic");
    const V = W; V.clear(); V.send({ t: "bspec", room: gm.room }); ok(!!(await V.wait(m => m.t === "bsync")), "chess: the watcher gets the move list");
    ok((await G1.wait(m => m.t === "bspecs" && m.n === 1)), "chess: one watcher");
    G1.clear(); V.send({ t: "spectate", room: "x" }); await V.wait(m => m.t === "nospec");
    ok((await G1.wait(m => m.t === "bspecs" && m.n === 0)), "the watcher goes to watch an 8-ball match: he is no longer counted here");
    W2.clear(); W2.send({ t: "bspec", room: gm.room }); await W2.wait(m => m.t === "bsync"); await G1.wait(m => m.t === "bspecs" && m.n === 1);
    G1.clear(); await W2.drop();
    ok((await G1.wait(m => m.t === "bspecs" && m.n === 0)), "a watcher's socket closes: not counted any more");
    ok(!/board spec|TypeError|ReferenceError/.test(errs), "no server errors", errs.slice(0, 600));
  } catch (e) { fail++; console.log("ERROR", e && e.stack || e); }
  finally { srv.kill(); }
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
