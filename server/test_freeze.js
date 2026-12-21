#!/usr/bin/env node
// A match must not stand still, the host can put a player out, Join in the world chat walks straight in (the owner, Dec 21), on the real server:  node server/test_freeze.js   (B8_ROOT=<repo copy>, TEST_PORT; ~15 s)
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8861, base = `http://localhost:${P}`;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const api = async (p, body, a) => { const r = await fetch(base + p, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(a ? { Authorization: `Bearer ${a.id}:${a.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
function client(acct, name) {
  const c = { name, acct, msgs: [], ws: null };
  c.open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${P}/ws?id=${acct.id}&token=${acct.token}`); c.ws = ws; ws.onmessage = ev => c.msgs.push(JSON.parse(ev.data)); ws.onopen = () => res(); ws.onerror = () => rej(new Error("ws")); });
  c.send = m => c.ws.send(JSON.stringify(m)); c.last = t => [...c.msgs].reverse().find(m => m.t === t); c.all = t => c.msgs.filter(m => m.t === t);
  c.wait = async (pred, ms = 2500) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.msgs.find(pred); if (m) return m; await sleep(20); } return null; };
  c.clear = () => { c.msgs.length = 0; }; c.drop = () => { try { c.ws.close(); } catch (e) {} };
  return c;
}
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8fr-"));
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, BROOM_GRACE_MS: "900", BROOM_OPEN_GRACE_MS: "1500", BROOM_TURN_MS: "1500", ADMOB_REWARDED_ID: "ca-app-pub-1111111111111111/2222222222" }, stdio: process.env.LOG ? "inherit" : "ignore" });
  await sleep(2200);
  try {
    const cs = []; for (const n of ["Ann", "Bob", "Cat", "Dan"]) cs.push(client((await api("/api/register", { name: n, avatar: 3 })), n));
    for (const c of cs) await c.open();
    const [A, B, C, D] = cs, has = (c, t) => c.wait(m => m.t === t);
    const start = async () => {   // a friendly shashka match of Ann and Bob: [White's phone, Black's phone, the match]
      A.clear(); B.clear(); A.send({ t: "bcreate", game: "shashka" }); const r = await has(A, "broom"); B.send({ t: "bjoin", code: r.code }); await A.wait(m => m.t === "broom" && m.seats[1]);
      A.send({ t: "bstart" }); const m = await has(A, "bmatch"); await has(B, "bmatch"); const W = m.first === 0 ? A : B; return [W, W === A ? B : A, m, r.code];
    };

    // ------------------------------------------------------------------ every move is answered; one sent again is not played twice; a wrong one brings the real game back
    let [W, K, m, code] = await start(); const room = m.room;
    ok(m.ack === 1, "the match says that moves are answered (ack)", m);
    A.clear(); B.clear(); W.send({ t: "bmove", path: [40, 33], n: 1, room }); ok((await has(W, "bmok"))?.n === 1, "a move is answered with its number"); ok((await has(K, "bmove"))?.n === 1, "and the other phone gets it");
    W.clear(); K.clear(); W.send({ t: "bmove", path: [40, 33], n: 1, room }); ok((await has(W, "bmok"))?.n === 1, "the same move sent again (the answer was lost) is answered again"); await sleep(120); ok(!K.last("bmove"), "but is not played twice");
    W.clear(); W.send({ t: "bmove", path: [42, 35], n: 3, room }); { const s = await has(W, "bsync"); ok(s && s.moves.length === 1 && s.room === room, "a move out of turn brings back the real game (bsync), not silence", s); }
    W.clear(); W.send({ t: "bmove", path: [42, 35] }); { const s = await has(W, "bsync"); ok(s && s.moves.length === 1, "the same for an older game that sends no number", s); }
    K.send({ t: "bmove", path: [17, 24] }); ok((await W.wait(x => x.t === "bmove" && x.n === 2)), "an older game's move without a number is played"); ok(!K.last("bmok"), "(it gets no answer: it does not know the word)");
    W.clear(); W.send({ t: "bmove", path: [33, 26], n: 1, room: "11111111-old-match" }); ok((await has(W, "bgone"))?.room === "11111111-old-match", "a move of an earlier match is not played in this one"); await sleep(80); ok(!K.all("bmove").some(x => x.n === 3), "(the board has not moved)");

    // ------------------------------------------------------------------ bchk: do I have every move?
    W.clear(); W.send({ t: "bchk", room, n: 2 }); { const o = await has(W, "bok"); ok(o && o.n === 2 && o.room === room, "bchk: everything is here", o); }
    W.clear(); W.send({ t: "bchk", room, n: 1 }); { const s = await has(W, "bsync"); ok(s && s.moves.length === 2, "bchk with fewer moves: the list comes", s); }

    // ------------------------------------------------------------------ TWO connections of one phone (a slow network): the second one takes the seat over, no one waits
    { const old = K.ws; K.clear(); W.clear(); await K.open(); K.send({ t: "bchk", room, n: 2 }); ok((await has(K, "bok")) || (await has(K, "bsync")), "the twin connection has the seat at once");
      W.send({ t: "bmove", path: [33, 26], n: 3, room }); ok((await K.wait(x => x.t === "bmove" && x.n === 3)), "White's move reaches Black's NEW connection (before: into the closed one, and Black's phone stood still)");
      K.send({ t: "bmove", path: [19, 33], n: 4, room }); ok((await W.wait(x => x.t === "bmove" && x.n === 4)), "Black's answer is played (before: ignored, no seat)");
      await sleep(1300); ok(!W.last("bend") && !W.all("broom").some(r => r.seats.some(s => s && s.away)), "nobody is dropped when the first connection closes", W.msgs.map(x => x.t)); ok(old !== K.ws, "(two sockets)"); }

    // ------------------------------------------------------------------ a connection without a seat: its first word sits it down
    { K.drop(); await W.wait(x => x.t === "broom" && x.seats.some(s => s && s.away)); await K.open(); K.clear(); W.clear(); K.send({ t: "bchk", room, n: 1 }); const s = await has(K, "bsync");
      ok(s && s.moves.length === 4, "back with a new connection: bchk seats it and gives the moves", s); ok(await W.wait(x => x.t === "broom" && x.seats.every(q => q && !q.away)), "the other phone sees it back");
      K.drop(); await sleep(150); await K.open(); K.clear(); K.send({ t: "bvoice", k: "hello" }); ok(await has(K, "bsync"), "any other message of a seatless connection seats it too"); }

    // ------------------------------------------------------------------ the game in the background; the claim of a friendly match
    W.clear(); K.clear(); W.send({ t: "bhid", on: 1 }); { const r = await K.wait(x => x.t === "broom" && x.seats.some(s => s && s.hid)); ok(r && r.seats[m.first].hid === 1 && !r.seats[m.first].away, "bhid: the other phone sees that nobody is looking there", r); }
    W.send({ t: "bhid", on: 0 }); ok(await K.wait(x => x.t === "broom" && !x.seats.some(s => s && s.hid)), "and that he is back");
    W.send({ t: "bmove", path: [42, 24], n: 5, room }); await K.wait(x => x.t === "bmove"); W.clear(); W.send({ t: "bclaim" }); await sleep(250); ok(!W.last("bend"), "the win cannot be claimed at once");
    K.send({ t: "bclaim" }); await sleep(1500); ok(!K.last("bend"), "nor by the one whose turn it is");
    W.send({ t: "bclaim" }); { const e = await has(W, "bend"), f = await has(K, "bend"); ok(e && e.winner === m.first && e.why === "time" && f, "after the turn time the one who waits takes the win", e); }

    // ------------------------------------------------------------------ the match was decided while a phone was cut off: it is told how
    [W, K, m, code] = await start(); K.drop(); await sleep(100); W.send({ t: "bover", room: m.room, winner: m.first, why: "resign" }); await sleep(50); const id = m.room;
    if (!W.last("bend")) W.send({ t: "bleave" }); await sleep(1100);
    await K.open(); K.clear(); K.send({ t: "bresume", code, room: id }); { const e = await has(K, "bend"); ok(e && e.room === id && e.late === 1, "bresume after the end: the result comes (before: a board that stood still)", K.msgs); }
    K.clear(); K.send({ t: "bchk", room: id, n: 0 }); ok((await has(K, "bend"))?.room === id, "bchk too"); C.clear(); C.send({ t: "bchk", room: id, n: 0 }); ok((await has(C, "bgone"))?.room === id, "somebody else is told nothing of it");
    K.clear(); K.send({ t: "bresume", run: 1 }); await sleep(200); ok(!K.last("berr"), "a game just opened asks for a running match: silence when there is none", K.msgs);

    // ------------------------------------------------------------------ the app was closed in the middle of a match and opened again
    A.send({ t: "bleave" }); B.send({ t: "bleave" }); await sleep(100); [W, K, m, code] = await start(); W.send({ t: "bmove", path: [40, 33], n: 1, room: m.room }); await K.wait(x => x.t === "bmove"); K.drop(); await sleep(200); await K.open(); K.clear(); K.send({ t: "bresume", run: 1 });
    ok((await has(K, "bmatch"))?.room === m.room && (await has(K, "bsync"))?.moves.length === 1, "it gets its running match back, with the moves");
    // a player with a seat who opens another room is not waited for in the old one
    W.clear(); K.clear(); K.drop(); await sleep(150); await K.open(); K.send({ t: "bcreate", game: "shashka" }); ok((await has(W, "bend"))?.why === "left", "a new room gives up the old seat: the friend is told at once", W.msgs.map(x => x.t));
    A.send({ t: "bleave" }); B.send({ t: "bleave" }); await sleep(100);

    // ------------------------------------------------------------------ the host sees who came in and can put him out: a board room
    A.clear(); B.clear(); A.send({ t: "bcreate", game: "shashka" }); code = (await has(A, "broom")).code; B.send({ t: "bjoin", code }); await A.wait(x => x.t === "broom" && x.seats[1]);
    B.send({ t: "bkick", seat: 0 }); await sleep(150); ok(!A.last("berr"), "only the host can put somebody out"); A.send({ t: "bkick", seat: 0 }); await sleep(100); ok(A.last("broom").seats[0], "not himself");
    A.clear(); A.send({ t: "bkick", seat: 1, uid: C.acct.id }); await sleep(120); ok(!B.last("berr"), "a tap on a player who has changed seats meanwhile hits nobody else");
    A.send({ t: "bkick", seat: 1, uid: B.acct.id }); { const e = await has(B, "berr"), r = await A.wait(x => x.t === "broom" && !x.seats[1]); ok(e && e.why === "kicked" && e.resume === 1 && r, "the player is told and the seat is free", [e, r]); }
    B.clear(); B.send({ t: "bjoin", code }); ok((await has(B, "berr"))?.why === "kicked", "he cannot come back into this room"); C.clear(); C.send({ t: "bjoin", code }); ok(await C.wait(x => x.t === "broom" && x.seats[1]), "another player can");
    // ... and the search does not bring him back
    A.send({ t: "bkick", seat: 1, uid: C.acct.id }); await sleep(100); A.clear(); B.clear(); A.send({ t: "bstart" }); B.send({ t: "bcreate", game: "shashka" }); await has(B, "broom"); B.send({ t: "bstart" }); await sleep(500); ok(!A.last("bmatch") && !B.last("bmatch"), "the search does not seat a removed player again", [A.last("bmatch"), B.last("bmatch")]);
    D.clear(); D.send({ t: "bcreate", game: "shashka" }); await has(D, "broom"); D.send({ t: "bstart" }); ok(await has(D, "bmatch"), "it does seat somebody else");
    for (const c of cs) c.send({ t: "bleave" }); await sleep(150);

    // ------------------------------------------------------------------ mafia (8 seats)
    A.clear(); B.clear(); C.clear(); A.send({ t: "bcreate", game: "mafia" }); code = (await has(A, "broom")).code; B.send({ t: "bjoin", code }); C.send({ t: "bjoin", code }); { const r = await A.wait(x => x.t === "broom" && x.seats.filter(Boolean).length === 3), j = r.seats.findIndex(s => s && s.uid === B.acct.id);
      A.send({ t: "bkick", seat: j, uid: B.acct.id }); ok((await has(B, "berr"))?.why === "kicked" && await A.wait(x => x.t === "broom" && x.seats.filter(Boolean).length === 2 && x.seats.some(s => s && s.uid === C.acct.id)), "mafia: one player is put out, the others stay"); }
    for (const c of cs) c.send({ t: "bleave" }); await sleep(100);

    // ------------------------------------------------------------------ 2v2
    A.clear(); B.clear(); C.clear(); A.send({ t: "tcreate", city: "lon" }); code = (await has(A, "troom")).code; B.send({ t: "tjoin", code }); C.send({ t: "tjoin", code }); { const r = await A.wait(x => x.t === "troom" && x.seats.filter(Boolean).length === 3), j = r.seats.findIndex(s => s && s.uid === B.acct.id);
      B.send({ t: "tkick", seat: r.host }); await sleep(80); A.send({ t: "tkick", seat: j, uid: B.acct.id }); const e = await has(B, "terr"); ok(e && e.why === "kicked" && await A.wait(x => x.t === "troom" && x.seats.filter(Boolean).length === 2), "2v2: the host puts a player out", e);
      B.clear(); B.send({ t: "tjoin", code }); ok((await has(B, "terr"))?.why === "kicked", "2v2: he cannot come back"); }
    // 2v2, a twin connection in the running match
    A.clear(); C.clear(); A.send({ t: "tstart", bots: [null, null, null, null].map(() => ({ name: "Bot", avatar: 5, level: 9 })) }); ok(await has(C, "tmatch"), "2v2: the match begins"); await C.open(); A.clear(); C.send({ t: "tchat", msg: "hi" }); ok(await has(A, "tchat"), "2v2: a twin connection keeps the seat"); await sleep(300); ok(!A.all("troom").some(r => r.seats.some(s => s && s.gone)), "2v2: nobody is dropped");
    for (const c of cs) c.send({ t: "tleave" }); await sleep(100);

    // ------------------------------------------------------------------ the billiards lobby
    A.clear(); B.clear(); C.clear(); A.send({ t: "queue", city: "lon", code: "QWER23", lobby: true }); await has(A, "lobbystate"); B.send({ t: "queue", code: "QWER23", join: true, lobby: true }); C.send({ t: "queue", code: "QWER23", join: true, lobby: true }); await A.wait(x => x.t === "lobbystate" && x.players.length === 3);
    B.send({ t: "lkick", uid: C.acct.id }); await sleep(120); ok(!C.last("nocode"), "lobby: a guest cannot put anybody out"); A.clear(); A.send({ t: "lkick", uid: B.acct.id }); { const e = await has(B, "nocode"); ok(e && e.why === "kicked" && await A.wait(x => x.t === "lobbystate" && x.players.length === 2 && !x.players.some(p => p.uid === B.acct.id)), "lobby: the host puts a player out", e); }
    B.clear(); B.send({ t: "queue", code: "QWER23", join: true, lobby: true }); ok((await has(B, "nocode"))?.why === "kicked", "lobby: he cannot come back"); B.clear(); B.send({ t: "queue", code: "QWER23", rejoin: true, lobby: true }); ok(await has(B, "nocode"), "lobby: nor by the reconnect way");
    C.drop(); await A.wait(x => x.t === "lobbystate" && x.players.some(p => p.away)); A.clear(); A.send({ t: "lkick", uid: C.acct.id }); ok(await A.wait(x => x.t === "lobbystate" && x.players.length === 1), "lobby: a player whose phone is away can be put out too"); await C.open();

    // ------------------------------------------------------------------ the world chat: Join walks straight in (no question to the host)
    { let r = await api("/api/world/lobby", { }, A.acct); ok(r.ok, "the billiards lobby is posted", r); let wid = (r.lobbies || [])[0]?.wid; A.clear();
      r = await api("/api/world/join", { wid }, D.acct); ok(r.state === "in" && r.code === "QWER23", "Join: the code comes at once", r); ok(!A.last("wreq"), "the host is not asked"); D.clear(); D.send({ t: "queue", code: r.code, join: true, lobby: true }); ok(await A.wait(x => x.t === "lobbystate" && x.players.length === 2), "he is in the lobby");
      r = await api("/api/world/join", { wid }, B.acct); ok(r.state === "gone" && r.why === "kicked", "a removed player gets no code", r); A.send({ t: "cancel" }); D.send({ t: "cancel" }); await sleep(100);
      B.clear(); B.send({ t: "bcreate", game: "magic" }); code = (await has(B, "broom")).code; r = await api("/api/world/lobby", { board: 1 }, B.acct); ok(r.ok, "a board room is posted", r); wid = (r.lobbies || []).find(x => x.game === "magic")?.wid; r = await api("/api/world/join", { wid }, C.acct); ok(r.state === "in" && r.code === code && r.game === "magic", "a board room: straight in", r);
      C.clear(); C.send({ t: "bjoin", code }); await B.wait(x => x.t === "broom" && x.seats[1]); r = await api("/api/world/join", { wid }, D.acct); ok(r.state === "full" || r.state === "gone", "a full room says so", r);
      A.clear(); A.send({ t: "tcreate", city: "lon" }); code = (await has(A, "troom")).code; r = await api("/api/world/lobby", { team: 1 }, A.acct); wid = (r.lobbies || []).find(x => x.team || x.kind === "team" || x.game === "team")?.wid; r = await api("/api/world/join", { wid }, D.acct); ok(r.state === "in" && r.code === code && r.team === 1, "a 2v2 room: straight in", [wid, r]);
      r = await api("/api/world/join", { wid: "nope" }, D.acct); ok(r.state === "gone", "an old post: gone", r); }

    // ------------------------------------------------------------------ the ads of the app versions that close themselves
    { const o = await api("/api/auth/config"), n = await api("/api/auth/config?app=2"); ok(!o.admob && n.admob && n.admob.rewarded, "old app versions get no AdMob units (their plugin closes the app), the new one does", [o.admob, n.admob]); }
  } catch (e) { fail++; console.log("ERROR", e && e.stack || e); }
  srv.kill(); console.log(`freeze / kick / direct join: ${pass} ok, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
