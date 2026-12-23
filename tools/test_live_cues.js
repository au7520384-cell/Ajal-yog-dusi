#!/usr/bin/env node
// The living premium and VIP cues (module CLV of index.html):  node tools/test_live_cues.js   (B8_ROOT=<repo copy>; about 1 minute, two pages at a time)
// The owner (Dec 23): "do it to all of them: things flying in front of the cue like the vampire's bats, the lion itself moving inside the cue, each one its own".
//  A) no real GPU (this computer without ?vfx=1): the still pictures and the old sparks, not one tick;  B) the data: every premium / VIP picture cue has its own animation;
//  C) the shop: alive in sight only, still while scrolling, the living cue lies over the one in the owner's card pictures;  D) the table: the cue, the power bar, the pull, the hit, the opponent's cue;
//  E) "Watch", the VIP window;  F) Low graphics, the guard, a lost GPU: the still pictures are back;  G) the page turned;  H) the cost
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
    p.on("console", m => { if (m.type() === "error" && /^cue/.test(m.text())) errs.push(q + " " + m.text().slice(0, 250)); });
    await p.addInitScript(() => { window.__WZ_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 60, lang: "en", coins: 100000, genderAsked: true, avatar: 338, avPicked: true, country: "UZ" })); });
    if (before) await p.addInitScript(before);
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort()); await p.goto(`http://localhost:${port}/index.html${q}`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(2600);   // (the offer of the home screen has come up)
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); window.toast = () => {}; document.getElementById("modal").classList.remove("on"); });
    return p; };
  const shop = p => p.evaluate(() => { go("shop"); buildShop("cues"); });
  const until = async (p, f, a, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, a)) return true; await sleep(150); } return false; };
  const st = p => p.evaluate(() => ({ st: CLV.st, lv: CLV.lv, err: CLV.err, s: CLV.stat.s, list: CLV.list, keys: [...CLV.SL.values()].map(s => [s.key, s.id]) }));
  const match = (p, mine, his) => p.evaluate(([a, c]) => { document.getElementById("modal").classList.remove("on"); profile.cues.push(a); profile.cue = a; startMatch("ai", CITIES[0], { name: "Jasur", avatar: 300, frame: 0, level: 20, isAI: true, color: "#d33", cue: c }, null, 1); game.ballInHand = false; }, [mine, his]);
  // what the page's thread really does: spawnFx = the old sparks
  const spy = p => p.evaluate(() => { window.__sp = 0; const o = spawnFx; spawnFx = function () { window.__sp++; return o.apply(this, arguments); }; });

  const one = async () => {
    // A)
    const p = await open(915, 412, ""); await shop(p); await sleep(1500); await until(p, () => CLV.st < 0); const s = await st(p);
    ok(s.st === -1 && s.s === 0 && s.keys.length === 0 && await p.evaluate(() => !document.querySelector(".pclv")), "without a real GPU nothing runs: the still pictures", s);
    await spy(p); await match(p, "vip_z4", "vh_0"); await sleep(900); const a = await p.evaluate(async () => { window.__sp = 0; doShoot(.6); await new Promise(r => setTimeout(r, 300)); return { sp: window.__sp, s: CLV.stat.s, hi: CLV.HI.length }; });
    ok(a.sp > 0 && a.s === 0 && a.hi === 0, "and the hit has its old sparks", a);
    // B)
    const d = await p.evaluate(() => { const D = CLV.D, F = CLV.F, ids = Object.keys(D), bad = [], own = new Map(), hx = v => /^#[0-9a-f]{6}$/i.test(v);
      const SPEC = new Set(["ember", "arc", "firefly", "wave", "link"]);
      for (const id of ids) { const c = CUES.find(z => z.id === id), x = D[id]; if (!c) { bad.push([id, "no such cue"]); continue; } if (!c.art) bad.push([id, "not a picture cue"]);
        if (!hx(x.g) || !hx(x.l)) bad.push([id, "colour"]); if (!x.f || !x.f.length) bad.push([id, "nothing flies round it"]);
        for (const f of x.f || []) { if (!F[f[0]] && !SPEC.has(f[0])) bad.push([id, "unknown creature", f[0]]); if (f[4] && f[4] !== "rainbow" && !hx(f[4])) bad.push([id, "creature's colour", f[4]]); if (!(f[2] >= 1 && f[2] <= 26) || (!SPEC.has(f[0]) && !(f[3] >= 4 && f[3] <= 90)))   // (the sparks have their own size)
            bad.push([id, "creature's number / size", f]); }
        if ((x.w || []).length > 6) bad.push([id, "moving parts", x.w.length]); if ((x.e || []).length > 9) bad.push([id, "eyes", x.e.length]); if ((x.o || []).length > 4) bad.push([id, "orbs"]); if (!(x.b >= 0 && x.b <= 4)) bad.push([id, "hit", x.b]);
        for (const w of x.w || []) if (!w.slice(1).every(v => typeof v === "number" && isFinite(v)) || !(w[1] > -110 && w[1] < 2430)) bad.push([id, "a moving part", w]);
        const { d, _s, ...k } = x, key = JSON.stringify(k); if (own.has(key)) bad.push([id, "the same as", own.get(key)]); own.set(key, id); }
      const pic = CUES.filter(c => c.cat === "vip" || c.cat === "premium" || c.lux || (c.cat === "standard" && c.usd)); return { n: ids.length, vip: ids.filter(i => /^v/.test(i)).length, missVip: pic.filter(c => c.cat === "vip" && !D[c.id]).map(c => c.id), missLux: pic.filter(c => c.cat !== "vip" && !D[c.id]).map(c => c.id), alive: ids.filter(i => (D[i].w || []).length || (D[i].e || []).length || (D[i].o || []).length || (D[i].a || []).some(v => v > 0)).length, bad }; });
    ok(d.n === 136 && d.vip === 82 && !d.missVip.length && !d.missLux.length && !d.bad.length && d.alive === 136, "all 136 premium and VIP picture cues have their own animation, and its data is sound", d);
    const gd = await p.evaluate(() => { const m = document.documentElement.innerHTML.match(/const CLV = [\s\S]*?\n\}\)\(\);/); return !m || /localStorage|sessionStorage/.test(m[0]); }); ok(!gd, "the guard's note goes through the game's store (Playgama allows no localStorage)");
    await p.context().close();
    // G) the page turned
    const t = await open(412, 915, "?vfx=1"); await shop(t); ok(await until(t, () => CLV.st === 2 && CLV.stat.s > 20 && document.querySelectorAll(".pclv").length === 13), "the turned page: the cues of the shop come alive", await st(t));
    const g = await t.evaluate(() => Math.max(...[...document.querySelectorAll(".pclv")].flatMap(c => { const h = c.parentNode, i = h.querySelector("img") || h; return [c.offsetLeft - (i === h ? 0 : i.offsetLeft), c.offsetTop - (i === h ? 0 : i.offsetTop), c.offsetWidth - i.clientWidth, c.offsetHeight - i.clientHeight].map(Math.abs); })));
    ok(g <= 1.6, "the living cue's canvas lies over the card's picture (px off)", g); await t.context().close();
    // H) the cost of the page's own thread: the same work with a GPU that answers at once
    const q = await open(915, 412, "?vfx=1", () => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, a) { if (k !== "webgl") return o.call(this, k, a); o.call(this, "2d"); const f = {}; return new Proxy({}, { get: (t, n) => n === "isContextLost" ? () => false : n === "getExtension" ? () => null : /^get|^create/.test(String(n)) ? () => ({}) : /^[A-Z_0-9]+$/.test(String(n)) ? 1 : (f[n] = f[n] || (() => {})) }); }; });
    await match(q, "vip_z4", "vh_0"); await until(q, () => CLV.SL.has("t")); await sleep(1500); const m = await q.evaluate(async () => { const a = { ...CLV.stat }; await new Promise(r => setTimeout(r, 4000)); const b = CLV.stat; return { perPicture: +((b.ms - a.ms) / (b.s - a.s)).toFixed(2), perSec: (b.s - a.s) / 4 }; });
    console.log("  cost of the page's thread at the table:", JSON.stringify(m), "= " + (m.perPicture * m.perSec / 10).toFixed(1) + " % of the time"); ok(m.perSec > 5 && m.perPicture < 6, "a living cue at the table is cheap (ms a picture)", m); await q.context().close();
  };
  const two = async () => {
    // C)
    const p = await open(915, 412, "?vfx=1"); await shop(p); ok(await until(p, () => CLV.st === 2 && CLV.stat.s > 30), "the shop: the cues come alive", await st(p));
    const c = await p.evaluate(() => ({ cards: document.querySelectorAll(".pclv").length, sl: CLV.SL.size })); ok(c.cards === 13 && c.sl <= 10, "the 13 cues with the owner's card pictures are alive in their cards; at most 10 pictures are kept", c);
    const mv = await p.evaluate(async () => { const e = document.querySelector(".pclv"); e.scrollIntoView({ block: "center" }); const w = ms => new Promise(r => setTimeout(r, ms)), l = [...document.querySelectorAll(".pclv")].filter(c => { const r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }), grab = c => c.getContext("2d").getImageData(0, 0, c.width, c.height).data; await w(700); CLV.hold = 1; await w(1500); const a = l.map(grab); CLV.hold = 2.2; await w(1500); const b = l.map(grab); CLV.hold = null;
      return l.map((_, k) => { let ink = 0, diff = 0, n = 0; for (let i = 0; i < a[k].length; i += 16) { n++; if (a[k][i + 3] > 60) ink++; if (Math.abs(a[k][i] - b[k][i]) + Math.abs(a[k][i + 1] - b[k][i + 1]) + Math.abs(a[k][i + 2] - b[k][i + 2]) > 30) diff++; } return [+(ink / n).toFixed(2), +(diff / n).toFixed(3)]; }); });
    ok(mv.length >= 1 && mv.every(m => m[0] > .15 && m[0] < .95 && m[1] > .01), "they are painted and they move [painted share, changed share]", mv);
    const sc = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); await w(900); let e = document.querySelector(".pclv"); while (e && !(e.scrollHeight > e.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; const y = e.scrollTop; e.scrollTop = y + 2; await w(50); const a = CLV.stat.s; for (let i = 0; i < 12; i++) { e.scrollTop = y + (i & 1 ? 2 : 4); await w(40); } const n = CLV.stat.s - a; await w(500); return { n, after: CLV.stat.s - a }; }); ok(sc.n === 0 && sc.after > 0, "nothing is painted while the list is being scrolled, then it goes on", sc);
    await p.evaluate(() => go("home")); await sleep(900); await p.evaluate(() => document.getElementById("modal").classList.remove("on")); await sleep(700); const h0 = await st(p); await sleep(1200); const h1 = await st(p); ok(h1.s === h0.s, "no cue in sight (a closed window's one, too): not one picture", [h0.s, h1.s]);
    // D)
    await spy(p); await match(p, "vip_z4", "vh_0"); ok(await until(p, () => CLV.SL.has("t") && CLV.SL.get("t").id === "vip_z4" && CLV.SL.has("b") | 1), "the table: my cue is alive", await st(p));
    const pr = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), o = CLV.draw, seen = []; CLV.draw = function (g, L, cd, wm, x) { const r = o(g, L, cd, wm, x); seen.push([x.s || "t", cd.id, r, +(x.q || 0).toFixed(1)]); return r; }; await w(400); const rest = seen.splice(0); input.power = .8; await w(400); const pull = seen.splice(0); input.power = 0; game.cur = 1; await w(500); const his = seen.splice(0); game.cur = 0; await w(200); CLV.draw = o; const u = l => [...new Set(l.map(String))]; return { rest: u(rest), pull: u(pull), his: u(his) }; });
    ok(pr.rest.includes("t,vip_z4,true,0") && pr.rest.some(x => /^b,vip_z4,true/.test(x)), "the cue on the table and the one in the power bar are the living ones", pr.rest); ok(pr.pull.some(x => /^t,vip_z4,true,0\.[1-9]/.test(x)), "pulled back, the cue knows how far (the power gathers at its tip)", pr.pull); ok(pr.his.includes("t,vh_0,true,0") && pr.his.some(x => /^b,vip_z4,true/.test(x)), "the opponent's cue is alive as well, my own stays in the bar", pr.his);
    const hit = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); window.__sp = 0; game.ballInHand = false; doShoot(.7); await w(60); const a = { hi: CLV.HI.length, sp: window.__sp, to: CLV.HI[0] && CLV.HI[0].to }; await w(200); const bar = CLV.stat.s; await w(1500); return { ...a, left: CLV.HI.length }; });
    ok(hit.hi === 1 && hit.sp === 0 && hit.to === 0 && hit.left === 0, "the hit: the cue's own burst in place of the old sparks, gone in a second and a half", hit);
    await until(p, () => !game.moving, null, 25000);
    // E)
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); try { game = null; } catch (e) {} mode = "menu"; go("shop"); buildShop("cues"); openModal({ title: "x", extra: `<canvas class="tpcv cuepv" width="620" height="200"></canvas>`, buttons: [{ label: "OK", cls: "green", fn: () => {} }] }); previewCue(CUES.find(c => c.id === "vh_14"), document.querySelector("#modal .cuepv")); }); ok(await until(p, () => CLV.SL.has("p") && CLV.SL.get("p").id === "vh_14"), "Watch: the cue is alive", await st(p));
    ok(await until(p, () => CLV.HI.some(h => h.to === 1), null, 9000), "Watch: it hits the ball, too", await st(p)); const wc = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), o = CLV.draw; let n = 0; CLV.draw = function (g, L, cd, wm, x) { if (x.s === "p") n++; return o(g, L, cd, wm, x); }; await w(600); const a = n; document.getElementById("modal").classList.remove("on"); await w(500); n = 0; await w(700); CLV.draw = o; return { open: a, closed: n }; }); ok(wc.open > 0 && wc.closed === 0, "Watch closed: it is not painted any more", wc);
    await p.evaluate(() => vipOffers("sport")); ok(await until(p, () => { const s = CLV.SL.get("v"); return !!s && performance.now() - s.at < 400; }), "the VIP window: its cue is alive", await st(p)); await p.evaluate(() => document.getElementById("modal").classList.remove("on"));
    // F)
    await match(p, "ajdar", "vh_0"); await until(p, () => CLV.SL.has("t") && CLV.SL.get("t").id === "ajdar"); const run = async () => { const a = (await st(p)).s; await sleep(700); return (await st(p)).s - a; };
    ok(await run() > 3, "a premium cue at the table is alive"); await p.evaluate(() => { profile.set = profile.set || {}; window.__g = profile.set.gfx; profile.set.gfx = "low"; }); await sleep(200); ok(await run() === 0, "Settings: Low graphics -> the still picture"); await p.evaluate(() => { profile.set.gfx = window.__g; }); await sleep(300); ok(await run() > 3, "back to normal: alive again");
    await p.evaluate(() => { CLV.lv = 2; }); await sleep(200); ok(await run() === 0, "the guard's last step (the phone got slower): the still picture"); await p.evaluate(() => { CLV.lv = 0; }); await sleep(400);
    const lost = await p.evaluate(async () => { const g = CLV.gl; if (!g) return "no gl"; const x = g.getExtension("WEBGL_lose_context"); if (!x) return "no ext"; const told = new Promise(r => { g.canvas.addEventListener("webglcontextlost", () => r(true)); setTimeout(() => r(false), 3000); }); x.loseContext(); if (!(await told)) return "no event"; return { sl: CLV.SL.size, tx: CLV.TX.size, st: CLV.st }; });
    ok(lost && lost.sl === 0 && lost.tx === 0 && lost.st !== 2, "the phone takes the GPU away: nothing of the old pictures is kept, the still cue is drawn", lost); ok(await until(p, () => CLV.st === 2 && CLV.SL.has("t")), "and the cue comes alive again by itself", await st(p)); ok(await run() > 3, "it goes on"); await p.context().close();
  };
  await Promise.all([one(), two()]);
  ok(errs.length === 0, "no page errors", errs.slice(0, 5)); await b.close(); srv.close(); console.log(`live cues: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log("FAIL: crashed", e.message.slice(0, 700)); process.exit(1); });
