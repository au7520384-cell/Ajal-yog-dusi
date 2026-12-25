#!/usr/bin/env node
// A window that only waits must cost the phone (nearly) nothing:  node tools/test_quiet_windows.js   (B8_ROOT=<repo copy>; PART=rooms | mafia: only that half; about a minute)
// The owner (Dec 24, the Android app): in checkers, chess, Mafia, hockey and Ludo the online window (invite, world chat, "looking for an opponent") flickers when it stands open for a while; the Mafia screen loses its cards and keys.
//  - the menu behind a room's window is a still picture: nothing in it moves, no layer of its rays; it moves again when the window is closed
//  - a second of the search clock paints the clock, not the window
//  - under every full screen of a game (html.bgm) the menu is hidden
//  - Mafia: nothing on the screen repaints in every frame, the scene that is not on show holds no memory, a vote does not make the avatars again, and the whole screen stays under 15 screens of picture memory
// The numbers are the browser's own list of layers (CDP LayerTree) at the size of the owner's phone (933 x 420, 3 pixels per CSS pixel: one screen = 13.5 MB).
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), PART = process.env.PART || "", W = 933, H = 420;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
const until = async (fn, to = 15000, step = 100) => { const t0 = Date.now(); while (Date.now() - t0 < to) { if (await fn()) return true; await sleep(step); } return false; };
const layers = async p => {   // the layers that hold a picture: how many, how many screens of memory together, which of them are bigger than a quarter of the screen
  const c = await p.context().newCDPSession(p); let last = null; c.on("LayerTree.layerTreeDidChange", e => { if (e.layers) last = e.layers; }); await c.send("LayerTree.enable"); await sleep(700);
  const L = (last || []).filter(l => l.drawsContent), scr = l => l.width * l.height / (W * H); await c.detach();
  return { n: L.length, screens: +L.reduce((s, l) => s + scr(l), 0).toFixed(1), big: L.filter(l => scr(l) > .25).map(l => `${Math.round(l.width)}x${Math.round(l.height)}`) }; };
const painted = async (p, ms) => {   // what is painted while nobody touches anything: the raster tasks of the browser: in the clock (small layers), in the window itself, in anything behind it
  const c = await p.context().newCDPSession(p), node = {}, size = {}, ev = []; c.on("LayerTree.layerTreeDidChange", e => { for (const l of e.layers || []) { size[l.layerId] = l.width * l.height / (W * H); node[l.layerId] = l.backendNodeId; } }); c.on("Tracing.dataCollected", e => { for (const x of e.value) if (x.name === "RasterTask" && x.args && x.args.tileData) ev.push(String(x.args.tileData.layerId)); });
  await c.send("DOM.enable"); await c.send("DOM.getDocument", { depth: 0 }); await c.send("LayerTree.enable"); await sleep(400); await c.send("Tracing.start", { categories: "-*,disabled-by-default-devtools.timeline", transferMode: "ReportEvents" }); await sleep(ms); const done = new Promise(r => c.once("Tracing.tracingComplete", r)); await c.send("Tracing.end"); await done;
  const o = { clock: 0, window: 0, behind: [] }; for (const id of ev) { if (size[id] !== undefined && size[id] < .02) { o.clock++; continue; } let who = "?"; try { const q = (await c.send("DOM.resolveNode", { backendNodeId: node[id] })).object; who = (await c.send("Runtime.callFunctionOn", { objectId: q.objectId, returnByValue: true, functionDeclaration: "function () { const e = this.nodeType === 1 ? this : this.parentElement; return e && e.closest('#brRoom') ? 'in the window: ' + e.className : (e && (e.id || e.className)) || this.nodeName; }" })).result.value; } catch (e) {} if (/^in the window/.test(who)) { o.window++; o.who = who; } else o.behind.push(who); } o.behind = [...new Set(o.behind)]; await c.detach(); return o; };
const heavy = p => p.evaluate(() => { const free = new Set(["transform", "opacity", "scale", "translate", "rotate", "filter", "offset", "computedOffset", "easing", "composite"]), o = []; for (const a of document.getAnimations()) { if (a.playState !== "running" || !a.effect || (a.effect.getComputedTiming().iterations < 9 && !(a instanceof CSSTransition))) continue; for (const k of a.effect.getKeyframes()) for (const q of Object.keys(k)) if (!free.has(q)) o.push((a.animationName || "transition") + ":" + q); } return [...new Set(o)]; });   // animations that go on for ever (or start again all the time) and move something the compositor cannot move alone
const behind = p => p.evaluate(() => document.getAnimations().filter(a => a.playState === "running" && a.effect && a.effect.target && a.effect.target.closest("#shade,#nav,.screen:not(#modal)")).map(a => a.animationName || "transition"));
const start = async (port, env) => { const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8qw-")), srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(port), DATA_DIR: tmp, ...env }, stdio: "ignore" }); await sleep(2500); return { srv, tmp }; };
const page = async (b, port, errs) => {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, locale: "en-US", deviceScaleFactor: 1 }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message.slice(0, 240)));
  await p.addInitScript(() => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Alice", tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 50000, country: "UZ" })); });
  await p.goto(`http://localhost:${port}/`, { waitUntil: "commit" });
  await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 90000 }); await sleep(700);
  const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(400);
  await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); try { checkAch(); } catch (e) {} window.toast = () => {}; return Net.ensure().then(() => Net.connect()); }); await sleep(900);
  await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); toMenu("mini"); }); await sleep(900); return p; };

