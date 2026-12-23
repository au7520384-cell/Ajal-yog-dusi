#!/usr/bin/env node
// The living cues and frames on a phone that does not give its GPU at the first question:  node tools/test_cue_gpu.js   (B8_ROOT=<repo copy>; about a minute, two pages at a time)
// The owner (Dec 23), with two pictures of the Android app: "their animation does not work" (the VIP window, the premium cues of the shop: the still pictures). Without ?vfx=1: the page decides by itself, as on a phone.
//  A) the browser says no to failIfMajorPerformanceCaveat, yes without it, and it is a real GPU: alive;  B) no to everything for the first seconds, then yes: alive by itself, in the shop that is already open;  C) the phone's "remove animations": alive;
//  D) a processor plays the GPU: the still pictures, asked once;  E) no WebGL at all: given up after a few questions, asked again when the player comes back to the game;  F) Settings -> Graphics -> Low: off
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : f.endsWith(".js") ? "text/javascript" : "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch(), errs = [];
  const open = async (mode, media) => {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", deviceScaleFactor: 1, hasTouch: true, isMobile: true, reducedMotion: media || "no-preference" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(mode + " " + e.message.slice(0, 200)));
    await p.addInitScript(m => {
      window.__WZ_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 60, lang: "en", coins: 100000, genderAsked: true, avatar: 338, avPicked: true, country: "UZ", ...(m === "low" ? { set: { gfx: "low" } } : {}) }));
      // the phone's browser: what it answers to "webgl" (__gl = the questions: [strict, answered])
      const g0 = HTMLCanvasElement.prototype.getContext, par = WebGLRenderingContext.prototype.getParameter; window.__gl = []; window.__yes = m !== "late" && m !== "none";
      HTMLCanvasElement.prototype.getContext = function (k, a) { if (k !== "webgl") return g0.call(this, k, a); const strict = !!(a && a.failIfMajorPerformanceCaveat), yes = m === "soft" ? !strict : window.__yes && !(m === "caveat" && strict);
        window.__gl.push([strict, yes]); return yes ? g0.call(this, k, { ...a, failIfMajorPerformanceCaveat: false }) : null; };
      if (m !== "soft") WebGLRenderingContext.prototype.getParameter = function (n) { return n === 37446 || n === 7937 ? "Adreno (TM) 610" : par.call(this, n); };   // UNMASKED_RENDERER_WEBGL, RENDERER
    }, mode);
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort()); await p.goto(`http://localhost:${srv.address().port}/index.html`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(1500);
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); window.toast = () => {}; document.getElementById("modal").classList.remove("on"); go("shop"); buildShop("cues"); const c = document.querySelector(".pclv") || document.querySelector(".pcbg"); if (c) c.scrollIntoView({ block: "center" }); });
    return p; };
  const until = async (p, f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f)) return true; await sleep(200); } return false; };
  const st = p => p.evaluate(() => ({ cues: [CLV.st, CLV.stat.s, CLV.err, CLV.gpu], frames: [VFX.st, VFX.stat.n, VFX.err], cards: document.querySelectorAll(".pclv").length, asked: window.__gl.length }));
  const cuesOn = () => CLV.st === 2 && CLV.stat.s > 5 && document.querySelectorAll(".pclv").length === 13;
  const framesOn = p => p.evaluate(() => { buildShop("frames"); document.getElementById("vfGrid").querySelector(".pfcard").scrollIntoView({ block: "start" }); }).then(() => until(p, () => VFX.st === 2 && VFX.stat.n > 3 && document.querySelectorAll(".avfc").length > 0));
  const left = async () => {
    let p = await open("caveat"); ok(await until(p, cuesOn), "A: a GPU without the 'fast' condition is good enough: the cues are alive", await st(p)); ok(await framesOn(p), "A: the frames, too", await st(p)); await p.context().close();
    p = await open("late"); await sleep(600); const a = await st(p); ok(a.cues[0] === 0 && a.cues[1] === 0 && a.cards === 13 && /no webgl/.test(a.cues[2]), "B: no GPU yet: the still pictures, and it is waiting", a);
    await p.evaluate(() => { window.__yes = true; }); ok(await until(p, cuesOn, 40000), "B: it is asked again: the cues of the open shop come alive by themselves", await st(p)); ok(await framesOn(p), "B: the frames, too", await st(p)); await p.context().close();
  };
  const right = async () => {
    let p = await open("caveat", "reduce"); ok(await p.evaluate(() => matchMedia("(prefers-reduced-motion:reduce)").matches) && await until(p, cuesOn), "C: the phone's 'remove animations' does not stop the cues", await st(p)); ok(await framesOn(p), "C: nor the frames", await st(p)); await p.context().close();
    p = await open("soft"); await until(p, () => CLV.st < 0); await sleep(3500); const s = await st(p); const q = await p.evaluate(() => { const n = window.__gl.length; document.dispatchEvent(new Event("visibilitychange")); return n; }); await sleep(1500);
    ok(s.cues[0] === -1 && s.cues[1] === 0 && s.cards === 0 && (await st(p)).asked === q, "D: a processor plays the GPU: the still pictures, not asked again", [s, q]); await p.context().close();
    p = await open("low"); await sleep(1500); const l = await st(p); ok(l.cues[1] === 0 && l.frames[1] === 0 && l.cards === 0, "F: Settings -> Graphics -> Low: off", l); await p.context().close();
    p = await open("none"); await p.evaluate(() => { const t = performance.now.bind(performance); let k = 0; performance.now = () => t() + k; window.__skip = ms => { k += ms; }; });   // (the waits of up to a minute are skipped)
    for (let i = 0; i < 12 && await p.evaluate(() => CLV.st === 0); i++) { await p.evaluate(() => { window.__skip(61000); CLV.can(CUES.find(c => c.id === "olov")); }); await sleep(150); }
    const n = await st(p); ok(n.cues[0] === -1 && n.cues[1] === 0, "E: no WebGL at all: given up after a few questions", n);
    await p.evaluate(() => { window.__yes = true; document.dispatchEvent(new Event("visibilitychange")); window.__skip(61000); buildShop("cues"); document.querySelector(".pclv") && document.querySelector(".pclv").scrollIntoView({ block: "center" }); }); ok(await until(p, cuesOn), "E: the player comes back to the game: asked again, alive", await st(p)); await p.context().close();
  };
  try { await Promise.all([left(), right()]); ok(!errs.length, "no page errors", errs); } finally { await b.close(); srv.close(); }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
