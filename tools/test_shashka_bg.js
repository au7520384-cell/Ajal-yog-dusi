#!/usr/bin/env node
// The background of the shashka screen:  node tools/test_shashka_bg.js   (B8_ROOT=<repo copy>; about 20 s, one browser, no server)
// The owner (Nov 28, two pictures: a dark hall with a golden crown on blue velvet, black and ivory discs, a chandelier and candles; and a screenshot of the shashka screen on its plain brown background):
// "put the 1st background as the background of the 2nd picture".  pro_8y_shbg.js puts his picture (art/shashka_bg.webp, 1672 x 941) behind the whole shashka screen (#shScr), `cover`, centred.
// Checked: the picture is the background (and it loads at its own size), it is really SEEN (the golden crown at the left, the navy velvet at the bottom-left: the old brown planks had neither), the player panels
// and the message stay dark (the text on them stays readable), the other board screens (chess, mafia) are not given it, and it stays when the board stands up in 3D and on a phone held upright (the turned page).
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
  try {
    const W = 915, H = 412, p = await open(W, H);
    const bg = await p.evaluate(() => { const e = document.getElementById("shScr"), cs = getComputedStyle(e); return { on: e.classList.contains("on"), img: cs.backgroundImage, size: cs.backgroundSize, rep: cs.backgroundRepeat, pos: cs.backgroundPosition, style: (document.getElementById("shBgStyle") || {}).textContent || "" }; });
    ok(bg.on && /^url\(/.test(bg.img) && /webp/.test(bg.img) && bg.size === "cover" && bg.rep === "no-repeat" && bg.pos === "50% 50%", "the shashka screen's background is the owner's picture (WebP), covering the screen, centred", { img: bg.img.slice(0, 50), size: bg.size, rep: bg.rep, pos: bg.pos });
    ok(!/gradient/.test(bg.img), "...and not the brown planks of before", bg.img.slice(0, 60));
    const dim = await p.evaluate(async () => { const m = getComputedStyle(document.getElementById("shScr")).backgroundImage.match(/url\("?([^")]+)"?\)/); const i = new Image(); i.src = m[1]; await i.decode(); return [i.naturalWidth, i.naturalHeight]; });
    ok(dim[0] === 1672 && dim[1] === 941, "the picture loads at its own size, 1672 x 941", dim);
    ok(/^#shScr\{/.test(bg.style) && !/#(mcScr|mfScr|wzScr|hkScr|tbScr|brRoom)/.test(bg.style), "the rule is for the shashka screen only (the chess and the mafia screens keep their own backgrounds)", bg.style.slice(0, 80));
    // it is SEEN: the crown (gold) at the left, the velvet (navy: blue above red) at the bottom-left
    const crown = await stats(p, { x: Math.round(W * 0.01), y: Math.round(H * 0.23), width: Math.round(W * 0.11), height: Math.round(H * 0.17) });
    ok(crown.gold > 0.2 && crown.r > 90, "the golden crown shows at the left of the screen (the brown planks had no gold)", crown);
    const velvet = await stats(p, { x: Math.round(W * 0.01), y: Math.round(H * 0.5), width: Math.round(W * 0.1), height: Math.round(H * 0.1) });
    ok(velvet.b > velvet.r && velvet.lum < 60, "the navy velvet shows under it (blue above red; dark)", velvet);
    // the panels stay dark: the text on them is readable
    const pans = await p.evaluate(() => [...document.querySelectorAll("#shScr .sh-pl")].map(e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left + 4), y: Math.round(r.top + 4), w: Math.round(r.width - 8), h: Math.round(r.height - 8) }; }));
    ok(pans.length === 2, "two player panels", pans);
    for (const q of pans) { const s = await stats(p, { x: q.x, y: q.y, width: q.w, height: q.h }); ok(s.lum < 70, "a player panel is dark (the name on it stays readable)", s); }
    const msg = await p.evaluate(() => { const e = document.querySelector("#shScr .sh-msg"), r = e.getBoundingClientRect(); return { x: Math.round(r.left + 4), y: Math.round(r.top + 3), w: Math.round(r.width - 8), h: Math.round(r.height - 6) }; });
    const ms = await stats(p, { x: msg.x, y: msg.y, width: msg.w, height: msg.h }); ok(ms.lum < 85, "the message pill is dark (its text stays readable)", ms);
    // the board standing up in 3D keeps it
    const t3 = await p.evaluate(() => { document.getElementById("shScr").classList.add("tilt3d"); const cs = getComputedStyle(document.getElementById("shScr")); const r = { img: /^url\(/.test(cs.backgroundImage), size: cs.backgroundSize }; document.getElementById("shScr").classList.remove("tilt3d"); return r; });
    ok(t3.img && t3.size === "cover", "it stays when the board stands up in 3D", t3);
    await p.context().close();
    // the page turned (a phone held upright): the picture is behind the turned screen too
    const q = await open(412, 915);
    const tb = await q.evaluate(() => { const e = document.getElementById("shScr"), cs = getComputedStyle(e), r = e.getBoundingClientRect(); return { img: /^url\(/.test(cs.backgroundImage), size: cs.backgroundSize, on: e.classList.contains("on"), cover: r.width >= innerWidth - 1 && r.height >= innerHeight - 1 }; });
    ok(tb.on && tb.img && tb.size === "cover" && tb.cover, "on a phone held upright (the turned page) the picture covers the screen too", tb);
    await q.context().close();
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} srv.close(); process.exit(fail ? 1 : 0);
})();
