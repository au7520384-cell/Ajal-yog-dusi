// A server that is still READING the database must not write to it (Jan 1, 2027: the live players' table was emptied).
// `db` is empty until the read is over, while storage.js already knows the rows it has read: a save at that moment deleted them all. The channel job (20 s after the start) and a SIGTERM could both
// cause one. The real server is started on fake_pg.js with a slow last table. SERVER_JS=<path> tests another server.js (the old one fails here).
const {spawn} = require("child_process"), fs = require("fs"), path = require("path"), os = require("os");
const SERVER = process.env.SERVER_JS || path.join(__dirname, "server.js"), DIR = fs.mkdtempSync(path.join(os.tmpdir(), "b8slow-"));
let pass = 0, fail = 0; const ok = (c, what, extra) => { if (c) pass++; else { fail++; console.log("FAIL:", what, extra === undefined ? "" : JSON.stringify(extra)); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
function start(name, env, port) {
  const log = path.join(DIR, name + ".log"); let out = "";
  const p = spawn(process.execPath, ["-r", path.join(__dirname, "fake_pg.js"), SERVER], {env: {PATH: process.env.PATH, HOME: process.env.HOME, DATABASE_URL: "postgres://fake/db", PORT: String(port), FAKE_PG_LOG: log, FAKE_PG_SEED: "3000", ...env}});
  p.stdout.on("data", d => out += d); p.stderr.on("data", d => out += d);
  const done = new Promise(r => p.on("exit", r));
  return {p, done, out: () => out, log: () => fs.existsSync(log) ? fs.readFileSync(log, "utf8") : ""};
}
const health = async port => { try { return await (await fetch(`http://127.0.0.1:${port}/api/health`)).json(); } catch (e) { return null; } };
(async () => {
  // 1. the channel job runs while the last table is still being read
  const chan = {CHANNEL_AUTOPOST: "1", TELEGRAM_BOT_TOKEN: "1:test", TG_API_BASE: "http://127.0.0.1:9", CHAN_FIRST_MS: "300", FAKE_PG_SLOW_READ_MS: "3000"};
  const a = start("channel", chan, 18311); await wait(6000);
  const h = await health(18311);
  ok(h && h.players === 3000, "the server starts with its 3000 players", h && h.players);
  ok(!/^DELETE /m.test(a.log()), "nothing is deleted while the database is being read", a.log().split("\n").filter(l => /^DELETE/.test(l)));
  a.p.kill("SIGTERM"); await a.done;
  // 2. stopped (SIGTERM) while it is still reading
  const b = start("sigterm", {FAKE_PG_SLOW_READ_MS: "5000"}, 18312); await wait(2000);
  ok(/^SELECT users/m.test(b.log()), "the players were already read when the server is stopped");
  b.p.kill("SIGTERM"); await Promise.race([b.done, wait(8000)]);
  ok(!/^DELETE /m.test(b.log()), "a server stopped during its start deletes nothing", b.log().split("\n").filter(l => /^DELETE/.test(l)));
  b.p.kill("SIGKILL");
  // 3. the storage itself: no save before the read is over, and never many players at once
  if (!process.env.SERVER_JS) {
    process.env.FAKE_PG_SEED = "3000"; const fake = require("./fake_pg.js"), createStore = require("./storage.js"), s = createStore({databaseUrl: "postgres://fake/db"});
    const empty = {users: {}, codes: {}, purchases: {}, meta: {}, clubs: {}, dms: {}, p2p: {}, replays: {}};
    let threw = false; await s.save(empty).catch(() => { threw = true; });
    ok(threw && fake.tables.users.size === 3000, "a save before the database is read is refused", [threw, fake.tables.users.size]);
    const db = await s.load();
    delete db.users.u000000; await s.save(db);
    ok(fake.tables.users.size === 2999, "one deleted account is deleted", fake.tables.users.size);
    const errs = [], was = console.error; console.error = (...x) => errs.push(x.join(" "));
    await s.save(empty); console.error = was;
    ok(fake.tables.users.size === 2999, "2999 players are never deleted in one batch", fake.tables.users.size);
    ok(errs.some(e => /REFUSED to delete 2999 rows of users/.test(e)), "...and the log says so", errs);
  }
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
