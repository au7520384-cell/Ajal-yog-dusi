#!/usr/bin/env node
// The world chat's ticker on the home screen (the owner, Dec 19, with a Mobile Legends screenshot: "in ML you see who is writing in the world chat, it changes whenever somebody writes;
// in ours you don't"):   node tools/test_world_ticker.js   (SHOT=dir saves pictures; B8_ROOT=<repo copy>)
// Real server + real Chromium phones:
//  - an empty room: no ticker; somebody writes: the newest line (flag, name, text) shows next to the 🌐 key within a few seconds, on a phone that never opened the room
//  - every new line replaces it (it slides in, the 🌐 key flashes); a sticker shows as the sticker; a blocked player's lines are skipped
//  - it fits the home screen (inside the screen, not over the 🌐 key or the goal bar) on two phone sizes; a tap opens the room
//  - the phone asks the server only while the home screen is in front, about every 4 s (never while the room's window is open or another screen is shown)
//  - an OLD server (without ?tick=1) works too
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), SHOT = process.env.SHOT || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8wt-")), P = +process.env.TEST_PORT || 8786, base = `http://localhost:${P}`, errs = [];
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch();
  const mk = async (name, cc, vp = [915, 412], oldServer = false) => {
    const ctx = await b.newContext({ viewport: { width: vp[0], height: vp[1] }, hasTouch: true, isMobile: true, locale: "en-US", deviceScaleFactor: SHOT ? 2 : 1, serviceWorkers: "block" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 200)));
    p._ticks = []; p.on("request", r => { if (/\/api\/world\?/.test(r.url()) && /tick=1/.test(r.url())) p._ticks.push(Date.now()); });
    await p.route(/flagcdn\.com/, r => r.fulfill({ status: 200, contentType: "image/png", body: PNG }));
    if (oldServer) await p.route(/\/api\/world\?/, r => { const u = r.request().url(); p._old = (p._old | 0) + 1; r.continue({ url: u.replace(/tick=1&?/, "").replace(/[?&]$/, "") }); });   // the server before this change: it never sees ?tick=1
    await p.addInitScript(([n, c]) => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 50000, country: c, countryManual: true })); }, [name, cc]);
    await p.goto(base + "/", { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(800);
    const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(500);
    await clear(p); await p.evaluate(() => Net.sync()).catch(() => {}); await sleep(300);
    return p;
  };
  const clear = async p => { for (let i = 0; i < 6; i++) { const c = await p.$("#hClose"); if (c && await c.isVisible()) await c.click().catch(() => {}); await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); try { checkAch(); } catch (e) {} }); await sleep(250); } };
  const until = async (fn, to = 12000, step = 250) => { const t0 = Date.now(); while (Date.now() - t0 < to) { const v = await fn(); if (v) return v; await sleep(step); } return null; };
  const tick = p => p.evaluate(() => { const el = document.getElementById("hWTick"), r = el.getBoundingClientRect(), ls = [...el.querySelectorAll(".tkl:not(.out)")], l = ls[ls.length - 1];
    return { on: el.classList.contains("on") && getComputedStyle(el).display !== "none", n: ls.length, id: l ? +l.dataset.id : 0, name: l ? (l.querySelector(".tkh b") || {}).textContent : "", text: l ? (l.querySelector(".tkx") || {}).textContent : "",
      flag: l ? ((l.querySelector(".tkh img.flag") || {}).src || "").replace(/.*\//, "") : "", stk: !!(l && l.querySelector(".tkx img.stkimg")), box: [r.left, r.top, r.right, r.bottom].map(Math.round) }; });
  const say = (p, body) => p.evaluate(bd => Net.api("/api/world/send", bd).then(r => r.msg ? r.msg.id : 0, e => "ERR " + e.message), body);
  const shot = (p, n) => SHOT ? p.screenshot({ path: path.join(SHOT, n + ".png") }) : 0;
  try {
    const A = await mk("Alpha", "UZ"), B = await mk("Beta", "TR"), C = await mk("Gamma", "JP");
    // ---- an empty room: nothing to show
    await sleep(5000);
    ok(!(await tick(A)).on, "an empty room: no ticker on the home screen", await tick(A));
    // ---- somebody writes: it shows on another phone that never opened the room
    const id1 = await say(B, { text: "hello from Beta" });
    const t1 = await until(async () => { const t = await tick(A); return t.on && t.id === id1 ? t : null; }, 9000);
    ok(t1 && t1.name === "Beta" && t1.text === "hello from Beta" && t1.flag === "tr.png", "Beta writes: Alpha's home screen shows the line with Beta's flag and name within a few seconds", t1 || await tick(A));
    ok(await A.evaluate(() => !document.getElementById("wChat").classList.contains("on")), "...without Alpha opening the world chat");
    await shot(A, "ticker_1");
    // ---- the layout: inside the screen, right of the 🌐 key, left of the goal bar, readable
    const lay = await A.evaluate(() => { const R = id => { const e = document.getElementById(id); if (!e || getComputedStyle(e).display === "none") return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
      const x = document.querySelector("#hWTick .tkl:not(.out) .tkx"), h = document.querySelector("#hWTick .tkl:not(.out) .tkh b");
      return { vp: [innerWidth, innerHeight], t: R("hWTick"), w: R("hWorld"), g: R("hGoal"), fx: x ? parseFloat(getComputedStyle(x).fontSize) * document.getElementById("hstage").getBoundingClientRect().height / 707 : 0,
        xr: x ? x.getBoundingClientRect().right : 0, hit: (() => { const r = document.getElementById("hWTick").getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && e.closest("#hWTick")); })() }; });
    ok(lay.t && lay.t[0] >= 0 && lay.t[1] >= 0 && lay.t[2] <= lay.vp[0] && lay.t[3] <= lay.vp[1], "the ticker is inside the screen", lay);
    ok(lay.t && lay.w && lay.t[0] >= lay.w[2] && lay.t[1] < lay.w[3] && lay.t[3] > lay.w[1], "it sits right of the 🌐 key, on its row (not over it)", lay);
    ok(!lay.g || lay.t[2] <= lay.g[0], "it does not run into the goal bar", lay);
    ok(lay.hit, "nothing covers it (it can be tapped)", lay);
    ok(lay.fx >= 11, "the text is big enough to read on a phone (>= 11 px)", lay);
    ok(lay.xr <= lay.t[2] + 1, "the text stays inside the ticker (a long line ends with …)", lay);
    // ---- every new line replaces it; the 🌐 key flashes
    const id2 = await say(C, { text: "a very long line from Gamma that does not fit into the small ticker at all, really" });
    const t2 = await until(async () => { const t = await tick(A); return t.id === id2 ? t : null; }, 9000);
    ok(t2 && t2.name === "Gamma" && t2.flag === "jp.png" && /^a very long line/.test(t2.text), "Gamma writes: the ticker changes to Gamma's line (Japan's flag)", t2 || await tick(A));
    ok(await A.evaluate(() => document.getElementById("hWorld").classList.contains("ping")), "the 🌐 key flashes when a new line comes");
    await sleep(600); ok((await A.evaluate(() => document.querySelectorAll("#hWTick .tkl").length)) === 1, "after the slide only the new line is left in the ticker");
    const lay2 = await A.evaluate(() => { const t = document.getElementById("hWTick").getBoundingClientRect(), x = document.querySelector("#hWTick .tkx"); return { tr: t.right, xr: x.getBoundingClientRect().right, ov: getComputedStyle(x).textOverflow }; });
    ok(lay2.xr <= lay2.tr + 1 && lay2.ov === "ellipsis", "a long line is cut with … inside the ticker", lay2);
    await shot(A, "ticker_long");
    // ---- a sticker
    const id3 = await say(B, { stk: "🏆" });
    const t3 = await until(async () => { const t = await tick(A); return t.id === id3 ? t : null; }, 9000);
    ok(t3 && t3.name === "Beta" && (t3.stk || t3.text === "🏆"), "a sticker shows as the sticker", t3 || await tick(A));
    // ---- Beta's own phone shows his own line too (the newest line of the room, like ML)
    ok(await until(async () => (await tick(B)).id === id3, 9000), "the writer's own home screen shows the newest line too", await tick(B));
    // ---- block: Alpha blocks Beta in the room; Beta's lines leave the ticker (Gamma's shows)
    await A.evaluate(() => document.getElementById("hWTick").click()); await sleep(1200);
    ok(await A.evaluate(() => document.getElementById("wChat").classList.contains("on")), "a tap on the ticker opens the world chat");
    const n0 = A._ticks.length; await sleep(9000);
    ok(A._ticks.length === n0, "while the room's window is open the ticker does not ask the server (the window asks)", { before: n0, after: A._ticks.length });
    await A.evaluate(() => { const r = [...document.querySelectorAll("#wChatLog .wcm")].find(x => /Beta/.test(x.textContent) && !x.classList.contains("me")); r.querySelector(".wch").click(); }); await sleep(500);
    await A.evaluate(() => { const bt = [...document.querySelectorAll("#modal button")].find(x => /Block/.test(x.textContent)); bt.click(); }); await sleep(500);
    await A.evaluate(() => WorldChat.close()); await sleep(600);
    const t4 = await tick(A);
    ok(t4.on && t4.id === id2 && t4.name === "Gamma", "Alpha blocked Beta: the ticker skips Beta's lines and shows the newest other one (Gamma's)", t4);
    const id5 = await say(B, { text: "Beta again" }); await sleep(6000);
    ok((await tick(A)).id === id2, "a new line of the blocked player does not show", await tick(A));
    ok((await tick(C)).id === id5, "...while Gamma (who did not block him) sees it", await tick(C));
    // ---- how often it asks: about every 4 s on the home screen, never on another screen
    let k0 = C._ticks.length; await sleep(12500); const per = C._ticks.length - k0;
    ok(per >= 2 && per <= 4, "on the home screen the ticker asks about every 4 s (2-4 times in 12.5 s)", per);
    await C.evaluate(() => go("shop")); await sleep(500); k0 = C._ticks.length; await sleep(9000);
    ok(C._ticks.length === k0, "on another screen (the shop) it does not ask the server", C._ticks.length - k0);
    await C.evaluate(() => go("home")); await sleep(500); k0 = C._ticks.length; await sleep(5000);
    ok(C._ticks.length > k0, "back on the home screen it asks again", C._ticks.length - k0);
    await C.evaluate(() => openModal({ icon: "", title: "x", text: "", buttons: [{ label: "OK", cls: "gray", fn: () => {} }] })); await sleep(500); k0 = C._ticks.length; await sleep(9000);
    ok(C._ticks.length === k0, "a window over the home screen (the 🌐 key covered): it does not ask", C._ticks.length - k0);
    await C.evaluate(() => document.getElementById("modal").classList.remove("on"));
    // ---- the server's short answer
    const sr = await C.evaluate(() => Net.api("/api/world?tick=1"));
    ok(Array.isArray(sr.msgs) && sr.msgs.length <= 10 && sr.last >= id5 && sr.from >= 1 && !("lobbies" in sr), "the server's ?tick=1 answer: the newest lines, no lobby list", Object.keys(sr));
    // ---- an OLD server (it ignores ?tick=1) and a small phone
    const D = await mk("Delta", "RU", [740, 360], true);
    const t6 = await until(async () => { const t = await tick(D); return t.on && t.id === id5 ? t : null; }, 9000);
    ok(t6 && t6.name === "Beta" && D._old > 0, "with an old server (no ?tick=1) the ticker still shows the newest line", { t: t6 || await tick(D), old: D._old });
    const id7 = await say(C, { text: "new line for Delta" });
    ok(await until(async () => (await tick(D)).id === id7, 9000), "...and follows new lines", await tick(D));
    const lay3 = await D.evaluate(() => { const r = id => { const e = document.getElementById(id); if (!e || getComputedStyle(e).display === "none") return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }; return { vp: [innerWidth, innerHeight], t: r("hWTick"), w: r("hWorld"), g: r("hGoal") }; });
    ok(lay3.t && lay3.t[0] >= lay3.w[2] && lay3.t[2] <= lay3.vp[0] && lay3.t[3] <= lay3.vp[1] && (!lay3.g || lay3.t[2] <= lay3.g[0]), "a small phone (740x360): it fits the same way", lay3);
    await shot(D, "ticker_small");
    ok(errs.length === 0, "no page errors", errs.slice(0, 4));
  } finally { await b.close(); srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
