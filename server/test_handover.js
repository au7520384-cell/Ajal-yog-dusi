#!/usr/bin/env node
// A deploy loses nothing:  node server/test_handover.js   (~45 s; SERVER_JS=<another server.js of this folder> runs an older server against it; OLD_SERVER_JS=<full path of server.js> is the old copy of part 3)
// Render starts the new copy of the server next to the old one and stops the old one a minute later. The old one keeps up to 15 minutes of changes in memory, so the new one read a database without them
// (Jan 1: 25 822 players before a deploy, 25 821 after it). server/handover.js, storage.js (pull), server.js ("a deploy").
//  (1) merge(): what both copies changed in one player, club, message list; table coins held by a match that is still running on the old copy are never there twice.
//  (2) two real servers and a real Postgres (the one installed here; without it this part is skipped): the new copy knows everybody before it opens; what still happens on the old one arrives within
//      seconds; a purchase, a deleted account, both changed at once; an account the new copy cannot know yet is told "try again" (503), never "unknown" (401).
//  (3) the old copy is a version without the handover; nobody answers at all (a cold start).
const { spawn, spawnSync } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os"), net = require("net"), http = require("http"), crypto = require("crypto");
const H = require("./handover"), startFakePlay = require("./fake_play"), SRV = path.join(__dirname, process.env.SERVER_JS || "server.js");
const sleep = ms => new Promise(r => setTimeout(r, ms)), PG = 8761, GP = 8762, PKG = "com.royalbilliard8.app", J = o => JSON.parse(JSON.stringify(o));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };

