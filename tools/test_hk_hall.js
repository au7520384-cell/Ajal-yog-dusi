#!/usr/bin/env node
// AIR HOCKEY OVER THE OWNER'S PICTURE:  node tools/test_hk_hall.js   (B8_ROOT=<repo copy>; SHOT=dir saves pictures; about 1 minute)
// The owner (Dec 2, 7th picture): "put the 7th picture in the air hockey, exactly like that": a blue table with a red centre line and a ring in a black marble hall with gold columns and an orange lamp in each goal
// slot.  So the room AND the table are HIS PICTURE (art/hk_hall.webp, painted on the #hkBg canvas by pro_f_hockey.js over the whole screen), the camera is a pinhole FITTED to the table of that picture (tools/measure_hk_hall.py
// + tools/fit_hk_camera.py: HK_CAM, and a warp HK_WC of the near half), and the game's own canvas (#hkCv, transparent) draws only what moves: the puck, the two mallets with their shadows, the flare of a lamp that has
// conceded, and (over them) the near rail as a piece of the picture itself.  The rules, the physics (HK_CORE) and the finger are untouched (tools/test_hockey.js, test_hockey_physics.js).
//  - the picture is shipped (1672 x 940, the very file of art/), it is painted on a canvas that covers the WHOLE screen, the game's canvas over it is transparent where nothing moves
//  - the camera: the four corners of the table, the centre line and the two light blue lines land on the picture's own (within 2 px of the 1280 x 720), the long sides lie on the picture's neon strips; the goal
//    mouths are the picture's dark slots; the warp is monotone, keeps the far half and has a round trip (the finger is mapped back)
//  - the near rail: a puck pushed to my wall beside the slot goes BEHIND the rail (a piece of the picture is laid over it), a puck in my goal falls into the dark slot and shows over the picture
//  - a goal: the lamp over the goal that conceded flares (the picture's orange ball is where the game thinks it is), the picture and the canvas zoom to the scorer, a dark layer comes and goes
//  - on every shape of screen (a 20:9 phone, a 16:9 screen, a portrait phone, a tablet) the picture's canvas is the whole screen and the 16:9 box is inside it
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs"), sleep = ms => new Promise(r => setTimeout(r, ms));
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), SHOT = process.env.SHOT || "";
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
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.toast = () => {}; const st = document.createElement("style"); st.textContent = "#modal,#toasts,#lobbyChip{display:none!important}"; document.head.appendChild(st); });
    await sleep(900);
    await p.evaluate(() => { hkOpen({ mode: "bot", lv: "easy", to: 7 }); });
    await p.waitForFunction(() => HKF.paints >= 1 && HKF.img && HKF.img.complete, null, { timeout: 30000 }); await sleep(300);
    await p.evaluate(() => { HK.tok++; cancelAnimationFrame(HK.raf); const h = document.getElementById("hkHint"); if (h) h.classList.remove("on"); });   // (the page's own loop stops: the test draws by hand)
    return { p, close: () => ctx.close() };
  };
  const K = 1280 / 1672;   // the picture (1672 x 940) -> the game's canvas (1280 x 720)
  try {
    const { p, close } = await open({ width: 915, height: 412 });
    // ================= the picture
    const file = fs.readFileSync(path.join(ROOT, "art", "hk_hall.webp"));
    const pic = await p.evaluate(() => ({ w: HKF.img.naturalWidth, h: HKF.img.naturalHeight, head: HK_HALL.slice(0, 23), b64: HK_HALL.slice(23).length, same: HK_HALL.slice(23, 23 + 4000), blur: HK_HALL_BLUR.slice(0, 23), blurLen: HK_HALL_BLUR.length }));
    ok(pic.w === 1672 && pic.h === 940 && pic.head === "data:image/webp;base64," && pic.b64 === Math.ceil(file.length / 3) * 4, "the owner's picture is shipped: 1672 x 940, the very file of art/hk_hall.webp (same size in base64)", pic);
    ok(pic.same === file.toString("base64").slice(0, 4000) && pic.blur === "data:image/webp;base64," && pic.blurLen < 12000, "...its first bytes are the file's, and a tiny blurred copy (96 x 54) is the screen's own background while the picture decodes", [pic.blurLen]);
    // the picture's own pixels: the two orange lamps are where HK_LAMPS says, the goal slot is dark between HK_SLOT, the rail's top edge is at HK_RAIL
    const px = await p.evaluate(() => { const im = HKF.img, c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext("2d"); g.drawImage(im, 0, 0);
      const at = (x, y) => Array.from(g.getImageData(Math.round(x), Math.round(y), 1, 1).data).slice(0, 3), lum = a => 0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2];
      const ring = L => { let n = 0; for (let a = 0; a < 8; a++) { const q = at(L[0] + Math.cos(a * 0.7854) * L[2] * 0.8, L[1] + Math.sin(a * 0.7854) * L[2] * 0.8); if (q[0] > 200 && q[0] > q[2] + 60) n++; } return n; };
      return { lamps: HK_LAMPS.map(L => ({ core: Math.round(lum(at(L[0], L[1]))), orange: ring(L) })), slotL: lum(at(HK_SLOT[0] + 30, 815)), slotR: lum(at(HK_SLOT[1] - 30, 815)), above: at(550, HK_RAIL - 8), below: at(550, HK_RAIL + 10), rail: HK_RAIL, slot: HK_SLOT.slice() }; });
    ok(px.lamps.every(a => a.core > 215 && a.orange >= 5), "the two lamps of HK_LAMPS are on the picture's orange balls (near and far goal): a white-hot core, an orange ring around it", px.lamps);
    ok(px.slotL < 40 && px.slotR < 40, "between HK_SLOT's columns the picture's goal slot is dark (the puck falls into it)", px);
    ok(px.above[2] > px.above[0] + 50 && Math.abs(px.below[2] - px.below[0]) < 45, "the rail's inner top edge is at HK_RAIL: blue surface above it, the grey rail under it", px);

    // ================= the layers
    const lay = await p.evaluate(() => { const ov = document.getElementById("hkScr").getBoundingClientRect(), bg = document.getElementById("hkBg"), r = bg.getBoundingClientRect(), box = document.querySelector("#hkScr .hk-box").getBoundingClientRect(), cv = document.getElementById("hkCv"), g = bg.getContext("2d"), d = g.getImageData(0, 0, bg.width, bg.height).data;
      let blue = 0; for (let i = 0; i < d.length; i += 4 * 7) { if (d[i + 2] > 110 && d[i + 2] > d[i] + 40 && d[i + 2] > d[i + 1] + 20) blue++; }
      return { bgCovers: Math.abs(r.left - ov.left) < 1 && Math.abs(r.top - ov.top) < 1 && Math.abs(r.width - ov.width) < 1 && Math.abs(r.height - ov.height) < 1, w: bg.width, h: bg.height, blue, boxIn: box.left >= ov.left - 1 && box.right <= ov.right + 1 && box.top >= ov.top - 1 && box.bottom <= ov.bottom + 1, ratio: +(box.width / box.height).toFixed(3), cvOver: document.getElementById("hkWorld").contains(cv), cvW: cv.width, cvH: cv.height, back: getComputedStyle(document.getElementById("hkScr")).backgroundImage.slice(0, 30) }; });
    ok(lay.bgCovers && lay.w >= 915 && lay.h >= 412 && lay.blue > 3000, "the picture's canvas covers the WHOLE screen (the phone's own pixels at least) and the blue table is painted on it", lay);
    ok(lay.boxIn && Math.abs(lay.ratio - 16 / 9) < 0.02 && lay.cvOver && lay.cvW >= 1280 && lay.cvH >= 720, "the game's canvas lies in the 16:9 box, inside the screen, in 1280 x 720 or more", lay);
    ok(/^url\(/.test(lay.back), "the screen has the blurred picture as its own background while the picture decodes (never a bare black one)", lay.back);
    const clear = await p.evaluate(() => { HK.st = "play"; HK.pk = { x: 20, z: -20, vx: 0, vz: 0 }; HK.ml[0].x = HK.ml[0].tx = -50; HK.ml[0].z = HK.ml[0].tz = 10; HK.ml[1].x = HK.ml[1].tx = 50; HK.ml[1].z = HK.ml[1].tz = -10; HK.lamp = [0, 0]; hkDraw(); const cv = document.getElementById("hkCv"), g = cv.getContext("2d"), sx = cv.width / 1280, sy = cv.height / 720, at = (x, y) => Array.from(g.getImageData(Math.round(x * sx), Math.round(y * sy), 1, 1).data);
      const pk = hkProj(20, 1.2, -20), m0 = hkProj(-50, 3.4, 10 + 5.4), m1 = hkProj(50, 3.4, -10 + 5.4), tab = hkProj(0, 0, 30);   // (the base's top, beside the knob)
      return { corner: at(4, 4)[3], table: at(tab[0], tab[1])[3], puck: at(pk[0], pk[1]), mine: at(m0[0], m0[1]), his: at(m1[0], m1[1]) }; });
    ok(clear.corner === 0 && clear.table === 0, "the game's canvas is transparent where nothing moves (the corner, the table): the picture shows through", clear);
    ok(clear.puck[3] === 255 && clear.puck[0] > 220 && clear.puck[1] > 190 && clear.puck[2] < 140, "the puck is drawn solid, yellow", clear.puck);
    ok(clear.mine[3] === 255 && clear.mine[0] > 200 && clear.mine[1] < 140, "my mallet is red", clear.mine);
    ok(clear.his[3] === 255 && clear.his[0] > 200 && clear.his[2] > 200 && clear.his[1] > 200, "the other mallet is silver (a blue one would be lost on the blue table)", clear.his);
    if (SHOT) await p.screenshot({ path: path.join(SHOT, "hk_00_play.png") });

    // ================= the camera: the picture's table (measured by tools/measure_hk_hall.py) on the 1280 x 720
    //   the long sides are the cyan neon strips: x = a * row + b (picture px), the far edge is the row 146.65, the red centre line the row 372.02, the light blue lines the rows 244.80 / 555.79, the near wall's foot the row 793.75
    const L = [-0.3257, 677.14], R = [0.3488, 995.19], YF = 146.65, YM = 372.02, YB = [244.80, 555.79], YN = 793.75;
    const cam = await p.evaluate(([L, R, YF, YM, YB, YN, K]) => { const out = { corners: [], sides: 0 }, P = (x, z, y = 0) => hkProj(x, y, z).map(v => v / K);   // (the picture's px)
      for (const [x, z, ex, ey] of [[100, -50, L[0] * YF + L[1], YF], [100, 50, R[0] * YF + R[1], YF], [-100, -50, L[0] * YN + L[1], YN], [-100, 50, R[0] * YN + R[1], YN]]) { const q = P(x, z); out.corners.push(+Math.hypot(q[0] - ex, q[1] - ey).toFixed(2)); }
      for (let x = -90; x <= 100; x += 10) for (const [z, S] of [[-50, L], [50, R]]) { const q = P(x, z); out.sides = Math.max(out.sides, Math.abs(q[0] - (S[0] * q[1] + S[1]))); }
      const c = P(0, 0); out.mid = [c[1] - YM, c[0] - (L[0] * c[1] + L[1] + R[0] * c[1] + R[1]) / 2];
      out.blue = [P(48.7, 0)[1] - YB[0], P(hkWxInv(-49.1), 0)[1] - YB[1]];   // (the picture's lines are at +48.7 and -49.1 cm of its symmetric table; my half of the game's X is warped: hkWx)
      const m = P(-100, -19)[0], n = P(-100, 19)[0], f = P(100, -19)[0], g = P(100, 19)[0]; out.mouth = { near: [m, n].map(Math.round), far: [f, g].map(Math.round), slot: HK_SLOT.slice() };
      out.ring = [P(15, 0), P(-15, 0), P(0, 15), P(0, -15)].map(a => a.map(Math.round));
      return out; }, [L, R, YF, YM, YB, YN, K]);
    ok(cam.corners.every(d => d < 2.6), "the four corners of the table land on the picture's (the far ones on the neon strips' ends at the far edge, the near ones at the foot of the near wall): within 2.6 px of the picture's 1672 x 940 = 2 px of the 1280 x 720", cam.corners);
    ok(cam.sides < 2.6, "the long sides of the table lie on the picture's two neon strips (19 points, within 2.6 px of the picture)", cam.sides);
    ok(Math.abs(cam.mid[0]) < 1.2 && Math.abs(cam.mid[1]) < 3, "the centre of the table is on the picture's red centre line, between its two neon strips", cam.mid);
    ok(Math.abs(cam.blue[0]) < 3.5 && Math.abs(cam.blue[1]) < 3.5, "the two light blue lines of the picture lie at x = +-49 of the table (+48.7 / -49.1: the table is symmetric, the camera is right; my half is warped)", cam.blue);
    ok(cam.mouth.near[0] >= cam.mouth.slot[0] - 12 && cam.mouth.near[1] <= cam.mouth.slot[1] + 12 && cam.mouth.near[0] <= cam.mouth.slot[0] + 12 && cam.mouth.near[1] >= cam.mouth.slot[1] - 12, "the game's goal mouth (38 cm) is the picture's near slot (within 12 px of the picture)", cam.mouth);
    ok(Math.abs(cam.mouth.far[0] - 757) < 14 && Math.abs(cam.mouth.far[1] - 918) < 14, "...and the far one the picture's far slot", cam.mouth);
    const rt = await p.evaluate(() => { let worst = 0; for (const [x, z] of [[-98, -49], [-90, -40], [-60, 0], [-5, 3], [0, 0], [70, 30], [100, 50], [95, 45], [-30, 45]]) { const s = hkProj(x, 0, z), t = hkUnproj(s[0], s[1]); worst = Math.max(worst, Math.hypot(t.x - x, t.z - z)); }
      const xs = []; for (let x = -130; x <= 130; x += 5) xs.push(hkWx(x)); let inv = 0; for (let x = -130; x <= 130; x += 5) inv = Math.max(inv, Math.abs(hkWxInv(hkWx(x)) - x));
      return { worst, inv, mono: xs.every((v, i) => !i || v > xs[i - 1]), zero: hkWx(0), far: hkWx(100) - 100, foot: hkWx(-100), slope: (hkWx(0.001) - hkWx(-0.001)) / 0.002 }; });
    ok(rt.worst < 0.01 && rt.inv < 1e-9, "a point of the table -> the screen -> the same point (the finger is mapped back), through the warp too", rt);
    ok(rt.mono && rt.zero === 0 && rt.far === 0 && Math.abs(rt.foot + 91.42) < 0.01 && Math.abs(rt.slope - 1) < 1e-3, "the warp of my half is monotone (no fold), keeps the middle and the far half, puts the near wall at -91.42 (the picture's), and is smooth at the middle", rt);

    // ================= the near rail
    //   a puck pushed to my wall beside the goal slot goes BEHIND the rail (the picture's rail is laid over it); in the slot it falls into the dark and shows
    const rail = await p.evaluate(() => { const cv = document.getElementById("hkCv"), g = cv.getContext("2d"), sx = cv.width / 1280, sy = cv.height / 720, out = {}, kx = 1280 / 1672, ky = 720 / 940;
      const yellow = (x0, y0, x1, y1) => { const d = g.getImageData(Math.round(x0 * sx), Math.round(y0 * sy), Math.max(1, Math.round((x1 - x0) * sx)), Math.max(1, Math.round((y1 - y0) * sy))).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] > 220 && d[i + 1] > 170 && d[i + 2] < 120) n++; return n; };
      const railY = HK_RAIL * ky;
      HK.pk = { x: -96, z: 42, vx: 0, vz: 0 }; HK.ml[0].x = HK.ml[0].tx = -40; HK.ml[0].z = HK.ml[0].tz = -30; hkDraw(); let c = hkProj(-96, 0, 42); out.wall = { above: yellow(c[0] - 40, 0, c[0] + 40, railY - 1), below: yellow(c[0] - 40, railY + 1, c[0] + 40, 720), y: Math.round(c[1]), rail: Math.round(railY) };
      HK.pk = { x: -105, z: 0, vx: 0, vz: 0 }; hkDraw(); c = hkProj(-105, 0, 0); out.slot = { n: yellow(c[0] - 40, c[1] - 30, c[0] + 40, c[1] + 30), y: Math.round(c[1]), rail: Math.round(railY) };
      HK.pk = { x: -60, z: 0, vx: 0, vz: 0 }; hkDraw(); c = hkProj(-60, 0, 0); out.open = yellow(c[0] - 30, c[1] - 30, c[0] + 30, c[1] + 30);
      return out; });
    ok(rail.wall.above > 20 && rail.wall.below === 0, "a puck pushed against my wall beside the slot is hidden by the near rail: its top shows over the rail's edge, nothing of it under the edge", rail);
    ok(rail.slot.n > 30, "a puck in my goal slot (past the wall) falls into the dark slot and is drawn over the picture", rail);
    ok(rail.open > 60, "a puck in the open field is drawn whole", rail.open);
    // a mallet pressed to my wall beside the slot is behind the rail too (the picture's strip is over it); it is whole at the goal mouth (the game lets it in)
    const mal = await p.evaluate(() => { const cv = document.getElementById("hkCv"), g = cv.getContext("2d"), sx = cv.width / 1280, sy = cv.height / 720, railY = HK_RAIL * 720 / 940;
      const red = (x0, y0, x1, y1) => { const d = g.getImageData(Math.round(x0 * sx), Math.round(y0 * sy), Math.max(1, Math.round((x1 - x0) * sx)), Math.max(1, Math.round((y1 - y0) * sy))).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] > 180 && d[i + 1] < 120 && d[i + 2] < 140) n++; return n; };
      HK.pk = { x: 0, z: 0, vx: 0, vz: 0 }; HK.ml[0].x = HK.ml[0].tx = -92.3; HK.ml[0].z = HK.ml[0].tz = -38; hkDraw(); const c = hkProj(-92.3, 0, -38), side = { above: red(c[0] - 60, 0, c[0] + 60, railY - 1), below: red(c[0] - 60, railY + 1, c[0] + 60, 720) };
      HK.ml[0].x = HK.ml[0].tx = -92.3; HK.ml[0].z = HK.ml[0].tz = 0; hkDraw(); const d = hkProj(-92.3, 0, 0), mouth = { above: red(d[0] - 60, 0, d[0] + 60, railY - 1), below: red(d[0] - 60, railY + 1, d[0] + 60, 720) };
      return { side, mouth }; });
    ok(mal.side.above > 40 && mal.side.below === 0, "a mallet pressed to my wall beside the goal goes behind the rail (nothing of it under the rail's top edge)", mal);
    ok(mal.mouth.above > 40 && mal.mouth.below > 10, "...but at the goal mouth it is whole (the game lets it go all the way in front of the slot)", mal);
    if (SHOT) { await p.evaluate(() => { HK.pk = { x: -96, z: 42, vx: 0, vz: 0 }; HK.ml[0].x = HK.ml[0].tx = -92.3; HK.ml[0].z = HK.ml[0].tz = -8; hkDraw(); }); await sleep(200); await p.screenshot({ path: path.join(SHOT, "hk_01_wall.png") }); }

    // ================= a goal: the lamp, the zoom, the dark layer
    const goal = await p.evaluate(() => { const cv = document.getElementById("hkCv"), g = cv.getContext("2d"), sx = cv.width / 1280, sy = cv.height / 720, kx = 1280 / 1672, ky = 720 / 940, out = {};
      const light = (L) => { const d = g.getImageData(Math.round((L[0] * kx - 6) * sx), Math.round((L[1] * ky - 6) * sy), Math.max(1, Math.round(12 * sx)), Math.max(1, Math.round(12 * sy))).data; let a = 0, n = 0; for (let i = 0; i < d.length; i += 4) { a += d[i + 3]; n++; } return Math.round(a / n); };
      HK.pk = { x: 0, z: 0, vx: 0, vz: 0 }; HK.ml[0].x = HK.ml[0].tx = -60; HK.ml[0].z = HK.ml[0].tz = 10; HK.ml[1].x = HK.ml[1].tx = 60; HK.ml[1].z = HK.ml[1].tz = -10; HK.st = "play"; HK.lamp = [0, 0]; hkDraw(); out.off = [light(HK_LAMPS[0]), light(HK_LAMPS[1])];
      HK.lamp = [1, 0]; hkDraw(); out.near = [light(HK_LAMPS[0]), light(HK_LAMPS[1])];
      HK.lamp = [0, 1]; hkDraw(); out.far = [light(HK_LAMPS[0]), light(HK_LAMPS[1])];
      HK.lamp = [1, 0]; HK.st = "goal"; HK.zoom = { t: 1.0, side: 1 }; hkDraw(); const m = (el) => { const t = getComputedStyle(el).transform; if (t === "none") return 1; const a = t.match(/matrix\(([^)]+)\)/); return a ? +a[1].split(",")[0] : -1; };
      out.zoom = { bg: m(document.getElementById("hkBg")), cv: m(document.getElementById("hkCv")), hd: getComputedStyle(document.getElementById("hkScr")).getPropertyValue("--hd").trim(), op: getComputedStyle(document.querySelector("#hkScr .hk-dim")).opacity, bgo: document.getElementById("hkBg").style.transformOrigin, cvo: document.getElementById("hkCv").style.transformOrigin };
      HK.zoom = { t: 0.2, side: 1 }; hkDraw(); out.early = { bg: m(document.getElementById("hkBg")), hd: getComputedStyle(document.getElementById("hkScr")).getPropertyValue("--hd").trim() };
      HK.st = "play"; HK.lamp = [0, 0]; hkDraw(); out.back = { bg: m(document.getElementById("hkBg")), cv: m(document.getElementById("hkCv")), hd: getComputedStyle(document.getElementById("hkScr")).getPropertyValue("--hd").trim(), bgT: document.getElementById("hkBg").style.transform, cvT: document.getElementById("hkCv").style.transform };
      return out; });
    ok(goal.off[0] === 0 && goal.off[1] === 0 && goal.near[0] > 200 && goal.near[1] === 0 && goal.far[1] > 150 && goal.far[0] === 0, "the lamp over the goal that conceded flares (the near one, then the far one: bright at the picture's orange ball, clear elsewhere)", goal);
    ok(Math.abs(goal.zoom.bg - 1.7) < 0.02 && Math.abs(goal.zoom.cv - 1.7) < 0.02 && goal.zoom.bgo !== "" && goal.zoom.cvo !== "", "after a goal the picture and the game's canvas zoom together (1.7 x, about the scorer's mallet)", goal.zoom);
    ok(Math.abs(+goal.zoom.hd - 0.35) < 0.01 && Math.abs(+goal.zoom.op - 0.35) < 0.01 && goal.early.bg > 1 && goal.early.bg < 1.7 && +goal.early.hd > 0 && +goal.early.hd < 0.35, "...and a dark layer comes with it (35 % over the picture and the canvas), growing as the camera goes in", goal);
    ok(goal.back.bg === 1 && goal.back.cv === 1 && +goal.back.hd === 0 && goal.back.bgT === "" && goal.back.cvT === "", "when play goes on the zoom and the dark layer are gone", goal.back);

    // the whole run of a goal by the game's own clock: the flare, the zoom and the dim are on while the goal lasts, the next serve is clean
    const run = await p.evaluate(() => { HK.st = "play"; HK.pk = { x: -90, z: 0, vx: -250, vz: 0 }; HK.ml[0].x = HK.ml[0].tx = -60; HK.ml[0].z = HK.ml[0].tz = 30; HK.lamp = [0, 0]; HK.zoom = { t: 0, side: 0 };
      const seen = { lamp: false, zoom: 0, hd: 0 }; for (let i = 0; i < 200; i++) { hkStep(1 / 60); hkDraw(); if (HK.lamp[0]) seen.lamp = true; seen.zoom = Math.max(seen.zoom, +(getComputedStyle(document.getElementById("hkCv")).transform.match(/matrix\(([^,]+)/) || [0, 1])[1]); seen.hd = Math.max(seen.hd, +getComputedStyle(document.getElementById("hkScr")).getPropertyValue("--hd")); }
      return { seen, st: HK.st, sc: HK.sc.join(":"), cvT: document.getElementById("hkCv").style.transform, hd: getComputedStyle(document.getElementById("hkScr")).getPropertyValue("--hd").trim() }; });
    ok(run.sc === "0:1" && run.seen.lamp && run.seen.zoom > 1.6 && run.seen.hd > 0.3 && (run.st === "serve" || run.st === "play") && run.cvT === "" && +run.hd === 0, "a real goal (the puck into my slot): the lamp lights, the camera goes to the scorer and the arena darkens, then the serve is clean (no zoom left, no dark layer)", run);

    // ================= the shapes of screen: the picture's canvas is the whole screen, the box is in it
    await close();
    for (const [vw, vh, nm] of [[1280, 720, "a 16:9 screen"], [412, 915, "a portrait phone (the page is turned)"], [1024, 768, "a tablet (4:3)"], [915, 412, "a 20:9 phone"]]) {
      const Q = await open({ width: vw, height: vh }); const q = Q.p;
      const s = await q.evaluate(() => { const ov = document.getElementById("hkScr").getBoundingClientRect(), bg = document.getElementById("hkBg"), r = bg.getBoundingClientRect(), box = document.querySelector("#hkScr .hk-box").getBoundingClientRect(), w = document.getElementById("hkWrap").getBoundingClientRect(), mk = [...document.querySelectorAll("#hkWrap .hk-m")].map(i => i.getBoundingClientRect()), g = bg.getContext("2d");
        const at = (x, y) => g.getImageData(Math.min(bg.width - 1, Math.max(0, Math.round(x))), Math.min(bg.height - 1, Math.max(0, Math.round(y))), 1, 1).data;
        let dark = 0, n = 0; for (let i = 0; i <= 10; i++) for (const [fx, fy] of [[i / 10, 0], [i / 10, 1], [0, i / 10], [1, i / 10]]) { n++; if (at(fx * (bg.width - 1), fy * (bg.height - 1))[3] < 255) dark++; }   // (dark = a transparent pixel on the edge)
        return { rot: document.documentElement.classList.contains("rot"), covers: Math.abs(r.left - ov.left) < 1.5 && Math.abs(r.top - ov.top) < 1.5 && Math.abs(r.width - ov.width) < 1.5 && Math.abs(r.height - ov.height) < 1.5, boxIn: box.left >= ov.left - 1.5 && box.right <= ov.right + 1.5 && box.top >= ov.top - 1.5 && box.bottom <= ov.bottom + 1.5, ratio: +(box.width / box.height).toFixed(3), wrapIsBox: Math.abs(w.width - box.width) < 1.5 && Math.abs(w.height - box.height) < 1.5, marks: mk.length, canvas: [bg.width, bg.height], dark, n, paints: HKF.paints }; });
      ok(s.covers && s.boxIn && s.wrapIsBox && s.marks === 3 && (Math.abs(s.ratio - 16 / 9) < 0.02 || (s.rot && Math.abs(1 / s.ratio - 16 / 9) < 0.02)), `${nm}: the picture's canvas is the whole screen, the 16:9 box and its three marks are inside it`, s);
      ok(s.dark === 0, `${nm}: the picture's canvas is painted to the very edge of the screen (the picture and its faded mirror images: no transparent pixel on the 4 edges)`, s);
      if (SHOT) await q.screenshot({ path: path.join(SHOT, `hk_shape_${vw}x${vh}.png`) });
      await Q.close();
    }
    ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} srv.close(); process.exit(fail ? 1 : 0);
})();
