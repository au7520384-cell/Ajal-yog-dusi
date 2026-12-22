#!/usr/bin/env node
// "Start" alone looks for a random opponent, on the real server:  node server/test_bsearch.js   (B8_ROOT=<repo copy>; about 40 s)
// The owner (Dec 10), about the room windows of checkers / chess / mafia / air hockey / table tennis (Ludo since Dec 10: server/test_ludo.js): "like the 1v1 game: pressing Start looks for an opponent; when another player presses Start too,
// the two play each other; the lobby, the world chat, joining by the code and sharing stay".
//  - a host alone presses Start: the room searches (broom.search = 1); a second lone host of the SAME game presses Start: the later one moves into the earlier room (its code stays), the match starts at once
//  - another game, another stake, a cancelled search, a host who is not alone: never matched; a friend who joins by the code ends the search
//  - air hockey: a room of the same length is preferred; a stake search holds both stakes
//  - mafia: lone hosts who press Start are gathered into one room, then the bots fill it; Start again while it searches starts at once
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8811, base = `http://localhost:${P}`;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const api = async (acct, p, body) => { const r = await fetch(base + p, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(acct ? { Authorization: `Bearer ${acct.id}:${acct.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch (e) {} return { s: r.status, j }; };
function client(acct, name) {
  const c = { name, acct, msgs: [], ws: null };
  c.open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${P}/ws?id=${acct.id}&token=${acct.token}`); c.ws = ws; ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.t !== "ast") c.msgs.push(m); }; ws.onopen = () => res(); ws.onerror = rej; });
  c.send = m => c.ws.send(JSON.stringify(m));
  c.last = t => [...c.msgs].reverse().find(m => m.t === t);
  c.wait = async (pred, ms = 4000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.msgs.find(pred); if (m) return m; await sleep(25); } return null; };
  c.clear = () => { c.msgs.length = 0; };
  c.room = async (game, extra) => { c.clear(); c.send({ t: "bcreate", game, cue: "start", tbl: "", ...(extra || {}) }); return c.wait(m => m.t === "broom" && m.game === game); };
  c.leave = async () => { c.send({ t: "bleave" }); await sleep(150); c.clear(); };
  return c;
}
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8srch-"));
  const env = { ...process.env, PORT: String(P), DATA_DIR: tmp, BROOM_GRACE_MS: "1500", BROOM_OPEN_GRACE_MS: "4000", MAFIA_SCALE: "0.05", ARC_TO_TEST: "1,2" };
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env, stdio: ["ignore", "ignore", "pipe"] });
  let errs = ""; srv.stderr.on("data", d => { errs += d; });
  const up = async () => { for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/api/health")).ok) return true; } catch (e) {} await sleep(300); } return false; };
  await up();
  try {
    const cs = {}; for (const n of ["Ann", "Bob", "Cat", "Dan", "Eve"]) { const a = (await api(null, "/api/register", { name: n, avatar: 3 })).j; cs[n] = client(a, n); await cs[n].open(); }
    const { Ann: A, Bob: B, Cat: C, Dan: D, Eve: E } = cs;

    // ------------------------------------------------------------------ checkers: two lone hosts press Start
    const ra = await A.room("shashka");
    ok(ra && ra.srch === 1 && ra.search === 0 && ra.seats.filter(Boolean).length === 1, "a new room says the server can search (srch) and is not searching yet", ra);
    A.clear(); A.send({ t: "bstart" }); const sa = await A.wait(m => m.t === "broom" && m.search === 1);
    ok(sa && sa.code === ra.code && sa.state === "open" && sa.sat >= 0 && sa.sat < 1000, "Start alone: the room SEARCHES for a random opponent (search 1, the time searched so far), no 'at least 2 players' error", sa);
    ok(!A.msgs.some(m => m.t === "berr"), "...and no error is sent", A.msgs.filter(m => m.t === "berr"));
    await sleep(300);
    const rb = await B.room("shashka"); ok(rb && rb.code !== ra.code, "a second player opens his own checkers room", rb);
    A.clear(); B.clear(); B.send({ t: "bstart" });
    const mA = await A.wait(m => m.t === "bmatch"), mB = await B.wait(m => m.t === "bmatch");
    ok(mA && mB && mA.room === mB.room && mA.game === "shashka" && mA.code === ra.code && mB.code === ra.code, "his Start finds the first one: BOTH get the same match at once, in the EARLIER room (its code stays)", [mA, mB]);
    ok(mA && mA.seats.map(s => s && s.name).sort().join() === "Ann,Bob", "...the two players are seated in it", mA && mA.seats);
    const bB = B.msgs.find(m => m.t === "broom" && m.code === ra.code); ok(bB && bB.seats.filter(Boolean).length === 2, "the second player's phone is told its room is now the first one (broom with its code)", bB);
    C.clear(); C.send({ t: "jcode", codes: [rb.code] }); const jb = await C.wait(m => m.t === "jcode"); ok(jb && jb.kind === "none", "the second player's own empty room is gone", jb);
    const st = A.last("broom"); ok(st && st.state === "run" && st.search === 0, "the room is playing, no longer searching", st);
    await A.leave(); await B.leave();

    // ------------------------------------------------------------------ not matched: another game, a cancelled search
    await C.room("shashka"); C.send({ t: "bstart" }); await C.wait(m => m.t === "broom" && m.search === 1);
    await D.room("magic"); D.clear(); D.send({ t: "bstart" }); const sd = await D.wait(m => m.t === "broom" && m.search === 1);
    await sleep(3500);
    ok(sd && !C.msgs.some(m => m.t === "bmatch") && !D.msgs.some(m => m.t === "bmatch"), "a chess searcher and a checkers searcher are NOT matched (also after the server's look-again every 3 s)", sd);
    C.clear(); C.send({ t: "bsearch", on: 0 }); const cc = await C.wait(m => m.t === "broom" && m.search === 0); ok(cc, "the host cancels the search (bsearch on 0): search 0", cc);
    await E.room("shashka"); E.clear(); E.send({ t: "bstart" }); await E.wait(m => m.t === "broom" && m.search === 1); await sleep(3500);
    ok(!C.msgs.some(m => m.t === "bmatch") && !E.msgs.some(m => m.t === "bmatch"), "a room that cancelled its search is not matched with a new searcher", E.msgs.filter(m => m.t === "bmatch"));
    // a friend joins by the code: the search ends, the host starts as before
    A.clear(); A.send({ t: "bjoin", code: E.last("broom").code, cue: "start", tbl: "" }); const fj = await E.wait(m => m.t === "broom" && m.seats.every(Boolean));
    ok(fj && fj.search === 0 && fj.state === "open", "a friend joins the searching room by its code: the search ends, the room waits for the host's Start", fj);
    E.clear(); E.send({ t: "bstart" }); const fm = await E.wait(m => m.t === "bmatch"); ok(fm && fm.game === "shashka", "...and the host's Start begins the match as before", fm);
    for (const x of [A, C, D, E]) await x.leave();

    // ------------------------------------------------------------------ air hockey: the same length first; with a stake
    await A.room("hockey", { to: 3 }); A.send({ t: "bstart" }); await A.wait(m => m.t === "broom" && m.search === 1); await sleep(50);
    await B.room("hockey", { to: 5 }); B.send({ t: "bstart" }); await B.wait(m => m.t === "broom" && m.search === 1 || m.t === "bmatch");
    // (A and B are matched at once: there is nobody else; the length is the earlier room's)
    const hm = await A.wait(m => m.t === "bmatch"); ok(hm && hm.game === "hockey" && hm.to === 3, "two air hockey searchers of different lengths are still matched (the earlier room's length: first to 3)", hm);
    await A.leave(); await B.leave();
    await C.room("hockey", { to: 5 }); C.send({ t: "bstart" }); await C.wait(m => m.t === "broom" && m.search === 1); await sleep(50);
    await D.room("hockey", { to: 3 }); D.send({ t: "bstart" }); const d3 = await D.wait(m => m.t === "bmatch", 1500);
    ok(d3 && d3.to === 5 && d3.code === C.last("broom").code, "a lone searcher is matched with the only other one even if the length differs", d3);
    await C.leave(); await D.leave();
    // three: the same length wins over the earlier one
    const ta = await A.room("hockey", { to: 5 }); A.send({ t: "bstart" }); await A.wait(m => m.t === "broom" && m.search === 1);
    await B.room("hockey", { to: 3, stake: 3 }); B.send({ t: "bstart" }); await B.wait(m => m.t === "broom" && m.search === 1);
    await sleep(3300);
    ok(!A.msgs.some(m => m.t === "bmatch") && !B.msgs.some(m => m.t === "bmatch"), "a stake room (3) and a friendly room never meet", [A.last("bmatch"), B.last("bmatch")]);
    await C.room("hockey", { to: 3 }); C.send({ t: "bstart" }); const tm = await C.wait(m => m.t === "bmatch", 2000);
    ok(tm && ta && tm.to === ta.to && tm.code === ta.code && tm.stake === 0, "a friendly air hockey searcher meets the friendly one (not the stake room)", tm);
    const bal0 = (await api(B.acct, "/api/tc")).j;
    await E.room("hockey", { to: 3, stake: 3 }); E.send({ t: "bstart" }); const sm = await E.wait(m => m.t === "bmatch", 2000), smB = await B.wait(m => m.t === "bmatch", 2000);
    ok(sm && smB && sm.room === smB.room && sm.stake === 3 && sm.to === 3, "a stake searcher meets the searcher of the same stake: both in one stake match", [sm, smB]);
    const bal1 = (await api(B.acct, "/api/tc")).j;
    ok(bal0 && bal1 && (bal1.tc | 0) === (bal0.tc | 0) - 3, "...and the stake is held from each (12 -> 9)", [bal0 && bal0.tc, bal1 && bal1.tc]);
    for (const x of [A, B, C, E]) await x.leave();

    // ------------------------------------------------------------------ a player who is not the host cannot start a search; a host with a friend starts at once
    const r2 = await A.room("magic"); B.clear(); B.send({ t: "bjoin", code: r2.code, cue: "start", tbl: "" }); await B.wait(m => m.t === "broom" && m.seats.every(Boolean));
    B.clear(); B.send({ t: "bsearch", on: 1 }); await sleep(400); ok(!B.msgs.some(m => m.t === "broom" && m.search === 1), "a guest cannot make the room search", B.msgs);
    A.clear(); A.send({ t: "bstart" }); ok(!!(await A.wait(m => m.t === "bmatch")), "a host with a friend in the room: Start begins the match at once (no search)");
    await A.leave(); await B.leave();

    // ------------------------------------------------------------------ mafia: lone hosts are gathered, then the bots fill the room
    const m1 = await A.room("mafia"); A.clear(); A.send({ t: "bstart" }); const ms1 = await A.wait(m => m.t === "broom" && m.search === 1, 1500);
    ok(ms1 && !A.msgs.some(m => m.t === "bmatch"), "mafia, a lone host presses Start: the room first looks for other players (search 1)", ms1);
    await B.room("mafia"); B.clear(); B.send({ t: "bstart" });
    const mb = await B.wait(m => m.t === "broom" && m.code === m1.code, 1500);
    ok(mb && mb.seats.filter(Boolean).length === 2, "a second lone mafia host who presses Start is moved into the first room", mb);
    const mm = await A.wait(m => m.t === "bmatch", 3000), mmB = await B.wait(m => m.t === "bmatch", 3000);
    ok(mm && mmB && mm.room === mmB.room && mm.seats.filter(Boolean).length >= 5, "after the gathering time the match starts for both, the bots fill it to 5", mm && mm.seats.length);
    await A.leave(); await B.leave();
    await C.room("mafia"); C.send({ t: "bstart" }); await C.wait(m => m.t === "broom" && m.search === 1); C.clear(); C.send({ t: "bstart" });
    ok(!!(await C.wait(m => m.t === "bmatch", 300)), "Start again while it searches: the mafia match begins at once with the bots");
    await C.leave();
    await D.room("mafia"); D.clear(); D.send({ t: "bstart", now: 1 });
    ok(!!(await D.wait(m => m.t === "bmatch", 600)) && !D.msgs.some(m => m.t === "broom" && m.search === 1), "the menu's 'against the bots' (bstart now) starts a lone mafia room at once, without a search");
    await D.leave();

    // ------------------------------------------------------------------ "Challenge a friend" from a room window: the invitation names the game
    const fr = (await api(A.acct, "/api/challenge", { to: B.acct.id, code: "ABCD", game: "ludo" })).j;
    const ch = await B.wait(m => m.t === "challenge", 2000);
    ok(fr && fr.ok && ch && ch.code === "ABCD" && ch.game === "ludo", "a challenge with a game reaches the friend with the game (his phone opens that room, not a billiards lobby)", ch);
    const inb = (await api(B.acct, "/api/inbox")).j, it = inb && (inb.inbox || inb.items || inb.msgs || []).find && (inb.inbox || inb.items || inb.msgs || []).find(m => m.kind === "challenge");
    ok(!inb || !it || it.game === "ludo", "...and the inbox keeps the game", inb);
    B.clear(); await api(A.acct, "/api/challenge", { to: B.acct.id, code: "QWERTY", game: "tennis" }); const ch2 = await B.wait(m => m.t === "challenge", 2000);
    ok(ch2 && ch2.game === undefined && ch2.code === "QWERTY", "a game the server does not know (the table tennis is gone) is dropped (a plain billiards lobby challenge)", ch2);

    ok(!/TypeError|ReferenceError|board:/.test(errs), "the server logged no error", errs.slice(0, 500));
  } catch (e) { fail++; console.log("FAIL: exception", e && e.stack); }
  srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {}
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
