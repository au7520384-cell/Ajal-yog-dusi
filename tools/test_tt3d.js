#!/usr/bin/env node
// TABLE TENNIS IN 3D:  node tools/test_tt3d.js   (B8_ROOT=<repo copy>; about 3 minutes: one browser with SOFTWARE WebGL, a real server for the file check)
// The owner (Nov 28, with three GLB models and a video): "replace the black table, the racket and the ball with these; the racket must stand like in real table tennis, not just upright; make it like this video".
// pro_gy_tt3d.js draws the game's state with three.js (the files of tt3d/ made by tools/build_tt3d.py from his models); the rules / physics / finger of pro_g_tennis.js are untouched.
//  - the scene is built (three.js r159, the table with its net, the bats, the ball), the canvas shows; the flat canvas over it is transparent except for the marks
//  - the 3D camera is the flat picture's pinhole: eight world points land on the same pixels (< 0.5 px) as tbtProj says (so every ring and the finger mapping fit)
//  - the models are the game's real size: the table 274 cm, the net 15.25 cm, the bat's blade ~23 cm, the ball 3.8 cm; the racquets and the ball that lay on the model's table are cut out
//  - the bat is NOT just upright: its handle points to the owner's hand (down and to his right; the further left the bat, the more the handle points right; at the right of him it points left-down), never up;
//    the red side looks to the owner (the camera sees red on mine), the black side to the opponent; the same bat is posed for the opponent mirrored
//  - without a real GPU (software GL) or without the files the flat picture of before is drawn (nothing breaks); a slow phone gets a smaller picture, then no shadows
//  - the server serves the files (the right types); the credits of the three authors (CC BY 4.0) are in the game's Settings and in tt3d/CREDITS.txt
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
    await p.evaluate(() => { TBT.tok++; cancelAnimationFrame(TBT.raf); });   // freeze the loop: the test steps the game by hand

    // the camera is the flat picture's pinhole
    const cam = await p.evaluate(() => { const pts = [[-137, 0, -76], [137, 0, 76], [0, 15.25, 0], [-162, 40, 60], [162, 30, -50], [60, 20, 10], [-200, 5, 0], [100, 60, -30]]; let d = 0, rows = [];
      for (const [x, y, z] of pts) { const v = new THREE.Vector3(x, y, z).project(TB3.C), a = [(v.x + 1) / 2 * TBT_CW, (1 - v.y) / 2 * TBT_CH], f = tbtProj(x, y, z); d = Math.max(d, Math.abs(a[0] - f[0]), Math.abs(a[1] - f[1])); rows.push([a.map(Math.round), f.map(Math.round)]); } return { d, rows: rows.slice(0, 3) }; });
    ok(cam.d < 0.5, "the 3D camera is the flat picture's pinhole: eight points land on the same pixels (max difference < 0.5 px)", cam);

    // the models: real size, nothing left on the table
    const mod = await p.evaluate(() => { const T = THREE, box = o => new T.Box3().setFromObject(o), tb = TB3.S.children.find(o => o.children && o.children.some(c => c.name === "table")), top = tb.children.find(c => c.name === "table"), net = tb.children.find(c => c.name === "net");
      tb.updateMatrixWorld(true); const bt = box(top), bn = box(net), bat = box(TB3.pad[0]), bl = box(TB3.ball), pos = top.geometry.attributes.position; let above = 0; const q = new T.Vector3();
      for (let i = 0; i < pos.count; i++) { q.fromBufferAttribute(pos, i).multiplyScalar(100); if (q.y > 0.8 && Math.abs(q.z) < 78 && Math.abs(q.x) > 3) above++; }
      return { tableLen: bt.max.x - bt.min.x, tableTop: top.geometry.boundingBox || null, netH: bn.max.y, ballD: bl.max.x - bl.min.x, ballName: TB3.ball.children.length, batSize: bat.getSize(new T.Vector3()).toArray(), above, floorY: bt.min.y }; });
    ok(Math.abs(mod.tableLen - 274) < 1.5, "the table is 274 cm long (the game's table)", mod.tableLen);
    ok(mod.netH > 14 && mod.netH < 16.5, "the net is about 15.25 cm", mod.netH);
    ok(Math.abs(mod.ballD - 7.6) < 0.4, "the ball has a radius of 3.8 cm (a little bigger than the game's 3.2 so that it reads on a phone)", mod.ballD);
    ok(mod.above === 0, "the racquets and the ball that lay on the model's table are cut out (no vertex above its surface)", mod.above);
    ok(mod.floorY < -70 && mod.floorY > -78, "the table's legs reach the floor 76 cm down", mod.floorY);

    // the bat's pose
    const posed = await p.evaluate(() => { const T = THREE, out = {};
      const at = (z, y) => { const P = TBT.p[0]; P.tz = z; P.ty = y; for (let i = 0; i < 40; i++) tbtMovePaddles(1 / 60); P.tl = 0; P.tp = 0; P.sw = 0; tb3Pose(0); const g = TB3.pad[0], h = new T.Vector3(0, -1, 0).applyQuaternion(g.quaternion), r = new T.Vector3(0, 0, 1).applyQuaternion(g.quaternion), u = new T.Vector3(0, 1, 0).applyQuaternion(g.quaternion);
        return { h: h.toArray().map(v => +v.toFixed(2)), red: r.toArray().map(v => +v.toFixed(2)), up: u.toArray().map(v => +v.toFixed(2)) }; };
      out.mid = at(0, 35); out.left = at(-70, 30); out.right = at(80, 45); out.high = at(10, 75); out.low = at(0, 8);
      out.grid = []; for (const z of [-90, -45, 0, 45, 90]) for (const y of [8, 35, 75]) out.grid.push(at(z, y).h);
      const P1 = TBT.p[1]; P1.tz = 0; P1.ty = 35; for (let i = 0; i < 40; i++) tbtMovePaddles(1 / 60); P1.tl = 0; P1.tp = 0; P1.sw = 0; tb3Pose(1); const g1 = TB3.pad[1]; out.opp = { h: new T.Vector3(0, -1, 0).applyQuaternion(g1.quaternion).toArray().map(v => +v.toFixed(2)), red: new T.Vector3(0, 0, 1).applyQuaternion(g1.quaternion).toArray().map(v => +v.toFixed(2)) };
      return out; });
    ok(posed.mid.h[2] > 0.3 && posed.mid.h[1] < -0.3, "the handle of MY bat points down and to my right (not straight down: not 'just upright')", posed.mid);
    ok(posed.left.h[2] > posed.mid.h[2] + 0.1, "a bat at my left has its handle pointing more to the right (toward my hand)", [posed.left.h, posed.mid.h]);
    ok(posed.right.h[2] < posed.mid.h[2] - 0.2, "a bat at my right has its handle turned toward the left (my hand is behind it)", [posed.right.h, posed.mid.h]);
    ok(posed.grid.every(h => h[1] < -0.15), "the handle never points up (15 places of the bat's range)", posed.grid);
    ok(posed.grid.every(h => Math.abs(h[2]) > 0.08), "...and is never straight down (15 places of the bat's range)", posed.grid);
    ok(posed.mid.red[0] < -0.6 && posed.low.red[0] < -0.6, "the RED side looks to me (the camera, -X) on my bat", [posed.mid.red, posed.low.red]);
    ok(posed.opp.red[0] > 0.6, "the opponent's bat shows its BLACK side to me (its red side looks away)", posed.opp);
    ok(posed.opp.h[2] < -0.2 && posed.opp.h[1] < -0.2, "the opponent's handle points to HIS hand (down and to his right = my left)", posed.opp);

    // drawn: the 3D picture is blue at the table, the flat canvas over it is clear there
    const px = await p.evaluate(() => { tbtReset(0); for (let i = 0; i < 20; i++) tbtStep(1 / 60); tbtDraw(); const gl = document.getElementById("tbGl"), c = document.createElement("canvas"); /* (read in the same task: the buffer of a WebGL canvas is cleared once it is shown) */ c.width = 1280; c.height = 720; const g = c.getContext("2d"); g.drawImage(gl, 0, 0, 1280, 720); const T = tbtProj(-60, 0, 30), t = g.getImageData(Math.round(T[0]), Math.round(T[1]), 1, 1).data, o = tbtProj(0, 0, 0), fl = document.getElementById("tbCv").getContext("2d").getImageData(Math.round(o[0]) + 150, Math.round(o[1]) + 30, 1, 1).data;
      return { table: [t[0], t[1], t[2]], flatAlpha: fl[3], flatBgAlpha: document.getElementById("tbCv").getContext("2d").getImageData(5, 5, 1, 1).data[3] }; });
    ok(px.table[2] > px.table[0] + 50 && px.table[2] > 100, "the 3D picture shows the blue table where the table is", px);
    ok(px.flatAlpha === 0 && px.flatBgAlpha === 0, "the flat canvas over it is clear (only the game's marks are drawn on it)", px);

    // a rally played in 3D draws without errors (the game's own time stepped by hand)
    const rally = await p.evaluate(() => { TBT.humanServe = false; tbtReset(0); let draws = 0; for (let i = 0; i < 360; i++) { const b = TBT.b, P = TBT.p[0], pr = TBT.st === "rally" && b.vx < 0 ? tbtSim(b, -TBT_XP, -1) : null; if (pr) { const t = (-TBT_XP - b.x) / b.vx; P.ty = pr.y + 2; P.tz = t > 0.16 ? pr.z - 24 : pr.z + 30; } tbtStep(1 / 60); if (i % 6 === 0) { tbtDraw(); draws++; } } return { draws, calls: TB3.R.info.render.calls, bn: TBT.bn, sc: TBT.sc, rally: TBT.rally }; });
    ok(rally.draws > 50 && rally.calls > 20, "a rally drawn by WebGL (60 frames): the scene renders", rally);
    ok(errs.length === 0, "no page errors in the 3D scene", errs.slice(0, 4));

    // the slow phone: a smaller picture, then no shadows
    const ad = await p.evaluate(() => { TB3.fa = TB3.fn = 0; const a = TB3.q; for (let i = 0; i < 90; i++) tb3Adapt(40); const q1 = [TB3.q, document.getElementById("tbGl").width]; for (let i = 0; i < 90; i++) tb3Adapt(40); const q2 = [TB3.q, document.getElementById("tbGl").width, TB3.R.shadowMap.enabled]; for (let i = 0; i < 90; i++) tb3Adapt(10); return { a, q1, q2, fast: TB3.q }; });
    ok(ad.a === 0 && ad.q1[0] === 1 && ad.q1[1] === 960 && ad.q2[0] === 2 && ad.q2[2] === false && ad.fast === 2, "a slow phone (40 ms a frame) gets a smaller picture (960 px), then no shadows; it stops there", ad);
    // credits
    const cr = await p.evaluate(() => { buildSettings(); return $("setBody").textContent; });
    ok(/alixor22/.test(cr) && /ScanWOW/.test(cr) && /AndrewHunt95/.test(cr) && /CC BY 4\.0/.test(cr), "the authors of the three models (CC BY 4.0) are named in the Settings screen");
    await p.context().close();

    // ================= software GL (no real GPU): the flat picture, as before
    const q = await page({ force: false });
    await q.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }); await sleep(2500);
    const fb = await q.evaluate(() => { tbtDraw(); const c = document.getElementById("tbCv").getContext("2d"); return { st: TB3.st, why: TB3.why, glHidden: document.getElementById("tbGl").style.display === "none", bg: c.getImageData(5, 5, 1, 1).data[3] }; });
    ok(fb.st === "failed" && fb.glHidden && fb.bg === 255, "no real GPU (software GL): the flat picture of before is drawn (opaque background, the 3D canvas stays hidden)", fb);
    await q.context().close();

    // ================= the files missing: the flat picture too
    const m = await page({ force: true, block: true });
    await m.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }); await m.waitForFunction(() => TB3.st === "failed", null, { timeout: 60000 });
    const fm = await m.evaluate(() => { tbtDraw(); return { why: TB3.why, bg: document.getElementById("tbCv").getContext("2d").getImageData(5, 5, 1, 1).data[3] }; });
    ok(fm.bg === 255 && /three|table|paddle|ball/.test(fm.why), "the files cannot be fetched: the flat picture is drawn, the game plays", fm);
    await m.context().close();
    ok(errs.length === 0, "no page errors in the fallbacks", errs.slice(0, 4));
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  try { await b.close(); } catch (e) {} srv.close();

  // ================= the files and the real server
  const sz = f => fs.statSync(path.join(ROOT, "tt3d", f)).size;
  ok(sz("table.glb") < 900e3 && sz("paddle.glb") < 400e3 && sz("ball.glb") < 150e3, "the three models are small (table < 0.9 MB, bat < 0.4 MB, ball < 0.15 MB)", [sz("table.glb"), sz("paddle.glb"), sz("ball.glb")]);
  const cred = fs.readFileSync(path.join(ROOT, "tt3d", "CREDITS.txt"), "utf8"); ok(/alixor22/.test(cred) && /ScanWOW/.test(cred) && /AndrewHunt95/.test(cred) && /CC BY 4\.0/.test(cred), "tt3d/CREDITS.txt names the three authors and the licence");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8tt3d-")), P = 8397, server = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" }); await sleep(2500);
  try {
    for (const [f, type] of [["three.min.js", /javascript/], ["table.glb", /gltf-binary/], ["paddle.glb", /gltf-binary/], ["ball.glb", /gltf-binary/]]) { const r = await fetch(`http://localhost:${P}/tt3d/${f}`), n = (await r.arrayBuffer()).byteLength; ok(r.status === 200 && type.test(r.headers.get("content-type") || "") && n > 20000, `the server serves /tt3d/${f} (200, ${type})`, [r.status, r.headers.get("content-type"), n]); }
    ok((await fetch(`http://localhost:${P}/tt3d/CREDITS.txt`)).status === 404, "...and nothing else of that folder (no directory listing, the credits file is not a route)");
  } finally { server.kill(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
