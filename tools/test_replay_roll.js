#!/usr/bin/env node
// The replay window's balls turn, and Slow really slows (Dec 11, the owner's screen recording of the replay of "O'yinni yutqazgan zarba":
// "the balls just slide like a car, the ball's turning is not seen; when Slow is pressed it still runs fast, slowing does not work at all").
//   node tools/test_replay_roll.js   (no game server; WEB=1 tests web/; about 1.5 minutes)
//  1) a shot against a bot is recorded with every ball's orientation (p, q) beside its position, one per frame; moving balls turn, still ones do not
//  2) the window paints the game's own textured balls with that orientation (between two frames: interpolated), their pictures are re-turned while they roll
//  3) Slow: the key is lit, the picture says 0.25x, the shot takes 4x as long as at the normal speed; no recorded frame is shown twice (the balls move every painted frame)
//  4) Again keeps the chosen speed, Slow again goes back to the normal speed
//  5) a shot that came by a link (positions only) rolls: each frame turns a ball by its path / R
//  6) the 10 s clip is recorded at the normal speed, the keys wait meanwhile, the player's speed comes back afterwards
//  7) no page errors
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT0 = process.env.B8_ROOT || path.resolve(__dirname, ".."), ROOT = process.env.WEB ? path.join(ROOT0, "web") : ROOT0, sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
(async () => {
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : /\.js$/.test(f) ? "application/javascript" : /\.css$/.test(f) ? "text/css" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", deviceScaleFactor: 1, hasTouch: true, isMobile: true }), p = await ctx.newPage();
  p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
  await p.addInitScript(() => { localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "uz", coins: 100000, genderAsked: true, gender: "m", wins: 12 })); });
  await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
  await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
  await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 180000 });
  await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.unlock = () => {}; window.checkAch = () => {}; });
  await sleep(2000);

  // ---- 1) a recorded shot (the break against a bot)
  await p.evaluate(() => { window.__recs = []; const _pp = proPost; proPost = function (G, pre) { if (G.rec) __recs.push(G.rec); return _pp.apply(this, arguments); }; proStartBot("easy"); });
  for (let i = 0; i < 80; i++) { await sleep(250); if (await p.evaluate(() => !!game && game.pro && !game.moving && canControl())) break; }
  await p.evaluate(() => { const G = game; G.angle = Math.atan2(G.balls[1].y - G.balls[0].y, G.balls[1].x - G.balls[0].x); requestShot(0.9); });
  for (let i = 0; i < 160; i++) { await sleep(250); if (await p.evaluate(() => __recs.length > 0)) break; }
  const r1 = await p.evaluate(() => {
    const F = __recs[0], N = F.f.length, nb = F.nums.length, ang = window.__rotAng = (o, a, i) => { const j = 6 * i, P = [o[j], o[j + 1], o[j + 2]], Q = [o[j + 3], o[j + 4], o[j + 5]], P1 = [a[j], a[j + 1], a[j + 2]], Q1 = [a[j + 3], a[j + 4], a[j + 5]], X = v => [v[0][1] * v[1][2] - v[0][2] * v[1][1], v[0][2] * v[1][0] - v[0][0] * v[1][2], v[0][0] * v[1][1] - v[0][1] * v[1][0]], d = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], tr = d(P, P1) + d(Q, Q1) + d(X([P, Q]), X([P1, Q1])); return Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2))); };   // the angle of the turn that takes the ball from one frame to the next (trace = 1 + 2 cos)
    let movedTurned = 0, movedAll = 0, stillTurned = 0, unit = 1;
    for (let k = 1; k < N; k++) for (let i = 0; i < nb; i++) {
      const a = F.f[k], pr = F.f[k - 1]; if (a[2 * i] < -9000 || pr[2 * i] < -9000) continue;
      const d = Math.hypot(a[2 * i] - pr[2 * i], a[2 * i + 1] - pr[2 * i + 1]), t = ang(F.o[k], F.o[k - 1], i), qd = F.o[k][6 * i + 3] * F.o[k][6 * i] + F.o[k][6 * i + 4] * F.o[k][6 * i + 1] + F.o[k][6 * i + 5] * F.o[k][6 * i + 2];
      unit = Math.min(unit, 1 - Math.abs(Math.hypot(F.o[k][6 * i], F.o[k][6 * i + 1], F.o[k][6 * i + 2]) - 1) - Math.abs(qd));
      if (d > 1) { movedAll++; if (t > 0.01) movedTurned++; } else if (d === 0 && t > 0.001 && Math.abs(F.o[k][6 * i + 2]) < 2) stillTurned++;
    }
    return {N, nb, o: F.o ? F.o.length : -1, movedAll, movedTurned, stillTurned, unit};
  });
  ok(r1.N > 60 && r1.o === r1.N && r1.nb === 16, "the shot is recorded with an orientation per frame (one per position frame)", r1);
  ok(r1.movedAll > 100 && r1.movedTurned / r1.movedAll > 0.95, "moving balls turn in the recording (the game's own spin)", r1);
  ok(r1.unit > 0.99, "the recorded p and q are unit vectors at right angles", r1);

  // ---- 2) the window paints the turned balls
  await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); proReplay({ frames: __recs[0], rec: { name: "Azizjon" }, why: "test" }, { onClose: () => {} }); });
  await sleep(600);
  const r2 = await p.evaluate(async () => {
    const R = PRO.rep, F = R.F, sig = b => { const e = b._sp; return e ? [e.p0, e.p1, e.p2, e.q0, e.q1, e.q2].join() : ""; }, vers0 = R.bo.map(sig);   // (the orientation each picture was painted for)
    // the orientation painted matches the recording (at the frame being shown)
    const N = F.f.length; let worst = 0;
    const orig = proRepPaint; let seen = null; proRepPaint = function (R_, fp) { const r = orig.apply(this, arguments); seen = {fp, p: R_.bo.map(b => b.p.slice())}; return r; };
    await new Promise(r => setTimeout(r, 120)); proRepPaint = orig;
    const k = Math.floor(seen.fp), t = seen.fp - k, k1 = Math.min(N - 1, k + 1), O = F.o;
    for (let i = 0; i < F.nums.length; i++) { if (F.f[k][2 * i] < -9000) continue; const e = [0, 1, 2].map(m => O[k][6 * i + m] + (O[k1][6 * i + m] - O[k][6 * i + m]) * t), l = Math.hypot(...e); worst = Math.max(worst, Math.hypot(e[0] / l - seen.p[i][0], e[1] / l - seen.p[i][1], e[2] / l - seen.p[i][2])); }
    await new Promise(r => setTimeout(r, 500));
    const turned = R.bo.map(sig).filter((v, i) => v && v !== vers0[i]).length;
    return {worst, turned, textured: R.bo.filter(b => b.n > 0 && b._sp).length, fixedIcon: R.bo.every(b => b.p[2] === 1)};
  });
  ok(r2.worst < 0.02, "the window's balls have the recorded orientation of the frame shown", r2);
  ok(r2.textured >= 10 && r2.turned >= 5 && !r2.fixedIcon, "the balls are the game's textured balls and their pictures are re-turned while they roll (no fixed icon ball)", r2);

  // ---- 3) the speed: a short piece of the shot at normal speed, then Slow
  const short = await p.evaluate(() => { const F = __recs[0]; window.__short = {...F, f: F.f.slice(0, 121), o: F.o.slice(0, 121)}; return __short.f.length; });
  const play = async (fn) => { await p.evaluate(fn); const t0 = Date.now(); for (let i = 0; i < 400; i++) { await sleep(50); if (await p.evaluate(() => PRO.rep.finished)) break; } return (Date.now() - t0) / 1000; };
  await p.evaluate(() => proRepClose());
  const tN = await play(() => proReplay({ frames: __short, rec: { name: "Azizjon" }, why: "x" }, { onClose: () => {} }));
  const key0 = await p.evaluate(() => document.querySelector("#proRep [data-a=slow]").classList.contains("pr-on"));
  // Slow, tapped like a finger
  await p.tap("#proRep [data-a=slow]");
  const s1 = await p.evaluate(() => ({speed: PRO.rep.speed, lit: document.querySelector("#proRep [data-a=slow]").classList.contains("pr-on")}));
  // the picture says it (the plate top right is dark with a light-blue frame)
  await sleep(300);
  const badge = await p.evaluate(() => { const c = document.getElementById("proRepC"), d = c.getContext("2d").getImageData(c.width - 150, 12, 130, 36).data; let blue = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 200 && d[i + 1] > 180 && d[i] < 190) blue++; return blue; });
  // smooth: the cue ball is painted at a new place on every painted frame (no recorded frame shown twice)
  const smooth = await p.evaluate(async () => { const xs = []; const orig = proRepPaint; proRepPaint = function (R_, fp) { const r = orig.apply(this, arguments); xs.push(fp); return r; }; await new Promise(r => setTimeout(r, 1000)); proRepPaint = orig; let same = 0; for (let i = 1; i < xs.length; i++) if (Math.floor(xs[i]) === Math.floor(xs[i - 1]) && xs[i] === xs[i - 1]) same++; return {n: xs.length, same, frac: xs.filter(x => x % 1 > 0.01).length, step: xs.length > 1 ? (xs[xs.length - 1] - xs[0]) / (xs.length - 1) : 0}; });
  const t0 = Date.now(); for (let i = 0; i < 600; i++) { await sleep(50); if (await p.evaluate(() => PRO.rep.finished)) break; } const tS = (Date.now() - t0) / 1000 + 1.3 + 0.3;
  ok(!key0 && s1.speed === 0.25 && s1.lit, "Slow: a quarter of the speed, the key is lit", {key0, s1});
  ok(badge > 30, "the picture says it is slow (0.25x on a plate, top right)", {badge});
  ok(Math.abs(tN - (120 / 60 + 0.9)) < 0.6, "the normal speed is the shot's own (2 s of frames + the hold)", {tN});
  ok(Math.abs(tS - (120 / 15 + 0.9)) < 1.2 && tS / tN > 2.6, "Slow plays the same frames 4x as long", {tS, tN});
  ok(smooth.n > 20 && smooth.same === 0 && smooth.frac > smooth.n * 0.6 && smooth.step < 0.5, "slow motion is smooth: every painted frame is a new place between two recorded frames", smooth);

  // ---- 4) Again keeps the speed, Slow again = normal
  await p.tap("#proRep [data-a=again]"); await sleep(200);
  const a1 = await p.evaluate(() => ({speed: PRO.rep.speed, lit: document.querySelector("#proRep [data-a=slow]").classList.contains("pr-on"), fin: PRO.rep.finished}));
  await p.tap("#proRep [data-a=slow]"); await sleep(200);
  const a2 = await p.evaluate(() => ({speed: PRO.rep.speed, lit: document.querySelector("#proRep [data-a=slow]").classList.contains("pr-on")}));
  ok(a1.speed === 0.25 && a1.lit && !a1.fin, "Again plays the shot again at the chosen (slow) speed", a1);
  ok(a2.speed === 1 && !a2.lit, "Slow again goes back to the normal speed", a2);

  // ---- 5) a shot from a link (positions only): rolls by its path
  const r5 = await p.evaluate(async () => {
    const F0 = __recs[0], pk = await proPackReplay({F: F0, entry: {rec: {}, kind: "best"}}), F = await proUnpackReplay(JSON.parse(JSON.stringify(pk)));
    const O = proRepOrient(F); let ok = 0, all = 0;
    for (let k = 1; k < F.f.length; k++) for (let i = 0; i < F.nums.length; i++) {
      const a = F.f[k], pr = F.f[k - 1]; if (a[2 * i] < -9000 || pr[2 * i] < -9000) continue; const d = Math.hypot(a[2 * i] - pr[2 * i], a[2 * i + 1] - pr[2 * i + 1]); if (d < 2 || d > 40) continue;
      const t = __rotAng(O[k], O[k - 1], i), want = d / R;
      all++; if (Math.abs(t - want) < 0.01 + 0.02 * want) ok++;
    }
    proRepClose(); proReplay({frames: F, rec: {name: "Azizjon"}, why: "link"}, {onClose: () => {}}); await new Promise(r => setTimeout(r, 500));
    return {no: !F.o, all, ok, painted: !PRO.rep.bo.every(b => b.p[2] === 1)};
  });
  ok(r5.no && r5.all > 50 && r5.ok / r5.all > 0.99 && r5.painted, "a shot that came by a link (positions only) rolls: each frame turns a ball by its path / R", r5);

  // ---- 6) the clip: normal speed, keys wait, the player's speed back afterwards
  const r6 = await p.evaluate(async () => {
    const R = PRO.rep; R.speed = 0.25; proRepPlay(R);
    const pr = new Promise(res => proRepRecord(R, res));
    await new Promise(r => setTimeout(r, 300)); const during = {speed: R.speed, rec: !!R.recording};
    document.querySelector("#proRep [data-a=slow]").click(); document.querySelector("#proRep [data-a=again]").click(); const after = {speed: R.speed};
    const blob = await pr; return {during, after, end: {speed: R.speed, rec: !!R.recording, lit: document.querySelector("#proRep [data-a=slow]").classList.contains("pr-on")}, size: blob ? blob.size : 0};
  });
  ok(r6.during.speed === 1 && r6.during.rec && r6.after.speed === 1, "the clip is recorded at the normal speed and the keys wait meanwhile", r6);
  ok(r6.end.speed === 0.25 && !r6.end.rec && r6.end.lit && r6.size > 10000, "after the clip the player's slow speed is back (the key lit), the clip is a real file", r6);
  await p.evaluate(() => proRepClose());

  ok(!errs.length, "no page errors", errs);
  console.log(`pass ${pass}, fail ${fail}`);
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
