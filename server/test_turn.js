#!/usr/bin/env node
// The voice relay's login:  node server/test_turn.js   (~10 s; a stand-in for Cloudflare's TURN API, nothing real is asked)
// Cloudflare gives a login that ends by itself; the key (TURN_KEY_ID / TURN_KEY_API_TOKEN) stays on the server. When Cloudflare does not answer, the phones get the relay of TURN_URLS (Metered), as before.
const { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os"), http = require("http");
const sleep = ms => new Promise(r => setTimeout(r, ms)), CF = 8691, KEY = "keyid123", TOKEN = "secret-api-token-xyz";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
const cf = { mode: "ok", n: 0, last: null };
const api = http.createServer((q, s) => { let b = ""; q.on("data", d => b += d); q.on("end", () => {
  cf.n++; cf.last = { m: q.method, url: q.url, auth: q.headers.authorization, body: b }; if (cf.mode === "hang") return;
  if (cf.mode !== "ok") { s.writeHead(+cf.mode); return s.end("{}"); }
  s.writeHead(201, { "Content-Type": "application/json" }); s.end(JSON.stringify({ iceServers: [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:53"] }, { urls: ["turn:turn.cloudflare.com:3478?transport=udp", "turn:turn.cloudflare.com:53?transport=udp", "turn:turn.cloudflare.com:80?transport=tcp", "turns:turn.cloudflare.com:443?transport=tcp"], username: "user" + cf.n, credential: "cred" + cf.n }] }));
}); });
const servers = [], tmps = [];
async function start(port, extra) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8tn-")), env = { ...process.env, PORT: String(port), DATA_DIR: tmp, TURN_API_BASE: `http://localhost:${CF}`, ...extra }, s = { log: "" }; tmps.push(tmp);
  for (const k of ["TURN_KEY_ID", "TURN_KEY_API_TOKEN", "TURN_URLS", "TURN_USER", "TURN_PASS"]) if (!(k in extra)) delete env[k];
  s.p = spawn("node", [path.join(__dirname, "server.js")], { env, stdio: ["ignore", "pipe", "pipe"] }); servers.push(s.p); for (const o of [s.p.stdout, s.p.stderr]) o.on("data", d => s.log += d);
  s.get = async p => { const t = Date.now(), r = await fetch(`http://localhost:${port}${p}`, { headers: s.u ? { Authorization: `Bearer ${s.u.id}:${s.u.token}` } : {} }), raw = await r.text(); return { s: r.status, raw, j: JSON.parse(raw), ms: Date.now() - t }; };
  for (let i = 0; i < 60; i++) { try { if ((await s.get("/api/health")).s === 200) break; } catch (e) {} await sleep(150); }
  s.u = await (await fetch(`http://localhost:${port}/api/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "T", avatar: 1 }) })).json(); return s;
}
const METERED = { TURN_URLS: "turn:relay.example:80, turns:relay.example:443", TURN_USER: "mu", TURN_PASS: "mp" }, CLOUD = { TURN_KEY_ID: KEY, TURN_KEY_API_TOKEN: TOKEN };
const kinds = j => j.iceServers.map(x => /stun/.test([].concat(x.urls)[0]) ? "stun" : /cloudflare/.test([].concat(x.urls)[0]) ? "cf" : "metered").join();
(async () => {
  await new Promise(r => api.listen(CF, r));
  try {
    // ---- not set up: as before
    const a = await start(8692, METERED), i0 = await a.get("/api/ice"), h0 = await a.get("/api/health");
    ok(kinds(i0.j) === "stun,metered" && i0.j.iceServers[1].username === "mu" && i0.j.iceServers[1].urls.length === 2 && h0.j.turnCf === "off" && h0.j.turn === true && cf.n === 0, "no Cloudflare key: the relay of TURN_URLS, Cloudflare is not asked", [i0.j, h0.j.turnCf, cf.n]);
    const nobody = await fetch("http://localhost:8692/api/ice"); ok(nobody.status === 401, "a relay login is given to players only, as before", nobody.status);
    // ---- set up
    const b = await start(8693, { ...METERED, ...CLOUD, TURN_FRESH_MS: "1500" }); await sleep(200);
    ok(cf.n === 1 && cf.last.m === "POST" && cf.last.url === `/v1/turn/keys/${KEY}/credentials/generate-ice-servers` && cf.last.auth === "Bearer " + TOKEN && JSON.parse(cf.last.body).ttl === 172800, "asked once at the start, the way Cloudflare's documentation says", [cf.n, cf.last && cf.last.url, cf.last && cf.last.body]);
    const i1 = await b.get("/api/ice"), t = i1.j.iceServers[1]; ok(kinds(i1.j) === "stun,cf" && t.username === "user1" && t.credential === "cred1" && t.urls.length === 3 && !t.urls.some(u => /:53/.test(u)), "the phones get Cloudflare's relay (without port 53, which browsers refuse)", i1.j);
    const i2 = await b.get("/api/ice?all=1"); ok(kinds(i2.j) === "stun,cf,metered", "a phone whose call failed gets both relays", kinds(i2.j));
    const h1 = await b.get("/api/health"); ok(h1.j.turnCf === "ok", "/api/health says that Cloudflare works", h1.j.turnCf);
    await sleep(1500); const n0 = cf.n, many = await Promise.all(Array.from({ length: 20 }, () => b.get("/api/ice"))); await sleep(250);
    ok(many.every(x => kinds(x.j) === "stun,cf" && x.ms < 800) && cf.n === n0 + 1 && (await b.get("/api/ice")).j.iceServers[1].username === "user" + cf.n, "an old login is changed for a new one: 20 phones at once, Cloudflare is asked once, nobody waits", [cf.n - n0, many.map(x => x.ms)]);
    // ---- Cloudflare stops answering: the login it gave is still good
    cf.mode = "500"; await sleep(1500); const n1 = cf.n; await b.get("/api/ice"); await sleep(200); const i3 = await b.get("/api/ice"); await b.get("/api/ice");
    ok(kinds(i3.j) === "stun,cf" && cf.n === n1 + 1, "Cloudflare has an error: the login it gave before is used, and it is not asked again at once", [kinds(i3.j), cf.n - n1]);
    // ---- wrong key; no answer at all
    cf.mode = "401"; const c = await start(8694, { ...METERED, ...CLOUD }), i4 = await c.get("/api/ice"), h4 = await c.get("/api/health");
    ok(kinds(i4.j) === "stun,metered" && h4.j.turnCf === "HTTP 401" && /check TURN_KEY_ID and TURN_KEY_API_TOKEN/.test(c.log), "a wrong key: the relay of TURN_URLS, and the log and /api/health say why", [kinds(i4.j), h4.j.turnCf, c.log.slice(-200)]);
    cf.mode = "hang"; const d = await start(8695, { ...METERED, ...CLOUD }), i5 = await d.get("/api/ice"), i6 = await d.get("/api/ice");
    ok(kinds(i5.j) === "stun,metered" && i5.ms < 5000 && i6.ms < 200, "Cloudflare does not answer: at most 4 seconds, then the relay of TURN_URLS; the next phone does not wait", [i5.ms, i6.ms]);
    const all = [i1, i2, h1, i4, h4, i5].map(x => x.raw).join("") + b.log + c.log + d.log; ok(!all.includes(TOKEN) && !all.includes(KEY), "the key is in no answer and in no log line");
  } finally { for (const s of servers) s.kill("SIGKILL"); await sleep(200); for (const x of tmps) fs.rmSync(x, { recursive: true, force: true, maxRetries: 5 }); api.closeAllConnections(); api.close(); }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
