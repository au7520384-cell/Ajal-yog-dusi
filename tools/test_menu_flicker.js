#!/usr/bin/env node
// The menus do not flicker when they are pressed:  node tools/test_menu_flicker.js   (B8_ROOT=<repo copy>, TEST_PORT; about a minute)
// The owner (Dec 31, the Android app): "when a menu is pressed the screen flickers" (the season tasks, mini-games, the cue collection's rank). Measured with the browser's own list of what it paints:
//  - an `outline` around a window's panel made the browser paint the WHOLE window layer again whenever anything inside it moved (a bar that fills, a glow): 1038 tiles in the second after the tap, 57 without it.
//    So: no window has an outline, the gold line is its ::before border, at the same place
//  - opening the tasks and the rank window paints few tiles; an open window, the pass and the home screen paint (nearly) nothing while nobody touches anything
//  - behind an open window the menu stands still, and it moves again when the window is closed
//  - closing the tasks with nothing taken does not build the pass behind them again
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +(process.env.TEST_PORT || 8983), W = 933, H = 420;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8mf-")), srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch({ args: ["--enable-gpu-rasterization", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=swiftshader"] }), errs = [];   // (painting by the GPU, as on a phone: tiles of a quarter of the screen's height)
  try {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, locale: "en-US", deviceScaleFactor: 1, serviceWorkers: "block" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message.slice(0, 200)));
    await p.addInitScript(() => { localStorage.setItem("b8_hd", "off"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Alice", tutDone: true, games: 60, wins: 20, lang: "en", genderAsked: true, gender: "m", coins: 50000, cash: 650, gems: 250, country: "UZ" })); });
    await p.goto(`http://localhost:${P}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 90000 }); await sleep(900);
    await p.evaluate(() => { const g = document.getElementById("lsGuest"); if (g) g.click(); }); await sleep(1500);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); try { checkAch(); toastQ.length = 0; } catch (e) {} document.getElementById("toasts").innerHTML = ""; window.toast = () => {};
      const s = passState(); s.pts = 14 * 60 + 47; s.ptsSeen = s.pts; s.ms = [{ i: 9, c: 0 }, { i: 7, c: 0 }, { i: 8, c: 1, done: true, claimed: true }, { i: 4, c: 0 }]; for (let t = 1; t < 15; t++) s.got[t + "f"] = 1; const n = Date.now(); profile.freeT = { wheel: n - 30e3, lucky: n - 22e3, scratch: n - 9e3 }; save(); });
    const c = await ctx.newCDPSession(p); let n = 0; c.on("Tracing.dataCollected", e => { for (const x of e.value) if (x.name === "RasterTask" && x.args.tileData) n++; });
    const tiles = async (act, ms) => { n = 0; await c.send("Tracing.start", { categories: "-*,disabled-by-default-devtools.timeline", transferMode: "ReportEvents" }); if (act) await p.evaluate(act); await sleep(ms); const d = new Promise(r => c.once("Tracing.tracingComplete", r)); await c.send("Tracing.end"); await d; return n; };
    const still = async () => { const a = await tiles(null, 1500); return a <= 12 ? a : Math.min(a, await tiles(null, 1500)); };   // (the last picture of the opening may still be on its way: what is painted all the time is there the second time too)
    const shut = () => p.evaluate(() => { const x = document.querySelector("#modal .mx"); if (x) x.click(); document.getElementById("modal").classList.remove("on"); });
    const moving = () => p.evaluate(() => document.getAnimations().filter(a => a.playState === "running" && a.effect && a.effect.target && a.effect.target.closest("#shade,.screen:not(#modal)")).map(a => a.animationName || "transition"));
    // ---- what a tap paints, and what an open window paints while nobody touches it
    await p.evaluate(() => go("passScr")); await sleep(2200);
    const passIdle = await still(); ok(passIdle <= 12, "the season pass standing still paints next to nothing", passIdle);
    const m1 = await moving(); await p.evaluate(() => { window.__pb = document.querySelector("#passBody").firstElementChild; });
    let t = await tiles(() => document.querySelector("#passMis").click(), 1700), i = await still();
    ok(t <= 260 && await p.evaluate(() => document.getElementById("modal").classList.contains("on")), "the season tasks: the tap paints few tiles (1038 before)", t); ok(i <= 12, "and the open window paints next to nothing", i);
    const mv = await moving(); ok(mv.length === 0, "behind the open window the menu stands still", mv);
    await shut(); await sleep(500); ok(await p.evaluate(() => window.__pb.isConnected), "closed with nothing taken: the pass behind it is not built again"); const m2 = await moving(); ok(m1.length === 0 || m2.length > 0, "closed: the menu moves again", { before: m1.length, after: m2.length });
    await p.evaluate(() => go("shop")); await sleep(2200);
    t = await tiles(() => document.querySelector("#cpBtn").click(), 1700); i = await still();
    ok(t <= 200, "the cue collection's rank: the tap paints few tiles (306 before)", t); ok(i <= 12, "and the open window paints next to nothing", i); await shut();
    await p.evaluate(() => go("mini")); await sleep(2500); i = await still(); ok(i <= 30, "the mini-games standing still paint next to nothing", i);
    // ---- the line of the windows
    const F = { plain: () => openModal({ icon: "🎁", title: "Test", text: "text", buttons: [{ label: "OK", cls: "green", fn: () => {} }] }), tasks: () => { go("passScr"); passMissionsModal(); }, rank: () => { go("shop"); collectionTrack(); }, vip: () => vipGallery(), limited: () => { go("home"); limitedCue(); } };
    for (const [k, f] of Object.entries(F)) {
      await p.evaluate(() => document.getElementById("modal").classList.remove("on")); await p.evaluate(f); await sleep(700);
      const q = await p.evaluate(() => { const e = document.querySelector("#modal.on .panel"); if (!e) return null; const s = getComputedStyle(e), b = getComputedStyle(e, "::before"); return { h: !!e.querySelector(".hwin"), out: s.outlineStyle, line: b.display !== "none" && b.borderTopStyle === "solid" && parseFloat(b.borderTopWidth) >= 1, bw: parseFloat(s.borderTopWidth), top: parseFloat(b.top) }; });
      ok(q && q.out === "none" && (q.h || (q.line && Math.abs(q.bw + q.top - 7) <= 2.5)), k + ": no outline; the gold line is there, about 7 px inside the frame's edge", q);
    }
    await p.evaluate(() => document.getElementById("modal").classList.remove("on"));
    ok(errs.length === 0, "no page error", errs);
  } catch (e) { fail++; console.log("FAIL: the test stopped:", String(e && e.stack || e).slice(0, 600)); }
  await b.close(); srv.kill(); await sleep(200); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) {}
  console.log(`menus do not flicker: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
