#!/usr/bin/env node
// Y8's written game requirements against the Y8 zip (tools/build_y8.py + tools/y8_page.py):  node tools/test_y8_rules.js [dir of the built site]      (about a minute)
// The game stands in a frame of ANOTHER origin on a page that is longer than the screen, with a key outside the frame - as on y8.com (allow="autoplay" only).
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs"), { spawnSync } = require("child_process");
const ROOT = path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms)), SHOT = process.env.SHOT || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 400) : ""); } };
(async () => {
  let dir = process.argv[2];
  if (!dir) { dir = path.join(require("os").tmpdir(), "b8y8rules"); const r = spawnSync("python3", [path.join(ROOT, "tools", "build_y8.py"), dir], { cwd: ROOT, encoding: "utf8" }); if (r.status) { console.log(r.stderr); process.exit(1); } }
  const mime = { ".html": "text/html", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".wav": "audio/wav", ".mp4": "video/mp4", ".svg": "image/svg+xml", ".js": "text/javascript" };
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]);
    if (u === "/") { res.writeHead(200, { "Content-Type": "text/html" }); return res.end(`<!doctype html><body style="margin:0;height:3000px"><div style="height:60px"><button id="out">Y8 menu</button></div><iframe id="g" src="http://127.0.0.1:${srv.address().port}/game/index.html" style="border:0;width:1280px;height:720px;display:block" allow="autoplay"></iframe></body>`); }
    const f = path.join(dir, u.replace(/^\/game\//, "")); if (!u.startsWith("/game/") || !f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] }), errs = [];
  const m = fs.readFileSync(path.join(ROOT, "tools", "test_y8_build.js"), "utf8").match(/const STUB = `([\s\S]*?)`;\n/); const STUB = eval("`" + m[1] + "`");   // the same stand-in for Y8's SDK as test_y8_build.js
  async function open(profile) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-US" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message.slice(0, 200)));
    await p.addInitScript(pr => { try { if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify(pr)); } catch (e) {} }, profile);
    await p.route(u => /cdn\.y8\.com/.test(String(u)), r => r.fulfill({ contentType: "text/javascript", body: STUB }));
    await p.route(u => !/localhost|127\.0\.0\.1|cdn\.y8\.com/.test(String(u)), r => r.abort());
    await p.goto(`http://localhost:${port}/`, { waitUntil: "commit" });
    const fr = () => p.frames().find(f => f.url().includes("/game/index"));
    for (let i = 0; i < 400 && !(fr() && await fr().evaluate(() => typeof profile !== "undefined" && !document.getElementById("boot")).catch(() => false)); i++) await sleep(100);
    return { p, fr, ctx };
  }
  const base = { name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en", cash: 500, coins: 900000 };
  const run = async (part, adfree) => {
  const t = await open({ ...base, adfree }), { p } = t, E = (f, a) => t.fr().evaluate(f, a); await sleep(2500);
  const outside = () => p.click("#out"), inside = async (x = 1250, y = 480) => { await p.mouse.click(x, y); };
  const st = () => E(() => ({ mute: !!window.__B8_MUTE, held: y8Held, ov: !!(document.getElementById("y8Pz") || {}).classList && document.getElementById("y8Pz").classList.contains("on"), foc: document.hasFocus(), seen: y8Seen, busy: !!Y8.busy, away: y8Away, muted: !!profile.muted }));
  const shot = async n => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + ".png"), clip: { x: 0, y: 60, width: 1280, height: 720 } }); };

  if (part === "menus") {
  // ---- the home screen: no legal links that open a 404, no VIP card, no 💎 plus
  const h = await E(() => ({ links: [...document.querySelectorAll("a[href]")].map(a => a.getAttribute("href")).filter(x => !/^(#|javascript|blob|data)/.test(x)), lim: document.getElementById("hLimited").innerText.trim(), plus: [...document.querySelectorAll(".gemchip .plus")].filter(e => getComputedStyle(e).display !== "none").length, lang: document.documentElement.lang }));
  ok(h.links.length === 0, "no link in the page leads anywhere", h.links); ok(/^premium$/i.test(h.lim) && h.plus === 0, "the home screen offers nothing that says Soon (the VIP card is the premium cues now, no 💎 plus)", h); await shot("y8r_home");

  // ---- scrolling: the wheel and the scroll keys over the game never move Y8's page
  await inside(); await sleep(1200); const ads1 = await E(() => window.__ads.slice()); ok(ads1.length === 1 && ads1[0] === "start:first-click", "the first click still starts exactly one start ad", ads1); await sleep(700);
  ok(!(await st()).ov, "no pause screen after the ad", await st());
  await E(() => document.getElementById("hLimited").click()); await sleep(700); const pc = await E(() => ({ on: document.getElementById("shop").classList.contains("on"), cat: cueCat, vip: document.getElementById("modal").classList.contains("on") })); ok(pc.on && pc.cat === "premium" && !pc.vip, "...it opens the premium cues", pc); await E(() => { go("home"); }); await sleep(400);
  await p.mouse.move(640, 460); await p.mouse.wheel(0, 500); await sleep(200); for (const k of ["PageDown", "End", "Space", "ArrowDown"]) await p.keyboard.press(k); await sleep(300);
  ok((await p.evaluate(() => scrollY)) === 0, "wheel / PageDown / End / Space / arrow over the menu do not scroll the page around the game", await p.evaluate(() => scrollY));
  await E(() => { go("settingsScr"); }); await sleep(900);
  const sc = await E(() => { const l = [...document.querySelectorAll("#settingsScr, #settingsScr *")].find(e => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)); window.__l = l; return l ? { h: l.scrollHeight, c: l.clientHeight } : null; });
  await p.mouse.move(640, 460); await p.mouse.wheel(0, 200); await sleep(400);
  ok(sc && (await E(() => window.__l.scrollTop)) > 50, "...the game's own list still scrolls with the wheel", { sc, top: await E(() => window.__l && window.__l.scrollTop) });
  for (let i = 0; i < 8; i++) { await p.mouse.wheel(0, 900); await sleep(60); } ok((await p.evaluate(() => scrollY)) === 0, "...and at its end the page stays where it is", await p.evaluate(() => scrollY));

  // ---- Settings: the Y8 account only; no test control; the privacy text is a window of the game
  const se = await E(() => ({ ids: ["setLogin", "setSwitch", "setPay", "setLab"].filter(i => document.getElementById(i)), y8: (document.getElementById("setY8") || {}).textContent || "", key: !!document.getElementById("setKey"), rec: !!document.getElementById("setRecover"), del: !!document.getElementById("setDelete"), txt: document.getElementById("settingsScr").textContent }));
  ok((await E(() => getComputedStyle(document.getElementById("setBuild")).pointerEvents)) === "none", "Settings: the build number is plain text (no self-check behind it)"); ok(se.ids.length === 0 && !/Google|Facebook|Sound test/i.test(se.txt), "Settings: no Google / Facebook sign-in, no payment check, no sound test", se.ids); ok(/Y8/.test(se.y8) && se.key && se.rec, "...a Y8 row, the player's key and Restore are there", se.y8);
  await E(() => { window.__login = 0; Y8.sdk.login = () => { window.__login++; }; document.querySelector("#setY8 button").click(); }); ok((await E(() => window.__login)) === 1, "...its key opens the Y8 login"); await shot("y8r_settings");
  await E(() => { Y8.user = { nickname: "Tester" }; buildSettings(); }); ok(/Tester/.test(await E(() => document.getElementById("setY8").textContent)), "...signed in: the Y8 name"); await E(() => { Y8.user = null; buildSettings(); });
  await E(() => document.getElementById("setPriv").click()); await sleep(400); const pv = await E(() => ({ on: document.getElementById("modal").classList.contains("on"), t: document.querySelector("#modal .y8pv").textContent, a: document.querySelectorAll("#modal a").length }));
  ok(pv.on && /What we keep/.test(pv.t) && /Delete my account/.test(pv.t) && pv.a === 0, "the privacy text opens inside the game, without a link", pv); await shot("y8r_privacy"); await E(() => document.getElementById("modal").classList.remove("on"));
  await E(() => { loginUI(false); }); ok((await E(() => window.__login)) === 2, "any other sign-in entrance leads to the Y8 login");

  // ---- links: every invitation carries the game's Y8 page and the code
  const L = await E(() => ({ l: lobbyDefaultLink("ABC123"), s: (() => { try { return JSON.stringify([typeof inviteLinks === "function" && inviteLinks("ABC123"), proLinkFor("ABC123"), tnLink("ABC123"), brLink("ABC123")]); } catch (e) { return "ERR " + e.message; } })(), share: typeof navigator.share }));
  ok(/^https:\/\/www\.y8\.com\/games\/billiard_8(\?|$)/.test(L.l), "a lobby's link is the game's page on Y8", L); ok(!/onrender|t\.me|ERR/.test(L.s) && /y8\.com/.test(L.s), "...the other invitations too", L.s); ok(L.share === "undefined", "the browser's share sheet (refused in Y8's frame) is not used", L.share);

  // ---- nothing unfinished: the shop has no VIP offers, the 💎 window says how premium things are opened
  const shopT = {}; for (const tab of ["cues", "frames", "tables", "money", "free"]) { await E(x => { go("shop"); buildShop(x); }, tab); await sleep(500); shopT[tab] = await E(() => { const b = document.getElementById("shopBody"); return { vip: /VIP/.test(b.textContent), soon: /soon/i.test(b.textContent), n: b.querySelectorAll("button").length }; }); }
  ok(Object.values(shopT).every(x => !x.vip && !x.soon && x.n > 0), "the shop: no VIP offer and no \"Soon\" on any tab", shopT);
  await E(() => openDiamondStore()); await sleep(400); const gm = await E(() => document.getElementById("modal").textContent); ok(/premium items open with ads/i.test(gm) && !/soon/i.test(gm), "the 💎 window tells how premium items are opened", gm.slice(0, 200)); await shot("y8r_gems"); await E(() => document.getElementById("modal").classList.remove("on"));
  ok((await E(() => Object.keys(LANGS).filter(l => !Y8_ADS_TXT[l]))).length === 0, "...in all 16 languages");
  await E(() => { Y8.lastBreak = 0; window.__status = "viewed"; go("passScr"); buildPass(); }); await sleep(600);
  const p0 = await E(() => (document.getElementById("passBuy") || {}).textContent); await E(() => document.getElementById("passBuy").click()); await sleep(1500);
  const p1 = await E(() => ({ t: (document.getElementById("passBuy") || {}).textContent, n: (profile.adBuy.pass_now || {}).n, prem: !!passState().prem, need: adsFor(y8PassUsd()) }));
  ok(/📺 0\/\d+/.test(p0) && p1.n === 1 && /📺 1\//.test(p1.t) && !p1.prem, "the season pass is opened with ads on Y8: one ad = one step", { p0, p1 }); await shot("y8r_pass");
  await E(() => { profile.adBuy.pass_now.n = adsFor(y8PassUsd()) - 1; Y8.lastBreak = 0; buildPass(); document.getElementById("passBuy").click(); }); await sleep(1500); ok(await E(() => !!passState().prem), "...the last one opens it");
  await E(() => { document.getElementById("modal").classList.remove("on"); go("home"); vipClubModal(); }); await sleep(400);
  const vc = await E(() => { const r = e => e.getBoundingClientRect(), v = document.querySelector("#modal .vipclub"), q = v.closest(".panel"); return { over: Math.round(r(v).right - r(q).right), elite: getComputedStyle(document.getElementById("vcElite")).display }; }); ok(vc.over < 0 && vc.elite === "none", "the VIP level window: its content stays inside the frame, no 💎-only Elite key", vc);
  return; }
  await inside(); await sleep(400);

  // ---- outside the game in the menu: silence only; coming back: sound, but never against the player's own switch
  await E(() => { document.getElementById("modal").classList.remove("on"); go("home"); }); await sleep(500); await inside(); await sleep(300); await outside(); await sleep(700); let s = await st();
  ok(s.mute && !s.ov, "a click outside the game, in the menu: silence, no pause screen", s); await inside(); await sleep(500); s = await st(); ok(!s.mute && !s.ov, "...a click in the game: the sound is back", s);
  const gain = await E(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); profile.muted = true; Snd.setMuted(true); y8Mute(true); await w(100); y8Mute(false); await w(200); const own = !!profile.muted; profile.muted = false; Snd.setMuted(false); return own; }); ok(gain, "the player's own mute stays theirs");

  // ---- the shop's boxes: 💎 cannot be had here, so they are bought with 💵
  await E(() => { document.getElementById("modal").classList.remove("on"); profile.cash = 500; go("shop"); buildShop("boxes"); }); await sleep(900);
  const bx = await E(() => ({ keys: [...document.querySelectorAll("[data-mb]")].map(b => b.textContent.trim().replace(/\s+/g, " ")), cash: document.querySelectorAll("[data-mb] .cash").length, gem: [...document.querySelectorAll("[data-mb]")].some(b => b.textContent.includes("💎")) }));
  ok(bx.keys.length === 8 && bx.cash === 8 && !bx.gem, "the four boxes have 💵 keys and no 💎 key", bx); await shot("y8r_boxes");
  const got = await E(() => { const sum = () => Object.values(profile.pieces || {}).reduce((a, n) => a + (+n || 0), 0), s0 = sum(), cues = profile.cues.length, c0 = profile.cash; document.querySelector('[data-mb="roy,1"]').click(); return { paid: c0 - profile.cash, got: sum() > s0 || profile.cues.length > cues, anim: !!document.getElementById("boxAnim"), modal: document.getElementById("modal").classList.contains("on") }; });
  ok(got.paid === 55 && got.got && got.anim && !got.modal, "...the Royal Box takes 55 💵, gives its pieces and opens", got);
  await E(() => { const a = document.getElementById("boxAnim"); if (a) a.remove(); profile.cash = 3; document.querySelector('[data-mb="rare,1"]').click(); }); await sleep(300);
  ok((await E(() => profile.cash === 3 && !document.getElementById("boxAnim") && !document.getElementById("modal").classList.contains("on"))), "...with too little 💵 nothing is taken, no 💎 window");

  // ---- a match against the bot: outside = the match stands still under the pause screen; Continue goes on from the same moment
  const cond = () => E(() => { const G = game; return G ? { left: Math.round(performance.now() - G.turnStart), n: G.balls.map(q => Math.round(q.x * 10)).join(), turn: G.turn, over: !!G.over, frz: b8PauseAt > 0 } : null; });
  await E(() => { startMatch("ai", CITIES[2], null, null, true); }); await sleep(6500); await inside(640, 440); await sleep(300); const g0 = await cond(); await outside(); await sleep(700); const g1 = await cond(); s = await st();
  ok(s.ov && s.mute && g1.frz, "a click outside during a bot match: the pause screen and silence", { s, g1 }); await shot("y8r_pause");
  await sleep(2500); const g2 = await cond(); ok(g2 && Math.abs(g2.left - g1.left) < 80 && g2.n === g1.n && g2.turn === g1.turn, "...the turn clock, the balls and the bot stand still", { g0, g1, g2 });
  await p.mouse.move(640, 300); await p.mouse.wheel(0, 300); await sleep(200); ok((await p.evaluate(() => scrollY)) >= 0 && (await st()).ov, "...the pause screen stays until it is clicked"); await p.evaluate(() => scrollTo(0, 0));
  await inside(640, 520); await sleep(600); s = await st(); const g3 = await cond(); ok(!s.ov && !s.mute && !g3.frz, "a click on it: the match goes on with sound", { s, g3 }); ok(g3.left < g2.left + 1500 && g3.left > g2.left, "...from the same moment", { g2, g3 });
  await outside(); await sleep(500); ok((await st()).ov, "(outside again)"); await p.focus("#g"); await sleep(300); await p.keyboard.press("Enter"); await sleep(500); s = await st(); ok(!s.ov, "Enter goes on too", s);

  // ---- a hidden tab: the same (visibilitychange)
  await E(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }); await sleep(200); s = await st(); ok(s.ov && s.mute, "a hidden tab: pause and silence at once", s);
  await E(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); }); await sleep(300); s = await st(); ok(s.ov && !s.mute, "...back: the pause screen waits for the player", s); await inside(640, 520); await sleep(400);

  // ---- an online match cannot be stopped: only the sound
  await E(() => { game.net = { room: "x", spec: false }; }); await inside(1270, 700); await sleep(200); await outside(); await sleep(700); s = await st(); ok(s.mute && !s.ov && !(await E(() => y8Stop())), "outside during an ONLINE match: silence only, the match goes on", s); await inside(1270, 700); await E(() => { game.net = null; }); await sleep(300);

  // ---- an ad in a match: the match stands still, no pause screen afterwards
  await E(() => { Y8.busy = true; }); await sleep(400); const a0 = await cond(); await sleep(900); const a1 = await cond(); ok(a0.frz && Math.abs(a1.left - a0.left) < 80, "an ad during a bot match: the match stands still", { a0, a1 }); await E(() => { Y8.busy = false; }); await sleep(500); s = await st(); ok(!s.ov && !(await cond()).frz, "...and goes on after it without a pause screen", s);
  await E(() => { toMenu(); }); await sleep(600);

  // ---- the mini games: hockey, Ludo, checkers, chess (flat) against the bot
  const mini = async (name, start, probe) => {
    await E(start); await sleep(1600); await inside(640, 90); await sleep(250); await outside(); await sleep(700); const x = await st(), v1 = await E(probe); await sleep(1800); const v2 = await E(probe);
    ok(x.ov && x.mute, name + ": the pause screen and silence", x); ok(v1 === v2, name + ": nothing moves during the pause", { v1, v2 }); await inside(640, 520); await sleep(500); const y = await st(); ok(!y.ov && !y.mute && !(await E(() => y8Stop())), name + ": goes on after the click", y);
  };
  const api = await E(() => ({ hk: typeof hkOpen, ld: typeof ldOpen, sh: typeof shOpen, mc: typeof mcOpen2d })); if (process.env.API) console.log(api);
  await mini("air hockey", () => { hkOpen({ mode: "bot", lv: "mid" }); }, () => JSON.stringify([HK.S ? [HK.S.p, HK.S.t] : 0]).slice(0, 200)); await E(() => { try { hkClose(); } catch (e) {} HK.on = false; });
  await E(() => { document.querySelectorAll("#hkScr").forEach(e => e.classList.remove("on")); go("home"); }); await sleep(300);
  await mini("Ludo", () => { ldGo({ mode: "bot", n: 2, lv: "mid" }); }, () => JSON.stringify([LDU.G && LDU.G.turn, LDU.G && LDU.G.dice, LDU.G && LDU.G.seats])); await E(() => { try { ldClose(); } catch (e) {} LDU.on = false; go("home"); }); await sleep(300);
  // a bot's move that comes due during the pause is played after it
  await mini("checkers", () => { shStartBot("easy"); }, () => JSON.stringify([SHU.G && SHU.G.side, SHU.G && SHU.G.b])); 
  const due = await E(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); let n = 0; y8Pause(); y8Later(() => { n++; }, 50); await w(300); const a = n; y8Go(); await w(100); return [a, n]; }); ok(due[0] === 0 && due[1] === 1, "a bot's timer that runs out during the pause fires after it", due);
  await E(() => { try { shClose(); } catch (e) {} SHU.on = false; go("home"); }); await sleep(300);

  // ---- 3D chess: its frame inside the game has the focus = the player is IN the game; outside = its bot and clock wait
  await E(() => { const o = window.mcOpen; const me = shPlayerMe(), bt = shBotPlayer("easy"); wzOpen({ mode: "bot", lv: "easy", my: 1, pl: [me, bt] }); }); await sleep(3500); const hall = p.frames().find(f => /wizard-chess/.test(f.url()));
  ok(!!hall, "the 3D chess hall is open"); await inside(640, 420); await sleep(700); s = await st(); ok(!s.ov && !s.mute, "a click in the hall is not \"outside\"", s);
  await outside(); await sleep(800); for (let i = 0; i < 12 && !(await st()).ov; i++) await sleep(250);   // (the hall is drawn by the processor here: the page may hear of the click a little late)
  s = await st(); ok(s.ov && s.mute && await hall.evaluate(() => window.__y8Stop === true), "outside: the pause screen over the hall, the hall waits", s); await shot("y8r_hall");
  await inside(640, 520); await sleep(700); s = await st(); ok(!s.ov && await hall.evaluate(() => window.__y8Stop === false), "...and goes on", s);
  await p.mouse.move(640, 420); await p.mouse.wheel(0, 400); await sleep(200); ok((await p.evaluate(() => scrollY)) === 0, "the wheel in the hall does not scroll the page", await p.evaluate(() => scrollY));
  };
  await Promise.all([run("menus", false), run("matches", true)]);   // two pages at a time
  ok(errs.length === 0, "no page errors", errs);
  await b.close(); srv.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log("CRASH", e.message, "passed", pass, "failed", fail); process.exit(1); });
