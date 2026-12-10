#!/usr/bin/env node
// Table tennis: does the SWING steer the ball, can a short ball be returned, is a human given time?  node tools/test_tennis_play.js   (B8_ROOT=<repo copy>; about 1.5 minutes, one browser, no server)
// The owner (Nov 28): "in tennis there are many errors: if I swing the racket to the left it only stands straight and goes back and forth, and to the right the same; it must be like real table tennis;
// the ball passes by itself".  What was measured on the OLD model first (a perfect player never missed a legal ball, so it was not a missed hit):
//  - the aim used the paddle's speed in the ONE frame of the contact: a finger that rests under the ring (the usual way to play) gives 0, so every return went back straight, slow and short
//  - a short ball bounced twice before it came to the paddle's plane (the plane is 25 cm behind the table end), so it was "a double bounce" the player could not touch
//  - the bots sent balls that crossed in 0.45 s (hard) with no ring: no time to answer
//  - my serve was automatic (the ball went by itself)
// Dec 4, later (the owner: "when the ball is placed in front of the net the racket rises up instead of going next to it: it must not be able to go up; if I push the racket toward the net it must go toward the net,
// if I pull down it must go away from the net; make it EASY for me, but like real table tennis, like in championships"): the racket is a point ON THE TABLE now (across, and how far along it: lx cm in front of its base line),
// its height is its own business (it rises and falls to the ball by itself), and the ball is played where the racket's FACE is (the plane it stands in), not inside a tube in front of a fixed plane.
// What is checked here (pro_g_tennis.js): the swing (the strongest swipe of the last 0.16 s) aims and powers the return; a racket meets the ball where it STANDS (at its own depth), its height follows the ball
// (a swipe up is a stroke, never a lift), a racket that is not where the ball goes does not hit it; a racket that is only held gives a soft legal push; a short slow ball is played by a racket that goes along the table
// to it (and a racket that is not at it loses the point as a double bounce); my serve is the real one (tap to toss the ball, swipe at it as it falls; a ball that is not struck is tossed again); the face of the racket turns
// toward the swing; the bots' balls leave a human time to answer; a perfect player never loses a legal ball, a human-like player (reaction 0.2-0.32 s, a noisy aim, a finger of 1000 cm/s) returns what the bots send;
// a REAL finger (pointer events) swiped through the ball steers it, and a real finger pushed up the screen to a short ball takes the racket along the table to it WITHOUT lifting it.
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", hasTouch: true, isMobile: true }), p = await ctx.newPage();
  p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
  await p.addInitScript(() => { window.__WZ_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" })); });
  await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
  await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
  await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
  await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.toast = () => {}; });
  await sleep(1500);
  try {
    // helpers that live in the page: open a stopped game, play a contact with a swing, find where a ball lands
    await p.evaluate(() => {
      window.T_fresh = (o, seed) => { tbtOpen(o); TBT.tok++; cancelAnimationFrame(TBT.raf); TBT.seed = seed || 4242; tbtReset(0); TBT.marks = []; TBT.sfxAt = 0; };
      window.T_land = bb => { let x = bb.x, y = bb.y, z = bb.z, vx = bb.vx, vy = bb.vy, vz = bb.vz, apex = y; for (let i = 0; i < 4000; i++) { vy -= TBT_G / 480; x += vx / 480; y += vy / 480; z += vz / 480; apex = Math.max(apex, y); if (y <= TBT_R && vy < 0) return { x, z, apex, speed: Math.hypot(bb.vx, bb.vy, bb.vz) }; } return null; };
      // my serve when it is my turn (a human serves with a tap and a swipe at the falling ball): the finger taps, then swipes at the ball as it falls; the racket comes to the ball by itself
      window.T_hs = (sz, sy) => { if (TBT.st !== "serve" || !TBT.humanServe) return; const P = TBT.p[TBT.srv]; P.tz = 0; if (!TBT.tossed) { P.ask = 1; return; }
        if (TBT.b.vy < 0) { P.hz = sz || 0; P.hy = sy === undefined ? 220 : sy; P.hs = 0.1; P.pkZ = P.hz; P.pkY = P.hy; P.pkM = Math.hypot(P.hz, P.hy); P.pkT = 0.16; } };
      // a ball (bounced once on my half, y0 cm up: default 22) comes to the plane of my racket and is there at te seconds, by cm over the table (default 30) and bz cm across. The racket stands lx cm in front of its base line (default TBT_K.pl = 36: where it waits)
      // with its middle pz cm across (default 0: under the ball). The finger sweeps with (sz, sy) cm/s through the ball's line during [from, until] (default: until the ball is there) and then rests: it moves the racket across and
      // is the hand's swipe (hz, hy), as the page's tbtHand makes it; the racket's height is its own. The game is stepped through the real tbtStep. Returns the first hit:
      // where it was (rel = how far in front of the base line, py = the racket's height), where the ball lands, how fast and how high it flies
      window.T_contact = o => {
        T_fresh({ mode: "bot", lv: o.lv || "mid", to: 99 }, 7); TBT.st = "rally"; TBT.plan = null; TBT.net = false; TBT.last = 1; TBT.bn = [1, 0]; TBT.sc = [0, 0]; TBT.rally = 5;
        const P = TBT.p[0], dt = 1 / 120, te = o.te || 0.2, vx = -250, y0 = o.y0 === undefined ? 22 : o.y0, yE = o.by === undefined ? 30 : o.by, vy = (yE - y0 + TBT_G / 2 * te * te) / te, lx = o.lx === undefined ? TBT_K.pl : o.lx;
        Object.assign(TBT.b, { x: tbtXr(0, lx) - vx * te, y: y0, z: o.bz || 0, vx, vy, vz: 0 });   // is at the racket's plane at te
        P.lx = P.lxp = P.tlx = lx;
        const sz = o.sz || 0, sy = o.sy || 0, from = o.from || 0, until = o.until === undefined ? te + 0.05 : o.until, move = o.sweep !== false && (sz || sy);
        // the finger is at its start so that it is at pz when the sweep ends or when the ball comes
        const endAt = Math.min(until, te); P.z = P.tz = (o.pz || 0) - (move ? sz * (endAt - from) : 0);
        let t = 0, hit = null;
        while (t < 1.2 && TBT.st === "rally") {
          if (move && t >= from && t < until) { P.tz += sz * dt; P.hz = sz; P.hy = sy; P.hs = 0.1; }
          tbtStep(dt); t += dt; if (TBT.last === 0) { hit = { t, ball: { ...TBT.b }, tl: TBT.p[0].tl, rel: TBT.fx.x + TBT_XP, py: TBT.p[0].y }; break; }
        }
        if (!hit) return { hit: false, st: TBT.st, why: TBT.why, t: +t.toFixed(2) };
        const land = T_land(hit.ball); return { hit: true, t: +hit.t.toFixed(3), rel: +hit.rel.toFixed(1), py: +hit.py.toFixed(1), land: land && { x: +land.x.toFixed(1), z: +land.z.toFixed(1), apex: +land.apex.toFixed(1), speed: +land.speed.toFixed(0) }, tl: +hit.tl.toFixed(2), wz: +hit.ball.wz.toFixed(0), ball: { x: +hit.ball.x.toFixed(1), y: +hit.ball.y.toFixed(1), z: +hit.ball.z.toFixed(1) } };
      };
    });
    const C = o => p.evaluate(o => T_contact(o), o);

    // ------------------------------------------------------------------ 1) the swing aims the ball, its speed is the power
    const L = {}; for (const v of [-500, -300, -150, 0, 150, 300, 500]) L[v] = await C({ sz: v });
    ok(Object.values(L).every(r => r.hit && r.land), "a ball that comes to a moving racket is hit every time", L);
    ok(L[-500].land.z <= -50 && L[500].land.z >= 50, "a strong swipe to the left sends the ball to the left side, to the right to the right (the corners of the table)", [L[-500].land, L[500].land]);
    ok(L[-300].land.z < -30 && L[300].land.z > 30 && L[-150].land.z < -12 && L[150].land.z > 12, "a medium swipe steers it clearly, a small one a little", [L[-300].land.z, L[300].land.z, L[-150].land.z, L[150].land.z]);
    ok(Math.abs(L[0].land.z) <= 6, "a racket that only waits under the ball sends it straight back", L[0].land);
    ok(L[-500].land.z < L[-300].land.z && L[-300].land.z < L[-150].land.z && L[-150].land.z < L[0].land.z && L[0].land.z < L[150].land.z && L[150].land.z < L[300].land.z && L[300].land.z < L[500].land.z, "the more it is swiped to a side, the further to that side the ball goes (steadily, no jump)", Object.entries(L).map(([k, r]) => [k, r.land.z]));
    ok(Math.abs(L[-300].land.z + L[300].land.z) < 6, "left and right are the same (the table has no favourite side)", [L[-300].land.z, L[300].land.z]);
    ok(L[500].land.x > L[0].land.x + 30 && L[500].land.speed > L[0].land.speed * 1.4, "a hard swipe sends the ball deeper and faster than a rest (the speed of the swipe is the power)", [L[0].land, L[500].land]);
    const up = await C({ sz: 0, sy: 450 }), dn = await C({ sz: 0, sy: -450 });
    ok(up.hit && dn.hit && up.wz < -40 && dn.wz > 40, "a swipe upward puts TOP spin on the ball (it rolls forward: wz < 0), a swipe downward BACK spin (a chop: wz > 0)", [up.wz, dn.wz]);
    ok(up.land.speed > dn.land.speed + 100 && up.land.x > dn.land.x + 40, "the top spin stroke runs fast and deep (it dives onto the table), the chop is slow and short (its back spin holds it up: it floats). Until Dec 10 a faster swipe up only lifted the ball (a high slow loop); since the owner's \"the stroke must take its power from the hand\" the swipe past a moderate one is the racket going forward", [up.land, dn.land]);

    // Dec 4, later (the owner: 'it rises instead of going next to it'): the racket is where it is - the ball is met at the depth the racket STANDS at, and the racket's height is the ball's, never the finger's
    const d36 = await C({ sweep: false }), d28 = await C({ sweep: false, lx: 28 }), d45 = await C({ sweep: false, lx: 45 }), d100 = await C({ sweep: false, lx: 100 }), back = await C({ sweep: false, lx: 18 });
    ok(d36.hit && d28.hit && d45.hit && d100.hit && Math.abs(d36.rel - 36) < 2 && Math.abs(d28.rel - 28) < 2 && Math.abs(d45.rel - 45) < 2 && Math.abs(d100.rel - 100) < 2, "a racket that is only held meets the ball where it STANDS: at its own depth (its rest depth 36, or 28, 45 or 100 cm in front of its base line), not at some other place", [d36.rel, d28.rel, d45.rel, d100.rel]);
    ok(back.hit && back.rel > 21 && back.rel < 26.5, "...a racket that stands furthest back (18 cm: 7 cm behind the table's end line) meets the ball at the table's end (25 cm: the ball is not played further back than the table's end line)", back.rel);
    const h55 = await C({ sweep: false, by: 55 }), h12 = await C({ sweep: false, by: 12 }), s450 = await C({ sz: 0, sy: 450 }), s450d = await C({ sz: 0, sy: -450 });
    ok(h55.hit && h12.hit && Math.abs(h55.py - 55) < 6 && Math.abs(h12.py - 12) < 6, "the racket's height is the ball's: it rises to a ball 55 cm up and goes down to one 12 cm over the table by itself", [h55.py, h12.py]);
    ok(s450.hit && s450d.hit && Math.abs(s450.py - 30) < 6 && Math.abs(s450d.py - 30) < 6, "a swipe up or down is a stroke, it never lifts or lowers the racket (the ball is 30 cm up, so is the racket)", [s450.py, s450d.py]);
    const beside = await C({ sweep: false, pz: 30 }), over = await C({ sweep: false, y0: 100, by: 105 });
    ok(!beside.hit && beside.st === "point" && !over.hit && over.st === "point", "a racket that is not where the ball goes (30 cm to the side, or a ball that stays 100+ cm up, over everything a racket reaches: 80 cm) does not hit it: it is the other side's point", [beside, over]);

    // ------------------------------------------------------------------ 2) the swing is the strongest swipe of the last 0.16 s: a flick that ends just before the ball comes still steers it
    const late = await C({ sz: -500, from: 0.1, until: 0.2, te: 0.3 });   // the finger stops at 0.2 s, the ball comes at 0.3 s
    const stale = await C({ sz: -500, from: 0.0, until: 0.12, te: 0.5 });   // the swipe ended 0.38 s before the ball: forgotten (the racket is only held: a soft push straight back)
    ok(late.hit && late.land.z < -20, "a flick of the finger that ended 0.1 s before the ball came still steers it", late);
    ok(stale.hit && Math.abs(stale.land.z) < 12, "a swipe that was over long before the ball came is forgotten", stale);

    // ------------------------------------------------------------------ 3) a racket that is only held gives a soft push: legal, straight back, wherever on its face the ball touches
    const offR = await C({ sweep: false, pz: 0, bz: 11 }), offL = await C({ sweep: false, pz: 0, bz: -11 });
    ok(offR.hit && offL.hit && Math.abs(offR.land.z) < 6 && Math.abs(offL.land.z) < 6 && offR.land.x > 20 && offL.land.x > 20, "a racket that is only held gives a soft push straight back to the other half, wherever on its face the ball touches (the aim is the swipe, not the spot)", [offR.land, offL.land]);

    // ------------------------------------------------------------------ 4) a short, slow ball (the one that bounces twice before the end line): a racket that is at it goes ALONG THE TABLE to it (not up) and plays it; a racket that is not at it does not
    const sh = await p.evaluate(() => {
      const run = (rz, swing) => { T_fresh({ mode: "bot", lv: "hard", to: 99 }, 9); TBT.st = "rally"; TBT.plan = null; TBT.net = false; TBT.last = 1; TBT.bn = [1, 0]; TBT.sc = [0, 0]; TBT.rally = 5;
        Object.assign(TBT.b, { x: -70, y: 10, z: 0, vx: -120, vy: 48, vz: 0 });   /* (Dec 6, gravity 300: vy 48 is the low slow ball that bounces a second time at x -123, as vy 150 did at gravity 760) */ const P = TBT.p[0]; P.z = P.tz = rz; P.lx = P.lxp = P.tlx = TBT_K.pl; let maxY = 0, maxL = 0;
        for (let i = 0; i < 600 && TBT.st === "rally" && TBT.last === 1; i++) { if (swing) { P.hz = 0; P.hy = 220; P.hs = 0.1; P.pkZ = 0; P.pkY = 220; P.pkM = 220; P.pkT = 0.16; } tbtStep(1 / 240); maxY = Math.max(maxY, P.y); maxL = Math.max(maxL, P.lx); }
        return { last: TBT.last, st: TBT.st, why: TBT.why, bn: TBT.bn.slice(), x: +TBT.b.x.toFixed(0), maxY: +maxY.toFixed(1), maxL: +maxL.toFixed(0), ball: +TBT.b.y.toFixed(0) }; };
      return { near: run(0, true), held: run(0, false), far: run(50, true), farHeld: run(50, false) };
    });
    ok(sh.near.last === 0 && sh.near.st === "rally", "a slow short ball that would bounce a second time before the end line is returned if the racket is swung at it where the ball is (the racket goes along the table to it)", sh);
    ok(sh.held.last === 0 && sh.held.st === "rally", "...a racket that is only held and is at the ball goes to it as well (a soft push)", sh.held);
    ok(sh.near.maxL > 35 && sh.held.maxL > 35 && sh.near.maxY < 35 && sh.held.maxY < 35, "...it went toward the net along the table (35+ cm in front of its base line) and did NOT rise (its height stayed under 35 cm: the ball is that low)", [sh.near, sh.held]);
    ok(sh.far.st === "point" && sh.far.why === "double" && sh.farHeld.st === "point" && sh.farHeld.why === "double", "...but a racket that is not at the ball (50 cm to the side), swung or held, does not reach it: the second bounce is the double bounce (a point for the other side, as the rules say)", [sh.far, sh.farHeld]);

    // ------------------------------------------------------------------ 5) the serve, as the law has it (Dec 4): tap to toss the ball up from the open palm, swipe the racket at it as it falls
    const sv = await p.evaluate(() => {
      const o = {}, hint = () => { const h = document.getElementById("tbHint"); return { on: h.classList.contains("on"), text: h.textContent }; };
      const swipe = (P, sz, sy) => { P.hz = sz; P.hy = sy; P.hs = 0.1; P.pkZ = sz; P.pkY = sy; P.pkM = Math.hypot(sz, sy); P.pkT = 0.16; };
      // one serve of server k: tap (ask), the ball goes up, the finger swipes (sz, sy) at it once it has fallen to yS cm (the racket comes to the ball by itself); r.land = where it first came down on the receiver's half
      const serve = (k, sz, sy, yS) => {
        const P = TBT.p[k], rec = 1 - k, r = { tossed: false, up: 0, hit: false, own: false, land: null, st: "", why: "", auto: false };
        P.ask = 1; tbtStep(1 / 60); r.tossed = TBT.tossed; r.up = +TBT.b.vy.toFixed(0); r.auto = TBT.auto; P.tz = 0;
        for (let i = 0; i < 600; i++) {
          if (sz !== null && TBT.st === "serve" && TBT.tossed && TBT.b.vy < 0 && TBT.b.y <= (yS === undefined ? 62 : yS)) swipe(P, sz, sy);
          tbtStep(1 / 120);
          if (TBT.st === "rally" && TBT.last === k) r.hit = true;
          if (r.hit && TBT.bn[k] >= 1) r.own = true;
          if (r.hit && TBT.bn[rec] >= 1 && !r.land) { r.land = { x: +TBT.b.x.toFixed(0), z: +TBT.b.z.toFixed(0) }; break; }
          if (TBT.st === "point" || (TBT.st === "serve" && !TBT.tossed)) break;
        }
        r.st = TBT.st; r.why = TBT.why; return r;
      };
      T_fresh({ mode: "bot", lv: "mid", to: 99 }, 5); TBT.first = 0; TBT.sc = [0, 0]; TBT.hinted = false; tbtServe();
      o.human = TBT.humanServe; o.state = TBT.st; o.hint = hint(); o.palm = { x: +TBT.b.x.toFixed(0), y: +TBT.b.y.toFixed(0) };
      for (let i = 0; i < 60; i++) tbtStep(1 / 60); o.beside = { z: +TBT.p[0].z.toFixed(0), lx: +TBT.p[0].lx.toFixed(0) };   // (a second later the racket has walked to its place beside the palm)
      for (let i = 0; i < 60 * 7; i++) tbtStep(1 / 60); o.waits = TBT.st === "serve" && !TBT.tossed && TBT.b.vy === 0; o.tossV = Math.sqrt(2 * TBT_G * TBT_K.tosh);   // 8 s without a tap: the ball lies on the palm and the match waits for me
      // a tap tosses it straight up; a racket that is only held under the falling ball does not hit it (a touch is not a stroke): it falls past and is tossed again
      const miss = serve(0, null, 0); o.toss = { tossed: miss.tossed, up: miss.up }; o.missed = miss.st === "serve" && !TBT.tossed && TBT.tossN === 1 && !miss.hit; o.hintRe = hint();
      // a swipe to the left (the racket comes under the ball), then to the right
      const Lf = serve(0, -300, 0); o.left = Lf; o.aimHint = hint();
      tbtServe(); const Rt = serve(0, 300, 0); o.right = Rt;
      tbtServe(); const Up = serve(0, 0, 400); o.up = Up;
      // a swipe made at any height of the falling ball (the racket needs a moment to come: from 48 cm up on), a high one too, is a legal serve (the law: it touches my half first, then the other)
      let legal = 0, n = 0, bad = []; for (const sz of [-420, -200, 0, 200, 420]) for (const sy of [-200, 160, 300]) for (const y of [48, 56, 64]) { tbtServe(); const r = serve(0, sz, sy, y); n++; if (r.hit && r.own && r.land && r.st === "rally") legal++; else if (bad.length < 3) bad.push([sz, sy, y, r.st, r.why]); } o.legal = { n, legal, bad };
      // two missed tosses: the third serve is made for me (a soft one, never a point for nothing)
      tbtServe(); const m1 = serve(0, null, 0), m2 = serve(0, null, 0), m3 = serve(0, null, 0); o.auto = { n: TBT.tossN, third: { auto: m3.auto, hit: m3.hit, own: m3.own, land: m3.land, st: m3.st } };
      // the bot serves by itself (after a moment) and legally
      let botOk = 0; for (let s = 0; s < 9; s++) { T_fresh({ mode: "bot", lv: ["easy", "mid", "hard"][s % 3], to: 99 }, 30 + s); TBT.first = 1; TBT.sc = [0, 0]; tbtServe(); const hum = TBT.humanServe; let landed = false, own = false;
        for (let i = 0; i < 60 * 6 && TBT.st !== "point" && !landed; i++) { tbtStep(1 / 60); if (TBT.last === 1 && TBT.bn[1] >= 1) own = true; if (TBT.last === 1 && TBT.bn[0] >= 1) landed = true; } if (!hum && landed && own && TBT.st === "rally") botOk++; } o.botOk = botOk;
      // two on one phone: the far player serves with his own tap and swipe, to the side he swipes
      T_fresh({ mode: "local", to: 99 }, 5); TBT.first = 1; TBT.sc = [0, 0]; tbtServe(); o.localHuman = TBT.humanServe; const Far = serve(1, 300, 0); o.far = Far;
      return o;
    });
    ok(sv.human && sv.state === "serve" && sv.hint.on && /Tap the screen to toss the ball/.test(sv.hint.text) && sv.palm.x < -140 && sv.palm.y > 25, "my serve waits for a tap, says so, and the ball lies on my palm behind the end of the table", sv);
    ok(Math.abs(Math.abs(sv.beside.z) - 34) < 4 && Math.abs(sv.beside.lx - 36) < 2, "...the racket waits beside the palm, over the table (34 cm to the side, 36 cm in front of the base line: its end is the table's end line, never past it), not in the way of the toss", sv.beside);
    ok(sv.waits, "...it waits as long as I like (8 s: the ball is not served for me, and it does not move)", sv);
    ok(sv.toss.tossed && Math.abs(sv.toss.up - sv.tossV) < 4 && sv.missed, "a tap tosses the ball straight up; a racket that is only held under it does not hit it (a touch is not a stroke): it falls past and is tossed again", sv);
    ok(/Toss again/.test(sv.hintRe.text) && sv.hintRe.on, "...and the hint says to toss again", sv.hintRe);
    ok(sv.left.hit && sv.left.own && sv.left.st === "rally" && sv.left.land && sv.left.land.x > 5 && sv.left.land.z < -20, "a swipe at the falling ball to the left is a serve: it touches my half first, then the left side of the other half (the law)", sv.left);
    ok(sv.right.hit && sv.right.own && sv.right.st === "rally" && sv.right.land && sv.right.land.x > 5 && sv.right.land.z > 20, "...to the right, to the right", sv.right);
    ok(sv.up.hit && sv.up.own && sv.up.st === "rally" && sv.up.land && sv.up.land.x > 5, "...an upward swipe (spin) is a legal serve as well", sv.up);
    ok(/Finger up = racket toward the net, down = back; swipe fast = power/.test(sv.aimHint.text) && sv.aimHint.on, "after the serve the hint says what the finger does: up = the racket goes toward the net, down = back, a fast swipe = power", sv.aimHint);
    ok(sv.legal.legal >= sv.legal.n, "every serve (45 swipes of every side, speed and spin, made when the ball has fallen to 48 - 64 cm) is a legal one: my half first, then over the net onto the other half", sv.legal);
    ok(sv.auto.n === 2 && sv.auto.third.auto && sv.auto.third.hit && sv.auto.third.own && sv.auto.third.land && sv.auto.third.st === "rally", "after two missed tosses the serve is made for me (a soft legal one): the match never stalls, nobody loses a point for a serve he could not hit", sv.auto);
    ok(sv.botOk === 9, "the bot tosses and serves by itself, legally, at every level", sv.botOk);
    ok(sv.localHuman && sv.far.hit && sv.far.own && sv.far.st === "rally" && sv.far.land && sv.far.land.x < -5 && sv.far.land.z > 20, "two on one phone: the far player serves with his own tap and swipe, to the side he swipes", sv.far);

    // ------------------------------------------------------------------ 6) the face of the racket turns toward the swing
    const face = await p.evaluate(() => {
      T_fresh({ mode: "bot", lv: "mid", to: 99 }, 3); TBT.st = "rally"; TBT.last = 0; const P = TBT.p[0]; P.z = P.tz = 0; P.lx = P.lxp = P.tlx = TBT_K.pl; const o = {};
      for (let i = 0; i < 12; i++) { P.tz += 7; tbtMovePaddles(1 / 60); } o.right = +P.tl.toFixed(2);
      for (let i = 0; i < 40; i++) tbtMovePaddles(1 / 60); o.restR = +P.tl.toFixed(2);
      for (let i = 0; i < 12; i++) { P.tz -= 7; tbtMovePaddles(1 / 60); } o.left = +P.tl.toFixed(2);
      for (let i = 0; i < 30; i++) tbtMovePaddles(1 / 60);   // (a rest: the last swipe is forgotten after 0.16 s)
      for (let i = 0; i < 12; i++) { P.hy = 400; P.hs = 0.1; tbtMovePaddles(1 / 60); } o.nodUp = +P.tp.toFixed(2);   // (the finger's swipe forward / back is what nods the face)
      for (let i = 0; i < 26; i++) { P.hy = -400; P.hs = 0.1; tbtMovePaddles(1 / 60); } o.nodDown = +P.tp.toFixed(2);
      // the drawn head is narrower when the face is turned (it looks to the side): the face's across-axis seen from the camera
      const wd = tl => { P.tl = tl; P.tp = 0; P.hold = 1; return Math.abs(tbtFace(P, 0).e2[2]); }; o.narrow = +wd(1).toFixed(2); o.wide = +wd(0).toFixed(2); P.tl = 0; P.hold = 0;
      let drew = true; try { for (const tl of [-1, 0, 1]) { P.tl = tl; P.tp = tl * 0.7; P.hold = 1; tbtDraw(); } } catch (e) { drew = String(e); } o.drew = drew; P.tl = P.tp = 0; P.hold = 0; return o;
    });
    ok(face.right >= 0.5 && face.left <= -0.5 && Math.abs(face.restR) < 0.15, "the racket's face turns to the side it is swiped and comes back when it rests", face);
    ok(face.nodUp < -0.3 && face.nodDown > 0.3, "it nods forward when brushed up and back when brushed down", face);
    ok(face.drew === true && face.narrow < face.wide, "a turned racket is drawn (no error)", face);
    const hitFace = await C({ sz: -450 }); ok(hitFace.hit && hitFace.tl < -0.2, "at the hit the face is turned to where the ball is sent", hitFace);

    // ------------------------------------------------------------------ 7) the aim mark on the other half follows the swipe (easy / mid)
    const mk = await p.evaluate(() => {
      T_fresh({ mode: "bot", lv: "mid", to: 99 }, 12); TBT.st = "rally"; TBT.last = 1; TBT.rally = 5; TBT.bn = [1, 0]; TBT.net = false; TBT.plan = null; Object.assign(TBT.b, { x: -60, y: 30, z: 0, vx: -420, vy: 20, vz: 0 }); const P = TBT.p[0]; P.z = P.tz = 0; P.lx = P.lxp = P.tlx = TBT_K.pl;
      tbtStep(1 / 240); const a = TBT.aimMk && { ...TBT.aimMk }; P.pkZ = -500; P.pkM = 500; P.pkT = 1; P.sz = -500; for (let i = 0; i < 4; i++) tbtStep(1 / 240); const b2 = TBT.aimMk && { ...TBT.aimMk };
      return { rest: a, left: b2, guide: !!TBT.guide };
    });
    ok(mk.guide && mk.rest && mk.left && mk.left.z < mk.rest.z - 30 && mk.left.x > mk.rest.x, "the mark on the other half (where the ball would land) moves to the side of a swipe and further for a hard one", mk);

    // ------------------------------------------------------------------ 8) time to answer: how long a human has between the bot's hit and the ball at his racket (where it waits, 12 cm in front of its base line)
    const tm = await p.evaluate(() => {
      const o = {}; for (const lv of ["easy", "mid", "hard"]) { T_fresh({ mode: "bot", lv, to: 99999 }, 99); let hits = 0, tmin = 9, steps = 0;
        while (hits < 150 && steps < 300000) { steps++;
          if (TBT.st === "rally" && TBT.last === 1 && TBT.b.vx < 0 && TBT.path && TBT.pathK === 0) { const pr = tbtNear(TBT.path, 0, TBT_K.pl); if (pr) { TBT.p[0].tz = pr.z; TBT.p[0].tlx = TBT_K.pl; } }
          { const P = TBT.p[0]; P.hz = 0; P.hy = 220; P.hs = 0.1; P.pkZ = 0; P.pkY = 220; P.pkM = 220; P.pkT = 0.16; }   // (a gentle swipe: his returns are legal, the rally goes on)
          T_hs(0, 220);   // (and his serve: a tap, a swipe at the falling ball)
          const last0 = TBT.last; tbtStep(1 / 60); if (TBT.st === "rally" && TBT.last === 1 && last0 !== 1) { hits++; const pr = tbtCross(tbtPath(0), 0, TBT_K.pl); if (pr) tmin = Math.min(tmin, pr.t); } if (TBT.st === "over") break; }
        o[lv] = { hits, tmin: +tmin.toFixed(3) }; } return o; });
    ok(tm.easy.hits >= 100 && tm.easy.tmin >= 0.6 && tm.mid.tmin >= 0.51 && tm.hard.tmin >= 0.46, "a human has at least 0.6 s (easy), 0.51 s (mid), 0.46 s (hard) between the bot's hit and the ball at his racket where it waits (Dec 3 new physics, a receiver who swipes gently: 0.74 / 0.65 / 0.53 s to a racket at the base line; the racket waits 12 cm nearer the net now; before the cap on the bots' speed it was 0.55 / 0.49 / 0.45 s)", tm);

    // ------------------------------------------------------------------ 9) a perfect player never loses a legal ball; a human-like one returns what the bots send
    const play = await p.evaluate(() => {
      let rs = 12345; const rnd = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff; }, gauss = () => { let a = 0; for (let i = 0; i < 6; i++) a += rnd(); return (a - 3) / 0.7071; };
      const game = (lv, human, N) => {
        T_fresh({ mode: "bot", lv, to: 99999 }, 4242); const st = { balls: 0, returned: 0, my: 0, bot: 0, why: {} }; let steps = 0, react = 0, tgt = null, swp = null; const fin = { z: 0, l: TBT_K.pl };
        while (st.balls < N && steps < 600000) { steps++; const dt = 1 / 60, P = TBT.p[0];
          if (TBT.st === "serve" && TBT.srv === 0) { fin.z = 0; fin.l = TBT_K.pl; T_hs(0, 220); }   // my serve: a tap, then a swipe at the falling ball
          if (tgt && TBT.t >= react) { fin.z = tgt.z; fin.l = tgt.l; }
          if (!human) { const S = 220; P.hz = 0; P.hy = S; P.hs = 0.1; P.pkZ = 0; P.pkY = S; P.pkM = S; P.pkT = 0.16; }   // (a perfect player swipes gently: the swipe is the player's job now, nothing is aimed for him)
          if (human && TBT.st === "rally" && TBT.last === 1 && TBT.bn[0] === 1 && TBT.b.vx < 0 && TBT.b.x + TBT_XP < 95) { if (!swp) swp = { z: gauss() * 90, y: 200 + rnd() * 200 }; P.hz = swp.z; P.hy = swp.y; P.hs = 0.1; P.pkZ = swp.z; P.pkY = swp.y; P.pkM = Math.hypot(swp.z, swp.y); P.pkT = 0.16; } else if (TBT.last !== 1) swp = null;   // (a human swipes at the ball as it comes: 200 - 400 cm/s, a little to a side)
          { const dz = fin.z - P.tz, dl = fin.l - P.tlx, d = Math.hypot(dz, dl), cap = (human ? 1000 : 3000) * dt; if (d > cap) { P.tz += dz * cap / d; P.tlx += dl * cap / d; } else { P.tz = fin.z; P.tlx = fin.l; } }
          const s0 = TBT.st, l0 = TBT.last; tbtStep(dt);
          if (TBT.st === "rally" && TBT.last === 1 && l0 !== 1) { st.balls++; const pr = tbtNear(tbtPath(0), 0, TBT_K.pl); react = TBT.t + (human ? 0.2 + rnd() * 0.12 : 0); tgt = pr ? { z: pr.z + (human ? gauss() * (lv === "hard" ? 12 : 6) : 0), l: pr.x + TBT_XP + (human ? gauss() * 8 : 0) } : null; }   // (a new ball: the bot has just hit it; the human's finger is a few cm off across and along)
          if (s0 === "rally" && TBT.last === 0 && l0 === 1) st.returned++;
          if (s0 === "rally" && TBT.st === "point") { if (TBT.pointBy === 0) st.my++; else { st.bot++; st.why[TBT.why] = (st.why[TBT.why] || 0) + 1; } tgt = null; }
          if (TBT.st === "over") break; }
        st.rate = +(st.returned / Math.max(1, st.balls)).toFixed(2); return st; };
      return { perfect: { easy: game("easy", false, 120), mid: game("mid", false, 120), hard: game("hard", false, 120) }, human: { easy: game("easy", true, 150), mid: game("mid", true, 150), hard: game("hard", true, 150) } };
    });
    ok(["easy", "mid", "hard"].every(l => play.perfect[l].balls >= 100 && !play.perfect[l].why.double && play.perfect[l].bot <= 8), "a perfect player (goes exactly where the ball will be, swipes gently) is never beaten by a double bounce (every short ball can be reached by a racket that goes along the table) and loses at most 8 of 120 balls on any level (a wide ball that curves out of every racket's reach, a very low ball that is too hard to return legally)", play.perfect);
    ok(play.human.easy.rate >= 0.9 && play.human.mid.rate >= 0.9 && play.human.hard.rate >= 0.7, "a human-like player (answers after 0.2-0.32 s, a finger of 1000 cm/s, an aim off by a few cm across and along, a swipe of 200 - 400 cm/s at the ball; no ring on hard) returns what the bots send: easy and mid nine balls of ten, hard most of them", play.human);

    // ------------------------------------------------------------------ 10) the whole chain with a REAL finger: pointer events (Dec 3: the swipe is the finger's own speed, 300 cm/s here: the ball goes 52 cm to that side)
    const fin = await p.evaluate(() => {
      const w = document.getElementById("tbWrap");
      // a point of the table (lx cm in front of my base line, z across) on the plane of the racket's head, as the screen shows it: where a finger on that spot of the picture is
      const pt = (lx, z) => { const c = tbtProj(-TBT_XP + lx, TBT_K.hr, z), m = [...w.querySelectorAll(".hk-m")].map(i => i.getBoundingClientRect()); return [m[0].left + c[0] / 1280 * (m[1].left - m[0].left) + c[1] / 720 * (m[2].left - m[0].left), m[0].top + c[0] / 1280 * (m[1].top - m[0].top) + c[1] / 720 * (m[2].top - m[0].top)]; };
      const ev = (type, lx, z) => { const q = pt(lx, z); w.dispatchEvent(new PointerEvent(type, { pointerId: 31, clientX: q[0], clientY: q[1], bubbles: true, cancelable: true })); };
      const run = dir => {
        T_fresh({ mode: "bot", lv: "mid", to: 99 }, 21); TBT.st = "rally"; TBT.plan = null; TBT.net = false; TBT.last = 1; TBT.rally = 5; TBT.bn = [1, 0]; TBT.sc = [0, 0];
        Object.assign(TBT.b, { x: -60, y: 27, z: 0, vx: -250, vy: (43 - 27 + TBT_G / 2 * 0.264 * 0.264) / 0.264, vz: 0 }); const P = TBT.p[0];   // (it is 43 cm up when it comes to the racket's plane 0.264 s on: vy 160 at gravity 760, 99 at 300)
        const ta = tbtCross(tbtPath(0), 0, TBT_K.pl), lead = Math.max(0, Math.round((ta ? ta.t : 0.3) * 60) - 8);   // (the finger rests 40 cm beside the ball's line, and sweeps through it (5 cm a step) so that it is on it when the ball comes to the racket)
        let bMax = 0; ev("pointerdown", TBT_K.pl, -dir * 40); for (let i = 0; i < lead; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); bMax = Math.max(bMax, TBT.b.y); }
        const early = TBT.last === 0; let hitAt = null, maxY = 0; for (let i = 0; i < 40 && TBT.last === 1; i++) { ev("pointermove", TBT_K.pl, -dir * 40 + dir * 5 * (i + 1)); tbtFingerApply(1 / 60); tbtStep(1 / 60); maxY = Math.max(maxY, P.y); bMax = Math.max(bMax, TBT.b.y); if (TBT.last === 0) hitAt = i; }
        ev("pointerup", 0, 0); const l = TBT.last === 0 ? T_land(TBT.b) : null; return { hit: TBT.last === 0, early, at: hitAt, lead, maxY: +maxY.toFixed(1), bMax: +bMax.toFixed(1), land: l && { x: +l.x.toFixed(0), z: +l.z.toFixed(0) } };
      };
      // the owner's complaint (Dec 4): a short ball in front of the net; the finger is pushed up the screen (= along the table toward the net) to it: the racket must go ALONG the table to it and not rise; the ball is returned
      const short = () => {
        T_fresh({ mode: "bot", lv: "mid", to: 99 }, 22); TBT.st = "rally"; TBT.plan = null; TBT.net = false; TBT.last = 1; TBT.rally = 5; TBT.bn = [1, 0]; TBT.sc = [0, 0];
        Object.assign(TBT.b, { x: -70, y: 10, z: 0, vx: -120, vy: 48, vz: 0 });   /* (Dec 6, gravity 300: vy 48 is the low slow ball that bounces a second time at x -123, as vy 150 did at gravity 760) */ const P = TBT.p[0], r = { maxY: 0, maxL: 0, y0: P.y };
        ev("pointerdown", TBT_K.pl, 0); for (let i = 0; i < 90 && TBT.st === "rally" && TBT.last === 1; i++) { ev("pointermove", Math.min(60, TBT_K.pl + 2.4 * (i + 1)), 0); tbtFingerApply(1 / 60); tbtStep(1 / 60); r.maxY = Math.max(r.maxY, P.y); r.maxL = Math.max(r.maxL, P.lx); }
        ev("pointerup", 0, 0); r.hit = TBT.last === 0; r.st = TBT.st; r.why = TBT.why; r.maxY = +r.maxY.toFixed(1); r.maxL = +r.maxL.toFixed(0); return r;
      };
      return { right: run(1), left: run(-1), short: short() };
    });
    ok(fin.right.hit && !fin.right.early && fin.right.land && fin.right.land.z > 25 && fin.right.land.x > 20, "a real finger swiped to the right through the ball sends it to the right", fin);
    ok(fin.left.hit && !fin.left.early && fin.left.land && fin.left.land.z < -25 && fin.left.land.x > 20, "...and swiped to the left, to the left", fin);
    ok(fin.right.maxY <= fin.right.bMax + 4 && fin.left.maxY <= fin.left.bMax + 4 && fin.right.maxY < 50 && fin.left.maxY < 50, "...the racket stayed at the ball's height (it never rose above the ball's own highest point: the swipe across is not a lift)", [fin.right.maxY, fin.right.bMax, fin.left.maxY, fin.left.bMax]);
    ok(fin.short.hit && fin.short.st === "rally" && fin.short.maxL > 35 && fin.short.maxY < 40, "a real finger pushed up the screen to a short ball takes the racket along the table toward the net (35+ cm in front of its base line) WITHOUT lifting it (under 40 cm: the ball is that low), and the ball is returned", fin.short);

    // ------------------------------------------------------------------ 11) a gentle swipe (any direction, up to 250 cm/s) at any ball that connects is a legal return (over the net, on the other half); the violent ones are the player's risk (tools/test_tennis.js)
    const fz = await p.evaluate(() => { let bad = [], n = 0; for (let i = 0; i < 160; i++) { T_fresh({ mode: "bot", lv: ["easy", "mid", "hard"][i % 3], to: 99 }, 900 + i); TBT.st = "rally"; TBT.plan = null; TBT.net = false; TBT.last = 1; TBT.rally = 5; TBT.bn = [1, 0]; TBT.sc = [0, 0];
        const y = 8 + tbtRnd() * 42, z = (tbtRnd() - 0.5) * 150; Object.assign(TBT.b, { x: tbtXr(0, TBT_K.pl) + 20 + tbtRnd() * 50, y, z, vx: -200 - tbtRnd() * 380, vy: (tbtRnd() - 0.5) * 120, vz: (tbtRnd() - 0.5) * 140 });
        const P = TBT.p[0]; P.z = P.tz = z + (tbtRnd() - 0.5) * 20; P.lx = P.lxp = P.tlx = TBT_K.pl; const S = 120 + tbtRnd() * 130, a = (tbtRnd() - 0.5) * 2.4, sz = S * Math.sin(a), sy = S * Math.cos(a);
        for (let k = 0; k < 480 && TBT.st === "rally" && TBT.last === 1; k++) { P.hz = sz; P.hy = sy; P.hs = 0.1; P.pkZ = sz; P.pkY = sy; P.pkM = S; P.pkT = 0.16; tbtStep(1 / 240); } if (TBT.last !== 0) continue; n++;   // (the hand of the racket moves at (sz, sy): that is the swipe)
        for (let k = 0; k < 960 && TBT.st === "rally" && TBT.bn[1] === 0; k++) tbtStep(1 / 240); if (!(TBT.st === "rally" && TBT.bn[1] === 1)) bad.push({ i, st: TBT.st, why: TBT.why }); }
      return { n, bad: bad.length, first: bad[0] || null }; });
    ok(fz.n >= 100 && fz.bad <= fz.n * 0.05, "160 random balls with random gentle swipes: 95%+ of the hits that connect are legal returns (clear the net, land on the other half)", fz);
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} srv.close(); process.exit(fail ? 1 : 0);
})();
