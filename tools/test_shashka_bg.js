#!/usr/bin/env node
// The background of the shashka screen: the owner's marble table:  node tools/test_shashka_bg.js   (B8_ROOT=<repo copy>; about 40 s, one browser, no server)
// The owner (Nov 28): first a dark hall with a golden crown ("put the 1st background as the background of the 2nd picture"), then "look: let the shashka board stand on THIS table": a black marble table with gold
// veins and a gold rim seen from above, a crown on navy velvet (left), a golden hourglass on a book, a cup, a jar and a perfume bottle (right).  pro_8y_shbg.js puts it behind the shashka screen (#shScr):
// art/shashka_bg.webp, 1672 x 941; the marble inside the rim is rows 172 - 905 of 941 (78 % of its height, centre at 57 %).  The picture is sized by the BOARD, not by the screen: it is 2.44 boards wide (the marble
// is then 1.07 boards high), never narrower than the screen and never lower than 1.17 x its height, and shifted (85 %) so that the middle of the marble is the middle of the board: the board stands on the table
// on a 20:9 phone as on a 16:9 screen or a 4:3 tablet.
// Checked: the picture is the background (WebP, loads at 1672 x 941) and no longer the brown planks; its size follows the BOARD and the screen's height (the numbers of the rule); the marble lies under the whole
// board on five screen shapes (computed from the real rendered sizes: the board is inside the rim, not hanging over it); it is really SEEN (gold of the crown, the book and the hourglass at the sides: the planks had
// none); the panels and the message stay dark (their text stays readable); the rule is for the shashka screen only; it stays in 3D and on the turned page.
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch(), errs = [];
  const open = async (W, H) => {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, locale: "en-US", hasTouch: true, isMobile: true }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
    await p.addInitScript(() => { window.__WZ_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" })); });
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
    await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.toast = () => {}; const st = document.createElement("style"); st.textContent = "#modal,#toasts,#lobbyChip{display:none!important}"; document.head.appendChild(st); });
    await sleep(900); await p.evaluate(() => { shStartBot("easy"); }); await sleep(2200); return p;
  };
  // the mean colour of a region of the screen (a screenshot of it, decoded in the page)
  const stats = (p, clip) => p.screenshot({ clip, type: "png" }).then(buf => p.evaluate(async b64 => { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let r = 0, gr = 0, bl = 0, gold = 0; const n = d.length / 4; for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; bl += d[i + 2]; if (d[i] > 170 && d[i + 1] > 110 && d[i + 2] < 150 && d[i] > d[i + 2] * 1.5) gold++; }
    return { r: r / n, g: gr / n, b: bl / n, lum: (0.3 * r + 0.59 * gr + 0.11 * bl) / n, gold: gold / n }; }, buf.toString("base64")));
  // where the marble is, from the rule's own numbers and the rendered board: the picture's rendered width (the largest of the screen, 2.44 boards, 1.17 screens of height), its height, its offset (85 %)
  const geo = p => p.evaluate(() => { const e = document.getElementById("shScr"), cs = getComputedStyle(e), bd = document.querySelector("#shScr .sh-board").getBoundingClientRect(), W = innerWidth, H = innerHeight;
    const m = cs.backgroundSize.match(/^max\(100%,\s*([\d.]+)px,\s*([\d.]+)px\)\s+auto$/), S = bd.height;   // (the px of the rule are in the zoomed units of the screen: the factor z brings them to the page's px)
    if (!m) return { err: cs.backgroundSize }; const A = +m[1], B = +m[2], z = 2.44 * S / A, w = Math.max(W, A * z, B * z), h = w / (1672 / 941), off = 0.85 * (H - h);
    return { W, H, S: +S.toFixed(1), z: +z.toFixed(3), aOk: Math.abs(A * z - 2.44 * S) < 1, bOk: Math.abs(B * z - 2.075 * H) < 0.02 * H, w: +w.toFixed(0), h: +h.toFixed(0), marbleTop: +(off + h * 172 / 941).toFixed(1), marbleBottom: +(off + h * 905 / 941).toFixed(1), boardTop: +bd.top.toFixed(1), boardBottom: +bd.bottom.toFixed(1), covers: w >= W - 1 && off <= 0.5 && off + h >= H - 1 }; });
  try {
    const W = 915, H = 412, p = await open(W, H);
    const bg = await p.evaluate(() => { const e = document.getElementById("shScr"), cs = getComputedStyle(e); return { on: e.classList.contains("on"), img: cs.backgroundImage, size: cs.backgroundSize, rep: cs.backgroundRepeat, pos: cs.backgroundPosition, style: (document.getElementById("shBgStyle") || {}).textContent || "" }; });
    ok(bg.on && /^url\(/.test(bg.img) && /webp/.test(bg.img) && bg.rep === "no-repeat" && bg.pos === "50% 85%", "the shashka screen's background is the owner's picture (WebP), centred across, 85 % down", { img: bg.img.slice(0, 50), rep: bg.rep, pos: bg.pos });
    ok(!/gradient/.test(bg.img), "...and not the brown planks of before", bg.img.slice(0, 60));
    const dim = await p.evaluate(async () => { const m = getComputedStyle(document.getElementById("shScr")).backgroundImage.match(/url\("?([^")]+)"?\)/); const i = new Image(); i.src = m[1]; await i.decode(); return [i.naturalWidth, i.naturalHeight]; });
    ok(dim[0] === 1672 && dim[1] === 941, "the picture loads at its own size, 1672 x 941", dim);
    ok(/^#shScr\{/.test(bg.style) && !/#(mcScr|mfScr|wzScr|hkScr|tbScr|brRoom)/.test(bg.style), "the rule is for the shashka screen only (the chess and the mafia screens keep their own backgrounds)", bg.style.slice(0, 80));
    // it is SEEN: gold at the sides (the crown, the book and the hourglass; the brown planks had no gold)
    const crown = await stats(p, { x: Math.round(W * 0.005), y: Math.round(H * 0.12), width: Math.round(W * 0.135), height: Math.round(H * 0.22) });
    const right = await stats(p, { x: Math.round(W * 0.88), y: Math.round(H * 0.02), width: Math.round(W * 0.115), height: Math.round(H * 0.26) });
    ok(crown.gold > 0.05 && right.gold > 0.08, "the gold of the table's props shows at both sides (the crown at the left, the book and the hourglass at the right)", { crown: +crown.gold.toFixed(3), right: +right.gold.toFixed(3) });
    // the panels stay dark: the text on them is readable
    const pans = await p.evaluate(() => [...document.querySelectorAll("#shScr .sh-pl")].map(e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left + 4), y: Math.round(r.top + 4), w: Math.round(r.width - 8), h: Math.round(r.height - 8) }; }));
    ok(pans.length === 2, "two player panels", pans);
    for (const q of pans) { const s = await stats(p, { x: q.x, y: q.y, width: q.w, height: q.h }); ok(s.lum < 70, "a player panel is dark (the name on it stays readable)", +s.lum.toFixed(1)); }
    const msg = await p.evaluate(() => { const e = document.querySelector("#shScr .sh-msg"), r = e.getBoundingClientRect(); return { x: Math.round(r.left + 4), y: Math.round(r.top + 3), w: Math.round(r.width - 8), h: Math.round(r.height - 6) }; });
    const ms = await stats(p, { x: msg.x, y: msg.y, width: msg.w, height: msg.h }); ok(ms.lum < 85, "the message pill is dark (its text stays readable)", +ms.lum.toFixed(1));
    // the board stays on the table in 3D
    const t3 = await p.evaluate(() => { document.getElementById("shScr").classList.add("tilt3d"); const cs = getComputedStyle(document.getElementById("shScr")); const r = { img: /^url\(/.test(cs.backgroundImage), size: /^max\(100%/.test(cs.backgroundSize) }; document.getElementById("shScr").classList.remove("tilt3d"); return r; });
    ok(t3.img && t3.size, "it stays when the board stands up in 3D", t3);
    await p.context().close();

    // ------------------------------------------------------------------ the marble is under the whole board, on five shapes of screen
    for (const [w, h, name] of [[915, 412, "a 20:9 phone"], [1280, 720, "a 16:9 screen"], [740, 360, "a small phone"], [1260, 540, "a 21:9 phone"], [1024, 768, "a 4:3 tablet"]]) {
      const q = await open(w, h), g = await geo(q);
      ok(!g.err && g.aOk && g.bOk, `${name}: the size follows the board (2.44 boards wide) and the screen's height (1.17 x), as in the rule`, g);
      ok(!g.err && g.covers, `${name}: the picture covers the whole screen (no gap at any side)`, g);
      ok(!g.err && g.marbleTop <= g.boardTop + 0.02 * h && g.marbleBottom >= g.boardBottom - 0.02 * h, `${name}: the board stands on the marble (the table's rim is not below the board's top edge, nor above its bottom edge)`, g);
      await q.context().close();
    }
    // the page turned (a phone held upright): the picture is behind the turned screen too
    const q = await open(412, 915);
    const tb = await q.evaluate(() => { const e = document.getElementById("shScr"), cs = getComputedStyle(e), r = e.getBoundingClientRect(); return { img: /^url\(/.test(cs.backgroundImage), size: /^max\(100%/.test(cs.backgroundSize), on: e.classList.contains("on"), cover: r.width >= innerWidth - 1 && r.height >= innerHeight - 1 }; });
    ok(tb.on && tb.img && tb.size && tb.cover, "on a phone held upright (the turned page) the picture is behind the screen too", tb);
    await q.context().close();
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} srv.close(); process.exit(fail ? 1 : 0);
})();
