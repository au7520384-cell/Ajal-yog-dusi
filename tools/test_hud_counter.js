#!/usr/bin/env node
// The "Potted: n / 15" count of the table's top bar:  node tools/test_hud_counter.js   (B8_ROOT=<repo copy>; about 25 s, one browser, no server)
// The owner (Nov 28, a screenshot of a 2v2 team match, an orange arrow at "Tushirilgan: 3 / 15"): "this error, I never told you: the counter lies on top of the avatar".
// What was wrong: drawHUD wrote the count at (centre + 70, 48) in EVERY match without the gift keys (two on one phone, a 2v2 team match, watching, the end of a match). That place is where the 2nd player's panel
// would be in PRACTICE (there is none); in all the other matches it is the 2nd player's AVATAR (the panel starts at centre + 66), so the gray text lay on the avatar and the name.
// Checked here (the text is drawn on the canvas: fillText is recorded): practice draws the count (and still where it did: right of the centre box, clear of everything), a two-player match, a 2v2 team match
// (with a bot partner), a bot match that has just ended and a match for stakes draw NO count; a bot match (gift keys on) draws none either.
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", hasTouch: true, isMobile: true }), p = await ctx.newPage();
  p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
  await p.addInitScript(() => {
    window.__WZ_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" }));
    window.__ft = []; const ft = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, x, y, ...r) { if (window.__rec) window.__ft.push({ t: String(t), x: Math.round(x), y: Math.round(y), a: this.textAlign }); return ft.call(this, t, x, y, ...r); };
  });
  await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
  await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
  await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
  await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.toast = () => {}; });
  await sleep(1200);
  const count = async (label, start, after) => {
    await p.evaluate(() => { try { toMenuQuiet(); } catch (e) {} window.__rec = false; window.__ft = []; }); await sleep(400);
    await p.evaluate(start); await sleep(900); if (after) { await p.evaluate(after); await sleep(300); }
    await p.evaluate(() => { window.__ft = []; window.__rec = true; }); await sleep(500);
    return await p.evaluate(() => { window.__rec = false; const g = game; return { type: g && g.type, team: !!(g && g.team), over: !!(g && g.over), texts: window.__ft.filter(f => /^(Potted|Tushirilgan): \d+ \/ \d+$/.test(f.t)), centre: typeof W !== "undefined" ? W / 2 : null, half: hudMid(g).half, n: window.__ft.length }; });
  };
  try {
    const prac = await count("practice", () => startMatch("practice", CITIES[0]));
    ok(prac.type === "practice" && prac.n > 5 && prac.texts.length >= 1 && prac.texts.every(t => t.t === "Potted: 0 / 15" && t.x === prac.centre + prac.half + 20 && t.a === "left"), "practice draws the count of potted balls, 20 to the right of the centre box as always (the box is as wide as its word since Dec 31; no second player is there)", prac);
    const pvp = await count("pvp", () => startMatch("pvp", CITIES[1]));
    ok(pvp.type === "pvp" && pvp.n > 5 && pvp.texts.length === 0, "two on one phone: no count over the 2nd player's avatar", pvp);
    const team = await count("team", () => { toMenu("proScr"); proStartTeam("bot"); });
    ok(team.type === "pvp" && team.team && team.n > 5 && team.texts.length === 0, "a 2v2 team match (the owner's screenshot): no count over the 2nd player's avatar", team);
    const ai = await count("ai", () => startMatch("ai", CITIES[1]));
    ok(ai.type === "ai" && ai.n > 5 && ai.texts.length === 0, "a match against a bot (the gift key is there): no count", ai);
    const over = await count("ai over", () => startMatch("ai", CITIES[1]), () => { game.over = true; });
    ok(over.type === "ai" && over.over && over.n > 5 && over.texts.length === 0, "the end of a match (no gift key then): no count over the 2nd player's avatar either (it was drawn there)", over);
    const hot = await count("nine two", () => { proStartNineHot(); });
    ok(hot.type === "pvp" && hot.n > 5 && hot.texts.length === 0, "9-ball, two on one phone: no count either", hot);
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} srv.close(); process.exit(fail ? 1 : 0);
})();
