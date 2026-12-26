#!/usr/bin/env node
// The Collection Power track gives no scary frame, and the phone app shows no Y8 key or card:  node tools/test_cp_frames.js   (about 20 s; B8_ROOT=<repo copy>)
// The owner (Dec 26, a picture of step 20): "you added the scary frames to the Collection Power, remove them from there": the 8 scary frames (fs_0..7) are for sale only.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const PAGE = path.join(process.env.B8_ROOT || path.resolve(__dirname, ".."), "index.html"), P = +process.env.TEST_PORT || 8934;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else fail++; console.log(c ? "ok  " : "FAIL", m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 600)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = http.createServer((q, s) => { if (q.url !== "/") { s.writeHead(404); return s.end(); } s.writeHead(200, { "content-type": "text/html; charset=utf-8" }); fs.createReadStream(PAGE).pipe(s); }).listen(P);
  const b = await chromium.launch(), errs = [];
  const open = async native => {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: "ru-RU" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push((native ? "app: " : "web: ") + e.message.slice(0, 200)));
    if (native) await p.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", Plugins: {} }; });
    await p.addInitScript(() => { localStorage.setItem("billiard8v2", JSON.stringify({ name: "Test", tutDone: true, games: 60, lang: "ru", genderAsked: true, gender: "m", coins: 306730 })); });
    await p.goto(`http://localhost:${P}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && typeof collectionTrack === "function" && !document.getElementById("boot"), null, { timeout: 60000 }).catch(() => {}); await sleep(1500);
    await p.evaluate(() => { const g = document.getElementById("lsGuest"); if (g) g.click(); }); await sleep(800);
    await p.evaluate(() => document.getElementById("modal").classList.remove("on"));
    return p;
  };
  const [n, app] = await Promise.all([open(false), open(true)]);
  const B = await n.evaluate(() => Array.from({ length: 250 }, (_, i) => { const r = cpReward(i); return r.k === "frame" ? "frame:" + FRAMES[r.i].id : JSON.stringify(r); }));
  ok(!B.some(x => /fs_/.test(x)), "no step gives a scary frame");
  const fr = B.filter(x => x.startsWith("frame:")); ok(new Set(fr).size === fr.length && fr.length === 20, "20 frame steps, none twice", fr);
  ok(await n.evaluate(() => CP_FR.every(id => FRAMES.some(f => f.id === id))), "every frame id exists");
  ok(await n.evaluate(() => { buildShop("frames"); go("shop"); buildShop("frames"); return document.querySelectorAll("#hfGrid .pfcard").length; }) === 8, "the shop still sells all 8 scary frames");
  // the owner's case: power for 23 steps, 1..19 taken, the scary frame of step 10 owned
  const setup = (p, own) => p.evaluate(own => { const L = CP_LIST(); profile.cues = [CUES[0].id]; let i = 1; while (collectionPower() < L[22] && i < CUES.length) profile.cues.push(CUES[i++].id); profile.cpGot = {}; for (let k = 0; k < 19; k++) profile.cpGot[k] = 1; profile.frames = own; save(); collectionTrack(); return [collectionPower(), L[22]]; }, own);
  const fs0 = await n.evaluate(() => FRAMES.findIndex(f => f.id === "fs_0")), k2 = await n.evaluate(() => FRAMES.findIndex(f => f.id === "fp_2"));
  await setup(n, [0, fs0]);
  const c0 = await n.evaluate(() => { const c = profile.coins; document.querySelector('[data-cp="19"]').click(); return [profile.coins - c, profile.frames.slice(), profile.cpGot[19]]; });
  ok(c0[0] === 0 && c0[1].includes(k2) && c0[1].includes(fs0) && c0[2] === 1, "step 20: the Silver frame is given, the scary frame the player already had stays", c0);
  await setup(n, [0, k2]); const c1 = await n.evaluate(() => { const txt = document.querySelector('[data-cp="19"]').closest(".cpn2").innerText, add = [], real = addCoins; addCoins = v => { add.push(v); return real(v); }; document.querySelector('[data-cp="19"]').click(); addCoins = real; return [add[0], profile.frames.length, txt]; });
  ok(c1[0] === 25000 && c1[1] === 2 && /25/.test(c1[2]), "step 20 with the Silver frame already bought: 25 000 coins (shown on the card too)", c1);
  await setup(n, [0]); await n.evaluate(() => { profile.cpGot = {}; collectionTrack(); }); const all = await n.evaluate(() => { document.getElementById("cpAll").click(); return [Object.keys(profile.cpGot).length, profile.frames.map(i => FRAMES[i].id || i), !!document.getElementById("cpAll")]; });
  ok(all[0] >= 23 && !all[1].some(x => /fs_/.test(x)) && all[1].includes("fp_1") && all[1].includes("fp_2") && !all[2], "'take all' from zero: no scary frame", all);
  // the Y8 parts: hidden in the app, still there on Y8
  const y = p => p.evaluate(() => { document.getElementById("modal").classList.remove("on"); Y8.sdk = { showLeaderboard() { return Promise.resolve(); } }; Y8.adsReady = true; updateY8Ui(); buildProfile(); return [document.getElementById("y8Lb").style.display, !!document.getElementById("y8Login"), document.getElementById("profileScr").innerHTML.includes("<b>Y8</b>")]; });
  const ya = await y(app), yw = await y(n);
  ok(ya[0] === "none" && !ya[1] && !ya[2], "phone app: no Y8 key, no Y8 card", ya); ok(yw[0] === "" && yw[1] && yw[2], "Y8 site: the key and the card are still there", yw);
  ok(errs.length === 0, "no page errors", errs); console.log(pass + " passed, " + fail + " failed"); await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})();
