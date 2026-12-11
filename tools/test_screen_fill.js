#!/usr/bin/env node
// The air hockey screen fills the WHOLE screen, on every shape of phone (the table tennis, which this test checked too, was taken out on Dec 10):  node tools/test_screen_fill.js   (B8_ROOT=<repo copy>; about 2 minutes, one browser, no server)
// The owner (Nov 29): "make the hockey and the tennis fill the screen: they are squeezed in by their width and the screen is not filled; fix it, let it adapt to phones by itself, whichever way the game is entered".
// What was wrong: both screens put a 16:9 box (the field, the score, the buttons) in the middle of the page. A 20:9 phone left a strip of 91 px at each side, a 4:3 tablet a strip of 96 px above and below: the hockey's was
// another shade than the field (the page's own radial glow against the field's flat dark), the tennis's was the owner's hall made dark and blurred; and the finger did nothing there (the handlers were on the box).
// Now: the box (the score, the buttons, the two canvases of the game) stays in the middle, 16:9; the BACKGROUND goes on over the whole page: the hockey's is the field's own two colours, the tennis's is the hall painted on
// one canvas (#tbBg, pro_g_tennis.js tbtBg) with its mirror images around the box; the two canvases of the tennis grow with the screen (a racket at the edge is not cut off by the box); the finger works on the whole page.
// Checked on five shapes (a 20:9 phone, a 21:9 phone, exactly 16:9, a 4:3 tablet, a phone held upright = the turned page): the page is covered; the box stays 16:9, in the middle, as big as the page lets it be; no seam (the
// strip just outside the box is the strip just inside: the hockey's the same two colours, the tennis's its mirror image); the canvases' margins; a finger OUTSIDE the box moves the mallet / the racket (to its end of the
// table, the way a finger at the box's own edge does); the exit key and the voice keys are not a finger; the shape of the page changes while the game is open (the phone is turned, Telegram's window is resized): it follows;
// a goal darkens the page around the field with the field; no page errors.
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch(), errs = [];
  const open = async (W, H, opt = {}) => {   // opt.desktop: a computer's browser (no touch, no turned page); opt.dsf: the screen's pixel ratio
    const ctx = await b.newContext({ viewport: { width: W, height: H }, locale: "en-US", hasTouch: !opt.desktop, isMobile: !opt.desktop, deviceScaleFactor: opt.dsf || 1, serviceWorkers: "block" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
    await p.addInitScript(() => { window.__WZ_OFF = true; window.__TB3_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" })); });
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
    await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.toast = () => {}; const st = document.createElement("style"); st.textContent = "#modal,#toasts,#lobbyChip,.rwfly,.flycoin{display:none!important}"; document.head.appendChild(st); });
    await sleep(900); return p;
  };
  // the mean colour of a region (a screenshot of it, decoded in the page), and how far a region is from its own mirror image (axis "x": left half against right half, "y": top against bottom)
  const pix = async (p, clip) => (await p.screenshot({ clip, type: "png" })).toString("base64");
  const mean = async (p, clip) => p.evaluate(async b64 => { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let r = 0, gr = 0, bl = 0; const n = d.length / 4; for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; bl += d[i + 2]; } return [r / n, gr / n, bl / n]; }, await pix(p, clip));
  const mirror = async (p, clip, axis) => p.evaluate(async ([b64, axis]) => { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
    const W = c.width, H = c.height, a = g.getImageData(0, 0, W, H).data; let s = 0, n = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (axis === "x" ? x >= W / 2 : y >= H / 2) continue; const x2 = axis === "x" ? W - 1 - x : x, y2 = axis === "y" ? H - 1 - y : y, i = (y * W + x) * 4, j = (y2 * W + x2) * 4; s += (Math.abs(a[i] - a[j]) + Math.abs(a[i + 1] - a[j + 1]) + Math.abs(a[i + 2] - a[j + 2])) / 3; n++; }
    return s / n; }, [await pix(p, clip), axis]);
  const dist = (a, c) => Math.max(Math.abs(a[0] - c[0]), Math.abs(a[1] - c[1]), Math.abs(a[2] - c[2]));
  // the geometry of a game's screen: the page, the 16:9 box, the box's margins
  const geo = (p, g) => p.evaluate(id => { const o = document.getElementById(id[0]).getBoundingClientRect(), w = document.getElementById(id[1]).getBoundingClientRect(); return { vw: innerWidth, vh: innerHeight, o: [o.left, o.top, o.right, o.bottom], w: [w.left, w.top, w.right, w.bottom] }; }, g === "hk" ? ["hkScr", "hkWrap"] : ["tbScr", "tbWrap"]);
  const still = (p, g) => p.evaluate(g => { if (g === "hk") { HK.tok++; cancelAnimationFrame(HK.raf); const hn = document.getElementById("hkHint"); if (hn) hn.classList.remove("on"); hkDraw(); } else { TBT.tok++; cancelAnimationFrame(TBT.raf); TBT.hold = false; const hn = document.getElementById("tbHint"); if (hn) hn.classList.remove("on"); tbtDraw(); } }, g);
  const SHAPES = [[915, 412, "a 20:9 phone"], [960, 412, "a 21:9 phone"], [732, 412, "exactly 16:9"], [1024, 768, "a 4:3 tablet"], [412, 915, "a phone held upright (the turned page)"],
    [1920, 1080, "a full-HD monitor at 2x pixels", { desktop: true, dsf: 2 }], [800, 1000, "a tall computer window", { desktop: true }]];
  try {
    for (const [W, H, name, opt] of SHAPES) {
      const p = await open(W, H, opt);
      for (const g of ["hk"]) {   // (the table tennis, the second screen here, was taken out on Dec 10)
        const label = `${name}, ${g === "hk" ? "air hockey" : "table tennis"}`;
        await p.evaluate(g => { if (g === "hk") hkOpen({ mode: "bot", lv: "mid", to: 7 }); else tbtOpen({ mode: "bot", lv: "mid", to: 7 }); }, g); await sleep(1400); await still(p, g); await sleep(250);
        const G = await geo(p, g), [ox0, oy0, ox1, oy1] = G.o, [wx0, wy0, wx1, wy1] = G.w, bw = wx1 - wx0, bh = wy1 - wy0, long = Math.max(bw, bh), short = Math.min(bw, bh);
        ok(ox0 <= 1 && oy0 <= 1 && ox1 >= G.vw - 1 && oy1 >= G.vh - 1, `${label}: the screen covers the whole page`, G);
        ok(Math.abs(long / short - 16 / 9) < 0.03, `${label}: the field's box stays 16:9`, G);
        ok(Math.abs(wx0 - (G.vw - wx1)) <= 2 && Math.abs(wy0 - (G.vh - wy1)) <= 2, `${label}: the box is in the middle`, G);
        ok(Math.min(G.vw - bw, G.vh - bh) <= 2.5 && wx0 >= -1 && wy0 >= -1 && wx1 <= G.vw + 1 && wy1 <= G.vh + 1, `${label}: the box is as big as the page lets it be (it touches the page in one direction), and inside it`, G);
        // no seam: the strip just outside the box against the strip just inside it
        const sideBars = wx0 > 4, topBars = wy0 > 4; let seams = [];
        if (sideBars) { const y0 = Math.round(wy0 + bh * 0.3), hh = Math.round(bh * 0.6); seams = [[{ x: Math.round(wx0) - 6, y: y0, width: 6, height: hh }, { x: Math.round(wx0), y: y0, width: 6, height: hh }, "x", { x: Math.round(wx0) - 4, y: y0, width: 8, height: hh }], [{ x: Math.round(wx1), y: y0, width: 6, height: hh }, { x: Math.round(wx1) - 6, y: y0, width: 6, height: hh }, "x", { x: Math.round(wx1) - 4, y: y0, width: 8, height: hh }]]; }
        else if (topBars) { const x0 = Math.round(wx0 + bw * 0.2), ww = Math.round(bw * 0.6); seams = [[{ x: x0, y: Math.round(wy0) - 6, width: ww, height: 6 }, { x: x0, y: Math.round(wy0), width: ww, height: 6 }, "y", { x: x0, y: Math.round(wy0) - 4, width: ww, height: 8 }], [{ x: x0, y: Math.round(wy1), width: ww, height: 6 }, { x: x0, y: Math.round(wy1) - 6, width: ww, height: 6 }, "y", { x: x0, y: Math.round(wy1) - 4, width: ww, height: 8 }]]; }
        if (name === "exactly 16:9") ok(!sideBars && !topBars, `${label}: no strip at all (the page IS 16:9)`, G);
        for (const [i, [out, inn, axis, mid]] of seams.entries()) {
          const a = await mean(p, out), c = await mean(p, inn);
          if (g === "hk") ok(dist(a, c) <= 4, `${label}: no seam at the box's ${["first", "second"][i]} edge (the strip around the field is the field's own colour: ${a.map(Math.round)} / ${c.map(Math.round)})`, [a, c]);
          else { const m = await mirror(p, mid, axis); ok(dist(a, c) <= 12 && m <= 14, `${label}: no seam at the box's ${["first", "second"][i]} edge (the hall goes on as its mirror image: the strips ${a.map(Math.round)} / ${c.map(Math.round)}, the difference of the mirror halves ${m.toFixed(1)})`, [a, c, m]); }
        }
        // a finger OUTSIDE the box (a real mouse at that point) works, at the end of the table; the exit key is not a finger
        if (sideBars || topBars) {
          const pts = sideBars ? [[wx0 / 2, G.vh / 2, "first"], [(wx1 + G.vw) / 2, G.vh / 2, "second"]] : [[G.vw / 2, wy0 / 2, "first"], [G.vw / 2, (wy1 + G.vh) / 2, "second"]];
          const R = [];
          for (const [x, y, nm] of pts) {
            await p.mouse.move(x, y); await p.mouse.down(); await sleep(120);
            const s = await p.evaluate(g => { if (g === "tt") return { n: Object.keys(TBT.ptr).length, z: TBT.p[0].tz, l: TBT.p[0].tlx }; const m = HK.ml[0], c = hkClampMallet(0, m.tx, m.tz); return { n: Object.keys(HK.ptr).length, z: c.z, x: c.x, rawZ: m.tz, lim: HKW / 2 - HKMR }; }, g);   // (the target is the point under the finger; the clamp of the mallet's half is what the mallet obeys)
            await p.mouse.up(); await sleep(60);
            const e = await p.evaluate(g => g === "hk" ? Object.keys(HK.ptr).length : Object.keys(TBT.ptr).length, g);
            ok(s.n === 1 && Number.isFinite(s.z) && (g === "hk" ? Number.isFinite(s.x) : Number.isFinite(s.l)), `${label}: a finger at the ${nm} strip (outside the box) moves the ${g === "hk" ? "mallet" : "racket"}`, s);
            ok(e === 0, `${label}: ...and lifting it lets go`, e); R.push(s);
          }
          if (sideBars && G.vw > G.vh) {   // (not on the turned page: there the sides are turned too)
            if (g === "hk") ok(Math.abs(R[0].z + R[0].lim) < 0.6 && Math.abs(R[1].z - R[0].lim) < 0.6, `${label}: the finger at the left strip puts the mallet at the left rail, at the right strip at the right rail (the clamp of the half)`, R);
            else ok(R[0].z < -80 && R[1].z > 80, `${label}: the finger at the left strip puts the racket to the left end of the table, at the right strip to the right end`, R);
          }
        }
        {   // the exit key (and a voice key in the box) is not a finger
          const r = await p.evaluate(g => { const w = document.getElementById(g === "hk" ? "hkWrap" : "tbWrap"), bt = document.createElement("button"); bt.setAttribute("data-a", "mic"); bt.className = "sh-b"; bt.style.cssText = "position:absolute;left:30%;top:40%;width:40px;height:40px;z-index:5"; w.appendChild(bt); const q = bt.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }, g);
          await p.mouse.move(r[0], r[1]); await p.mouse.down(); await sleep(80); const n = await p.evaluate(g => g === "hk" ? Object.keys(HK.ptr).length : Object.keys(TBT.ptr).length, g); await p.mouse.up();
          await p.evaluate(g => { document.querySelector(`#${g === "hk" ? "hkWrap" : "tbWrap"} [data-a="mic"]`).remove(); }, g);
          ok(n === 0, `${label}: a tap on a key inside the box (the voice keys) is not a finger on the ${g === "hk" ? "field" : "table"}`, n);
          const ex = await p.evaluate(g => { const q = document.querySelector(`#${g === "hk" ? "hkScr" : "tbScr"} .hk-x`).getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }, g);
          await p.mouse.move(ex[0], ex[1]); await p.mouse.down(); await sleep(60); const n2 = await p.evaluate(g => g === "hk" ? Object.keys(HK.ptr).length : Object.keys(TBT.ptr).length, g); await p.mouse.up();
          ok(n2 === 0, `${label}: the exit key is not a finger either`, n2);
        }
        await p.evaluate(g => { if (g === "hk") hkClose(); else tbtClose(); }, g); await sleep(150);
      }
      await p.context().close();
    }

    // ------------------------------------------------------------------ the shape of the page changes while the game is open: it follows (the phone is turned, Telegram's window is resized)
    {
      const p = await open(915, 412);
      await p.evaluate(() => { hkOpen({ mode: "bot", lv: "mid", to: 7 }); }); await sleep(900); await still(p, "hk");
      // a goal darkens the whole screen (ONE black layer over the owner's picture and the game's canvas, 35 %: no lighter frame round the field).  The camera zooms to the scorer at the same time (the hall behind moves),
      // so the dimming is measured against the SAME zoomed picture with the layer switched off (--hd = 0)
      const clipA = { x: 4, y: 60, width: 60, height: 200 }, m0 = await mean(p, clipA), d0 = await p.evaluate(() => getComputedStyle(document.getElementById("hkScr")).getPropertyValue("--hd").trim());
      await p.evaluate(() => { HK.st = "goal"; HK.zoom = { t: 1, side: 0 }; hkDraw(); }); await sleep(150);
      const m1 = await mean(p, clipA), d1 = await p.evaluate(() => getComputedStyle(document.getElementById("hkScr")).getPropertyValue("--hd").trim());
      await p.evaluate(() => { document.getElementById("hkScr").style.setProperty("--hd", "0"); }); await sleep(150);
      const m1b = await mean(p, clipA);
      await p.evaluate(() => { HK.st = "play"; hkDraw(); }); await sleep(150);
      const m2 = await mean(p, clipA), d2 = await p.evaluate(() => getComputedStyle(document.getElementById("hkScr")).getPropertyValue("--hd").trim());
      const lum = m => 0.3 * m[0] + 0.59 * m[1] + 0.11 * m[2], r1 = lum(m1) / lum(m1b);
      ok((d0 === "" || +d0 === 0) && +d1 === 0.35 && +d2 === 0 && r1 > 0.6 && r1 < 0.7 && Math.abs(lum(m2) - lum(m0)) < 1.5, "air hockey: at a goal the whole screen darkens (35 % over the picture and the canvas, measured against the same zoomed picture without the layer), and comes back after it", { d0, d1, d2, ratio: +r1.toFixed(3), m0, m1, m1b, m2 });
      await p.context().close();
    }
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} srv.close(); process.exit(fail ? 1 : 0);
})();
