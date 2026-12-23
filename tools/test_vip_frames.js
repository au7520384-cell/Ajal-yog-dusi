#!/usr/bin/env node
// The living VIP frames (module VFX of index.html):  node tools/test_vip_frames.js   (B8_ROOT=<repo copy>; about 1 minute, two pages at a time)
// The owner (Dec 23): "make the frames; won't it weigh on the game?". So: all 82 VIP frames have their animation, they move ONLY where they are in sight, and nothing at all runs otherwise.
//  A) no real GPU (this computer without ?vfx=1): the plain pictures, not one tick;  B) the data of the 82;  C) the shop: which are alive, where they lie, that they move, scrolling, a window over them, leaving;
//  D) the match: the pictures of the HUD, still while the balls roll;  E) a player's card made again keeps its living picture;  F) Low graphics, the guard, a lost GPU: the plain pictures are back;  G) the page turned;  H) the cost
// ?vfx=1 lets the module run on the software GL of a headless browser (a phone never does that: failIfMajorPerformanceCaveat).
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
(async () => {
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : f.endsWith(".js") ? "text/javascript" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch(), errs = [];
  const open = async (W, H, q, before) => {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, locale: "en-US", deviceScaleFactor: 1, hasTouch: true, isMobile: true }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(q + " " + e.message.slice(0, 250)));
    await p.addInitScript(() => { window.__WZ_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 60, lang: "en", coins: 100000, genderAsked: true, avatar: 338, avPicked: true, country: "UZ" })); });
    if (before) await p.addInitScript(before);
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort()); await p.goto(`http://localhost:${port}/index.html${q}`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(2600);   // (the offer of the home screen has come up)
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); window.toast = () => {}; window.openModal0 = openModal; document.getElementById("modal").classList.remove("on"); window.ix = id => FRAMES.findIndex(f => f.id === id); profile.frame = ix("vf_27"); });
    return p; };
  const shop = p => p.evaluate(() => { go("shop"); buildShop("frames"); document.getElementById("vfGrid").querySelector(".pfcard").scrollIntoView({ block: "start" }); });
  const until = async (p, f, a, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, a)) return true; await sleep(150); } return false; };
  const st = p => p.evaluate(() => ({ on: VFX.on, n: VFX.stat.n, cv: document.querySelectorAll(".avfc").length, hidden: [...document.querySelectorAll(".avfr")].filter(e => e.style.visibility === "hidden").length }));

  const one = async () => {
    // A) + B)
    const p = await open(915, 412, ""); await shop(p); await sleep(1500); await until(p, () => VFX.st < 0 && VFX.on === 0); const s = await st(p);
    ok(s.on === 0 && s.n === 0 && s.cv === 0 && s.hidden === 0, "without a real GPU nothing runs: the plain pictures", s);
    const d = await p.evaluate(() => { const vip = FRAMES.filter(f => f.vip && f.fj), D = VFX.D, bad = []; let ops = 0;
      for (const f of vip) { const x = D[f.id]; if (!x) { bad.push([f.id, "no data"]); continue; } const n = x.o.length + (x.e ? 1 : 0); ops = Math.max(ops, n);
        if (n > 8) bad.push([f.id, "ops", n]); if (x.o.some(o => o.length !== 8 || o.some(v => typeof v !== "number" || !isFinite(v)))) bad.push([f.id, "an op is not 8 numbers"]); if (!/^#[0-9a-f]{6}$/i.test(x.g) || (x.c && !/^#[0-9a-f]{6}$/i.test(x.c))) bad.push([f.id, "colour"]);
        if (!Array.isArray(x.k) || x.k.length !== 3 || !Array.isArray(x.a) || x.a.length !== 3) bad.push([f.id, "k / a"]); if (!/^(ember|wisp|fly|snow|star|rune|petal|bub|drop)$/.test(x.p)) bad.push([f.id, "particles", x.p]); }
      return { vip: vip.length, D: Object.keys(D).length, extra: Object.keys(D).filter(k => !vip.some(f => f.id === k)), bad, ops, small: /data-vf/.test(avHTML(1, ix("vf_0"), 44)), big: /data-vf="vf_0"/.test(avHTML(1, ix("vf_0"), 70)), live: /data-vf="vf_0"/.test(avHTML(1, ix("vf_0"), 44, true)), other: FRAMES.some((f, i) => !(f.vip && f.fj) && /data-vf=/.test(avHTML(1, i, 100))) }; });
    ok(d.vip === 82 && d.D === 82 && !d.extra.length && !d.bad.length, "all 82 VIP frames have their animation, and its data is sound", d);
    const gd = await p.evaluate(() => /localStorage|sessionStorage/.test((document.documentElement.innerHTML.match(/const VFX = [\s\S]*?\nconst frameIdx/) || ["localStorage"])[0])); ok(!gd, "the guard's note goes through the game's store (Playgama allows no localStorage)");
    ok(!d.small && d.big && d.live && !d.other, "only VIP frames are marked, small ones (lists, chat) are not, a match card is", d);
    await p.context().close();
    // G) the page turned: the living picture lies exactly over the painted part of the plain one
    const t = await open(412, 915, "?vfx=1"); await shop(t); ok(await until(t, () => VFX.on >= 4 && document.querySelectorAll(".avfc").length >= 4), "the turned page: the frames of the shop come alive", await st(t));
    const g = await t.evaluate(() => { const o = []; for (const c of document.querySelectorAll(".avfc")) { const e = c.parentNode, i = e.querySelector(".avfr"), z = i.offsetWidth; o.push([c.offsetLeft - i.offsetLeft - .19 * z, c.offsetTop - i.offsetTop - .085 * z, c.offsetWidth - .62 * z, c.offsetHeight - .62 * 256 / 224 * z].map(v => Math.abs(v))); } return Math.max(...o.flat()); });
    ok(g <= 1.6, "the living picture lies over the plain one (px off)", g); await t.context().close();
  };
  const two = async () => {
    // C)
    const p = await open(915, 412, "?vfx=1"); await shop(p); ok(await until(p, () => VFX.on >= 8 && document.querySelectorAll(".avfc").length === VFX.on), "the shop: the frames in sight come alive", await st(p));
    const c = await p.evaluate(() => { const a = [...document.querySelectorAll("#vfGrid .avv")], r = e => e.getBoundingClientRect(), vis = e => r(e).bottom > 0 && r(e).top < innerHeight; return { n: a.length, alive: a.filter(e => e.querySelector(".avfc")).length, out: a.filter(e => e.querySelector(".avfc") && !vis(e)).length, pair: a.filter(e => !!e.querySelector(".avfc") !== (e.querySelector(".avfr").style.visibility === "hidden")).length }; });
    ok(c.n === 82 && c.alive >= 8 && c.alive <= 16 && c.out === 0 && c.pair === 0, "82 cards; only those in sight are alive (16 at most), and only their plain pictures are hidden", c);
    const mv = await p.evaluate(async () => { const grab = c => { const x = c.getContext("2d"), d = x.getImageData(0, 0, c.width, c.height).data; return d; }, cs = [...document.querySelectorAll(".avfc")].slice(0, 6), out = []; VFX.hold = 1; await new Promise(r => setTimeout(r, 900)); const a = cs.map(grab); VFX.hold = 2.3; await new Promise(r => setTimeout(r, 900)); const b = cs.map(grab); VFX.hold = null;
      a.forEach((x, k) => { let diff = 0, ink = 0; for (let i = 0; i < x.length; i += 16) { if (x[i + 3] > 60) ink++; if (Math.abs(x[i] - b[k][i]) + Math.abs(x[i + 1] - b[k][i + 1]) + Math.abs(x[i + 2] - b[k][i + 2]) > 30) diff++; } const m = (cs[k].height * .55 | 0) * cs[k].width + (cs[k].width >> 1); out.push([+(ink / (x.length / 16)).toFixed(2), +(diff / (x.length / 16)).toFixed(3), x[m * 4 + 3]]); }); return out; });
    ok(mv.every(m => m[0] > .15 && m[0] < .95 && m[1] > .01), "the pictures are painted and they move [painted share, changed share]", mv); ok(mv.every(m => m[2] < 40), "the player's face stays free (alpha in the middle of the frame)", mv.map(m => m[2]));
    const sc = await p.evaluate(async () => { const g = document.getElementById("vfGrid"); g.querySelectorAll(".pfcard")[50].scrollIntoView({ block: "center" }); await new Promise(r => setTimeout(r, 60)); const n0 = VFX.stat.n; await new Promise(r => setTimeout(r, 60)); return VFX.stat.n - n0; });
    ok(sc === 0, "nothing is drawn while the list is being scrolled", sc); ok(await until(p, () => { const a = [...document.querySelectorAll("#vfGrid .avv")]; return a.slice(48, 52).every(e => e.querySelector(".avfc")) && !a.slice(0, 6).some(e => e.querySelector(".avfc")); }), "after it the new ones are alive, the old ones plain again", await st(p));
    await p.evaluate(() => openModal({ icon: "", title: "x", text: "", extra: `<div>${avHTML(1, ix("vf_52"), 130)}</div>`, buttons: [{ label: "OK", cls: "green", fn: () => {} }] }));
    ok(await until(p, () => VFX.on === 1 && document.querySelectorAll("#modal .avfc").length === 1 && !document.querySelector("#vfGrid .avfc")), "a window over the shop: only the window's own frame moves", await st(p));
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); go("home"); }); await until(p, () => VFX.on === 0); await p.evaluate(() => document.getElementById("modal").classList.remove("on")); await sleep(700);
    const h0 = await st(p); await sleep(1200); const h1 = await st(p); ok(h1.on === 0 && h1.cv === 0 && h1.hidden === 0 && h1.n === h0.n, "no VIP frame in sight: not one tick, nothing left behind", [h0, h1]);
    // E)
    await p.evaluate(() => shOpen({ mode: "local", pl: [{ name: "Jasur", avatar: 3, frame: ix("vf_52") }, { name: "Ali", avatar: 5, frame: ix("vf_27") }] })); ok(await until(p, () => document.querySelectorAll("#shScr .avfc").length === 2), "checkers: both players' frames are alive", await st(p));
    const ho = await p.evaluate(async () => { const cv = [...document.querySelectorAll("#shScr .avfc")], el = [...document.querySelectorAll("#shScr .avv")]; SHU.pl[0].name = "Jasur 2"; SHU.pl[1].name = "Ali 2"; shRender(); await Promise.resolve(); await Promise.resolve(); const el2 = [...document.querySelectorAll("#shScr .avv")], cv2 = [...document.querySelectorAll("#shScr .avfc")]; return { made: el.every(e => !e.isConnected), same: cv2.length === 2 && cv2.every(c => cv.includes(c)), hid: el2.every(e => e.querySelector(".avfr").style.visibility === "hidden") }; });
    ok(ho.made && ho.same && ho.hid, "a card that is made again takes its living picture over at once (no blink)", ho); await p.evaluate(() => shClose()); await sleep(300);
    // D)
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); startMatch("ai", CITIES[0], { name: "Jasur", avatar: 300, frame: ix("vf_16"), level: 20, isAI: false, color: "#d33", cue: "start" }, null, 1); });
    ok(await until(p, () => mode === "game" && !!VFX.hud("vf_27", 1e4, false) | 1 && VFX.stat.n > 0), "a match starts"); const calls = await p.evaluate(async () => { const o = VFX.hud, l = new Map(); VFX.hud = (id, i, m) => { const c = o(id, i, m); if (!l.has(id)) l.set(id, []); l.get(id).push(!!c); return c; }; await new Promise(r => setTimeout(r, 2500)); VFX.hud = o; return [...l].map(([k, v]) => [k, v.slice(-5).every(Boolean)]); });
    ok(calls.length === 2 && calls.every(c => c[1]), "the match: both players' pictures at the table are the living ones", calls);
    const roll = await p.evaluate(async () => { const d = Object.getOwnPropertyDescriptor(game, "moving"), z = { value: true, configurable: true, writable: true }; Object.defineProperty(game, "moving", z); const o = VFX.hud; let c = 0, m = 0; VFX.hud = (id, i) => { c++; const r = o(id, i, true); if (r) m++; return r; }; await new Promise(r => setTimeout(r, 700)); const n0 = VFX.stat.n; await new Promise(r => setTimeout(r, 900)); const n1 = VFX.stat.n; VFX.hud = o; if (d) Object.defineProperty(game, "moving", d); return { ticks: n1 - n0, c, m }; });
    ok(roll.ticks === 0 && roll.c > 0 && roll.m === roll.c, "while the balls roll nothing is computed: the last picture stays (not a strong phone)", roll);
    // F)
    await p.evaluate(() => { quitForTest(); function quitForTest() { try { game = null; } catch (e) {} mode = "menu"; document.getElementById("modal").classList.remove("on"); go("shop"); buildShop("frames"); document.getElementById("vfGrid").querySelector(".pfcard").scrollIntoView({ block: "start" }); } }); await until(p, () => VFX.on >= 8 && document.querySelectorAll(".avfc").length >= 8);
    const plain = () => VFX.on === 0 && !document.querySelector(".avfc") && ![...document.querySelectorAll(".avfr")].some(e => e.style.visibility === "hidden"), alive = () => document.querySelectorAll(".avfc").length >= 8;
    await p.evaluate(() => { profile.set = profile.set || {}; window.__g = profile.set.gfx; profile.set.gfx = "low"; }); ok(await until(p, plain, null, 2500), "Settings: Low graphics -> the plain pictures", await st(p)); await p.evaluate(() => { profile.set.gfx = window.__g; }); ok(await until(p, alive), "back to normal: alive again", await st(p));
    await p.evaluate(() => { VFX.lv = 2; }); ok(await until(p, plain, null, 2500), "the guard's last step (the phone got slower): the plain pictures", await st(p)); await p.evaluate(() => { VFX.lv = 0; }); await until(p, alive);
    const lost = await p.evaluate(async () => { const g = VFX.gl; if (!g) return "no gl"; const x = g.getExtension("WEBGL_lose_context"); if (!x) return "no ext"; const told = new Promise(r => { g.canvas.addEventListener("webglcontextlost", () => r(true)); setTimeout(() => r(false), 3000); }); x.loseContext(); if (!(await told)) return "no event";   // (looked at in the browser's own event: it comes 5 - 60 ms after the loss, later on a busy computer)
      return { plain: !document.querySelector(".avfc") && ![...document.querySelectorAll(".avfr")].some(e => e.style.visibility === "hidden") }; });
    ok(lost && lost.plain, "the phone takes the GPU away: the plain pictures are back at once", lost); ok(await until(p, alive, null, 12000), "and the frames come alive again by themselves", await st(p)); await p.context().close();
    // H) the cost of the page's own thread: the same work with a GPU that answers at once
    const q = await open(915, 412, "?vfx=1", () => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, a) { if (k !== "webgl") return o.call(this, k, a); o.call(this, "2d"); const f = {}; return new Proxy({}, { get: (t, n) => n === "isContextLost" ? () => false : n === "getExtension" ? () => null : /^get|^create/.test(String(n)) ? () => ({}) : /^[A-Z_0-9]+$/.test(String(n)) ? 1 : (f[n] = f[n] || (() => {})) }); }; });
    await shop(q); await until(q, () => document.querySelectorAll(".avfc").length >= 8); await sleep(1500); const m = await q.evaluate(async () => { const a = { ...VFX.stat }; await new Promise(r => setTimeout(r, 4000)); const b = VFX.stat; return { on: VFX.on, perTick: +((b.ms - a.ms) / (b.n - a.n)).toFixed(2), ticksPerSec: (b.n - a.n) / 4 }; });
    console.log("  cost of the page's thread, a shop full of living frames:", JSON.stringify(m), "= " + (m.perTick * m.ticksPerSec / 10).toFixed(1) + " % of the time"); ok(m.on >= 8 && m.perTick < 6 && m.ticksPerSec <= 21, "a tick is short, and there are at most 20 a second", m); await q.context().close();
  };
  await Promise.all([one(), two()]);
  ok(errs.length === 0, "no page errors", errs.slice(0, 5)); await b.close(); srv.close(); console.log(`vip frames: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log("FAIL: crashed", e.message.slice(0, 700)); process.exit(1); });
