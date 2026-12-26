#!/usr/bin/env node
// The Royal Lounge card (the last card of "Choose a table") can be played on every screen:  node tools/test_lounge_card.js   (B8_ROOT=<repo copy>, TEST_PORT; ~1 min)
// The owner (Dec 26): "Lounge ni tuzat" - the card has no PLAY key, its four amounts are the keys, and the compact card of the phones hid them (every .crow is hidden there): the card did nothing on a phone.
//  1) on eight screens the four keys are on the card, big enough for a finger, none covered, no amount cut   2) the same in all 16 languages on a phone   3) a real tap on each key starts a match with that amount
//  4) locked (under 100 cups) the lock covers the keys and a tap starts nothing   5) the other city cards did not change: their rows stay hidden on a phone, PLAY is there
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, "..");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8lg-")), P = +process.env.TEST_PORT || 8405, base = `http://localhost:${P}`, errs = [];
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) { if (await fetch(base + "/api/health").then(r => r.ok).catch(() => 0)) break; await sleep(200); }
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, locale: "en-US" });   // (one context: the built page's 3300 files are fetched once)
  const open = async (w, h) => {
    const p = await ctx.newPage(); await p.setViewportSize({ width: w, height: h }); p.on("pageerror", e => errs.push(e.message.slice(0, 160)));
    await p.addInitScript(() => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8guest", "1"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Ann", tutDone: true, games: 30, lang: "en", coins: 9000000, genderAsked: true, gender: "f", country: "UZ" })); });
    await p.goto(base + "/", { waitUntil: "commit" }); await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await p.evaluate(() => { window.__tp = UNLOCK_TP.lng; }); return p;
  };
  const show = (p, unlocked) => p.evaluate(u => { for (const id of ["loginSplash", "achPop"]) { const e = document.getElementById(id); if (e) e.remove(); } $("modal").classList.remove("on"); UNLOCK_TP.lng = u ? 0 : __tp; if (mode !== "menu") toMenu("cities"); else go("cities"); }, unlocked).then(() => p.waitForSelector(".city.lounge", { state: "attached", timeout: 20000 })).then(() => sleep(250));
  const look = p => p.evaluate(() => {
    const c = document.querySelector(".city.lounge"); c.scrollIntoView({ inline: "center", block: "center", behavior: "instant" }); const R = c.getBoundingClientRect(), z = [];
    for (const k of c.querySelectorAll("[data-lng]")) { const r = k.getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(k); const t = rg.getBoundingClientRect(), up = innerHeight > innerWidth, x = r.x + r.width / 2, y = r.y + r.height / 2, el = document.elementFromPoint(x, y);
      z.push({ n: +k.dataset.lng, x, y, w: up ? r.height : r.width, h: up ? r.width : r.height, in: r.left >= R.left - 1 && r.right <= R.right + 1 && r.top >= R.top - 1 && r.bottom <= R.bottom + 1 && x > 0 && y > 0 && x < innerWidth && y < innerHeight, top: !!el && k.contains(el), txt: t.left >= r.left + (up ? 0 : 3) && t.right <= r.right - (up ? 0 : 3) && t.top >= r.top + (up ? 3 : 0) && t.bottom <= r.bottom - (up ? 3 : 0) }); }   // (3 px free on both sides of the amount: "25 000" touched the key's edges)
    return z; });
  const good = z => z.length === 4 && z.every(k => k.w >= 50 && k.h >= 38 && k.in && k.txt), brief = z => z.map(k => [k.n, Math.round(k.w), Math.round(k.h), k.in, k.top, k.txt]);
  try {
    const part = async list => { for (const [w, h] of list) {
      const p = await open(w, h); await show(p, true); const z = await look(p);
      ok(good(z) && z.every(k => k.top), `${w}x${h}: the four amounts are on the card, big enough, nothing over them`, brief(z));
      if (w === 915) {
        const bad = []; for (const l of await p.evaluate(() => Object.keys(LANGS))) { await p.evaluate(l => { profile.lang = l; applyLang(); go("home"); go("cities"); }, l); await p.waitForSelector(".city.lounge", { state: "attached", timeout: 20000 }); await sleep(120); const y = await look(p); if (!good(y)) bad.push([l, brief(y)]); }
        ok(!bad.length, "915x412: the same in every language", bad); await p.evaluate(() => { profile.lang = "en"; applyLang(); });
        const o = await p.evaluate(() => [...document.querySelectorAll(".city:not(.lounge)")].map(c => ({ rows: [...c.querySelectorAll(".crow")].filter(x => x.offsetHeight).length, play: !!(c.querySelector(".cplay") || {}).offsetHeight })));
        ok(o.length > 5 && o.every(x => !x.rows && x.play), "915x412: the city cards are as they were (no extra rows, PLAY is there)", o);
        await p.evaluate(() => { window.__fo = []; findOpponent = c => { __fo.push([c.id, c.fee, c.prize]); return new Promise(() => {}); }; });
        for (const n of [1000, 5000, 25000, 100000]) {
          await show(p, true); const k = (await look(p)).find(x => x.n === n), c0 = await p.evaluate(() => { __fo.length = 0; return profile.coins; }); await p.touchscreen.tap(k.x, k.y);
          await p.waitForFunction(() => __fo.length, null, { timeout: 6000 }).catch(() => {}); const r = await p.evaluate(() => ({ fo: __fo.slice(), coins: profile.coins }));
          ok(r.fo.length === 1 && r.fo[0][0] === "lng" && r.fo[0][1] === n && r.fo[0][2] === 2 * n && c0 - r.coins === n, `a tap on ${n} looks for an opponent: fee ${n}, prize ${2 * n}`, { ...r, c0 });
          await p.evaluate(() => { showScreen("cities"); });
        }
        await show(p, false); const L = await look(p), c0 = await p.evaluate(() => { __fo.length = 0; return profile.coins; }); await p.touchscreen.tap(L[0].x, L[0].y); await sleep(600);
        ok(L.every(k => !k.top) && await p.evaluate(c => !__fo.length && profile.coins === c && /100/.test(document.querySelector(".city.lounge .lock").innerText), c0), "locked: the lock (100 cups) covers the keys, a tap starts nothing and costs nothing", brief(L));
      }
      await p.close();
    } };
    await part([[915, 412], [667, 375], [780, 360], [960, 540], [1280, 800], [412, 915], [1024, 768], [640, 320]]);
    ok(!errs.length, "no page errors", errs.slice(0, 4));
  } finally { await b.close(); srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
