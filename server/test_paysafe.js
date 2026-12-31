#!/usr/bin/env node
// Money is safe on the server:  node server/test_paysafe.js   (~35 s; SERVER_JS=<another server.js of this folder> runs an older server against it)
// The owner (Jan 1: "a purchase that stays unconfirmed: the server sometimes gives an error"; "when the money is refunded the table coins are not taken back").
//  (1) A slow database with other players busy at the same moment: every purchase is confirmed at the first request (the old fulfill() took any other player's change during the save for "not saved" and answered 500;
//      Google refunds a purchase nobody confirms). (2) A database that is down: the purchase is NOT confirmed at Google (a restart could lose it), it is paid once, and the app's next request confirms it.
//  (3) Table coins of a refunded pack: what is left goes at once, what was spent is owed and comes off the next pack; coins held by a match go when they come back; what a restart gives back too.
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os"), crypto = require("crypto");
const sleep = ms => new Promise(r => setTimeout(r, ms)), startFakePlay = require("./fake_play"), GP = 8671, P1 = 8672, P2 = 8673, PKG = "com.royalbilliard8.app", SRV = path.join(__dirname, process.env.SERVER_JS || "server.js");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 500) : ""); } };
const tag = id => crypto.createHash("sha256").update("rb8-play:" + id).digest("hex").slice(0, 32), T = n => "tok" + String(n).padStart(3, "0") + "x".repeat(40), payId = t => "gp_" + crypto.createHash("sha256").update(t).digest("hex").slice(0, 40);
const api = async (port, acct, p, body) => { const r = await fetch(`http://localhost:${port}${p}`, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(acct ? { Authorization: `Bearer ${acct.id}:${acct.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const up = async port => { for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://localhost:${port}/api/health`)).ok) return true; } catch (e) {} await sleep(200); } return false; };
const kill = s => new Promise(r => { if (s.exitCode !== null) return r(); s.once("exit", r); s.kill("SIGKILL"); });

async function database(fake, base) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8ps-")), down = path.join(tmp, "down"), A = (u, p, b) => api(P1, u, p, b);
  const srv = spawn("node", ["-r", path.join(__dirname, "fake_pg.js"), SRV], { env: { ...base, PORT: String(P1), DATA_DIR: tmp, DATABASE_URL: "postgres://fake/db", FAKE_PG_LOG: path.join(tmp, "pg.log"), FAKE_PG_SLOW_MS: "120", FAKE_PG_DOWN: down, PLAY_VOID_FIRST_MS: "600000" }, stdio: "ignore" });
  try {
    await up(P1);
    const ann = (await A(null, "/api/register", { name: "Ann", avatar: 1 })).j, others = []; for (let i = 0; i < 4; i++) others.push((await A(null, "/api/register", { name: "O" + i, avatar: 2 })).j);
    let on = true, n = 0; const busy = others.map(async (o, i) => { while (on) { await A(o, "/api/sync", { name: "O" + i, avatar: 1 + (++n % 5), level: 1 + (n % 9) }); await sleep(25); } });   // other players, all the time
    const res = [], N = 10; for (let i = 0; i < N; i++) { fake.order(T(i), "gems_100", { account: tag(ann.id) }); res.push(await A(ann, "/api/play/verify", { sku: "gems_100", token: T(i) })); }
    ok(res.every(r => r.s === 200 && r.j.ok && r.j.fin === "consumed" && !r.j.again), `${N} purchases on a slow database, other players busy: each one confirmed at once`, res.map(r => r.s + (r.j.error ? " " + r.j.error : "")));
    fake.order(T(50), "gems_250", { account: tag(ann.id) }); const two = await Promise.all([1, 2, 3].map(() => A(ann, "/api/play/verify", { sku: "gems_250", token: T(50) })));   // the app asks three times at once
    const g = (await A(ann, "/api/sync", { name: "Ann" })).j.grants || [];
    ok(two.every(r => r.s === 200) && g.filter(x => x.gems === 250).length === 1 && g.filter(x => x.gems === 100).length === N, "the same purchase asked three times at once: paid once", [two.map(r => r.s), g.map(x => x.gems)]);
    on = false; await Promise.all(busy); await sleep(400);
    // the database is down
    fs.writeFileSync(down, ""); fake.order(T(60), "gems_500", { account: tag(ann.id) }); const c0 = fake.st.consume, t0 = Date.now();
    const d1 = await A(ann, "/api/play/verify", { sku: "gems_500", token: T(60) }), ms = Date.now() - t0;
    ok(d1.s === 500 && d1.j.error === "save_failed" && fake.st.consume === c0 && !fake.orders.get(T(60)).acked, "the database is down: the server says so, and Google is not told that the purchase is done", [d1, fake.st.consume - c0]);
    ok(ms < 6000, "...the answer does not take long", ms);
    const d2 = await A(ann, "/api/play/verify", { sku: "gems_500", token: T(60) });
    ok(d2.s === 500 && fake.st.consume === c0 && !fake.orders.get(T(60)).acked, "...asked again while it is still down: still not told", [d2, fake.st.consume - c0]);
    fs.unlinkSync(down); const d3 = await A(ann, "/api/play/verify", { sku: "gems_500", token: T(60) }), g3 = (await A(ann, "/api/sync", { name: "Ann" })).j.grants || [];
    ok(d3.s === 200 && d3.j.ok && fake.orders.get(T(60)).consumed && g3.filter(x => x.gems === 500).length === 1, "it answers again: the app's next request confirms the purchase, paid once", [d3, g3.length]);
    ok(srv.exitCode === null, "the server is still running");
  } finally { await kill(srv); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); }
}

