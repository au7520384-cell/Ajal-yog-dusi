#!/usr/bin/env node
// Do two phones of an online match reckon the hits alike, whatever their versions?  node tools/test_pv_sync.js [new|old]   (about 40 s for each of the two; without an argument both, one after the other)
// Dec 24: hits are reckoned exactly (G.pv 2, see ballHits in index.html), older versions know only the old way (1). new = both phones have this version; old = the second phone runs Android 1.7.8 (commit 8f51161, taken out of git; without that
// commit in this clone: this page with the new reckoning cut out). After every shot the phone that WATCHED compares the balls of its own simulation with the shooter's: they must lie in the same place (< 0.5 u), so nothing jumps.
const { chromium } = require("playwright"), { spawn, execFileSync } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), OLD = process.env.OLD_COMMIT || "8f51161", SHOTS = +process.env.SHOTS || 6;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; if (process.env.VERBOSE) console.log("ok  ", m, x !== undefined ? JSON.stringify(x).slice(0, 300) : ""); } else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 500) : ""); } };
async function run(kind, P) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8pv-")), base = `http://localhost:${P}`, errs = []; let oldPage = null;
  if (kind === "old") { oldPage = path.join(tmp, "old.html"); let how = "Android 1.7.8";
    try { fs.writeFileSync(oldPage, execFileSync("git", ["-C", ROOT, "show", OLD + ":index.html"], { maxBuffer: 1 << 28 })); }
    catch (e) { how = "this page without the new reckoning"; fs.writeFileSync(oldPage, fs.readFileSync(path.join(ROOT, "index.html"), "utf8").replace('Net.on("place", m =>', 'Net.on("place_", m =>').replace("function physOf(G) {", "function physOf(G) { return 1;").replace("remote.pv === 2 ? 2 : 1", "1").replace(/, pv: (2|G\.pv)\}/g, "}")); }
    console.log("the other phone:", how); }
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch({ args: ["--disable-features=LocalNetworkAccessChecks,LocalNetworkAccessChecksWebSockets"] });   // (a page handed over by route() may otherwise not open a socket to localhost)
  try {
    const mk = async (name, file) => {
      const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, locale: "en-US", serviceWorkers: "block" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 160)));
      if (file) await p.route(u => u.pathname === "/", r => r.fulfill({ path: file, contentType: "text/html" }));
      await p.addInitScript(n => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 5000000 })); }, name);
      await p.goto(base + "/", { waitUntil: "commit" }); await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(800);
      const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(400);
      await p.evaluate(() => { window.__d = []; const o = applyState; applyState = m => { try { const G = game; window.__d.push({ d: Math.max(...G.balls.map((b, i) => (b.out === !!m.balls[i][2] ? (b.out ? 0 : 1) : 1000) * Math.hypot(b.x - m.balls[i][0], b.y - m.balls[i][1]))), pv: G.pv }); } catch (e) {} return o(m); }; });
      return p; };
    const [A, B] = [await mk("Host"), await mk("Guest", oldPage)];
    ok(await A.evaluate(() => typeof physOf === "function"), "the first phone has the new reckoning"); if (oldPage) ok(await B.evaluate(() => typeof physOf !== "function" || physOf({}) === 1), "the second one does not know it");
    await A.evaluate(() => lobbyCreate(CITIES[0].id, [])); await A.waitForFunction(() => LB && !LB.pending && LB.code, null, { timeout: 60000 });
    const code = await A.evaluate(() => LB.code); await B.evaluate(c => lobbyJoin(c), code); await A.waitForFunction(() => LB && LB.players.length === 2, null, { timeout: 30000 });
    await A.evaluate(() => Net.send({ t: "start" }));
    await Promise.all([A, B].map(p => p.waitForFunction(() => { const G = typeof game !== "undefined" ? game : null; return G && G.net && !G.over && mode === "game" && !introOn(G); }, null, { timeout: 90000 }))); await sleep(1200);
    if (!oldPage) ok((await Promise.all([A, B].map(p => p.evaluate(() => game.net.pv)))).join() === "2,2", "both phones know of each other that they reckon exactly, before the first shot");
    const log = [];
    for (let s = 0; s < SHOTS; s++) {
      let who = null; for (let i = 0; i < 80 && !who; i++) { const [a, c] = await Promise.all([A, B].map(p => p.evaluate(() => ({ ctl: !game.over && canControl() && !game.moving && !game.strike, cur: game.cur })))); if (a.ctl && a.cur === 0) who = [A, B, "new"]; else if (c.ctl && c.cur === 0) who = [B, A, oldPage ? "1.7.8" : "new"]; else await sleep(150); }
      if (!who) { ok(false, "somebody has the turn", s); break; }
      const [me, other, nm] = who; await other.evaluate(() => { window.__d.length = 0; });
      // a hard, thin shot at the nearest ball that can be reached
      const sent = await me.evaluate(s => { const G = game, c = G.balls[0]; if (G.ballInHand && !G.isBreak) { const f = freeSpot(300, 250); c.x = f.x; c.y = f.y; } const t = G.isBreak ? G.balls[1] : (legalTargets(0).filter(t => segClear(G.balls, c.x, c.y, t.x, t.y, [0, t.n])).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0] || legalTargets(0)[0]), d = Math.hypot(t.x - c.x, t.y - c.y); G.angle = Math.atan2(t.y - c.y, t.x - c.x) + (G.isBreak ? 0 : (s % 2 ? 1 : -1) * Math.asin(Math.min(.9, 1.2 * R / d))); const brk = !!G.isBreak; requestShot(G.isBreak ? 1 : .95); for (let i = 0; i < 1500 && (G.strike || G.moving); i++) update(); return { brk, pv: G.pv }; }, s);
      await other.waitForFunction(() => window.__d.length > 0, null, { timeout: 40000 }).catch(() => {});
      const got = await other.evaluate(() => window.__d.slice().pop()); log.push({ by: nm, brk: sent.brk, pv: [sent.pv, got && got.pv], off: got ? +got.d.toFixed(3) : "?" }); await sleep(500);
      if (await me.evaluate(() => game.over)) break;
    }
    console.log(kind + ":", log.map(l => `${l.brk ? "break" : "shot"} by ${l.by} (reckoning ${l.pv.map(x => x === undefined ? "-" : x).join("/")}): ${l.off} u`).join(", "));
    ok(log.length >= Math.min(4, SHOTS), "several shots were played", log.length); ok(log.every(l => typeof l.off === "number" && l.off < .5), "after every shot both phones have the balls in the same places", log);
    if (oldPage) ok(log.every(l => l.pv.every(x => x === undefined || x === 1)) && log.some(l => l.by === "new" && !l.brk), "with an older version every shot is played the old way", log);
    else ok(log.filter(l => !l.brk).every(l => l.pv.join() === "2,2") && log.filter(l => l.brk).every(l => l.pv.join() === "1,1"), "two new versions play every shot but the break exactly", log);
    ok(errs.length === 0, "no page errors", errs.slice(0, 3));
  } finally { await b.close(); srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} }
}
(async () => { const k = process.argv[2]; for (const [i, x] of (k ? [k] : ["new", "old"]).entries()) await run(x, 8640 + (x === "old" ? 1 : 0) + i * 2); console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0); })().catch(e => { console.error(e); process.exit(1); });
