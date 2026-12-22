#!/usr/bin/env node
// Live watchers hear the players talk, on the real server:  node server/test_cast.js   (B8_ROOT=<repo copy>; ~15 s)
// The owner (Dec 20): "tomosha qilgan odam golis bilan gaplashib o'ynayotganlarni eshita olsin" (Mafia and the other games).
// The server only passes the WebRTC signalling on (`cast`): a watcher says hello, the players offer, the watcher answers.
//  - billiards (spectate) and board matches (bspec): hello reaches the players (a watcher id "L...", never a uid); a player's offer / ice reach that watcher (from = the seat); the answer reaches that seat only
//  - bots get nothing; a player's "who" lists the watchers that listen (re: 1); at most CAST_MAX listeners per match (then "full")
//  - unspec / bunspec / another match / a closed socket: the players get "bye"; the end of the match forgets the listeners
//  - nobody else can use it: a socket that neither plays nor watches gets nothing through, a player cannot reach another match's watcher
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8798, base = `http://localhost:${P}`;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const api = async (p, body) => (await fetch(base + p, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {})).json();
function client(acct, name) {
  const c = { name, acct, msgs: [], ws: null };
  c.open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${P}/ws?id=${acct.id}&token=${acct.token}`); c.ws = ws; ws.onmessage = ev => c.msgs.push(JSON.parse(ev.data)); ws.onopen = () => res(); ws.onerror = () => rej(new Error("ws")); });
  c.send = m => c.ws.send(JSON.stringify(m));
  c.wait = async (pred, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.msgs.find(pred); if (m) return m; await sleep(25); } return null; };
  c.cast = k => c.msgs.filter(m => m.t === "cast" && (!k || m.k === k));
  c.clear = () => { c.msgs.length = 0; };
  c.drop = () => new Promise(res => { try { c.ws.onclose = () => res(); c.ws.close(); } catch (e) { res(); } setTimeout(res, 1000); });
  return c;
}
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8cast-"));
  const env = { ...process.env, PORT: String(P), DATA_DIR: tmp, MATCH_GRACE_MS: "1500", BROOM_GRACE_MS: "1500", MAFIA_SCALE: "0.05", CAST_MAX: "2" };
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env, stdio: ["ignore", "ignore", "pipe"] });
  let errs = ""; srv.stderr.on("data", d => { errs += d; });
  await sleep(2200);
  try {
    const mk = async n => { const a = await api("/api/register", { name: n, avatar: 3, country: "UZ" }); const c = client(a, n); await c.open(); return c; };
    const A = await mk("Ann"), B = await mk("Bob"), W = await mk("Wat"), W2 = await mk("Wa2"), W3 = await mk("Wa3"), X = await mk("Xen");
    const SDP = { type: "offer", sdp: "v=0 fake" };

    // ------------------------------------------------------------------ billiards (8-ball, the queue): hello, offer, answer, ice, bye
    A.send({ t: "queue", city: "lon", cue: "start" }); await A.wait(m => m.t === "queued"); B.send({ t: "queue", city: "lon", cue: "start" });
    const ma = await A.wait(m => m.t === "match"); await B.wait(m => m.t === "match"); const room = ma.room;
    X.send({ t: "cast", k: "hello" }); await sleep(200);
    ok(!A.cast().length && !B.cast().length, "a socket that neither plays nor watches: its hello goes nowhere");
    W.send({ t: "spectate", room }); await W.wait(m => m.t === "spec");
    W.send({ t: "cast", k: "hello" });
    const ha = await A.wait(m => m.t === "cast" && m.k === "hello"), hb = await B.wait(m => m.t === "cast" && m.k === "hello");
    ok(ha && hb && ha.room === room && /^L[0-9a-z]+$/.test(ha.from) && ha.from === hb.from && !JSON.stringify(ha).includes(W.acct.id), "the watcher's hello reaches both players (match id, a watcher id, no uid)", [ha, hb]);
    const cid = ha.from;
    A.send({ t: "cast", k: "offer", to: cid, d: SDP });
    const wo = await W.wait(m => m.t === "cast" && m.k === "offer");
    ok(wo && wo.from === 0 && wo.room === room && wo.d && wo.d.sdp === SDP.sdp, "Ann's offer reaches the watcher (from = her seat 0)", wo);
    W.send({ t: "cast", k: "answer", to: 0, d: { type: "answer", sdp: "v=0 ans" } });
    const aa = await A.wait(m => m.t === "cast" && m.k === "answer"); await sleep(150);
    ok(aa && aa.from === cid && aa.d.type === "answer" && !B.cast("answer").length, "the watcher's answer reaches Ann only", aa);
    W.send({ t: "cast", k: "ice", to: 1, d: { candidate: "c1" } }); const ib = await B.wait(m => m.t === "cast" && m.k === "ice");
    ok(ib && ib.from === cid && ib.d.candidate === "c1", "an ice candidate to seat 1 reaches Bob", ib);
    B.send({ t: "cast", k: "ice", to: cid, d: { candidate: "c2" } }); const iw = await W.wait(m => m.t === "cast" && m.k === "ice");
    ok(iw && iw.from === 1 && iw.d.candidate === "c2", "Bob's ice candidate reaches the watcher", iw);
    A.clear(); A.send({ t: "cast", k: "who" }); const wh = await A.wait(m => m.t === "cast" && m.k === "hello");
    ok(wh && wh.from === cid && wh.re === 1, "a player's who: the watchers that listen come back (re: 1)", wh);
    A.send({ t: "cast", k: "hello" }); W.send({ t: "cast", k: "offer", to: 0, d: SDP }); await sleep(200);
    ok(!B.cast("offer").length && !A.cast("offer").length, "a watcher cannot offer, a player's hello is not a watcher's");
    // the cap (CAST_MAX = 2 in this test)
    W2.send({ t: "spectate", room }); await W2.wait(m => m.t === "spec"); W2.send({ t: "cast", k: "hello" });
    W3.send({ t: "spectate", room }); await W3.wait(m => m.t === "spec"); W3.send({ t: "cast", k: "hello" });
    const full = await W3.wait(m => m.t === "cast" && m.k === "full");
    ok(full && full.room === room, "more listeners than CAST_MAX: full", full);
    // leaving: unspec -> bye to the players
    A.clear(); B.clear(); W2.send({ t: "unspec" });
    const bye = await A.wait(m => m.t === "cast" && m.k === "bye"), byeB = await B.wait(m => m.t === "cast" && m.k === "bye");
    ok(bye && byeB && bye.from !== cid && bye.room === room, "a watcher leaves (unspec): both players get bye", bye);
    W3.send({ t: "cast", k: "hello" }); const h3 = await A.wait(m => m.t === "cast" && m.k === "hello" && m.from !== cid);
    ok(!!h3, "its place is free: the third watcher is heard now", h3);
    // a closed socket -> bye
    A.clear(); await W3.drop(); ok(!!(await A.wait(m => m.t === "cast" && m.k === "bye" && m.from === h3.from)), "the watcher's socket closes: bye");
    // the end of the match forgets the listeners
    A.send({ t: "resign" }); await W.wait(m => m.t === "specEnd");
    W.clear(); A.clear(); B.clear(); W.send({ t: "cast", k: "answer", to: 0, d: { type: "answer", sdp: "x" } }); A.send({ t: "cast", k: "offer", to: cid, d: SDP }); await sleep(250);
    ok(!A.cast().length && !W.cast().length, "the match is over: nothing passes any more");

    // ------------------------------------------------------------------ a board match (shashka): the same, seats by index
    A.clear(); B.clear(); W.clear();
    A.send({ t: "bcreate", game: "shashka", cue: "start" }); const r0 = await A.wait(m => m.t === "broom");
    B.send({ t: "bjoin", code: r0.code }); await A.wait(m => m.t === "broom" && m.seats[1]);
    A.clear(); B.clear(); A.send({ t: "bstart" });
    const bm = await A.wait(m => m.t === "bmatch"); await B.wait(m => m.t === "bmatch"); const broom = bm.room;
    W.send({ t: "bspec", room: broom }); await W.wait(m => m.t === "bspec");
    W.send({ t: "cast", k: "hello" });
    const bha = await A.wait(m => m.t === "cast" && m.k === "hello"), bhb = await B.wait(m => m.t === "cast" && m.k === "hello");
    ok(bha && bhb && bha.room === broom && bha.from === bhb.from, "board match: the watcher's hello reaches both seats", [bha, bhb]);
    B.send({ t: "cast", k: "offer", to: bha.from, d: SDP }); const bwo = await W.wait(m => m.t === "cast" && m.k === "offer");
    ok(bwo && bwo.from === 1 && bwo.room === broom, "Bob's offer reaches the watcher (seat 1)", bwo);
    W.send({ t: "cast", k: "answer", to: 1, d: { type: "answer", sdp: "a" } }); const bans = await B.wait(m => m.t === "cast" && m.k === "answer");
    ok(bans && bans.from === bha.from, "the answer reaches Bob", bans);
    // switching to another match drops the old listening
    A.clear(); B.clear(); W.send({ t: "bunspec" });
    ok(!!(await A.wait(m => m.t === "cast" && m.k === "bye")) && !!(await B.wait(m => m.t === "cast" && m.k === "bye")), "bunspec: both seats get bye");
    W.send({ t: "cast", k: "hello" }); await sleep(200); ok(!A.cast("hello").length, "after bunspec his hello goes nowhere");
    A.send({ t: "bover", room: broom, winner: 1, why: "resign" }); await B.wait(m => m.t === "bend");

    // ------------------------------------------------------------------ Mafia with 4 bots: only the human seat gets the hello
    const D = await mk("Dan"); W.clear();
    D.send({ t: "bcreate", game: "mafia", cue: "start" }); await D.wait(m => m.t === "broom" && m.game === "mafia");
    D.send({ t: "bstart", now: 1 }); const mm = await D.wait(m => m.t === "bmatch" && m.game === "mafia", 4000);
    W.send({ t: "bspec", room: mm.room }); await W.wait(m => m.t === "bspec"); D.clear();
    W.send({ t: "cast", k: "hello" }); const dh = await D.wait(m => m.t === "cast" && m.k === "hello");
    ok(dh && dh.room === mm.room, "Mafia: the human player gets the hello (the bots are skipped)", dh);
    const dseat = mm.seats.findIndex(s => s && s.name === "Dan");
    D.send({ t: "cast", k: "offer", to: dh.from, d: SDP }); const dwo = await W.wait(m => m.t === "cast" && m.k === "offer");
    ok(dwo && dwo.from === dseat, "his offer reaches the watcher (his seat)", [dwo, dseat]);
    W.clear(); W.send({ t: "cast", k: "answer", to: (dseat + 1) % 5, d: { type: "answer", sdp: "a" } }); await sleep(200);
    ok(!D.cast("answer").length, "an answer to a bot's seat goes nowhere");
    // a player cannot reach a watcher of another match
    const E = await mk("Eve"), F = await mk("Fay");
    E.send({ t: "bcreate", game: "shashka", cue: "start" }); const r1 = await E.wait(m => m.t === "broom");
    F.send({ t: "bjoin", code: r1.code }); await E.wait(m => m.t === "broom" && m.seats[1]); E.send({ t: "bstart" }); await E.wait(m => m.t === "bmatch");
    W.clear(); E.send({ t: "cast", k: "offer", to: dh.from, d: SDP }); await sleep(250);
    ok(!W.cast("offer").length, "a player of another match cannot send the watcher anything");
  } catch (e) { fail++; console.log("ERROR", e && e.stack || e); }
  srv.kill(); await sleep(300); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {}
  if (/cast:/.test(errs)) { fail++; console.log("server errors:", errs.slice(0, 1500)); }
  console.log(`test_cast: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
