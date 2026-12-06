#!/usr/bin/env node
// Table tennis: can a finger that CHASES THE BALL return it, and does the racket go where the finger points ON THE TABLE?  node tools/test_tennis_finger.js   (B8_ROOT=<repo copy>; about 1.5 minutes, one browser, no server)
// The owner (Nov 28, 3rd message of the day about the table tennis): "returning is made far too hard: when I want to return the ball the racket flies up and stays up".  What was measured first (the racket was in an
// upright plane at MY end, the nearest to the camera, the ball comes from far away; the camera looks DOWN on the table): the screen point where the ball is, read through the racket's plane, is far higher than the place where
// the ball will be when it arrives: a finger ON the ball asked for a racket 120, 116, 108, 93, 69 cm up (the racket stopped at 80 cm), the ball came at 29 - 38 cm: the racket went to the top and stayed there until the last
// 0.1 s; a finger that follows the ball returned 5 % (easy), 0 % (mid), 0 % (hard) of the balls.  Nov 29 an assist (tbtFingerTarget: the finger read against the ball's path on the screen) made it playable.
// Dec 4, later (the owner: "when the opponent puts the ball just in front of the net the racket rises up instead of going next to it: it must not be able to go up; if I push the racket toward the net it must go toward
// the net, if I pull down it must go away from the net; make it EASY for me, but like real table tennis"): the old reading and its assist are GONE, the cause is gone with them.  A finger is a point ON THE TABLE now: its
// screen spot is read through the camera onto the plane of the racket's head when it is ready (22 cm over the table), so a finger higher on the screen is farther along the table (toward the net), one lower down is nearer to
// me, across is across; the racket stands there; its HEIGHT is not the finger's, it rises and falls to the ball by itself (the core: tbtGoal); and a player's racket is kept inside the stretch of the flight it can play
// (tbtStretch), so a thumb that is a little too far forward or back still has the racket where the ball goes.
// What is checked (pro_g_tennis.js: tbtFingerSet / tbtHand / tbtFingerApply, with the core): a finger on a spot of the table puts the racket exactly there, for both rackets (two on one phone), and no finger, wherever it is
// on the screen, lifts the racket; a finger that FOLLOWS the ball's picture (a lagging thumb, off by 30 - 50 px) returns it, also with the thumb 45 px above or below the ball (the depth is helped); a finger that waits at the table
// spot where the ball will come returns 90 % and more; a finger parked at the corner returns nothing (the help is not a magnet); a swipe ACROSS the ball's line steers it at any depth the racket stands at; a lifted finger leaves
// the racket at the middle by itself; the prediction (tbtPath / tbtCross) is the flight the game really makes; the live frame loop works with a real tap and a finger on the ball.
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
(async () => {
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", hasTouch: true, isMobile: true }), p = await ctx.newPage();
  p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
  await p.addInitScript(() => { window.__WZ_OFF = true; window.__TB3_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" })); });
  await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
  await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
  await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
  await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.toast = () => {}; });
  await sleep(1500);
  try {
    await p.evaluate(() => {
      window.T_fresh = (o, seed) => { tbtOpen(o); TBT.tok++; cancelAnimationFrame(TBT.raf); TBT.seed = seed || 4242; tbtReset(0); TBT.marks = []; TBT.sfxAt = 0; };
      // a finger made of REAL pointer events: canvas coordinates (1280 x 720) -> the page, through the three marks at the canvas' corners
      window.T_ev = (type, id, cx, cy) => { const w = document.getElementById("tbWrap"), m = [...w.querySelectorAll(".hk-m")].map(i => i.getBoundingClientRect());
        const x = m[0].left + cx / 1280 * (m[1].left - m[0].left) + cy / 720 * (m[2].left - m[0].left), y = m[0].top + cx / 1280 * (m[1].top - m[0].top) + cy / 720 * (m[2].top - m[0].top);
        w.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true })); };
      // the canvas point of a spot of the table (racket k's lx cm in front of its base line, z across) on the plane of the racket's head: where a finger on that spot of the picture is
      window.T_tab = (k, lx, z) => tbtProj(tbtXr(k, lx), TBT_K.hr, z);
      // my serve when it is my turn (a human serves with a tap that tosses the ball and a swipe at it as it falls; the match waits for him): the finger taps, then swipes at the falling ball
      window.T_hs = () => { if (TBT.st !== "serve" || !TBT.humanServe) return; const P = TBT.p[TBT.srv]; P.tz = 0; if (!TBT.tossed) { P.ask = 1; return; }
        if (TBT.b.vy < 0) { P.hz = 0; P.hy = 220; P.hs = 0.1; P.pkZ = 0; P.pkY = 220; P.pkM = 220; P.pkT = 0.16; } };
      // N balls of the bot against a finger of a model: "chase" (lands on the ball's picture after 0.18 - 0.30 s and follows it lag seconds late, off px beside it and dy px lower), "wait" (waits at the table spot where
      // the ball will come, off px beside it), "far" (rests at the corner of the screen)
      window.T_balls = (lv, model, N, seed, lag, off, dy) => {
        let rs = 777 + seed; const rnd = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff; };
        T_fresh({ mode: "bot", lv, to: 99999 }, seed);
        const st = { balls: 0, returned: 0 }; let fing = null, react = 0, offs = [0, 0], hist = [], pending = false, pos = null;
        for (let i = 0; i < 900000 && st.balls < N; i++) {
          const dt = 1 / 60, b0 = TBT.b, bs = tbtProj(b0.x, b0.y, b0.z); hist.push([TBT.t, bs[0], bs[1]]); if (hist.length > 60) hist.shift();
          if (fing) { let tx, ty;
            if (model === "chase") { const tt = TBT.t - lag; let h = hist[0]; for (const e of hist) if (e[0] <= tt) h = e; tx = h[1] + offs[0]; ty = h[2] + offs[1] + (dy || 0); } else { tx = fing.rx; ty = fing.ry; }
            const ddx = tx - pos[0], ddy = ty - pos[1], d = Math.hypot(ddx, ddy), cap = 3000 * dt; if (d > cap) { pos[0] += ddx / d * cap; pos[1] += ddy / d * cap; } else { pos[0] = tx; pos[1] = ty; } T_ev("pointermove", 77, pos[0], pos[1]); }
          if (pending && TBT.t >= react) { pending = false; const bb = TBT.b; let sx, sy;
            if (model === "chase") { const q = tbtProj(bb.x, bb.y, bb.z); sx = q[0] + offs[0]; sy = q[1] + offs[1] + (dy || 0); fing = {}; }
            else if (model === "wait") { const pr = tbtNear(tbtPath(0), 0, TBT_K.pl); if (pr) { const q = tbtProj(pr.x, TBT_K.hr, pr.z); sx = q[0] + offs[0]; sy = q[1] + offs[1]; fing = { rx: sx, ry: sy }; } }
            else { const pr = tbtNear(tbtPath(0), 0, TBT_K.pl); sx = pr && pr.z > 0 ? 60 : 1220; sy = 690; fing = { rx: sx, ry: sy }; }   // (parked in the corner on the side opposite to where the ball comes)
            if (fing) { pos = [sx, sy]; T_ev("pointerdown", 77, sx, sy); } }
          const l0 = TBT.last, s0 = TBT.st; T_hs(); tbtFingerApply(dt); tbtStep(dt);
          if (TBT.st === "rally" && TBT.last === 1 && l0 !== 1) { st.balls++; pending = true; react = TBT.t + 0.18 + rnd() * 0.12; offs = [(rnd() - 0.5) * 2 * off, (rnd() - 0.5) * 2 * off]; if (fing) { T_ev("pointerup", 77, pos[0], pos[1]); fing = null; } }
          if (s0 === "rally" && TBT.last === 0 && l0 === 1) { st.returned++; if (fing) { T_ev("pointerup", 77, pos[0], pos[1]); fing = null; } pending = false; }
          if (s0 === "rally" && TBT.st === "point") { if (fing) { T_ev("pointerup", 77, pos[0], pos[1]); fing = null; } pending = false; }
          if (TBT.st === "over") break; }
        if (fing) T_ev("pointerup", 77, pos[0], pos[1]);
        st.rate = +(st.returned / Math.max(1, st.balls)).toFixed(2); return st; };
      // two on one phone: N balls come to the FAR racket (the top half of the screen); the finger lands on the ball's picture after 0.18 - 0.30 s and follows it lag seconds late, off px beside it
      window.T_far = (N, seed, lag, off) => {
        let rs = 4000 + seed; const rnd = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff; }; const st = { n: 0, hit: 0, ptr: 0 };
        for (let n = 0; n < N; n++) {
          T_fresh({ mode: "local", to: 99 }, seed + n); TBT.st = "rally"; TBT.plan = null; TBT.net = false; TBT.last = 0; TBT.rally = 5; TBT.bn = [0, 1]; TBT.sc = [0, 0];
          Object.assign(TBT.b, { x: 50 + rnd() * 30, y: 30 + rnd() * 30, z: (rnd() - 0.5) * 110, vx: 100 + rnd() * 60, vy: (rnd() - 0.5) * 80, vz: (rnd() - 0.5) * 80 });   // (a ball that has just come over the net is 30 - 60 cm up: its picture, with 30 px of sloppiness, is well above the mid-line that tells the far player's finger from mine)
          const hist = [], react = 0.18 + rnd() * 0.12, ox = (rnd() - 0.5) * 2 * off, oy = (rnd() - 0.5) * 2 * off; let fing = false, pos = null;
          for (let i = 0; i < 150 && TBT.st === "rally" && TBT.last === 0; i++) { const t = i / 60, bb = TBT.b, bs = tbtProj(bb.x, bb.y, bb.z); hist.push([t, bs[0], bs[1]]);
            if (t >= react) { const tt = t - lag; let h = hist[0]; for (const e of hist) if (e[0] <= tt) h = e; pos = [h[1] + ox, h[2] + oy]; if (!fing) { T_ev("pointerdown", 66, pos[0], pos[1]); fing = true; if (TBT.ptr[66] === 1) st.ptr++; } else T_ev("pointermove", 66, pos[0], pos[1]); }
            tbtFingerApply(1 / 60); tbtStep(1 / 60); }
          if (fing) T_ev("pointerup", 66, pos[0], pos[1]);
          st.n++; if (TBT.last === 1) st.hit++; }
        return st; };
    });

    // ------------------------------------------------------------------ 1) a finger is a point ON THE TABLE: the racket goes there, for both rackets; up the screen = toward the net; no finger lifts the racket
    const map = await p.evaluate(() => {
      T_fresh({ mode: "bot", lv: "mid", to: 99 }, 5); TBT.st = "point"; TBT.stT = 1e9; TBT.b = { x: 0, y: -80, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };   // (no rules: the racket just follows the finger)
      const P = TBT.p[0], settle = n => { for (let i = 0; i < n; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); } }, o = { pts: [], row: [], loc: [] };
      const at = (k, lx, z, id) => { const c = T_tab(k, lx, z), Q = TBT.p[k]; T_ev("pointerdown", id, c[0], c[1]); settle(40); const r = { want: [lx, z], lx: +Q.lx.toFixed(1), z: +Q.z.toFixed(1), y: +Q.y.toFixed(1), cy: +c[1].toFixed(0) }; T_ev("pointerup", id, c[0], c[1]); settle(2); return r; };
      for (const [lx, z] of [[20, -60], [36, 0], [40, 55], [80, -70], [120, 30], [148, 0]]) o.pts.push(at(0, lx, z, 41));
      for (const lx of [20, 40, 60, 90, 120]) o.row.push(at(0, lx, 20, 42));   // (the same line across, farther and farther toward the net)
      // two on one phone: the far racket's base line is at the far end: its lx counts from there toward the net, so a finger LOWER on the screen is farther toward the net for it
      T_fresh({ mode: "local", to: 99 }, 6); TBT.st = "point"; TBT.stT = 1e9; TBT.b = { x: 0, y: -80, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };
      for (const [lx, z] of [[24, 0], [50, -30], [100, 45]]) o.loc.push(at(1, lx, z, 43));
      return o; });
    ok(map.pts.every(r => Math.abs(r.lx - r.want[0]) < 1.5 && Math.abs(r.z - r.want[1]) < 1.5 && Math.abs(r.y - 22) < 0.5), "a finger on a spot of the table (20 .. 148 cm in front of the base line, -70 .. 55 across) takes the racket exactly there and its height stays 22 cm", map.pts);
    ok(map.row.every((r, i) => Math.abs(r.lx - [20, 40, 60, 90, 120][i]) < 1.5) && map.row.every((r, i) => i === 0 || (r.cy < map.row[i - 1].cy && r.lx > map.row[i - 1].lx)), "up the screen = toward the net: five fingers on one line across, each higher on the screen than the one before, put the racket 20, 40, 60, 90, 120 cm along the table", map.row);
    ok(map.loc.every(r => Math.abs(r.lx - r.want[0]) < 1.5 && Math.abs(r.z - r.want[1]) < 1.5 && Math.abs(r.y - 22) < 0.5), "two on one phone: a finger on a spot of the table moves the FAR racket there the same way (its lx counts from the far end toward the net)", map.loc);
    const lift = await p.evaluate(() => {
      // a ball is coming (the bot has just hit it, it is still on his half 0.2 s later): wherever the finger is on the screen, the racket's height is the ball's height where the racket stands, never the finger's
      const out = []; for (const [cx, cy] of [[640, 8], [30, 20], [1250, 15], [640, 360], [200, 600], [640, 712], [1100, 330], [400, 100]]) {
        T_fresh({ mode: "bot", lv: "mid", to: 99 }, 8); TBT.st = "rally"; TBT.plan = null; TBT.net = false; TBT.last = 1; TBT.rally = 5; TBT.bn = [0, 0]; TBT.sc = [0, 0];
        Object.assign(TBT.b, { x: 60, y: 35, z: 10, vx: -200, vy: 0, vz: 0 }); const P = TBT.p[0]; T_ev("pointerdown", 44, cx, cy); let ymax = 0;
        for (let i = 0; i < 12; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); ymax = Math.max(ymax, P.y); }
        const c = TBT.path && tbtCross(TBT.path, 0, P.lx), want = c ? Math.max(tbtYmin(P.lx), Math.min(80, c.y)) : 22; T_ev("pointerup", 44, cx, cy);
        out.push({ cx, cy, y: +P.y.toFixed(1), want: +want.toFixed(1), ymax: +ymax.toFixed(1), lx: +P.lx.toFixed(0), live: TBT.st === "rally" && TBT.last === 1 }); }
      return out; });
    ok(lift.every(r => r.live && Math.abs(r.y - r.want) < 2 && r.ymax <= 80.01), "a finger ANYWHERE on the screen (the top edge, the corners, the middle, the bottom edge) leaves the racket's height to the ball: it is the ball's height where the racket stands (the owner's 'it flies up' is gone)", lift);

    // ------------------------------------------------------------------ 2) a finger that FOLLOWS the ball's picture returns it
    const ch = await p.evaluate(() => { const o = {};
      for (const lv of ["easy", "mid", "hard"]) o[lv] = T_balls(lv, "chase", 30, 5000 + lv.length, 0.1, 30, 0);
      const lag2 = lv => { const a = T_balls(lv, "chase", 60, 78, 0.15, 40, 0), c = T_balls(lv, "chase", 60, 178, 0.15, 40, 0); return { balls: a.balls + c.balls, returned: a.returned + c.returned, rate: +((a.returned + c.returned) / (a.balls + c.balls)).toFixed(2) }; };   // (120 balls: 30 are too few for a rate near the line - the rate of one seed of 30 swings 53 - 73 %)
      o.laggy = { easy: lag2("easy"), mid: lag2("mid") };
      o.above = { easy: T_balls("easy", "chase", 30, 81, 0.1, 20, -45), mid: T_balls("mid", "chase", 30, 82, 0.1, 20, -45) };
      o.below = { easy: T_balls("easy", "chase", 30, 83, 0.1, 20, 45), mid: T_balls("mid", "chase", 30, 84, 0.1, 20, 45) };
      return o; });
    if (process.env.VERBOSE) console.log("chase:", JSON.stringify({ easy: ch.easy.rate, mid: ch.mid.rate, hard: ch.hard.rate, laggy: [ch.laggy.easy.rate, ch.laggy.mid.rate], above: [ch.above.easy.rate, ch.above.mid.rate], below: [ch.below.easy.rate, ch.below.mid.rate] }));
    ok(ch.easy.rate >= 0.85 && ch.mid.rate >= 0.85 && ch.hard.rate >= 0.7, "a finger that follows the ball (0.1 s late, 30 px beside it, lands 0.18 - 0.3 s after the hit) returns 85 % (easy), 85 % (mid), 70 % (hard) of the balls", { easy: ch.easy, mid: ch.mid, hard: ch.hard });
    ok(ch.laggy.easy.rate >= 0.65 && ch.laggy.mid.rate >= 0.55, "...a slower, sloppier finger (0.15 s late, 40 px off) still returns 65 % (easy) and 55 % (mid) of 120 balls; measured over 240 balls 77 / 63 % (the same as before the racket was kept over the table); 0.2 s late and 50 px off: 70 / 43 % (the finger must really follow: the racket obeys it, nothing aims for the player)", ch.laggy);
    ok(ch.above.easy.rate >= 0.8 && ch.above.mid.rate >= 0.8 && ch.below.easy.rate >= 0.8 && ch.below.mid.rate >= 0.8, "...and a thumb 45 px ABOVE or BELOW the ball's picture (a depth error of 40 cm and more: the racket is kept where the ball can be played) returns 80 % and more", { above: ch.above, below: ch.below });

    // ------------------------------------------------------------------ 3) a finger that waits at the table spot where the ball will come returns it; a parked finger returns nothing
    const wait = await p.evaluate(() => ({ easy: T_balls("easy", "wait", 30, 91, 0, 15, 0), mid: T_balls("mid", "wait", 30, 92, 0, 15, 0), hard: T_balls("hard", "wait", 30, 93, 0, 15, 0) }));
    if (process.env.VERBOSE) console.log("wait:", JSON.stringify({ easy: wait.easy.rate, mid: wait.mid.rate, hard: wait.hard.rate }));
    ok(wait.easy.rate >= 0.9 && wait.mid.rate >= 0.9 && wait.hard.rate >= 0.9, "a finger that waits at the spot of the table where the ball will come (15 px off) returns 90 % and more of the balls at every level", wait);
    const parked = await p.evaluate(() => ({ mid: T_balls("mid", "far", 20, 95, 0, 0, 0) }));
    if (process.env.VERBOSE) console.log("parked:", JSON.stringify(parked));
    ok(parked.mid.rate <= 0.1, "a finger parked at the corner of the screen returns nothing (it is not a magnet: the racket is only helped to be where the ball can be played, across the table the finger decides)", parked);

    // ------------------------------------------------------------------ 4) a swipe ACROSS the ball's line still steers the ball, at any depth the racket stands at (the aim of the swing is kept)
    const sw = await p.evaluate(() => {
      const run = (dir, lx) => {
        T_fresh({ mode: "bot", lv: "mid", to: 99 }, 21); TBT.st = "rally"; TBT.plan = null; TBT.net = false; TBT.last = 1; TBT.bn = [1, 0]; TBT.sc = [0, 0]; Object.assign(TBT.b, { x: -60, y: 27, z: 0, vx: -250, vy: 90, vz: 0 });   /* (Dec 6, gravity 300: vy 90 is the ball that is about 40 cm up where the racket meets it at any depth, as vy 160 was at gravity 760) */
        const ta = tbtCross(tbtPath(0), 0, lx), lead = Math.max(0, Math.round((ta ? ta.t : 0.3) * 60) - 8), P = TBT.p[0], at = dz => T_tab(0, lx, dz);   // (the finger rests 40 cm beside the ball's line at that depth and sweeps (5 cm a frame, about 300 cm/s) through it as the ball comes)
        let c = at(-dir * 40); T_ev("pointerdown", 31, c[0], c[1]); for (let i = 0; i < lead; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); }
        let hit = false, ymax = 0, at0 = null; for (let i = 0; i < 40 && TBT.last === 1; i++) { c = at(-dir * 40 + dir * 5 * (i + 1)); T_ev("pointermove", 31, c[0], c[1]); tbtFingerApply(1 / 60); tbtStep(1 / 60); ymax = Math.max(ymax, P.y); if (TBT.last === 0) { hit = true; at0 = P.ex; } }
        T_ev("pointerup", 31, 0, 0); let l = null; if (hit) { let x = TBT.b.x, y = TBT.b.y, z = TBT.b.z, vx = TBT.b.vx, vy = TBT.b.vy, vz = TBT.b.vz; for (let i = 0; i < 4000; i++) { vy -= TBT_G / 480; x += vx / 480; y += vy / 480; z += vz / 480; if (y <= TBT_R && vy < 0) { l = { x: +x.toFixed(0), z: +z.toFixed(0) }; break; } } }
        return { hit, land: l, depth: at0 === null ? null : +at0.toFixed(0), ymax: +ymax.toFixed(0) }; };
      return { r20: run(1, 20), l20: run(-1, 20), r40: run(1, 40), l40: run(-1, 40), r70: run(1, 70), l70: run(-1, 70) }; });
    ok(sw.r20.hit && sw.r20.land && sw.r20.land.z > 25 && sw.l20.hit && sw.l20.land && sw.l20.land.z < -25, "a finger swept right / left across the ball's line, 20 cm in front of the base line (the racket's furthest back: 7 cm behind the table's end), sends the ball right / left", sw);
    ok(sw.r40.hit && sw.r40.land && sw.r40.land.z > 20 && sw.l40.hit && sw.l40.land && sw.l40.land.z < -20 && sw.r70.hit && sw.r70.land && sw.r70.land.z > 20 && sw.l70.hit && sw.l70.land && sw.l70.land.z < -20, "...and swept at 40 cm and at 70 cm along the table (the racket meets the ball there) the swipe still steers", sw);
    ok(Math.abs(sw.r20.depth - 20) < 5 && Math.abs(sw.r40.depth - 40) < 8 && Math.abs(sw.r70.depth - 70) < 8 && sw.r20.ymax < 45 && sw.r40.ymax < 45 && sw.r70.ymax < 45, "...the ball was struck at the depth of the finger, give or take the 6 cm the racket keeps in front of the ball's own depth (the racket stands where the finger is) and the racket stayed at the ball's height (a swipe across is not a lift)", sw);

    // ------------------------------------------------------------------ 5) a lifted finger leaves the racket at the middle by itself
    const nr = await p.evaluate(() => {
      T_fresh({ mode: "bot", lv: "mid", to: 99 }, 5); TBT.st = "point"; TBT.stT = 1e9; TBT.b = { x: 0, y: -80, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };   // (no rules: this part is about the racket's target only)
      const P = TBT.p[0], c = T_tab(0, 90, 60), o = {}, st = () => [+P.tz.toFixed(1), +P.tlx.toFixed(1)], run = n => { for (let i = 0; i < n; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); } };
      T_ev("pointerdown", 51, c[0], c[1]); run(30); o.held = st();
      T_ev("pointerup", 51, c[0], c[1]); run(20); o.at0_33 = st();   // (0.33 s after the finger left: still there)
      run(20); o.at0_66 = st();   // (it is going back now)
      run(120); o.later = st();
      // something else sets the target (a test, a bot): the middle does not take it back
      T_ev("pointerdown", 52, c[0], c[1]); tbtFingerApply(1 / 60); T_ev("pointerup", 52, c[0], c[1]); P.tz = 40; P.tlx = 50; run(90); o.other = st();
      // a finger that is held never goes back
      T_ev("pointerdown", 53, c[0], c[1]); run(120); o.held2 = st(); T_ev("pointerup", 53, c[0], c[1]);
      return o; });
    ok(Math.abs(nr.held[0] - 60) < 1.5 && Math.abs(nr.held[1] - 90) < 1.5, "a finger that is down holds the racket where it points on the table", nr);
    ok(Math.abs(nr.at0_33[0] - 60) < 1.5 && Math.abs(nr.at0_33[1] - 90) < 1.5, "...after the finger is lifted the racket stays for 0.45 s (a flick that ends a moment before the ball comes still counts)", nr);
    ok(nr.at0_66[0] < 58 && nr.at0_66[1] < 88 && nr.later[0] < 1 && nr.later[0] > -1 && Math.abs(nr.later[1] - 36) < 1, "...and then eases back to the middle of its end (z 0, 36 cm in front of the base line: over the table, its end is the table's end line) at a calm speed", nr);
    ok(nr.other[0] === 40 && nr.other[1] === 50, "...but a target that something else has set since is left alone", nr);
    ok(Math.abs(nr.held2[0] - 60) < 1.5 && Math.abs(nr.held2[1] - 90) < 1.5, "...and a finger that is held for 2 s without moving does not go back", nr);

    // ------------------------------------------------------------------ 6) two fingers on one phone: a finger on the ball in the top half returns the ball for the FAR racket
    const far = await p.evaluate(() => T_far(20, 11, 0.1, 30));
    if (process.env.VERBOSE) console.log("far:", JSON.stringify(far));
    ok(far.ptr === far.n && far.hit >= far.n * 0.85, "two on one phone: a finger that follows the ball in the top half is the far player's (its pointer is racket 1) and returns 85 % and more of the balls that come to the far racket", far);

    // ------------------------------------------------------------------ 7) the prediction (tbtPath / tbtCross) is the flight the game really makes (the racket takes its height from it, the ring and the help use it)
    const sync = await p.evaluate(() => { let n = 0, none = 0, bad = 0, lost = 0, bound = 0; const worst = { y: 0, z: 0, t: 0 };
      for (let i = 0; i < 200; i++) { T_fresh({ mode: "bot", lv: "hard", to: 99 }, 700 + i); TBT.st = "rally"; TBT.plan = null; TBT.net = false; TBT.last = 1; TBT.bn = [1, 0]; TBT.rally = 5; TBT.sc = [0, 0];
        const y = 8 + tbtRnd() * 60, z = (tbtRnd() - 0.5) * 100, lx = tbtRnd() * 120; Object.assign(TBT.b, { x: -TBT_XP + 20 + tbtRnd() * 150, y, z, vx: -200 - tbtRnd() * 380, vy: (tbtRnd() - 0.5) * 300, vz: (tbtRnd() - 0.5) * 140 });
        const P = TBT.p[0]; P.z = P.tz = 100; P.lx = P.lxp = P.tlx = lx;   // (the racket is parked at the side: nothing is struck, the ball flies as it flies)
        const xr = tbtXr(0, lx), pr = TBT.b.x > xr + 3 ? tbtCross(tbtPath(0), 0, lx) : null; if (!pr) { none++; continue; }   // (a ball that starts at or behind the plane does not come to it)
        let prev = { t: 0, x: TBT.b.x, y: TBT.b.y, z: TBT.b.z }, real = null, edge = false;
        for (let s = 0; s < 240 && !real; s++) { tbtStep(1 / 60); if (TBT.st !== "rally" || TBT.last !== 1) { edge = pr.t > s / 60 - 0.002; break; } const cur = { t: (s + 1) / 60, x: TBT.b.x, y: TBT.b.y, z: TBT.b.z };   // (the ball bounced a second time in the very frame it came to the plane: the point goes first, the same 4 ms: a boundary, not a miss of the prediction)
          if (prev.x > xr && cur.x <= xr) { const f = (prev.x - xr) / (prev.x - cur.x); real = { t: prev.t + f * (cur.t - prev.t), y: prev.y + f * (cur.y - prev.y), z: prev.z + f * (cur.z - prev.z) }; } prev = cur; }
        if (!real) { if (edge) bound++; else lost++; continue; } n++;
        const dy = Math.abs(real.y - pr.y), dz = Math.abs(real.z - pr.z), dt = Math.abs(real.t - pr.t); worst.y = Math.max(worst.y, dy); worst.z = Math.max(worst.z, dz); worst.t = Math.max(worst.t, dt); if (dy > 1 || dz > 1 || dt > 0.012) bad++; }
      return { n, none, lost, bound, bad, worst: { y: +worst.y.toFixed(2), z: +worst.z.toFixed(2), t: +worst.t.toFixed(4) } }; });
    ok(sync.n >= 100 && sync.bad === 0 && sync.lost === 0, "the point where tbtCross says the ball comes to the racket's plane is the point where the game's ball really is (200 random balls, planes 0 - 120 cm in front of the base line: within 1 cm and 12 ms)", sync);

    // ------------------------------------------------------------------ 8) the real loop (requestAnimationFrame) runs it: a finger that follows the ball, in the page, returns it
    const live = await p.evaluate(() => new Promise(res => {
      tbtOpen({ mode: "bot", lv: "easy", to: 99999 }); TBT.seed = 31; tbtReset(1); let balls = 0, ret = 0, fing = false, last = -2, tEnd = performance.now() + 32000, pos = null;
      const tick = () => { const b = TBT.b;
        if (TBT.st === "serve" && TBT.srv === 0) { const P = TBT.p[0]; if (!TBT.tossed) T_ev("pointerdown", 87, 640, 360), T_ev("pointerup", 87, 640, 360);   // (a real tap tosses the ball; then the finger swipes at it as it falls)
          else { P.tz = 0; if (b.vy < 0) { P.hz = 0; P.hy = 220; P.hs = 0.1; P.pkZ = 0; P.pkY = 220; P.pkM = 220; P.pkT = 0.16; } } }
        if (TBT.st === "rally" && TBT.last === 1 && last !== 1) { balls++; fing = false; }
        if (TBT.last === 0 && last === 1) { ret++; if (fing) { T_ev("pointerup", 88, pos[0], pos[1]); fing = false; } }
        last = TBT.last;
        if (TBT.st === "rally" && TBT.last === 1 && b.vx < 0) { const q = tbtProj(b.x, b.y, b.z); pos = [q[0], q[1] + 12]; if (!fing) { T_ev("pointerdown", 88, pos[0], pos[1]); fing = true; } else T_ev("pointermove", 88, pos[0], pos[1]); }
        if (performance.now() < tEnd && TBT.st !== "over") setTimeout(tick, 16); else { if (fing) T_ev("pointerup", 88, pos[0], pos[1]); res({ balls, ret, st: TBT.st }); } };
      tick(); }));
    if (process.env.VERBOSE) console.log("live:", JSON.stringify(live));
    ok(live.balls >= 4 && live.ret >= live.balls * 0.6, "in the live page (the real frame loop) a finger that sits on the ball returns most of the balls the easy bot sends (my own serves are a real tap and a swipe at the falling ball)", live);
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} srv.close(); process.exit(fail ? 1 : 0);
})();
