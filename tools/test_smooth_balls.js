#!/usr/bin/env node
// Do the balls run smoothly, without light at the pockets and without a special hit sound?  node tools/test_smooth_balls.js [motion] [pocket] [hit] [panels]   (B8_ROOT=<repo copy>; no name: all, 2 min; two at a time, 1 min: "motion hit panels", "pocket1", "pocket2")
// The owner (Dec 24, Android 1.7.8): "the balls freeze ... they do not move lightly"; "remove the light that comes out when a ball falls, from all tables"; "premium and vip cues make another sound on a hit, remove it, the ordinary one is good".
//  motion: the game's own loop frame(now) is driven by hand with the refresh times of a 60 / 90 / 120 / 144 Hz screen: the painted ball never steps back and its steps are even (1.7.8: up to 30 of 61 pictures stepped back)
//  pocket: on EVERY table a ball is potted: around the pocket the picture is the same as before, pixel by pixel; the ball itself goes down in one movement; the pocket's sound stays
//  hit:    a premium and a VIP cue make exactly the sounds of the ordinary cue, their picture stays; what they need is made ready while the balls stand, and nobody sees that
//  panels: while the balls roll the bars around the table are painted in parts: they must look like the live ones; and one picture of the rolling balls needs little work (no blurred shadows, few strokes)
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), WANT = process.argv.slice(2), on = k => !WANT.length || WANT.includes(k);
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; if (process.env.VERBOSE) console.log("ok  ", m, x !== undefined ? JSON.stringify(x).slice(0, 400) : ""); } else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, q.url.split("?")[0] === "/" ? "index.html" : decodeURIComponent(q.url.split("?")[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : /\.js$/.test(f) ? "application/javascript" : "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] }), errs = [];
  try {
    const open = async (dpr, q) => {
      const p = await (await b.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true, locale: "en-US" })).newPage(); p.on("pageerror", e => errs.push(e.message.slice(0, 200))); if (process.env.VERBOSE) p.on("console", m => /^tbl /.test(m.text()) && console.log(m.text()));
      await p.addInitScript(() => { window.__WZ_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "A", tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 5000, avatar: 338, avPicked: 1, cues: ["std", "olov", "nc_16", "vip_z4"], set: { gfx: "high" } }));
        const C = window.__C = {}, P = CanvasRenderingContext2D.prototype; for (const k of ["fill", "stroke", "fillRect", "fillText", "strokeText", "drawImage"]) { const o = P[k]; P[k] = function () { if (this.canvas.width > 900 && this.canvas.id) { C[k] = (C[k] || 0) + 1; if (this.shadowBlur > 0) C.shadow = (C.shadow || 0) + 1; } return o.apply(this, arguments); }; } });
      await p.route(u => !/localhost/.test(String(u)), r => r.abort()); await p.goto(`http://localhost:${srv.address().port}/index.html${q || ""}`, { waitUntil: "commit" });
      await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(1000);
      await p.evaluate(async () => { const e = document.getElementById("loginSplash"); if (e) e.remove(); window.toast = () => {}; document.getElementById("modal").classList.remove("on");
        const raf = window.requestAnimationFrame; window.requestAnimationFrame = f => f === frame ? 0 : raf.call(window, f); await new Promise(r => setTimeout(r, 300));   // from here on frame() is called by hand only
        window.wait = ms => new Promise(r => setTimeout(r, ms)); window.T0 = 1e6; window.step = (n, hz) => { for (let i = 0; i < n; i++) { T0 += 1000 / (hz || 60); frame(T0); } };
        window.lay = (list) => { const G = game; for (const b of G.balls) { b.vx = b.vy = b.wx = b.wy = b.wz = 0; b.z = b.vz = 0; const q = list.find(l => l[0] === b.n); b.out = !q; if (q) { b.x = q[1]; b.y = q[2]; } } G.sinking = []; G.sparks = []; G.tray = []; G.banner = null; G.pill = null; G.shake = 0; G.strike = null; G.moving = false; G.over = false; G.intro = null; G.ballInHand = false; G.isBreak = false; }; });
      return p; };

    if (on("motion")) {
      const p = await open(1), r = await p.evaluate(async () => {
        startMatch("practice", CITIES[0]); await wait(600); let rec = null; const o = drawBall; drawBall = function (b, x) { if (rec && b === game.balls[0]) rec.push([T0, x]); return o.apply(this, arguments); }; const res = {};
        for (const [name, hz, set] of [["60 Hz", 60, "90"], ["59.94 Hz", 59.94, "90"], ["60.2 Hz", 60.2, "90"], ["90 Hz", 90, "90"], ["120 Hz", 120, "90"], ["120 Hz, 120 set", 120, "120"], ["120 Hz, auto", 120, "auto"], ["120 Hz, 60 set", 120, "60"], ["144 Hz", 144, "90"]]) {
          setOpt("fps", set); for (const phase of [0, .15, .35, .55, .75, .95]) { lay([[0, 120, FH / 2]]); const G = game, c = G.balls[0]; G.angle = 0; G.spin = { x: 0, y: 0 }; T0 += 5000; frame(T0); T0 += phase * 1000 / 60; frame(T0); step(40, hz); rec = [];   // (phase: where the refreshes of the screen lie between the steps of the physics)
           doShoot(0.42); let k = 0; while (k++ < 400 && G.moving && c.x < FW - 90 && c.vx >= 0) step(1, hz);
          const q = rec, v = []; rec = null; let back = 0; for (let i = 1; i < q.length; i++) { const d = q[i][1] - q[i - 1][1]; if (d < -.02) back++; v.push(d / (q[i][0] - q[i - 1][0])); }
          const bad = v.filter((x, i) => { const w = v.slice(Math.max(0, i - 7), i + 8).sort((a, b) => a - b), m = w[w.length >> 1]; return Math.abs(x - m) > .25 * m; }).length; const o1 = res[name] || (res[name] = { pictures: 999, back: 0, uneven: 0, rate: 0 }); o1.pictures = Math.min(o1.pictures, q.length); o1.back = Math.max(o1.back, back); o1.uneven = Math.max(o1.uneven, +(bad / v.length).toFixed(2)); o1.rate = Math.round((q.length - 1) / (q[q.length - 1][0] - q[0][0]) * 1000); } }
        drawBall = o; return res; });
      ok(Object.values(r).every(x => x.pictures > 40 && x.back === 0), "a ball on the screen never steps back, at any refresh rate", r); ok(Object.values(r).every(x => x.uneven <= .04), "its steps are even", r);
      ok(r["90 Hz"].rate >= 88 && r["120 Hz"].rate >= 118 && r["144 Hz"].rate >= 140 && r["120 Hz, 60 set"].rate <= 62, "while the balls roll every refresh of the screen gets a picture (Graphics 60: every second one)", Object.entries(r).map(e => [e[0], e[1].rate])); await p.context().close();
    }

    if (on("pocket") || on("pocket1") || on("pocket2")) {
      const p = await open(1), ids = await p.evaluate(() => [...CITIES.map((c, i) => ["c", i, c.name]), ...EXTRA_TABLES.map(t => ["t", t.id, t.id])]).then(l => l.filter((x, i) => WANT.includes("pocket1") ? i < l.length / 2 : WANT.includes("pocket2") ? i >= l.length / 2 : true));
      const r = await p.evaluate(async ids => { const out = [], n0 = Snd.pocket; let snd = 0; Snd.pocket = function () { snd++; return n0.apply(this, arguments); };
        for (const [k, id, name] of ids) { const t9 = performance.now(); startMatch("practice", k === "c" ? CITIES[id] : CITIES[0]); const G = game; if (k === "t") G.tbl = id; await wait(12); lay([[0, FW / 2, FH / 2 + 60], [3, FW / 2 + 60, FH / 2 - 60]]); step(3); await wait(12); step(1);
          const i = (out.length + (k === "t" ? 1 : 0)) % 6, P = G.pockets[i], K = scale * dpr, S = Math.round(96 * K), X = Math.round((offX + (FX + P.hx) * scale) * dpr - S / 2), Y = Math.round((offY + (FY + P.hy) * scale) * dpr - S / 2), grab = () => ctx.getImageData(Math.max(0, X), Math.max(0, Y), S, S).data;
          const rn = Math.random, pic = () => { Math.random = seededRandom(5); render(); Math.random = rn; }, pn = performance.now.bind(performance), fr = pn(); performance.now = () => fr;   // (a living table's own animation stands still)
          const dn = Date.now, fd = dn(); Date.now = () => fd; lay([[0, FW / 2, FH / 2 + 60], [5, 300, 250]]); G.moving = true; pic(); const A = grab(), b = G.balls.find(x => x.n === 3), sx = Math.sign(FW / 2 - P.hx) || 0, sy = Math.sign(FH / 2 - P.hy), L = Math.hypot(sx, sy);
          b.out = false; b.x = P.hx + sx / L * 60; b.y = P.hy + sy / L * 60; b.vx = -sx / L * 9; b.vy = -sy / L * 9; b.wx = -b.vy / R; b.wy = b.vx / R; G.balls.find(x => x.n === 5).vx = 1.5; /* (it rolls slowly in the middle: the shot goes on, nothing is judged or racked again) */ G.moving = true; G.shot = { firstHit: 3, potted: [], ownBefore: -1, rails: 0, power: .5 };
          let gone = 0, worst = 0, at = 0, big = 9, grew = 0, seen = 0, h = 0; const o = drawBall; drawBall = function (q, x, y, s, a) { if (q === b) { const z = s === undefined ? 1 : s; if (z > big + .001) grew++; big = z; seen++; } return o.apply(this, arguments); };
          for (; h < 70 && gone < 26; h++) { update(); if (G.sinking.length || b.out && !gone || h % 3 === 0) { FXS = b.out && gone ? 3 : 1; pic(); } else if (b.out) { gone++; continue; } if (b.out && !G.sinking.length) { gone++; G.shake = 0; const B = grab(); let m = 0; for (let j = 0; j < A.length; j += 4) m = Math.max(m, Math.abs(A[j] - B[j]), Math.abs(A[j + 1] - B[j + 1]), Math.abs(A[j + 2] - B[j + 2])); if (m > worst) { worst = m; at = gone; } } }
          drawBall = o; performance.now = pn; Date.now = dn; out.push({ name, pocket: i, fell: b.out, worst, at, grew, seen, gone, ms: Math.round(performance.now() - t9) }); console.log("tbl " + name + " " + out[out.length - 1].ms); }
        Snd.pocket = n0; return { out, snd }; }, ids);
      ok(r.out.length >= 70 && r.out.every(x => x.fell && x.gone > 20), `a ball falls on each of the ${r.out.length} tables`, r.out.filter(x => !x.fell || x.gone <= 20).slice(0, 4)); ok(r.out.every(x => x.worst <= 3), "no light at the pocket on any table: the picture around it is the one from before", r.out.filter(x => x.worst > 3).map(x => [x.name, x.worst]).slice(0, 12));
      ok(r.out.every(x => x.grew === 0), "the falling ball only gets smaller: one movement, it never comes back", r.out.filter(x => x.grew).slice(0, 4)); ok(r.snd === r.out.length, "the sound of the pocket stays, once a ball", r.snd); await p.context().close();
    }

    if (on("hit") || on("panels")) {
      const p = await open(2, "?vfx=1");
      if (on("hit")) {
        const r = await p.evaluate(async () => { try { Snd.init(); } catch (e) {} let log = null; const orig = {}; for (const k of Object.keys(Snd)) if (typeof Snd[k] === "function" && !/^(init|on|setVol|resume|unlock)$/.test(k)) { orig[k] = Snd[k]; Snd[k] = function () { if (log) log.push(k); return orig[k].apply(this, arguments); }; }
          const out = {}; let bursts = 0; const ob = CLV.hit; if (ob) CLV.hit = function () { bursts++; return ob.apply(this, arguments); };
          for (const cue of ["std", "nc_16", "vip_z4"]) { profile.cue = cue; startMatch("practice", CITIES[0]); const G = game; lay([[0, 300, 250], [3, 700, 100]]); step(5); await wait(100); step(150); G.angle = 0; bursts = 0; log = []; doShoot(.5); step(2); out[cue] = { sounds: log.slice(), bursts }; log = null; G.moving = false; }
          for (const k in orig) Snd[k] = orig[k]; if (ob) CLV.hit = ob; return out; });
        ok(r.std.sounds.length > 0 && r.std.sounds.join() === r.nc_16.sounds.join() && r.std.sounds.join() === r.vip_z4.sounds.join(), "premium and VIP cues sound like the ordinary cue", r); ok(r.nc_16.bursts > 0 && r.vip_z4.bursts > 0, "the picture of their hit stays", r);
        const w = await p.evaluate(async () => { profile.cue = "vip_z4"; startMatch("ai", CITIES[0], { name: "Jasur", avatar: 300, frame: 3, level: 20, isAI: true, color: "#d33", cue: "std" }); const G = game; G.intro = null; if (G.aiWait) clearTimeout(G.aiWait); G.cur = 0; G.aiTask = null; let diff = 0, n = 0, t = 0;
          const pn = performance.now.bind(performance), dn = Date.now, grab = () => ctx.getImageData(0, 0, cv.width, cv.height).data;
          while (WRM.n < 100 && t++ < 260) { step(1); await wait(2); if (t % 24 === 1 && WRM.n < 100) { const f = pn(), d = dn(); performance.now = () => f; Date.now = () => d; const fx = FXS, hr = hitReady; FXS = 0; hitReady = () => {}; render(); render(); const B = grab(); hitReady = hr; render(); const A = grab(); FXS = fx; performance.now = pn; Date.now = dn; n++; for (let j = 0; j < A.length; j += 4) { const m = Math.max(Math.abs(A[j] - B[j]), Math.abs(A[j + 1] - B[j + 1]), Math.abs(A[j + 2] - B[j + 2])); if (m > diff) diff = m; } } }
          return { diff, n, t, ready: WRM.n >= 100 }; });
        ok(w.ready && w.t < 200, "everything the hit needs is ready about 2 s after the balls stand", w); ok(w.n >= 3 && w.diff <= 2, "nobody sees how it is made ready (the picture is the same without it)", w);
      }
      if (on("panels")) {
        const r = await p.evaluate(async () => { profile.cue = "std"; startMatch("ai", CITIES[0], { name: "Jasur", avatar: 300, frame: 3, level: 20, isAI: true, color: "#d33", cue: "std", country: "KZ", elo: 1462 }); const G = game; G.intro = null; await wait(1500); if (G.aiWait) clearTimeout(G.aiWait); G.cur = 0; G.ballInHand = false; G.aiTask = null; G.banner = G.pill = G.venue = null; G.groups = ["solid", "stripe"]; bubble(1, "Omad!", 60000); bubble(0, "🎱", 60000);
          for (let i = 0; i < 120; i++) { step(1); if (i % 8 === 0) await wait(4); } const c = G.balls[0]; G.angle = Math.atan2(G.balls[1].y - c.y, G.balls[1].x - c.x) + .01; doShoot(1); step(3); for (const k in __C) delete __C[k]; step(60); const ops = {}; for (const k in __C) ops[k] = +(__C[k] / 60).toFixed(1);
          const pn = performance.now.bind(performance), dn = Date.now, grab = () => ctx.getImageData(0, 0, cv.width, cv.height).data, res = [];
          for (let s = 0; s < 5; s++) { step(17); await wait(5); const f = pn(), d = dn(); performance.now = () => f; Date.now = () => d; G.shake = 0; G.sparks = []; G.banner = null; const rn = Math.random; Math.random = () => .5; FXS = 0; for (const L of HUDS.values()) L.at = -1e9; for (let q = 0; q < 14; q++) render(); const A = grab(), H = hudPart; hudPart = (G, id, a, b, c, d, e, k, paint) => paint(); render(); const B = grab(); hudPart = H; FXS = 1; performance.now = pn; Date.now = dn; Math.random = rn;
            let n = 0, mx = 0; for (let j = 0; j < A.length; j += 4) { const m = Math.max(Math.abs(A[j] - B[j]), Math.abs(A[j + 1] - B[j + 1]), Math.abs(A[j + 2] - B[j + 2])); if (m > mx) mx = m; if (m > 10) n++; } res.push({ moving: G.moving, parts: HUDS.size, mx, n }); }
          return { ops, res }; });
        ok(r.res.every(x => x.parts >= 5) && r.res.some(x => x.moving), "while the balls roll the bars come from their parts, also when a player has a speech bubble", r.res); ok(r.res.every(x => x.n < 200), "they look like the live ones", r.res);
        ok((r.ops.shadow || 0) <= 4 && (r.ops.stroke || 0) <= 8 && (r.ops.fillText || 0) + (r.ops.strokeText || 0) <= 4, "a picture of rolling balls needs little work: hardly any blurred shadow, stroke or letter", r.ops);
      }
      await p.context().close();
    }
    ok(errs.length === 0, "no page errors", errs.slice(0, 3));
  } finally { await b.close(); srv.close(); }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(String(e.stack || e).slice(0, 900)); process.exit(1); });
