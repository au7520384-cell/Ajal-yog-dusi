#!/usr/bin/env node
// An online 2v2 room in the WORLD CHAT:  node tools/test_world_team.js   (B8_ROOT=<repo copy>; SHOT=dir saves pictures; about 2 minutes; the real server + 5 Chromium phones)
// The owner (Dec 2, picture 9): "the 2v2 room must be able to put its lobby into the world chat too". The host of an open 2v2 room has a 🌐 key in the room window (as the board rooms have it);
// the world chat lists the room as a card (🤝 Online 2v2, seats n/4, the host); the code is never in the list; Join asks the host (a banner: yes / no); only a yes opens the room for the asking player.
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), SHOT = process.env.SHOT || "", P = +process.env.TEST_PORT || 8806;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const until = async (fn, to = 15000, step = 150) => { const t0 = Date.now(); while (Date.now() - t0 < to) { if (await fn()) return true; await sleep(step); } return false; };
(async () => {
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8wt-")), base = `http://localhost:${P}`;
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, WORLD_REQ_MS: "8000" }, stdio: "ignore" });
  await until(() => fetch(base + "/api/health").then(r => r.ok).catch(() => false), 60000, 300);
  const b = await chromium.launch(), errs = [];
  const open = async name => {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", deviceScaleFactor: SHOT ? 2 : 1, hasTouch: true, isMobile: true }), p = await ctx.newPage(); p._ctx = ctx; p._name = name;
    p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 240)));
    await p.addInitScript(n => { window.__WZ_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" })); }, name);
    await p.goto(base + "/", { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.__toasts = []; window.toast = (i, t) => window.__toasts.push(String(t)); }); await sleep(1500);
    await p.evaluate(() => Net.ensure().then(() => Net.connect())); await sleep(500); return p;
  };
  const world = p => p.evaluate(() => Net.api("/api/world").then(r => ({ lobbies: r.lobbies, raw: JSON.stringify(r) })));
  const card = p => p.evaluate(() => [...document.querySelectorAll("#wLobList .wlc")].map(c => ({ t: c.querySelector(".wlt").textContent, host: (c.querySelector(".wln b") || {}).textContent, btn: (c.querySelector("button[data-w]") || {}).textContent, dis: !!(c.querySelector("button[data-w]") || {}).disabled, off: c.classList.contains("off") })));
  const seats = p => p.evaluate(() => document.querySelectorAll("#tnRoom .tn-seat:not(.free)").length);
  const inRoom = p => p.evaluate(() => !!(document.getElementById("tnRoom") && document.getElementById("tnRoom").classList.contains("on")) && !!TN.code);
  const ask = async (guest, host, yes) => {   // the guest taps Join on the card, the host answers the banner
    await guest.evaluate(() => { window.__toasts = []; document.querySelector("#wLobList [data-w]").click(); });
    const got = await until(() => host.evaluate(() => !!document.querySelector("#wReq .wrq .y")), 6000);
    if (got) await host.evaluate(y => document.querySelector("#wReq .wrq " + (y ? ".y" : ".n")).click(), yes);
    return got;
  };
  try {
    const A = await open("Ann"), B = await open("Bob"), C = await open("Cat"), D = await open("Dan"), E = await open("Eve");
    for (const x of [A, B, C, D, E]) await x.evaluate(() => toMenu("mini"));
    // ------------------------------------------------------------------ Ann opens a 2v2 room
    await A.evaluate(() => tnOpen()); await sleep(600);
    ok(await A.evaluate(() => !document.querySelector('#tnRoom [data-a="world"]')), "before the room exists the 2v2 window has no 🌐 key");
    await A.evaluate(() => document.querySelector('#tnRoom [data-a="create"]').click());
    ok(await until(() => A.evaluate(() => /^[A-Z2-9]{4}$/.test((document.querySelector("#tnRoom .tn-codev") || {}).textContent || "")), 8000), "a 2v2 room is made");
    const code = await A.evaluate(() => document.querySelector("#tnRoom .tn-codev").textContent);
    ok(await A.evaluate(() => !!document.querySelector('#tnRoom [data-a="world"]')), "the host's room window has the 🌐 key (the world chat)");
    if (SHOT) await A.screenshot({ path: path.join(SHOT, "01_room.png") });
    ok((await world(B)).lobbies.length === 0, "nothing is in the world chat yet");
    await A.evaluate(() => document.querySelector('#tnRoom [data-a="world"]').click()); await sleep(800);
    ok(await A.evaluate(() => window.__toasts.some(t => /world chat/i.test(t))), "the 🌐 key posts the room (a note says so)", await A.evaluate(() => window.__toasts));
    const w1 = await world(B), L = w1.lobbies[0];
    ok(w1.lobbies.length === 1 && L.kind === "team" && L.n === 1 && L.max === 4 && L.open === true && L.name === "Ann", "the world list has the card: a 2v2 room, 1 of 4, open, Ann's", L);
    ok(!w1.raw.includes(code), "the room's code is NOT in what the world chat sends to everybody");
    ok(await A.evaluate(() => document.querySelector('#tnRoom [data-a="world"]').disabled), "the key rests for a few seconds after a post");
    ok(await A.evaluate(() => Net.api("/api/world/lobby", { team: 1 }).then(() => "posted").catch(e => String(e && e.message))) === "wait", "a second post right away is asked to wait by the server (no flood)");

    // ------------------------------------------------------------------ Bob sees the card and asks to join; Ann says yes
    await B.evaluate(() => WorldChat.open()); await sleep(900);
    const c1 = await card(B); ok(c1.length === 1 && /2v2/.test(c1[0].t) && /1\/4/.test(c1[0].t) && c1[0].host === "Ann" && /Join/.test(c1[0].btn) && !c1[0].dis, "Bob's world chat shows the card: Online 2v2, 1/4, the host, a Join key", c1);
    if (SHOT) await B.screenshot({ path: path.join(SHOT, "02_world.png") });
    ok(await ask(B, A, true), "Ann gets the question (a banner with yes / no) over her room window");
    ok(await until(() => inRoom(B), 10000), "yes: Bob's 2v2 room window opens");
    ok(await B.evaluate(c => TN.code === c, code) && !(await B.evaluate(() => document.getElementById("wChat").classList.contains("on"))), "Bob is in Ann's room (the code came only with the yes), the world chat is closed");
    ok(await until(async () => (await Promise.all([A, B].map(seats))).every(n => n === 2), 8000), "both phones show the two seats taken");
    const w2 = await world(C); ok(w2.lobbies.length === 1 && w2.lobbies[0].n === 2 && w2.lobbies[0].open === true, "the card says 2/4, still open", w2.lobbies[0]);
    // joining the room I am already in is just "in" (with the code, as a 2v2 room); a card that does not exist is "gone"
    const wid = w2.lobbies[0].wid, again = await B.evaluate(w => Net.api("/api/world/join", { wid: w }), wid);
    ok(again.state === "in" && again.code === code && again.team === 1, "Join on the room I am already in answers 'in' with the room (2v2)", again);
    ok((await B.evaluate(() => Net.api("/api/world/join", { wid: "zzzz" }))).state === "gone", "a Join on a card that does not exist says gone");

    // ------------------------------------------------------------------ Cat asks: Ann says NO; then Cat asks again and Ann says yes
    await C.evaluate(() => WorldChat.open()); await sleep(900);
    ok(await ask(C, A, false), "Ann is asked again (Cat)");
    ok(await until(() => C.evaluate(() => window.__toasts.some(t => /declined/i.test(t))), 8000), "no: Cat is told 'the lobby owner declined'", await C.evaluate(() => window.__toasts));
    ok(!(await inRoom(C)) && (await seats(A)) === 2, "...and she is not in the room (2 seats)");
    await sleep(1500);
    ok(await ask(C, A, true), "Cat asks once more, Ann is asked");
    ok(await until(() => inRoom(C), 10000), "yes: Cat's room window opens");
    // Dan: yes -> the room is full
    await D.evaluate(() => WorldChat.open()); await sleep(900);
    ok(await ask(D, A, true), "Dan asks, Ann is asked");
    ok(await until(() => inRoom(D), 10000), "yes: Dan's room window opens");
    ok(await until(async () => (await Promise.all([A, B, C, D].map(seats))).every(n => n === 4), 8000), "all four phones show the four seats taken");
    ok(await A.evaluate(() => !document.querySelector('#tnRoom [data-a="world"]')), "the room is full: the host's 🌐 key is gone");
    const w3 = await world(E); ok(w3.lobbies.length === 1 && w3.lobbies[0].n === 4 && w3.lobbies[0].open === false, "the card is closed (4/4)", w3.lobbies[0]);
    await E.evaluate(() => WorldChat.open()); await sleep(900); const c3 = await card(E); ok(c3.length === 1 && c3[0].dis && c3[0].off, "Eve sees the card, Join is off", c3);
    ok(((await E.evaluate(() => Net.api("/api/world/join", { wid: document.querySelector("#wLobList [data-w]").dataset.w }))).state) === "full", "a Join on a full room says full");
    if (SHOT) await E.screenshot({ path: path.join(SHOT, "03_full.png") });
    await E.evaluate(() => WorldChat.close());
    // a player who is not the host (or has no room) cannot post
    ok(await B.evaluate(() => Net.api("/api/world/lobby", { team: 1 }).then(() => false).catch(e => /nolobby/.test(String(e && e.message)))), "a player who is not the host cannot post the room");
    ok(await E.evaluate(() => Net.api("/api/world/lobby", { team: 1 }).then(() => false).catch(e => /nolobby/.test(String(e && e.message)))), "a player who has no room cannot post one");

    // ------------------------------------------------------------------ one seat is given up: the card opens again; the match starts: the card leaves
    await D.evaluate(() => { document.querySelector('#tnRoom [data-a="close"]').click(); }); await sleep(900);
    const w4 = await world(E); ok(w4.lobbies.length === 1 && w4.lobbies[0].n === 3 && w4.lobbies[0].open === true, "Dan leaves: the card says 3/4 and is open again", w4.lobbies[0]);
    await A.evaluate(() => document.querySelector('#tnRoom [data-a="start"]').click()); await sleep(1500);
    ok((await world(E)).lobbies.length === 0, "the match starts: the card leaves the list");
    for (const x of [A, B, C]) await x.evaluate(() => { try { toMenu("mini"); } catch (e) {} }); await sleep(800);

    // ------------------------------------------------------------------ the host leaves a posted room: the card is gone
    for (const x of [A, B, C]) await x.evaluate(() => { try { Net.send({ t: "tleave" }); } catch (e) {} TN.R = null; TN.code = ""; tnClose(); window.__toasts = []; }); await sleep(800);
    await A.evaluate(() => { tnOpen(); }); await sleep(500);
    await A.evaluate(() => { TN.busy = 0; document.querySelector('#tnRoom [data-a="create"]').click(); });
    ok(await until(() => A.evaluate(() => /^[A-Z2-9]{4}$/.test((document.querySelector("#tnRoom .tn-codev") || {}).textContent || "")), 8000), "a new 2v2 room is made");
    await A.evaluate(() => document.querySelector('#tnRoom [data-a="world"]').click()); await sleep(800);
    ok((await world(E)).lobbies.length === 1, "it is posted");
    await A.evaluate(() => { document.querySelector('#tnRoom [data-a="close"]').click(); }); await sleep(900);
    ok((await world(E)).lobbies.length === 0, "the host leaves: the card is gone");
    ok(errs.length === 0, "no page errors", errs.slice(0, 6));
    for (const x of [A, B, C, D, E]) await x._ctx.close();
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  srv.kill("SIGTERM"); await sleep(500); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) {}
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} process.exit(fail ? 1 : 0);
})();
