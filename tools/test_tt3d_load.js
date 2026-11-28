#!/usr/bin/env node
// How the 3D table tennis LOADS:  node tools/test_tt3d_load.js   (B8_ROOT=<repo copy>; about 2 minutes: one browser with SOFTWARE WebGL, a test server that can be slow, hang or fail)
// The owner (Nov 28, a screenshot of the FLAT table): "as soon as I enter the tennis it comes in like this, after 2 minutes it gets better".  What it was: the 3D files (1.5 MB) were fetched one after the other when
// the table tennis list opened, with no retry (one failed fetch = the flat picture until the app is reloaded), no timeout, the service worker asked the network first at every entry, and the match started on the
// flat picture at once.  What is checked (pro_gy_tt3d.js, sw.js):
//  - the four files are fetched TOGETHER, at a version address (tt3d/<file>?v=1), and as soon as the mini-games screen opens (not only when the list opens)
//  - a slow connection: the match WAITS behind a loading card with a bar and a percent (the game does not run: its clock stands, nobody can lose a point), the 3D appears, the card goes, the serve banner comes, the game runs
//  - a connection that never answers: after 8 s the match starts on the flat picture, a small badge says that the 3D is coming
//  - a failed fetch is tried again (3 times in a round), after a failed round the next entry tries again (3 rounds in all, then never again in this page), a missing GPU is never retried
//  - the service worker keeps the files for good (cache-first): a second visit with the network cut off still has the 3D
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
(async () => {
  const ctl = { mode: "ok", rate: 16384, tick: 100, fails: {}, log: [] };   // mode: ok | slow (rate bytes every tick ms per file) | hang | 500 | 404 | 503 ; fails[file] = how many times to answer 500 first
  const srv = http.createServer((req, res) => {
    const [pth, q] = req.url.split("?"), u = decodeURIComponent(pth), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    const type = f.endsWith(".html") ? "text/html" : f.endsWith(".js") ? "text/javascript" : f.endsWith(".glb") ? "model/gltf-binary" : "application/octet-stream";
    if (/^\/tt3d\//.test(u)) {
      const name = path.basename(u); ctl.log.push({ name, q: q || "", mode: ctl.mode });
      if (ctl.mode === "hang") return;   // (never answers)
      if (ctl.mode === "500" || ctl.mode === "404" || ctl.mode === "503") { res.writeHead(+ctl.mode); return res.end("no"); }
      if (ctl.fails[name] > 0) { ctl.fails[name]--; res.writeHead(500); return res.end("once"); }
      if (ctl.mode === "slow") { const buf = fs.readFileSync(f); res.writeHead(200, { "Content-Type": type, "Content-Length": buf.length }); let o = 0; const t = setInterval(() => { if (res.destroyed || res.writableEnded) return clearInterval(t); res.write(buf.subarray(o, o + ctl.rate)); o += ctl.rate; if (o >= buf.length) { clearInterval(t); res.end(); } }, ctl.tick); res.on("close", () => clearInterval(t)); return; }
    }
    res.writeHead(200, { "Content-Type": type }); fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch({ args: GL }), errs = [];
  const page = async (opt = {}) => {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", hasTouch: true, isMobile: true, serviceWorkers: opt.sw ? "allow" : "block" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
    await p.addInitScript(o => { window.__WZ_OFF = true; window.__TB3_FAST = true; if (!o.nogl) window.__TB3_FORCE = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" })); }, opt);
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
    await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.toast = () => {}; const st = document.createElement("style"); st.textContent = "#modal,#toasts,#lobbyChip{display:none!important}"; document.head.appendChild(st); });
    await sleep(800); return { p, ctx };
  };
  const sel = p => p.evaluate(() => { const e = document.getElementById("tbLoad"); return { st: TB3.st, pct: TB3.pct, now: tb3Pct(), hold: !!TBT.hold, t: +TBT.t.toFixed(2), card: !!e && e.classList.contains("on"), small: !!e && e.classList.contains("small"), txt: e ? e.textContent : null, rounds: TB3.rounds, final: TB3.final, p: !!TB3.p, ts: TBT.st }; });
  try {
    // ------------------------------------------------------------------ 1) the files are asked for when the mini-games screen opens, all four at once, at a version address
    { ctl.mode = "slow"; ctl.log = []; const { p, ctx } = await page();
      await p.evaluate(() => toMenu("mini")); await sleep(1500);
      const names = ctl.log.map(l => l.name).sort(), s = await sel(p);
      ok(names.join() === "ball.glb,paddle.glb,table.glb,three.min.js" && ctl.log.every(l => l.q === "v=1"), "the mini-games screen opening fetches the four 3D files at once, at tt3d/<file>?v=1", { names, q: ctl.log.map(l => l.q) });
      ok(s.st === "loading" && s.now > 0 && s.now < 100, "...and the loading is on its way (a percent between 0 and 100)", s);
      await ctx.close(); }

    // ------------------------------------------------------------------ 2) a SLOW connection: the match waits behind the card, then the 3D comes and the game runs
    { ctl.mode = "slow"; ctl.rate = 16384; ctl.tick = 100; ctl.log = []; const { p, ctx } = await page();
      await p.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }); await sleep(1500);
      const a = await sel(p); await sleep(1500); const c = await sel(p);
      ok(a.hold && a.st === "loading" && a.card && /3D/.test(a.txt) && /Loading/.test(a.txt) && /\d+%/.test(a.txt) && !a.small, "a slow connection: the match waits behind a loading card with '3D · Loading… n%' and a bar", a);
      const hid = await p.evaluate(() => getComputedStyle(document.getElementById("tbCv")).opacity); ok(hid === "0", "...and the old flat table is not shown meanwhile (only the dark stage, the score and the card)", hid);
      ok(c.pct > a.pct && c.pct < 100 && c.t === a.t && c.t === 0 && c.ts === "serve", "...the percent grows and the GAME DOES NOT RUN while it waits (its clock stands at 0, still the serve: nobody can lose a point)", { a, c });
      await p.waitForFunction(() => TB3.st === "ready", null, { timeout: 60000 }); await p.waitForFunction(() => TBT.t > 0.1, null, { timeout: 30000 });
      const d = await p.evaluate(() => { const e = document.getElementById("tbLoad"), ban = document.getElementById("tbBan"); return { hold: !!TBT.hold, card: !!e && e.classList.contains("on"), t: TBT.t, ban: !!ban && ban.classList.contains("on") && /Xizmat|Serve|Xizmat:/i.test(ban.textContent), gl: document.getElementById("tbGl").style.display !== "none", pct: TB3.pct }; });
      ok(!d.hold && !d.card && d.t > 0 && d.gl, "the 3D is there: the card is gone, the 3D canvas shows, the game runs", d);
      ok(d.ban, "...and the serve banner is shown again (it had played behind the card)", d);
      await ctx.close(); }

    // ------------------------------------------------------------------ 3) a connection that never answers: after 8 s the match starts on the flat picture, a small badge says the 3D is coming
    { ctl.mode = "hang"; ctl.log = []; const { p, ctx } = await page();
      await p.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }); await sleep(3000);
      const a = await sel(p); await sleep(6500); const c = await sel(p);
      ok(a.hold && a.card && !a.small && a.t === 0, "no answer: for the first seconds the match waits behind the card", a);
      ok(!c.hold && c.t > 0.5 && c.small && c.card && /3D/.test(c.txt) && c.st === "loading", "...after 8 s it starts on the flat picture and a small badge in the corner says the 3D is coming", c);
      const gl = await p.evaluate(() => [document.getElementById("tbGl").style.display, getComputedStyle(document.getElementById("tbCv")).opacity]); ok(gl[0] === "none" && gl[1] === "1", "...the flat picture is what is drawn (shown again)", gl);
      await ctx.close(); }

    // ------------------------------------------------------------------ 4) a failed fetch is tried again
    { ctl.mode = "ok"; ctl.fails = { "table.glb": 1, "ball.glb": 2 }; ctl.log = []; const { p, ctx } = await page();
      await p.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }); await p.waitForFunction(() => TB3.st === "ready" || TB3.st === "failed", null, { timeout: 60000 });
      const s = await sel(p), hits = ctl.log.reduce((m, l) => (m[l.name] = (m[l.name] || 0) + 1, m), {});
      ok(s.st === "ready" && s.rounds === 1, "a file that fails once or twice (500) is fetched again: the 3D comes", { s, hits });
      ok(hits["ball.glb"] === 3 && hits["table.glb"] === 2 && hits["three.min.js"] === 1 && hits["paddle.glb"] === 1, "...only the files that did not come are fetched again (the others are kept)", hits);
      await ctx.close(); }

    // ------------------------------------------------------------------ 5) a failed round: the next entry tries again, three rounds in all, then never again in this page
    { ctl.mode = "404"; ctl.fails = {}; ctl.log = []; const { p, ctx } = await page();
      await p.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }); await p.waitForFunction(() => TB3.st === "failed", null, { timeout: 30000 });
      const r1 = await sel(p), n1 = ctl.log.length;
      ok(r1.st === "failed" && r1.rounds === 1 && !r1.final && !r1.p && n1 >= 3, "all three tries fail: the flat picture, and the next entry may try again", { r1, n1 });
      await p.evaluate(() => { tbtClose(); }); ctl.mode = "ok";
      await p.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }); await p.waitForFunction(() => TB3.st === "ready" || TB3.st === "failed", null, { timeout: 60000 });
      const r2 = await sel(p); ok(r2.st === "ready" && r2.rounds === 2, "the next entry (the network is back) fetches again and the 3D comes", r2);
      await ctx.close(); }
    { ctl.mode = "503"; ctl.log = []; const { p, ctx } = await page();
      for (let i = 0; i < 4; i++) { await p.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }); await p.waitForFunction(() => TB3.st === "failed", null, { timeout: 30000 }); await p.evaluate(() => { tbtClose(); }); await sleep(200); }
      const s = await sel(p), n = ctl.log.length; await p.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }); await sleep(800); const n2 = ctl.log.length;
      ok(s.rounds === 3 && s.final && n2 === n, "three failed rounds in all: no more tries in this page (no hammering of a dead address)", { s, n, n2 });
      await ctx.close(); }
    { ctl.mode = "ok"; ctl.log = []; const { p, ctx } = await page({ nogl: true });
      await p.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }); await sleep(1500);
      const s = await sel(p); ok(s.st === "failed" && s.final && ctl.log.length === 0 && !s.hold, "no GPU WebGL (software GL): nothing is fetched, no waiting, the flat picture, never retried", { s, n: ctl.log.length });
      await ctx.close(); }

    // ------------------------------------------------------------------ 6) the service worker keeps the files: the second visit has the 3D with the network cut off
    { ctl.mode = "ok"; ctl.log = []; const { p, ctx } = await page({ sw: true });
      await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 30000 }).catch(() => {});
      let ctrl = await p.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller));
      if (!ctrl) { await p.reload({ waitUntil: "commit" }); await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 }); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 }).catch(() => {}); ctrl = await p.evaluate(() => !!navigator.serviceWorker.controller); }
      ok(ctrl, "the service worker controls the page (the test's precondition)");
      await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.toast = () => {}; });
      ctl.log = []; await p.evaluate(() => { tb3Init(); }); await p.waitForFunction(() => TB3.st === "loaded" || TB3.st === "ready" || TB3.st === "failed", null, { timeout: 60000 });
      const first = await sel(p), n1 = ctl.log.length;
      ok((first.st === "loaded" || first.st === "ready") && n1 === 4, "the first visit fetches the four files from the server", { first, n1 });
      await sleep(800);   // (the worker puts the copies away)
      await p.reload({ waitUntil: "commit" }); await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
      ctl.mode = "503"; ctl.log = [];   // (the network is cut: the server would answer 503 to every 3D file)
      await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 });
      await p.evaluate(() => { tb3Init(); }); await p.waitForFunction(() => TB3.st === "loaded" || TB3.st === "ready" || TB3.st === "failed", null, { timeout: 60000 });
      const second = await sel(p), keys = await p.evaluate(async () => (await caches.keys()).filter(k => /tt3d/.test(k)));
      ok((second.st === "loaded" || second.st === "ready") && ctl.log.length === 0, "the second visit (the server would fail every 3D file) has the 3D from the worker's own cache: the server was not asked at all", { second, asked: ctl.log.length, keys });
      await ctx.close(); }
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} try { srv.close(); } catch (e) {} process.exit(fail ? 1 : 0);
})();
