#!/usr/bin/env node
// Table tennis, Dec 4 (the owner, 3 pictures of the serve screen on his phone): "take the hand that holds the ball away; the racket must not go out of the table so far; the ball must be possible to spin - in real table tennis
// the champions spin the balls with great skill; and hitting does not work here, fix it". Then (the owner, the same day): "the ball-spin BUTTONS are not needed: the racket spins it, by the law of physics".   node tools/test_tennis_spin.js
// (B8_ROOT=<repo copy>; about 3 minutes, one browser, no server)
// What was done and what is checked here (the screen of index.html; the core is shared with server/arcade.js: its half is in server/test_arcade.js):
//  - the hand (the cartoon palm holding the ball) is GONE from both pictures (flat and 3D): its functions do not exist; the ball waits at the palm's place without it;
//  - the racket stays OVER THE TABLE: at most 7 cm behind the end line and 2 cm beside the table's side (TBT_LX0 = 18, TBT_ZM = 78 - it used to go 47 cm behind and 24 cm beside), waits at (34 across, 36 along);
//    whatever the finger does (real pointer events at the corners of the screen too), for the near and for the far racket;
//  - there is NO spin pad (four keys were built and then taken away): no function, no DOM, no word, no field of it; the spin is the RACKET's: the finger's swipe is the racket's movement (up = it brushes the ball up = top spin,
//    down = down = back spin, a chop, to the side = where the ball goes and side spin), and the spin is what the rubber's friction makes of that movement. Checked with real pointer events on the serve (up / down / right / left swipes:
//    the signs and the sizes of the spin, every serve legal) and on the strokes of a rally (the same, 12 balls each);
//  - the ball TURNS (a quaternion TBT.bq the 3D ball and the marks on the flat ball both follow, the signs: top spin rolls forward ...) and its marks are drawn;
//  - hitting: a TAP on the screen while the ball is in the air strikes it as it falls (before: 0 taps of 15, a slow flick 0 of 15, a short fast one 1 of 15 struck it): every tap from 0.05 to 0.60 s after the toss
//    serves, legally; a real touch (Playwright's touchscreen, the real frame loop) serves too; the other thumb's tap strikes while one finger holds the racket;
//  - online: the phone's `ainp` carries the tap (`hit`) and the toss (`tp`), once each, and no pad (`sp` is not sent any more); a tap is a `hit` only while the ball is in the air.
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms)), SHOT = process.env.SHOT || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
(async () => {
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch(), errs = [];
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", hasTouch: true, isMobile: true }), p = await ctx.newPage();
  p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
  await p.addInitScript(() => { window.__WZ_OFF = true; window.__TB3_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" })); });
  await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
  await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
  await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
  await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.toast = () => {}; });
  await sleep(1500);
  const cdp = await ctx.newCDPSession(p);   // (the size of the screen is changed the way Playwright itself emulates a phone: the page is not reloaded - it is 54 MB)
  const setVP = async (w, h) => { await cdp.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: true, screenWidth: w, screenHeight: h }); await sleep(600); };
  try {
    await p.evaluate(() => {
      window.T_fresh = (o, seed) => { tbtOpen(o); TBT.tok++; cancelAnimationFrame(TBT.raf); TBT.seed = seed || 4242; tbtReset(0); TBT.marks = []; TBT.sfxAt = 0; };
      // canvas pixels (1280 x 720) -> the page, through the three marks at the canvas' corners (the same way for a rotated page)
      window.T_pt = (cx, cy) => { const w = document.getElementById("tbWrap"), m = [...w.querySelectorAll(".hk-m")].map(i => i.getBoundingClientRect());
        return [m[0].left + cx / 1280 * (m[1].left - m[0].left) + cy / 720 * (m[2].left - m[0].left), m[0].top + cx / 1280 * (m[1].top - m[0].top) + cy / 720 * (m[2].top - m[0].top)]; };
      window.T_ev = (type, id, cx, cy) => { const w = document.getElementById("tbWrap"), q = T_pt(cx, cy); w.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: q[0], clientY: q[1], bubbles: true, cancelable: true })); };
      // the table's top as a quadrilateral in page pixels, and how many of 81 points of a rectangle lie on it
      window.T_poly = () => [[-TBT_L / 2, -TBT_W / 2], [TBT_L / 2, -TBT_W / 2], [TBT_L / 2, TBT_W / 2], [-TBT_L / 2, TBT_W / 2]].map(([x, z]) => { const c = tbtProj(x, 0, z); return T_pt(c[0], c[1]); });
      window.T_in = (poly, x, y) => { let s = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], q = poly[(i + 1) % poly.length], c = (q[0] - a[0]) * (y - a[1]) - (q[1] - a[1]) * (x - a[0]); if (Math.abs(c) > 1e-9) { if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } } return true; };
      window.T_rect = sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { l: +r.left.toFixed(1), t: +r.top.toFixed(1), r: +r.right.toFixed(1), b: +r.bottom.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), disp: getComputedStyle(e).display }; };
      window.T_overlap = (poly, r) => { let n = 0; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) if (T_in(poly, r.l + (r.r - r.l) * i / 8, r.t + (r.b - r.t) * j / 8)) n++; return n; };
      // a serve of mine made of REAL pointer events at 60 frames a second: a tap tosses (down at frame 0, up at 5), a second tap tF seconds after the toss (down, up 5 frames later) strikes the ball in the air.
      // Returns what happened: struck (the rally began), at which second after the toss, the spin of the ball at the strike, a legal serve (it bounced on my half, then on the bot's)
      window.T_serve = (tF, seed, cx, cy, hold) => {   // hold = [x, y]: a finger (the racket's) that is on the screen all the time: two thumbs
        T_fresh({ mode: "bot", lv: "easy", to: 99 }, seed);
        const dt = 1 / 60, r = { struck: false }; let tossAt = null, tapAt = null, upAt = null, ev = 0;
        for (let f = 0; f < 60 * 8; f++) {
          const t = f * dt;
          if (f === 0 && hold) T_ev("pointerdown", 8, hold[0], hold[1]);
          if (f === 0) T_ev("pointerdown", 9, cx, cy); if (f === 5) T_ev("pointerup", 9, cx, cy);
          if (TBT.tossed && tossAt === null) tossAt = t;
          if (tossAt !== null && tapAt === null && t >= tossAt + tF) { tapAt = f; T_ev("pointerdown", 10, cx, cy); }
          if (tapAt !== null && upAt === null && f >= tapAt + 5) { upAt = f; T_ev("pointerup", 10, cx, cy); }
          tbtFingerApply(dt); tbtStep(dt);
          if (TBT.st === "rally" && !r.struck) { r.struck = true; r.at = +(t - tossAt).toFixed(2); r.tossN = TBT.tossN; r.wy = Math.round(TBT.b.wy); r.wz = Math.round(TBT.b.wz); r.wx = Math.round(TBT.b.wx); }
          if (r.struck) { ev++; if (TBT.st === "point") { r.point = TBT.why; break; } if (TBT.bn[0] >= 1 && TBT.bn[1] >= 1) { r.legal = true; break; } if (ev > 60 * 3) break; }
          if (!r.struck && f > 60 * 3 && TBT.st === "serve") break;
        }
        try { T_ev("pointerup", 9, cx, cy); T_ev("pointerup", 10, cx, cy); if (hold) T_ev("pointerup", 8, hold[0], hold[1]); } catch (e) {}
        r.tossAt = tossAt === null ? null : +tossAt.toFixed(2); r.st = TBT.st; r.tossed = TBT.tossed; r.tossN = r.tossN === undefined ? TBT.tossN : r.tossN; return r; };
      // a serve with a SWIPE: a tap tosses; tF seconds after the toss a finger goes down and moves (dx, dy) canvas pixels per frame for `frames` frames (the finger holds the racket; its speed is the swipe: up the screen = forward).
      // Returns the spin of the ball as the racket strikes it (wz: top spin < 0, back spin > 0 for my racket; wy: side spin, > 0 = to my right), whether it is a legal serve and the speed of the ball
      window.T_swserve = (dx, dy, seed, tF, frames, cx, cy) => {
        T_fresh({ mode: "bot", lv: "easy", to: 99 }, seed);
        const dt = 1 / 60, r = { struck: false }; let tossAt = null, downAt = null, upAt = null, ev = 0;
        for (let f = 0; f < 60 * 8; f++) {
          const t = f * dt;
          if (f === 0) T_ev("pointerdown", 9, cx, cy); if (f === 5) T_ev("pointerup", 9, cx, cy);
          if (TBT.tossed && tossAt === null) tossAt = t;
          if (tossAt !== null && downAt === null && t >= tossAt + tF) { downAt = f; T_ev("pointerdown", 10, cx, cy); }
          if (downAt !== null && upAt === null) { const k = f - downAt; if (k > 0 && k <= frames) T_ev("pointermove", 10, cx + dx * k, cy + dy * k); if (k === frames + 3) { upAt = f; T_ev("pointerup", 10, cx + dx * frames, cy + dy * frames); } }
          tbtFingerApply(dt); tbtStep(dt);
          if (TBT.st === "rally" && !r.struck) { r.struck = true; r.tossN = TBT.tossN; r.wy = Math.round(TBT.b.wy); r.wz = Math.round(TBT.b.wz); r.v = Math.round(Math.hypot(TBT.b.vx, TBT.b.vy, TBT.b.vz)); }
          if (r.struck) { ev++; if (TBT.st === "point") { r.point = TBT.why; break; } if (TBT.bn[0] >= 1 && TBT.bn[1] >= 1) { r.legal = true; break; } if (ev > 60 * 3) break; }
          if (!r.struck && f > 60 * 3 && TBT.st === "serve") break;
        }
        try { T_ev("pointerup", 9, cx, cy); T_ev("pointerup", 10, cx, cy); } catch (e) {}
        r.st = TBT.st; return r; };
    });

    // ------------------------------------------------------------------ 1) the hand is gone; the racket stays over the table
    const gone = await p.evaluate(() => ({ fn: [typeof tbtDrawPalm, typeof tb3PalmBuild, typeof tb3PalmPlace], k: { lx0: TBT_LX0, zm: TBT_ZM, pl: TBT_K.pl, rz: TBT_K.rz }, tb3: typeof TB3 === "object" && TB3.palm !== undefined }));
    ok(gone.fn.every(t => t === "undefined") && !gone.tb3, "the hand (the cartoon palm that held the ball) is gone: tbtDrawPalm, tb3PalmBuild, tb3PalmPlace do not exist, there is no TB3.palm", gone);
    ok(gone.k.lx0 === 18 && gone.k.zm === 78 && gone.k.pl === 36 && gone.k.rz === 34, "the racket's reach: TBT_LX0 18 (7 cm behind the end line), TBT_ZM 78 (2 cm beside the table's side), rest 36 along and 34 across (it used to be -22 / 100 / 12 / 46)", gone.k);
    const lim = await p.evaluate(() => {
      const o = { near: [], far: [], rest: null, finger: [] };
      const ext = (k, tag) => { const P = TBT.p[k]; for (const [tz, tl] of [[400, -400], [-400, -400], [400, 900], [-400, 900], [0, -400], [0, 900]]) { P.tz = tz; P.tlx = tl; for (let i = 0; i < 90; i++) tbtMovePaddles(1 / 60); o[tag].push({ z: +P.z.toFixed(1), lx: +P.lx.toFixed(1) }); } };
      T_fresh({ mode: "local", to: 99 }, 5); ext(0, "near"); ext(1, "far");
      // the racket that waits for my serve stands beside the place where the ball lies, over the table
      T_fresh({ mode: "bot", lv: "easy", to: 99 }, 5); for (let i = 0; i < 90; i++) tbtStep(1 / 60); o.rest = { z: +TBT.p[0].z.toFixed(1), lx: +TBT.p[0].lx.toFixed(1) };
      // real fingers at the corners and edges of the screen (far outside the table) and in the middle: the racket never leaves its reach
      for (const [cx, cy] of [[3, 717], [1277, 717], [3, 3], [1277, 3], [640, 717], [640, 3], [3, 360], [1277, 360]]) { T_fresh({ mode: "bot", lv: "easy", to: 99 }, 6); TBT.st = "point"; TBT.stT = 1e9; TBT.b = { x: 0, y: -80, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };
        T_ev("pointerdown", 41, cx, cy); for (let i = 0; i < 60; i++) { tbtFingerApply(1 / 60); tbtStep(1 / 60); } o.finger.push({ at: [cx, cy], z: +TBT.p[0].z.toFixed(1), lx: +TBT.p[0].lx.toFixed(1) }); T_ev("pointerup", 41, cx, cy); }
      return o; });
    const inReach = r => Math.abs(r.z) <= 78.01 && r.lx >= 17.99 && r.lx <= 150.01;
    const overTable = r => (25 - r.lx) <= 7.01 && (Math.abs(r.z) - 76.25) <= 1.76;   // (the table's end line is 25 cm in front of the racket's base line: 162 - 137)
    ok(lim.near.every(inReach) && lim.far.every(inReach), "whatever the target, the near racket and the far one (two on one phone) stay in their reach (|across| <= 78, 18 .. 150 along)", [lim.near, lim.far]);
    ok(lim.near.concat(lim.far).every(overTable), "...which means: at most 7 cm behind the table's end line and 2 cm beside its side (the owner: 'it must not go out of the table so far')", [lim.near, lim.far]);
    ok(Math.abs(Math.abs(lim.rest.z) - 34) < 1.5 && Math.abs(lim.rest.lx - 36) < 1.5, "the racket that waits for my serve stands over the table, beside where the ball lies (34 across, 36 along)", lim.rest);
    ok(lim.finger.every(r => inReach(r) && overTable(r)), "a real finger at any corner or edge of the screen (far outside the table) leaves the racket over the table", lim.finger);

    // ------------------------------------------------------------------ 2) there is NO spin pad any more: the spin is the racket's
    const nopad = await p.evaluate(() => {
      const sel = "#tbScr .tb-sp, #tbScr .tb-sp0, #tbScr .tb-sp1, #tbScr .tb-sb, #tbScr .tb-st", words = () => /Ball spin|Top spin|Back spin|Side spin/.test(document.getElementById("tbScr").textContent);
      T_fresh({ mode: "bot", lv: "easy", to: 99 }, 5); const bot = { dom: document.querySelectorAll(sel).length, words: words(), sp: TBT.sp === undefined };
      T_fresh({ mode: "local", to: 99 }, 5); const two = { dom: document.querySelectorAll(sel).length, words: words() };
      return { fns: [typeof tbtSpinUI, typeof tbtSpinBuild, typeof tbtSpinTap, typeof tbtSpinText, typeof tbtBrush], bot, two, fields: ["spy", "spz"].filter(k => k in TBT.p[0]), keys: ["spy", "spd", "spz"].filter(k => k in TBT_K) }; });
    ok(nopad.fns.every(t => t === "undefined") && nopad.bot.dom === 0 && !nopad.bot.words && nopad.bot.sp && nopad.two.dom === 0 && !nopad.two.words && nopad.fields.length === 0 && nopad.keys.length === 0, "there is no spin pad (the owner, Dec 4: 'the buttons are not needed'): none of its functions, DOM, words, fields or constants exists - in a match against the bot and with two on one phone", nopad);

    // ------------------------------------------------------------------ 3) the spin is made by the swipe: the racket's movement and the rubber's friction (real pointer events)
    // a) the serve: a finger goes down 0.3 s after the toss and moves; 30 canvas px a frame = a swipe of about 300 cm/s
    const swp = await p.evaluate(() => { const o = {}; for (const [name, dx, dy] of [["up", 0, -30], ["upslow", 0, -12], ["down", 0, 60], ["downsoft", 0, 30], ["right", 30, 0], ["left", -30, 0], ["upright", 21, -21]]) o[name] = [11, 12].map(seed => T_swserve(dx, dy, seed, 0.3, 6, 800, 520)); const plain = [11, 12].map(seed => T_serve(0.3, seed, 800, 520)); o.tap = plain; return o; });
    if (process.env.VERBOSE) for (const [k, v] of Object.entries(swp)) console.log("swipe serve", k.padEnd(9), JSON.stringify(v.map(r => [r.struck, r.wz, r.wy, r.v, r.legal ? "L" : r.point || r.st])));
    const all = Object.values(swp).flat();
    ok(all.every(r => r.struck && r.tossN === 0 && r.legal), "every serve with a swipe (up, slow up, down, soft down, right, left, up-right: two seeds each) strikes the tossed ball and is a legal serve (it bounces on my half, then on the bot's)", Object.fromEntries(Object.entries(swp).map(([k, v]) => [k, v.map(r => [r.struck, r.legal ? "L" : r.point || r.st])])));
    const mean = (rs, k) => rs.reduce((a, r) => a + r[k], 0) / rs.length;
    ok(mean(swp.up, "wz") < -40 && mean(swp.upslow, "wz") < -40 && Math.abs(mean(swp.up, "wy")) < 15, "a swipe UP brushes the ball up: top spin (the roll wz < -40, my racket; Dec 6: it was -70, the legal serve is slower now: gravity 300, so the rubber has less to grip), no side spin", [swp.up, swp.upslow]);
    ok(mean(swp.down, "wz") > 45 && mean(swp.down, "wz") - mean(swp.up, "wz") > 100 && Math.abs(mean(swp.down, "wy")) < 20, "a fast swipe DOWN brushes the ball down: back spin, a chop (wz > +45), the other way round from the swipe up (the two differ by over 100 rad/s)", [swp.down, swp.up]);
    ok(mean(swp.downsoft, "wz") > mean(swp.up, "wz") + 50 && mean(swp.downsoft, "wz") < mean(swp.down, "wz"), "a soft swipe down takes the roll of the plain serve away (it is between the top spin of the swipe up and the back spin of the fast one): the spin follows the racket's speed", [swp.downsoft, swp.up, swp.down]);
    ok(mean(swp.right, "wy") > 30 && mean(swp.left, "wy") < -30 && Math.abs(mean(swp.right, "wy") + mean(swp.left, "wy")) < 6, "a swipe to the RIGHT turns the ball about the vertical one way (side spin wy > +30) and a swipe to the LEFT the other way (wy < -30), the same size", [swp.right, swp.left]);
    ok(mean(swp.upright, "wz") < -40 && mean(swp.upright, "wy") > 10, "up and right together: top spin and right side spin in one serve (the two come from the same racket movement)", swp.upright);
    ok(mean(swp.tap, "wz") < -50 && mean(swp.tap, "wz") > -120 && Math.abs(mean(swp.tap, "wy")) < 10, "a tap serve (no swipe) is the plain serve: a light roll of its own, hardly any side spin (under 10 rad/s)", swp.tap);
    // b) a rally: the ball comes, the racket is swiped; the same 12 balls for every swipe (the page's own core, the hand's noise is the game's)
    const ral = await p.evaluate(() => { const out = {};
      for (const [kind, hz, hy] of [["up", 0, 350], ["down", 0, -350], ["right", 150, 100], ["left", -150, 100]]) { const arr = [];
        for (let i = 0; i < 12; i++) { TBT.seed = 500 + i; tbtReset(0); TBT.st = "rally"; TBT.sc = [0, 0]; TBT.plan = null; TBT.net = false; TBT.last = 1; TBT.rally = 5; TBT.bn = [1, 0];
          const y = 14 + tbtRnd() * 30, z = (tbtRnd() - 0.5) * 80; Object.assign(TBT.b, { x: -150, y, z, vx: -300 - tbtRnd() * 120, vy: (tbtRnd() - 0.5) * 40, vz: (tbtRnd() - 0.5) * 50, wx: 0, wy: 0, wz: 0 });
          const P = TBT.p[0]; P.z = P.tz = z; P.y = y; P.lx = P.lxp = P.tlx = 12; P.hz = hz; P.hy = hy; P.hs = 5; P.sz = hz; P.sy = hy; P.pkZ = hz; P.pkY = hy; P.pkM = Math.hypot(hz, hy); P.pkT = 0.16;
          for (let k = 0; k < 600 && TBT.st === "rally" && TBT.last === 1; k++) tbtStep(1 / 240); if (TBT.last !== 0) continue;
          const w = [Math.round(TBT.b.wy), Math.round(TBT.b.wz)]; for (let k = 0; k < 960 && TBT.st === "rally" && TBT.bn[1] === 0; k++) tbtStep(1 / 240); arr.push({ wy: w[0], wz: w[1], good: TBT.st === "rally" && TBT.bn[1] === 1 }); }
        out[kind] = arr; }
      return out; });
    const rm = (k, f) => ral[k].reduce((a, r) => a + r[f], 0) / Math.max(1, ral[k].length), rg = k => ral[k].filter(r => r.good).length / Math.max(1, ral[k].length);
    if (process.env.VERBOSE) for (const k of Object.keys(ral)) console.log("rally", k.padEnd(6), "n", ral[k].length, "wz", Math.round(rm(k, "wz")), "wy", Math.round(rm(k, "wy")), "good", rg(k).toFixed(2));
    ok(Object.values(ral).every(a => a.length >= 11), "12 balls for each of the four swipes of a rally all come to my racket and are returned (11 or more reach it)", Object.fromEntries(Object.entries(ral).map(([k, v]) => [k, v.length])));
    ok(rm("up", "wz") < -80 && rg("up") >= 0.9, "a swipe UP at 350 cm/s returns the ball with top spin (mean wz < -80) and the return is legal (90%+)", [rm("up", "wz"), rg("up")]);
    ok(rm("down", "wz") > 40 && rg("down") >= 0.9, "a swipe DOWN at 350 cm/s is a chop: the ball turns the other way (mean wz > +40) and the return is legal (90%+)", [rm("down", "wz"), rg("down")]);
    ok(rm("right", "wy") > 15 && rm("left", "wy") < -15 && rg("right") >= 0.9 && rg("left") >= 0.9, "a swipe to the right / left brushes the ball sideways: side spin about the vertical, the signs opposite (mean wy > +15 / < -15), the returns legal (90%+)", [rm("right", "wy"), rm("left", "wy"), rg("right"), rg("left")]);
    ok(rm("up", "wz") < rm("right", "wz") - 30 && rm("down", "wz") > rm("up", "wz") + 100, "...and top spin is the up swipe's (more than the side swipes'), the chop's back spin is far from it (the chop and the loop differ by over 100 rad/s)", [rm("up", "wz"), rm("right", "wz"), rm("down", "wz")]);

    // ------------------------------------------------------------------ 5) the serve is struck by a TAP, whenever the tap comes while the ball is in the air
    const taps = await p.evaluate(() => { const o = { rows: [], ok: 0, n: 0, legal: 0, bad: [] };
      for (const seed of [11, 12]) for (let tF = 0.05; tF <= 0.9001; tF += 0.05) { const r = T_serve(tF, seed, 800, 520); o.n++; if (r.struck && r.tossN === 0) o.ok++; else o.bad.push({ tF: +tF.toFixed(2), seed, r }); if (r.legal) o.legal++; o.rows.push(`${tF.toFixed(2)}:${r.struck ? r.at : "-"}${r.legal ? "L" : ""}`); }
      return o; });
    if (process.env.VERBOSE) console.log("taps:", taps.ok + "/" + taps.n, "legal", taps.legal, taps.rows.join(" "));
    ok(taps.ok === taps.n, `a tap 0.05 .. 0.90 s after the toss (the ball is in the air for 0.95 s: gravity 300, Dec 6; it was 0.6 s) strikes the ball (it is struck at the first toss, never tossed again): ${taps.ok} of ${taps.n} (before this, 0 of 15)`, taps.bad.slice(0, 3));
    ok(taps.legal >= taps.n - 1, `...and the serve is legal (the ball bounces on my half, then on the bot's, no net, no out): ${taps.legal} of ${taps.n}`, taps.rows.join(" "));
    const late = await p.evaluate(() => { const r = T_serve(1.2, 13, 800, 520); return r; });
    ok(!late.struck || late.tossN >= 1, "a tap that comes after the ball has fallen back to the palm is the next toss, not a strike (the ball is not hit through the table)", late);
    // two thumbs: one finger is on the screen all the time (it holds the racket); the OTHER thumb's tap must still toss and strike (it used to be thrown away: one finger for one racket)
    const two = await p.evaluate(() => [0.05, 0.15, 0.3, 0.5].map(tF => T_serve(tF, 14, 800, 520, [700, 560])));
    ok(two.every(r => r.struck && r.tossN === 0 && r.legal), "two thumbs: with one finger already on the screen (it holds the racket) the other thumb's tap still tosses the ball and a tap of it strikes it, legally (0.05 / 0.15 / 0.3 / 0.5 s after the toss)", two);

    // ------------------------------------------------------------------ 6) the ball turns: its orientation follows its spin (top spin rolls forward, back spin back, side spin about the vertical) and the marks are drawn
    const rot = await p.evaluate(() => { const o = {};
      for (const [name, w] of [["top", [0, 0, -300]], ["back", [0, 0, 300]], ["sideR", [0, 300, 0]], ["sideL", [0, -300, 0]], ["none", [0, 0, 0]]]) { T_fresh({ mode: "bot", lv: "easy", to: 99 }, 9); Object.assign(TBT.b, { wx: w[0], wy: w[1], wz: w[2] }); TBT.bq = [0, 0, 0, 1]; TBT.bqT = performance.now() - 40; tbtSpinStep(); o[name] = TBT.bq.map(v => +v.toFixed(3)); }
      return o; });
    ok(rot.top[2] < -0.3 && Math.abs(rot.top[0]) < 0.05 && Math.abs(rot.top[1]) < 0.05 && rot.back[2] > 0.3 && rot.sideR[1] > 0.3 && rot.sideL[1] < -0.3 && rot.none.join() === "0,0,0,1", "the ball's picture turns the way its spin says (top spin about -z, back +z, side spin about +y / -y; no spin: it stays)", rot);
    const marks = await p.evaluate(() => {
      T_fresh({ mode: "bot", lv: "easy", to: 99 }, 7); TBT.st = "rally"; TBT.last = 1; Object.assign(TBT.b, { x: 0, y: 40, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }); TBT.bqT = performance.now();   // (no spin: the picture of the ball keeps exactly the angle that is set)
      const cv = document.getElementById("tbCv"), g = cv.getContext("2d"); tbtDraw(); const tr = g.getTransform();   // (the canvas is bigger than the 1280 x 720 field by its margins: tbtClear moves the origin, a picture of the ball is read from where the origin is)
      const c = tbtProj(0, 40, 0), e = tbtProj(0, 40, TBT_R), r = Math.max(5, Math.abs(e[0] - c[0])), x0 = Math.floor(c[0] + tr.e - r - 4), y0 = Math.floor(c[1] + tr.f - r - 4), n = Math.ceil(2 * r + 8);
      const grab = () => g.getImageData(x0, y0, n, n).data, diff = (a, b) => { let k = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 45) k++; return k; };
      const dots = window.tbtBallDots; TBT.bq = [0, 0, 0, 1]; TBT.bqT = performance.now(); tbtDraw(); const withDots = grab();
      window.tbtBallDots = () => {}; tbtDraw(); const without = grab(); window.tbtBallDots = dots;
      const h = Math.SQRT1_2; TBT.bq = [0, 0, h, h]; TBT.bqT = performance.now(); tbtDraw(); const turned = grab();   // (the ball turned a quarter about z: the marks are somewhere else)
      TBT.bq = [0, 0, 0, 1]; TBT.bqT = performance.now(); tbtDraw(); const again = grab();
      return { r: +r.toFixed(1), marksVisible: diff(withDots, without), moved: diff(withDots, turned), same: diff(withDots, again) }; });
    ok(marks.marksVisible >= 3, "the marks on the ball are drawn (the picture with them differs from the one without in a few pixels of the ball)", marks);
    ok(marks.moved >= 3 && marks.same === 0, "...and they move when the ball turns, and are the same when it is at the same angle again", marks);

    // ------------------------------------------------------------------ 7) online: the phone's message carries the tap (hit) and the toss (tp), once each, and no pad
    const net = await p.evaluate(() => {
      const sent = [], send0 = Net.send; Net.send = m => { sent.push(JSON.parse(JSON.stringify(m))); };
      const openD = Object.getOwnPropertyDescriptor(Net, "open"); Object.defineProperty(Net, "open", { get: () => true, configurable: true });
      ARO.flags = ["🇺🇿", "🇯🇵"]; ARO.names = ["A", "B"]; ARO.my = 0;
      T_fresh({ mode: "bot", lv: "easy", to: 99 }, 3); ARO.on = true; ARO.game = "tennis"; ARO.sent = null; ARO.sentAt = 0; ARO.hit = 0;
      const P = TBT.p[0], o = {}; let now = 10000; const go = () => { now += 100; arcSendInput(now); return sent[sent.length - 1]; };
      o.first = go(); const n0 = sent.length; go(); o.dupe = sent.length - n0; P.tz = 30; o.moved = go();
      ARO.hit = 1; o.hit = go(); o.hitCleared = ARO.hit; const n1 = sent.length; o.afterHit = go(); o.afterHitN = sent.length - n1;
      P.ask = 1; o.tp = go(); o.askCleared = P.ask;
      // a real tap in an online match: the first tosses (ask), the second, while the ball is in the air, is a hit (ARO.hit) that the server gets once
      T_fresh({ mode: "online", to: 7 }, 3); TBT.st = "serve"; TBT.srv = 0; TBT.humanServe = true; TBT.tossed = false; TBT.p[0].ask = 0; ARO.hit = 0;
      T_ev("pointerdown", 9, 800, 520); T_ev("pointerup", 9, 800, 520); o.tap1 = { ask: TBT.p[0].ask, hit: ARO.hit };
      TBT.p[0].ask = 0; TBT.tossed = true; T_ev("pointerdown", 10, 800, 520); T_ev("pointerup", 10, 800, 520); o.tap2 = { ask: TBT.p[0].ask, hit: ARO.hit, ph: TBT.p[0].hit > 0 };
      ARO.on = false; Net.send = send0; if (openD) Object.defineProperty(Net, "open", openD);
      return o; });
    ok(net.first && net.first.t === "ainp" && !("sp" in net.first) && !("sp" in net.moved), "the phone's `ainp` has no pad in it any more (no `sp`: the spin is the racket's, the server reads only the finger, the toss and the strike)", [net.first, net.moved]);
    ok(net.dupe === 0 && net.moved && net.moved.z !== net.first.z, "an unchanged message is not sent again within 0.4 s, a moved finger is", [net.dupe, net.first, net.moved]);
    ok(net.hit && net.hit.hit === 1 && net.hitCleared === 0 && net.afterHitN === 1 && net.afterHit && !("hit" in net.afterHit) && !("tp" in net.afterHit), "a tap on the ball in the air goes once: `hit: 1` in the next message, then it is cleared (the message after it is a plain one, without `hit`)", [net.hit, net.hitCleared, net.afterHit]);
    ok(net.tp && net.tp.tp === 1 && net.askCleared === 0 && !("hit" in net.tp), "the toss tap goes as `tp: 1`, once, and is not a hit", net.tp);
    ok(net.tap1.ask === 1 && net.tap1.hit === 0 && net.tap2.hit === 1 && net.tap2.ask === 0 && net.tap2.ph, "online, a real tap with the ball on the palm tosses (tp), a tap with the ball in the air strikes (hit: set for the server and armed for the local picture)", net);

    // ------------------------------------------------------------------ 8) the real frame loop with real touches: a tap tosses, a second tap strikes (the owner could not hit: this is his way of playing)
    const live = [];
    for (const delay of [250, 400, 550]) {
      await p.evaluate(() => { const m = document.getElementById("modal"); if (m) m.classList.remove("on"); tbtOpen({ mode: "bot", lv: "easy", to: 99 }); TBT.seed = 33; tbtReset(0); });   // (a window of the page - the VIP launch window comes after a while - may be open over the table by now: it would take the tap)
      await sleep(400);
      const q = await p.evaluate(() => T_pt(800, 520)); await p.touchscreen.tap(q[0], q[1]);
      const toss = await p.evaluate(() => new Promise(res => { const t0 = performance.now(); (function w() { if (TBT.tossed) res(performance.now() - t0); else if (performance.now() - t0 > 1500) res(-1); else setTimeout(w, 5); })(); }));
      await sleep(Math.max(0, delay - 20)); await p.touchscreen.tap(q[0], q[1]);
      const hit = await p.evaluate(() => new Promise(res => { const t0 = performance.now(); (function w() { if (TBT.st === "rally") res({ ms: Math.round(performance.now() - t0), tossN: TBT.tossN }); else if (performance.now() - t0 > 2500) res({ ms: -1, st: TBT.st, tossN: TBT.tossN }); else setTimeout(w, 5); })(); }));
      live.push({ delay, toss: Math.round(toss), hit });
    }
    ok(live.every(r => r.toss >= 0 && r.hit.ms >= 0 && r.hit.tossN === 0), "in the real page (real touches, the real frame loop): a tap tosses the ball, a second tap 0.25 / 0.4 / 0.55 s later strikes it, every time", live);
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} srv.close(); process.exit(fail ? 1 : 0);
})();
