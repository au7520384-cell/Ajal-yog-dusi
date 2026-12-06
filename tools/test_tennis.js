#!/usr/bin/env node
// Table tennis, one phone, no server:  node tools/test_tennis.js   (B8_ROOT=<repo copy>; SHOT=dir saves pictures; about 3 minutes)
// The owner (Nov 26: "Stol tennis qani"): the arcade game after the air hockey (pro_g_tennis.js). Here the SCREEN, the CAMERA, the RULES and the BOT:
//  - the Arcade row has the Table tennis key over the owner's picture (Nov 27); it opens the list (3 bot levels, two on one phone) and the length of the match (3 / 7 / 11 points)
//  - a point of the screen <-> a point of the table / of a paddle's plane (the finger is mapped back, also on the turned page); Dec 4, later: a finger is a point ON THE TABLE (up the screen = toward the net): the paddle slides along the table and across it, its height is its own; it has a speed limit
//  - the physics (Dec 3: nothing is aimed for the player): the face the wrist finds clears the net and the ball lands where the prediction said; a gentle swipe returns the ball, a violent one does not; the ball bounces on the table, is stopped by the net, is hit only after its bounce and only within reach
//  - the rules: a double bounce, a ball on your own half, the net, a ball out, a missed ball are points for the other side; the serve changes every 2 points; the match ends at the limit
//  - the bot: its paddle is as fast as its level says, it returns a serve more often the better it is, an idle human loses to it; two on one phone: each finger has its own paddle
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), SHOT = process.env.SHOT || "", sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch(), errs = [];
  const open = async (vp, touch = true) => {
    const ctx = await b.newContext({ viewport: vp, locale: "en-US", deviceScaleFactor: SHOT ? 2 : 1, hasTouch: touch, isMobile: touch }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
    await p.addInitScript(() => { window.__WZ_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" })); });
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
    await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.__toasts = []; window.toast = (i, t) => { window.__toasts.push(String(t)); }; });
    await sleep(1800); return { p, close: () => ctx.close() };
  };
  const modal = p => p.evaluate(() => document.getElementById("modal").classList.contains("on") ? { t: document.getElementById("mTitle").textContent, txt: document.getElementById("mText") ? document.getElementById("mText").textContent : "", btns: [...document.querySelectorAll("#mBtns button")].map(x => x.textContent) } : null);
  const clickBtn = (p, re) => p.evaluate(r => { const bt = [...document.querySelectorAll("#mBtns button")].find(x => new RegExp(r, "i").test(x.textContent)); if (bt) bt.click(); return !!bt; }, re);
  // the page's own loop is stopped: the tests step the game by hand
  const fresh = (p, o) => p.evaluate(o => { tbtOpen(o); TBT.tok++; cancelAnimationFrame(TBT.raf); TBT.seed = o.seed || 4242; tbtReset(0); TBT.marks = []; return true; }, o);
  const put = (p, s) => p.evaluate(s => { TBT.sfxAt = 0; TBT.st = "rally"; TBT.plan = null; TBT.net = false; TBT.last = s.last; TBT.rally = s.rally === undefined ? 5 : s.rally; TBT.bn = s.bn || [0, 0]; Object.assign(TBT.b, { x: 0, y: 30, z: 0, vx: 0, vy: 0, vz: 0 }, s.b); for (const k of [0, 1]) if (s.p && s.p[k]) { const P = TBT.p[k], q = s.p[k]; P.z = P.tz = q[0]; P.lx = P.lxp = P.tlx = q[1]; P.y = 22; P.vz = P.vl = 0; } TBT.sc = s.sc || [0, 0]; return true; }, s);
  // Dec 4: a human serves by a TAP (the ball is tossed) and a swipe at it as it falls; `hs` is that human, `idle` taps and never swipes (the ball is tossed again twice, the third is served for him)
  const swipe = (p, k, hz, hy) => p.evaluate(([k, hz, hy]) => { const P = TBT.p[k], S = Math.hypot(hz, hy); P.hz = hz; P.hy = hy; P.hs = 5; P.sz = hz; P.sy = hy; P.pkZ = hz; P.pkY = hy; P.pkM = S; P.pkT = 0.16; return true; }, [k, hz, hy]);   // (the hand of racket k moves at (hz, hy) cm/s: that is the swipe)
  const run = (p, secs) => p.evaluate(secs => { const n = Math.round(secs * 120); for (let i = 0; i < n && TBT.st === "rally"; i++) tbtStep(1 / 120); return { st: TBT.st, sc: TBT.sc.slice(), why: TBT.why, last: TBT.last, bn: TBT.bn.slice(), net: TBT.net, b: { ...TBT.b } }; }, secs);
  const HS = "(swing, hz, hy) => { const P = TBT.p[0]; if (TBT.st === 'serve' && TBT.srv === 0) { if (!TBT.tossed) P.ask = 1; else if (swing && TBT.b.vy < 0 && TBT.b.y < 62) { P.z = P.tz = TBT.b.z; P.hz = hz; P.hy = hy; P.hs = 0.1; P.sz = hz; P.sy = hy; P.pkM = Math.hypot(hz, hy); P.pkZ = hz; P.pkY = hy; P.pkT = 0.16; } } }";
  try {
    // ------------------------------------------------------------------ the way in
    const { p, close } = await open({ width: 915, height: 412 });
    await p.evaluate(() => toMenu("mini")); await sleep(900);
    const row = await p.evaluate(() => { const c = document.querySelector('#miniRow5 .mr-pan[data-hk="tt"]'); return c ? { name: c.getAttribute("aria-label"), img: document.querySelector("#miniRow5 .mr-ban img").naturalWidth >= 2000 } : null; });
    ok(row && row.name === "Table tennis" && row.img, "the row of the five games has the Table tennis key over the owner's picture", row);
    await p.evaluate(() => document.querySelector('#miniRow5 [data-hk="tt"]').scrollIntoView({ block: "center" })); await sleep(400); if (SHOT) await p.screenshot({ path: path.join(SHOT, "00_row.png") });
    await p.evaluate(() => document.querySelector('#miniRow5 [data-hk="tt"]').click()); await sleep(600);
    const list = await p.evaluate(() => [...document.querySelectorAll("#mExtra .pro-row")].map(r => r.dataset.id));
    ok(list.join() === "easy,mid,hard,local,online", "the key opens the list: three bot levels, two on one phone and the Online row (a room with a friend)", list);
    await p.evaluate(() => document.querySelector('#mExtra [data-id="mid"]').click()); await sleep(600);
    const m1 = await modal(p); ok(m1 && /Table tennis/i.test(m1.t) && m1.btns.length === 4 && /First to 3 points/.test(m1.btns[0]) && /First to 7 points/.test(m1.btns[1]) && /First to 11 points/.test(m1.btns[2]), "then the length of the match: 3, 7 or 11 points", m1);
    await clickBtn(p, "First to 7 points"); await sleep(900);
    const s0 = await p.evaluate(() => ({ on: document.getElementById("tbScr").classList.contains("on"), mode: TBT.mode, lv: TBT.lv, to: TBT.to, sc: TBT.sc.join(":"), hud: document.getElementById("tbHud").textContent.replace(/\s+/g, " "), srv: TBT.st }));
    ok(s0.on && s0.mode === "bot" && s0.lv === "mid" && s0.to === 7 && s0.sc === "0:0" && /First to 7 points/.test(s0.hud) && /TABLE TENNIS/.test(s0.hud), "the table opens: against the mid bot, first to 7, 0:0", s0);
    const fit = await p.evaluate(() => { const r = document.getElementById("tbWrap").getBoundingClientRect(); return { fits: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, ratio: +(r.width / r.height).toFixed(3) }; });
    ok(fit.fits && Math.abs(fit.ratio - 16 / 9) < 0.02, "the picture fits the screen with its own proportions (16:9)", fit);
    await sleep(1800); if (SHOT) await p.screenshot({ path: path.join(SHOT, "01_table.png") });
    // the owner's hall (Nov 29: "like that picture"; Dec 3: the dark wooden hall: a deep blue table, thin white lines, brown wood and brick) is the background, painted on its own canvas (#tbBg: the box has no picture of its own); the flat canvas over it holds only my red paddle, the ball and the marks
    const painted = await p.evaluate(() => { const bg = document.getElementById("tbBg"), gb = bg.getContext("2d"), [W, H, bw, bh, bx, by] = TBF.sig.split(",").map(Number), d = gb.getImageData(bx, by, bw, bh).data; let blue = 0, white = 0, warm = 0, n = 0;
      for (let i = 0; i < d.length; i += 4 * 7) { const r = d[i], gg = d[i + 1], bb = d[i + 2]; n++; if (bb > 100 && bb > r + 60 && bb > gg + 30) blue++; if (r > 170 && gg > 170 && bb > 190) white++; if (r > 45 && r > bb * 1.5 && r > gg) warm++; }
      const c = document.getElementById("tbCv"), g = c.getContext("2d"), f = g.getImageData(0, 0, c.width, c.height).data; let red = 0, solid = 0; for (let i = 0; i < f.length; i += 4 * 7) { const r = f[i], gg = f[i + 1], bb = f[i + 2]; if (r > 190 && gg < 110 && bb < 120) red++; if (f[i + 3] > 0) solid++; }
      return { blue, white, warm, n, red, solid, flatCorner: g.getImageData(3, 3, 1, 1).data[3], bgOpaque: gb.getImageData(bx + 5, by + 5, 1, 1).data[3] }; });
    ok(painted.blue > 3000 && painted.warm > 0.25 * painted.n && painted.white > 60 && painted.bgOpaque === 255, "the hall is painted behind the field (the blue table, the white lines and net, the warm brick and floor), on its own canvas", painted);
    ok(painted.red > 150 && painted.flatCorner === 0 && painted.solid < painted.n * 0.2, "the flat canvas over it is clear except my red paddle, the ball and the marks", painted);

    // ------------------------------------------------------------------ the camera and the finger
    await fresh(p, { mode: "bot", lv: "easy", to: 7 });
    const rt = await p.evaluate(() => { let worst = 0; for (const [z, y] of [[-95, 5], [0, 32], [95, 78], [40, 12], [-60, 60]]) { const s = tbtProj(-TBT_XP, y, z), t = tbtUnprojPlane(s[0], s[1], -TBT_XP); worst = Math.max(worst, Math.hypot(t.z - z, t.y - y)); } for (const [z, y] of [[-50, 20], [60, 70]]) { const s = tbtProj(TBT_XP, y, z), t = tbtUnprojPlane(s[0], s[1], TBT_XP); worst = Math.max(worst, Math.hypot(t.z - z, t.y - y)); }
      const nearW = tbtProj(-137, 0, 76)[0] - tbtProj(-137, 0, -76)[0], farW = tbtProj(137, 0, 76)[0] - tbtProj(137, 0, -76)[0], all = [[-137, 0, -76], [137, 0, 76], [-TBT_XP, 0, -85], [-TBT_XP, 80, 85], [TBT_XP, 88, 0], [0, 20, 80]].map(q => tbtProj(...q));
      return { worst, nearW, farW, onScreen: all.every(q => q[0] >= 0 && q[0] <= 1280 && q[1] >= 0 && q[1] <= 720), farUp: tbtProj(137, 0, 0)[1] < tbtProj(-137, 0, 0)[1] }; });
    ok(rt.worst < 0.01 && rt.nearW > rt.farW * 1.3 && rt.onScreen && rt.farUp, "a point of a paddle's plane -> the screen -> the same point (the finger is mapped back); the near end is wider than the far end (perspective); the table and both planes are on the canvas", rt);
    const scr = (x, y, z) => p.evaluate(([x, y, z]) => { const c = tbtProj(x, y, z), m = [...document.querySelectorAll("#tbWrap .hk-m")].map(i => i.getBoundingClientRect()); return [m[0].left + c[0] / 1280 * (m[1].left - m[0].left) + c[1] / 720 * (m[2].left - m[0].left), m[0].top + c[0] / 1280 * (m[1].top - m[0].top) + c[1] / 720 * (m[2].top - m[0].top)]; }, [x, y, z]);
    // the finger is a point ON THE TABLE (Dec 4, later): read through the camera onto the plane of the racket's head when it is ready (22 cm over the table): up the screen = farther along the table (toward the net), down = nearer to me, across = across; the racket goes there, its height is its own
    await p.evaluate(() => { TBT.st = "point"; TBT.stT = 1e9; TBT.b = { x: 0, y: -80, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }; });   // (no rules: the racket just follows the finger)
    const settle = n => p.evaluate(n => { for (let i = 0; i < n; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); } const P = TBT.p[0]; return { z: P.z, lx: P.lx, y: P.y, tz: P.tz, tlx: P.tlx }; }, n);
    for (const [z, lx] of [[-70, 20], [55, 60], [0, 35], [40, 110], [-30, 140]]) { const q0 = await scr(-162 + lx, 22, z); await p.mouse.move(q0[0], q0[1]); await p.mouse.down(); await sleep(60); const t = await settle(40); await p.mouse.up();
      ok(Math.abs(t.z - z) < 1.5 && Math.abs(t.lx - lx) < 1.5 && Math.abs(t.y - 22) < 0.5, `a finger on the table at (across ${z}, ${lx} cm in front of the base line) takes the paddle there (it is at ${t.z.toFixed(1)}, ${t.lx.toFixed(1)}) and its height stays 22 cm`, t); }
    { const a0 = await scr(-162 + 30, 22, 0), b0 = await scr(-162 + 90, 22, 0); await p.mouse.move(a0[0], a0[1]); await p.mouse.down(); await sleep(60); const t1 = await settle(40); await p.mouse.move(b0[0], b0[1]); await sleep(60); const t2 = await settle(40); await p.mouse.move(a0[0], a0[1]); await sleep(60); const t3 = await settle(40); await p.mouse.up();
      ok(b0[1] < a0[1] && t2.lx > t1.lx + 40 && Math.abs(t3.lx - t1.lx) < 2 && t2.y === t1.y, "a finger pushed UP the screen takes the paddle TOWARD the net along the table (lx " + t1.lx.toFixed(0) + " -> " + t2.lx.toFixed(0) + "), pulled back DOWN it goes away from the net again (" + t3.lx.toFixed(0) + "); the paddle does not rise", [t1, t2, t3]); }
    await p.evaluate(() => { TBT.p[0].z = -76; TBT.p[0].lx = 20; TBT.p[0].tz = 76; TBT.p[0].tlx = 20; tbtMovePaddles(0.1); });   // (the whole width of the table: its reach is |z| <= 78)
    const cap = await p.evaluate(() => Math.hypot(TBT.p[0].z + 76, TBT.p[0].lx - 20));
    ok(cap <= 130.5 && cap > 120, "a paddle cannot teleport: its speed is limited (1300 cm/s: 130 cm in a tenth of a second)", cap);
    const lim = await p.evaluate(() => { const P = TBT.p[0], o = {}; P.tz = 400; P.tlx = -400; for (let i = 0; i < 90; i++) tbtMovePaddles(1 / 60); o.back = { z: P.z, lx: P.lx }; P.tz = -400; P.tlx = 900; for (let i = 0; i < 90; i++) tbtMovePaddles(1 / 60); o.fwd = { z: P.z, lx: P.lx }; return o; });
    ok(lim.back.z <= 78.01 && lim.back.z > 77.5 && lim.back.lx >= 17.99 && lim.back.lx < 18.5 && lim.fwd.z >= -78.01 && lim.fwd.z < -77.5 && lim.fwd.lx <= 150.01 && lim.fwd.lx > 149, "the paddle stays in its reach over the table (|z| <= 78, from 7 cm behind the end line (lx 18) to the net's side (lx 150)): the owner, Dec 4: the racket must not go out of the table", lim);

    // ------------------------------------------------------------------ the physics in the page (Dec 3: nothing is aimed for the player any more): the face the wrist finds clears the net, and the ball lands where the prediction said
    const shots = await p.evaluate(() => { let bad = [], n = 0, fails = 0, worst = 0, ins = 0; TBT.seed = 99;
      for (let i = 0; i < 300; i++) { const k = i % 2, dir = k === 0 ? 1 : -1, b = { x: -dir * (TBT_XP - 30 - tbtRnd() * 50), y: 6 + tbtRnd() * 50, z: (tbtRnd() - 0.5) * 120, vx: dir * -(250 + tbtRnd() * 250), vy: (tbtRnd() - 0.5) * 120, vz: (tbtRnd() - 0.5) * 100, wx: 0, wy: 0, wz: (tbtRnd() - 0.5) * 300 };
        const S = tbtRnd() * 450, a = (tbtRnd() - 0.5) * 3, sz = S * Math.sin(a), sy = S * Math.cos(a), zt = Math.max(-150, Math.min(150, 66 * sz / 380));
        const pre = tbtStroke(k, Object.assign({}, b), sz, sy, zt, { c: TBT_K.cl, pre: true }); if (pre.fail) { fails++; continue; } n++;
        const t = pre.t; if (!t || !(t.yn > TBT_N + TBT_R)) { bad.push({ i, yn: t && t.yn }); continue; }
        const c = Object.assign({}, b); tbtStroke(k, c, sz, sy, zt, { c: TBT_K.cl, nz: 0 }); let lx = null, lz = null, touched = 0; for (let s = 0; s < 1200 && lx === null; s++) tbtMove(c, 1 / 240, { table: () => { lx = c.x; lz = c.z; return false; }, net: () => { touched++; } });
        if (t.how === "in" && !touched && lx !== null) { ins++; worst = Math.max(worst, Math.hypot(lx - t.xl, lz - t.zl)); } }
      return { n, fails, bad: bad.length, first: bad[0] || null, ins, worst: +worst.toFixed(2) }; });
    ok(shots.n >= 250 && shots.bad === 0 && shots.ins >= 80 && shots.worst < 3, "300 swipes at 300 different balls (any height, side, speed, spin): the wrist finds a face that clears the net (a ball that is too low is a net fault), and the ball lands where the prediction said (within 3 cm; a real swing adds its own execution noise: nz: 0 here)", shots);

    // ------------------------------------------------------------------ the ball, the net, the rules
    await fresh(p, { mode: "bot", lv: "mid", to: 7 });
    await p.evaluate(() => { window.__s = []; for (const k of ["paddle", "tbounce", "netHit"]) { const f = Snd[k]; Snd[k] = (...a) => { window.__s.push(k); return f.apply(Snd, a); }; } });
    let r = await put(p, { last: 0, bn: [0, 0], b: { x: 60, y: 40, z: 0 }, p: { 1: [0, 12] } }) && await run(p, 3);   // (Dec 6: gravity 300 instead of 760: the second bounce comes at about 1.4 s, not 0.8)
    ok(r.st === "point" && r.sc.join() === "1,0" && r.why === "double", "a ball that bounces twice on the other half (it was not returned) is a point for the one who hit it", r);
    r = await put(p, { last: 0, bn: [0, 0], b: { x: -60, y: 30, z: 0 } }) && await run(p, 1);
    ok(r.st === "point" && r.sc.join() === "0,1" && r.why === "own", "a ball that falls on the hitter's own half is a point for the other side", r);
    r = await put(p, { last: 0, bn: [0, 0], b: { x: -30, y: 8, z: 0, vx: 300 } }) && await run(p, 1.5);
    ok(r.st === "point" && r.sc.join() === "0,1" && r.why === "net" && r.net, "a ball stopped by the net falls back on the hitter's side: a point for the other side ('Net')", r);
    ok(await p.evaluate(() => window.__s.includes("netHit")), "the net has its own sound");
    r = await put(p, { last: 0, bn: [0, 0], b: { x: 0, y: 40, z: 60, vx: 100, vz: 300 } }) && await run(p, 2);
    ok(r.st === "point" && r.sc.join() === "0,1" && r.why === "out", "a ball that flies off the side of the table without landing on it: out, a point for the other side", r);
    r = await put(p, { last: 0, bn: [0, 1], b: { x: 100, y: 25, z: 0, vx: 700 }, p: { 1: [90, 12] } }) && await run(p, 2);   // (a fast ball: the bot, 90 cm to the side, cannot get across in the 0.07 s the ball needs to its plane)
    ok(r.st === "point" && r.sc.join() === "1,0" && r.why === "miss", "a ball that bounced on the other half and was not returned: a point for the one who hit it ('Missed')", r);
    // a hit
    r = await put(p, { last: 1, bn: [1, 0], b: { x: -140, y: 20, z: 10, vx: -300 }, p: { 0: [12, 12] } }) && await swipe(p, 0, 30, 250) && await p.evaluate(() => { for (let i = 0; i < 20; i++) tbtStep(1 / 120); return { last: TBT.last, vx: TBT.b.vx, bn: TBT.bn.slice(), st: TBT.st, snd: window.__s.filter(x => x === "paddle").length }; });
    ok(r.last === 0 && r.vx > 100 && r.st === "rally" && r.snd >= 1, "the ball that has bounced once on my half and comes within reach of my paddle is hit: it goes back toward the other end (with a sound)", r);
    r = await p.evaluate(() => { for (let i = 0; i < 480 && TBT.st === "rally" && TBT.last === 0 && TBT.bn[1] === 0; i++) tbtStep(1 / 240); return { st: TBT.st, last: TBT.last, bn: TBT.bn.slice(), net: TBT.net, x: +TBT.b.x.toFixed(0) }; });
    ok(r.st === "rally" && r.last === 0 && r.bn[1] === 1 && r.bn[0] === 0 && r.x > 0, "...it clears the net and lands on the other half (and the point goes on)", r);
    r = await put(p, { last: 1, bn: [0, 0], b: { x: -100, y: 60, z: 0, vx: -300 }, p: { 0: [0, 12] } }) && await p.evaluate(() => { for (let i = 0; i < 70; i++) tbtStep(1 / 120); return { last: TBT.last, x: TBT.b.x }; });
    ok(r.last === 1 && r.x < -162, "a ball that has not bounced on my half is NOT hit (there is no volley): it passes the paddle", r);
    r = await run(p, 2); ok(r.st === "point" && r.sc.join() === "1,0" && r.why === "out", "...and, never having landed on my half, it is out: a point for me", r);
    r = await put(p, { last: 1, bn: [1, 0], b: { x: -140, y: 20, z: 0, vx: -300 }, p: { 0: [40, 12] } }) && await run(p, 2);
    ok(r.st === "point" && r.sc.join() === "0,1" && r.why === "miss", "a paddle too far from the ball (40 cm) does not touch it: a point for the other side", r);
    // 140 balls, 140 swipes: a gentle swipe and a moderate loop return the ball legally; a violent swipe to the side goes wide, a violent chop dies short or flies long; a violent loop can go into the net (the harder, the riskier) but still lands often: nothing is aimed for the player
    const rets = await p.evaluate(() => { const g = { gentle: [0, 0], loop: [0, 0], side: [0, 0], chop: [0, 0], wild: [0, 0] }; let n = 0; for (let i = 0; i < 140; i++) { TBT.seed = 700 + i; tbtReset(0); TBT.st = "rally"; TBT.sc = [0, 0]; TBT.plan = null; TBT.net = false; TBT.last = 1; TBT.rally = 5; TBT.bn = [1, 0];
        const y = 12 + tbtRnd() * 36, z = (tbtRnd() - 0.5) * 120; Object.assign(TBT.b, { x: -150, y, z, vx: -260 - tbtRnd() * 200, vy: (tbtRnd() - 0.5) * 60, vz: (tbtRnd() - 0.5) * 80 });
        const kind = i < 30 ? "gentle" : i < 60 ? "loop" : i < 80 ? "side" : i < 100 ? "chop" : "wild", P = TBT.p[0]; let hz, hy;
        if (kind === "gentle") { const S = 150 + tbtRnd() * 150, a = (tbtRnd() - 0.5) * 1.2; hz = S * Math.sin(a); hy = S * Math.cos(a); } else if (kind === "loop") { const S = 300 + tbtRnd() * 150, a = (tbtRnd() - 0.5) * 0.8; hz = S * Math.sin(a); hy = S * Math.cos(a); } else if (kind === "side") { hz = (tbtRnd() < 0.5 ? -1 : 1) * (700 + tbtRnd() * 200); hy = 100; } else if (kind === "chop") { hz = 0; hy = -(700 + tbtRnd() * 200); } else { hz = (tbtRnd() - 0.5) * 100; hy = 750 + tbtRnd() * 150; }
        P.z = P.tz = z; P.y = y; P.lx = P.lxp = P.tlx = 12; P.hz = hz; P.hy = hy; P.hs = 5; P.sz = hz; P.sy = hy; P.pkZ = hz; P.pkY = hy; P.pkM = Math.hypot(hz, hy); P.pkT = 0.16;
        for (let k = 0; k < 600 && TBT.st === "rally" && TBT.last === 1; k++) tbtStep(1 / 240); if (TBT.last !== 0) continue; n++;
        for (let k = 0; k < 960 && TBT.st === "rally" && TBT.bn[1] === 0; k++) tbtStep(1 / 240); const good = TBT.st === "rally" && TBT.bn[1] === 1; g[kind][0]++; if (good) g[kind][1]++; }
      return { n, g }; });
    const fr = k => rets.g[k][1] / Math.max(1, rets.g[k][0]);
    ok(rets.n >= 130 && fr("gentle") >= 0.9 && fr("loop") >= 0.9 && fr("side") <= 0.15 && fr("chop") <= 0.6 && fr("wild") >= 0.35 && fr("wild") <= 0.95, "a gentle swipe (90%+) and a moderate loop (90%+) are legal returns; a violent swipe to the side goes wide (85%+ not in), a violent chop is risky (40%+ not in: short or long); a violent loop is risky (35-95% in): nothing is aimed for the player", rets);

    // ------------------------------------------------------------------ the serve and the match
    const sv = await p.evaluate(() => { const o = []; for (const sc of [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2], [3, 3]]) { TBT.first = 0; TBT.sc = sc.slice(); tbtServe(); o.push(TBT.srv); } TBT.first = 1; TBT.sc = [0, 0]; tbtServe(); o.push(TBT.srv); return o; });
    ok(sv.join() === "0,0,1,1,0,0,1,1", "the serve changes every 2 points (and the first server is the one who was drawn)", sv);
    r = await p.evaluate(() => { TBT.to = 3; TBT.sc = [2, 0]; TBT.st = "rally"; TBT.pointBy = -1; TBT.last = 0; TBT.bn = [0, 1]; tbtPoint(0, "miss"); const a = TBT.st; for (let i = 0; i < 300 && TBT.st === "point"; i++) tbtStep(1 / 60); return { a, st: TBT.st, sc: TBT.sc.join() }; });
    ok(r.a === "point" && r.st === "over" && r.sc === "3,0", "the point that reaches the limit ends the match", r);
    await sleep(1300); const mo = await modal(p); ok(mo && /VICTORY/i.test(mo.t) && /3 : 0/.test(mo.txt) && mo.btns.length === 2, "the result window: victory, the score, Play again / Menu", mo);
    if (SHOT) await p.screenshot({ path: path.join(SHOT, "02_result.png") });
    await clickBtn(p, "Play again"); await sleep(500); ok(await p.evaluate(() => TBT.on && TBT.sc.join() === "0,0" && TBT.to === 3 && TBT.mode === "bot" && !document.getElementById("modal").classList.contains("on")), "Play again: a new match, the same length, 0:0");
    ok(await p.evaluate(() => { const b = document.getElementById("tbBan"); return !!b; }), "(the banner of a point exists)");

    // ------------------------------------------------------------------ the bot
    const spd = lv => p.evaluate(([lv, HS]) => { const hs = eval(HS); tbtOpen({ mode: "bot", lv, to: 99 }); TBT.tok++; cancelAnimationFrame(TBT.raf); TBT.seed = 11; tbtReset(1); let top = 0, pts = 0; for (let i = 0; i < 3600; i++) { hs(false); tbtStep(1 / 60); top = Math.max(top, Math.hypot(TBT.p[1].vz, TBT.p[1].vl)); } return { top, pts: TBT.sc.join() }; }, [lv, HS]);
    const se = await spd("easy"), sm = await spd("mid"), sh = await spd("hard");
    ok(se.top <= 330 * 1.01 && sm.top <= 700 * 1.01 && sh.top <= 900 * 1.01 && se.top > 100 && sh.top > sm.top && sm.top > se.top, "the bot's paddle is as fast as its level says (easy 330, mid 700, hard 900 cm/s at most: Dec 6, the ball is slower now, so the bot's racket is faster to keep up) and it moves", [se, sm, sh]);
    const ret = lv => p.evaluate(([lv, HS]) => { const hs = eval(HS); let back = 0, N = 30; for (let i = 0; i < N; i++) { tbtOpen({ mode: "bot", lv, to: 99 }); TBT.tok++; cancelAnimationFrame(TBT.raf); TBT.seed = 1000 + i * 7; tbtReset(0); TBT.first = 0; TBT.sc = [0, 0]; tbtServe(); for (let k = 0; k < 600 && TBT.st !== "point" && TBT.rally < 2; k++) { hs(true, 40, 230); tbtStep(1 / 60); } if (TBT.rally >= 2) back++; } return { back, N }; }, [lv, HS]);
    const re = await ret("easy"), rm = await ret("mid"), rh = await ret("hard");
    ok(rh.back >= 26 && rm.back >= 22 && re.back >= 15 && rh.back > re.back && rm.back > re.back - 1, "the bot returns my serve: hard almost always, mid mostly, easy less often", [re, rm, rh]);
    const idle = lv => p.evaluate(([lv, HS]) => { const hs = eval(HS); let won = 0, over = 0; const N = 10; for (let g = 1; g <= N; g++) { tbtOpen({ mode: "bot", lv, to: 5 }); TBT.tok++; cancelAnimationFrame(TBT.raf); TBT.seed = 31 * g; tbtReset(0); for (let i = 0; i < 60 * 240 && TBT.st !== "over"; i++) { hs(false); tbtStep(1 / 60); } if (TBT.st === "over") over++; if (TBT.sc[0] > TBT.sc[1]) won++; } return { won, over, N }; }, [lv, HS]);
    const ie = await idle("easy"), im = await idle("mid"), ih = await idle("hard");
    ok(ie.over === 10 && im.over === 10 && ih.over === 10 && ie.won <= 3 && im.won === 0 && ih.won === 0, "a human who does not move loses to the bot (the easy bot can lose a match to its own missed serves, 3 in 10 at most; mid and hard never)", [ie, im, ih]);
    const oracle = lv => p.evaluate(([lv, HS]) => { const hs = eval(HS); let w = 0, rallyMax = 0, N = 4; for (let g = 0; g < N; g++) { tbtOpen({ mode: "bot", lv, to: 5 }); TBT.tok++; cancelAnimationFrame(TBT.raf); TBT.seed = 50 + g * 13; tbtReset(g % 2); for (let i = 0; i < 60 * 400 && TBT.st !== "over"; i++) { hs(true, 40, 250); if (TBT.last === 1 && TBT.b.vx < 0 && TBT.st === "rally" && TBT.path && TBT.pathK === 0) { const pr = tbtNear(TBT.path, 0, 25); if (pr) { const P = TBT.p[0]; P.tz = pr.z; P.tlx = 25; P.hz = 40; P.hy = 250; P.hs = 0.1; } } rallyMax = Math.max(rallyMax, TBT.rally); tbtStep(1 / 60); } if (TBT.sc[0] > TBT.sc[1]) w++; } return { w, N, rallyMax }; }, [lv, HS]);
    const oe = await oracle("easy"), oh = await oracle("hard");
    ok(oe.w >= 3 && oe.rallyMax >= 4 && oh.rallyMax >= 4, "a human whose finger goes where the ball comes (25 cm in front of the base line) beats the easy bot, and long rallies happen even with the hard one", [oe, oh]);
    const guide = await p.evaluate(HS => { const hs = eval(HS); const o = {}; for (const lv of ["easy", "hard"]) { tbtOpen({ mode: "bot", lv, to: 99 }); TBT.tok++; cancelAnimationFrame(TBT.raf); TBT.seed = 77; tbtReset(0); let seen = 0; for (let i = 0; i < 60 * 12; i++) { hs(true, 40, 230); tbtStep(1 / 60); if (TBT.guide) seen++; } o[lv] = seen; } return o; }, HS);
    ok(guide.easy > 10 && guide.hard === 0, "the ring that shows where the ball comes is there on easy (and mid) and not on hard", guide);
    await p.evaluate(() => tbtClose()); ok(await p.evaluate(() => !document.getElementById("tbScr").classList.contains("on") && !TBT.on), "the exit closes the table");

    // ------------------------------------------------------------------ two on one phone, then the turned page
    await p.evaluate(() => { tbtOpen({ mode: "local", to: 3 }); TBT.tok++; cancelAnimationFrame(TBT.raf); });
    const two = await p.evaluate(() => { const w = document.getElementById("tbWrap"), pt = (x, y, z) => { const c = tbtProj(x, y, z), m = [...w.querySelectorAll(".hk-m")].map(i => i.getBoundingClientRect()); return [m[0].left + c[0] / 1280 * (m[1].left - m[0].left) + c[1] / 720 * (m[2].left - m[0].left), m[0].top + c[0] / 1280 * (m[1].top - m[0].top) + c[1] / 720 * (m[2].top - m[0].top)]; };
      const ev = (type, id, x, y, z) => { const q = pt(x, y, z); w.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: q[0], clientY: q[1], bubbles: true, cancelable: true })); };
      TBT.st = "point"; TBT.stT = 1e9; TBT.b = { x: 0, y: -80, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };   // (no rules: the rackets just follow the fingers)
      ev("pointerdown", 21, -162 + 20, 22, -40); ev("pointerdown", 22, 162 - 50, 22, 30); ev("pointermove", 21, -162 + 45, 22, -20); ev("pointermove", 22, 162 - 35, 22, 55);
      for (let i = 0; i < 50; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); }
      const out = { a: [TBT.p[0].z, TBT.p[0].lx, TBT.p[0].y], b: [TBT.p[1].z, TBT.p[1].lx, TBT.p[1].y], map: JSON.stringify(TBT.ptr) }; ev("pointerup", 21, 0, 0, 0); ev("pointerup", 22, 0, 0, 0); out.after = JSON.stringify(TBT.ptr); return out; });
    ok(Math.abs(two.a[0] + 20) < 1.5 && Math.abs(two.a[1] - 45) < 1.5 && Math.abs(two.a[2] - 22) < 0.5 && Math.abs(two.b[0] - 55) < 1.5 && Math.abs(two.b[1] - 35) < 1.5 && Math.abs(two.b[2] - 22) < 0.5 && two.after === "{}", "two fingers on the table: the one low on the screen moves my paddle (across -20, 45 cm in front of its base line), the one high on the screen the far paddle (across 55, 35 cm in front of ITS base line), each on its own; neither paddle rises", two);
    await p.evaluate(() => tbtClose()); await close();
    const R = await open({ width: 412, height: 915 }); const P = R.p;
    await P.evaluate(() => { toMenu("mini"); tbtOpen({ mode: "bot", lv: "easy", to: 7 }); TBT.tok++; cancelAnimationFrame(TBT.raf); tbtReset(0); }); await sleep(900);
    const rf = await P.evaluate(() => { const r = document.getElementById("tbWrap").getBoundingClientRect(); return { fits: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, rot: document.documentElement.classList.contains("rot") }; });
    ok(rf.fits && rf.rot, "on the turned page (a portrait phone, the page turned 90 degrees) the table fits the phone", rf);
    const scr2 = (x, y, z) => P.evaluate(([x, y, z]) => { const c = tbtProj(x, y, z), m = [...document.querySelectorAll("#tbWrap .hk-m")].map(i => i.getBoundingClientRect()); return [m[0].left + c[0] / 1280 * (m[1].left - m[0].left) + c[1] / 720 * (m[2].left - m[0].left), m[0].top + c[0] / 1280 * (m[1].top - m[0].top) + c[1] / 720 * (m[2].top - m[0].top)]; }, [x, y, z]);
    await P.evaluate(() => { TBT.st = "point"; TBT.stT = 1e9; TBT.b = { x: 0, y: -80, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }; });
    for (const [z, lx] of [[-60, 20], [70, 55], [0, 35], [30, 120]]) { const s = await scr2(-162 + lx, 22, z); await P.mouse.move(s[0], s[1]); await P.mouse.down(); await sleep(80); const t = await P.evaluate(() => { for (let i = 0; i < 40; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); } return { z: TBT.p[0].z, lx: TBT.p[0].lx }; }); await P.mouse.up(); ok(Math.abs(t.z - z) < 2 && Math.abs(t.lx - lx) < 2, `the turned page: a finger at (across ${z}, ${lx} cm in front of the base line) takes the paddle there`, t); }
    await P.evaluate(() => { TBT.st = "rally"; TBT.last = 1; TBT.bn = [1, 0]; TBT.b = { x: -60, y: 25, z: 20, vx: -200, vy: 40, vz: -30 }; tbtDraw(); }); if (SHOT) await P.screenshot({ path: path.join(SHOT, "03_turned.png") });
    await R.close();
    ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} srv.close(); process.exit(fail ? 1 : 0);
})();