function unit() {
  const user = (base, mine, theirs) => H.merge("users", "u", base, mine, theirs, 12), log = (...d) => d.map(([at, n]) => ({ at, d: n, k: n > 0 ? "win" : "lose", g: "ludo" }));
  const B = { id: "u", name: "Ann", avatar: 1, level: 3, won: 100, xp: 5, week: "2026-12-28", weekWon: 50, tc: 100, tcLog: log([1, 5]), friends: ["f1"], grants: [{ at: 1, coins: 5 }], lastSeen: 1 };
  let m = J(B); const same = m; user(B, m, { ...J(B), name: "Anna", tc: 108, tcLog: log([1, 5], [2, 8]), friends: ["f1", "f2"], lastSeen: 9 });
  ok(m === same && m.name === "Anna" && m.tc === 108 && m.tcLog.length === 2 && m.friends.length === 2 && m.lastSeen === 9, "only the old copy changed the player: its state is taken over, in the same object", m);
  m = { ...J(B), name: "New", avatar: 7, tc: 90, tcLog: log([1, 5], [3, -10]), friends: ["f1", "f3"], won: 130, weekWon: 80 }; user(B, m, { ...J(B), name: "Old", tc: 108, tcLog: log([1, 5], [2, 8]), friends: ["f2"], won: 120, weekWon: 70, level: 4 });
  ok(m.name === "New" && m.avatar === 7 && m.tc === 98 && m.tcLog.map(x => x.d).join() === "5,8,-10" && m.friends.join() === "f3,f2" && m.won === 130 && m.weekWon === 100 && m.level === 4, "both changed him: +8 there and -10 here = 98 coins; the friend removed there is gone, both new ones are in; the phone's totals are not added up", m);
  m = { ...J(B), grants: [{ at: 1, coins: 5 }, { at: 5, gems: 100 }] }; user(B, m, { ...J(B), grants: [] }); ok(m.grants.length === 1 && m.grants[0].gems === 100, "a present the old copy has handed over is not handed over again, the new one waits", m.grants);
  // a match with 10 coins at stake is running on the old copy; the new one gave the stake back when it started
  const S = { ...J(B), tc: 90, tcHold: { k: 10 } }, back = () => ({ ...J(S), tc: 100, tcHold: {} }), end = (tc, mine = back(), base = S) => { user(base, mine, { ...J(S), tc, tcHold: {} }); return [mine.tc, Object.keys(mine.tcHold).length]; };
  ok(String(end(108)) === "108,0" && String(end(90)) === "90,0" && String(end(100)) === "100,0", "a stake held over there: won 108, lost 90, drawn 100", [end(108), end(90), end(100)]);
  m = back(); user(S, m, J(S)); ok(m.tc === 100 && !Object.keys(m.tcHold).length, "...still playing: the stake is not there twice", m);
  m = { ...J(B) }; user(B, m, { ...J(B), tc: 90, tcHold: { k: 10 } }); ok(m.tc === 100 && !Object.keys(m.tcHold || {}).length, "...the match began after the new copy had read the database: the same", m);
  m = { ...back(), tc: 0 }; ok(String(end(90, m)) === "0,0" && !m.tcOwe, "...the coins were spent here and lost there: never below zero, nothing is owed", m);
  const O = { ...J(B), tc: 0, tcHold: { k: 10 }, tcOwe: 10, tcOweK: ["k"] }, paid = () => { const x = { ...J(B), tc: 0, tcHold: {} }; return x; };
  m = paid(); user(O, m, { ...J(B), tc: 8, tcHold: {} }); ok(m.tc === 8 && !m.tcOwe, "coins of a refunded pack were taken by both copies: once is enough", [m.tc, m.tcOwe]);
  m = paid(); user(O, m, { ...J(O), tcHold: {} }); ok(m.tc === 0 && m.tcOwe === 10, "...taken here from a stake that was lost over there: still to be taken", [m.tc, m.tcOwe]);
  m = { ...J(B), save: { coins: 7 }, saveAt: 5 }; user(B, m, { ...J(B), save: { coins: 900 }, saveAt: 9 }); ok(m.save.coins === 900 && m.saveAt === 9, "the cloud save: the newer one, whole", m.save);
  m = { ...J(B), week: "2027-01-04", weekWon: 30 }; user(B, m, { ...J(B), weekWon: 70 }); ok(m.week === "2027-01-04" && m.weekWon === 30, "last week's wins are not added to this week's", m);
  const E = { ...J(B), elo: { ludo: { r: 1500, n: 3, w: 1, pk: 1510, at: 1e12 + 1, h: [[20000, 1500]] } } }; m = J(E); m.elo.ludo = { ...m.elo.ludo, r: 1512.3, n: 4, w: 2, pk: 1512.3, at: 1e12 + 5 }; const t = J(E); t.elo.ludo = { ...t.elo.ludo, r: 1490.1, n: 4, at: 1e12 + 3 }; user(E, m, t);
  ok(m.elo.ludo.r === 1502.4 && m.elo.ludo.n === 5 && m.elo.ludo.w === 2 && m.elo.ludo.pk === 1512.3 && m.elo.ludo.at === 1e12 + 5, "the rating: one match here, one there", m.elo.ludo);
  const dm = [{ from: "a", text: "1", at: 1 }], mine = [...J(dm), { from: "a", text: "3", at: 3 }], ref = mine; H.merge("dms", "a_b", dm, mine, [...J(dm), { from: "b", text: "2", at: 2 }], 12); ok(ref === mine && mine.map(x => x.text).join("") === "123", "messages written on both copies: all of them, in order", mine);
  const pay = { user: "u", sku: "gems_100", at: 1, amount: 99 }, p2 = { ...J(pay), fin: "consumed" }; H.merge("purchases", "p", undefined, p2, { ...J(pay), at: 2 }, 12); ok(p2.amount === 99 && p2.fin === "consumed", "a payment both copies saw is not added up", p2);
  const st = { week: "2026-12-28" }, s2 = { week: "2027-01-04", lastWeek: { top: [1] } }; H.merge("meta", "state", st, s2, { week: "2027-01-04", lastWeek: { top: [2] } }, 12); ok(s2.lastWeek.top[0] === 1, "the end of the week is not mixed", s2);
  const now = Date.now(), T = H.ticket("postgres://x", "0123456789abcdef", now);
  ok(H.readTicket("postgres://x", T, now) === "0123456789abcdef" && !H.readTicket("postgres://y", T, now) && !H.readTicket("postgres://x", T, now + 61e3) && !H.readTicket("postgres://x", T.replace("0123", "0124"), now) && !H.readTicket("", T, now) && !H.readTicket("postgres://x", undefined, now), "only a copy with the same database can ask, and only for a minute");
}

