#!/usr/bin/env node
// The mode windows (checkers, chess, mafia, hockey, Ludo, 9-ball, 2v2, trick shots, lessons, bot level): nothing sticks out of its row:  node tools/test_pick_rows.js   (B8_ROOT=<repo copy>, TEST_PORT; ~2 min)
// The owner (Dec 26, a phone in Russian): "the online row I marked with the arrow has dropped down". The rows had the ratings' fixed height (.lbr): a name of two or three lines pushed the number, the pictures and the words down and out of the row.
//  every window in all 16 languages on two phones, in five languages on the other screens: number, picture, words and arrow are inside their row, no word is cut, the window fits the screen, the last row can be reached
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, "..");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8pk-")), P = +process.env.TEST_PORT || 8406, base = `http://localhost:${P}`, errs = [];
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) { if (await fetch(base + "/api/health").then(r => r.ok).catch(() => 0)) break; await sleep(200); }
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, locale: "en-US" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message.slice(0, 160)));
    await p.addInitScript(() => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8guest", "1"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Ann", tutDone: true, games: 30, lang: "en", coins: 9000000, genderAsked: true, gender: "f", country: "UZ" })); });
    await p.goto(base + "/", { waitUntil: "commit" }); await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); $("modal").classList.remove("on"); });
    const look = (langs) => p.evaluate(async langs => {
      const W = { shashka: shPick, chess: mcPick, mafia: mfCardPick, hockey: hkPick, ludo: ldPick, nine: proPickNine, teams: proPickTeam, trick: proPickTrick, lessons: proPickLesson, level: () => proPickLevel("eight") }, bad = []; let n = 0;
      for (const l of langs || Object.keys(LANGS)) {
        profile.lang = l; applyLang(); await new Promise(r => setTimeout(r, 0));
        for (const [k, f] of Object.entries(W)) {
          f(); n++;   // (measured at once, without waiting for a painted frame: the boxes are the same and the windows go by much faster)
          const L = document.querySelector(".pro-list"), up = document.documentElement.classList.contains("rot"), pn = document.querySelector("#modal .panel"), out = [], box = e => { const r = e.getBoundingClientRect(); return up ? { a: r.left, b: r.right, l: r.top, r: r.bottom } : { a: r.top, b: r.bottom, l: r.left, r: r.right }; };   // (a: the top, b: the bottom of the page as the player holds it)
          const inside = (x, y, t) => x.a >= y.a - t && x.b <= y.b + t && x.l >= y.l - t && x.r <= y.r + t;
          for (const e of L.children) {
            const R = box(e); if (e.scrollHeight > e.clientHeight + 1) out.push([e.dataset.id, "taller than its row", e.clientHeight, e.scrollHeight]);
            for (const c of e.children) if (!inside(box(c), R, .5)) out.push([e.dataset.id, c.className || c.tagName, "sticks out"]);
            const t = e.querySelector(".nm b"), rg = document.createRange(); rg.selectNodeContents(t); if (!inside(box(rg), R, .5)) out.push([e.dataset.id, "the words are cut"]);
            if (e.querySelector(".rk").textContent.trim() === "") out.push([e.dataset.id, "no number"]);
          }
          const Q = pn.getBoundingClientRect(); if (Q.left < -1 || Q.top < -1 || Q.right > innerWidth + 1 || Q.bottom > innerHeight + 1) out.push(["the window does not fit", Math.round(Q.width), Math.round(Q.height)]);
          const z = L.lastElementChild; z.scrollIntoView({ block: "nearest", behavior: "instant" }); const r = z.getBoundingClientRect(), el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (!el || !z.contains(el)) out.push([z.dataset.id, "the last row cannot be reached"]);
          const y = document.querySelector("#mBtns .btn").getBoundingClientRect(); if (y.top < 0 || y.bottom > innerHeight + 1 || y.left < 0 || y.right > innerWidth + 1) out.push(["the key is off the screen"]);
          if (out.length) bad.push([l, k, out.slice(0, 3)]);
        }
      }
      profile.lang = "en"; applyLang(); $("modal").classList.remove("on"); return { n, bad };
    }, langs);
    const some = ["uz", "en", "ru", "de", "th"];
    for (const [w, h, l] of [[915, 412, null], [640, 320, null], [667, 375, some], [780, 360, some], [412, 915, some], [1024, 768, some], [1280, 800, some]]) {
      await p.setViewportSize({ width: w, height: h }); await sleep(600); const r = await look(l); ok(r.n >= 50 && !r.bad.length, `${w}x${h}: nothing sticks out of its row (${r.n} windows)`, { n: r.bad.length, first: r.bad.slice(0, 4) });
    }
    ok(!errs.length, "no page errors", errs.slice(0, 4));
  } finally { await b.close(); srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
