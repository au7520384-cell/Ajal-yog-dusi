#!/usr/bin/env node
// Voice safety on the real server:  node server/test_voice_safe.js   (B8_ROOT=<repo copy>; ~15 s)
// The owner (Dec 24): "Qil" = one player can be muted, blocked and reported in the voice chat (Y8 asked for it). Muting is the page's own; this is the server's part:
//  - block: no voice signal passes between the two, both ways, in every kind of room (1 vs 1, lobby, 2 vs 2, board room, watching); the others still talk; a running call ends at once ("bye"); unblock brings it back
//  - GET /api/voice/room: whose voice I may hear now (1 vs 1: the opponent, whose id the page does not know) + my block list; never a token, a code, or a hidden listener
//  - report: blocks, is kept for the owner's page; 3 different players who really had a call with him within 24 h switch his voice off (vban), strangers never do; the owner can switch it off / on (key only)
//  - deleting an account removes its blocks and reports
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8797, base = `http://localhost:${P}`, KEY = "test-admin-key";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const call = async (p, body, h) => { const r = await fetch(base + p, body ? { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(body) } : { headers: h || {} }); let j = null; const t = await r.text(); try { j = JSON.parse(t); } catch (e) { j = { text: t }; } return { s: r.status, ...j }; };
function client(acct, name) {
  const c = { name, id: acct.id, acct, msgs: [], ws: null };
  c.open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${P}/ws?id=${acct.id}&token=${acct.token}`); c.ws = ws; ws.onmessage = ev => c.msgs.push(JSON.parse(ev.data)); ws.onopen = () => res(); ws.onerror = () => rej(new Error("ws")); });
  c.send = m => c.ws.send(JSON.stringify(m));
  c.wait = async (pred, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.msgs.find(pred); if (m) return m; await sleep(20); } return null; };
  c.got = (t, k) => c.msgs.filter(m => m.t === t && (!k || m.k === k));
  c.clear = () => { c.msgs.length = 0; };
  c.api = (p, body) => call(p, body, { "x-id": acct.id, "x-token": acct.token, Authorization: `Bearer ${acct.id}:${acct.token}` });
  return c;
}
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8vs-"));
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, ADMIN_KEY: KEY, MATCH_GRACE_MS: "1500", BROOM_GRACE_MS: "1500", MAFIA_SCALE: "0.05" }, stdio: ["ignore", "ignore", "pipe"] });
  let errs = ""; srv.stderr.on("data", d => { errs += d; });
  await sleep(2200);
  try {
    let n = 0; const mk = async name => { const a = await call("/api/register", { name, avatar: 3, country: "UZ" }); const c = client(a, name); await c.open(); n++; return c; };
    const A = await mk("Ann"), B = await mk("Bob"), C = await mk("Cat"), D = await mk("Dan"), W = await mk("Wat"), X = await mk("Xen");
    const OF = { type: "offer", sdp: "v=0 o" }, AN = { type: "answer", sdp: "v=0 a" };
    const block = (a, b, on) => a.api("/api/voice/block", { uid: b.id, on }), room = a => a.api("/api/voice/room");
    // passes(a -> b): a's signal reaches b
    const passes = async (a, b, msg, t) => { b.clear(); a.send(msg); const m = await b.wait(x => x.t === t && x.k === msg.k, 350); return !!m; };

    // ------------------------------------------------------------------ nobody: an empty list, no login: refused
    ok((await call("/api/voice/room")).s === 401 && (await call("/api/voice/block", { uid: B.id, on: 1 })).s === 401 && (await call("/api/voice/report", { uid: B.id })).s === 401, "without an account: 401");
    let r = await room(A); ok(r.s === 200 && r.ps.length === 0 && r.blocked.length === 0 && r.ban === 0, "alone: nobody to hear, nobody blocked", r);

    // ------------------------------------------------------------------ 1 vs 1 (the queue)
    A.send({ t: "queue", city: "lon", cue: "start" }); await A.wait(m => m.t === "queued"); B.send({ t: "queue", city: "lon", cue: "start" });
    const ma = await A.wait(m => m.t === "match"), mb = await B.wait(m => m.t === "match");
    ok(ma && mb, "Ann and Bob play");
    r = await room(A); ok(r.ps.length === 1 && r.ps[0].uid === B.id && r.ps[0].vs === 1 && r.ps[0].name === "Bob" && r.ps[0].b === 0, "Ann's list: Bob, her opponent", r);
    ok(!JSON.stringify(r).includes(B.acct.token) && !("code" in r.ps[0]) && !("token" in r.ps[0]), "the list has no token and no friend code");
    ok(await passes(A, B, { t: "rtc", k: "offer", d: OF }, "rtc") && await passes(B, A, { t: "rtc", k: "answer", d: AN }, "rtc"), "before a block the call is set up");
    A.clear(); B.clear(); ok((await block(A, B, 1)).ok, "Ann blocks Bob");
    ok(!!(await A.wait(m => m.t === "rtc" && m.k === "bye", 800)) && !!(await B.wait(m => m.t === "rtc" && m.k === "bye", 800)), "the running call ends on both phones at once");
    ok(!(await passes(A, B, { t: "rtc", k: "ready" }, "rtc")) && !(await passes(B, A, { t: "rtc", k: "ready" }, "rtc")) && !(await passes(B, A, { t: "rtc", k: "offer", d: OF }, "rtc")) && !(await passes(B, A, { t: "rtc", k: "ice", d: { candidate: "x" } }, "rtc")), "blocked: nothing passes, in both directions");
    ok(!B.msgs.some(m => /block/.test(JSON.stringify(m))), "Bob is not told that he is blocked");
    r = await room(A); ok(r.ps[0].b === 1 && r.blocked.length === 1 && r.blocked[0].uid === B.id, "the list says he is blocked", r);
    r = await room(B); ok(r.ps[0].b === 0 && !r.blocked.length, "Bob's own list does not say it", r);
    // the match itself goes on
    B.clear(); A.send({ t: ma.first === ma.seat ? "aim" : "chat", a: 1, msg: "hi", i: 1 }); await sleep(100);

    // ------------------------------------------------------------------ watching: a blocked watcher hears neither, the block is per player
    W.send({ t: "spectate", room: ma.room }); await W.wait(m => m.t === "spec"); A.clear(); B.clear(); W.send({ t: "cast", k: "hello" });
    const h = await A.wait(m => m.t === "cast" && m.k === "hello"); await B.wait(m => m.t === "cast" && m.k === "hello"); const cid = h && h.from;
    r = await room(W); ok(r.ps.length === 2 && r.ps.map(p => p.seat).sort().join() === "0,1", "the watcher's list: both players with their seats", r);
    r = await room(A); ok(r.ps.length === 1, "a player's list does not name the hidden listeners", r);
    ok(await passes(A, W, { t: "cast", k: "offer", to: cid, d: OF }, "cast"), "Ann's voice reaches the watcher");
    A.clear(); W.clear(); await block(A, W, 1);
    ok(!!(await W.wait(m => m.t === "cast" && m.k === "bye" && m.from === ma.seat, 800)) && !!(await A.wait(m => m.t === "cast" && m.k === "bye" && m.from === cid, 800)), "Ann blocks the watcher: that line is closed on both ends");
    ok(!(await passes(A, W, { t: "cast", k: "offer", to: cid, d: OF }, "cast")) && await passes(B, W, { t: "cast", k: "offer", to: cid, d: OF }, "cast"), "...Bob's voice still reaches the watcher");
    A.clear(); B.clear(); W.send({ t: "cast", k: "hello" }); await B.wait(m => m.t === "cast" && m.k === "hello"); await sleep(80);
    ok(B.got("cast", "hello").length && !A.got("cast", "hello").length, "the watcher's hello reaches Bob only");
    A.clear(); A.send({ t: "cast", k: "who" }); await sleep(150); ok(!A.got("cast").length, "Ann's \"who\" does not list the blocked watcher");
    ok((await block(A, W, 0)).ok && await passes(A, W, { t: "cast", k: "offer", to: cid, d: OF }, "cast"), "unblocked: Ann's voice reaches the watcher again");
    W.clear(); await block(W, B, 1); ok(!!(await W.wait(m => m.t === "cast" && m.k === "bye", 800)) && !(await passes(B, W, { t: "cast", k: "offer", to: cid, d: OF }, "cast")), "a watcher can block a player");
    await block(W, B, 0); W.send({ t: "unspec" });
    // unblock in the match
    await block(A, B, 0); ok(await passes(A, B, { t: "rtc", k: "ready" }, "rtc") && await passes(B, A, { t: "rtc", k: "ready" }, "rtc"), "unblocked: the two can talk again");
    A.send({ t: "resign" }); await B.wait(m => m.t === "end"); await sleep(100);
    r = await room(A); ok(!r.ps.length && r.recent.length === 1 && r.recent[0].uid === B.id, "the match is over: nobody in the list, Bob is in \"recently talked with\" (a listener never is)", r);
    r = await room(W); ok(r.recent.map(p => p.name).sort().join() === "Ann,Bob", "the watcher heard both of them", r);

    // ------------------------------------------------------------------ a lobby of 3
    A.clear(); const lj = { t: "queue", city: "lon", cue: "start", tbl: "", lobby: true, code: "VOICE1" }; A.send(lj); let ls = await A.wait(m => m.t === "lobbystate");
    for (const p of [B, C]) { p.clear(); p.send({ ...lj, join: true }); await p.wait(m => m.t === "lobbystate"); }
    await A.wait(m => m.t === "lobbystate" && m.players && m.players.length === 3);
    r = await room(A); ok(r.ps.map(p => p.name).sort().join() === "Bob,Cat", "lobby: Ann's list is Bob and Cat", r);
    await block(A, B, 1);
    B.clear(); C.clear(); A.send({ t: "lvoice", k: "hello" }); await C.wait(m => m.t === "lvoice" && m.k === "hello"); await sleep(80);
    ok(C.got("lvoice", "hello").length === 1 && !B.got("lvoice").length, "lobby: Ann's hello reaches Cat, not the blocked Bob");
    A.clear(); C.clear(); B.send({ t: "lvoice", k: "hello" }); await C.wait(m => m.t === "lvoice" && m.k === "hello"); await sleep(80);
    ok(!A.got("lvoice").length && C.got("lvoice", "hello").length === 1, "lobby: Bob's hello reaches Cat, not Ann");
    ok(!(await passes(B, A, { t: "lvoice", k: "offer", to: A.id, d: OF }, "lvoice")) && await passes(B, C, { t: "lvoice", k: "offer", to: C.id, d: OF }, "lvoice"), "lobby: a direct offer: the same");
    await block(A, B, 0);
    for (const p of [C, B, A]) p.send({ t: "cancel" }); await sleep(200);

    // ------------------------------------------------------------------ 2 vs 2
    A.clear(); A.send({ t: "tcreate", cue: "start", tbl: "" }); const tr = await A.wait(m => m.t === "troom");
    for (const p of [B, C]) { p.clear(); p.send({ t: "tjoin", code: tr.code, cue: "start" }); await p.wait(m => m.t === "troom"); }
    r = await room(B); ok(r.ps.map(p => p.name).sort().join() === "Ann,Cat", "2 vs 2: Bob's list is Ann and Cat", r);
    A.clear(); B.clear(); await block(C, B, 1); await sleep(80);
    ok(B.got("bvoice", "bye").some(m => m.from === C.id && m.team === 1) && !A.got("bvoice").length, "2 vs 2: the block closes Cat's call with Bob only");
    A.clear(); B.clear(); C.send({ t: "tvoice", k: "hello" }); await A.wait(m => m.t === "bvoice"); await sleep(80);
    ok(A.got("bvoice", "hello").length === 1 && !B.got("bvoice").length, "2 vs 2: Cat's hello reaches Ann only");
    ok(!(await passes(B, C, { t: "tvoice", k: "offer", to: C.id, d: OF }, "bvoice")), "2 vs 2: Bob's offer does not reach Cat");
    await block(C, B, 0); for (const p of [A, B, C]) p.send({ t: "tleave" }); await sleep(200);

    // ------------------------------------------------------------------ a board room (Ludo, 4 seats)
    A.clear(); A.send({ t: "bcreate", game: "ludo", max: 4, cue: "start" }); const br = await A.wait(m => m.t === "broom");
    ok(!!br, "Ludo room", A.msgs.slice(-2));
    for (const p of [B, C, D]) { p.clear(); p.send({ t: "bjoin", code: br.code, cue: "start" }); await p.wait(m => m.t === "broom"); }
    r = await room(D); const inRoom = r.ps.length; ok(inRoom >= 1 && r.ps.some(p => p.name === "Ann"), "board room: the list names the seats", r);
    await block(A, B, 1);
    for (const p of [B, C, D]) p.clear(); A.send({ t: "bvoice", k: "hello" }); await sleep(200);
    ok(!B.got("bvoice").length && (C.got("bvoice", "hello").length + D.got("bvoice", "hello").length) === br.max - 2, "board room: Ann's hello reaches everybody but the blocked Bob", [br.max, C.got("bvoice").length, D.got("bvoice").length]);
    ok(!(await passes(B, A, { t: "bvoice", k: "offer", to: A.id, d: OF }, "bvoice")), "board room: Bob's offer does not reach Ann");
    await block(A, B, 0);

    // ------------------------------------------------------------------ reports: a stranger does not count, three who talked with him do
    r = await X.api("/api/voice/report", { uid: B.id, why: "insult" }); ok(r.ok && (await room(X)).blocked.some(b => b.uid === B.id), "a report also blocks the player for the one who reports", r);
    const X2 = await mk("Xe2"), X3 = await mk("Xe3"), X4 = await mk("Xe4");
    for (const x of [X2, X3, X4]) await x.api("/api/voice/report", { uid: B.id, why: "hate" });
    ok((await room(B)).ban === 0, "four strangers who never had a call with Bob cannot switch his voice off");
    ok((await A.api("/api/voice/report", { uid: A.id, why: "insult" })).s === 404 && (await A.api("/api/voice/report", { uid: "nobody" })).s === 404, "not oneself, not an unknown player");
    for (const p of [A, C, D]) { await passes(B, p, { t: "bvoice", k: "offer", to: p.id, d: OF }, "bvoice"); }   // a call with each of them
    await A.api("/api/voice/report", { uid: B.id, why: "insult" }); await A.api("/api/voice/report", { uid: B.id, why: "sexual" });
    await C.api("/api/voice/report", { uid: B.id, why: "whatever" });
    ok((await room(B)).ban === 0, "two reporters (one of them twice): not enough");
    // Dan is still connected with him when the third report comes
    B.clear(); D.clear(); await D.api("/api/voice/report", { uid: B.id, why: "sexual" });
    const vb = await B.wait(m => m.t === "vban"); r = await room(B);
    ok(vb && vb.until > Date.now() + 23 * 3600e3 && vb.until < Date.now() + 25 * 3600e3 && r.ban === vb.until, "the third reporter: Bob's voice is off for a day and his page is told", [vb, r]);
    await block(D, B, 0); B.clear(); ok(!(await passes(B, D, { t: "bvoice", k: "hello" }, "bvoice")) && !(await passes(D, B, { t: "bvoice", k: "hello" }, "bvoice")), "...nobody's voice reaches him or comes from him, even unblocked");
    ok(await passes(D, C, { t: "bvoice", k: "hello" }, "bvoice") || br.max < 4, "...the others go on talking");

    // ------------------------------------------------------------------ the owner's page
    r = await call("/api/world/admin", null, { "x-admin-key": KEY }); const v = r.voice || [];
    ok(r.s === 200 && v.filter(x => x.uid === B.id).length === 7 && v.filter(x => x.met).length === 3 && v.every(x => ["insult", "sexual", "hate", "personal", "other"].includes(x.why)) && v[0].off === true, "the owner's page lists the reports (one per reporter and day), who really talked with him, and that he is off", v);
    ok((await call("/api/world/admin")).s === 403 && (await call("/api/voice/ban", { uid: B.id, mins: 0 })).s === 403 && (await call("/api/voice/ban", { uid: B.id, mins: 0 }, { "x-admin-key": "no" })).s === 403, "without the key: 403");
    const page = await (await fetch(base + "/admin/world")).text(), js = (page.match(/<script>([\s\S]*?)<\/script>/) || [])[1] || "";
    let good = true; try { new Function(js); } catch (e) { good = e.message; } ok(good === true && /async function voice\(/.test(js), "the page's script is valid", good);
    await call("/api/voice/ban", { uid: B.id, mins: 0 }, { "x-admin-key": KEY });
    ok((await room(B)).ban === 0 && await passes(B, D, { t: "bvoice", k: "hello" }, "bvoice"), "the owner allows his voice again");
    const Y = X4; await Y.api("/api/voice/block", { uid: B.id, on: 0 }); await Y.api("/api/voice/report", { uid: B.id, why: "hate" }); ok((await room(B)).ban === 0, "the old reports do not switch it off again");
    await call("/api/voice/ban", { uid: B.id, mins: 60 }, { "x-admin-key": KEY }); ok((await room(B)).ban > Date.now() + 59 * 60e3, "the owner switches it off for an hour");
    await call("/api/voice/ban", { uid: B.id, mins: 0 }, { "x-admin-key": KEY });

    // ------------------------------------------------------------------ privacy page + account deletion
    const pr = await (await fetch(base + "/privacy")).text(); ok(/<html lang="en"/.test(pr) && /aged 16 and over/.test(pr) && /mute, block or report/.test(pr) && /90 days/.test(pr), "the privacy page: 16+, mute / block / report, how long reports are kept");
    await block(A, D, 1); ok((await room(A)).blocked.some(b => b.uid === D.id), "Ann blocks Dan");
    const del = await D.api("/api/account/delete", { confirm: "DELETE" }); r = await room(A); const v2 = (await call("/api/world/admin", null, { "x-admin-key": KEY })).voice;
    ok(del.s === 200 && !r.blocked.some(b => b.uid === D.id) && !v2.some(x => x.by === D.id), "Dan deletes his account: he is gone from the block lists and the reports", [del, r.blocked, v2.length]);
    ok(!errs.trim(), "the server wrote no error", errs.slice(0, 500));
  } catch (e) { fail++; console.log("ERROR", e.stack, errs.slice(0, 800)); }
  srv.kill(); console.log(`test_voice_safe: ${pass} ok, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
