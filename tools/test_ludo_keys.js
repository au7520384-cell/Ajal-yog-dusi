// The keys beside the Ludo board (exit, sound, voice, microphone) on many screens: all four are on the screen, off the board and off the players' cards.
// (Dec 22: on 16:9 phones the row of an online match was wider than its place: half of the exit key was off the screen and the microphone lay on the board)
// NODE_PATH=/opt/node-tools/node_modules node tools/test_ludo_keys.js   (own server, headless Chromium, about 25 s; ROOT=<another copy of the repo>, SHOT=<folder> saves pictures)
const { chromium } = require("playwright"), { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), ROOT = process.env.ROOT || path.join(__dirname, ".."), PORT = 9411;
const sleep = ms => new Promise(r => setTimeout(r, ms)); let pass = 0, fail = 0;
const ok = (c, name, more) => { if (c) { pass++; console.log("  ok  " + name); } else { fail++; console.log("FAIL  " + name + (more === undefined ? "" : "  -> " + JSON.stringify(more).slice(0, 400))); } };
(async () => {
  const srv = spawn("node", [path.join(ROOT, "server/server.js")], { env: { ...process.env, PORT: String(PORT), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "b8lk-")) }, stdio: "ignore" });
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 667, height: 375 }, deviceScaleFactor: process.env.SHOT ? 2 : 1 })).newPage(), errs = [];
  try {
    p.on("pageerror", e => errs.push(e.message.slice(0, 200))); await p.route(u => !/localhost/.test(String(u)), r => r.abort());
    await p.addInitScript(() => localStorage.setItem("billiard8v2", JSON.stringify({ name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en", coins: 90000 })));
    for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${PORT}/api/health`); break; } catch (e) { await sleep(250); } }
    await p.goto(`http://localhost:${PORT}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof ldGo === "function" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 90000 }); await sleep(600);
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); ldGo({ mode: "bot", n: 4, gm: "classic" }); });
    const look = online => p.evaluate(on => {
      const m = LDU.mode; if (on) LDU.mode = "online"; RV.paint(); LDU.mode = m;   // (as in an online match: the voice keys are there)
      const box = e => e.getBoundingClientRect(), k = [...document.querySelectorAll("#ldScr .ld-side.ld-l button")].map(box).filter(r => r.width), c = [...document.querySelectorAll("#ldScr .ld-card")].map(box).filter(r => r.width), hit = (r, q) => r.left < q.right && r.right > q.left && r.top < q.bottom - 1 && r.bottom > q.top + 1;
      return { board: LDU.bx, n: k.length, size: +k[0].width.toFixed(1), left: +Math.min(...k.map(r => r.left)).toFixed(1), right: +Math.max(...k.map(r => r.right)).toFixed(1), card: k.some(r => c.some(q => hit(r, q))), each: k.some((r, i) => k.some((q, j) => i < j && hit(r, q))), square: k.every(r => Math.abs(r.width - r.height) < 0.6) };
    }, online);
    for (const [w, h] of [[640, 360], [667, 375], [736, 414], [800, 600], [780, 360], [844, 390], [915, 412], [1024, 768], [1280, 720]]) {
      await p.setViewportSize({ width: w, height: h }); await sleep(450);
      const r = await look(true); if (process.env.SHOT) await p.screenshot({ path: path.join(process.env.SHOT, `ldkeys_${w}.png`) });
      ok(r.n === 4 && r.left >= 0 && r.right <= r.board && !r.card && !r.each && r.square && r.size >= 30, `${w}x${h}: the four keys are on the screen, off the board and the cards (${r.size} px)`, r);
      if (w / h > 2) ok(r.size === 40, `${w}x${h}: a long phone keeps the 40 px keys`, r.size);
      const s = await look(false); ok(s.n === 2 && s.size === 40, `${w}x${h}: against bots (two keys) nothing changes`, s);
    }
    ok(!errs.length, "no page errors", errs);
  } catch (e) { ok(false, "the test ran", String(e.stack || e).slice(0, 600)); }
  console.log(`pass ${pass}, fail ${fail}`); await b.close(); srv.kill(); process.exit(fail ? 1 : 0);
})();
