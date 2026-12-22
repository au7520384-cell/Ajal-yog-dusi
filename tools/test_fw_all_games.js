#!/usr/bin/env node
// The win show of every game (Dec 11 (6)):  node tools/test_fw_all_games.js   (B8_ROOT=<repo copy>; WEB=1 tests the built page web/; SHOT=dir saves pictures; about 1 minute, no game server)
// The owner, Dec 11: "Endi buni hammasiga ishlat mushakni billiard kuboklarida yutganda shashka shaxmat mafiya hokkey"
// = "now use these fireworks (the Ludo win show with his own recording) for all of them: the billiard cups, checkers, chess, mafia, hockey".
// For each game a WIN starts the show at once: the canvas over the game's screen (it takes no finger), a rocket goes up, the first shell bursts on the first bang,
// the owner's recording really starts (an AudioBufferSourceNode of 7.85 s), the canvas goes behind the result window when it opens, and a key of that window
// PART=1 (the board games and the cup) | PART=2 (billiards 1 vs 1, Dec 22 (2): online / bot / two on one phone / 9-ball): both when it is not set.
// (or leaving the match) stops the show and its sound. A LOSS starts nothing. The billiard cup: the show runs on the ceremony's own stage (over its rays,
// under its title / cup / key), and after "Continue" it goes on behind the result window. Ludo keeps its own test (tools/test_ludo_ui.js).
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), DIR = process.env.WEB ? path.join(ROOT, "web") : ROOT, SHOT = process.env.SHOT || "", sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mp3": "audio/mpeg", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".css": "text/css", ".m4a": "audio/mp4", ".glb": "model/gltf-binary" };
(async () => {
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(DIR, u === "/" ? "index.html" : u);
    if (!f.startsWith(DIR) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, errs = [];
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", deviceScaleFactor: SHOT ? 2 : 1, hasTouch: true, isMobile: true }), p = await ctx.newPage();
  p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
  await p.addInitScript(() => {
    window.__WZ_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("b8_hd", "off");
    localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, gender: "m", country: "UZ" }));
    window.__recPlays = [];   // every start of a 7.85 s buffer = the owner's recording really plays
    const st = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (w, off) { try { if (this.buffer && Math.abs(this.buffer.duration - 7.85) < 0.1) window.__recPlays.push([+(performance.now() / 1000).toFixed(2), +(off || 0).toFixed(2)]); } catch (e) {} return st.apply(this, arguments); };
  });
  await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
  try {
    await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.__toasts = []; window.toast = (i, t) => { window.__toasts.push(String(t)); }; });
    await sleep(1500);
    await p.evaluate(() => { Snd.init();
      window.__fw = { rec: [], stop: 0 }; const orr = Snd.fwRec, ost = Snd.fwStop;
      Snd.fwRec = function (at) { __fw.rec.push(+((at - LDFW.t0) / 1000).toFixed(3)); return orr.apply(this, arguments); };
      Snd.fwStop = function () { __fw.stop++; return ost.apply(this, arguments); }; });
    await sleep(1200);
    const api = await p.evaluate(() => ({ start: /alive, host/.test(String(ldFwStart)), dock: /host/.test(String(ldFwDock)), audio: Snd.fwRec.length === 1 }));
    ok(api.start && api.dock && api.audio, "the show is every game's: ldFwStart(alive, host), ldFwDock(host)", api);

    const reset = () => p.evaluate(() => { __fw.rec = []; __fw.stop = 0; window.__recPlays = []; document.getElementById("modal").classList.remove("on"); });
    const now = () => p.evaluate(() => ({ cv: !!LDFW.cv, el: !!document.getElementById("ldFw"), par: (() => { const c = document.getElementById("ldFw"); return c ? (c.parentNode.id || c.parentNode.tagName) : ""; })(), n: LDFW.n, b: LDFW.b, t: LDFW.cv ? +((performance.now() - LDFW.t0) / 1000).toFixed(2) : -1, rec: __fw.rec.slice(), plays: __recPlays.length, stop: __fw.stop }));
    const lit = () => p.evaluate(() => { const c = document.getElementById("ldFw"); if (!c || !c.width) return 0; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4 * 13) if (d[i] > 60) n++; return n; });
    const clickBtn = re => p.evaluate(r => { const bt = [...document.querySelectorAll("#mBtns button")].find(x => new RegExp(r, "i").test(x.textContent)); if (bt) bt.click(); return bt ? bt.textContent : ""; }, re);
    const modalOn = () => p.evaluate(() => document.getElementById("modal").classList.contains("on") ? document.getElementById("mTitle").textContent : "");
    const shot = n => SHOT ? p.screenshot({ path: path.join(SHOT, n + ".png") }) : 0;

    // one game: open + win (or lose), then what the show does
    const game = async (name, scr, open, end, opts = {}) => {
      await reset(); await p.evaluate(new Function(open)); await sleep(500);
      await p.evaluate(new Function(end));
      await sleep(opts.late ? 1150 : 450);   // (online hockey: the server's end comes, the show and the window 0.9 s later, together)
      const a = await now(), above = await p.evaluate(s => { const c = document.getElementById("ldFw"), g = document.getElementById(s); return c && g ? { cz: +getComputedStyle(c.parentNode.id === "modal" ? c.parentNode : c).zIndex, gz: +getComputedStyle(g).zIndex, pe: getComputedStyle(c).pointerEvents, gon: g.classList.contains("on") } : null; }, scr);
      ok(a.cv && a.el && a.par === (opts.late ? "modal" : "BODY") && a.n >= 1 && above && above.gon && above.cz > above.gz && above.pe === "none", `${name}: a win starts the show at once, over the game's screen (a rocket is up; the canvas takes no finger)`, { a, above });
      const m = await (async () => { for (let i = 0; i < 30; i++) { const t = await modalOn(); if (t) return t; await sleep(100); } return ""; })();
      await sleep(250);
      const d = await p.evaluate(() => { const c = document.getElementById("ldFw"), m = document.getElementById("modal"), pn = m.querySelector(".panel"); return c ? { first: m.firstChild === c, under: +getComputedStyle(pn).zIndex > +getComputedStyle(c).zIndex, full: Math.abs(c.clientWidth - m.clientWidth) < 2 && Math.abs(c.clientHeight - m.clientHeight) < 2 } : null; });
      ok(/VICTORY|wins?!/i.test(m) && d && d.first && d.under && d.full, `${name}: the result window opens (${m}) and the show goes on behind it, over its dark veil`, { m, d });
      await sleep(Math.max(0, 1900 - (await now()).t * 1000));
      const c = await now(), L = await lit();
      ok(c.cv && Math.abs((c.rec[0] || 0) - 0.9) < 0.01 && c.plays >= 1 && c.b >= 1 && L > 30, `${name}: the owner's recording starts at 0.9 s of the show (it really plays), the first shell has burst on its first bang, the sky is lit`, { c, L });
      await shot(name.replace(/\W+/g, "_"));
      if (opts.stop) await p.evaluate(new Function(opts.stop)); else ok(!!(await clickBtn(opts.key || "^Menu$")), `${name}: the window's key`);
      await sleep(400);
      const e = await now();
      ok(!e.cv && !e.el && e.stop >= 1, `${name}: ${opts.stopWhat || "Menu"} stops the show and its sound`, e);
    };
    const lose = async (name, open, end) => {
      await reset(); await p.evaluate(new Function(open)); await sleep(400); await p.evaluate(new Function(end)); await sleep(1700);
      const e = await now(); ok(!e.cv && !e.el && !e.rec.length && !e.plays, `${name}: a loss starts no show`, e);
    };
    const PL = `[{ name: "Me", avatar: 5, frame: 0 }, { name: "Bot", avatar: 3, frame: 12 }]`;

    const PART = process.env.PART || "", html = fs.readFileSync(path.join(DIR, "index.html"), "utf8");
    if (PART !== "2") {
    // ------------------------------------------------------------------ checkers (against a bot; "Play again" also stops it)
    await game("checkers", "shScr", `shOpen({ mode: "bot", lv: "easy", my: 1, pl: ${PL} });`, `shFinish({ winner: SHU.my, why: "stuck" });`);
    await game("checkers, Play again", "shScr", `shOpen({ mode: "bot", lv: "easy", my: 1, pl: ${PL} });`, `shFinish({ winner: SHU.my, why: "stuck" });`, { key: "Play again", stopWhat: "Play again (a new match)" });
    ok(await p.evaluate(() => SHU.on && !SHU.fin && document.getElementById("shScr").classList.contains("on")), "checkers: Play again opens the next match");
    await lose("checkers", `shOpen({ mode: "bot", lv: "easy", my: 1, pl: ${PL} });`, `shFinish({ winner: -SHU.my, why: "stuck" });`);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); shClose(); });
    // one phone, two people: whoever wins, the show
    await game("checkers, one phone", "shScr", `shOpen({ mode: "local", pl: ${PL} });`, `shFinish({ winner: -1, why: "stuck" });`);

    // ------------------------------------------------------------------ chess (the magic board; the 3D Wizard hall ends in the same mcFinish)
    await game("chess", "mcScr", `mcOpen({ mode: "bot", lv: "easy", my: 1, pl: ${PL} });`, `mcFinish({ winner: MCU.my, why: "mate" });`);
    await lose("chess", `mcOpen({ mode: "bot", lv: "easy", my: 1, pl: ${PL} });`, `mcFinish({ winner: -MCU.my, why: "mate" });`);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); mcClose(); });
    ok(await p.evaluate(() => /mcFinish\(G\.over\)/.test(String(wzAfter)) && /mcFinish\(G\.over\)/.test(String(wzEndNow))), "chess: the 3D Wizard hall's end is the same mcFinish (its win has the show too)");

    // ------------------------------------------------------------------ air hockey: against a bot, then online (arcOnEnd)
    await game("hockey", "hkScr", `hkOpen({ mode: "bot", lv: "easy", to: 1 });`, `HK.sc = [1, 0]; hkFinish();`);
    await lose("hockey", `hkOpen({ mode: "bot", lv: "easy", to: 1 });`, `HK.sc = [0, 1]; hkFinish();`);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); hkClose(); });
    await game("hockey online", "hkScr", `hkOpen({ mode: "local", to: 3 }); ARO.on = true; ARO.game = "hockey"; ARO.room = "r9"; ARO.my = 1; ARO.ended = "";`, `HK.sc = [1, 3]; arcOnEnd({ room: "r9", winner: 1, why: "score" });`,
      { late: 1, stop: `ARO.on = false;`, stopWhat: "leaving the room" });
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); hkClose(); });
    await lose("hockey online", `hkOpen({ mode: "local", to: 3 }); ARO.on = true; ARO.game = "hockey"; ARO.room = "r10"; ARO.my = 1; ARO.ended = "";`, `arcOnEnd({ room: "r10", winner: 0, why: "score" });`);
    await p.evaluate(() => { ARO.on = false; document.getElementById("modal").classList.remove("on"); hkClose(); });

    // ------------------------------------------------------------------ Mafia: my side won (the server's last view: mfSfx, then mfOver)
    const MF = (role, winner, room) => `mfEnsure().classList.add("on"); MFX.on = true; MFX.room = "${room}"; MFX.seats = [{ name: "Azizjon", avatar: 1 }, { name: "Ali", avatar: 2 }, { name: "Vali", avatar: 3 }]; MFX.pay = null; MFX.stake = 0;
      window.__mfv = { phase: "over", day: 3, until: Date.now(), winner: "${winner}", role: "${role}", you: 0, roles: ["${role}", "mafia", "citizen"], log: [] };`;
    await game("mafia", "mfScr", MF("doctor", "town", "m1"), `MFX.v = __mfv; mfSfx(__mfv); setTimeout(mfOver, 900);`);
    await lose("mafia", MF("mafia", "town", "m2"), `MFX.v = __mfv; mfSfx(__mfv); setTimeout(mfOver, 900);`);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); mfClose(); });

    // ------------------------------------------------------------------ the billiard cup won: the ceremony's stage, then the result window
    await reset();
    await p.evaluate(() => { const c = ALL_CUPS[0]; cupCeremony(c, c.prize, 100, () => resultModal(true, `${T(c.name)} — ${T("Siz chempionsiz!")} 👑`, mePlayer(), c.prize, [{ label: T("Menyu"), cls: "green", fn: () => toMenu() }])); });
    await sleep(1000);
    ok(!(await now()).cv, "the cup: nothing before the cup has risen (the show starts with the win jingle, at 1.5 s)");
    await sleep(1000);
    const c1 = await now(), st = await p.evaluate(() => { const el = document.getElementById("cupCer"), c = document.getElementById("ldFw"); if (!el || !c) return null; const kids = [...el.children], i = kids.indexOf(c), R = c.getBoundingClientRect(), go = el.querySelector(".ccgo").getBoundingClientRect(), tt = el.querySelector(".cctitle").getBoundingClientRect(), hit = document.elementFromPoint(go.left + go.width / 2, go.top + go.height / 2);
      return { inStage: c.parentNode === el, afterGlow: kids[i - 1] && kids[i - 1].classList.contains("ccglow"), beforeTitle: kids.indexOf(el.querySelector(".cctitle")) > i && kids.indexOf(el.querySelector(".cccup")) > i, z: getComputedStyle(c).zIndex, full: Math.abs(R.width - innerWidth) < 2 && Math.abs(R.height - innerHeight) < 2, key: !!hit && hit.classList.contains("ccgo"), fits: tt.top >= -1 && go.bottom <= innerHeight + 1 }; });
    ok(c1.cv && c1.n >= 1 && st && st.inStage && st.afterGlow && st.beforeTitle && st.z === "auto" && st.full, "the cup: the show runs on the ceremony's stage, over its rays, under its title and cup", { c1, st });
    await sleep(700);
    const c2 = await now(), L2 = await lit();
    ok(Math.abs((c2.rec[0] || 0) - 0.9) < 0.01 && c2.plays >= 1 && c2.b >= 1 && L2 > 30, "the cup: the owner's recording plays, the shells burst", { c2, L2 });
    ok(st.key && st.fits, "the cup on a phone held flat (915 x 412): the stage fits - the title is on the screen, the 'Continue' key too, and it takes the finger (the stage was not zoomed: the key was below the screen)", st);
    await sleep(500); await shot("cup_stage");
    await p.evaluate(() => document.querySelector("#cupCer .ccgo").click()); await sleep(700);
    const c3 = await now(), m3 = await modalOn(), d3 = await p.evaluate(() => { const c = document.getElementById("ldFw"), m = document.getElementById("modal"); return { first: !!c && m.firstChild === c, stage: !!document.getElementById("cupCer") }; });
    ok(c3.cv && !c3.stop && /VICTORY/i.test(m3) && d3.first && !d3.stage && c3.rec.length === 1, "the cup: 'Continue' closes the stage, the show goes on behind the result window (its sound too)", { c3, m3, d3 });
    await sleep(900); await shot("cup_result");
    await clickBtn("^Menu$"); await sleep(400);
    const c4 = await now(); ok(!c4.cv && !c4.el && c4.stop >= 1, "the cup: Menu stops the show and its sound", c4);
    }
    if (PART !== "1") {
    // ------------------------------------------------------------------ billiards 1 vs 1 (the owner, Dec 22: "Keyin 1vs1 oynagandayam yutsa salyut otilaydigon qil"): the table, then the result screen (#res) or the result window
    const bill = async (name, open, end, o = {}) => {
      await reset(); await p.evaluate(() => { $("modal").classList.remove("on"); toMenu("home"); }); await sleep(200); await p.evaluate(new Function(open)); await sleep(700);
      await p.evaluate(new Function(end)); await sleep(450);
      const a = await now(), top = await p.evaluate(() => { const c = document.getElementById("ldFw"); return c ? { pe: getComputedStyle(c).pointerEvents, z: +getComputedStyle(c).zIndex, game: mode } : null; });
      ok(a.cv && a.par === "BODY" && a.n >= 1 && top && top.pe === "none" && top.z > 1000 && top.game === "game", `${name}: a win starts the show at once over the table (a rocket is up; the canvas takes no finger)`, { a, top });
      await shot("bill_" + name.replace(/\W+/g, "_") + "_table");
      const at = o.win ? "modal" : "res"; for (let i = 0; i < 40 && !(await p.evaluate(i => document.getElementById(i).classList.contains("on"), at)); i++) await sleep(100);
      await sleep(Math.max(150, 2150 - (await now()).t * 1000));
      const look = () => p.evaluate(i => { const c = document.getElementById("ldFw"), m = document.getElementById(i); if (!c) return null; const R = c.getBoundingClientRect(), k = [...m.querySelectorAll("#resBtns button,#mBtns button")].filter(b => b.offsetWidth).pop(), r = k.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { par: c.parentNode.id, on: m.classList.contains("on"), full: Math.abs(R.width - innerWidth) < 3 && Math.abs(R.height - innerHeight) < 3, px: [c.clientWidth, c.clientHeight, innerWidth, innerHeight], key: !!h && k.contains(h), hit: h ? h.tagName + "#" + h.id + "." + h.className : "", kt: k.textContent + Math.round(r.left) + "," + Math.round(r.top), under: i === "res" ? getComputedStyle(c).zIndex === "-1" : +getComputedStyle(m.querySelector(".panel")).zIndex > +getComputedStyle(c).zIndex, scroll: m.scrollHeight - m.clientHeight }; }, at);
      let d = await look(); for (let i = 0; i < 25 && d && !d.key; i++) { await sleep(120); d = await look(); }   // (the result screen's keys pop in one after another)
      const c = await now(), L = await lit();
      ok(d && d.par === at && d.on && d.full && d.key && d.under, `${name}: the result opens and the show goes on behind it, over the whole screen; its keys take the finger`, d);
      ok(Math.abs((c.rec[0] || 0) - 0.9) < 0.01 && c.plays >= 1 && c.b >= 1 && L > 30, `${name}: the owner's recording plays from 0.9 s of the show, the shells burst, the sky is lit`, { c, L });
      await sleep(o.long || 900); await shot("bill_" + name.replace(/\W+/g, "_") + "_result");
      if (o.long) {   // the dim demo match under the show stands still (a weak phone's strength is for the show); without the show it goes on
        const cnt = () => p.evaluate(() => new Promise(r => { const R = render; let n = 0; render = function () { n++; return R.apply(this, arguments); }; setTimeout(() => { render = R; r(n); }, 700); })), a1 = await cnt(), keep = await p.evaluate(() => { const c = LDFW.cv; LDFW.cv = null; window.__c = c; return !!c; }), a2 = await cnt(); await p.evaluate(() => { LDFW.cv = __c; LDFW.raf = requestAnimationFrame(ldFwFrame); });
        ok(keep && a1 <= 1 && a2 >= 5, `${name}: the demo match behind the result is not drawn while the show runs, and is drawn without it`, { a1, a2 }); }
      if (o.long) { const x = await now(); ok(x.cv && x.b >= 8 && x.plays === 2 && !x.stop, `${name}: ...and goes on (the recording a second time) while the result is looked at`, x); }
      await p.evaluate(k => { const b = [...document.querySelectorAll("#res.on #resBtns button,#modal.on #mBtns button")].filter(x => x.offsetWidth).find(x => new RegExp(k).test(x.className + " " + x.textContent)); b.click(); }, o.key || "back|Menu"); await sleep(400);
      const e = await now(); ok(!e.cv && !e.el && e.stop >= 1, `${name}: ${o.what || "Menu"} stops the show and its sound`, e);
    };
    const billLose = async (name, open, end) => { await reset(); await p.evaluate(() => { $("modal").classList.remove("on"); toMenu("home"); }); await sleep(200); await p.evaluate(new Function(open)); await sleep(500); await p.evaluate(new Function(end)); await sleep(2300); const e = await now(); ok(!e.cv && !e.el && !e.rec.length && !e.plays, `${name}: no show`, e); };
    const BOT = `startMatch("ai", CITIES[0], botPlayer(1, 4), null, 1);`, NET = `Net.send = () => {}; startMatch("ai", CITIES[1], Object.assign(botPlayer(3, 5), { isAI: false, remote: true }), { seat: 0, first: 0, seed: 7, room: "t1" }, 1);`;
    await bill("online", NET, `endGame(0, "test");`, { long: 8500 });
    await bill("bot", `window.__vs = vsScreen; vsScreen = () => {}; ` + BOT, `endGame(0, "test");`, { key: "Play again|green|blue", what: "Play again / the next table" });
    await bill("one phone", `vsScreen = __vs; startMatch("pvp", CITIES[0], null, null, 1);`, `endGame(1, "test");`, { win: 1 });
    await bill("9-ball, a bot", `proStartBot("easy", "nine");`, `endGame(0, "test");`, { win: 1 });
    await bill("9-ball, two people", `proStartNineHot();`, `endGame(1, "test");`, { win: 1 });
    await billLose("a match lost to a bot", BOT, `endGame(1, "test");`);
    await billLose("an online match lost", NET, `endGame(1, "test");`);
    // leaving the table before the result opens; the shot analysis on the result screen: it is quiet there
    await reset(); await p.evaluate(new Function(`$("modal").classList.remove("on"); toMenu("home"); ${BOT}`)); await sleep(500); await p.evaluate(() => endGame(0, "test")); await sleep(500); await p.evaluate(() => toMenu("home")); await sleep(300);
    { const e = await now(); ok(!e.cv && e.stop >= 1, "leaving the table stops the show", e); } await sleep(1500);
    await reset(); await p.evaluate(new Function(`$("modal").classList.remove("on"); toMenu("home"); ${BOT}`)); await sleep(500); await p.evaluate(() => { game.st = game.st || { shots: [] }; window.__g = game; endGame(0, "test"); }); await sleep(2200);
    ok((await now()).cv, "the show runs on the result screen..."); await p.evaluate(() => proShowAnalysis(__g)); await sleep(300); { const e = await now(); ok(!e.cv && e.stop >= 1, "...and the shot analysis stops it", e); }
    // the watcher's side and a cup's round are left alone
    ok(/if \(G\.type === "ai" \|\| G\.type === "pvp"\) blFwStart\(G\)/.test(html), "a cup's round and a watched match start no show (a cup's final has the ceremony's)");
    }

    ok(!errs.length, "no page errors", errs);
  } catch (e) { fail++; console.log("FAIL: crashed", e.message); }
  await b.close(); srv.close();
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
