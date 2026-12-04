#!/usr/bin/env node
// Table tennis: can a finger that CHASES THE BALL return it?  node tools/test_tennis_finger.js   (B8_ROOT=<repo copy>; about 1 minute, one browser, no server)
// The owner (Nov 28, 3rd message of the day about the table tennis): "returning is made far too hard: when I want to return the ball the racket flies up and stays up".  What was measured first
// (the racket is in the plane at MY end, the nearest to the camera, the ball comes from far away; the camera looks DOWN on the table):
//  - the screen point where the ball is, read through the racket's plane, is far higher than the place where the ball will be when it arrives: a finger ON the ball asked for a racket 120, 116, 108, 93, 69 cm
//    up (the racket stops at 80 cm), the ball came at 29 - 38 cm: the racket went to the top and stayed there until the last 0.1 s
//  - a finger that follows the ball (0.1 s late, 30 px off, like a thumb) returned 5 % (easy), 0 % (mid), 0 % (hard) of the balls; a finger that waits on the ring (where the ball will come) 97 %
// What is checked (pro_g_tennis.js: tbtFingerTarget / tbtMeet / tbtFingerApply): the finger is read against the ball's PATH on the screen: on the path (or 110 px near it) the racket goes to where the ball will
// come, only the distance from the path moves it from there (a swipe ACROSS the path still steers); 300 px and more from the path it is read in the racket's plane as before; a finger on the ring gives the same
// as before; the result is never farther from the meeting point than the plain reading; a lifted finger leaves the racket at the middle by itself; two fingers on one phone work the same.
// (Nov 29: the owner's hall picture replaced the 3D pub look, the camera became flatter (fitted to the picture's table): the plain reading is far less wrong than the numbers above (53 - 75 cm for a ball that comes at
// 30 - 38 cm; a following finger returns 83 / 70 / 47 % without the assist, 97 / 93 / 97 % with it), so the checks of the plain reading say "clearly worse than the assisted one", not "hopeless".)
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
      window.T_fresh = (o, seed) => { tbtOpen(o); TBT.tok++; cancelAnimationFrame(TBT.raf); TBT.seed = seed || 4242; tbtReset(0); TBT.marks = []; TBT.sfxAt = 0; TBT.noAssist = false; };
      // a finger made of REAL pointer events: canvas coordinates (1280 x 720) -> the page, through the three marks at the canvas' corners
      window.T_ev = (type, id, cx, cy) => { const w = document.getElementById("tbWrap"), m = [...w.querySelectorAll(".hk-m")].map(i => i.getBoundingClientRect());
        const x = m[0].left + cx / 1280 * (m[1].left - m[0].left) + cy / 720 * (m[2].left - m[0].left), y = m[0].top + cx / 1280 * (m[1].top - m[0].top) + cy / 720 * (m[2].top - m[0].top);
        w.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true })); };
      // my serve when it is my turn (Dec 4: a human serves with a tap that tosses the ball and a swipe at it as it falls; the match waits for him): the racket goes under the ball, the finger taps, then swipes at it as it falls
      window.T_hs = () => { if (TBT.st !== "serve" || !TBT.humanServe) return; const P = TBT.p[TBT.srv]; P.tz = 0; P.ty = 52; if (!TBT.tossed) { P.ask = 1; return; }
        if (TBT.b.vy < 0) { P.hz = 0; P.hy = 220; P.hs = 0.1; P.pkZ = 0; P.pkY = 220; P.pkM = 220; P.pkT = 0.16; } };
      // N balls of the bot against a finger of a model: "chase" (lands on the ball after 0.18 - 0.30 s and follows it lag seconds late, off px beside it), "ring" (waits on the ring), "far" (rests at the corner of the screen)
      window.T_balls = (lv, model, N, seed, lag, off, noAssist) => {
        let rs = 777 + seed; const rnd = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff; };
        T_fresh({ mode: "bot", lv, to: 99999 }, seed); TBT.noAssist = !!noAssist;
        const st = { balls: 0, returned: 0 }; let fing = null, react = 0, offs = [0, 0], hist = [], pending = false, pos = null;
        for (let i = 0; i < 900000 && st.balls < N; i++) {
          const dt = 1 / 60, b0 = TBT.b, bs = tbtProj(b0.x, b0.y, b0.z); hist.push([TBT.t, bs[0], bs[1]]); if (hist.length > 60) hist.shift();
          if (fing) { let tx, ty;
            if (model === "chase") { const tt = TBT.t - lag; let h = hist[0]; for (const e of hist) if (e[0] <= tt) h = e; tx = h[1] + offs[0]; ty = h[2] + offs[1]; } else { tx = fing.rx; ty = fing.ry; }
            const dx = tx - pos[0], dy = ty - pos[1], d = Math.hypot(dx, dy), cap = 3000 * dt; if (d > cap) { pos[0] += dx / d * cap; pos[1] += dy / d * cap; } else { pos[0] = tx; pos[1] = ty; } T_ev("pointermove", 77, pos[0], pos[1]); }
          if (pending && TBT.t >= react) { pending = false; const bb = TBT.b; let sx, sy;
            if (model === "chase") { const q = tbtProj(bb.x, bb.y, bb.z); sx = q[0] + offs[0]; sy = q[1] + offs[1]; fing = {}; }
            else if (model === "ring") { const pr = tbtSim(TBT.b, -TBT_XP, -1); if (pr) { const q = tbtProj(-TBT_XP, pr.y, pr.z); sx = q[0] + offs[0]; sy = q[1] + offs[1]; fing = { rx: sx, ry: sy }; } }
            else { const pr = tbtSim(TBT.b, -TBT_XP, -1); sx = pr && pr.z > 0 ? 60 : 1220; sy = 690; fing = { rx: sx, ry: sy }; }   // (parked in the corner on the side opposite to where the ball comes)
            if (fing) { pos = [sx, sy]; T_ev("pointerdown", 77, sx, sy); } }
          const l0 = TBT.last, s0 = TBT.st; T_hs(); tbtFingerApply(dt); tbtStep(dt);
          if (TBT.st === "rally" && TBT.last === 1 && l0 !== 1) { st.balls++; pending = true; react = TBT.t + 0.18 + rnd() * 0.12; offs = [(rnd() - 0.5) * 2 * off, (rnd() - 0.5) * 2 * off]; if (fing) { T_ev("pointerup", 77, pos[0], pos[1]); fing = null; } }
          if (s0 === "rally" && TBT.last === 0 && l0 === 1) { st.returned++; if (fing) { T_ev("pointerup", 77, pos[0], pos[1]); fing = null; } pending = false; }
          if (s0 === "rally" && TBT.st === "point") { if (fing) { T_ev("pointerup", 77, pos[0], pos[1]); fing = null; } pending = false; }
          if (TBT.st === "over") break; }
        if (fing) T_ev("pointerup", 77, pos[0], pos[1]);
        st.rate = +(st.returned / Math.max(1, st.balls)).toFixed(2); return st; };
    });

    // ------------------------------------------------------------------ 1) the plain reading is kept where no ball comes to the racket
    const plain = await p.evaluate(() => {
      T_fresh({ mode: "bot", lv: "mid", to: 99 }, 5); const out = []; const rd = (y, z) => { const c = tbtProj(-TBT_XP, y, z); T_ev("pointerdown", 41, c[0], c[1]); const r = [TBT.p[0].tz - z, TBT.p[0].ty - y]; T_ev("pointerup", 41, c[0], c[1]); return r; };
      for (const [y, z] of [[20, -70], [60, 55], [35, 0]]) out.push({ st: "serve", d: rd(y, z) });
      TBT.st = "rally"; TBT.last = 0; TBT.bn = [0, 1]; Object.assign(TBT.b, { x: 40, y: 30, z: 0, vx: 300, vy: 10, vz: 0 });   // my own ball goes away from me
      for (const [y, z] of [[20, -70], [60, 55]]) out.push({ st: "going", d: rd(y, z) });
      return out; });
    ok(plain.every(o => Math.abs(o.d[0]) < 0.6 && Math.abs(o.d[1]) < 0.6), "no ball coming to my racket (serve, or my own ball going away): the finger is read in the racket's plane exactly as before", plain);

    // ------------------------------------------------------------------ 2) a finger far from the ball's path (300 px +) is read in the plane; on the ring it gives the same as before; on the ball it is NOT up at the top
    const far = await p.evaluate(() => {
      const res = { far: [], ring: [], ball: [], old: [] };
      for (let s = 0; s < 12; s++) {
        T_fresh({ mode: "bot", lv: ["easy", "mid", "hard"][s % 3], to: 99999 }, 300 + s); let n = 0;
        while (n < 3 && TBT.st !== "over") { const l0 = TBT.last; T_hs(); tbtStep(1 / 60); if (TBT.st === "rally" && TBT.last === 1 && l0 !== 1) { n++; for (let i = 0; i < 14; i++) tbtStep(1 / 60);   // (a ball that the bot hit 0.23 s ago: coming)
            if (!(TBT.st === "rally" && TBT.last === 1 && TBT.b.vx < 0)) break;
            const b = TBT.b, M = tbtMeet(-TBT_XP, 1, b); if (!M) continue; const q = tbtProj(-TBT_XP, M.y, M.z), bp = tbtProj(b.x, b.y, b.z);
            const rd = (cx, cy) => { T_ev("pointerdown", 43, cx, cy); const r = { z: TBT.p[0].tz, y: TBT.p[0].ty }; T_ev("pointerup", 43, cx, cy); return r; };
            // the ring: the plane reading is M itself
            const rg = rd(q[0], q[1]); res.ring.push(Math.hypot(rg.z - M.z, rg.y - M.y));
            // on the ball: the assisted target is near M, the old one (noAssist) is where the plane says
            const on = rd(bp[0], bp[1]); res.ball.push({ d: Math.hypot(on.z - M.z, on.y - M.y), y: +on.y.toFixed(0) }); TBT.noAssist = true; const o = rd(bp[0], bp[1]); TBT.noAssist = false; res.old.push({ d: Math.hypot(o.z - M.z, o.y - M.y), y: +o.y.toFixed(0), my: M.y, unclamped: tbtUnprojPlane(bp[0], bp[1], -TBT_XP).y });
            // a finger far from the path (the corner of the screen on the side OPPOSITE to where the ball comes): the plane reading
            const cx = M.z > 0 ? 40 : 1240, fr = rd(cx, 700), t0 = tbtUnprojPlane(cx, 700, -TBT_XP); res.far.push(Math.hypot(fr.z - t0.z, fr.y - t0.y)); break; } } }
      return res; });
    ok(far.far.length >= 8 && far.far.every(d => d < 0.6), "a finger far from the ball's path (the corner of the screen) is read in the racket's plane as before", far.far);
    ok(far.ring.length >= 8 && far.ring.every(d => d < 1.5), "a finger on the ring (where the ball will come) puts the racket exactly there, as before", far.ring);
    ok(far.ball.length >= 8 && far.ball.every(o => o.d < 12), "a finger ON THE BALL puts the racket within 12 cm of where the ball will come (the reach of the racket is 15.7 cm)", far.ball);
    ok(far.old.length >= 8 && far.old.filter(o => o.d > 40).length >= far.old.length * 0.7, "...the old reading put it 40 cm and more away for most balls (this is the owner's 'the racket goes up')", far.old);
    ok(far.old.filter(o => o.unclamped > o.my + 20).length >= far.old.length * 0.5, "...and (more than half of the time) the plain reading wanted a racket at least 20 cm higher than where the ball will come (with the owner's hall the camera is flatter: 53 - 75 cm for a ball that comes at 30 - 38 cm; it was 100 and more)", far.old.map(o => [+o.unclamped.toFixed(0), +o.my.toFixed(0)]));

    // ------------------------------------------------------------------ 3) the assist never makes the target farther from the meeting point than the plain reading
    const never = await p.evaluate(() => {
      let rs = 99; const rnd = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff; }; let n = 0, worse = 0, worst = 0;
      for (let s = 0; s < 14; s++) { T_fresh({ mode: "bot", lv: ["easy", "mid", "hard"][s % 3], to: 99999 }, 500 + s); let hits = 0;
        while (hits < 2 && TBT.st !== "over") { const l0 = TBT.last; T_hs(); tbtStep(1 / 60); if (TBT.st === "rally" && TBT.last === 1 && l0 !== 1) { hits++; for (let i = 0; i < 10 && TBT.st === "rally" && TBT.last === 1; i++) tbtStep(1 / 60);
          for (let f = 0; f < 5 && TBT.st === "rally" && TBT.last === 1 && TBT.b.vx < 0; f++) { const M = tbtMeet(-TBT_XP, 1, TBT.b); if (!M) break;
            for (let j = 0; j < 12; j++) { const sx = rnd() * 1280, sy = 150 + rnd() * 560, a = tbtFingerTarget(0, sx, sy); TBT.noAssist = true; const o = tbtFingerTarget(0, sx, sy); TBT.noAssist = false;
              const da = Math.hypot(a.z - M.z, a.y - M.y), dO = Math.hypot(o.z - M.z, o.y - M.y); n++; if (da > dO + 3) { worse++; worst = Math.max(worst, da - dO); } }
            for (let i = 0; i < 6; i++) tbtStep(1 / 60); } } } }
      return { n, worse, worst: +worst.toFixed(1) }; });
    if (process.env.VERBOSE) console.log("never worse:", JSON.stringify(never));
    ok(never.n > 300 && never.worse <= never.n * 0.02, "for 300+ fingers anywhere on the screen the assisted target is not (by more than 3 cm, in 98 % of them) farther from the meeting point than the plain reading", never);

    // ------------------------------------------------------------------ 4) a finger that FOLLOWS the ball returns it: the old reading did not
    const ch = await p.evaluate(() => { const o = {};
      for (const lv of ["easy", "mid", "hard"]) o[lv] = { now: T_balls(lv, "chase", 30, 5000 + lv.length, 0.1, 30, false), old: T_balls(lv, "chase", 30, 5000 + lv.length, 0.1, 30, true) };
      o.laggy = { easy: T_balls("easy", "chase", 30, 77, 0.2, 50, false), mid: T_balls("mid", "chase", 30, 78, 0.2, 50, false) };
      return o; });
    if (process.env.VERBOSE) console.log("chase now/old:", JSON.stringify({ easy: [ch.easy.now.rate, ch.easy.old.rate], mid: [ch.mid.now.rate, ch.mid.old.rate], hard: [ch.hard.now.rate, ch.hard.old.rate], laggy: [ch.laggy.easy.rate, ch.laggy.mid.rate] }));
    ok(ch.easy.now.rate >= 0.85 && ch.mid.now.rate >= 0.85 && ch.hard.now.rate >= 0.7, "a finger that follows the ball (0.1 s late, 30 px beside it, lands 0.18 - 0.3 s after the hit) returns 85 % (easy), 85 % (mid), 70 % (hard) of the balls", { easy: ch.easy.now, mid: ch.mid.now, hard: ch.hard.now });
    ok(["easy", "mid", "hard"].every(lv => ch[lv].now.rate >= ch[lv].old.rate + 0.1) && ch.easy.old.rate <= 0.9 && ch.mid.old.rate <= 0.9 && ch.hard.old.rate <= 0.9, "...the plain reading (no assist) returns clearly fewer: the assist adds 10 points and more at every level (the owner's hall made the camera flatter, so the plain reading is less wrong than the 5 / 0 / 0 % it was: about 83 / 70 / 47 % now)", { easy: ch.easy.old, mid: ch.mid.old, hard: ch.hard.old });
    ok(ch.laggy.easy.rate >= 0.8 && ch.laggy.mid.rate >= 0.6, "...a slower, sloppier finger (0.2 s late, 50 px off) still returns 80 % (easy) and 60 % (mid)", ch.laggy);
    const wait = await p.evaluate(() => ({ easy: T_balls("easy", "ring", 30, 91, 0, 15, false), mid: T_balls("mid", "ring", 30, 92, 0, 15, false), hard: T_balls("hard", "ring", 30, 93, 0, 15, false), oldMid: T_balls("mid", "ring", 30, 92, 0, 15, true) }));
    if (process.env.VERBOSE) console.log("ring:", JSON.stringify({ easy: wait.easy.rate, mid: wait.mid.rate, hard: wait.hard.rate, oldMid: wait.oldMid.rate }));
    ok(wait.easy.rate >= 0.9 && wait.mid.rate >= 0.9 && wait.hard.rate >= 0.9, "a finger that waits on the ring still returns 90 % and more of the balls at every level (the assist did not spoil the old way to play)", wait);
    const parked = await p.evaluate(() => ({ mid: T_balls("mid", "far", 20, 95, 0, 0, false) }));
    if (process.env.VERBOSE) console.log("parked:", JSON.stringify(parked));
    ok(parked.mid.rate <= 0.1, "a finger parked at the corner of the screen returns nothing (it is not a magnet: the ball is only helped to be met by a finger that goes to it)", parked);

    // ------------------------------------------------------------------ 5) a swipe ACROSS the path still steers the ball (the aim of the swing is kept)
    const sw = await p.evaluate(() => {
      const run = (dir, rowOf) => {
        T_fresh({ mode: "bot", lv: "mid", to: 99 }, 21); TBT.st = "rally"; TBT.plan = null; TBT.net = false; TBT.last = 1; TBT.bn = [1, 0]; TBT.sc = [0, 0]; Object.assign(TBT.b, { x: -60, y: 27, z: 0, vx: -250, vy: 160, vz: 0 });
        const M = tbtMeet(-TBT_XP, 1, TBT.b), ring = tbtProj(-TBT_XP, M.y, M.z), bp = tbtProj(TBT.b.x, TBT.b.y, TBT.b.z), row = rowOf === "ball" ? bp[1] : ring[1], px = c => c[0];
        const at = (dz) => [ring[0] + dz, row];   // the finger sweeps along a row of the screen: the ring's row, or the ball's own row (higher on the screen)
        const near = tbtSim(TBT.b, -TBT_XP + 30, -1, 1, -TBT_XP), lead = Math.max(0, Math.round((near ? near.t : 0.3) * 60) - 8);   // (the finger rests 150 px beside the ring and sweeps (18 px a frame, about 300 cm/s) through it as the ball is 30 cm in front of the plane)
        T_ev("pointerdown", 31, at(-dir * 150)[0], row); for (let i = 0; i < lead; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); }
        let hit = false; for (let i = 0; i < 40 && TBT.last === 1; i++) { T_ev("pointermove", 31, at(-dir * 150 + dir * 18 * (i + 1))[0], row); tbtFingerApply(1 / 60); tbtStep(1 / 60); if (TBT.last === 0) hit = true; }
        T_ev("pointerup", 31, 0, 0); let l = null; if (hit) { let x = TBT.b.x, y = TBT.b.y, z = TBT.b.z, vx = TBT.b.vx, vy = TBT.b.vy, vz = TBT.b.vz; for (let i = 0; i < 4000; i++) { vy -= TBT_G / 480; x += vx / 480; y += vy / 480; z += vz / 480; if (y <= TBT_R && vy < 0) { l = { x: +x.toFixed(0), z: +z.toFixed(0) }; break; } } }
        return { hit, land: l }; };
      return { ringR: run(1, "ring"), ringL: run(-1, "ring"), ballR: run(1, "ball"), ballL: run(-1, "ball") }; });
    ok(sw.ringR.hit && sw.ringR.land && sw.ringR.land.z > 25 && sw.ringL.hit && sw.ringL.land && sw.ringL.land.z < -25, "a finger swept right / left through the ring's row sends the ball right / left", sw);
    ok(sw.ballR.hit && sw.ballR.land && sw.ballR.land.z > 25 && sw.ballL.hit && sw.ballL.land && sw.ballL.land.z < -25, "...and swept along the BALL's own row (higher on the screen, not at the ring at all) the racket is still at the right height and the swipe still steers", sw);

    // ------------------------------------------------------------------ 6) a lifted finger leaves the racket at the middle by itself
    const nr = await p.evaluate(() => {
      T_fresh({ mode: "bot", lv: "mid", to: 99 }, 5); TBT.humanServe = false; const P = TBT.p[0], c = tbtProj(-TBT_XP, 70, 80), o = {};   // (a tap in my serve would toss the ball and a ball that falls hands the finger back: this part is about the racket's target only)
      T_ev("pointerdown", 51, c[0], c[1]); for (let i = 0; i < 30; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); } o.held = [+P.tz.toFixed(1), +P.ty.toFixed(1)];
      T_ev("pointerup", 51, c[0], c[1]); for (let i = 0; i < 20; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); } o.at0_33 = [+P.tz.toFixed(1), +P.ty.toFixed(1)];   // (0.33 s after the finger left: still there)
      for (let i = 0; i < 20; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); } o.at0_66 = [+P.tz.toFixed(1), +P.ty.toFixed(1)];   // (it is going back now)
      for (let i = 0; i < 120; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); } o.later = [+P.tz.toFixed(1), +P.ty.toFixed(1)];
      // something else sets the target (a test, a bot): the middle does not take it back
      T_ev("pointerdown", 52, c[0], c[1]); tbtFingerApply(1 / 60); T_ev("pointerup", 52, c[0], c[1]); P.tz = 40; P.ty = 50; for (let i = 0; i < 90; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); } o.other = [+P.tz.toFixed(1), +P.ty.toFixed(1)];
      // a finger that is held never goes back
      T_ev("pointerdown", 53, c[0], c[1]); for (let i = 0; i < 120; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); } o.held2 = [+P.tz.toFixed(1), +P.ty.toFixed(1)]; T_ev("pointerup", 53, c[0], c[1]);
      return o; });
    ok(Math.abs(nr.held[0] - 80) < 1 && Math.abs(nr.held[1] - 70) < 1, "a finger that is down holds the racket where the plain reading says", nr);
    ok(Math.abs(nr.at0_33[0] - 80) < 1 && Math.abs(nr.at0_33[1] - 70) < 1, "...after the finger is lifted the racket stays for 0.45 s (a flick that ends a moment before the ball comes still counts)", nr);
    ok(nr.at0_66[0] < 79 && nr.later[0] < 1 && nr.later[0] > -1 && Math.abs(nr.later[1] - 32) < 1, "...and then eases back to the middle (z 0, 32 cm up) at a calm speed", nr);
    ok(nr.other[0] === 40 && nr.other[1] === 50, "...but a target that something else has set since is left alone", nr);
    ok(Math.abs(nr.held2[0] - 80) < 1 && Math.abs(nr.held2[1] - 70) < 1, "...and a finger that is held for 2 s without moving does not go back", nr);

    // ------------------------------------------------------------------ 7) two fingers on one phone: the far racket is helped the same way
    const lo = await p.evaluate(() => {
      T_fresh({ mode: "local", to: 99 }, 8); TBT.humanServe = true; TBT.st = "rally"; TBT.plan = null; TBT.net = false; TBT.last = 0; TBT.bn = [0, 1]; TBT.sc = [0, 0]; Object.assign(TBT.b, { x: 60, y: 27, z: 10, vx: 250, vy: 160, vz: 0 });
      const M = tbtMeet(TBT_XP, -1, TBT.b), bp = tbtProj(TBT.b.x, TBT.b.y, TBT.b.z), mid = tbtProj(0, 0, 0)[1] - 40; if (!M) return { noMeet: true };
      T_ev("pointerdown", 61, bp[0], bp[1]); const k = TBT.ptr[61], t = { z: TBT.p[1].tz, y: TBT.p[1].ty }; T_ev("pointerup", 61, bp[0], bp[1]);
      TBT.noAssist = true; T_ev("pointerdown", 62, bp[0], bp[1]); const o = { z: TBT.p[1].tz, y: TBT.p[1].ty }; T_ev("pointerup", 62, bp[0], bp[1]); TBT.noAssist = false;
      return { k, onTop: bp[1] < mid, d: Math.hypot(t.z - M.z, t.y - M.y), old: Math.hypot(o.z - M.z, o.y - M.y), M: { z: +M.z.toFixed(0), y: +M.y.toFixed(0) } }; });
    ok(lo.k === 1 && lo.onTop && lo.d < 12, "two on one phone: a finger on the ball on the top half moves the FAR racket within 12 cm of where the ball will come to it", lo);
    ok(lo.old > 20, "...(the plain reading was far from it)", lo);

    // ------------------------------------------------------------------ 8) the meeting point agrees with the physics (one copy: tbtSim) and the fallbacks are safe
    const sync = await p.evaluate(() => { let n = 0, bad = 0, none = 0;
      for (let i = 0; i < 200; i++) { T_fresh({ mode: "bot", lv: "mid", to: 99 }, 700 + i); const y = 8 + tbtRnd() * 50, z = (tbtRnd() - 0.5) * 120; Object.assign(TBT.b, { x: -TBT_XP + 20 + tbtRnd() * 160, y, z, vx: -200 - tbtRnd() * 380, vy: (tbtRnd() - 0.5) * 300, vz: (tbtRnd() - 0.5) * 140 });
        const M = tbtMeet(-TBT_XP, 1, TBT.b), A = tbtSim(TBT.b, -TBT_XP, -1); if (!M) { none++; continue; } n++; if (A && A.y >= 4 && A.y <= 80 && Math.abs(A.z) <= 100 && (Math.abs(A.z - M.z) > 1e-6 || Math.abs(A.y - M.y) > 1e-6)) bad++;
        if (!(M.path.length >= 1 && M.path.every(q => Number.isFinite(q[0]) && Number.isFinite(q[1])))) bad++; }
      // a ball that will not come (into the net): no assist, the plain reading
      T_fresh({ mode: "bot", lv: "mid", to: 99 }, 5); TBT.st = "rally"; TBT.last = 1; TBT.bn = [1, 0]; Object.assign(TBT.b, { x: 30, y: 10, z: 0, vx: -300, vy: 0, vz: 0 }); const c = tbtProj(TBT.b.x, TBT.b.y, TBT.b.z), a = tbtFingerTarget(0, c[0], c[1]), p0 = tbtUnprojPlane(c[0], c[1], -TBT_XP);
      return { n, none, bad, net: Math.hypot(a.z - p0.z, a.y - p0.y) }; });
    ok(sync.n >= 120 && sync.bad === 0, "the meeting point is the same point tbtSim gives for the plane (200 random balls), and its path is finite", sync);
    ok(sync.net < 0.01, "a ball that will not come (it goes into the net): the plain reading, no assist", sync);

    // ------------------------------------------------------------------ 9) the real loop (requestAnimationFrame) runs it: a finger that follows the ball, in the page, returns it
    const live = await p.evaluate(() => new Promise(res => {
      tbtOpen({ mode: "bot", lv: "easy", to: 99999 }); TBT.noAssist = false; TBT.seed = 31; tbtReset(1); let balls = 0, ret = 0, fing = false, last = -2, tEnd = performance.now() + 32000, pos = null;
      const tick = () => { const b = TBT.b;
        if (TBT.st === "serve" && TBT.srv === 0) { const P = TBT.p[0]; if (!TBT.tossed) T_ev("pointerdown", 87, 640, 360), T_ev("pointerup", 87, 640, 360);   // (a real tap tosses the ball; then the finger swipes at it as it falls)
          else { P.tz = 0; P.ty = 52; if (b.vy < 0) { P.hz = 0; P.hy = 220; P.hs = 0.1; P.pkZ = 0; P.pkY = 220; P.pkM = 220; P.pkT = 0.16; } } }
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
