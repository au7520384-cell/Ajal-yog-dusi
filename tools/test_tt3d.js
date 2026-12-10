#!/usr/bin/env node
// TABLE TENNIS IN 3D, over the owner's hall:  node tools/test_tt3d.js   (B8_ROOT=<repo copy>; about 3 minutes: one browser with SOFTWARE WebGL, a real server for the file check)
// The owner (Nov 28, with GLB models and a video): "the racket must stand like in real table tennis, not just upright; make it like this video"; (Nov 29, two pictures: his golden hall with a blue table, and the 3D pub look
// of before): "put the 1st in the place of the 2nd, exactly like that".  So the room AND the table are now HIS PICTURE (art/tt_hall.webp, painted on the #tbBg canvas by pro_g_tennis.js), the camera is a pinhole FITTED to the
// table of that picture (tools/fit_tt_camera.py; a warp tbtWx puts the net where the picture has it), and pro_gy_tt3d.js draws with three.js only what moves: the two bats, the ball and their shadows on the table, on a
// TRANSPARENT canvas (#tbGl) over the picture (the files of tt3d/: three.min.js, paddle.glb, ball.glb; the table model of before is gone).  The rules / physics / finger of pro_g_tennis.js are untouched.
// (Dec 3: the owner's dark wooden hall replaced the golden one: a new picture, measured by tools/measure_tt_hall.py, a new fit: TBT_CAM, TBT_WM; the checks below are the same.)
//  - the scene is built (three.js r159: lights, an invisible shadow plane, an invisible slab under the table top, two bats, the ball: no room, no table, no net), the canvas is transparent and shows
//  - the 3D camera is the flat picture's pinhole over the canvas with its margins (the screen's shape): eight world points land on the same pixels (< 0.5 px) as tbtProj says; the table's four corners and the net land
//    on the picture's own (the corners within 2 px of the 1280 x 720, the net within 4)
//  - the bat is NOT just upright: its handle points to the owner's hand; the red side looks to the owner, the black side to the opponent; the bats stand in the picture's racket planes (warped); the ball is the game's size
//  - the 3D canvas is clear where only the picture is, the ball and the bats are solid, a ball under the table top is hidden by the slab; a racket at the very edge is not cut off by the 16:9 box (the canvas has margins)
//  - without a real GPU (software GL) or without the files the flat bats and ball are drawn over the picture (nothing breaks); a slow phone gets a smaller picture, then no shadows
//  - the flat bat (no GPU) is the same bat as the 3D one: two pictures of paddle.glb (TBT_BAT, made by tools/make_bat_sprites.js; stale pictures fail), the red side on mine, the black on the opponent's, the head up and the handle down
//  - the server serves the three files (the right types) and no table model; the credits of the two authors of the bat and the ball (CC BY 4.0) are in the game's Settings and in tt3d/CREDITS.txt
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs"), os = require("os"), { spawn } = require("child_process");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
(async () => {
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : f.endsWith(".js") ? "text/javascript" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch({ args: GL }), errs = [];
  const page = async (opt = {}) => {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", hasTouch: true, isMobile: true, serviceWorkers: "block" }), p = await ctx.newPage();   // (the page's service worker would fetch the files itself, past the test's route)
    p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
    await p.addInitScript(o => { window.__WZ_OFF = true; if (o.force) window.__TB3_FORCE = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" })); }, opt);
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
    if (opt.block) await p.route(/tt3d\//, r => r.abort());
    await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.toast = () => {}; const st = document.createElement("style"); st.textContent = "#modal,#toasts,#lobbyChip{display:none!important}"; document.head.appendChild(st); });
    await sleep(1000); return p;
  };
  try {
    // ================= the 3D scene
    const p = await page({ force: true });
    await p.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); });
    await p.waitForFunction(() => TB3.st === "ready" || TB3.st === "failed", null, { timeout: 150000 });
    const st = await p.evaluate(() => ({ st: TB3.st, why: TB3.why, three: window.THREE && THREE.REVISION, glShown: document.getElementById("tbGl").style.display !== "none", w: document.getElementById("tbGl").width, h: document.getElementById("tbGl").height }));
    ok(st.st === "ready" && st.three === "159" && st.glShown && st.w >= 1280 && st.h >= 720, "the 3D scene is built (three.js r159), the canvas shows, 1280 x 720 or more", st);
    const alpha = await p.evaluate(() => { const R = TB3.R, a = R.getContext().getContextAttributes(); return { alpha: a.alpha, clear: R.getClearAlpha(), bg: TB3.S.background, w: document.getElementById("tbGl").width, mx: TBF.mx, my: TBF.my, pr: TB3.pf }; });
    ok(alpha.alpha === true && alpha.clear === 0 && alpha.bg === null, "the 3D canvas is TRANSPARENT (an alpha context, clear alpha 0, no scene background: the owner's picture shows through it)", alpha);
    ok(alpha.mx === 160 && alpha.my === 0 && alpha.w === Math.round((1280 + 2 * alpha.mx) * alpha.pr), "on this 20:9 phone the 3D canvas is the field plus the margins of the screen (160 px of the 1280 each side)", alpha);
    await p.evaluate(() => { TBT.tok++; cancelAnimationFrame(TBT.raf); });   // freeze the loop: the test steps the game by hand

    // the camera is the flat picture's pinhole (over the canvas with its margins); the world point is warped like the picture's table (tbtWx)
    const cam = await p.evaluate(() => { const pts = [[-137, 0, -76], [137, 0, 76], [0, 15.25, 0], [-162, 40, 60], [162, 30, -50], [60, 20, 10], [-200, 5, 0], [100, 60, -30]], mx = TBF.mx, my = TBF.my, W = 1280 + 2 * mx, H = 720 + 2 * my; let d = 0, rows = [];
      for (const [x, y, z] of pts) { const v = new THREE.Vector3(tbtWx(x), y, z).project(TB3.C), a = [(v.x + 1) / 2 * W - mx, (1 - v.y) / 2 * H - my], f = tbtProj(x, y, z); d = Math.max(d, Math.abs(a[0] - f[0]), Math.abs(a[1] - f[1])); rows.push([a.map(Math.round), f.map(Math.round)]); } return { d, rows: rows.slice(0, 3) }; });
    ok(cam.d < 0.5, "the 3D camera is the flat picture's pinhole: eight points land on the same pixels (max difference < 0.5 px)", cam);

    // the picture's table: where its four corners and its net are on the 1280 x 720 (measured on the picture, 1672 x 940, by tools/measure_tt_hall.py; the hall of Dec 10)
    const fit = await p.evaluate(() => { const k = 1280 / 1672, un = q => [TBT_Z.cx + (q[0] - TBT_Z.tx) / TBT_Z.k, TBT_Z.cy + (q[1] - TBT_Z.ty) / TBT_Z.k], E = { nl: [303.9, 763.4, -137, -76.25], nr: [1369.5, 763.4, -137, 76.25], fl: [610.8, 433.9, 137, -76.25], fr: [1062.9, 433.9, 137, 76.25] }; let worst = 0; for (const n in E) { const [px, py, x, z] = E[n], q = un(tbtProj(x, 0, z)); worst = Math.max(worst, Math.hypot(px * k - q[0], py * k - q[1])); }
      const top = un(tbtProj(0, 15.25, 0))[1], base = un(tbtProj(0, 0, 0))[1], xs = []; for (let x = -220; x <= 220; x += 10) xs.push(tbtWx(x)); return { worst, top: top - 508.4 * k, base: base - 577.0 * k, a: [tbtWx(-137) + 137, tbtWx(0) - TBT_WM, tbtWx(137) - 137], mono: xs.every((v, i) => !i || v > xs[i - 1]) }; });
    ok(fit.worst < 2, "the four corners of the picture's table land within 2 px of where the picture has them", fit);
    ok(Math.abs(fit.top) < 4 && Math.abs(fit.base) < 4, "the net (its top and its foot) lands within 4 px of the picture's net", fit);
    ok(fit.a.every(v => Math.abs(v) < 1e-6) && fit.mono, "the warp keeps the table's ends, puts the net where the picture has it (-40.1 cm: the Dec 10 hall), and is monotone (no fold)", fit);

    // the scene: no room, no table, no net: lights, two invisible helpers, the two bats, the ball
    const sc = await p.evaluate(() => { const own = new Set(); for (const o of [TB3.pad[0], TB3.pad[1], TB3.ball]) if (o) o.traverse(x => own.add(x)); const extra = [], lights = [], names = []; TB3.S.traverse(o => { if (o.name) names.push(o.name); if (o.isMesh && !own.has(o)) extra.push(o.material.type + (o.material.colorWrite === false ? "/depth-only" : "")); if (o.isLight) lights.push(o.type); });
      const bb = new THREE.Box3().setFromObject(TB3.ball); return { extra: extra.sort(), lights: lights.sort(), names, ballD: bb.max.x - bb.min.x, bats: TB3.pad.filter(Boolean).length }; });
    ok(JSON.stringify(sc.extra) === JSON.stringify(["MeshBasicMaterial/depth-only", "ShadowMaterial"]) && JSON.stringify(sc.lights) === JSON.stringify(["DirectionalLight", "HemisphereLight"]) && sc.bats === 2 && !sc.names.some(n => /table|net|room|wall|floor/i.test(n)), "the scene holds two lights, the shadow plane, the slab, two bats and the ball: no table, no net, no room, no hand", sc);
    ok(Math.abs(sc.ballD - 4.4) < 0.3, "the ball is the game's size (4.4 cm across: TBT_R 2.2, like the ball of Ping Pong Fury; Dec 6, it was 6.4 cm: so it lies ON the table)", sc.ballD);
    // no hand (Dec 4, later - the owner, three pictures of the serve: "take the hand that holds the ball away"): the ball waits in the air at the toss place and nothing is drawn under it (the open palm of the earlier version is gone, with its functions)
    const nohand = await p.evaluate(() => { let skin = 0, meshes = 0; TB3.S.traverse(o => { if (o.isMesh) { meshes++; if (o.material && o.material.color && o.material.color.getHex() === 0xe8b48c) skin++; } }); return { skin, meshes, palm: TB3.palm === undefined, fns: [typeof tb3PalmBuild, typeof tb3PalmPlace, typeof tbtDrawPalm] }; });
    ok(nohand.skin === 0 && nohand.palm && nohand.fns.every(t => t === "undefined"), "there is no hand: nothing of skin colour in the 3D scene, no TB3.palm, no palm functions (the owner: take the hand that holds the ball away)", nohand);
    // (Dec 4: the racket moves along the table: its plane is lx cm in front of its base line, toward the net; waiting it stands at TBT_K.pl, here also far up the table)
    const stand = await p.evaluate(() => { const o = {}; for (const [name, l0, l1] of [["wait", TBT_K.pl, TBT_K.pl], ["far", 80, 100], ["near", TBT_LX0, TBT_LX0], ["net", TBT_LX1, TBT_LX1]]) { TBT.p[0].lx = l0; TBT.p[1].lx = l1; tb3Frame(); o[name] = { me: TB3.pad[0].position.x - tbtWx(tbtXr(0, l0)), opp: TB3.pad[1].position.x - tbtWx(tbtXr(1, l1)), at: [+TB3.pad[0].position.x.toFixed(1), +TB3.pad[1].position.x.toFixed(1)] }; }
      TBT.p[0].lx = TBT.p[1].lx = TBT_K.pl; tb3Frame(); o.ball = TB3.ball.position.x - tbtWx(TBT.b.x); return o; });
    ok(["wait", "far", "near", "net"].every(n => Math.abs(stand[n].me) < 1e-6 && Math.abs(stand[n].opp) < 1e-6) && Math.abs(stand.ball) < 1e-6, "the bats stand in the picture's racket planes (lx cm in front of each base line, warped: tbtWx of the game's X), waiting, far up the table, at the near end and at the net, and the ball in its warped place", stand);
    ok(stand.far.at[0] > stand.wait.at[0] + 20 && stand.far.at[1] < stand.wait.at[1] - 20 && stand.near.at[0] < stand.wait.at[0], "...and a racket pushed up the table is drawn nearer the net, one pulled back farther from it (for both rackets)", stand);

    // the bat's pose
    const posed = await p.evaluate(() => { const T = THREE, out = {};
      const at = (z, y) => { const P = TBT.p[0]; P.z = P.tz = z; P.y = y; P.lx = P.lxp = P.tlx = TBT_K.pl; P.tl = 0; P.tp = 0; P.sw = 0; tb3Pose(0); const g = TB3.pad[0], h = new T.Vector3(0, -1, 0).applyQuaternion(g.quaternion), r = new T.Vector3(0, 0, 1).applyQuaternion(g.quaternion), u = new T.Vector3(0, 1, 0).applyQuaternion(g.quaternion);
        return { h: h.toArray().map(v => +v.toFixed(2)), red: r.toArray().map(v => +v.toFixed(2)), up: u.toArray().map(v => +v.toFixed(2)) }; };
      out.mid = at(0, 35); out.left = at(-70, 30); out.right = at(80, 45); out.high = at(10, 75); out.low = at(0, 8);
      out.grid = []; for (const z of [-90, -45, 0, 45, 90]) for (const y of [8, 35, 75]) out.grid.push(at(z, y).h);
      const P1 = TBT.p[1]; P1.z = P1.tz = 0; P1.y = 35; P1.lx = P1.lxp = P1.tlx = TBT_K.pl; P1.tl = 0; P1.tp = 0; P1.sw = 0; tb3Pose(1); const g1 = TB3.pad[1]; out.opp = { h: new T.Vector3(0, -1, 0).applyQuaternion(g1.quaternion).toArray().map(v => +v.toFixed(2)), red: new T.Vector3(0, 0, 1).applyQuaternion(g1.quaternion).toArray().map(v => +v.toFixed(2)) };
      return out; });
    ok(posed.mid.h[2] > 0.3 && posed.mid.h[1] < -0.3, "the handle of MY bat points down and to my right (not straight down: not 'just upright')", posed.mid);
    ok(posed.left.h[2] > posed.mid.h[2] + 0.1, "a bat at my left has its handle pointing more to the right (toward my hand)", [posed.left.h, posed.mid.h]);
    ok(posed.right.h[2] < posed.mid.h[2] - 0.2, "a bat at my right has its handle turned toward the left (my hand is behind it)", [posed.right.h, posed.mid.h]);
    ok(posed.grid.every(h => h[1] < -0.15), "the handle never points up (15 places of the bat's range)", posed.grid);
    ok(posed.grid.every(h => Math.abs(h[2]) > 0.08), "...and is never straight down (15 places of the bat's range)", posed.grid);
    ok(posed.mid.red[0] < -0.6 && posed.low.red[0] < -0.6, "the RED side looks to me (the camera, -X) on my bat", [posed.mid.red, posed.low.red]);
    ok(posed.opp.red[0] > 0.6, "the opponent's bat shows its BLACK side to me (its red side looks away)", posed.opp);
    ok(posed.opp.h[2] < -0.2 && posed.opp.h[1] < -0.2, "the opponent's handle points to HIS hand (down and to his right = my left)", posed.opp);

    // Dec 10 (the owner: "when I go to return it the ball goes through UNDER the racket"): the racket is hit where it is DRAWN. The 3D bat's head and its handle (down and to the side, as a hand holds it) - every
    // point of the model, at 8 poses - is inside the zone the game plays the ball from (tbtOnBat: the head's reach + the handle); until Dec 10 only a circle round the head counted, so a ball that touched the drawn
    // handle went through it. And the zone is no bigger than the bat: a ball 6 cm clear of every point of the bat is not played.
    const onbat = await p.evaluate(() => { const T = THREE, out = []; let inN = 0, n = 0, farN = 0, farOn = 0;
      for (const [z, y, sw, sz] of [[0, 35, 0, 0], [-60, 25, 0, 0], [60, 30, 0, 0], [0, 12, 0, 0], [-30, 50, 0.4, 300], [40, 20, -0.4, -300], [70, 40, 0, 0], [-70, 15, 0, 0]]) {
        const P = TBT.p[0]; P.z = P.tz = z; P.y = y; P.lx = P.lxp = P.tlx = TBT_K.pl; P.tl = 0; P.tp = 0; P.sw = sw; P.sz = sz; tb3Pose(0); const g = TB3.pad[0]; g.updateMatrixWorld(true); const pts = [];
        g.traverse(o => { if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return; const a = o.geometry.attributes.position, v = new T.Vector3(); for (let i = 0; i < a.count; i += 3) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); pts.push([v.z - P.z, v.y - P.y]); } });
        let bad = 0; for (const [dz, dy] of pts) { n++; if (tbtOnBat(0, dz, dy)) inN++; else bad++; } out.push({ z, y, sw, pts: pts.length, bad });
        for (let dz = -45; dz <= 45; dz += 3) for (let dy = -50; dy <= 30; dy += 3) { let m = 1e9; for (const q of pts) { const d = Math.hypot(q[0] - dz, q[1] - dy); if (d < m) m = d; } if (m > 6) { farN++; if (tbtOnBat(0, dz, dy)) farOn++; } }
      }
      const P0 = TBT.p[0]; P0.sw = 0; P0.sz = 0; return { rate: inN / n, n, farN, farOn, out }; });
    ok(onbat.n > 500 && onbat.rate >= 0.995, "every point of the DRAWN bat (its head and its handle, 8 poses) is a place the ball is played from (Dec 10: a ball that touched the handle went through it)", onbat);
    ok(onbat.farN > 1000 && onbat.farOn <= 0.03 * onbat.farN, "...and a ball 6 cm clear of the bat is not played (the zone is the bat's own, not a big magnet)", onbat);

    // drawn: the 3D canvas is CLEAR where only the picture is (the table), the ball and the bats are solid, a ball under the table top is hidden; the flat canvas over it is clear
    const px = await p.evaluate(() => { tbtReset(0); for (let i = 0; i < 20; i++) tbtStep(1 / 60); TBT.st = "rally";   // (a rally: the server's palm is not drawn, only the table, the ball and the bats are looked at here)

      const shot = () => { tb3Frame(); const gl = document.getElementById("tbGl"), c = document.createElement("canvas"); /* (read in the same task: the buffer of a WebGL canvas is cleared once it is shown) */ c.width = gl.width; c.height = gl.height; const g = c.getContext("2d"); g.drawImage(gl, 0, 0); return { g, sx: gl.width / (1280 + 2 * TBF.mx), sy: gl.height / (720 + 2 * TBF.my) }; };
      const at = (S, f) => Array.from(S.g.getImageData(Math.round((f[0] + TBF.mx) * S.sx), Math.round((f[1] + TBF.my) * S.sy), 1, 1).data), out = {};
      Object.assign(TBT.b, { x: 80, y: 60, z: 70, vx: 0, vy: 0, vz: 0 }); TBT.p[0].z = TBT.p[0].tz = -60; TBT.p[0].y = 60; TBT.p[1].z = TBT.p[1].tz = 60; TBT.p[1].y = 60;   // (the rackets are put where they are looked at: the racket's height is its own, it would go back to 22 cm if the game ran)
      let S = shot(); out.table = at(S, tbtProj(-60, 0, 30)); out.net = at(S, tbtProj(0, 8, 0));   // (the table and the net are the picture: nothing of the 3D there)
      Object.assign(TBT.b, { x: 0, y: 25, z: 0 }); S = shot(); out.ballUp = at(S, tbtProj(0, 25, 0));
      Object.assign(TBT.b, { x: 0, y: -8, z: 0 }); S = shot(); out.ballUnder = at(S, tbtProj(0, -8, 0));
      Object.assign(TBT.b, { x: 0, y: 25, z: -150 }); S = shot(); out.ballOff = at(S, tbtProj(0, 25, -150));   // (beside the table: no slab there, the ball shows)
      TBT.p[0].z = TBT.p[0].tz = 0; TBT.p[0].y = 35; TBT.p[0].tl = TBT.p[0].tp = TBT.p[0].sw = 0; Object.assign(TBT.b, { x: 60, y: 60, z: 70 }); S = shot(); out.bat = at(S, tbtProj(tbtXr(0, TBT.p[0].lx), TBT.p[0].y, TBT.p[0].z));
      out.flat = Array.from(document.getElementById("tbCv").getContext("2d").getImageData(Math.round(TBF.mx + 640), Math.round(TBF.my + 360), 1, 1).data)[3]; out.flatCorner = document.getElementById("tbCv").getContext("2d").getImageData(5, 5, 1, 1).data[3]; return out; });
    ok(px.table[3] === 0 && px.net[3] === 0, "the 3D canvas is clear where the picture's table and net are (the picture shows through)", px);
    ok(px.ballUp[3] === 255 && px.ballUp[0] > 120, "the ball over the table is solid (orange)", px.ballUp);
    ok(px.ballUnder[3] === 0, "a ball under the table top is hidden (the invisible slab)", px.ballUnder);
    ok(px.ballOff[3] === 255, "...but beside the table it shows", px.ballOff);
    ok(px.bat[3] === 255 && px.bat[0] > 100 && px.bat[0] > px.bat[2] * 1.4, "my bat is solid, its red side to me", px.bat);
    ok(px.flat === 0 && px.flatCorner === 0, "the flat canvas over it is clear (only the game's marks are drawn on it)", px);

    // a racket at the very edge of the table is not cut off by the 16:9 box: the canvas has margins (a 20:9 phone: 160 px each side)
    const edge = await p.evaluate(() => { const P = TBT.p[0]; let lo = 60, hi = 400; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (tbtProj(tbtXr(0, TBT_LXB), 12, m)[0] < 1280) lo = m; else hi = m; } P.z = P.tz = (lo + hi) / 2; P.lx = P.tlx = TBT_LXB; P.y = 12;   /* (Dec 6: the picture is zoomed out - TBT_Z - so the side of the table is nearer the middle: the z that puts the racket's centre on the box's edge is looked for, it was 100) */ Object.assign(TBT.b, { x: 0, y: -50, z: 0 }); tb3Frame(); /* (the nearest depth, the side of the table: the racket's centre is on the box's edge, 1280 px. A player's racket no longer goes there - TBT_LX0 18, TBT_ZM 78, over the table - so the scene is set by hand at the old extreme: it is the renderer's margin that is tested) */ const gl = document.getElementById("tbGl"), c = document.createElement("canvas"); c.width = gl.width; c.height = gl.height; const g = c.getContext("2d"); g.drawImage(gl, 0, 0);
      const sx = gl.width / (1280 + 2 * TBF.mx), count = (x0, x1) => { const d = g.getImageData(Math.round((x0 + TBF.mx) * sx), 0, Math.max(1, Math.round((x1 - x0) * sx)), gl.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; };
      return { inside: count(1180, 1280), outside: count(1280, 1280 + TBF.mx), farOut: count(1280 + TBF.mx - 6, 1280 + TBF.mx), mx: TBF.mx }; });
    ok(edge.inside > 500 && edge.outside > 500, "a racket at the side of the table, pulled back to the end nearest to the camera, is drawn on both sides of the 16:9 box's edge (it is not cut at the box)", edge);
    // a rally played in 3D draws without errors (the game's own time stepped by hand; the bot serves first: it tosses and strikes by itself, a human would have to tap and swipe)
    const rally = await p.evaluate(() => { tbtReset(1); let draws = 0, mr = 0; for (let i = 0; i < 360; i++) { const b = TBT.b, P = TBT.p[0], pr = TBT.st === "rally" && b.vx < 0 && TBT.path && TBT.pathK === 0 ? tbtNear(TBT.path, 0, TBT_K.pl) : null; if (pr) { P.tz = pr.z; P.tlx = TBT_K.pl; if (pr.t < 0.2) { P.hz = 60; P.hy = 260; P.hs = 0.1; } } tbtStep(1 / 60); mr = Math.max(mr, TBT.rally); if (i % 6 === 0) { tbtDraw(); draws++; } } return { draws, calls: TB3.R.info.render.calls, bn: TBT.bn, sc: TBT.sc, rally: TBT.rally, mr }; });
    ok(rally.draws > 50 && rally.calls >= 3 && rally.mr >= 2, "a rally drawn by WebGL (60 frames: the bot serves, the ball is returned at least once): the scene renders (the slab, the shadow plane, the bats and the ball: a few draw calls a frame, no room to draw any more)", rally);
    ok(errs.length === 0, "no page errors in the 3D scene", errs.slice(0, 4));

    // the slow phone: a smaller picture, then no shadows
    const ad = await p.evaluate(() => { TB3.fa = TB3.fn = 0; const a = TB3.q; for (let i = 0; i < 90; i++) tb3Adapt(40); const q1 = [TB3.q, document.getElementById("tbGl").width], w1 = Math.round((1280 + 2 * TBF.mx) * 0.75); for (let i = 0; i < 90; i++) tb3Adapt(40); const q2 = [TB3.q, document.getElementById("tbGl").width, TB3.R.shadowMap.enabled]; for (let i = 0; i < 90; i++) tb3Adapt(10); return { a, q1, w1, q2, fast: TB3.q }; });
    ok(ad.a === 0 && ad.q1[0] === 1 && ad.q1[1] === ad.w1 && ad.q2[0] === 2 && ad.q2[2] === false && ad.fast === 2, "a slow phone (40 ms a frame) gets a smaller picture (three quarters of the width), then no shadows; it stops there", ad);
    // credits
    const cr = await p.evaluate(() => { buildSettings(); return $("setBody").textContent; });
    ok(!/alixor22/.test(cr) && /ScanWOW/.test(cr) && /AndrewHunt95/.test(cr) && /CC BY 4\.0/.test(cr), "the authors of the bat and the ball (CC BY 4.0) are named in the Settings screen (the table model is gone, so is its author)", cr.slice(-400));
    await p.context().close();

    // ================= software GL (no real GPU): the flat picture, as before
    const q = await page({ force: false });
    await q.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }); await sleep(2500);
    const fb = await q.evaluate(() => { tbtDraw(); const c = document.getElementById("tbCv"), g = c.getContext("2d"), d = g.getImageData(0, 0, c.width, c.height).data; let red = 0; for (let i = 0; i < d.length; i += 4 * 5) if (d[i] > 190 && d[i + 1] < 110 && d[i + 2] < 120 && d[i + 3] > 200) red++;
      return { st: TB3.st, why: TB3.why, glHidden: document.getElementById("tbGl").style.display === "none", bg: g.getImageData(5, 5, 1, 1).data[3], red, hall: TBF.paints || 0 }; });
    ok(fb.st === "failed" && fb.glHidden && fb.bg === 0 && fb.red > 100 && fb.hall >= 1, "no real GPU (software GL): the flat bats and ball are drawn over the picture (the flat canvas is clear, my red bat is on it, the hall is painted, the 3D canvas stays hidden)", fb);
    // the flat bat IS the 3D bat's picture (the owner, Dec 6: "why a toy racket": it was a red disc with a flag): TBT_BAT = two pictures of tt3d/paddle.glb (tools/make_bat_sprites.js) drawn through the 3D bat's own frame (tbtBatAxes): the red side on
    // mine, the black side on the opponent's, the head at +Y, the handle at -Y (a flipped or mirrored picture, or one of another model, fails here)
    const sha = require("crypto").createHash("sha1").update(fs.readFileSync(path.join(ROOT, "tt3d", "paddle.glb"))).digest("hex").slice(0, 12);
    const fl = await q.evaluate(() => {
      const cv = document.getElementById("tbCv"), g = cv.getContext("2d"), dec = TBT_BAT ? ["r", "k"].map(s => { const im = tbtBatImg(s); return !!(im && im.complete && im.naturalWidth > 50); }) : [false, false];
      TBT.b.x = 0; TBT.b.y = 600; TBT.b.z = 0; TBT.marks.length = 0; TBT.aimMk = null; TBT.guide = null; TBT.fx = null;
      const out = {src: TBT_BAT && TBT_BAT.src, dec, win: TBT_BAT && [TBT_BAT.x0, TBT_BAT.x1, TBT_BAT.y0, TBT_BAT.y1]};
      for (const k of [0, 1]) {
        const P = TBT.p[k]; P.z = P.tz = 0; P.y = 28; P.lx = P.lxp = P.tlx = k === 0 ? 60 : 40; P.tl = 0; P.tp = 0; P.sw = 0; P.hold = 1; const O = TBT.p[1 - k]; O.z = O.tz = 400;   // (the other bat out of the picture: since Dec 10 the camera is lower, and the far bat stands on the screen right above mine)
        tbtDraw();
        const A = tbtBatAxes(k), wx = tbtWx(A.X), at = (a, b) => { const q = tbtProjW(wx + A.Xb[0] * a + A.Y[0] * b, A.y + A.Xb[1] * a + A.Y[1] * b, A.z + A.Xb[2] * a + A.Y[2] * b), d = g.getImageData(Math.round(q[0] + TBF.mx), Math.round(q[1] + TBF.my), 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
        out["k" + k] = {head: at(0, 0), grip: at(0, -20), above: at(0, 16), beside: at(15, 0)};
      }
      return out;
    });
    ok(fl.src === sha, "the flat bats are the pictures of THIS tt3d/paddle.glb (after changing the model run: node tools/make_bat_sprites.js)", {have: fl.src, want: sha});
    ok(fl.dec[0] && fl.dec[1] && fl.win && fl.win[0] <= -7.5 && fl.win[1] >= 7.5 && fl.win[2] <= -17.4 && fl.win[3] >= 7.7, "TBT_BAT holds both pictures, decoded, and its window holds the whole model", fl);
    const red = c => c[3] > 200 && c[0] > 150 && c[1] < 100 && c[2] < 90, dark = c => c[3] > 200 && c[0] < 90 && c[1] < 90 && c[2] < 90, solid = c => c[3] > 200, clear = c => c[3] === 0;
    ok(red(fl.k0.head) && solid(fl.k0.grip) && clear(fl.k0.above) && clear(fl.k0.beside), "my flat bat: the red rubber in the middle of the head, the handle below it (-Y), nothing above the head (+Y) or at its side", fl.k0);
    ok(dark(fl.k1.head) && solid(fl.k1.grip) && clear(fl.k1.above) && clear(fl.k1.beside), "the opponent's flat bat: the black rubber, the handle at -Y, nothing above the head or at its side", fl.k1);
    await q.context().close();

    // ================= the files missing: the flat picture too
    const m = await page({ force: true, block: true });
    await m.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }); await m.waitForFunction(() => TB3.st === "failed", null, { timeout: 60000 });
    const fm = await m.evaluate(() => { tbtDraw(); const g = document.getElementById("tbCv").getContext("2d"); return { why: TB3.why, bg: g.getImageData(5, 5, 1, 1).data[3], hall: TBF.paints || 0 }; });
    ok(fm.bg === 0 && fm.hall >= 1 && /three|paddle|ball/.test(fm.why), "the files cannot be fetched: the flat bats are drawn over the picture, the game plays", fm);
    await m.context().close();
    ok(errs.length === 0, "no page errors in the fallbacks", errs.slice(0, 4));
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  try { await b.close(); } catch (e) {} srv.close();

  // ================= the files and the real server
  const sz = f => fs.statSync(path.join(ROOT, "tt3d", f)).size;
  ok(sz("paddle.glb") < 400e3 && sz("ball.glb") < 150e3 && sz("three.min.js") < 700e3, "the files are small (bat < 0.4 MB, ball < 0.15 MB, three.js < 0.7 MB: 0.9 MB together)", [sz("paddle.glb"), sz("ball.glb"), sz("three.min.js")]);
  ok(!fs.existsSync(path.join(ROOT, "tt3d", "table.glb")), "the table model of before is gone (the table is the picture)");
  const cred = fs.readFileSync(path.join(ROOT, "tt3d", "CREDITS.txt"), "utf8"); ok(!/alixor22/.test(cred) && /ScanWOW/.test(cred) && /AndrewHunt95/.test(cred) && /CC BY 4\.0/.test(cred), "tt3d/CREDITS.txt names the two authors and the licence");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8tt3d-")), P = 8397, server = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" }); await sleep(2500);
  try {
    for (const [f, type] of [["three.min.js", /javascript/], ["paddle.glb", /gltf-binary/], ["ball.glb", /gltf-binary/]]) { const r = await fetch(`http://localhost:${P}/tt3d/${f}`), n = (await r.arrayBuffer()).byteLength; ok(r.status === 200 && type.test(r.headers.get("content-type") || "") && n > 20000, `the server serves /tt3d/${f} (200, ${type})`, [r.status, r.headers.get("content-type"), n]); }
    ok((await fetch(`http://localhost:${P}/tt3d/table.glb`)).status === 404 && (await fetch(`http://localhost:${P}/tt3d/CREDITS.txt`)).status === 404, "...and nothing else of that folder (no table model, no directory listing, the credits file is not a route)");
  } finally { server.kill(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
