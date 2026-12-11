#!/usr/bin/env node
// Online 2v2 looks for players like the shashka room, with a voice room; 9-ball venues look for a random opponent (the owner, Dec 11:
// "2vs2da 2 rasmdagi kabi raqib qidirish qo'shmagan ekansan ... 9ballda bossa lobbiga olib o'tyapti, bu ham raqib qidirish mumkin, lobbi tashab qo'shilishi mumkin, do'stlarini taklif qilish mumkin")
//   node tools/test_team_search_ui.js   (B8_ROOT=<repo copy>; the real server + Chromium phones with a fake microphone, 915 x 412; about 3 minutes; SHOTS=<dir> saves the pictures)
//  1) the 2v2 room window: the code bar has 📋 📤 👥 🌐, the 🎤 / 🔊 keys are there; Start (alone) = the search: the free seats turn into gold "looking for a partner / an opponent"
//     seats with a running clock, Cancel, the hint "a friend can still join by the code"; Cancel stops it
//  2) two phones that search: the later one lands in the earliest room (its code), on the other side; "Player found!"; "Start now" + the "starts in" clock appear for the host
//  3) the voice room of the 2v2 room: a tap on 🎤 on one phone, the other (speaker on) hears it by itself; after the gathering time the match starts on both phones
//     (bots in the free seats), the game's own 🎤 / 🔊 keys show the same voice room, the voice keeps coming in the match
//  4) a friend's challenge for a 2v2 room opens the 2v2 window and seats him; 👥 opens the friends box
//  5) 9-ball: the list has "Online: find an opponent" and "Online: with friends"; the first opens the table chooser on the "find an opponent" tab (prize, note, no lobby
//     checkboxes); a table = the 1v1 search: two phones that tap a 9-ball table meet in a 9-ball match (rule nine, 10 balls) - an 8-ball player is not taken;
//     the "with friends" tab still makes a 9-ball lobby (code, world chat, invite); alone: a 9-ball match against a bot after 15 s
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), SHOTS = process.env.SHOTS || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log("ok:", m); } else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8tsu-")), P = +process.env.TEST_PORT || 8819, base = `http://localhost:${P}`, errs = [];
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, TEAM_GATHER_MS: "20000" }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  const mk = async (name, lang = "en") => {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, locale: "en-US", deviceScaleFactor: 1, permissions: ["microphone"] }), p = await ctx.newPage(); p._ctx = ctx;
    p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 240)));
    await p.addInitScript(([n, l]) => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 60, lang: l, genderAsked: true, gender: "m", coins: 50000 })); }, [name, lang]);
    await p.goto(base + "/", { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 }); await sleep(800);
    const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(500);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); try { checkAch(); } catch (e) {} }); await sleep(900);
    await p.evaluate(() => { window.__toasts = []; const t0 = window.toast; window.toast = (i, t, s) => { window.__toasts.push(String(t)); }; Net.ensure().then(() => Net.connect()); });
    p._name = name; return p;
  };
  const until = async (fn, to = 15000, step = 200) => { const t0 = Date.now(); while (Date.now() - t0 < to) { if (await fn()) return true; await sleep(step); } return false; };
  const shot = async (p, f) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, f) }); };
  const win = p => p.evaluate(() => { const ov = document.getElementById("tnRoom"); if (!ov || !ov.classList.contains("on")) return null; const q = s => ov.querySelector(s), vis = e => !!e && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().width > 8;
    return { code: (q(".tn-codev") || {}).textContent || "", keys: [...ov.querySelectorAll(".tn-codebar [data-a]")].map(e => e.dataset.a), mic: vis(q('[data-a="mic"]')), spk: vis(q('[data-a="spk"]')),
      seats: [...ov.querySelectorAll(".tn-seat")].map(e => e.classList.contains("tn-seek") ? "seek:" + e.querySelector("b").textContent + "|" + e.querySelector("small").textContent : e.classList.contains("free") ? "free" : e.querySelector("b").textContent),
      foot: [...ov.querySelectorAll(".tn-foot [data-a]")].map(e => e.dataset.a), footTxt: (q(".tn-foot") || {}).textContent || "", hint: (q(".tn-hint") || {}).textContent || "",
      fits: (() => { const bx = q(".tn-box").getBoundingClientRect(); return bx.bottom <= innerHeight + 1 && bx.top >= -1 && q(".tn-box").scrollHeight <= q(".tn-box").clientHeight + 2; })() }; });
  const click = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel);
  try {
    const A = await mk("Alice"), B = await mk("Bob"), C = await mk("Cora");

    // ------------------------------------------------------------------ 1) the window, Start = the search, Cancel
    await A.evaluate(() => { toMenu("proScr"); proPickTeam(); }); await sleep(600);
    await click(A, '#mExtra [data-id="online"]'); await sleep(600);
    await click(A, '#tnRoom [data-a="create"]');
    ok(await until(async () => /^[A-Z2-9]{4}$/.test(((await win(A)) || {}).code || ""), 8000), "the 2v2 room opens with a code");
    let w = await win(A);
    ok(["copy", "share", "invite", "world"].every(k => w.keys.includes(k)), "the code bar: 📋, 📤 invite, 👥 a friend, 🌐 world chat", w.keys);
    ok(w.mic && w.spk, "the 🎤 / 🔊 keys are in the window", w);
    ok(w.foot.join() === "search" && /free seats/i.test(w.footTxt), "alone: Start (= the search) and 'players will be found for the free seats'", w);
    await shot(A, "2v2-1-room.png");
    await click(A, '#tnRoom [data-a="search"]');
    ok(await until(async () => ((await win(A)) || { seats: [] }).seats.filter(s => s.startsWith("seek:")).length === 3, 6000), "Start: the three free seats are 'searching' seats", (await win(A)).seats);
    w = await win(A);
    ok(/partner/i.test(w.seats[1]) && /opponent/i.test(w.seats[2]) && /opponent/i.test(w.seats[3]), "my side looks for a partner, the other side for opponents", w.seats);
    ok(w.foot.join() === "unsearch" && /Looking for an opponent/i.test(w.footTxt) && /friend can still join/i.test(w.hint), "Cancel, the searching line, the hint that a friend can still come by the code", w);
    const c0 = (await win(A)).seats[1].split("|")[1]; await sleep(2300); const c1 = (await win(A)).seats[1].split("|")[1];
    ok(c0 !== c1 && /^\d+:\d\d$/.test(c1), "the clock runs", { c0, c1 });
    ok((await win(A)).fits, "the window fits the screen (915 x 412)", await win(A));
    await shot(A, "2v2-2-searching.png");
    await click(A, '#tnRoom [data-a="unsearch"]');
    ok(await until(async () => (await win(A)).foot.join() === "search", 5000), "Cancel: back to Start, the seats are free seats again", await win(A));

    // ------------------------------------------------------------------ 2) two searchers meet
    const codeA = (await win(A)).code;
    await click(A, '#tnRoom [data-a="search"]'); await sleep(800);
    await B.evaluate(() => { toMenu("proScr"); proPickTeam(); }); await sleep(500); await click(B, '#mExtra [data-id="online"]'); await sleep(500);
    await click(B, '#tnRoom [data-a="create"]'); await until(async () => !!((await win(B)) || {}).code, 8000);
    await click(B, '#tnRoom [data-a="search"]');
    ok(await until(async () => ((await win(B)) || {}).code === codeA, 8000), "Bob's search lands him in Alice's room (the earliest keeps its code)", await win(B));
    w = await win(A);
    ok(w.seats[0] === "Alice 👑" && /Bob/.test(w.seats[2]) && /^seek:/.test(w.seats[1]) && /^seek:/.test(w.seats[3]), "Bob sits on the other side; the free seats still search", w.seats);
    ok(await A.evaluate(() => window.__toasts.includes(T("O'yinchi topildi!"))), "Alice is told: player found", await A.evaluate(() => window.__toasts));
    ok(w.foot.join() === "unsearch,start" && /Starts in/.test(w.footTxt), "two people: Cancel + Start now, and the 'starts in' clock", w);
    ok((await win(B)).foot.length === 0 && /Waiting for the room owner/i.test((await win(B)).footTxt), "Bob (a guest) waits for the host", await win(B));
    await shot(A, "2v2-3-found.png");

    // ------------------------------------------------------------------ 3) voice in the room, then the match
    await click(A, '#tnRoom [data-a="mic"]');
    ok(await until(async () => { const s = await A.evaluate(() => RV.state()); return s.want && s.mic; }, 8000), "Alice's 🎤: her microphone is on in the 2v2 room", await A.evaluate(() => RV.state()));
    ok(await until(async () => (await B.evaluate(() => RV.state())).want, 8000), "Bob (speaker on) joins the voice room as a listener by himself", await B.evaluate(() => RV.state()));
    ok(await until(async () => (await B.evaluate(() => RV.stats())).rx > 800, 15000), "Bob HEARS Alice in the 2v2 room (audio arrives)", await B.evaluate(() => RV.stats()));
    ok(await until(async () => (await Promise.all([A, B].map(p => p.evaluate(() => tnMatch())))).every(Boolean), 30000), "after the gathering time the match starts on both phones (bots in the free seats)");
    const gm = await A.evaluate(() => ({ team: game.team.map(t => t.map(p => p.name + (p.bot ? "*" : ""))), code: game.tnet.code }));
    ok(gm.team.flat().filter(n => n.endsWith("*")).length === 2, "two bots play the free seats", gm);
    await sleep(1500);
    const gk = await A.evaluate(() => { const v = document.getElementById("gVoice"), s = document.getElementById("gSpk"); return { v: getComputedStyle(v).display !== "none", s: getComputedStyle(s).display !== "none", cls: v.className }; });
    ok(gk.v && gk.s && /on/.test(gk.cls), "in the match the game's 🎤 / 🔊 keys show the 2v2 voice room (lit: Alice talks)", gk);
    { const r0 = (await B.evaluate(() => RV.stats())).rx; await sleep(2500); const r1 = (await B.evaluate(() => RV.stats())).rx; ok(r1 - r0 > 300, "the voice keeps coming during the match", { r0, r1 }); }
    await shot(A, "2v2-4-match.png");
    await A.evaluate(() => document.getElementById("gVoice").click()); await sleep(300);
    ok((await A.evaluate(() => RV.state())).muted, "the game's 🎤 key mutes Alice's voice in the 2v2 match");
    for (const p of [A, B]) await p.evaluate(() => { try { toMenu(); } catch (e) {} }); await sleep(1200);
    ok(!(await A.evaluate(() => RV.state())).want, "leaving the match ends the voice room");

    // ------------------------------------------------------------------ 4) a friend's challenge for a 2v2 room; 👥
    await A.evaluate(() => { toMenu("proScr"); tnOpen(); }); await sleep(500); await click(A, '#tnRoom [data-a="create"]'); await until(async () => !!((await win(A)) || {}).code, 8000);
    const codeT = (await win(A)).code;
    await C.evaluate(c => { toMenu("menu"); challengeModal({ from: "Alice", code: c, game: "team" }); }, codeT); await sleep(500);
    const cm = await C.evaluate(() => ({ title: document.getElementById("mTitle").textContent, txt: document.getElementById("modal").textContent }));
    ok(/2v2/.test(cm.title) && cm.txt.includes(codeT), "a 2v2 challenge names the game and the code", cm);
    await C.evaluate(() => [...document.querySelectorAll("#mBtns button")][0].click());
    ok(await until(async () => ((await win(C)) || {}).code === codeT && (await win(C)).seats.some(s => /Cora/.test(s)), 10000), "...Join opens the 2v2 window and seats her", await win(C));
    await click(A, '#tnRoom [data-a="invite"]'); await sleep(1200);
    ok(await A.evaluate(() => document.getElementById("modal").classList.contains("on") && /friend/i.test(document.getElementById("mTitle").textContent)), "👥 opens the 'invite a friend' box", await A.evaluate(() => document.getElementById("mTitle").textContent));
    await A.evaluate(() => document.getElementById("modal").classList.remove("on"));
    for (const p of [A, C]) await p.evaluate(() => { try { tnLeave(); } catch (e) {} }); await sleep(800);

    // ------------------------------------------------------------------ 5) 9-ball
    await A.evaluate(() => { toMenu("proScr"); proPickNine(); }); await sleep(700);
    const rows = await A.evaluate(() => [...document.querySelectorAll("#mExtra [data-id]")].map(e => ({ id: e.dataset.id, t: e.textContent.replace(/\s+/g, " ").trim() })));
    ok(rows.map(r => r.id).join() === "bot,hot,search,online" && /find an opponent/i.test(rows[2].t) && /with friends/i.test(rows[3].t), "the 9-ball list: bot, one phone, Online: find an opponent, Online: with friends", rows);
    await shot(A, "9ball-1-list.png");
    await click(A, '#mExtra [data-id="search"]'); await sleep(900);
    const chs = await A.evaluate(() => ({ scr: document.getElementById("lbScr").classList.contains("on"), title: document.getElementById("lbTitle").textContent, tabs: [...document.querySelectorAll("#lbBody .lbmode button")].map(b => b.textContent + (b.classList.contains("on") ? "*" : "")), note: (document.querySelector("#lbBody .lbnote") || {}).textContent, boxes: document.querySelectorAll("#lbBody #lbAuto,#lbBody #lbPub").length, prize: (document.querySelector("#lbBody .lbtp") || {}).textContent }));
    ok(chs.scr && /^9-ball/.test(chs.title) && chs.tabs.length === 2 && chs.tabs[0].endsWith("*") && /random 9-ball opponent/i.test(chs.note) && chs.boxes === 0 && /Prize/i.test(chs.prize), "the chooser opens on the 'find an opponent' tab: the tables, the 1v1 prize, the note, no lobby boxes", chs);
    await shot(A, "9ball-2-search-tab.png");
    // an 8-ball player of London waits meanwhile: he must not be taken
    await C.evaluate(() => { toMenu("menu"); }); await sleep(300);
    await C.evaluate(() => { playCity(CITIES[0]); }); await sleep(1500);
    await A.evaluate(() => document.querySelector('#lbBody .lbt[data-city="' + CITIES[0].id + '"]').click()); await sleep(600);
    ok(await A.evaluate(() => document.getElementById("vs").classList.contains("on") && /^9-ball/.test(document.getElementById("vsCity").textContent) && (() => { const e = document.querySelector("#vsLogo .lg9"); return !!e && e.textContent === "9-BALL" && e.getBoundingClientRect().width > 30; })()), "Alice taps London: the search screen shows the gold 9-BALL badge under the London logo", await A.evaluate(() => document.getElementById("vsCity").textContent));
    await shot(A, "9ball-3-vs.png");
    await B.evaluate(() => { toMenu("proScr"); proPickNine(); }); await sleep(500); await click(B, '#mExtra [data-id="search"]'); await sleep(700);
    await B.evaluate(() => document.querySelector('#lbBody .lbt[data-city="' + CITIES[0].id + '"]').click());
    ok(await until(async () => (await Promise.all([A, B].map(p => p.evaluate(() => !!(mode === "game" && game && game.net && game.rule === "nine"))))).every(Boolean), 20000), "Alice and Bob meet: an online 9-ball match on both phones");
    const nb = await A.evaluate(() => ({ balls: game.balls.length, opp: game.players[1].name, rule: game.rule, room: game.net.room })), nbB = await B.evaluate(() => ({ room: game.net.room, opp: game.players[1].name }));
    ok(nb.balls === 10 && nb.opp === "Bob" && nbB.opp === "Alice" && nb.room === nbB.room, "the 9-ball rack (10 balls), the right opponents, one room", { nb, nbB });
    ok(await until(() => C.evaluate(() => !!(mode === "game" && game && !game.demo)), 25000) && await C.evaluate(() => !game.net && game.bot && game.rule !== "nine" && game.balls.length === 16), "the 8-ball player of the same table was not taken into it (after 15 s he plays 8-ball with a bot)", await C.evaluate(() => ({ mode, net: !!(game && game.net), rule: game && game.rule, n: game && game.balls.length })));
    await shot(A, "9ball-4-match.png");
    for (const p of [A, B]) await p.evaluate(() => { try { Net.send({ t: "resign" }); } catch (e) {} try { toMenu(); } catch (e) {} });
    await C.evaluate(() => { try { toMenu(); } catch (e) {} }); await sleep(1500);
    // the "with friends" tab: a 9-ball lobby as before
    await A.evaluate(() => { toMenu("proScr"); proPickNine(); }); await sleep(500); await click(A, '#mExtra [data-id="search"]'); await sleep(700);
    await A.evaluate(() => document.querySelector('#lbBody .lbmode button[data-lbm=""]').click()); await sleep(400);
    const lt = await A.evaluate(() => ({ tabs: [...document.querySelectorAll("#lbBody .lbmode button")].map(b => b.classList.contains("on")), boxes: document.querySelectorAll("#lbBody #lbAuto,#lbBody #lbPub").length }));
    ok(lt.tabs.join() === "false,true" && lt.boxes === 2, "the 'with friends' tab: the lobby boxes (call every friend, public)", lt);
    await shot(A, "9ball-5-lobby-tab.png");
    await A.evaluate(() => document.querySelector("#lbBody .lbt").click());
    ok(await A.evaluate(async () => { for (let i = 0; i < 100; i++) { if (LB && !LB.pending && LB.code) return true; await new Promise(r => setTimeout(r, 200)); } return false; }), "a table makes a lobby");
    const lb = await A.evaluate(() => ({ rule: LB.rule, inv: !!document.getElementById("lbInv"), world: !!document.getElementById("lbWorld"), title: document.getElementById("lbTitle").textContent }));
    ok(lb.rule === "nine" && lb.inv && lb.world && /^9-ball/.test(lb.title), "...a 9-ball lobby with 'invite a friend' and 'post to the world chat'", lb);
    await shot(A, "9ball-6-lobby.png");
    await A.evaluate(() => { try { lbLeave(); } catch (e) {} }); await sleep(800);
    // alone: a bot plays a 9-ball match after 15 s
    await C.evaluate(() => { toMenu("proScr"); proPickNine(); }); await sleep(500); await click(C, '#mExtra [data-id="search"]'); await sleep(700);
    await C.evaluate(() => document.querySelector('#lbBody .lbt[data-city="' + CITIES[0].id + '"]').click());   // (the first table: the others stay locked for a new player)
    ok(await until(() => C.evaluate(() => !!(mode === "game" && game && !game.demo && !game.net && game.bot)), 30000), "alone: after 15 s a match against a bot", await C.evaluate(() => ({ mode, net: !!(game && game.net), bot: !!(game && game.bot) })));
    const cb = await C.evaluate(() => ({ rule: game.rule, balls: game.balls.length, legal: legalTargets(game.players[game.cur]).map(b => b.n) }));
    ok(cb.rule === "nine" && cb.balls === 10 && cb.legal.join() === "1", "...it is a 9-ball match (10 balls, the 1-ball first)", cb);
    ok(!errs.length, "no page errors", errs);
  } catch (e) { fail++; console.log("ERROR", e && e.stack || e); }
  finally { await b.close().catch(() => {}); srv.kill(); }
  console.log(`pass ${pass}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
