#!/usr/bin/env node
// The FLAT bats of the table tennis:  node tools/make_bat_sprites.js [--dry <dir>]
// The owner (Dec 6, seeing the flat picture: "Nega oyinchoq ragatka" = "why a toy racket"): the flat fallback (a phone without a GPU WebGL, GameMonetize, whose zip has no tt3d/, the seconds before the 3D is loaded,
// every headless screenshot) drew a red disc with a flag emoji on a tan stick; the 3D layer draws the owner's real bat (tt3d/paddle.glb, the 'Tennis Racket 01' scan by ScanWOW, CC BY 4.0). Now the flat bat IS that bat:
// this script renders the model face on, once from each side (the red rubber that the owner sees on his bat, the black rubber that he sees on the opponent's), lit like the 3D scene, into two small WebP pictures, and puts
// them into index.html between /*TBT_BAT_SPRITES*/ ... /*/TBT_BAT_SPRITES*/ (one line: the window of the pictures in the model's own cm, the pixels per cm, two data: URIs). tbtPaddle (index.html) draws a picture through the SAME
// frame as the 3D bat (tbtBatAxes: the face turns, the handle points to the owner's hand), so the flat bat and the 3D one stand and turn alike. Run it again only if tt3d/paddle.glb changes.
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs"), crypto = require("crypto");
const ROOT = path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
const DRY = process.argv.indexOf("--dry") >= 0 ? process.argv[process.argv.indexOf("--dry") + 1] : "";
const WIN = { x0: -7.7, x1: 7.7, y0: -17.7, y1: 7.9, ppc: +(process.env.PPC || 11), q: +(process.env.Q || 0.86) };   // the picture's window in the model's own cm (the bat: 15.1 cm wide, 25 cm long, the head's middle at 0, 0), its pixels per cm, the WebP quality
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
(async () => {
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : f.endsWith(".js") ? "text/javascript" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch({ args: GL });
  const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", serviceWorkers: "block" }), p = await ctx.newPage(), errs = [];
  p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
  await p.addInitScript(() => { window.__WZ_OFF = true; window.__TB3_FORCE = true; window.__TB3_FAST = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" })); });
  await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
  await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
  await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
  await p.evaluate(() => { tb3Init(); });
  await p.waitForFunction(() => TB3.st === "loaded" || TB3.st === "failed", null, { timeout: 60000 });
  const res = await p.evaluate(async w => {
    if (TB3.st !== "loaded") throw new Error("the 3D files did not load: " + TB3.why);
    const T = window.THREE, W = Math.round((w.x1 - w.x0) * w.ppc), H = Math.round((w.y1 - w.y0) * w.ppc), out = {};
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H, false); r.setClearColor(0x000000, 0); r.outputColorSpace = T.SRGBColorSpace;
    const S = new T.Scene(); S.add(new T.HemisphereLight(0xfff2dc, 0x7a5a3a, 1.15));
    const bat = TB3.A.paddle.clone(true); bat.scale.setScalar(100); S.add(bat);   // (the GLB is in metres: cm here)
    for (const side of ["r", "k"]) {   // r: the +Z face (the red rubber), seen from +Z (the picture's right is the model's +X); k: the -Z face (black), seen from -Z (the picture's right is the model's -X)
      const sg = side === "r" ? 1 : -1, C = new T.OrthographicCamera(sg > 0 ? w.x0 : -w.x1, sg > 0 ? w.x1 : -w.x0, w.y1, w.y0, 1, 400);
      C.position.set(0, 0, 100 * sg); C.up.set(0, 1, 0); C.lookAt(0, 0, 0); C.updateMatrixWorld(true);
      const key = new T.DirectionalLight(0xffeedd, 1.9); key.position.set(-30 * sg, 80, 100 * sg); key.target.position.set(0, 0, 0); S.add(key, key.target);
      r.render(S, C); r.render(S, C);   // (twice: the textures reach the GPU at the first one)
      out[side] = cv.toDataURL("image/webp", w.q); S.remove(key, key.target);
    }
    return { W, H, ...out };
  }, WIN);
  console.log("sprites " + res.W + " x " + res.H + ": red " + res.r.length + " chars, black " + res.k.length + " chars" + (errs.length ? "  page errors: " + JSON.stringify(errs) : ""));
  if (DRY) { fs.mkdirSync(DRY, { recursive: true }); for (const s of ["r", "k"]) fs.writeFileSync(path.join(DRY, "bat_" + s + ".webp"), Buffer.from(res[s].split(",")[1], "base64")); console.log("written to " + DRY); }
  else {
    const f = path.join(ROOT, "index.html"), src = fs.readFileSync(f, "utf8"), a = src.indexOf("/*TBT_BAT_SPRITES*/"), z = src.indexOf("/*/TBT_BAT_SPRITES*/");
    if (a < 0 || z < a) throw new Error("the markers /*TBT_BAT_SPRITES*/ ... /*/TBT_BAT_SPRITES*/ are not in index.html");
    const sha = crypto.createHash("sha1").update(fs.readFileSync(path.join(ROOT, "tt3d", "paddle.glb"))).digest("hex").slice(0, 12);   // (which paddle.glb the pictures are of: tools/test_tt3d.js stops a build whose model changed and whose pictures did not)
    const line = "/*TBT_BAT_SPRITES*/const TBT_BAT = " + JSON.stringify({ src: sha, x0: WIN.x0, x1: WIN.x1, y0: WIN.y0, y1: WIN.y1, r: res.r, k: res.k }) + ";";
    fs.writeFileSync(f, src.slice(0, a) + line + src.slice(z)); console.log("index.html: the bats are in (" + line.length + " chars)");
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
