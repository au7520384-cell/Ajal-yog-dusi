#!/usr/bin/env node
// Table tennis, Dec 4 (the owner, after the video of "Ping Pong Fury": "when the ball touches the net the net must move, then it is real").   node tools/test_tennis_net.js   (B8_ROOT=<repo copy>; about 2 minutes)
// The net is part of the owner's hall picture (the 3D scene has none), so when the ball touches it (offline: the core's net event, online: the server's ["net", kind, x, y, z, speed]) the picture's OWN net is moved for about a second on
// the background canvas (tbtNetHit / tbtNetStep): its band is cut into thin strips whose tops (the tape) go up and down by a ripple that starts where the ball touched and runs out along the net while it dies away; the foot of the
// net and the two posts stay; at the end the band is put back from the picture exactly. What is checked here (real pixels of the background canvas, the time set by hand, flat and 3D):
//  - the constants of the band (TBN) still match the picture: the white tape is where it is said to be, the two posts are dark and outside the band;
//  - a ball that flies into the net in the real game (tbtStep) starts it (mesh: kind 1; the cord on top: kind 2, a smaller one), at the place it touched (left / right of the middle), a harder ball a bigger one;
//  - while it moves: the tape's pixels change, the two posts and everything above / below the band do not; the ripple runs OUT from the place (at 0.08 s only the strips near it have moved);
//  - when it is over the band is the picture again, pixel for pixel; a ball that does not touch the net does not start it; closing the screen in the middle of a ripple puts the net back at once;
//  - online: the event ["net", kind, x, y, z, speed] of a snapshot starts it (the seat's mirror: the other seat's left is mine on the right), a late event (the page was in the background) does not;
//  - in the 3D scene the same (the picture is under the transparent 3D canvas), no page errors.
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms)), SHOT = process.env.SHOT || "";
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
(async () => {
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : f.endsWith(".js") ? "text/javascript" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch({ args: GL }), errs = [];
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const page = async threeD => {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, locale: "en-US", hasTouch: true, isMobile: true, serviceWorkers: "block" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
    await p.addInitScript(o => { window.__WZ_OFF = true; if (o.threeD) window.__TB3_FORCE = true; else window.__TB3_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" })); }, { threeD });
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
    await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.toast = () => {}; const st = document.createElement("style"); st.textContent = "#modal,#toasts,#lobbyChip{display:none!important}"; document.head.appendChild(st); });
    await sleep(1200); return p;
  };
  const helpers = () => {
    window.T_fresh = (o, seed) => { tbtNetStop(); tbtOpen(o); TBT.tok++; cancelAnimationFrame(TBT.raf); TBT.seed = seed || 4242; tbtReset(0); TBT.marks = []; TBT.sfxAt = 0; TBF.nw = TBF.nc = null; };
    // the pixels of the band (and 40 picture px round it) on the background canvas
    window.T_snap = () => { const nb = TBF.nb, k = nb.bw / TBF.img.naturalWidth, g = document.getElementById("tbBg").getContext("2d"), N = TBN;
      const X0 = Math.floor(nb.bx + (N.x0 - 60) * k), X1 = Math.ceil(nb.bx + (N.x1 + 60) * k), Y0 = Math.floor(nb.by + (N.y0 - 40) * k), Y1 = Math.ceil(nb.by + (N.y1 + 40) * k);
      const d = g.getImageData(X0, Y0, X1 - X0, Y1 - Y0); return { d: d.data, X0, Y0, W: X1 - X0, H: Y1 - Y0, k, bx: nb.bx, by: nb.by }; };
    // the share of the pixels of a rectangle (in the PICTURE's pixels) that are not what they were in the base snapshot; xs: the columns that changed (their picture x), to see where the ripple is
    window.T_frac = (base, rect) => { const cur = T_snap(), [px0, px1, py0, py1] = rect; let n = 0, tot = 0, sx = 0, sn = 0;
      const cx0 = Math.max(base.X0, Math.ceil(base.bx + px0 * base.k)), cx1 = Math.min(base.X0 + base.W, Math.floor(base.bx + px1 * base.k)), cy0 = Math.max(base.Y0, Math.ceil(base.by + py0 * base.k)), cy1 = Math.min(base.Y0 + base.H, Math.floor(base.by + py1 * base.k));
      for (let y = cy0; y < cy1; y++) for (let x = cx0; x < cx1; x++) { const i = ((y - base.Y0) * base.W + (x - base.X0)) * 4; tot++;
        if (Math.abs(cur.d[i] - base.d[i]) > 8 || Math.abs(cur.d[i + 1] - base.d[i + 1]) > 8 || Math.abs(cur.d[i + 2] - base.d[i + 2]) > 8) { n++; sx += (x - base.bx) / base.k; sn++; } }
      return { frac: tot ? n / tot : 0, n, tot, cx: sn ? sx / sn : null }; };
    window.T_at = t => { if (TBF.nw) TBF.nw.t0 = performance.now() - t * 1000; tbtNetStep(); };
    // a ball in the real game that flies into the net: from x = -30, height y, across z, at speed v
    window.T_ball = (y, z, v, last, seed) => { T_fresh({ mode: "bot", lv: "easy", to: 99 }, seed || 1); const b = TBT.b; TBT.st = "rally"; TBT.tossed = false; TBT.last = last === undefined ? 0 : last; TBT.bn = [1, 0]; TBT.net = false;
      b.x = last === 1 ? 30 : -30; b.y = y; b.z = z; b.vx = (last === 1 ? -1 : 1) * v; b.vy = 20; b.vz = 0; b.wx = b.wy = b.wz = 0;
      for (let i = 0; i < 60 && !TBF.nw; i++) tbtStep(1 / 60); return TBF.nw ? { kind: TBF.nw.kind, A: TBF.nw.A, xh: TBF.nw.xh, s: TBF.nw.s } : null; };
  };
  const N = { x0: 420, x1: 1256, y0: 499, y1: 576 };   // (TBN: read from the page too, below)
  try {
    // ================= the flat picture
    const p = await page(false); await p.evaluate(helpers);
    await p.evaluate(() => { T_fresh({ mode: "bot", lv: "easy", to: 99 }, 1); }); await sleep(1500);
    const geo = await p.evaluate(() => { const img = TBF.img, c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext("2d"); g.drawImage(img, 0, 0); const lum = (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return (d[0] + d[1] + d[2]) / 3; };
      let best = 0, row = 0; for (let y = 470; y < 540; y++) { let s = 0; for (let x = 800; x < 900; x += 4) s += lum(x, y); if (s > best) { best = s; row = y; } }
      return { N: TBN, iw: img.naturalWidth, ih: img.naturalHeight, tapeRow: row, tapeL: lum(TBN.x0 + 8, 510), outL: lum(TBN.x0 - 20, 520), postL: lum(408, 520), postR: lum(1268, 520), nb: TBF.nb, hasNet: typeof tbtNetHit === "function" && typeof tbtNetStep === "function" }; });
    ok(geo.hasNet, "tbtNetHit / tbtNetStep exist", geo);
    ok(geo.iw === 1672 && geo.ih === 940, "the hall picture is 1672 x 940 (the band's constants are in its pixels)", geo);
    ok(geo.N.x0 === N.x0 && geo.N.x1 === N.x1 && geo.N.y0 === N.y0 && geo.N.y1 === N.y1, "the band is x 420 .. 1256, y 499 .. 576 of the picture (the hall of Dec 10)", geo.N);
    ok(geo.tapeRow >= N.y0 + 6 && geo.tapeRow <= N.y0 + 17, "the net's white tape is in the middle of the band's top part (the brightest row near the middle is " + geo.tapeRow + ")", geo);
    ok(geo.tapeL > 110 && geo.postL < 40 && geo.postR < 40, "the tape reaches the band's left end, the two posts (just outside the band) are dark", geo);
    ok(geo.nb && geo.nb.bw > 500 && geo.nb.bh > 280, "the picture's place on the background canvas is known (TBF.nb)", geo.nb);

    // --- a real ball into the net
    const base0 = await p.evaluate(() => { window.__base = T_snap(); return { W: __base.W, H: __base.H }; });
    ok(base0.W > 300 && base0.H > 60, "the band's pixels can be read from the background canvas", base0);
    const hit1 = await p.evaluate(() => T_ball(8, 30, 400, 0, 1));
    ok(hit1 && hit1.kind === 1 && hit1.s === -1, "a ball that flies into the net's mesh starts the ripple (kind 1; from my end the top goes UP the picture)", hit1);
    const expX = await p.evaluate(() => (TBT_Z.cx + (tbtProj(0, TBT_N * 0.6, 30)[0] - TBT_Z.tx) / TBT_Z.k) * TBF.img.naturalWidth / TBT_CW);   // (Dec 6: the picture is zoomed out - TBT_Z - and the ripple is in the picture's own pixels: the zoom is undone)
    ok(hit1 && Math.abs(hit1.xh - expX) < 1, "the ripple starts where the ball touched (z = 30 cm -> picture x " + Math.round(expX) + ")", { hit1, expX });
    ok(hit1 && hit1.xh > 836 && hit1.xh < 1236, "z = +30 cm is to the RIGHT of the net's middle", hit1);
    // frames by hand
    const frames = [];
    for (const t of [0.04, 0.08, 0.12, 0.2, 0.3, 0.45, 0.7, 1.0]) frames.push(await p.evaluate(({ t, N }) => {
      T_at(t); const base = window.__base, tape = T_frac(base, [N.x0 + 60, N.x1 - 60, N.y0 + 2, N.y0 + 24]), posts = [T_frac(base, [N.x0 - 55, N.x0 - 12, N.y0, N.y1]), T_frac(base, [N.x1 + 12, N.x1 + 55, N.y0, N.y1])],
        above = T_frac(base, [N.x0 - 55, N.x1 + 55, N.y0 - 38, N.y0 - 20]), below = T_frac(base, [N.x0 - 55, N.x1 + 55, N.y1 + 20, N.y1 + 38]);
      return { t, tape: tape.frac, cx: tape.cx, posts: posts.map(q => q.frac), above: above.frac, below: below.frac, on: !!TBF.nw }; }, { t, N }));
    if (SHOT) fs.writeFileSync(path.join(SHOT, "frames.json"), JSON.stringify(frames, null, 1));
    const moving = frames.filter(f => f.tape > 0.05).length;
    ok(moving >= 5, "while it ripples the tape's pixels change (at least 5 of 8 moments from 0.04 to 1.0 s show it; the rest are where the wave crosses its rest place)", frames.map(f => [f.t, +f.tape.toFixed(2)]));
    ok(Math.max(...frames.map(f => f.tape)) > 0.2, "...and clearly: at its biggest more than a fifth of the tape's pixels are not where they were", frames.map(f => +f.tape.toFixed(2)));
    ok(frames.every(f => f.posts[0] === 0 && f.posts[1] === 0), "the two posts do not move (not one pixel changed beside the band, at any moment)", frames.map(f => f.posts));
    ok(frames.every(f => f.above === 0 && f.below === 0), "nothing above or below the band changes (the table, the floor)", frames.map(f => [f.above, f.below]));
    ok(frames[1].cx !== null && frames[1].cx > 836 && frames[1].cx < 1236 && Math.abs(frames[1].cx - hit1.xh) < 140, "the ripple runs OUT from the place: at 0.08 s the strips that have moved are the ones near it", { cx: frames[1].cx, xh: hit1.xh });
    ok(frames[0].tape < frames[3].tape + 0.2, "it is small at the very start and has spread by 0.2 s", frames.map(f => +f.tape.toFixed(2)));
    ok(frames[6].on === true && frames[7].on === true, "it is still going at 0.7 s and at 1.0 s (it lasts about 1.1 s)", frames.map(f => f.on));
    await p.evaluate(() => T_at(1.3));
    const over = await p.evaluate(() => { const base = window.__base, N = TBN, all = T_frac(base, [N.x0 - 55, N.x1 + 55, N.y0 - 38, N.y1 + 38]); return { all: all.frac, n: all.n, nw: TBF.nw }; });
    ok(over.n === 0 && over.nw === null, "when it is over the band is the picture again, pixel for pixel (no pixel differs) and the state is cleared", over);
    if (SHOT) { await p.evaluate(() => { T_ball(8, 30, 400, 0, 1); T_at(0.12); }); await p.screenshot({ path: path.join(SHOT, "net_ripple.png") }); await p.evaluate(() => T_at(1.3)); }

    // --- the cord on top, the speed, the side   (Dec 6: the ball is 2.2 cm in radius, not 3.2: the one that brushes the cord is 16.5 cm up, it was 17.5)
    const cord = await p.evaluate(() => T_ball(16.5, -20, 400, 0, 2)), slow = await p.evaluate(() => T_ball(12, 0, 220, 0, 3)), fast = await p.evaluate(() => T_ball(8, 0, 800, 0, 4)), far = await p.evaluate(() => T_ball(8, -30, 400, 1, 5));
    ok(cord && cord.kind === 2, "a ball that hits the cord on top starts it as kind 2", cord);
    ok(cord && hit1 && cord.A < hit1.A, "...a smaller ripple than the mesh's", { cord, hit1 });
    ok(slow && fast && fast.A > slow.A * 1.2, "a harder ball makes a bigger ripple than a soft one", { slow, fast });
    ok(far && far.s === 1, "a ball that comes from the far end pushes the net toward the camera: the top goes DOWN the picture", far);
    ok(cord && cord.xh < 836, "z = -20 cm is on the left of the middle... (the net's middle is picture x 836 at z = 0)", cord);
    const left = await p.evaluate(() => { T_ball(8, -60, 400, 0, 6); const base = window.__base0; return TBF.nw ? TBF.nw.xh : null; }), right = await p.evaluate(() => { T_ball(8, 60, 400, 0, 7); return TBF.nw ? TBF.nw.xh : null; });
    ok(left !== null && right !== null && right - left > 250, "z = -60 and z = +60 cm start the ripple 250+ picture pixels apart (left of the middle / right of it)", { left, right });
    // the centre of the first strips that move follows the ball's place
    const cxs = []; for (const z of [-60, 60]) cxs.push(await p.evaluate(({ z, N }) => { T_fresh({ mode: "bot", lv: "easy", to: 99 }, 8); const base = T_snap(); tbtNetHit(1, z); T_at(0.09); const r = T_frac(base, [N.x0 + 20, N.x1 - 20, N.y0 + 2, N.y0 + 24]); T_at(1.3); return { xh: tbtProj(0, TBT_N * 0.6, z)[0] * TBF.img.naturalWidth / TBT_CW, cx: r.cx, frac: r.frac }; }, { z, N }));
    ok(cxs.every(c => c.cx !== null && Math.abs(c.cx - c.xh) < 160), "the strips that have moved at 0.09 s are around the place the ball touched, at the left (z -60) and at the right (z +60)", cxs);
    ok(cxs[0].cx < cxs[1].cx - 200, "...so the left one's strips are left of the right one's", cxs);

    // --- no net, no ripple
    const miss = await p.evaluate(() => { T_fresh({ mode: "bot", lv: "easy", to: 99 }, 9); const base = T_snap(); const b = TBT.b; TBT.st = "rally"; TBT.tossed = false; TBT.last = 0; TBT.bn = [1, 0]; b.x = -30; b.y = 40; b.z = 0; b.vx = 400; b.vy = 30; b.vz = 0; b.wx = b.wy = b.wz = 0; let n = 0;
      for (let i = 0; i < 40; i++) { tbtStep(1 / 60); if (TBF.nw) n++; } const N = TBN, d = T_frac(base, [N.x0 - 55, N.x1 + 55, N.y0 - 38, N.y1 + 38]); return { n, x: b.x, diff: d.n }; });
    ok(miss.n === 0 && miss.x > 30 && miss.diff === 0, "a ball that goes over the net does not start it and the band is untouched", miss);
    // --- the screen closed in the middle of a ripple
    const closed = await p.evaluate(() => { T_fresh({ mode: "bot", lv: "easy", to: 99 }, 10); const base = T_snap(); tbtNetHit(1, 10); T_at(0.1); const N = TBN, moved = T_frac(base, [N.x0 + 60, N.x1 - 60, N.y0 + 2, N.y0 + 24]).n; tbtClose(); const after = T_frac(base, [N.x0 - 55, N.x1 + 55, N.y0 - 38, N.y1 + 38]).n; return { moved, after, nw: TBF.nw }; });
    ok(closed.moved > 0 && closed.after === 0 && closed.nw === null, "closing the screen in the middle of a ripple puts the net back at once", closed);
    // --- the real frame loop: the ripple is drawn and ends by itself (no hand-set time)
    const live = await p.evaluate(() => new Promise(res => { T_fresh({ mode: "bot", lv: "easy", to: 99 }, 11); const base = T_snap(), N = TBN; TBT.tok++; const tok = TBT.tok; tbtOpen({ mode: "bot", lv: "easy", to: 99 }); TBT.hold = false; tbtNetHit(1, -20);
      let max = 0, ticks = 0; const iv = setInterval(() => { ticks++; max = Math.max(max, T_frac(base, [N.x0 + 60, N.x1 - 60, N.y0 + 2, N.y0 + 24]).frac); if (!TBF.nw || ticks > 80) { clearInterval(iv); const end = T_frac(base, [N.x0 - 55, N.x1 + 55, N.y0 - 38, N.y1 + 38]).n; res({ max: +max.toFixed(2), ticks, nw: TBF.nw, end }); } }, 50); }));
    ok(live.max > 0.1 && live.nw === null && live.ticks < 40 && live.end === 0, "in the real frame loop the ripple is drawn, ends within about a second and the band is the picture again", live);

    // --- online: the server's net event
    const onl = await p.evaluate(() => {
      const out = {}; const q = (my, z, kind, age) => { T_fresh({ mode: "bot", lv: "easy", to: 11 }, 12); TBT.mode = "online"; ARO.on = true; ARO.my = my; ARO.q = [{ at: performance.now() - ARC_DELAY - age, done: false, s: { ts: 0, sc: [0, 0], to: 11, s: "rally", sv: 0, la: my, pb: -1, ry: 3, ev: [["net", kind, 0, 8, z, 300]], b: [0, 10, 0, 0, 0, 0, 0, 0, 0], p: [[0, 22, 0, 0, 0, 0, 0, 36], [0, 22, 0, 0, 0, 0, 0, 36]] } }];
        TBF.nw = null; const base = T_snap(); try { tbtOnlineStep(1 / 60); } catch (e) { out.err = String(e).slice(0, 200); } const r = TBF.nw ? { kind: TBF.nw.kind, xh: TBF.nw.xh, A: TBF.nw.A } : null; TBF.nw = null; tbtNetStep(); return r; };
      out.mine = q(0, -50, 1, 50); out.cord = q(0, -50, 2, 50); out.other = q(1, -50, 1, 50); out.late = q(0, -50, 1, 900); return out; });
    ok(!onl.err, "tbtOnlineStep runs on a fabricated snapshot", onl);
    ok(onl.mine && onl.mine.kind === 1 && onl.mine.xh < 836, "online: the event [\"net\", 1, x, y, z = -50] starts the ripple on the left (seat 0)", onl.mine);
    ok(onl.cord && onl.cord.kind === 2 && onl.cord.A < onl.mine.A, "online: kind 2 (the cord) is a smaller ripple", onl);
    ok(onl.other && onl.other.xh > 836, "online: seat 1 sees the mirror image: the same z is on the RIGHT of the net for it", onl.other);
    ok(onl.late === null, "online: a late event (the page was in the background) does not shake the net", onl.late);
    // --- the sound is still played (the ripple is added to it, not instead)
    const snd = await p.evaluate(() => { let n = 0; const o = Snd.netHit; Snd.netHit = () => { n++; }; TBT.sfxAt = 0; T_ball(8, 0, 400, 0, 13); Snd.netHit = o; return n; });
    ok(snd === 1, "the net's sound is still played once for the touch", snd);
    await p.context().close();

    // ================= the 3D scene (the picture is under the transparent 3D canvas)
    const q = await page(true); await q.evaluate(helpers);
    await q.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); });
    await q.waitForFunction(() => TB3.st === "ready" || TB3.st === "failed", null, { timeout: 150000 });
    await sleep(800);
    const r3 = await q.evaluate(() => ({ st: TB3.st, why: TB3.why }));
    ok(r3.st === "ready", "the 3D scene is ready", r3);
    const d3 = await q.evaluate(() => { TBT.tok++; cancelAnimationFrame(TBT.raf); TBT.seed = 5; tbtReset(0); const base = T_snap(), N = TBN; const h = T_ball(8, 0, 400, 0, 14); let max = 0; for (const t of [0.08, 0.12, 0.2, 0.3]) { T_at(t); max = Math.max(max, T_frac(base, [N.x0 + 60, N.x1 - 60, N.y0 + 2, N.y0 + 24]).frac); }
      const posts = T_frac(base, [N.x0 - 55, N.x0 - 12, N.y0, N.y1]).n + T_frac(base, [N.x1 + 12, N.x1 + 55, N.y0, N.y1]).n; T_at(1.3); const end = T_frac(base, [N.x0 - 55, N.x1 + 55, N.y0 - 38, N.y1 + 38]).n; return { h, max: +max.toFixed(2), posts, end, gl: getComputedStyle(document.getElementById("tbGl")).display }; });
    ok(d3.h && d3.h.kind === 1 && d3.max > 0.1 && d3.posts === 0 && d3.end === 0, "in the 3D scene a ball into the net moves the picture's net as well (and puts it back)", d3);
    if (SHOT) { await q.evaluate(() => { T_ball(8, 0, 400, 0, 14); T_at(0.12); }); await q.screenshot({ path: path.join(SHOT, "net_ripple_3d.png") }); await q.evaluate(() => T_at(1.3)); }
    // the 3D ball, rackets and the net strips: the rAF loop of the real page with a net hit
    const live3 = await q.evaluate(() => new Promise(res => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); TBT.hold = false; const t0 = performance.now(); let errs = 0; const w = window.onerror; tbtNetHit(1, 25); setTimeout(() => res({ nw: TBF.nw, st: TB3.st, ms: Math.round(performance.now() - t0) }), 1500); }));
    ok(live3.nw === null && live3.st === "ready", "in the 3D scene's real frame loop the ripple ends by itself and the scene stays ready", live3);
    await q.context().close();

    ok(errs.length === 0, "no page errors", errs.slice(0, 3));
  } catch (e) { fail++; console.log("CRASH", e && e.stack ? e.stack.slice(0, 1200) : e); }
  await b.close(); srv.close();
  console.log(`\ntest_tennis_net: ${pass} ok, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
