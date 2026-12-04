#!/usr/bin/env node
// The 3D table tennis on the PORTALS:  node tools/test_tt3d_portal.js   (B8_ROOT=<repo copy>; OUT=<folder for the two screenshots>; about 1 - 2 minutes: it builds the Y8, Playgama and GameMonetize zips
// into the temp folder and plays the Y8 page in one browser with SOFTWARE WebGL forced, referred from y8.com so that the page knows it is on a portal)
// The owner (Dec 5, a screenshot of Y8: "look at the tennis on Y8"): on Y8 the table tennis was the FLAT picture (round flag discs for bats). The page never draws 3D on a portal (ON_PORTAL / CRAZY_BUILD) because the
// portals' zips did not carry tt3d/. Now the Y8 and Playgama zips carry the three files and turn TB3_PORTAL_FILES on; a portal page WITHOUT the files (GameMonetize, the plain page) keeps the flat picture and fetches nothing.
// What is checked:
//  - the Y8 zip and the Playgama zip carry tt3d/three.min.js, paddle.glb, ball.glb (the same bytes as tt3d/) and say TB3_PORTAL_FILES = true; the GameMonetize zip carries none and says false; the Y8 page is still English (lang="en")
//  - the Y8 page on a portal (referer y8.com): the three files are fetched at tt3d/<file>?v=1, the 3D scene is built, the match stops waiting, the 3D canvas shows the two bats (real pixels), the flat discs are not what is drawn
//  - the same page behind a content security policy that does not let a blob script run (some portals): three.js is then loaded from its own address and the 3D still comes
//  - the plain page (the flag is off) on a portal: nothing from tt3d/ is fetched, the flat picture is drawn (the portal without the files is unchanged)
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs"), os = require("os"), cp = require("child_process");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "tt3d_portal_")), OUT = process.env.OUT || TMP;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const TT = ["three.min.js", "paddle.glb", "ball.glb"], TYPES = { ".html": "text/html", ".js": "text/javascript", ".glb": "model/gltf-binary", ".webp": "image/webp", ".svg": "image/svg+xml", ".json": "application/json" };
const run = (args, env = {}) => cp.execFileSync("python3", args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 27 }).toString();
const zipList = z => cp.execFileSync("python3", ["-I", "-c", "import zipfile,sys;print('\\n'.join(zipfile.ZipFile(sys.argv[1]).namelist()))", z], { maxBuffer: 1 << 26 }).toString().split("\n").filter(Boolean);
const zipRead = (z, n) => cp.execFileSync("python3", ["-I", "-c", "import zipfile,sys;sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))", z, n], { maxBuffer: 1 << 28 });
const serve = (dir, opt = {}) => new Promise(res => {
  const log = [], srv = http.createServer((req, rs) => {
    const [pth] = req.url.split("?"), u = decodeURIComponent(pth), f = path.join(dir, u === "/" ? "index.html" : u); log.push(req.url);
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); return rs.end(); }
    const h = { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }; if (opt.csp) h["Content-Security-Policy"] = opt.csp;
    rs.writeHead(200, h); fs.createReadStream(f).pipe(rs);
  });
  srv.listen(0, () => res({ srv, log, port: srv.address().port }));
});
(async () => {
  // ------------------------------------------------------------------ 1) the zips
  const y8dir = path.join(TMP, "y8"), pgdir = path.join(TMP, "pg"), gmdir = path.join(TMP, "gm");
  run([path.join(ROOT, "tools", "build_y8.py"), y8dir]); const y8zip = path.join(ROOT, "bilyard8-y8.zip");
  run([path.join(ROOT, "tools", "build_crazy.py"), pgdir], { PORTAL: "playgama", INLINE_UNDER: "6000" }); const pgzip = path.join(pgdir, "bilyard8-playgama.zip");
  run([path.join(ROOT, "tools", "build_crazy.py"), gmdir], { PORTAL: "gamemonetize", INLINE_UNDER: "6000", SQUEEZE: "" }); const gmzip = path.join(gmdir, "bilyard8-gamemonetize.zip");
  for (const [name, z] of [["Y8", y8zip], ["Playgama", pgzip]]) {
    const names = zipList(z), html = zipRead(z, "index.html").toString("utf8");
    ok(TT.every(f => names.includes("tt3d/" + f)), `the ${name} zip carries tt3d/ (${TT.join(", ")})`, names.filter(n => /tt3d/.test(n)));
    ok(TT.every(f => Buffer.compare(zipRead(z, "tt3d/" + f), fs.readFileSync(path.join(ROOT, "tt3d", f))) === 0), `...and they are the same bytes as tt3d/`);
    ok(/const TB3_PORTAL_FILES = true;/.test(html) && !/const TB3_PORTAL_FILES = false;/.test(html), `the ${name} page says TB3_PORTAL_FILES = true`);
    ok(/<html\b[^>]*\blang="en"/i.test(html.slice(0, 2000)) && !/lang="uz"/i.test(html.slice(0, 4000)), `the ${name} page's HTML is still English (lang="en", CLAUDE.md rule 1)`);
  }
  { const names = zipList(gmzip), html = zipRead(gmzip, "index.html").toString("utf8");
    ok(!names.some(n => /tt3d/.test(n)), "the GameMonetize zip carries no tt3d/ (index.html only + pictures)", names.filter(n => /tt3d/.test(n)));
    ok(/const TB3_PORTAL_FILES = false;/.test(html) && !/const TB3_PORTAL_FILES = true;/.test(html), "...and its page keeps TB3_PORTAL_FILES = false (the flat picture, nothing fetched)"); }

  // ------------------------------------------------------------------ 2) the browser
  const b = await chromium.launch({ args: GL }), errs = [];
  const page = async (port, shot) => {
    const ctx = await b.newContext({ viewport: { width: 1000, height: 450 }, deviceScaleFactor: shot ? 2 : 1, locale: "en-US", hasTouch: true, isMobile: true, serviceWorkers: "block" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
    await p.addInitScript(() => { window.__WZ_OFF = true; window.__TB3_FAST = true; window.__TB3_FORCE = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" })); });
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
    await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit", referer: "https://www.y8.com/" });   // (a page that was opened from y8.com: ON_PORTAL)
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.toast = () => {}; const st = document.createElement("style"); st.textContent = "#modal,#toasts,#lobbyChip{display:none!important}"; document.head.appendChild(st); });
    await sleep(800); return { p, ctx };
  };
  const state = p => p.evaluate(() => ({ portal: ON_PORTAL, flag: TB3_PORTAL_FILES, gl: tb3Gl(), st: TB3.st, why: TB3.why, hold: !!TBT.hold, glShown: !!document.getElementById("tbGl") && getComputedStyle(document.getElementById("tbGl")).display !== "none", pads: TB3.pad.filter(Boolean).length }));
  const bats3d = p => p.evaluate(() => { tb3Frame(); const c = document.getElementById("tbGl"), t = document.createElement("canvas"); t.width = c.width; t.height = c.height; const g = t.getContext("2d"); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, t.width, t.height).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) k++; return k; });   // (the solid pixels of the 3D canvas: the bats and the ball; read in the same task as the render)
  try {
    // the Y8 page on a portal: 3D
    { const s = await serve(y8dir), { p, ctx } = await page(s.port, true);
      await p.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); });
      await p.waitForFunction(() => TB3.st === "ready", null, { timeout: 120000 }); await p.waitForFunction(() => !TBT.hold, null, { timeout: 30000 }); await sleep(1500);
      const st = await state(p), tt = s.log.filter(u => /^\/tt3d\//.test(u)).sort();
      ok(st.portal === true && st.flag === true && st.gl === true, "the Y8 page knows it is on a portal and still allows the 3D (ON_PORTAL, TB3_PORTAL_FILES, tb3Gl)", st);
      ok(tt.join() === "/tt3d/ball.glb?v=1,/tt3d/paddle.glb?v=1,/tt3d/three.min.js?v=1", "the three files are fetched once each, at tt3d/<file>?v=1", tt);
      ok(st.st === "ready" && st.pads === 2 && st.glShown && !st.hold, "the 3D scene is built (two bats), its canvas shows, the match does not wait any more", st);
      const k = await bats3d(p); ok(k > 3000, "the 3D canvas has solid pixels: the two bats are really drawn by WebGL, not the flat discs", k);
      await p.screenshot({ path: path.join(OUT, "tt3d_portal_after_y8_3d.png") });
      await ctx.close(); s.srv.close(); }

    // the same page behind a CSP that lets no blob script run: three.js comes from its own address
    { const s = await serve(y8dir, { csp: "script-src 'self' 'unsafe-inline'" }), { p, ctx } = await page(s.port);
      await p.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); });
      await p.waitForFunction(() => TB3.st === "ready" || TB3.st === "failed", null, { timeout: 120000 });
      const st = await state(p), n3 = s.log.filter(u => /^\/tt3d\/three\.min\.js/.test(u)).length;
      ok(st.st === "ready" && st.pads === 2, "a CSP without blob: scripts: the 3D still comes (three.js loaded from tt3d/three.min.js)", st);
      ok(n3 === 2, "...three.js was asked for twice: the bytes for the blob (blocked) and its own address (the one that ran)", n3);
      await ctx.close(); s.srv.close(); }

    // the plain page on a portal: the flag is off, the flat picture, nothing fetched
    { const s = await serve(ROOT), { p, ctx } = await page(s.port, true);
      await p.evaluate(() => { tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }); await sleep(2500);
      const st = await state(p), tt = s.log.filter(u => /^\/tt3d\//.test(u));
      ok(st.portal === true && st.flag === false && st.gl === false && st.st === "failed" && st.pads === 0 && !st.hold, "a portal page without the files (the flag is off): no 3D, the flat picture, the match does not wait", st);
      ok(tt.length === 0, "...and nothing from tt3d/ is asked for", tt);
      await p.screenshot({ path: path.join(OUT, "tt3d_portal_before_flat.png") });
      await ctx.close(); s.srv.close(); }
    ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  } catch (e) { fail++; console.log("EXCEPTION:", e && e.stack || e); }
  await b.close();
  console.log(`\ntt3d on the portals: ${pass} passed, ${fail} failed   (screenshots: ${OUT})`); process.exit(fail ? 1 : 0);
})();
