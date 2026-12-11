#!/usr/bin/env node
// The room window of checkers / chess / mafia / air hockey (and Ludo, since Dec 10 in the table tennis's place: tools/test_ludo_ui.js): Start alone = look for a random opponent (the owner, Dec 10:
// "like the 1v1 game: pressing Start looks for an opponent; when another player presses Start too, the two play each other; the lobby, the world chat, joining by the code,
// and after copying the code he must be able to send it to a friend - like our billiards lobby").   node tools/test_room_search.js   (B8_ROOT=<repo copy>; SHOT=dir saves pictures; about 1.5 minutes)
// Two real browsers + the real server:
//  - the code bar: 📋 copy, 📤 share (in every build now: a portal shares the text only), 👥 challenge a friend, 🌐 world chat (the host)
//  - 👥: the friend gets an invitation that names the game and his Join opens THAT room (not a billiards lobby)
//  - alone: Start is on ("On your own? Start finds you a random opponent"); pressed, the free seat and the foot say "Looking for an opponent…" with a clock, and Cancel stops it
//  - the other player presses Start in his own room: both phones are in the same checkers match at once
//  - the mafia window: searching, "Start now (with bots)" and Cancel
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8774, SHOT = process.env.SHOT || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8rsr-")), errs = [];
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, MAFIA_SCALE: "0.5" }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch();
  const mk = async (nm, cc) => {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", serviceWorkers: "block" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(nm + ": " + e.message.slice(0, 200)));
    await p.route(/flagcdn\.com/, r => r.fulfill({ status: 200, contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") }));
    await p.addInitScript(([n, c]) => { window.__WZ_OFF = true; localStorage.setItem("b8_hd", "off"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 5000000, country: c, countryManual: true })); }, [nm, cc]);
    await p.goto(`http://localhost:${P}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(800);
    const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(500);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); return Net.sync(); }); await sleep(300);
    return p;
  };
  const room = p => p.evaluate(() => { const ov = document.getElementById("brRoom"), q = s => ov && ov.querySelector(s); return !ov || !ov.classList.contains("on") ? null : {
    code: BR.R && BR.R.code, search: !!(BR.R && BR.R.search), seats: BR.R ? BR.R.seats.filter(Boolean).length : 0,
    bar: [...ov.querySelectorAll(".tn-codebar [data-a]")].map(x => x.dataset.a), foot: (q(".tn-foot") || {}).innerText || "", startOn: !!(q('.tn-foot [data-a="start"]') && !q('.tn-foot [data-a="start"]').disabled),
    cancel: !!q('.tn-foot [data-a="unsearch"]'), seek: (q(".br-seek") || {}).innerText || "", clock: (q(".tn-foot .br-st") || {}).textContent || "", hint: (q(".tn-hint") || {}).innerText || "" }; });
  const click = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
  const shot = async (p, n) => { if (SHOT) { fs.mkdirSync(SHOT, { recursive: true }); await p.screenshot({ path: path.join(SHOT, n + ".png") }); } };
  try {
    const A = await mk("Alpha", "UZ"), B = await mk("Beta", "TR");
    const codeB = await B.evaluate(() => Net.acct.code), aId = await A.evaluate(() => Net.acct.id);
    await B.evaluate(() => Net.ensure().then(() => Net.connect()));   // (Beta's phone is connected: the invitation comes at once; a phone that is not gets it from the 30 s poll, see below)
    await A.evaluate(c => Net.api("/api/friends/request", { code: c }), codeB); await B.evaluate(id => Net.api("/api/friends/respond", { id, accept: true }), aId);
    await B.evaluate(id => { frShown.add(id); return Net.poll ? Net.poll() : 0; }, aId).catch(() => {}); await sleep(1200);
    await B.evaluate(() => document.getElementById("modal").classList.remove("on"));   // (the friend request's own window, shown by the poll before the API answer)

    // ---- Alpha opens a checkers room
    await A.evaluate(() => shRoomOpen("shashka")); await sleep(400); await click(A, '#brRoom [data-a="create"]');
    await A.waitForFunction(() => BR.R && BR.R.code, null, { timeout: 8000 }); await sleep(300);
    let ra = await room(A);
    ok(ra && ["copy", "share", "invite", "world"].every(k => ra.bar.includes(k)), "the code bar: copy, share 📤, challenge a friend 👥, world chat 🌐", ra && ra.bar);
    ok(ra && ra.startOn && /random opponent/i.test(ra.foot) && !/At least 2/i.test(ra.foot), "alone, Start is ON and says it finds a random opponent (it was off: 'At least 2 players are needed')", ra && ra.foot);
    ok(await A.evaluate(() => !String(brCodeBar).includes("NO_SOCIAL") && /NO_SOCIAL \? ""/.test(String(brShare))), "the 📤 key is in every build; on a portal it shares the text with the code only (no out-link)");
    await shot(A, "1-alone");

    // ---- 👥: Alpha challenges Beta; Beta's Join opens THIS room
    await click(A, '#brRoom [data-a="invite"]'); await A.waitForSelector("#mExtra [data-binv]", { timeout: 6000 });
    const inv = await A.evaluate(() => [...document.querySelectorAll("#mExtra [data-binv]")].map(x => ({ t: x.closest("div").innerText.replace(/\s+/g, " ").trim(), b: x.textContent })));
    ok(inv.length === 1 && /Beta/.test(inv[0].t), "👥 lists the friends of the game with a Challenge key", inv);
    await shot(A, "2-invite");
    await click(A, "#mExtra [data-binv]"); await sleep(200);
    ok(await A.evaluate(() => { const x = document.querySelector("#mExtra [data-binv]"); return x && x.disabled && /Sent/i.test(x.textContent); }), "the key turns into 'Sent'");
    await A.evaluate(() => document.getElementById("modal").classList.remove("on"));
    await B.waitForFunction(() => document.getElementById("modal").classList.contains("on") && /challenged you/i.test(document.getElementById("modal").innerText), null, { timeout: 8000 }).catch(() => {});
    const bm = await B.evaluate(() => ({ on: document.getElementById("modal").classList.contains("on"), t: document.getElementById("modal").innerText.replace(/\s+/g, " ") }));
    ok(bm.on && /Checkers/i.test(bm.t) && bm.t.includes(ra.code), "Beta gets the invitation: the game (Checkers), who, and the code", bm);
    await shot(B, "3-invited");
    await B.evaluate(() => { const x = [...document.querySelectorAll("#mBtns button")].find(e => /Join/i.test(e.textContent)); if (x) x.click(); });
    await B.waitForFunction(c => BR.R && BR.R.code === c && BR.R.seats.every(Boolean), ra.code, { timeout: 8000 }).catch(() => {});
    const rb = await room(B); ok(rb && rb.code === ra.code && rb.seats === 2, "his Join opens Alpha's checkers room and takes the second seat", rb);
    await sleep(300); ra = await room(A); ok(ra && ra.seats === 2 && ra.startOn && !ra.search, "Alpha sees him; Start starts the match as before", ra);
    await click(B, '#brRoom [data-a="close"]'); await A.waitForFunction(() => BR.R && BR.R.seats.filter(Boolean).length === 1, null, { timeout: 6000 }).catch(() => {});

    // ---- alone again: Start = search; Cancel
    await click(A, '#brRoom .tn-foot [data-a="start"]'); await A.waitForFunction(() => BR.R && BR.R.search, null, { timeout: 5000 }).catch(() => {}); await sleep(2300);
    ra = await room(A);
    ok(ra && ra.search && ra.cancel && /Looking for an opponent/i.test(ra.foot) && /Looking for an opponent/i.test(ra.seek), "Start alone: the free seat and the foot say 'Looking for an opponent…', with Cancel", ra);
    ok(ra && /^0:0[1-9]$/.test(ra.clock), "...and a clock counts the search (" + (ra && ra.clock) + ")", ra && ra.clock);
    ok(ra && /friend can still join/i.test(ra.hint), "...and says a friend can still join with the code", ra && ra.hint);
    await shot(A, "4-searching");
    await click(A, '#brRoom [data-a="unsearch"]'); await A.waitForFunction(() => BR.R && !BR.R.search, null, { timeout: 5000 }).catch(() => {});
    ra = await room(A); ok(ra && !ra.search && ra.startOn && !ra.cancel, "Cancel: the room stops searching, Start is back", ra);
    await click(A, '#brRoom .tn-foot [data-a="start"]'); await A.waitForFunction(() => BR.R && BR.R.search, null, { timeout: 5000 }).catch(() => {});

    // ---- Beta presses Start in his own room: they play
    await B.evaluate(() => shRoomOpen("shashka")); await sleep(400); await click(B, '#brRoom [data-a="create"]');
    await B.waitForFunction(() => BR.R && BR.R.code, null, { timeout: 8000 }); await sleep(300);
    await click(B, '#brRoom .tn-foot [data-a="start"]');
    const inGame = p => p.waitForFunction(() => BGS.shashka && BGS.shashka.U.on && BGS.shashka.U.net && BGS.shashka.U.net.room, null, { timeout: 10000 }).then(() => true).catch(() => false);
    const [ga, gb] = await Promise.all([inGame(A), inGame(B)]);
    const rooms = await Promise.all([A, B].map(p => p.evaluate(() => BGS.shashka.U.net && BGS.shashka.U.net.room)));
    ok(ga && gb && rooms[0] && rooms[0] === rooms[1], "Beta's Start finds Alpha: both phones are in the SAME online checkers match", { ga, gb, rooms });
    ok(await A.evaluate(() => !document.getElementById("brRoom").classList.contains("on")), "the room window is closed for the match");
    await sleep(800); await shot(A, "5-match");
    for (const p of [A, B]) await p.evaluate(() => { try { shLeaveOnline(); } catch (e) {} for (const g of Object.values(BGS)) { g.U.on = false; } for (const id of ["shScr", "mcScr"]) { const e = document.getElementById(id); if (e) e.classList.remove("on"); } });
    await sleep(500);

    // ---- the mafia window while it searches (drawn from a room message: the server's own run is server/test_bsearch.js)
    const mf = await A.evaluate(() => { const me = brMy(), s = {uid: me, name: "Alpha", avatar: 1, frame: 0, level: 3}; BR.want = "mafia"; const ov = brEnsure(); ov.classList.add("on");
      BR.R = {t: "broom", code: "MAFX", game: "mafia", max: 8, state: "open", host: 0, stake: 0, to: 0, srch: 1, search: 1, sat: 4000, id: "", seats: [s, null, null, null, null, null, null, null]}; BR.sAt = Date.now() - 4000; brRender();
      const f = ov.querySelector(".tn-foot"); return { foot: f.innerText, keys: [...f.querySelectorAll("[data-a]")].map(x => x.dataset.a), seek: ov.querySelectorAll(".br-seek").length }; });
    ok(/Looking for players/i.test(mf.foot) && /Start now \(with bots\)/i.test(mf.foot) && mf.keys.join() === "start,unsearch" && mf.seek === 7, "mafia, searching: 'Searching…' in the free seats, 'Looking for players…' in the foot, 'Start now (with bots)' and Cancel", mf);
    await shot(A, "6-mafia");
    const mf2 = await A.evaluate(() => { BR.R = {...BR.R, search: 0}; BR.sAt = 0; brRender(); return document.querySelector("#brRoom .tn-foot").innerText; });
    ok(/random opponent/i.test(mf2), "mafia alone, not searching yet: Start says it looks for others first", mf2);
    await A.evaluate(() => { BR.R = null; brClose(); });

    ok(errs.length === 0, "no page errors", errs.slice(0, 4));
  } catch (e) { fail++; console.log("FAIL: exception", e && e.stack); }
  finally { await b.close(); srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
