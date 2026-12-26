#!/usr/bin/env node
// The living cues and frames on a phone that does not give its GPU at the first question:  node tools/test_cue_gpu.js   (B8_ROOT=<repo copy>; about a minute and a half, two pages at a time; `phone`: G and H only)
// The owner (Dec 23), with two pictures of the Android app: "their animation does not work" (the VIP window, the premium cues of the shop: the still pictures). Without ?vfx=1: the page decides by itself, as on a phone.
//  A) the browser says no to failIfMajorPerformanceCaveat, yes without it, and it is a real GPU: alive;  B) no to everything for the first seconds, then yes: alive by itself, in the shop that is already open;  C) the phone's "remove animations": alive;
//  D) a processor plays the GPU: the still pictures, asked once;  E) no WebGL at all: given up after a few questions, asked again when the player comes back to the game;  F) Settings -> Graphics -> Low: off
//  G) Chrome on Android refuses a program whose uniform has the name of an attribute (a computer's Chrome links it): the page's six programs all pass, the cues, the hit's cloud, the dragon, the frames and the avatars are drawn. The owner's phone (Dec 24, Adreno 722, 1.7.7):
//     "cues 0/0 0 shader |": the hit's cloud had a uniform "a", as the attribute. All the cases but D are run with that rule;  H) the browser refuses the hit's cloud alone: the cues live without it, the hit is drawn, the App log says why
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
      // Chrome on Android links with its own checks (gpu/command_buffer, DetectGlobalNameConflicts): the same name for a uniform and an attribute = refused, both shaders compiled, their logs empty, the reason in the program's log
      if (m !== "soft") { const P = WebGLRenderingContext.prototype, gp = P.getProgramParameter, gi = P.getProgramInfoLog; window.__prog = new Map();
        const names = (src, w) => [...src.replace(/\/\/[^\n]*/g, "").matchAll(new RegExp("\\b" + w + "\\s+(?:(?:highp|mediump|lowp)\\s+)?\\w+\\s+([^;]+);", "g"))].flatMap(x => x[1].split(",").map(n => n.trim().replace(/\[.*/, "")));
        const why = (gl, p) => { const src = gl.getAttachedShaders(p).map(x => gl.getShaderSource(x)), at = src.flatMap(x => names(x, "attribute")), un = src.flatMap(x => names(x, "uniform")), n = un.find(x => at.includes(x)); const r = n ? "Name conflicts between an uniform and an attribute: " + n : m === "nocloud" && un.includes("sd") ? "refused by the test" : ""; window.__prog.set(p, [at.join(), un.join(), r]); return r; };
        P.getProgramParameter = function (p, k) { return k === this.LINK_STATUS && why(this, p) ? false : gp.call(this, p, k); }; P.getProgramInfoLog = function (p) { return why(this, p) || gi.call(this, p); }; }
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
  // a hit of a cue with a cloud, drawn on an empty canvas 0.25 s after it: how many of its pixels are painted
  const hit = p => p.evaluate(async () => { const c = CUES.find(c => CLV.D[c.id] && CLV.D[c.id].b && CLV.can(c)); const t0 = performance.now() / 1000; CLV.hold = t0; CLV.HI.length = 0; const r = CLV.hit(c, 150, 150, 0, 1); CLV.hold = t0 + .25; const k = document.createElement("canvas"); k.width = k.height = 300; const g = k.getContext("2d"); CLV.fx(g); CLV.hold = null; CLV.HI.length = 0;
    const d = g.getImageData(0, 0, 300, 300).data; let n = 0, s = 0; for (let i = 3; i < d.length; i += 4) { if (d[i] > 20) n++; s += d[i]; } return [c.id, r, n, s]; });
  const phone = async () => {
    let p = await open("caveat"); ok(await until(p, cuesOn), "G: Android's rule: the cues are alive", await st(p)); const h = await hit(p); ok(h[1] === true && h[2] > 3000, "G: the hit is drawn", h);
    ok(await until(p, () => [...window.__prog.values()].some(x => /\bsh\b/.test(x[1]))), "G: the dragon's program is made"); ok(await framesOn(p), "G: the frames", await st(p));
    await p.evaluate(() => { buildShop("avatars"); document.querySelectorAll("#avGrid .avcard")[100].scrollIntoView({ block: "start" }); }); ok(await until(p, () => VFX.sa === 2 && document.querySelectorAll(".avlc").length > 0), "G: the living avatars", await st(p));
    const g = await p.evaluate(() => [...window.__prog.values()]); ok(g.length === 6 && g.every(x => !x[2] && x[0]), "G: all six programs pass Android's rule", g); const e = await st(p); ok(!e.cues[2] && !e.frames[2], "G: nothing is reported in the App log", e); await p.context().close();
    p = await open("nocloud"); ok(await until(p, cuesOn), "H: the hit's cloud is refused: the cues are alive all the same", await st(p)); const k = await hit(p); ok(k[1] === true && k[2] > 0 && k[3] < h[3], "H: the hit is drawn without the cloud", [h, k]); const s = await st(p); ok(/^cloud: refused by the test/.test(s.cues[2]), "H: the App log says why", s); await p.context().close();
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
  try { if (process.argv[2] === "phone") await phone(); else { await Promise.all([left(), right()]); await phone(); } ok(!errs.length, "no page errors", errs); } finally { await b.close(); srv.close(); }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
