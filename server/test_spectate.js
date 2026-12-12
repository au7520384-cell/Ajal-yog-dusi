#!/usr/bin/env node
// Watching a live 8-ball match, on the real server:  node server/test_spectate.js   (B8_ROOT=<repo copy>; ~10 s)
// The owner (Dec 12, a screen recording of Live on Y8): the watched player "freezes", the balls change places, and "PLAYER WINS!" appears in the middle of a shot with no reason.
// The page now drops the old tables of a phone that comes back from the background (tools/test_spectate_sync.js); the server tells the watchers what the players are told:
//  - a watcher gets the match (room, seed, first, both profiles without the invite code) and every aim / shot / state of BOTH seats, with the shot number (no) and the take-over mark (tk) the page needs, without the server's counter (n)
//  - a player's connection drops: the watchers get specAway with his seat (the opponent still gets oppAway); he comes back with resume: specBack with his seat (the opponent oppBack)
//  - he does not come back within the grace: the watchers get specEnd with the winner AND the reason "left"; a resignation is specEnd with "resign"
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8796, base = `http://localhost:${P}`;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const api = async (p, body) => (await fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
function client(acct, name) {
  const c = { name, acct, msgs: [], ws: null };
  c.open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${P}/ws?id=${acct.id}&token=${acct.token}`); c.ws = ws; ws.onmessage = ev => c.msgs.push(JSON.parse(ev.data)); ws.onopen = () => res(); ws.onerror = () => rej(new Error("ws")); });
  c.send = m => c.ws.send(JSON.stringify(m));
  c.wait = async (pred, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.msgs.find(pred); if (m) return m; await sleep(25); } return null; };
  c.clear = () => { c.msgs.length = 0; };
  c.drop = () => new Promise(res => { try { c.ws.onclose = () => res(); c.ws.close(); } catch (e) { res(); } setTimeout(res, 1000); });
  return c;
}
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8sp-"));
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, MATCH_GRACE_MS: "1500" }, stdio: "ignore" });
  await sleep(2200);
  try {
    const mk = async n => { const a = await api("/api/register", { name: n, avatar: 3 }); const c = client(a, n); await c.open(); return c; };
    const match = async (A, B) => {
      A.send({ t: "queue", city: "lon", cue: "start" }); await A.wait(m => m.t === "queued"); B.send({ t: "queue", city: "lon", cue: "start" });
      const ma = await A.wait(m => m.t === "match"), mb = await B.wait(m => m.t === "match"); return [ma, mb];
    };
    const A = await mk("Ann"), B = await mk("Bob"), W = await mk("Wat");
    const [ma, mb] = await match(A, B);
    ok(ma && mb && ma.room === mb.room && ma.seat === 0 && mb.seat === 1, "two players meet in the queue (seats 0 and 1)", { ma, mb });
    const room = ma.room;
    W.send({ t: "spectate", room });
    const sp = await W.wait(m => m.t === "spec");
    ok(sp && sp.room === room && sp.seed === ma.seed && sp.first === ma.first && sp.p.length === 2 && sp.p[0].name === "Ann" && sp.p[1].name === "Bob" && sp.p.every(p => p.code === undefined), "the watcher gets the match: room, seed, first, both profiles (no invite code)", sp);

    // ---- both seats reach the watcher, with no / tk, without the server's counter
    A.send({ t: "aim", a: 1.5, x: 100, y: 200, p: 0.2 });
    A.send({ t: "shot", power: 0.5, x: 100, y: 200, vx: 10, vy: 0, a: 0, no: 1, tk: 0 });
    A.send({ t: "state", balls: [[1, 2, 0]], turn: 1, groups: [], bih: false, brk: false, no: 1, tk: 0 });
    B.send({ t: "aim", a: 0.5, x: 300, y: 200, p: 0 });
    B.send({ t: "shot", power: 0.4, x: 300, y: 200, vx: -9, vy: 1, a: 3, no: 2, tk: 3 });
    const wa = await W.wait(m => m.t === "aim" && m.from === 0), ws0 = await W.wait(m => m.t === "shot" && m.from === 0), wst = await W.wait(m => m.t === "state" && m.from === 0), wb = await W.wait(m => m.t === "aim" && m.from === 1), ws1 = await W.wait(m => m.t === "shot" && m.from === 1);
    ok(wa && wa.room === room && wb, "the aims of both seats reach the watcher, with the seat and the match id", { wa, wb });
    ok(ws0 && ws0.no === 1 && ws0.tk === 0 && ws0.n === undefined && ws1 && ws1.no === 2 && ws1.tk === 3 && ws1.n === undefined, "the shots of both seats reach him with the shot number and the take-over mark, without the server's counter n", { ws0, ws1 });
    ok(wst && wst.no === 1 && wst.turn === 1 && wst.n === undefined, "a state reaches him with its shot number", wst);
    const W2 = await mk("Wa2"); W2.send({ t: "spectate", room }); const sp2 = await W2.wait(m => m.t === "spec");
    ok(sp2 && sp2.state && sp2.state.no === 1 && sp2.state.n === undefined, "a watcher who comes in late starts from the last state (with its shot number)", sp2 && sp2.state);

    // ---- a player's connection drops and comes back
    W.clear(); A.clear();
    await B.drop();
    const away = await W.wait(m => m.t === "specAway"), oppAway = await A.wait(m => m.t === "oppAway");
    ok(away && away.seat === 1 && away.room === room, "Bob's connection drops: the watcher is told (specAway, seat 1)", away);
    ok(oppAway && oppAway.room === room, "... and Ann still gets oppAway", oppAway);
    const B2 = client(B.acct, "Bob2"); await B2.open(); B2.send({ t: "resume", room, got: 0 });
    const res = await B2.wait(m => m.t === "resumed"), back = await W.wait(m => m.t === "specBack"), oppBack = await A.wait(m => m.t === "oppBack");
    ok(res && res.seat === 1, "Bob takes his seat back (resume)", res);
    ok(back && back.seat === 1 && back.room === room, "the watcher is told he is back (specBack, seat 1)", back);
    ok(oppBack, "... and Ann gets oppBack", oppBack);
    ok(!(await W.wait(m => m.t === "specEnd", 2200)), "the match goes on: no end for the watcher after the grace (he came back)");

    // ---- he leaves for good: the watcher learns who won and WHY
    W.clear();
    await B2.drop();
    const aw2 = await W.wait(m => m.t === "specAway"), end = await W.wait(m => m.t === "specEnd", 4000);
    ok(aw2 && aw2.seat === 1, "Bob drops again: specAway", aw2);
    ok(end && end.winner === 0 && end.reason === "left", "after the grace the watcher gets the end: Ann wins, reason 'left' (the page writes 'Bob left the match' under 'ANN WINS!')", end);
    const ae = await A.wait(m => m.t === "end");
    ok(ae && ae.winner === 0 && ae.reason === "left", "Ann gets the same end", ae);

    // ---- a resignation
    const C = await mk("Cat"), D = await mk("Dan"), V = await mk("Vic");
    const [mc] = await match(C, D);
    V.send({ t: "spectate", room: mc.room }); await V.wait(m => m.t === "spec");
    D.send({ t: "resign" });
    const re = await V.wait(m => m.t === "specEnd");
    ok(re && re.winner === 0 && re.reason === "resign", "a resignation: specEnd with the reason 'resign'", re);
    ok(!(await V.wait(m => m.t === "specAway", 600)), "a resignation is not a dropped connection (no specAway)");
  } finally { srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
