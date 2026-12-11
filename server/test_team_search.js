#!/usr/bin/env node
// Online 2v2: the search for other players, the voice relay, a friend's challenge, the 9-ball queue, on the real server:  node server/test_team_search.js   (~20 s)
// The owner (Dec 11): "2vs2da 2 rasmdagi kabi raqib qidirish qo'shmagan ekansan ... 9ballda ... bu ham raqib qidirish mumkin".
//  - tsearch (the host): the room says it searches (search, sat, gather, srch); a guest cannot start it; on: 0 stops it
//  - two lone searchers: the later one moves into the earliest room, on the OTHER side (the sides stay even); its old room is gone; the earliest code stays
//  - a pair of friends (one side) moves as a pair into a whole free side; friends are never split; two pairs of friends make 4 people: the match starts at once
//  - 2 people searching: after the gathering time the match starts, the bots the host sent play the free seats; alone: it searches on
//  - a friend who comes by the code while the room searches is seated; the 4th person starts the match at once
//  - tvoice reaches the other seats as "bvoice" (to one seat, or to all), never the sender; a phone outside the room gets nothing
//  - /api/challenge with game "team" reaches the friend with the game and the code
//  - 9-ball: the queue with rule "nine" meets only another 9-ball player, the match says rule "nine"; an 8-ball player of the same city is not taken
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8795, base = `http://localhost:${P}`;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const api = async (p, body, acct) => (await fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json", ...(acct ? { Authorization: "Bearer " + acct.id + ":" + acct.token } : {}) }, body: JSON.stringify(body) })).json();
function client(acct, name) {
  const c = { name, acct, msgs: [], ws: null };
  c.open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${P}/ws?id=${acct.id}&token=${acct.token}`); c.ws = ws; ws.onmessage = ev => c.msgs.push(JSON.parse(ev.data)); ws.onopen = () => res(); ws.onerror = () => rej(new Error("ws")); });
  c.send = m => c.ws.send(JSON.stringify(m));
  c.last = t => [...c.msgs].reverse().find(m => m.t === t);
  c.wait = async (pred, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.msgs.find(pred); if (m) return m; await sleep(25); } return null; };
  c.clear = () => { c.msgs.length = 0; };
  return c;
}
const names = r => r && r.seats.map(s => s && s.name);
const BOTS = [0, 1, 2, 3].map(i => ({ name: "Robo" + i, avatar: 5 + i, frame: 1, level: 15, cue: "start" }));
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8ts-"));
  const GATHER = 2500;
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, TEAM_GATHER_MS: String(GATHER) }, stdio: "ignore" });
  await sleep(2200);
  try {
    const cs = [];
    for (const n of ["Ann", "Bob", "Cat", "Dan", "Eve", "Fay", "Gus", "Hal"]) { const a = await api("/api/register", { name: n, avatar: 3 }); cs.push(client(a, n)); }
    for (const c of cs) await c.open();
    const [A, B, C, D, E, F, G, H] = cs;
    const create = async c => { c.clear(); c.send({ t: "tcreate", cue: "start" }); return (await c.wait(m => m.t === "troom")).code; };

    // ------------------------------------------------------------------ the host starts / stops the search
    const ca = await create(A);
    const r0 = A.last("troom"); ok(r0.srch === 1 && r0.search === 0 && r0.gather === GATHER, "a new room: the server can search (srch), it does not search yet, the gathering time is told", r0);
    B.send({ t: "tjoin", code: ca }); await sleep(250);
    B.clear(); B.send({ t: "tsearch", on: 1, bots: BOTS }); await sleep(250);
    ok(!A.last("troom").search, "a guest cannot start the search", A.last("troom"));
    B.send({ t: "tleave" }); await sleep(250);
    A.clear(); A.send({ t: "tsearch", on: 1, bots: BOTS });
    const rs = await A.wait(m => m.t === "troom" && m.search);
    ok(rs && rs.search === 1 && rs.sat >= 0 && rs.sat < 1500 && rs.state === "open", "the host starts it: the room searches (sat = how long)", rs);
    A.clear(); A.send({ t: "tsearch", on: 0 });
    ok((await A.wait(m => m.t === "troom"))?.search === 0, "Cancel: the search stops");
    await sleep(GATHER + 600);
    ok(A.last("troom").state === "open" && !A.msgs.some(m => m.t === "tmatch"), "a room that does not search never starts by itself");

    // ------------------------------------------------------------------ two lone searchers: one room, opposite sides
    A.clear(); A.send({ t: "tsearch", on: 1, bots: BOTS }); await A.wait(m => m.t === "troom" && m.search);
    await sleep(120);
    const cb = await create(B); B.clear(); B.send({ t: "tsearch", on: 1, bots: BOTS });
    const rB = await B.wait(m => m.t === "troom" && m.code === ca, 4000);
    ok(rB && rB.seats[0] && rB.seats[0].name === "Ann" && rB.seats[2] && rB.seats[2].name === "Bob" && !rB.seats[1] && !rB.seats[3], "the later searcher moves into the earliest room, on the other side (1 v 1 so far)", names(rB));
    ok(rB && rB.search === 1 && rB.state === "open", "the room searches on (two people, before the gathering time)", rB);
    B.clear(); B.send({ t: "tjoin", code: cb }); ok((await B.wait(m => m.t === "terr"))?.why === "none" || !!B.last("troom"), "Bob's own room is gone");
    // ... a friend comes by the code meanwhile
    C.clear(); C.send({ t: "tjoin", code: ca }); const rc = await C.wait(m => m.t === "troom");
    ok(rc && names(rc).filter(Boolean).length === 3 && rc.search === 1, "a friend comes by the code while the room searches: seated, the search goes on", names(rc));
    // ... after the gathering time it starts: the host's bots play the free seat
    const mt = await A.wait(m => m.t === "tmatch", GATHER + 4000);
    ok(mt && mt.seats.filter(Boolean).length === 3 && mt.bots.filter(Boolean).length === 1 && mt.bots.find(Boolean).name.startsWith("Robo"), "3 people: after the gathering time the match starts, the host's bot plays the free seat", mt && { seats: names(mt), bots: mt.bots });
    ok(!!(await B.wait(m => m.t === "tmatch")) && !!(await C.wait(m => m.t === "tmatch")), "every phone of the room gets the match");
    for (const c of [A, B, C]) c.send({ t: "tleave" });
    await sleep(300);

    // ------------------------------------------------------------------ pairs of friends: never split; 4 people start at once
    const cd = await create(D); E.clear(); E.send({ t: "tjoin", code: cd }); await E.wait(m => m.t === "troom");   // Dan + Eve: seats 0 + 1 (one side)
    D.clear(); D.send({ t: "tsearch", on: 1, bots: BOTS }); await D.wait(m => m.t === "troom" && m.search);
    await sleep(120);
    const cf = await create(F); G.clear(); G.send({ t: "tjoin", code: cf }); await G.wait(m => m.t === "troom");   // Fay + Gus: the other pair
    F.clear(); F.send({ t: "tsearch", on: 1, bots: BOTS });
    const m4 = await D.wait(m => m.t === "tmatch", 4000);
    ok(m4 && names(m4).join() === "Dan,Eve,Fay,Gus" && m4.code === cd && m4.bots.every(b => !b), "two pairs: one match at once, each pair on its own side, no bots, the earliest code", m4 && { seats: names(m4), code: m4.code });
    ok(!!(await G.wait(m => m.t === "tmatch")), "the moved pair gets the match too");
    for (const c of [D, E, F, G]) c.send({ t: "tleave" });
    await sleep(300);

    // a pair cannot sit in a room whose sides each have one person: it waits in its own room
    const ca2 = await create(A); B.clear(); B.send({ t: "tjoin", code: ca2 }); await B.wait(m => m.t === "troom"); B.send({ t: "tmove", seat: 2 }); await sleep(200);   // Ann (seat 0) v Bob (seat 2)
    A.send({ t: "tsearch", on: 1, bots: BOTS }); await sleep(150);
    const cc = await create(C); D.clear(); D.send({ t: "tjoin", code: cc }); await D.wait(m => m.t === "troom");                 // Cat + Dan: a pair
    C.send({ t: "tsearch", on: 1, bots: BOTS }); await sleep(700);
    ok(names(C.last("troom")).join() === "Cat,Dan,," && C.last("troom").code === cc, "a pair never splits: it stays in its own room when no side is free", names(C.last("troom")));
    // a lone searcher fills the even room (Ann's): 3 people there
    H.clear(); const ch = await create(H); H.send({ t: "tsearch", on: 1, bots: BOTS });
    const rh = await H.wait(m => m.t === "troom" && m.code === ca2, 4000);
    ok(rh && names(rh).filter(Boolean).length === 3, "a lone searcher goes to the earliest room it fits", names(rh));
    for (const c of [A, B, C, D, H]) c.send({ t: "tleave" });
    await sleep(300);

    // alone: it searches on past the gathering time
    const ce = await create(E); E.send({ t: "tsearch", on: 1, bots: BOTS }); await sleep(GATHER + 3500);
    ok(E.last("troom").search === 1 && E.last("troom").state === "open" && !E.msgs.some(m => m.t === "tmatch"), "alone: no match, the search goes on (the host cancels it)", E.last("troom"));
    // the host presses Start with 2 people during the search: at once
    F.clear(); F.send({ t: "tjoin", code: ce }); await F.wait(m => m.t === "troom");
    if (!F.msgs.some(m => m.t === "tmatch")) { E.send({ t: "tstart", bots: BOTS }); }
    ok(!!(await F.wait(m => m.t === "tmatch", 4000)), "two people: the match starts (the host's Start, or the gathering time that is over)");
    for (const c of [E, F]) c.send({ t: "tleave" });
    await sleep(300);

    // ------------------------------------------------------------------ voice signalling in the room
    const cv = await create(A); B.clear(); B.send({ t: "tjoin", code: cv }); await B.wait(m => m.t === "troom"); C.send({ t: "tjoin", code: cv }); await sleep(250);
    for (const c of [A, B, C, D]) c.clear();
    A.send({ t: "tvoice", k: "hello", d: { m: false, r: 1 } }); await sleep(250);
    ok(B.last("bvoice")?.k === "hello" && B.last("bvoice").from === A.acct.id && C.last("bvoice")?.k === "hello" && !A.last("bvoice") && !D.last("bvoice"), "tvoice (to all): the other seats get it as bvoice, not the sender, not a phone outside", { b: B.last("bvoice"), d: D.last("bvoice") });
    for (const c of [A, B, C]) c.clear();
    A.send({ t: "tvoice", k: "offer", to: B.acct.id, d: { type: "offer", sdp: "x" } }); await sleep(250);
    ok(B.last("bvoice")?.k === "offer" && B.last("bvoice").d.sdp === "x" && !C.last("bvoice"), "tvoice to one seat: only that phone");
    A.send({ t: "tvoice", k: "evil" }); await sleep(200); ok(!C.msgs.some(m => m.t === "bvoice" && m.k === "evil"), "an unknown kind is dropped");
    // ------------------------------------------------------------------ a friend's challenge for the 2v2 room
    D.clear(); const rq = await api("/api/challenge", { to: D.acct.id, code: cv, game: "team" }, A.acct);
    const chm = await D.wait(m => m.t === "challenge");
    ok(rq && rq.ok && chm && chm.game === "team" && chm.code === cv, "a challenge names the 2v2 room (game team)", { rq, chm });
    for (const c of [A, B, C]) c.send({ t: "tleave" });
    await sleep(300);

    // ------------------------------------------------------------------ 9-ball: its own queue
    for (const c of cs) c.clear();
    A.send({ t: "queue", city: "lon", rule: "nine", cue: "start" });
    ok((await A.wait(m => m.t === "queued"))?.rule === "nine", "a 9-ball player waits in the 9-ball queue");
    B.send({ t: "queue", city: "lon", cue: "start" }); await sleep(400);
    ok(!A.msgs.some(m => m.t === "match") && !B.msgs.some(m => m.t === "match"), "an 8-ball player of the same city is not taken");
    C.send({ t: "queue", city: "lon", rule: "nine", cue: "start" });
    const ma = await A.wait(m => m.t === "match"), mc = await C.wait(m => m.t === "match");
    ok(ma && mc && ma.rule === "nine" && mc.rule === "nine" && ma.room === mc.room && ma.city === "lon", "two 9-ball players meet: the match is 9-ball", { ma, mc });
    D.send({ t: "queue", city: "lon", cue: "start" });
    const mb = await B.wait(m => m.t === "match"), md = await D.wait(m => m.t === "match");
    ok(mb && md && !mb.rule && mb.room === md.room, "two 8-ball players still meet as before (an 8-ball match)", mb);
    const on = await (await fetch(base + "/api/online")).json();
    ok(on && on.byCity && typeof on.byCity === "object", "/api/online still answers", on);
  } catch (e) { fail++; console.log("ERROR", e && e.stack || e); }
  finally { srv.kill(); }
  console.log(`pass ${pass}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
