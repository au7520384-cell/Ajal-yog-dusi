#!/usr/bin/env node
// The shop stays on the tab the player chose:  node tools/test_shop_tab.js   (about 50 s; PAGE=<file> tests another index.html)
// Opening the shop (premium cues) asks the server for the limited-edition counts once a minute (GET /api/editions). The answer used to draw the cues again whatever tab the player had gone to meanwhile (Dec 22).
// Here the answer is held back, the player taps another tab first, and then it arrives.
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = path.resolve(__dirname, ".."), P = 8671;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 500) : ""); } };
(async () => {
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "b8st-")) }, stdio: "ignore" }); await sleep(2800);
  const b = await chromium.launch(), errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 520 }, locale: "en-US", serviceWorkers: "block" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message.slice(0, 200)));
    await p.addInitScript(() => { if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en", coins: 1000 })); });
    if (process.env.PAGE) await p.route(`http://localhost:${P}/`, r => r.fulfill({ status: 200, headers: { "content-type": "text/html; charset=utf-8" }, body: fs.readFileSync(process.env.PAGE, "utf8") }));
    let let_go = null, asked = 0, sold = 0;   // every answer says one more is sold: the page shows whether it was drawn again with it
    await p.route("**/api/editions", async r => { asked++; await new Promise(z => { let_go = z; }); const x = await (await r.fetch()).json(); for (const k in x) x[k].sold = sold; await r.fulfill({ json: x }); });
    await p.goto(`http://localhost:${P}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(2500);
    await p.evaluate(() => { const g = document.getElementById("lsGuest"); if (g) g.click(); }); await sleep(500);
    const see = () => p.evaluate(() => ({ tab: (document.querySelector("#cueTabs .tab.on") || { dataset: {} }).dataset.tab || "", nav: (document.querySelector(".shopnav button.on") || { dataset: {} }).dataset.tab || "", cat: cueCat, screen: ["home", "shop"].filter(i => $(i).classList.contains("on")).join(), cues: !!document.querySelector("#shopBody .cuelist"), mark: !!document.getElementById("__mark") }));
    // open the shop on the premium cues with the answer held back, do `act`, let the answer in
    const run = async act => {
      sold++; let_go = null; const a0 = asked;
      await p.evaluate(() => { $("modal").classList.remove("on"); go("home"); editionsAt = 0; cueCat = "premium"; go("shop"); }); for (let i = 0; i < 40 && !let_go; i++) await sleep(50);
      if (act) await p.evaluate(act); await sleep(250);
      const before = await see(); await p.evaluate(() => { const m = document.createElement("i"); m.id = "__mark"; $("shopBody").appendChild(m); });   // gone = the shop has been drawn again
      let_go && let_go(); await sleep(1100); const after = await see(); return { asked: asked - a0, before, after, drawn: !after.mark, got: await p.evaluate(() => Object.values(editions || {})[0].sold) === sold };
    };
    const tap = sel => `document.querySelector('${sel}').click()`;
    let r = await run(null); ok(r.asked === 1 && r.got && r.after.tab === "cues" && r.after.cues && r.drawn, "the player stays on the premium cues: they are drawn again with the new counts", r);
    for (const t of ["frames", "tables"]) { r = await run(tap(`#cueTabs .tab[data-tab="${t}"]`)); ok(r.asked === 1 && r.got && r.before.tab === t && r.after.tab === t && !r.after.cues && r.drawn, `the player has gone to ${t}: the shop stays on ${t}, with the new counts`, r); }
    for (const t of ["avatars", "boxes", "stickers"]) { r = await run(tap(`#cueTabs .tab[data-tab="${t}"]`)); ok(r.got && r.before.tab === t && r.after.tab === t && !r.after.cues && !r.drawn, `the player has gone to ${t} (no counts there): nothing is drawn again`, r); }
    r = await run(tap('[data-cc="horror"]')); ok(r.got && r.after.tab === "cues" && r.after.cat === "horror" && !r.drawn, "the player has gone to the horror cues: they stay", r);
    const other = await p.evaluate(() => [...document.querySelectorAll(".shopnav button")].filter(b => b.dataset.tab !== "cues" && b.style.display !== "none").map(b => b.dataset.tab)); ok(other.length > 0, "the shop has other sections", other);
    for (const t of other) { r = await run(tap(`.shopnav button[data-tab="${t}"]`)); ok(r.got && r.before.nav === t && r.after.nav === t && !r.after.cues && !r.drawn, `the player has gone to the section ${t}: it stays`, r); }
    r = await run(() => go("home")); ok(r.got && r.after.screen === "home" && !r.drawn, "the player has left the shop: the home screen stays, nothing is drawn", r);
    ok(errs.length === 0, "no page errors", errs);
  } finally { await b.close(); srv.kill(); }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
