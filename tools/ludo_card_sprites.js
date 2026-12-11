// The parts of the Ludo card of the mini-games row, drawn by the game's own Ludo code (ldBoard, ldPin of index.html), for tools/make_ludo_card.py:
//   board.png (the board, 720 x 720, as the match shows it) and pin_0 .. pin_3.png (a pawn of each colour: red, green, yellow, blue; 240 x 300, transparent).
//   node tools/ludo_card_sprites.js <outdir>        (needs Playwright: NODE_PATH=/opt/node-tools/node_modules in this repo's sandbox)
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, ".."), OUT = process.argv[2];
if (!OUT) { console.error("usage: node tools/ludo_card_sprites.js <outdir>"); process.exit(2); }
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 915, height: 412 } })).newPage();
  await p.addInitScript(() => { window.__WZ_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "A", tutDone: true, games: 30, lang: "en", genderAsked: true })); });
  await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
  await p.goto(`http://localhost:${srv.address().port}/index.html`, { waitUntil: "commit" });
  await p.waitForFunction(() => typeof ldBoard === "function" && typeof ldPin === "function" && document.getElementById("home"), null, { timeout: 150000 });
  const parts = await p.evaluate(() => {
    const out = { board: ldBoard(720).toDataURL("image/png") };
    for (let k = 0; k < 4; k++) { const cv = document.createElement("canvas"); cv.width = 240; cv.height = 300; ldPin(cv.getContext("2d"), 120, 250, 72, k, 0, false, 0); out["pin_" + k] = cv.toDataURL("image/png"); }
    return out;
  });
  for (const [k, v] of Object.entries(parts)) fs.writeFileSync(path.join(OUT, k + ".png"), Buffer.from(v.split(",")[1], "base64"));
  console.log("wrote", Object.keys(parts).map(k => k + ".png").join(", "), "to", OUT);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
