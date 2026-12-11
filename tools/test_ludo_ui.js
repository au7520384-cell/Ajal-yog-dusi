#!/usr/bin/env node
// Ludo on the page, end to end:  node tools/test_ludo_ui.js   (B8_ROOT=<repo copy>; SHOT=dir saves pictures; about 3 minutes; the real server + 2 Chromium phones, 915 x 412)
// The owner (Dec 10): "take the table tennis out, put Ludo in: 2 or 4 players, modes, entry / win coins, an online search like shashka / chess / mafia / hockey, the ads like the billiards".
//  - the way in: the Ludo card of the row of five (mini-games) opens the list (against bots 2 / 4, one phone, online); a bot row asks the mode (classic / quick / kill, as rows)
//  - against a bot: the screen (board, two cards, the dice), a TAP on the dice throws it, a tap on a lit token moves it, the bot plays its turns; the match ends with the result window
//  - online: the Online row opens the room window with the chips of the players (2 / 4) and the mode; the host makes a room, the friend types the code in the 🔑 box; Start opens the Ludo screen on both phones;
//    each phone taps only on its own turn (the server throws the dice and moves the tokens: lact / lview); both phones show the same board all the way; the result window on both; the weekly board counts the win
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), SHOT = process.env.SHOT || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8ldui-")), P = +process.env.TEST_PORT || 8816, base = `http://localhost:${P}`, errs = [];
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, LUDO_SCALE: "0.5", BROOM_GRACE_MS: "20000" }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch();
  const mk = async name => {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, locale: "en-US", deviceScaleFactor: SHOT ? 2 : 1 }), p = await ctx.newPage(); p._ctx = ctx;
    p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 240)));
    await p.addInitScript(n => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 50000, country: n === "Alice" ? "UZ" : "TR" })); }, name);
    await p.goto(base + "/", { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 }); await sleep(800);
    const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(500);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); try { checkAch(); } catch (e) {} }); await sleep(900);
    await p.evaluate(() => { window.__toasts = []; window.toast = (i, t) => { window.__toasts.push(String(t)); }; Net.ensure().then(() => Net.connect()); });
    p._name = name; return p;
  };
  const until = async (fn, to = 15000, step = 200) => { const t0 = Date.now(); while (Date.now() - t0 < to) { if (await fn()) return true; await sleep(step); } return false; };
  const shot = (p, n) => SHOT ? p.screenshot({ path: path.join(SHOT, n + ".png") }) : 0;
  const modal = p => p.evaluate(() => document.getElementById("modal").classList.contains("on") ? { t: document.getElementById("mTitle").textContent, txt: (document.getElementById("mText") || {}).textContent || "", btns: [...document.querySelectorAll("#mBtns button")].map(x => x.textContent) } : null);
  const clickBtn = (p, re) => p.evaluate(r => { const bt = [...document.querySelectorAll("#mBtns button")].find(x => new RegExp(r, "i").test(x.textContent)); if (bt) bt.click(); return !!bt; }, re);
  // a finger on the Ludo screen: what is under the point gets the pointerdown (the dice, or the board's canvas at a token)
  const tapAt = (p, x, y) => p.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); if (!el) return ""; el.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 61, clientX: x, clientY: y, bubbles: true, cancelable: true })); el.dispatchEvent(new PointerEvent("pointerup", { pointerId: 61, clientX: x, clientY: y, bubbles: true, cancelable: true })); return el.id || el.className; }, [x, y]);
  const state = p => p.evaluate(() => { const G = LDU.G; if (!G) return null; const d = document.getElementById("ldDice").getBoundingClientRect();
    const tokAt = t => { const s = G.turn, [x, y] = ldXY(G, s, G.tok[s][t], t), [gx, gy] = ldRot(x, y - 0.15, LDU.rot), r = LDU.cv.getBoundingClientRect(), c = (LDU.S / LDU.dpr) / 15; return [r.left + LDU.bx + gx * c, r.top + LDU.by + gy * c]; };
    return { on: LDU.on, mode: LDU.mode, turn: G.turn, phase: G.phase, over: G.over, mine: ldMine(G.turn), busy: !!(LDU.anim || LDU.sent || LDU.rolling || LDU.pumping || LDU.q.length), hl: LDU.hl.slice(), tok: G.tok.map(t => t.join()).join("|"), no: G.no,
      dice: [d.left + d.width / 2, d.top + d.height / 2, d.width > 10 && getComputedStyle(document.getElementById("ldDice")).visibility !== "hidden"], pos: LDU.hl.map(tokAt), seat: LDU.net ? LDU.net.seat : 0 }; });
  // one step of a player on his own turn: the dice, or a lit token (the first one); returns what it tapped
  const act = async p => {
    const s = await state(p); if (!s || !s.on || s.over || !s.mine || s.busy) return "";
    if (s.phase === "roll" && s.dice[2]) { const hit = await tapAt(p, s.dice[0], s.dice[1]); return "roll:" + hit; }
    if (s.phase === "move" && s.hl.length && s.pos.length) { const [x, y] = s.pos[0]; const hit = await tapAt(p, x, y); return "move:" + hit; }
    return "";
  };
  try {
    const A = await mk("Alice"), B = await mk("Bob");

    // ------------------------------------------------------------------ the way in: the Ludo card of the row of five, the list, the mode
    await A.evaluate(() => toMenu("mini")); await sleep(800);
    await A.evaluate(() => document.querySelector("#miniRow5 .mr-ban").scrollIntoView({ block: "center" })); await sleep(300);
    const card = await A.evaluate(() => { const k = document.querySelector('#miniRow5 .mr-pan[data-hk="ludo"]'); if (!k) return null; const r = k.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { label: k.getAttribute("aria-label"), hit: hit === k, w: r.width }; });
    ok(card && card.label === "Ludo" && card.hit && card.w > 30, "the row of five has the Ludo key over the last card (a tap in its middle reaches it)", card);
    await A.evaluate(() => document.querySelector('#miniRow5 .mr-pan[data-hk="ludo"]').click()); await sleep(700);
    const list = await A.evaluate(() => ({ rows: [...document.querySelectorAll("#mExtra .pro-row")].map(r => r.dataset.id), title: document.getElementById("mTitle").textContent }));
    ok(list.rows.join() === "b2,b4,local,online" && /Ludo/.test(list.title), "the Ludo list: against bots 2 / 4 players, one phone, online", list);
    await shot(A, "01_list");
    await A.evaluate(() => document.querySelector('#mExtra [data-id="b2"]').click()); await sleep(600);
    const modes = await A.evaluate(() => [...document.querySelectorAll("#mExtra [data-gm]")].map(r => [r.dataset.gm, r.querySelector(".nm b").textContent, (r.querySelector(".pro-sub") || {}).textContent || ""]));
    ok(modes.map(m => m[0]).join() === "classic,quick,kill,hunt,wall,blitz" && modes.every(m => m[1] && m[2].length > 10), "a bot row asks the mode: six rows (classic / quick / kill / hunt / wall / blitz), each with its name and what is different", modes);
    await shot(A, "02_modes");

    // ------------------------------------------------------------------ against a bot (quick): the taps play the match to its end
    await A.evaluate(() => document.querySelector('#mExtra [data-gm="quick"]').click());
    ok(await until(() => A.evaluate(() => LDU.on && LDU.mode === "bot" && LDU.n === 2 && LDU.gm === "quick" && document.getElementById("ldScr").classList.contains("on")), 8000), "the quick mode against one bot opens the Ludo screen");
    { const ui = await A.evaluate(() => ({ cards: [...document.querySelectorAll("#ldScr .ld-card")].filter(c => getComputedStyle(c).display !== "none" && c.getBoundingClientRect().width > 20).length, names: [...document.querySelectorAll("#ldScr .ld-card .ld-nm b")].map(x => x.textContent).filter(Boolean), cv: [LDU.cv.width, LDU.cv.height] }));
      ok(ui.cards === 2 && ui.names.includes("Alice") && ui.cv[0] > 200, "two players' cards (mine: Alice) and the board", ui); }
    await sleep(1200); await shot(A, "03_bot_start");
    { let taps = 0, rolls = 0, moves = 0; const t0 = Date.now();
      while (Date.now() - t0 < 300000) { const s = await state(A); if (!s || s.over) break; const a = await act(A); if (a) { taps++; if (a.startsWith("roll")) rolls++; else moves++; } await sleep(a ? 250 : 120); }   // (about a minute; the last square wants an exact roll: give it time)
      const s = await state(A); ok(s && s.over && s.over.why === "home", "the match against the bot is played to its end (a token home)", s && (s.over || { tok: s.tok, no: s.no, turn: s.turn, phase: s.phase, busy: s.busy, secs: Math.round((Date.now() - t0) / 1000) }));
      ok(rolls > 3, "my taps on the dice threw it (" + rolls + " throws; " + moves + " taps on a lit token)", { rolls, moves });
      ok(await until(async () => { const m = await modal(A); return m && /VICTORY|DEFEAT/i.test(m.t) && m.btns.some(x => /Play again/i.test(x)); }, 6000), "the result window (VICTORY / DEFEAT, Play again, Menu)", await modal(A));
      await shot(A, "04_bot_result"); await clickBtn(A, "Menu"); await sleep(500);
      ok(await A.evaluate(() => !LDU.on && !document.getElementById("ldScr").classList.contains("on")), "'Menu' closes the Ludo screen"); }

    // ------------------------------------------------------------------ online: the room window, a room for a friend, his code, Start
    await A.evaluate(() => { toMenu("mini"); ldPick(); }); await sleep(600);
    await A.evaluate(() => document.querySelector('#mExtra [data-id="online"]').click()); await sleep(800);
    const win = await A.evaluate(() => ({ on: document.getElementById("brRoom").classList.contains("on"), head: document.querySelector("#brRoom .tn-head b").textContent, n: [...document.querySelectorAll("#brRoom [data-ldn]")].map(x => x.dataset.ldn + (x.classList.contains("on") ? "*" : "")), m: [...document.querySelectorAll("#brRoom [data-ldm]")].map(x => x.dataset.ldm + (x.classList.contains("on") ? "*" : "")), keys: [...document.querySelectorAll("#brRoom .tn-act [data-a]")].map(x => x.dataset.a) }));
    ok(win.on && /Ludo · Online/.test(win.head) && win.n.join() === "2,4*" && win.m.join() === "classic*,quick,kill,hunt,wall,blitz" && win.keys.includes("create") && win.keys.includes("ldsearch"), "the Online row opens the Ludo room window: the players (2 / 4*), the six modes (classic* / quick / kill / hunt / wall / blitz), 'Open a room' and 'Find opponents'", win);
    await A.evaluate(() => document.querySelector('#brRoom [data-ldn="2"]').click()); await sleep(200); await A.evaluate(() => document.querySelector('#brRoom [data-ldm="quick"]').click()); await sleep(200);
    ok(await A.evaluate(() => document.querySelector('#brRoom [data-ldn="2"]').classList.contains("on") && document.querySelector('#brRoom [data-ldm="quick"]').classList.contains("on")), "a tap chooses 2 players and the quick mode");
    await shot(A, "05_room_window");
    await A.evaluate(() => document.querySelector('#brRoom [data-a="create"]').click());
    ok(await until(() => A.evaluate(() => /^[A-Z2-9]{4}$/.test((document.querySelector("#brRoom .tn-codev") || {}).textContent || "")), 8000), "the room is made: its 4-letter code");
    const code = await A.evaluate(() => document.querySelector("#brRoom .tn-codev").textContent);
    { const r = await A.evaluate(() => ({ info: (document.querySelector("#brRoom .ld-rinfo") || {}).textContent || "", seats: document.querySelectorAll("#brRoom .ld-rs").length, free: document.querySelectorAll("#brRoom .ld-rs.free").length, R: BR.R && { max: BR.R.max, mode: BR.R.mode } }));
      ok(r.R && r.R.max === 2 && r.R.mode === "quick" && r.seats === 2 && r.free === 1 && /2/.test(r.info), "the room: 2 seats (one free), the quick mode, said in the window", r); }
    await B.evaluate(() => { toMenu("menu"); }); await sleep(400); await B.evaluate(() => document.getElementById("codeBtn").click()); await sleep(500);
    await B.evaluate(c => { document.querySelector("#brRoom .tn-code").value = c.toLowerCase(); document.querySelector('#brRoom [data-a="join"]').click(); }, code);
    ok(await until(async () => (await Promise.all([A, B].map(p => p.evaluate(() => document.querySelectorAll("#brRoom .ld-rs:not(.free)").length)))).every(n => n === 2), 10000), "the friend types the code in the 🔑 box: both phones show the two seats taken in the Ludo room window");
    ok(await B.evaluate(() => /Ludo/.test(document.querySelector("#brRoom .tn-head b").textContent) && !document.querySelector('#brRoom [data-a="start"]')), "...the friend's window is Ludo's too, and only the host has Start");
    await shot(B, "06_room_joined");
    await A.evaluate(() => document.querySelector('#brRoom [data-a="start"]').click());
    ok(await until(async () => (await Promise.all([A, B].map(p => p.evaluate(() => LDU.on && LDU.mode === "online" && !!LDU.net && document.getElementById("ldScr").classList.contains("on"))))).every(Boolean), 10000), "Start opens the Ludo screen on both phones");
    const seats = await Promise.all([A, B].map(p => p.evaluate(() => LDU.net.seat)));
    ok(seats.sort().join() === "0,1", "the two phones have the two seats", seats);
    { const c = await Promise.all([A, B].map(p => p.evaluate(() => ({ rot: LDU.rot, my: LDU.G.cols[LDU.net.seat], names: LDU.pl.map(x => x.name) }))));
      ok(c[0].names.join() === c[1].names.join() && c[0].names.includes("Alice") && c[0].names.includes("Bob"), "both phones list the same two players", c);
      ok(c.every(x => (x.rot + x.my) % 4 === 3), "each phone turns the board so that ITS colour is the bottom-left corner", c); }
    await sleep(1500); await shot(A, "07_online_A"); await shot(B, "08_online_B");
    // a finger reaches every key (the board's canvas fills the screen: the keys, the cards and the dice must lie above it) and the column of keys stays clear of the corner cards
    { const k = await A.evaluate(() => { const out = {}; for (const sel of ['[data-a="x"]', '[data-a="snd"]', '[data-a="mic"]', '[data-a="spk"]', "#ldDice"]) { const e = document.querySelector("#ldScr " + sel), r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); out[sel] = r.width > 20 && !!t && (t === e || e.contains(t)); }
        const side = document.querySelector("#ldScr .ld-l").getBoundingClientRect(); out.clear = [...document.querySelectorAll("#ldScr .ld-card.on")].every(c => { const r = c.getBoundingClientRect(); return r.right <= side.left || r.left >= side.right || r.bottom <= side.top || r.top >= side.bottom; }); return out; });
      ok(Object.values(k).every(Boolean), "online: ✕, sound, mic, speaker and the dice are reached by a finger (above the board's canvas), the keys clear of the cards", k); }

    // ------------------------------------------------------------------ the match: each phone taps on its own turn only; the server plays it; the two boards agree
    { const tapped = { A: 0, B: 0 }, wrong = []; let diff = 0, checks = 0; const t0 = Date.now();
      while (Date.now() - t0 < 180000) {
        const [sa, sb] = await Promise.all([state(A), state(B)]);
        if (!sa || !sb) { await sleep(200); continue; }
        if (sa.over && sb.over) break;
        if (!sa.busy && !sb.busy && sa.no === sb.no) { checks++; if (sa.tok !== sb.tok || sa.turn !== sb.turn) diff++; }
        if (!sa.mine && !sa.busy && !sa.over && sa.phase === "roll") { const before = await state(A); await tapAt(A, before.dice[0], before.dice[1]); await sleep(150); const after = await A.evaluate(() => !!LDU.sent); if (after) wrong.push("A tapped out of turn and it was sent"); }
        const a = await act(A), bb = await act(B); if (a) tapped.A++; if (bb) tapped.B++;
        await sleep(a || bb ? 220 : 120);
      }
      const [sa, sb] = await Promise.all([state(A), state(B)]);
      ok(sa && sb && sa.over && sb.over && sa.over.why === "home" && sa.over.winner === sb.over.winner, "the online match is played to its end on both phones (the same winner, a token home)", [sa && sa.over, sb && sb.over]);
      ok(sa && sb && sa.tok === sb.tok, "...and both phones show the same last board", [sa && sa.tok, sb && sb.tok]);
      ok(checks > 10 && diff === 0, "all the way, whenever both phones were at rest on the same step, their boards were the same (" + checks + " checks)", { checks, diff });
      ok(tapped.A > 3 && tapped.B > 3, "both phones played by their own taps (the dice, the tokens)", tapped);
      ok(!wrong.length, "a tap on the dice when it is not my turn sends nothing", wrong);
      const ms = await Promise.all([A, B].map(p => until(async () => { const m = await modal(p); return m && /VICTORY|DEFEAT/i.test(m.t); }, 8000)));
      ok(ms.every(Boolean), "the result window on both phones");
      const ma = await modal(A), mb = await modal(B);
      ok(ma && mb && /VICTORY/i.test(ma.t) !== /VICTORY/i.test(mb.t), "one phone says VICTORY, the other DEFEAT", [ma && ma.t, mb && mb.t]);
      await shot(A, "09_online_result_A"); await shot(B, "10_online_result_B");
      const W = /VICTORY/i.test(ma.t) ? A : B, L = W === A ? B : A;
      await sleep(600); const gw = await Promise.all([W, L].map(p => p.evaluate(() => Net.api("/api/gboard?game=ludo").then(r => r.me ? r.me.gw : -1))));
      ok(gw[0] === 1 && gw[1] === 0, "the weekly Ludo board counts the win (the winner 1, the other 0)", gw);
      await clickBtn(W, "Menu"); await clickBtn(L, "Menu"); await sleep(600);
      ok(await A.evaluate(() => !LDU.on) && await B.evaluate(() => !LDU.on), "'Menu' closes the screen on both phones"); }
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} srv.kill(); process.exit(fail ? 1 : 0);
})();
