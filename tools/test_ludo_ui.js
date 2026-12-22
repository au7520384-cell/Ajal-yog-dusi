#!/usr/bin/env node
// Ludo on the page, end to end:  node tools/test_ludo_ui.js   (B8_ROOT=<repo copy>; SHOT=dir saves pictures; about 3 minutes; the real server + 2 Chromium phones, 915 x 412)
// The owner (Dec 10): "take the table tennis out, put Ludo in: 2 or 4 players, modes, entry / win coins, an online search like shashka / chess / mafia / hockey, the ads like the billiards".
//  - the way in: the Ludo card of the row of five (mini-games) opens the list (against bots 2 / 4, one phone, online); a bot row asks the mode in the owner's window (Dec 11: the gold emblem, six colored rows, the gold key; X / Back close it)
//  - against a bot: the screen (board, two cards, the dice), a TAP on the dice throws it, a tap on a lit token moves it, the bot plays its turns; the match ends with the result window
//  - online: the Online row opens the room window with the chips of the players (2 / 4) and the mode; the host makes a room, the friend types the code in the 🔑 box; Start opens the Ludo screen on both phones;
//    (Dec 11 (3)) I win: the fireworks over the board, then behind the result window; its keys work; Menu / Play again stop it
//    (Dec 11 (7)) a card: the flag and the country's name on top, the player's name beside the 🎁 / 💬 key
//    (Dec 11 (2)) the big cards, the 💬 chat (quick phrases, a typed line, Back) and the 🎁 gift center (12 gifts, the price, too few coins) against the bot; online a chat line and a gift reach the other phone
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
    const modes = await A.evaluate(() => [...document.querySelectorAll("#ldModes.on [data-gm]")].map(r => [r.dataset.gm, r.querySelector(".ldpk-tx b").textContent, (r.querySelector(".ldpk-tx small") || {}).textContent || ""]));
    ok(modes.map(m => m[0]).join() === "classic,quick,kill,hunt,wall,blitz" && modes.every(m => m[1] && m[2].length > 10), "a bot row asks the mode: six rows (classic / quick / kill / hunt / wall / blitz), each with its name and what is different", modes);
    await sleep(900);   // (the window's own entrance)
    { const w = await A.evaluate(() => { const el = document.getElementById("ldModes"), R = n => n.getBoundingClientRect(), W = el.clientWidth, H = el.clientHeight, inside = n => { const r = R(n); return r.left >= -1 && r.top >= -1 && r.right <= W + 1 && r.bottom <= H + 1 && r.width > 4; };
        const rows = [...el.querySelectorAll("[data-gm]")], txt = rows.map(r => r.querySelector(".ldpk-tx")), hit = n => { const r = n.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width * 0.6, r.top + r.height / 2); return !!e && n.contains(e); };
        return { modal: document.getElementById("modal").classList.contains("on"), art: ["ldpk_hdr", "ldpk_btn", "ldpk_x", "ldpk_r1", "ldpk_r6", "ldpk_ctl"].every(k => typeof IMG[k] === "string" && (IMG[k].startsWith("data:image/") || /\.(webp|png|jpe?g)(\?|$)/.test(IMG[k]))),
          all: [...rows, el.querySelector(".ldpk-hdr"), el.querySelector(".ldpk-btn"), el.querySelector(".ldpk-x"), el.querySelector(".ldpk-frame")].every(inside), hits: rows.every(hit),
          fits: txt.every(t => { const s = t.querySelector("small"), b = t.querySelector("b"); return s.scrollHeight <= s.clientHeight + 1 && b.scrollWidth <= b.clientWidth + 1; }),
          rib: el.querySelector(".ldpk-rib").textContent, key: el.querySelector(".ldpk-btn").textContent.trim(), keyFs: parseFloat(getComputedStyle(el.querySelector(".ldpk-pl")).fontSize), bi: getComputedStyle(rows[0].firstChild).borderImageSource.slice(0, 20) }; });
      ok(!w.modal && w.art && w.all && w.hits && w.fits && /2/.test(w.rib) && w.key === "Close" && w.keyFs >= 11 && /^url\("(data:image|http)/.test(w.bi), "the mode window is the owner's picture: the emblem with the subtitle, six art rows (a tap reaches each), the gold 'Close' key and the X, all on the screen, every text fits", w); }
    await shot(A, "02_modes");
    await A.evaluate(() => document.querySelector("#ldModes .ldpk-x").click()); await sleep(300);
    ok(await A.evaluate(() => !document.getElementById("ldModes").classList.contains("on") && !LDPK && !LDU.on), "the X closes the mode window (no match starts)");
    await A.evaluate(() => ldAskMode({ mode: "bot", n: 2 })); await sleep(300);
    await A.evaluate(() => history.back()); await sleep(500);
    ok(await A.evaluate(() => !document.getElementById("ldModes").classList.contains("on") && !LDPK && !LDU.on), "Back closes the mode window as it closes a pop-up");
    await A.evaluate(() => ldAskMode({ mode: "bot", n: 2 })); await sleep(700);

    // ------------------------------------------------------------------ against a bot (quick): the taps play the match to its end
    await A.evaluate(() => document.querySelector('#ldModes [data-gm="quick"]').click());
    ok(await until(() => A.evaluate(() => LDU.on && LDU.mode === "bot" && LDU.n === 2 && LDU.gm === "quick" && document.getElementById("ldScr").classList.contains("on")), 8000), "the quick mode against one bot opens the Ludo screen");
    { const ui = await A.evaluate(() => ({ cards: [...document.querySelectorAll("#ldScr .ld-card")].filter(c => getComputedStyle(c).display !== "none" && c.getBoundingClientRect().width > 20).length, names: [...document.querySelectorAll("#ldScr .ld-card.on")].map(c => (c.querySelector(".ld-pn") || c.querySelector(".ld-nm b")).textContent).filter(Boolean), cv: [LDU.cv.width, LDU.cv.height],
        // (the owner, Dec 11: "the countries' names beside the flags, the names beside the gift box") a player with a country: the flag and the country on top, the name beside the 🎁 / 💬 key
        ctry: [...document.querySelectorAll("#ldScr .ld-card.on")].map(c => { const s = +c.dataset.s, p = LDU.pl[s] || {}, st = c.querySelector(".ld-st"), pn = st.querySelector(".ld-pn"), R = e => e.getBoundingClientRect(), k = c.querySelector(".ld-gf");
          return !p.cc || (c.querySelector(".ld-nm b").textContent === countryName(p.cc) && !!(c.querySelector(".ld-fl img") || c.querySelector(".ld-fl").textContent.trim()) && !!pn && pn.textContent === ldName(s) && (k.classList.contains("off") || Math.abs((R(pn).top + R(pn).bottom) / 2 - (R(k).top + R(k).bottom) / 2) < R(k).height) && /🤖|\d/.test(st.querySelector("small").textContent)); }),
        bc: (LDU.pl[1] || {}).cc }));
      ok(ui.cards === 2 && ui.names.includes("Alice") && ui.cv[0] > 200, "two players' cards (mine: Alice) and the board", ui);
      ok(ui.bc && ui.ctry.every(Boolean), "the cards: the flag and the country's name on top, the player's name beside the 🎁 / 💬 key (and under it 🤖 Bot / my coins)", ui); }
    await sleep(1200); await shot(A, "03_bot_start");
    // ------------------------------------------------------------------ Dec 11 (2): the big cards (flag + name, the avatar, the dice box beside it, my coins), the chat and the gift center
    { const c = await A.evaluate(() => { const R = e => e.getBoundingClientRect(), cs = [...document.querySelectorAll("#ldScr .ld-card.on")];
        const hit = e => { if (!e) return false; const r = R(e), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.width > 20 && !!t && (t === e || e.contains(t)); };
        const cross = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
        const me = cs.find(x => ldMine(+x.dataset.s)), bot = cs.find(x => !ldMine(+x.dataset.s)), keys = [...document.querySelectorAll("#ldScr .ld-side .ld-b, #ldScr .ld-info")].filter(e => R(e).width > 0).map(R);
        return { ava: LDU.ava, n: cs.length, onScr: cs.every(x => { const r = R(x); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; }),
          avIn: cs.every(x => { const a = R(x.querySelector(".ld-av")), r = R(x); return a.width >= 60 && a.left >= r.left && a.right <= r.right && a.top >= r.top && a.bottom <= r.bottom; }),
          dsIn: cs.every(x => { const a = R(x.querySelector(".ld-ds")), r = R(x); return a.width > 40 && a.left >= r.left && a.right <= r.right; }),
          clear: cs.every((x, i) => cs.every((y, j) => i === j || !cross(R(x), R(y))) && keys.every(k => !cross(R(x), k))),
          chat: hit(me && me.querySelector('[data-a="chat"]')), gift: hit(bot && bot.querySelector('[data-a="gift"]')), coins: ((me.querySelector(".ld-st small") || me.querySelector(".ld-st")).textContent || "").replace(/\D/g, "") === String(profile.coins), bot: bot && +bot.dataset.s }; });
      ok(c.n === 2 && c.ava >= 60 && c.onScr && c.avIn && c.dsIn && c.clear, "the big cards: avatars of " + c.ava + " px and the dice box inside each card, all on the screen, no card over another or over the keys", c);
      ok(c.chat && c.gift && c.coins, "my card has the 💬 key and my coins, the bot's card the 🎁 key (a finger reaches both)", c);
      const tapKey = async sel => { const r = await A.evaluate(q => { const e = document.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel); return r ? tapAt(A, r[0], r[1]) : ""; };
      // the chat: a quick phrase, a typed line (a bubble on my card), Back closes it
      await tapKey('#ldScr .ld-card.on [data-a="chat"]'); await sleep(500);
      const ch = await A.evaluate(() => { const p = document.getElementById("ldChatP"); if (!p) return null; const r = p.getBoundingClientRect(); return { q: p.querySelectorAll(".ld-qp [data-m]").length, e: p.querySelectorAll(".ld-em [data-m]").length, inp: !!p.querySelector(".ld-ty input"), in: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth }; });
      ok(ch && ch.q >= 6 && ch.e >= 6 && ch.inp && ch.in, "💬 opens the chat: quick phrases, emojis and a text box, all on the screen", ch);
      // (Dec 11 (4)) the owner's chat pictures: 15 emojis, his 9 animated 3D stickers, one key after the other jumps out by itself
      const st = await A.evaluate(() => { const p = document.getElementById("ldChatP"), im = [...p.querySelectorAll(".lc-st [data-s] img")]; return { e: p.querySelectorAll(".ld-em [data-m]").length, n: im.length, ids: [...p.querySelectorAll(".lc-st [data-s]")].map(b => b.dataset.s).join(), img: im.every(i => i.complete && i.naturalWidth >= 100 && getComputedStyle(i).animationName !== "none"), u: parseFloat(getComputedStyle(p).getPropertyValue("--u")), title: getComputedStyle(p.querySelector(".lc-t")).backgroundClip || getComputedStyle(p.querySelector(".lc-t")).webkitBackgroundClip }; });
      ok(st.e === 15 && st.n === 9 && st.ids === "wave,heart,like,joy,cool,love,plead,angry,party" && st.img && st.u >= 0.5 && st.u <= 1, "the chat of his pictures: 15 emojis and his 9 3D stickers, each one moving (the window scaled to the screen)", st);
      ok(await until(() => A.evaluate(() => !!document.querySelector("#ldChatP .lc-fx .lc-big")), 3500, 60), "...an emoji jumps out big over its key by itself, with its effect");
      const qp = await A.evaluate(() => { const b = document.querySelector("#ldChatP .ld-qp [data-m]"); b.click(); return b.textContent; }); await sleep(400);
      const bub = () => A.evaluate(() => { const c = [...document.querySelectorAll("#ldScr .ld-card.on")].find(x => ldMine(+x.dataset.s)), b = c && c.querySelector(".ld-bub.on"); return b ? b.textContent : ""; });
      ok(!(await A.evaluate(() => !!document.getElementById("ldChatP"))) && (await bub()) === qp, "a quick phrase: the panel closes, the phrase shows in a bubble on my card", [qp, await bub()]);
      await sleep(800); await A.evaluate(() => ldChatOpen()); await sleep(300);
      await A.evaluate(() => { const i = document.querySelector("#ldChatP input"); i.value = "<b>nice</b> game"; document.querySelector("#ldChatP .ld-ty button").click(); }); await sleep(400);
      ok((await bub()) === "bnice/b game", "a typed line shows as plain text in my bubble (no markup)", await bub());
      const mine = () => A.evaluate(() => { const c = [...document.querySelectorAll("#ldScr .ld-card.on")].find(x => ldMine(+x.dataset.s)), b = c && c.querySelector(".ld-bub.on"), i = b && b.querySelector("img"); return b ? { cls: b.className, img: i ? i.getAttribute("src") === IMG.ldst_love : null, big: (b.querySelector("b") || {}).textContent || "", fx: b.querySelectorAll(".lc-p").length } : null; });
      await sleep(800); await A.evaluate(() => ldChatOpen()); await sleep(300);
      await A.evaluate(() => document.querySelector('#ldChatP .lc-st [data-s="love"]').click()); await sleep(150);
      const pop = await A.evaluate(() => ({ big: !!document.querySelector("#ldChatP .lc-fx .lc-big img"), pan: !!document.getElementById("ldChatP") }));
      await sleep(800); const sk = await mine();
      ok(pop.big && pop.pan && sk && /\bstk\b/.test(sk.cls) && sk.img && sk.fx > 0 && !(await A.evaluate(() => !!document.getElementById("ldChatP"))), "a tapped sticker jumps out big in the window, then shows as his 3D sticker on my card, with hearts around it", { pop, sk });
      await sleep(800); await A.evaluate(() => ldChatOpen()); await sleep(300);
      await A.evaluate(() => document.querySelector('#ldChatP .ld-em [data-m="😡"]').click()); await sleep(950); const eb = await mine();
      ok(eb && /\bbig\b/.test(eb.cls) && eb.big === "😡" && eb.fx > 0, "a lone emoji shows big on my card with its effect (😡: fire and steam)", eb);
      await sleep(800); await A.evaluate(() => ldChatOpen()); await sleep(300); await A.evaluate(() => history.back()); await sleep(500);
      ok(await A.evaluate(() => !document.querySelector("#ldScr .ld-pan") && LDU.on && !document.getElementById("modal").classList.contains("on")), "Back closes the chat panel (the match goes on, no menu)");
      // the gift center: 12 gifts, the bot chosen; a tomato costs 50 coins and flies to the bot; the rose is free; too few coins: the key is off
      await tapKey('#ldScr .ld-card.on [data-a="gift"]'); await sleep(500);
      const gp = await A.evaluate(() => { const p = document.getElementById("ldGiftP"); if (!p) return null; const r = p.getBoundingClientRect(); return { n: p.querySelectorAll(".ld-gt").length, to: [...p.querySelectorAll("[data-to].on")].map(x => +x.dataset.to), free: !!p.querySelector('.ld-gt[data-g="rose"] .free'), in: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, cn: p.querySelector(".ld-cn .v").textContent.replace(/\D/g, "") === String(profile.coins) }; });
      ok(gp && gp.n === 12 && gp.to.join() === String(c.bot) && gp.free && gp.in && gp.cn, "🎁 on the bot's card opens the gift center: 12 gifts (the rose free), the bot chosen, my coins, all on the screen", gp);
      await shot(A, "03b_gift_center");
      const c0 = await A.evaluate(() => profile.coins);
      await A.evaluate(() => { document.querySelector('#ldGiftP [data-g="tomato"]').click(); document.querySelector("#ldGiftP .ld-send").click(); }); await sleep(250);
      const fl = await A.evaluate(() => ({ fly: !!document.querySelector("#ldFx .ld-fly"), pan: !!document.getElementById("ldGiftP"), coins: profile.coins }));
      ok(fl.fly && !fl.pan && fl.coins === c0 - 50, "Send: the panel closes, the tomato flies and 50 coins come off", { ...fl, c0 });
      ok(await until(() => A.evaluate(() => !!document.querySelector("#ldFx .ld-splat")), 2500, 60), "...and it splats on the bot's avatar");
      await sleep(1300); ok(await A.evaluate(b => ldGiftSend("rose", b) && profile.coins, c.bot) === c0 - 50, "the rose costs nothing");
      await sleep(1300); await A.evaluate(() => { profile.coins = 20; ldUI(); ldGiftOpen(-5); document.querySelector('#ldGiftP [data-g="gem"]').click(); }); await sleep(200);
      const poor = await A.evaluate(b => ({ off: document.querySelector("#ldGiftP .ld-send").disabled, tile: document.querySelector('#ldGiftP [data-g="gem"]').classList.contains("poor"), sent: ldGiftSend("gem", b), coins: profile.coins, toast: (window.__toasts || []).slice(-1)[0] }), c.bot);
      ok(poor.off && poor.tile && !poor.sent && poor.coins === 20 && /coins/i.test(poor.toast || ""), "too few coins: the gem's key is off, nothing is paid, 'Not enough coins'", poor);
      await A.evaluate(c => { ldPanClose(); profile.coins = c; save(); ldUI(); }, c0 - 50); await sleep(300); }
    { let taps = 0, rolls = 0, moves = 0; const t0 = Date.now();
      while (Date.now() - t0 < 300000) { const s = await state(A); if (!s || s.over) break; const a = await act(A); if (a) { taps++; if (a.startsWith("roll")) rolls++; else moves++; } await sleep(a ? 250 : 120); }   // (about a minute; the last square wants an exact roll: give it time)
      const s = await state(A); ok(s && s.over && s.over.why === "home", "the match against the bot is played to its end (a token home)", s && (s.over || { tok: s.tok, no: s.no, turn: s.turn, phase: s.phase, busy: s.busy, secs: Math.round((Date.now() - t0) / 1000) }));
      ok(rolls > 3, "my taps on the dice threw it (" + rolls + " throws; " + moves + " taps on a lit token)", { rolls, moves });
      ok(await until(async () => { const m = await modal(A); return m && /VICTORY|DEFEAT/i.test(m.t) && m.btns.some(x => /Play again/i.test(x)); }, 6000), "the result window (VICTORY / DEFEAT, Play again, Menu)", await modal(A));
      const fw = await A.evaluate(() => { const c = document.getElementById("ldFw"), m = document.getElementById("modal"); return { win: /VICTORY/i.test(document.getElementById("mTitle").textContent), fw: !!c, docked: !!c && c.parentNode === m, n: LDFW.n }; });
      ok(fw.win ? fw.fw && fw.docked && fw.n >= 1 : !fw.fw, "the win show: fireworks behind the result window when I win, none when I lose", fw);
      await shot(A, "04_bot_result"); await clickBtn(A, "Menu"); await sleep(500);
      ok(await A.evaluate(() => !LDU.on && !document.getElementById("ldScr").classList.contains("on") && !document.getElementById("ldFw")), "'Menu' closes the Ludo screen (and the show)"); }
    // (Dec 11 (3)) the win show, sure to be seen: a match against a bot, my four tokens home on my turn (the owner's video of another Ludo app: fireworks and applause when you win)
    for (const key of ["Menu", "Play again"]) {
      await A.evaluate(() => ldGo({ mode: "bot", n: 2, gm: "classic" })); await sleep(900);
      await until(async () => { const s = await state(A); return s && s.mine && s.phase === "roll" && !s.busy; }, 15000);
      await A.evaluate(() => { window.__fwb = []; window.__fwr = [];   // (Dec 11 (5)) when each shell bursts and when the owner's recording is asked for, in seconds of the show
        if (!window.__fwSpy) { window.__fwSpy = 1; const ob = window.ldFwBurst, orr = Snd.fwRec; window.ldFwBurst = function (F) { __fwb.push((performance.now() - LDFW.t0) / 1000); return ob.apply(this, arguments); }; Snd.fwRec = function (at) { __fwr.push((at - LDFW.t0) / 1000); return orr.apply(this, arguments); }; }
        const G = LDU.G; G.tok[0] = [57, 57, 57, 57]; G.over = { winner: 0, why: "home" }; ldFinish(); }); await sleep(900);
      const lit = 'const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 3; i < d.length; i += 40) if (d[i] > 30) lit++;';
      const f1 = await A.evaluate(new Function(`const c = document.getElementById("ldFw"); if (!c) return null; ${lit} return { body: c.parentNode === document.body, pe: getComputedStyle(c).pointerEvents, n: LDFW.n, lit, fwApi: ["fwRec", "fwStop", "fwWarm"].every(k => typeof Snd[k] === "function") };`));
      ok(f1 && f1.body && f1.pe === "none" && f1.n >= 1 && f1.lit > 4 && f1.fwApi, "I win: a rocket rises over the board at once (it bursts on the first bang of the owner's recording) (a canvas that takes no finger; the sounds' calls are there)", f1);
      await until(async () => { const m = await modal(A); return m && /VICTORY/i.test(m.t); }, 4000); await sleep(1800);
      const f2 = await A.evaluate(new Function(`const c = document.getElementById("ldFw"), m = document.getElementById("modal"); if (!c) return null; const pn = m.querySelector(".panel"), bt = [...document.querySelectorAll("#mBtns button")];
        const hits = bt.length > 1 && bt.every(b => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && b.contains(e); }); ${lit}
        return { docked: c.parentNode === m && m.firstChild === c, under: +getComputedStyle(pn).zIndex > +getComputedStyle(c).zIndex, hits, b: LDFW.b, lit, full: Math.abs(c.clientWidth - m.clientWidth) < 2 && Math.abs(c.clientHeight - m.clientHeight) < 2 };`));
      ok(f2 && f2.docked && f2.under && f2.hits && f2.b >= 3 && f2.lit > 20 && f2.full, "the result window opens: the show goes on behind it (the whole screen), its keys still take the finger", f2);
      const sy = await A.evaluate(() => { const t = (performance.now() - LDFW.t0) / 1000, exp = []; for (const p of LDFW_PLAYS) for (const [h] of LDFW_HITS) exp.push(p + h); const off = __fwb.map(b => Math.min(...exp.map(x => Math.abs(x - b)))); return { t: +t.toFixed(2), p0: LDFW_PLAYS[0], rec: __fwr.map(x => +x.toFixed(3)), n: __fwb.length, due: exp.filter(x => x < t - 0.15).length, off: +Math.max(0, ...off).toFixed(3) }; });
      ok(sy.rec.length >= 1 && Math.abs(sy.rec[0] - sy.p0) < 0.01 && sy.n >= 3 && sy.n >= sy.due && sy.off < 0.12, "the owner's recording plays 0.9 s after the win (the first rocket bursts on its first bang) and every shell bursts on a bang of it (within 0.12 s; none missed)", sy);
      if (key === "Menu") await shot(A, "05_win_fireworks");
      await clickBtn(A, key); await sleep(600);
      const f3 = await A.evaluate(() => ({ fw: !!document.getElementById("ldFw"), on: LDFW.on, ld: LDU.on }));
      ok(!f3.fw && !f3.on && f3.ld === (key !== "Menu"), "'" + key + "': the show stops" + (key === "Menu" ? " with the screen" : ", a new match begins"), f3);
      if (key !== "Menu") { await A.evaluate(() => ldClose()); await sleep(300); }
    }

    // ------------------------------------------------------------------ online: the room window, a room for a friend, his code, Start
    await A.evaluate(() => { toMenu("mini"); ldPick(); }); await sleep(600);
    await A.evaluate(() => document.querySelector('#mExtra [data-id="online"]').click()); await sleep(800);
    // (Dec 22: the online Ludo opens in the owner's Ludo window as the bot one does: the six modes in the gold frame first, then the room window in the same frame)
    const mw = await A.evaluate(() => { const el = document.getElementById("ldModes"); return { on: el.classList.contains("on"), room: !!(document.getElementById("brRoom") && document.getElementById("brRoom").classList.contains("on")), rib: el.querySelector(".ldpk-rib").textContent, m: [...el.querySelectorAll("[data-gm]")].map(x => x.dataset.gm), keys: [...el.querySelectorAll(".ldpk-btn")].map(x => x.dataset.k + ":" + x.textContent.trim()) }; });
    ok(mw.on && !mw.room && /Online/.test(mw.rib) && mw.m.join() === "classic,quick,kill,hunt,wall,blitz" && mw.keys.map(k => k.split(":")[0]).join() === "code,shut", "the Online row opens the gold Ludo window with the six modes, the 🔑 key and Close", mw);
    await shot(A, "05_online_modes");
    await A.evaluate(() => document.querySelector('#ldModes [data-k="code"]').click()); await sleep(500);
    ok(await A.evaluate(() => { const o = document.getElementById("brRoom"); return o.classList.contains("on") && o.classList.contains("ldon") && !!o.querySelector(".tn-code") && !!o.querySelector('[data-a="join"]') && !o.querySelector('[data-a="create"]'); }), "...its 🔑 key opens the same frame with only the box for a friend's code");
    await A.evaluate(() => document.querySelector("#brRoom .ldo-ch .ldpk-x").click()); await sleep(300);
    ok(await A.evaluate(() => !document.getElementById("brRoom").classList.contains("on")), "...its X closes it");
    await A.evaluate(() => { ldPick(); }); await sleep(400); await A.evaluate(() => document.querySelector('#mExtra [data-id="online"]').click()); await sleep(500);
    await A.evaluate(() => document.querySelector('#ldModes [data-gm="classic"]').click()); await sleep(900);
    const fit = await A.evaluate(() => { const o = document.getElementById("brRoom"), R = n => n.getBoundingClientRect(), W = innerWidth, H = innerHeight, bad = [...o.querySelectorAll(".ldpk-frame,.ldpk-hdr,.ldpk-x,.ldo-c,.ldo-c button,.ldo-c input,.ldpk-btn")].filter(n => { const r = R(n); return r.width < 8 || r.left < -2 || r.top < -2 || r.right > W + 2 || r.bottom > H + 2; }).map(n => n.className || n.tagName);
      const c = R(o.querySelector(".ldo-c")), out = [...o.querySelectorAll(".ldo-c button,.ldo-c .ldpk-row,.ldo-c .tcs-n")].filter(n => { const r = R(n); return r.left < c.left - 2 || r.right > c.right + 2 || r.top < c.top - 2 || r.bottom > c.bottom + 2; }).map(n => n.className), hit = [...o.querySelectorAll("[data-ldn],[data-a],[data-tcw]")].filter(n => !n.closest(".tn-head")).filter(n => { const r = R(n), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(e && (e === n || n.contains(e))); }).map(n => n.dataset.a || n.dataset.ldn || n.dataset.tcw);
      return { ldon: o.classList.contains("ldon"), bad, out, hit, art: o.querySelectorAll(".ldo-ch img").length, rib: o.querySelector(".ldpk-rib").textContent }; });
    ok(fit.ldon && !fit.bad.length && !fit.out.length && !fit.hit.length && fit.art === 6 && /Online · 4/.test(fit.rib), "a mode opens the room window in the same frame: the emblem, the corners and the X; everything lies inside the screen and the frame and every key takes the finger", fit);
    const win = await A.evaluate(() => ({ on: document.getElementById("brRoom").classList.contains("on"), head: document.querySelector("#brRoom .tn-head b").textContent, n: [...document.querySelectorAll("#brRoom [data-ldn]")].map(x => x.dataset.ldn + (x.classList.contains("on") ? "*" : "")), m: (document.querySelector('#brRoom [data-a="ldmode"] .ldpk-tx b') || {}).textContent, keys: [...document.querySelectorAll("#brRoom .tn-body [data-a]")].map(x => x.dataset.a) }));
    ok(win.on && /Ludo · Online/.test(win.head) && win.n.join() === "2,4*" && win.m === "Classic" && win.keys.includes("join") && win.keys.includes("create") && win.keys.includes("ldsearch"), "the Ludo room window: the players (2 / 4*), the chosen mode (Classic), a friend's code, 'Open a room' and 'Find opponents'", win);
    await A.evaluate(() => document.querySelector('#brRoom [data-ldn="2"]').click()); await sleep(200); await A.evaluate(() => document.querySelector('#brRoom [data-a="ldmode"]').click()); await sleep(400);
    ok(await A.evaluate(() => document.getElementById("ldModes").classList.contains("on") && !document.getElementById("brRoom").classList.contains("on")), "a tap on the mode goes back to the six modes"); await A.evaluate(() => document.querySelector('#ldModes [data-gm="quick"]').click()); await sleep(500);
    ok(await A.evaluate(() => document.querySelector('#brRoom [data-ldn="2"]').classList.contains("on") && document.querySelector('#brRoom [data-a="ldmode"]').textContent.startsWith("Fast")), "a tap chooses 2 players and the quick mode");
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
    // the chat line and a gift go through the server to the other phone (Dec 11 (2))
    { await A.evaluate(() => ldChatSend("hello friends"));
      ok(await until(() => B.evaluate(() => [...document.querySelectorAll("#ldScr .ld-card.on .ld-bub.on")].some(b => b.textContent === "hello friends" && !ldMine(+b.closest(".ld-card").dataset.s))), 5000), "online: a chat line written on one phone shows in a bubble on the friend's card on the other");
      const c0 = await A.evaluate(() => profile.coins);
      ok(await A.evaluate(() => ldGiftSend("egg", LDU.net.seat ^ 1)), "online: the gift is sent");
      ok(await until(() => B.evaluate(() => !!document.querySelector("#ldFx .ld-fly, #ldFx .ld-splat")), 4000, 50), "...it flies on the friend's phone too");
      ok(await A.evaluate(c => profile.coins === c - 50, c0), "...and its price came off the sender's coins only"); await sleep(2500); }
    { await A.evaluate(() => ldChatSend(ldStk("party")));   // a sticker goes as its emoji + an invisible mark (the server passes the short line on)
      ok(await until(() => B.evaluate(() => [...document.querySelectorAll("#ldScr .ld-card.on .ld-bub.on.stk img")].some(i => i.getAttribute("src") === IMG.ldst_party && !ldMine(+i.closest(".ld-card").dataset.s))), 5000), "online: a sticker sent on one phone shows as the same 3D sticker on the friend's card on the other"); await sleep(1500); }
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
      const fo = await Promise.all([A, B].map(p => p.evaluate(() => ({ win: /VICTORY/i.test(document.getElementById("mTitle").textContent), fw: !!document.getElementById("ldFw") }))));
      ok(fo.every(x => x.fw === x.win), "online: the fireworks on the winner's phone only", fo);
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
