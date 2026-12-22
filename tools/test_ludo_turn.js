#!/usr/bin/env node
// Ludo: whose dice spins, and what the screen says when a throw has no move or gives another turn:  node tools/test_ludo_turn.js   (about 1 minute; B8_ROOT=<repo copy>; SHOT=dir saves pictures)
// The owner (Dec 12): "when my turn comes and I tap, HIS dice spins ... after his token sent mine back to the yard I cannot play at all, my tap changes nothing,
// and the opponent silently throws 5, 6 times". The cause: the screen showed the state AFTER a throw before the throw itself - a throw with no move already
// had the next player's turn, so the dice jumped to the opponent's card and tumbled there (my throws looked like his). tools/ludo_turn_fix.py.
//  - my throw with no move (all my tokens in the yard): the dice tumbles in MY card, my card stays lit, the line "You need a 6 to bring a token out"; then the bot's card
//  - the bot's throw and move: its card stays lit and holds the dice until its token has moved; then mine
//  - the bot's throw with no move: "<bot>: no move", in its own card
//  - an extra turn: a 6 of mine -> "Extra turn!"; the bot's capture of my token -> "Captured" then "<bot>: extra turn", the dice in its card all along
//  - on my turn to throw, a tap on the board (on my token) throws the dice
//  - online (the server's states, lview): my throw with no move tumbles in my card too
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), SHOT = process.env.SHOT || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8ldt-")), P = +process.env.TEST_PORT || 8817, errs = [];
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, locale: "en-US", deviceScaleFactor: SHOT ? 2 : 1 }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 240)));
    await p.addInitScript(() => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Ali", tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 500, country: "UZ" })); });
    await p.goto(`http://localhost:${P}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 }); await sleep(800);
    const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(400);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on");
      // the dice of the next throws can be chosen (window.__force); a sampler writes, every 15 ms, which card is lit, where the dice is, the line on the board
      const o = ldRoll; window.__force = []; ldRoll = (G, d) => o(G, window.__force.length ? window.__force.shift() : d);
      window.__log = []; setInterval(() => { if (!LDU.on || !LDU.G) return; const ov = document.getElementById("ldScr"), d = document.getElementById("ldDice"), c = d.closest(".ld-card"), lit = ov.querySelectorAll(".ld-card.turn"), ban = document.getElementById("ldBan");
        window.__log.push({ t: Math.round(performance.now()), turn: LDU.G.turn, phase: LDU.G.phase, anim: LDU.anim, dice: c ? +c.dataset.s : -9, lit: lit.length === 1 ? +lit[0].dataset.s : -lit.length - 1, roll: d.classList.contains("roll"), ban: ban.classList.contains("on") ? ban.textContent : "", hint: document.getElementById("ldHint").textContent }); }, 15); });
    // a match against the bot, then the position of a test (the pending first turn of ldGo is cancelled: LDU.tok)
    const setup = (tok, turn) => p.evaluate(([tok, turn]) => { if (!LDU.on || LDU.mode !== "bot") ldGo({ mode: "bot", n: 2, gm: "classic" });
      LDU.tok++; LDU.on = true; LDU.anim = 0; LDU.rolling = 0; LDU.ov = {}; LDU.disp = null; const G = ldNew(2, "classic"); G.tok = tok; G.turn = turn; LDU.G = G; LDU.lastTurn = turn; LDU.pl[1].name = "Jasur";
      document.getElementById("ldBan").className = "ld-ban"; ldLoop(); ldTurn(); window.__log = []; }, [tok, turn]);
    const log = () => p.evaluate(() => window.__log.splice(0));
    const idle = (to = 12000) => p.waitForFunction(() => LDU.G && !LDU.anim && !LDU.rolling, null, { timeout: to }).catch(() => {});
    const H = 57;

    // ---------------------------------------------------------------- my throw with no move (one token home, three in the yard: a 6 is needed)
    await setup([[-1, -1, -1, H], [H, H, 20, -1]], 0); await sleep(300);
    const s0 = await p.evaluate(() => ({ dice: +document.getElementById("ldDice").closest(".ld-card").dataset.s, lit: +document.querySelector("#ldScr .ld-card.turn").dataset.s, hint: document.getElementById("ldHint").textContent }));
    ok(s0.dice === 0 && s0.lit === 0 && s0.hint === "Tap the dice", "my turn: my card is lit, the dice is in it, the line says Tap the dice", s0);
    await p.evaluate(() => { window.__force = [3, 2]; ldTapDice(); });   // (3: no move for me; 2: the bot's throw, its token 20 -> 22)
    await p.waitForFunction(() => LDU.G.turn === 1 && !LDU.anim && !LDU.rolling, null, { timeout: 8000 }).catch(() => {}); await sleep(120);   // (the sampler writes the moments after the throw: the bot throws 520 ms later)
    if (SHOT) await p.screenshot({ path: path.join(SHOT, "01_need6.png") });
    let L = await log(), from = L.findIndex(x => x.anim > 0), to = L.findIndex((x, i) => i > from && !x.anim), next = L.findIndex((x, i) => i > to && x.anim > 0);   // (a busy computer, a picture: the bot may have thrown already - the first throw of the log is mine, what comes after the pause is the bot's)
    let rest = []; if (from >= 0 && to > 0 && next > 0) { rest = L.slice(next); L = L.slice(0, next); }
    const mine = L.filter(x => x.anim > 0);
    ok(mine.length > 20 && mine.every(x => x.dice === 0 && x.lit === 0), "my throw (no move): ALL the time it is shown the dice tumbles in MY card and my card is lit (it jumped to the bot's card before the fix)", mine.filter(x => x.dice !== 0 || x.lit !== 0).slice(0, 3));
    ok(mine.some(x => x.roll), "the dice tumbled", mine.length);
    ok(L.some(x => x.ban === "You need a 6 to bring a token out"), "the line says why there is no move: a 6 is needed", [...new Set(L.map(x => x.ban))]);
    const after = L.filter(x => !x.anim && x.turn === 1);
    ok(after.length && after.every(x => x.dice === 1 && x.lit === 1), "then the turn is the bot's: its card is lit, the dice moves there", after.slice(0, 2));
    // the bot throws (2) and moves its token: its card holds the dice all along; then my turn
    await p.waitForFunction(() => LDU.G.turn === 0 && !LDU.anim && !LDU.rolling, null, { timeout: 8000 }).catch(() => {});
    L = rest.concat(await log()); const bot = L.filter(x => x.anim > 0);
    const bt = await p.evaluate(() => LDU.G.tok[1].join());
    ok(bt === "57,57,22,-1", "the bot threw 2 and moved its token 20 -> 22", bt);
    ok(bot.length > 10 && bot.every(x => x.dice === 1 && x.lit === 1), "the bot's throw and move: ITS card is lit and holds the dice until the token has moved (no jump to my card mid-move)", bot.filter(x => x.dice !== 1 || x.lit !== 1).slice(0, 3));
    const back = await p.evaluate(() => ({ dice: +document.getElementById("ldDice").closest(".ld-card").dataset.s, lit: +document.querySelector("#ldScr .ld-card.turn").dataset.s, hint: document.getElementById("ldHint").textContent }));
    ok(back.dice === 0 && back.lit === 0 && back.hint === "Tap the dice", "then my turn again: my card, the dice, Tap the dice", back);

    // ---------------------------------------------------------------- a tap on my token in the yard, on my turn to throw: the dice is thrown
    const tapTok = await p.evaluate(() => { const G = LDU.G, [x, y] = ldXY(G, 0, -1, 0), [gx, gy] = ldRot(x, y - 0.15, LDU.rot), r = LDU.cv.getBoundingClientRect(), c = (LDU.S / LDU.dpr) / 15; return [r.left + LDU.bx + gx * c, r.top + LDU.by + gy * c]; });
    await p.evaluate(() => { window.__force = [5]; });
    const hit = await p.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); el.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 7, clientX: x, clientY: y, bubbles: true, cancelable: true })); return el.id; }, tapTok);
    await sleep(120);
    const thrown = await p.evaluate(() => ({ anim: LDU.anim, rolling: LDU.rolling, dice: LDU.G.dice, ev: (LDU.G.ev || []).map(e => e.k).join() }));
    ok(hit === "ldCv" && (thrown.anim > 0 || thrown.rolling) && /roll/.test(thrown.ev), "a tap on my token in the yard on my turn to throw throws the dice (the owner tapped his token and nothing happened)", { hit, thrown });
    await idle(); await sleep(200); await log();

    // ---------------------------------------------------------------- the bot's throw with no move: said, in its own card
    await setup([[10, H, H, -1], [H, H, -1, -1]], 1);
    await p.evaluate(() => { window.__force = [4]; });
    await p.waitForFunction(() => LDU.G.turn === 0 && LDU.G.phase === "roll" && !LDU.anim && !LDU.rolling, null, { timeout: 8000 }).catch(() => {});
    L = await log(); const bn = L.filter(x => x.anim > 0);
    ok(bn.length > 10 && bn.every(x => x.dice === 1 && x.lit === 1), "the bot's throw with no move: shown in ITS card", bn.filter(x => x.dice !== 1 || x.lit !== 1).slice(0, 3));
    ok(L.some(x => x.ban === "Jasur: no move"), "the line: Jasur: no move", [...new Set(L.map(x => x.ban))]);

    // ---------------------------------------------------------------- my 6: the token moves, then "Extra turn!" and the dice stays mine
    await setup([[10, H, H, H], [H, H, -1, -1]], 0); await sleep(200);
    await p.evaluate(() => { window.__force = [6]; ldTapDice(); });   // (one token out, the others home: the only move is played for me)
    await p.waitForFunction(() => LDU.G.tok[0][0] === 16 && LDU.G.phase === "roll" && !LDU.anim && !LDU.rolling, null, { timeout: 8000 }).catch(() => {});
    if (SHOT) await p.screenshot({ path: path.join(SHOT, "02_extra.png") });
    L = await log();
    ok(L.some(x => x.ban === "Extra turn!"), "after my 6 the line says Extra turn!", [...new Set(L.map(x => x.ban))]);
    ok(L.every(x => x.dice === 0 && x.lit === 0), "the dice and the lit card stay mine (the 6, the move, the extra turn)", L.filter(x => x.dice !== 0 || x.lit !== 0).slice(0, 3));
    const ex = await p.evaluate(() => ({ turn: LDU.G.turn, hint: document.getElementById("ldHint").textContent }));
    ok(ex.turn === 0 && ex.hint === "Tap the dice", "and I throw again", ex);

    // ---------------------------------------------------------------- the bot captures my token: "Your token was captured!", then "Jasur: extra turn", its dice all along
    // (yellow starts on square 26: its token at 2 is on square 28; my red token at 30 is on square 30, not a safe one; the bot throws 2)
    await setup([[30, H, H, -1], [2, H, H, -1]], 1);
    await p.evaluate(() => { window.__force = [2, 1]; });
    await p.waitForFunction(() => LDU.G.tok[0][0] === -1 && LDU.G.turn === 1 && LDU.G.phase === "roll" && !LDU.anim && !LDU.rolling, null, { timeout: 8000 }).catch(() => {});
    L = await log();
    const bans = [...new Set(L.map(x => x.ban).filter(Boolean))];
    ok(bans.includes("Your token was captured!") && bans.includes("Jasur: extra turn") && bans.indexOf("Your token was captured!") < bans.indexOf("Jasur: extra turn"), "the capture is said, then why the bot throws again", bans);
    const cap = L.filter(x => x.anim > 0);
    ok(cap.length > 10 && cap.every(x => x.dice === 1 && x.lit === 1), "the bot's capture: its card and its dice all along", cap.filter(x => x.dice !== 1 || x.lit !== 1).slice(0, 3));
    const capT = L.filter(x => x.ban === "Your token was captured!").map(x => x.t), extT = L.filter(x => x.ban === "Jasur: extra turn").map(x => x.t);
    ok(capT.length && extT.length && capT[capT.length - 1] - capT[0] >= 550, "the capture line stays on long enough to be read before the next one", { cap: capT.length && capT[capT.length - 1] - capT[0] });
    // the bot throws again (1) and moves; then it is my turn, and with every token in the yard or home the board waits for my dice (my tap is not lost)
    await p.waitForFunction(() => LDU.G.turn === 0 && LDU.G.phase === "roll" && !LDU.anim && !LDU.rolling, null, { timeout: 8000 }).catch(() => {});
    const mt = await p.evaluate(() => ({ turn: LDU.G.turn, mine: ldMine(0), go: document.getElementById("ldDice").classList.contains("go"), hint: document.getElementById("ldHint").textContent, dice: +document.getElementById("ldDice").closest(".ld-card").dataset.s }));
    ok(mt.turn === 0 && mt.mine && mt.go && mt.hint === "Tap the dice" && mt.dice === 0, "after the capture my turn comes: my dice is lit and waits for my tap", mt);
    await p.evaluate(() => { window.__force = [6]; ldTapDice(); });
    await p.waitForFunction(() => LDU.G.tok[0].some(q => q === 0) && !LDU.anim && !LDU.rolling, null, { timeout: 8000 }).catch(() => {});
    const out6 = await p.evaluate(() => LDU.G.tok[0].join());
    ok(/(^|,)0(,|$)/.test(out6), "and a 6 brings my token out again (I CAN play after the capture)", out6);

    // ---------------------------------------------------------------- online: the server's state after my throw with no move (the turn already the other's)
    const on = await p.evaluate(async () => {
      ldClose(); LDU.net = { room: "r1", seat: 0, seq: 0, until: 0, skew: 0, stake: 0, bot: [false, true], turn: 15000, part: 0 };
      LDU.pl = [{ name: "Ali", avatar: 1, frame: 0, cc: "UZ" }, { name: "Bot", avatar: 2, frame: 0, cc: "TR" }];
      LDU.G = ldNew([0, 2], "classic"); LDU.rot = (3 - LDU.G.cols[0] + 4) % 4; ldGo({ mode: "online", n: 2, gm: "classic" });
      const G = ldNew([0, 2], "classic"); G.tok = [[-1, -1, -1, 57], [57, 57, 20, -1]]; G.turn = 0; G.ev = [];
      ldView({ room: "r1", seq: 1, g: ldCopy(G), now: Date.now(), until: Date.now() + 15000 }); await new Promise(r => setTimeout(r, 300));
      const before = { dice: +document.getElementById("ldDice").closest(".ld-card").dataset.s, mine: ldMine(LDU.G.turn) };
      window.__log = []; ldRoll(G, 3); ldView({ room: "r1", seq: 2, g: ldCopy(G), now: Date.now(), until: 0 });
      await new Promise(r => setTimeout(r, 2200)); return { before, log: window.__log.splice(0) };
    });
    const onA = on.log.filter(x => x.anim > 0);
    ok(on.before.dice === 0 && on.before.mine, "online: my turn, the dice in my card", on.before);
    ok(onA.length > 20 && onA.every(x => x.dice === 0 && x.lit === 0), "online: the server's no-move throw of mine is shown in MY card (the state already had the bot's turn)", onA.filter(x => x.dice !== 0 || x.lit !== 0).slice(0, 3));
    ok(on.log.some(x => x.ban === "You need a 6 to bring a token out"), "online: the line says a 6 is needed", [...new Set(on.log.map(x => x.ban))]);
    ok(on.log.length && on.log[on.log.length - 1].dice === 1 && on.log[on.log.length - 1].lit === 1, "online: then the bot's card", on.log.slice(-1));

    // ---------------------------------------------------------------- the lines in every language: translated, and the long one fits on a small phone
    const tr = await p.evaluate(() => { const out = {}, L0 = LANG; for (const l of ["uz", "en", "ru", "tr", "es", "pt", "ar", "id", "hi", "fr", "de", "ko", "ja", "zh", "th", "vi"]) { LANG = l; out[l] = [T("Tosh chiqarish uchun 6 kerak"), TT("{0}: yurish yo'q", "J"), T("Yana navbat!"), TT("{0}: yana navbat", "J")]; } LANG = L0; return out; });
    const bad = Object.entries(tr).filter(([l, a]) => l !== "uz" && a.some((s, i) => s === tr.uz[i]));
    ok(!bad.length, "the four new lines are translated into the 15 languages", bad.slice(0, 3));
    await p.setViewportSize({ width: 640, height: 300 }); await sleep(400);
    await p.evaluate(() => { LANG = "de"; ldBan(T("Tosh chiqarish uchun 6 kerak"), "bad msg", 3000); LANG = "en"; }); await sleep(600);
    const fit = await p.evaluate(() => { const r = document.getElementById("ldBan").getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth, t: document.getElementById("ldBan").textContent }; });
    if (SHOT) await p.screenshot({ path: path.join(SHOT, "03_de_small.png") });
    ok(fit.l >= 0 && fit.r <= fit.w, "the long line (German) fits on a 640 x 300 screen (it wraps)", fit);
    ok(!errs.length, "no page errors", errs);
  } catch (e) { fail++; console.log("FAIL: exception", e.message); }
  finally { await b.close(); srv.kill(); }
  console.log(`ludo turn: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
