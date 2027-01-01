// The stop signal reaches the server:  node server/test_start_signal.js   (~10 s)
// Render stops a copy of the server with SIGTERM, and `npm start` runs it through a shell. A shell that stays in between keeps the signal to itself: the server then never writes
// its last changes down and never says good-bye to the new copy (the live server showed "hand": {"bye": false} after a deploy). So "start" must be `exec node server.js`.
const {spawn} = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const PORT = +process.env.TEST_PORT || 8923, dir = fs.mkdtempSync(path.join(os.tmpdir(), "sig-"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const up = () => new Promise(r => { const q = http.get(`http://127.0.0.1:${PORT}/api/health`, s => { s.resume(); r(s.statusCode === 200); }); q.on("error", () => r(false)); q.setTimeout(1000, () => { q.destroy(); r(false); }); });
(async () => {
  let pass = 0, fail = 0, log = "";
  const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "ok   " : "FAIL ") + m); };
  const env = {...process.env, PORT: String(PORT), DATA_DIR: dir, DATABASE_URL: "", TELEGRAM_BOT_TOKEN: "", BOT_TOKEN: ""};
  const p = spawn("npm", ["start"], {cwd: __dirname, env, detached: true, stdio: ["ignore", "pipe", "pipe"]});   // (detached: its own process group, so that whatever is left can be stopped at the end)
  p.stdout.on("data", d => log += d); p.stderr.on("data", d => log += d);
  let on = false; for (let i = 0; i < 100 && !on; i++) { await sleep(200); on = await up(); }
  ok(on, "the server started with npm start");
  p.kill("SIGTERM");   // only the process Render knows: npm
  let off = false; for (let i = 0; i < 50 && !off; i++) { await sleep(200); off = !(await up()); }
  ok(off, "after SIGTERM to npm the server itself has stopped");
  try { process.kill(-p.pid, "SIGKILL"); } catch (e) {}   // (nothing left behind)
  fs.rmSync(dir, {recursive: true, force: true});
  if (fail) console.log(log.slice(-1500));
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