function postgres() {   // a real one, in a folder of its own -> {url, stop} or null
  const dirs = ["/usr/lib/postgresql", "/usr/local/pgsql/bin"], bin = [...(fs.existsSync(dirs[0]) ? fs.readdirSync(dirs[0]).sort().reverse().map(v => path.join(dirs[0], v, "bin")) : []), dirs[1]].find(d => fs.existsSync(path.join(d, "postgres"))); if (!bin) return null;
  const root = process.getuid && process.getuid() === 0, dir = fs.mkdtempSync(path.join(os.tmpdir(), "b8pg-")), pre = root ? ["runuser", "-u", "postgres", "--"] : []; if (root) { if (spawnSync("id", ["postgres"]).status !== 0) return null; spawnSync("chown", ["postgres", dir]); }
  const run = (...a) => { const c = [...pre, ...a]; return spawnSync(c[0], c.slice(1), { cwd: "/", encoding: "utf8" }); };
  const i = run(path.join(bin, "initdb"), "-D", path.join(dir, "d"), "-U", "postgres", "-A", "trust", "-N"); if (i.status !== 0) { console.log(i.stderr); return null; }
  const s = run(path.join(bin, "pg_ctl"), "-D", path.join(dir, "d"), "-w", "-l", path.join(dir, "log"), "-o", `-p ${PG} -c listen_addresses=127.0.0.1 -c unix_socket_directories=${dir} -c fsync=off`, "start"); if (s.status !== 0) { console.log(s.stdout, s.stderr); return null; }
  return { url: `postgres://postgres@127.0.0.1:${PG}/`, stop: () => { run(path.join(bin, "pg_ctl"), "-D", path.join(dir, "d"), "-m", "immediate", "-w", "stop"); fs.rmSync(dir, { recursive: true, force: true }); } };
}