async function coins(fake, base) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8pc-")), A = (u, p, b) => api(P2, u, p, b), file = path.join(tmp, "db.json"), env = { ...base, PORT: String(P2), DATA_DIR: tmp, BROOM_TURN_MS: "600000", PLAY_VOID_MS: "500", PLAY_VOID_FIRST_MS: "300" };
  let srv = spawn("node", [SRV], { env, stdio: "ignore" });
  const sockets = [];
  try {
    await up(P2);
    const reg = async n => (await A(null, "/api/register", { name: n, avatar: 1 })).j, bal = async u => (await A(u, "/api/tc")).j, grants = async (u, rf = 2) => (await A(u, "/api/sync", { name: "X", rf })).j.grants || [], buy = async (u, sku, t) => { fake.order(t, sku, { account: tag(u.id) }); return A(u, "/api/play/verify", { sku, token: t }); };
    const back = async t => { fake.voidOrder(t, 1); await sleep(1300); };
    const open = u => new Promise((res, rej) => { const c = { msgs: [], u }, ws = new WebSocket(`ws://localhost:${P2}/ws?id=${u.id}&token=${u.token}`); sockets.push(ws); c.send = m => ws.send(JSON.stringify(m)); ws.onmessage = e => c.msgs.push(JSON.parse(e.data)); ws.onopen = () => res(c); ws.onerror = () => rej(new Error("ws"));
      c.wait = async (f, ms = 4000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(25)) { const m = c.msgs.find(f); if (m) return m; } return null; }; });
    const [ann, bob, cat] = [await reg("Ann"), await reg("Bob"), await reg("Cat")]; for (const u of [ann, bob, cat]) await bal(u);
    // ---- nothing spent: the whole pack goes, nothing is owed
    await buy(cat, "tc_2k", T(100)); await grants(cat); await back(T(100)); let w = await bal(cat), g = await grants(cat);
    ok(w.tc === 12 && !w.owe && g.length === 1 && g[0].kind === "refund" && g[0].tcBack === 2000 && !g[0].tcOwe && g[0].takeVip === 65 && !g[0].take, "nothing spent: the 2 000 coins go back, nothing is owed; one message to the player", [w.tc, w.owe, g]);
    // ---- coins in a match (held) when the refund comes, and coins lost before it
    const a = await open(ann), b = await open(bob); await buy(ann, "tc_2k", T(101)); await buy(bob, "tc_2k", T(102)); await grants(ann);
    a.send({ t: "bcreate", game: "shashka", stake: 1000 }); const room = await a.wait(m => m.t === "broom"); b.send({ t: "bjoin", code: room.code }); await b.wait(m => m.t === "broom" && m.seats.filter(Boolean).length === 2); a.send({ t: "bstart" }); const mt = await a.wait(m => m.t === "bmatch"); await b.wait(m => m.t === "bmatch");
    w = await bal(ann); ok(w.tc === 1012 && w.hold === 1000, "Ann has 1 012 coins and 1 000 more in a match", [w.tc, w.hold]);
    await back(T(101)); w = await bal(ann); g = await grants(ann);
    ok(w.tc === 0 && w.hold === 1000 && w.owe === 988 && g.length === 1 && g[0].tcBack === 1012 && g[0].tcOwe === 988, "refunded in the middle of the match: the 1 012 go at once, the match goes on, 988 are owed", [w.tc, w.hold, w.owe, g]);
    b.send({ t: "bover", room: mt.room, winner: 0, why: "resign" }); await a.wait(m => m.t === "bend"); await sleep(200); w = await bal(ann); const wb = await bal(bob);
    ok(w.hold === 0 && w.owe === 0 && w.tc === 12 && wb.tc === 2012, "the match is over (void: both stakes come back): the 988 owed are taken from Ann's, her own 12 coins stay; Bob has all of his", [w.tc, w.hold, w.owe, wb.tc]);
    ok(w.log.at(-1).k === "back" && w.log.at(-1).d === -988, "...and her list of coins says so", w.log.slice(-3));
    // ---- spent before the refund: owed, and the next pack pays it off
    for (const s of sockets) s.close(); await sleep(400); srv.kill("SIGTERM"); await new Promise(r => srv.once("exit", r)); const db = JSON.parse(fs.readFileSync(file, "utf8"));
    const dan = { id: "u_dan_paysafe", token: "tokendantokendantokendan" }, tpl = db.users[bob.id]; db.users[dan.id] = { ...JSON.parse(JSON.stringify(tpl)), id: dan.id, code: "DANDAN2", name: "Dan", token: dan.token, tc: 500, tcLog: [], tcBuy: [], grants: [], bought: {} }; (db.codes = db.codes || {}).DANDAN2 = dan.id;
    fake.order(T(110), "tc_2k", { account: tag(dan.id), consumed: true }); db.purchases[payId(T(110))] = { user: dan.id, sku: "tc_2k", at: Date.now(), amount: 100, fin: "consumed" };
    db.users[bob.id].tc = 100; db.users[bob.id].tcHold = { gone1: 300, gone2: 50 }; db.users[bob.id].tcOwe = 1000; db.users[bob.id].tcOweK = ["gone1"];   // (Bob: a match a restart ended; the first of the two holds was there when his pack was refunded)
    fs.writeFileSync(file, JSON.stringify(db)); fake.voidOrder(T(110), 1);
    srv = spawn("node", [SRV], { env, stdio: "ignore" }); await up(P2); await sleep(1300);
    w = await bal(bob); ok(w.tc === 150 && w.hold === 0 && w.owe === 700, "a restart gives the held coins back: the 300 of the refunded pack go to the debt, the other 50 are Bob's", [w.tc, w.hold, w.owe]);
    w = await bal(dan); ok(w.tc === 0 && w.owe === 1500, "Dan had spent 1 500 of the refunded 2 000: the 500 left go, 1 500 are owed", [w.tc, w.owe]);
    const ad = await A(dan, "/api/tc/ad", {}); w = await bal(dan); ok(ad.s === 200 && w.tc === 1 && w.owe === 1500, "a coin earned by a video is his own", [ad, w.tc, w.owe]);
    const v = await buy(dan, "tc_2k", T(111)); w = await bal(dan);
    ok(v.s === 200 && v.j.owe === 1500 && w.tc === 501 && w.owe === 0 && w.log.slice(-2).map(x => x.k + x.d).join() === "buy2000,back-1500", "the next pack pays the debt first: 2 000 bought, 1 500 taken, the app is told", [v.j, w.tc, w.owe, w.log.slice(-2)]);
    const v2 = await A(dan, "/api/play/verify", { sku: "tc_2k", token: T(111) }); w = await bal(dan); ok(v2.j.again === true && w.tc === 501, "...once", [v2.j, w.tc]);
    await back(T(111)); w = await bal(dan); ok(w.tc === 0 && w.owe === 1499, "that pack refunded as well: 501 go, 1 499 are owed (exactly what he used of 4 000 refunded coins)", [w.tc, w.owe]);
    ok(srv.exitCode === null, "the server is still running");
  } finally { for (const s of sockets) try { s.close(); } catch (e) {} await kill(srv); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); }
}

(async () => {
  const fake = await startFakePlay(GP), base = { ...process.env, PLAY_API_BASE: `http://localhost:${GP}`, PLAY_OAUTH_URL: `http://localhost:${GP}/token`, PLAY_PACKAGE: PKG, PLAY_SERVICE_ACCOUNT: Buffer.from(fake.saJson).toString("base64") }; delete base.PLAY_VOID_MS;
  const r = await Promise.allSettled([database(fake, base), coins(fake, base)]); for (const x of r) if (x.status === "rejected") { fail++; console.log("ERROR", x.reason && x.reason.stack || x.reason); }
  fake.close(); console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