async function rooms(b) {
  const { srv, tmp } = await start(8871, {}), errs = [];
  try {
    const p = await page(b, 8871, errs); await until(() => p.evaluate(() => !document.querySelector(".toast")), 12000); const menu = await layers(p);   // (a passing message of the start, such as a new medal, has layers of its own: the portal packages show it here)
    ok((await behind(p)).length > 5, "the menu itself moves as always (rays, sparks, dots)", await behind(p));
    for (const g of ["shashka", "magic", "mafia", "hockey", "ludo"]) {
      await p.evaluate(g => shRoomOpen(g), g); await until(() => p.evaluate(() => !!document.querySelector('#brRoom [data-a="create"]')));
      await p.evaluate(() => document.querySelector('#brRoom [data-a="create"]').click()); await until(() => p.evaluate(() => !!BR.R));
      await sleep(300); await p.evaluate(() => { const k = document.querySelector('#brRoom [data-a="start"]'); if (k && !document.querySelector("#brRoom .br-st")) k.click(); }); ok(await until(() => p.evaluate(() => !!document.querySelector("#brRoom .br-st")), 9000), g + ": the window looks for an opponent (its clock runs)"); await sleep(900);
      const st = await p.evaluate(() => ({ brw: document.documentElement.classList.contains("brw"), bgm: document.documentElement.classList.contains("bgm"), menu: getComputedStyle(document.getElementById("mini")).visibility, shade: getComputedStyle(document.getElementById("shade")).display })), mv = await behind(p), hv = await heavy(p);
      ok(st.brw && !st.bgm && st.menu === "visible" && st.shade !== "none", g + ": the menu stays in sight behind the window", st);
      ok(mv.length === 0, g + ": nothing moves behind the window", mv); ok(hv.length === 0, g + ": no animation of the window repaints it", hv);
      const l = await layers(p); let pt = await painted(p, 2300); if (pt.behind.length) pt = await painted(p, 2300);   // (the last picture of the opening may still be on its way: what is painted every second is there the second time too)
      const secs = await p.evaluate(() => document.querySelector("#brRoom .br-st").textContent);
      ok(l.screens < 11 && !l.big.some(x => +x.split("x")[0] > W * 1.5), g + ": the layers take less than 11 screens, none is much wider than the screen", l);
      ok(/^0:\d\d$/.test(secs) && pt.clock > 0 && !pt.behind.length && pt.window <= 9, g + ": a second of the clock paints the clock (and at most a corner of the window), nothing behind it", { pt, secs });
      const lines = await p.evaluate(() => { const o = [], el = document.querySelector("#brRoom b.br-st"); if (!el) return null; const was = el.textContent; for (const t of ["0:00", "0:11", "0:48", "9:59"]) { (typeof clkPut !== "undefined" ? clkPut : (e, t) => { e.textContent = t; })(el, t); const r = document.createRange(); r.selectNodeContents(el.parentNode); o.push(Math.round(r.getBoundingClientRect().left * 10)); } el.firstChild.data = was; return o; });
      if (lines) ok(new Set(lines).size === 1, g + ": the line with the clock stands still while the digits change", lines);
      await p.evaluate(() => { try { Net.send({ t: "bleave" }); } catch (e) {} brClose(); BR.R = null; document.getElementById("modal").classList.remove("on"); }); await sleep(500);
    }
    const end = await layers(p); ok(!(await p.evaluate(() => document.documentElement.classList.contains("brw"))) && (await behind(p)).length > 5 && end.n === menu.n, "closing the window: the menu moves again, its layers are back", { a: menu.n, b: end.n });
    await p.evaluate(() => { const o = tnEnsure(); o.classList.add("on"); }); await sleep(200); ok((await behind(p)).length === 0, "the 2 vs 2 room's window does the same"); await p.evaluate(() => tnClose()); await sleep(100);
    // under the full screens of the games the menu is hidden (html.bgm)
    for (const [id, f] of [["hkScr", "hkEnsure"], ["ldScr", "ldEnsure"], ["wzScr", "wzEnsure"], ["mfScr", "mfEnsure"], ["shScr", "shEnsure"], ["mcScr", "mcEnsure"]]) {
      const r = await p.evaluate(async ([id, f]) => { const o = (0, eval)(f)(); o.classList.add("on"); await new Promise(r => setTimeout(r, 60)); const v = e => getComputedStyle(document.getElementById(e)), q = { bgm: document.documentElement.classList.contains("bgm"), mini: v("mini").visibility, nav: v("nav").visibility, shade: v("shade").display, table: v("c").visibility, own: v(id).visibility }; o.classList.remove("on"); await new Promise(r => setTimeout(r, 60)); q.after = document.documentElement.classList.contains("bgm") + v("mini").visibility + v("c").visibility; return q; }, [id, f]);
      ok(r.bgm && r.mini === "hidden" && r.nav === "hidden" && r.shade === "none" && r.table === "hidden" && r.own === "visible" && r.after === "falsevisiblevisible", "#" + id + ": the menu is hidden under it and back after it", r);
    }
    ok(errs.length === 0, "no page error (rooms)", errs); await p.context().close();
  } finally { srv.kill(); await sleep(300); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

async function mafia(b) {
  const { srv, tmp } = await start(8872, { MAFIA_SCALE: "0.3" }), errs = [];
  try {
    const p = await page(b, 8872, errs);
    await p.evaluate(() => mfSolo()); ok(await until(() => p.evaluate(() => !!(document.getElementById("mfScr") && MFX.v))), "a Mafia match with the bots begins");
    await p.evaluate(() => { window.__mk = 0; const s = document.getElementById("mfSeats"); new MutationObserver(q => { for (const m of q) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.matches(".mf-p,.avx") || n.querySelector(".avx"))) window.__mk++; }).observe(s, { childList: true, subtree: true }); });
    const seen = {}, t0 = Date.now(); let votes = 0, made = 0;
    while (Date.now() - t0 < 40000 && !(seen.night && seen.vote && votes > 1)) {
      const ph = await p.evaluate(() => (MFX.v || {}).phase); if (ph === "over") break;
      if ((ph === "night" || ph === "vote") && !seen[ph]) {
        await sleep(1650); const s = await p.evaluate(() => { const v = q => getComputedStyle(document.querySelector("#mfScr " + q)).visibility; return { ph: MFX.v.phase, ov: document.getElementById("mfOv").classList.contains("on"), n: v(".mf-bg.n"), d: v(".mf-bg.d"), cls: document.getElementById("mfScr").className }; });
        if (s.ph !== ph) continue; const l = await layers(p), hv = await heavy(p), mv = await behind(p); seen[ph] = 1;
        ok(ph === "night" ? s.n === "visible" && s.d === "hidden" : s.d === "visible" && s.n === "hidden", ph + ": only the scene on show is there", s);
        ok(hv.length === 0, ph + ": nothing repaints the screen in every frame", hv); ok(mv.length === 0, ph + ": nothing moves in the menu under it", mv);
        ok(l.screens < 15, ph + ": the whole screen takes less than 15 screens of memory", l);
      }
      if (ph === "vote") { const r = await p.evaluate(async () => { const v = MFX.v, a = window.__mk, n0 = Object.keys(v.votes || {}).length, el = document.querySelector("#mfSeats .avx"); mfRender(); mfRender(); await new Promise(r => setTimeout(r, 0)); return { made: window.__mk - a, same: el === document.querySelector("#mfSeats .avx"), n: n0 }; }); votes++; made += r.made + (r.same ? 0 : 1); }
      await sleep(120);
    }
    ok(seen.night && seen.vote, "the night and the vote were seen", seen); ok(votes > 1 && made === 0, "drawing the vote again leaves the avatars as they are", { votes, made });
    const bar = await p.evaluate(() => ({ t: document.getElementById("mfBar").style.transform, w: document.getElementById("mfBar").style.width })); ok(/^scaleX\(/.test(bar.t) && !bar.w, "the time bar moves by its transform", bar);
    ok(errs.length === 0, "no page error (Mafia)", errs); await p.context().close();
  } finally { srv.kill(); await sleep(300); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

(async () => {
  const b = await chromium.launch(), b2 = await chromium.launch();   // (a browser each: the list of what is painted is the whole browser's)
  try { await Promise.all([PART !== "mafia" && rooms(b), PART !== "rooms" && mafia(b2)]); } catch (e) { fail++; console.log("FAIL: the test stopped:", String(e && e.stack || e).slice(0, 700)); }
  await b.close(); await b2.close(); console.log(`quiet windows: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