let ipN = 1; const ip = () => `10.${(ipN >> 8) & 255}.${ipN++ & 255}.7`;   // (the limits per address are not what is tested)
const api = async (S, acct, p, body) => { const r = await fetch(`http://localhost:${S.port}${p}`, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", "x-forwarded-for": ip(), ...(acct ? { Authorization: `Bearer ${acct.id}:${acct.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const health = async S => (await api(S, null, "/api/health")).j, reg = async (S, name) => (await api(S, null, "/api/register", { name, avatar: 1 })).j, coin = (S, u) => api(S, u, "/api/tc/ad", {}), bal = async (S, u) => (await api(S, u, "/api/tc")).j.tc, sync = (S, u, name) => api(S, u, "/api/sync", { name, rf: 2 });
const until = async (f, ms = 8000) => { const t0 = Date.now(); for (;;) { const v = await f().catch(() => null); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
const ws = (S, u) => new Promise(res => { const w = new WebSocket(`ws://localhost:${S.port}/ws?id=${u.id}&token=${u.token}`); w.onclose = e => res(e.code); w.onerror = () => {}; setTimeout(() => { if (w.readyState === 1) { res(0); w.close(); } }, 400); });
const all = [];
async function start(port, env, file) {
  const S = { port, out: "", t0: Date.now() }, E = { ...process.env, PORT: String(port), DATA_DIR: os.tmpdir(), TC_AD_GAP_MS: "1", PLAY_VOID_FIRST_MS: "600000", HANDOVER_PULL_MS: "500", ...env }; for (const k of ["RENDER_EXTERNAL_URL", "SAVE_EVERY_MS", "TELEGRAM_BOT_TOKEN"]) if (!(env && k in env)) delete E[k];
  S.p = spawn("node", [file || SRV], { env: E, stdio: ["ignore", "pipe", "pipe"] }); all.push(S.p); for (const o of [S.p.stdout, S.p.stderr]) o.on("data", d => S.out += d);
  S.up = !!await until(async () => (await fetch(`http://localhost:${port}/api/health`)).ok, 20000); S.ms = Date.now() - S.t0;
  S.stop = sig => new Promise(r => { if (S.p.exitCode !== null || S.p.signalCode) return r(); S.p.once("exit", () => r()); S.p.kill(sig || "SIGTERM"); }); return S;
}
const rows = async url => { const { Client } = require("pg"), c = new Client({ connectionString: url }); await c.connect(); const out = {}; for (const t of ["users", "purchases", "meta"]) out[t] = Object.fromEntries((await c.query(`SELECT id, data FROM ${t}`)).rows.map(r => [r.id, r.data])); await c.end(); return out; };
const make = async (pg, name) => { const { Client } = require("pg"), c = new Client({ connectionString: pg.url + "postgres" }); await c.connect(); await c.query(`CREATE DATABASE ${name}`); await c.end(); return pg.url + name; };

async function deploy(pg, fake) {   // the old copy and the new one are both of this version
  const DATABASE_URL = await make(pg, "deploy"), env = { DATABASE_URL, ...fake.env }, old = await start(8763, { ...env, HANDOVER_MS: "60000" });
  const [ann, bob, cat, fay] = [await reg(old, "Ann"), await reg(old, "Bob"), await reg(old, "Cat"), await reg(old, "Fay")]; for (const u of [ann, bob, cat, fay]) await bal(old, u);
  ok(await until(async () => { const h = await health(old); return !h.db.pending && h.db.ageSec !== null; }), "the old copy has saved its first batch");
  await sleep(500); const dan = await reg(old, "Dan"); await coin(old, bob); ok((await health(old)).db.pending, "...and holds what came after it for up to 15 minutes");
  const now = await start(8764, { ...env, HANDOVER_URL: "http://localhost:8763", HANDOVER_MS: "120000" }), h = await health(now);
  ok(now.up && h.players === 5 && h.hand && h.hand.asked === "saved" && h.hand.looks > 0 && h.hand.err === "", "the new copy knows all 5 players from its first second", [h.players, h.hand, now.out.slice(-300)]);
  ok((await sync(now, dan, "Dan")).s === 200 && await bal(now, bob) === 13 && (await health(old)).hand.old, "...the one who signed up a moment ago, and the coin won a moment ago", [await bal(now, bob)]);
  // the old copy still has players
  const eve = await reg(old, "Eve"), e1 = await sync(now, eve, "Eve"), c1 = await ws(now, eve); ok(e1.s === 503 && c1 === 1013, "a player who signs up on the old copy now: \"try again\" here, not \"unknown\" (the game would throw the account away)", [e1, c1]);
  ok(await until(async () => (await sync(now, eve, "Eve")).s === 200, 6000), "...and a few seconds later he is known here");
  const c3 = await Promise.all([coin(old, cat), coin(now, cat)]); await sleep(30); c3.push(await coin(old, cat)); ok(await until(async () => await bal(now, cat) === 15, 6000), "three coins, two there and one here: all three count", [await bal(now, cat), c3]);
  await api(old, fay, "/api/account/delete", { confirm: "DELETE" }); ok(await until(async () => (await health(now)).players === 5, 6000), "an account deleted there is gone here too", await health(now));
  // a payment: asked on both copies; and the old one writes the same player again, over what the new one had written
  const tok = n => "tok" + n + "x".repeat(40), tag = crypto.createHash("sha256").update("rb8-play:" + bob.id).digest("hex").slice(0, 32); fake.order(tok(1), "gems_100", { account: tag }); fake.order(tok(2), "gems_250", { account: tag });
  const v1 = await api(old, bob, "/api/play/verify", { sku: "gems_100", token: tok(1) }), v2 = await api(now, bob, "/api/play/verify", { sku: "gems_100", token: tok(1) }), v3 = await api(now, bob, "/api/play/verify", { sku: "gems_250", token: tok(2) });
  await coin(old, bob); let d = null; await until(async () => { d = await rows(DATABASE_URL); return d.users[bob.id].tc === 14 && (d.users[bob.id].grants || []).length === 2; }, 6000);
  const g = (d.users[bob.id].grants || []).map(x => x.gems).sort();
  ok([v1, v2, v3].every(v => v.s === 200) && g.join() === "100,250" && d.users[bob.id].tc === 14 && Object.keys(d.purchases).length === 2, "one payment asked on both copies is paid once; another one made here is not written over by the old copy", [v1, v2, v3, g, d.users[bob.id].tc]);
  // the old copy is stopped, in the middle of things
  const gus = await reg(old, "Gus"); await coin(old, dan); await old.stop(); const hb = await until(async () => { const x = await health(now); return x.hand.bye && !x.hand.open && x; }, 6000), gs = await sync(now, gus, "Gus");
  ok(hb && hb.players === 6 && gs.s === 200 && await bal(now, dan) === 13, "the old copy is stopped: what came in its last second is here, and the new one stops looking", [hb && hb.hand, gs.s]);
  const ghost = await sync(now, { id: "0123456789abcdef", token: "x" }, "G"), cg = await ws(now, { id: "0123456789abcdef", token: "x" }); ok(ghost.s === 401 && cg === 4001, "from then on an unknown account is unknown again", [ghost.s, cg]);
  await now.stop("SIGTERM"); d = await rows(DATABASE_URL); ok(Object.keys(d.users).length === 6 && !d.users[fay.id] && d.users[cat.id].tc === 15 && d.users[dan.id].tc === 13 && d.users[bob.id].tc === 14, "the database at the end: 6 players, the right coins", Object.values(d.users).map(u => [u.name, u.tc]));
  ok(!/Error|save failed/.test(old.out + now.out), "no error in either log", (old.out + now.out).split("\n").filter(l => /Error|failed/.test(l)).slice(0, 4));
}

async function older(pg) {   // the old copy does not know the handover (the first deploy with it): it writes only when it is stopped. (HANDOVER_MS 1: it does not look for newer copies either)
  const DATABASE_URL = await make(pg, "older"), no = http.createServer((q, r) => { r.writeHead(404); r.end("{}"); }).listen(8765), old = await start(8766, { DATABASE_URL, HANDOVER_MS: "1" }, process.env.OLD_SERVER_JS);
  try {
    const ann = await reg(old, "Ann"), bob = await reg(old, "Bob"); await bal(old, ann); await until(async () => !(await health(old)).db.pending); await sleep(300); const hal = await reg(old, "Hal"); await coin(old, ann);
    const now = await start(8767, { DATABASE_URL, HANDOVER_URL: "http://localhost:8765", HANDOVER_MS: "60000" }), h = await health(now), s0 = await sync(now, hal, "Hal");
    ok(now.up && h.hand.asked === "no" && h.players === 2 && s0.s === 503, "an old copy without the handover: the new one starts, and the player it cannot know is told \"try again\"", [h.hand, h.players, s0.s]);
    await coin(now, ann); await until(async () => !(await health(now)).db.pending); await old.stop();   // (the old copy writes Ann as IT knows her over what the new one has saved)
    ok(await until(async () => (await sync(now, hal, "Hal")).s === 200, 8000) && await until(async () => await bal(now, ann) === 14, 4000), "...the old one writes when it is stopped: he is known, and both coins count", [await bal(now, ann)]);
    await until(async () => !(await health(now)).db.pending); await sleep(300); await now.stop("SIGKILL"); const d = await rows(DATABASE_URL); ok(d.users[ann.id].tc === 14 && d.users[hal.id] && d.users[bob.id], "...in the database too, at once", [d.users[ann.id].tc]);
  } finally { no.close(); }
}

async function twice(pg) {   // two deploys within minutes, and the question does not get through: the older copy is itself still looking for ITS predecessor
  const DATABASE_URL = await make(pg, "twice"), a = await start(8770, { DATABASE_URL, HANDOVER_MS: "60000" }), ann = await reg(a, "Ann"); await bal(a, ann); await until(async () => !(await health(a)).db.pending); await sleep(300); await coin(a, ann);
  const b = await start(8771, { DATABASE_URL, HANDOVER_URL: "http://localhost:1", HANDOVER_MS: "60000" }); await coin(b, ann); ok(await until(async () => (await health(a)).hand.old, 6000), "two deploys in a row: the older copy sees that there is a newer one", (await health(a)).hand);
  await until(async () => await bal(b, ann) === 14); await coin(a, ann); ok(await until(async () => await bal(b, ann) === 15, 6000), "...and nothing is counted twice", [await bal(a, ann), await bal(b, ann)]); await sleep(2500); ok(await bal(b, ann) === 15, "...later neither", await bal(b, ann));
  await a.stop(); await b.stop(); ok((await rows(DATABASE_URL)).users[ann.id].tc === 15, "...in the database too");
}

async function cold(pg) {   // nobody answers
  const DATABASE_URL = await make(pg, "cold"), open = new Set(), deaf = net.createServer(c => { open.add(c); c.on("error", () => {}); }).listen(8768), S = await start(8769, { DATABASE_URL, HANDOVER_URL: "http://localhost:8768", HANDOVER_MS: "3000" }), h = await health(S);
  ok(S.up && S.ms < 6500 && h.hand.asked === "nobody", "nobody answers (a cold start): the server opens all the same, in a few seconds", [S.ms, h.hand]);
  const bad = await fetch("http://localhost:8769/api/handover", { method: "POST", headers: { "x-handover": H.ticket("postgres://another", "0123456789abcdef") } }); ok(bad.status === 403 && !(await health(S)).hand.old, "a stranger cannot ask for a handover", bad.status);
  ok(await until(async () => !(await health(S)).hand.open, 6000), "...and after a while it stops looking for an old copy"); for (const c of open) c.destroy(); deaf.close(); await S.stop("SIGKILL");
}

(async () => {
  unit();
  const pg = postgres(); if (!pg) { console.log("no Postgres here: the part with two servers is skipped"); console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0); }
  let fake = null;
  try {
    fake = await startFakePlay(GP); fake.env = { PLAY_API_BASE: `http://localhost:${GP}`, PLAY_OAUTH_URL: `http://localhost:${GP}/token`, PLAY_PACKAGE: PKG, PLAY_SERVICE_ACCOUNT: Buffer.from(fake.saJson).toString("base64") };
    const r = await Promise.allSettled([deploy(pg, fake), older(pg), twice(pg), cold(pg)]); for (const x of r) if (x.status === "rejected") ok(false, "a part stopped: " + (x.reason && x.reason.stack || x.reason));
  } catch (e) { ok(false, e.stack); }
  for (const p of all) try { p.kill("SIGKILL"); } catch (e) {} await sleep(200); pg.stop(); console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
