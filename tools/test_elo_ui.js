#!/usr/bin/env node
// THE ELO RATING SCREEN on a real phone page and the real server:  node tools/test_elo_ui.js   (B8_ROOT=<repo copy>; about 2 min)
// The owner (Dec 11): "let us add a rating like theirs (Gramora's national rating), ours nicer; it counts points, it is not reset to 0 like the weekly one, the best stay on it and the others can pass
// them; 8-ball, 9-ball, shashka, chess, mafia, hockey, Ludo; ours is counted for the whole world, not only Uzbekistan". The server side is server/test_elo.js; this is the page:
//  - the ratings screen has a 7th tab, the owner's "Mahorat reytingi" picture (Dec 11 (13); the name: Dec 11 (12), "Elo" alone did not say it is a rating; other languages: his picture with their words); it opens the screen on the game the ratings screen was showing,
//    and the first time it explains the rating (once)
//  - the ratings next to the names: the billiards match message, a shashka room's seats and the board's player cards; the result window's line "📈 Mahorat reytingi 1 200 → 1 220 +20"
//  - real matches between real accounts (two raw phones on the server) put the players on the table: rank, rating, games, win %; the page's own account is the gold "me" card (its rating, its rank)
//  - the 7 games' chips switch the table (9-ball has its own); a game nobody played shows the empty table; my card says how many games I still need
//  - World / my country: the country's table has only that country's players, its title is the country's name
//  - the ⓘ help has the 6 lines; the table's header and its rows line up (rating, 7 days, win %)
//  - a rated match the page itself plays (the server's queue, both phones agree) tells the page at once: a toast "8-ball: 1 240 (+20)", the card and the table are drawn again with the new rating
//  - all 16 languages: no Uzbek text left on the screen or in the help, no label cut off, no sideways overflow (915x412 and 740x360)
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
// (the badge is compared by its full address: the page the server gives from web/ keeps its pictures in files, IMG.mahorat is "i/..." there and img.src the whole address)
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8398, base = `http://localhost:${P}`;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const api = async (p, body, acct) => (await fetch(base + p, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(acct ? { Authorization: "Bearer " + acct.id + ":" + acct.token } : {}) }, body: body ? JSON.stringify(body) : undefined })).json();
function client(acct) {
  const c = { acct, msgs: [], ws: null };
  c.open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${P}/ws?id=${acct.id}&token=${acct.token}`); c.ws = ws; ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.t !== "ast") c.msgs.push(m); }; ws.onopen = () => res(); ws.onerror = () => rej(new Error("ws")); });
  c.send = m => c.ws.send(JSON.stringify(m));
  c.wait = async (pred, ms = 4000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.msgs.find(pred); if (m) return m; await sleep(20); } return null; };
  c.clear = () => { c.msgs.length = 0; };
  return c;
}
async function pool(x, y, rule) {   // x beats y in a played match: the queue, a shot each, both phones say x won
  x.clear(); y.clear();
  x.send({ t: "queue", city: "lon", cue: "start", ...(rule ? { rule } : {}) }); await x.wait(m => m.t === "queued");
  y.send({ t: "queue", city: "lon", cue: "start", ...(rule ? { rule } : {}) });
  const mx = await x.wait(m => m.t === "match"), my = await y.wait(m => m.t === "match");
  if (!mx || !my) return null;
  x.send({ t: "shot", a: 1, p: 0.5 }); await sleep(30); y.send({ t: "shot", a: 1, p: 0.5 }); await sleep(30);
  x.send({ t: "result", winner: mx.seat }); y.send({ t: "result", winner: mx.seat });
  await x.wait(m => m.t === "end", 7000); return x.wait(m => m.t === "elo", 3000);
}
const UZ_WORDS = ["Jahon reytingi", "Milliy reyting", "Butun dunyo", "daqiqada yangilanadi", "O'yinchilar", "Partiyalar", "Reytingli", "7 kun", "Eng yuqori", "O'rin", " partiya", "Hali jadvalda",
  "Hali hech kim", "Jadvalga chiqish", "Dunyo", "Davlat", "reytingi bor", "Botlarga qarshi", "darhol o'zgaradi", "nolga tushmaydi", "Kuchliroq raqib", "Yopish", "Elo reyting", "Mahorat reytingi", "haqiqiy kuchingiz"];
const LOOK = () => {   // what the Elo screen shows now
  const tx = s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, " ").trim() : null; };
  return { on: document.getElementById("eloScr") && document.getElementById("eloScr").classList.contains("on"), game: ELO_UI.game, scope: ELO_UI.scope, title: tx("#eloTtl"), hero: tx("#eloHero"), me: tx("#eloMe"),
    chips: [...document.querySelectorAll("#eloGames .gch")].map(e => e.textContent.replace(/\s+/g, " ").trim()), chipOn: tx("#eloGames .gch.on"),
    rows: [...document.querySelectorAll("#eloList .lbr.eloR")].map(r => ({ me: r.classList.contains("me"), name: (r.querySelector(".nm b") || {}).textContent, rt: (r.querySelector(".eloRt") || {}).textContent, d7: (r.querySelector(".eloD") || {}).textContent, wp: (r.querySelector(".eloW") || {}).textContent, n: (r.querySelector(".nm small") || {}).textContent })),
    empty: !!document.querySelector("#eloList .eloEmpty"), seg: [...document.querySelectorAll("#eloSeg button")].map(b => (b.classList.contains("on") ? "*" : "") + b.textContent.trim()) };
};
const FIT = () => {   // labels cut off, columns out of line, sideways overflow
  const cut = [...document.querySelectorAll("#eloScr .eloStats span, #eloScr .eloChips small, #eloScr .eloHT small, #eloScr .eloHT b, #eloScr .eloUpd, #eloScr .eloMeN small, #eloScr .eloSeg button, #eloScr .eloTitle span, #eloCols span:not(:nth-child(3)), #eloList .eloRt, #eloList .eloD, #eloList .eloW, #eloList .nm small")]
    .filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.className + ":" + e.textContent.trim());
  const sp = [...document.querySelectorAll("#eloCols span")], row = document.querySelector("#eloList .lbr.eloR"), R = e => e.getBoundingClientRect();
  const txt = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
  const line = row && sp.length === 5 ? [[sp[2], row.querySelector(".eloRt")], [sp[3], row.querySelector(".eloD")], [sp[4], row.querySelector(".eloW")]].map(([h, c]) => Math.abs(R(h).right - R(c).right)) : null;
  const ov = sp.length === 5 ? txt(sp[1]).right - txt(sp[2]).left : 0;   // the rating's label runs into the player's label
  const scr = document.getElementById("eloScr");
  return { cut, line, ov: Math.round(ov), side: Math.max(document.documentElement.scrollWidth - innerWidth, scr.scrollWidth - scr.clientWidth) };
};
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8eloui-"));
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, ELO_MIN_GAMES: "1", ELO_SNAP_MS: "400" }, stdio: "ignore" });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch (e) {} await sleep(250); }
  const errs = []; let b = null;
  try {
    // ---- real accounts play real matches: Ann (UZ) beats Bob (UZ) and Cat (TR) at 8-ball; Cat beats Bob at 9-ball
    const acc = {};
    for (const [n, cc] of [["Ann", "UZ"], ["Bob", "UZ"], ["Cat", "TR"]]) { acc[n] = await api("/api/register", { name: n, avatar: 4 }); await api("/api/sync", { country: cc }, acc[n]); }
    const [A, B, C] = [client(acc.Ann), client(acc.Bob), client(acc.Cat)]; for (const c of [A, B, C]) await c.open();
    const e1 = await pool(A, B), e2 = await pool(A, C), e3 = await pool(C, B, "nine");
    ok(e1 && e1.r === 1220 && e2 && e2.game === "eight" && e3 && e3.game === "nine", "three rated matches on the server (two 8-ball, one 9-ball)", [e1, e2, e3]);
    for (const c of [A, B, C]) c.ws.close();
    await sleep(700);

    // ---- the page is Ann's phone
    b = await chromium.launch();
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 200))); p.on("console", m => { if (m.type() === "error" && !/Failed to load resource|flagcdn|clipboard/i.test(m.text())) errs.push("console: " + m.text().slice(0, 160)); });
    await p.addInitScript(a => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); localStorage.setItem("b8acct", JSON.stringify({ id: a.id, token: a.token, code: a.code }));
      if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Ann", avatar: 4, tutDone: true, games: 60, lang: "uz", genderAsked: true, gender: "f", coins: 50000, country: "UZ", countryManual: true })); }, acc.Ann);
    await p.goto(base + "/", { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 }); await sleep(800);
    const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(400);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); Net.ensure().then(() => Net.connect()); }); await sleep(1500);
    const clean = () => p.evaluate(() => document.querySelectorAll("#toasts > *, .toast").forEach(e => e.remove()));

    // ---- the ratings screen: the gold Elo tab opens the Elo screen on the same game
    await p.evaluate(() => go("leader")); await sleep(1200);
    const tab = await p.evaluate(() => { const t = document.getElementById("lbEloTab"), tabs = [...document.querySelectorAll("#leader .lbtabs .tab")]; const i = t && t.querySelector("img.eloBadge"), ir = i && i.getBoundingClientRect(), tt = document.getElementById("eloTtlImg");
      return t ? { alt: i && i.alt, owner: !!i && i.src === new URL(IMG.mahorat, location.href).href, w: i && i.naturalWidth, last: tabs[tabs.length - 1] === t, gold: t.classList.contains("elotab") && t.classList.contains("badge"), n: tabs.length, inside: !!ir && ir.right <= innerWidth + 1 && ir.top >= -1, h: ir && Math.round(ir.height), aria: t.getAttribute("aria-label") } : null; });
    ok(tab && tab.alt === "Mahorat reytingi" && tab.aria === "Mahorat reytingi" && tab.owner && tab.w === 720 && tab.last && tab.gold && tab.inside && tab.h >= 30, "the ratings screen's last tab is the owner's \"Mahorat reytingi\" picture (Dec 11 (13): as it is, loaded, inside the screen)", tab);
    await p.evaluate(() => document.getElementById("lbEloTab").click()); await sleep(1500);
    const intro = await p.evaluate(() => ({ on: document.getElementById("modal").classList.contains("on"), t: document.getElementById("mTitle").textContent, n: document.querySelectorAll("#mExtra .eloHelp p").length, x: document.getElementById("mExtra").textContent, flag: profile.eloIntro }));
    ok(intro.on && intro.t === "Mahorat reytingi" && intro.n === 6 && /shaxmatdagi jahon reytingi \(Elo\)/.test(intro.x) && intro.flag === 1, "the first opening explains the rating (what it is: counted like the world chess rating, Elo)", intro);
    await p.evaluate(() => document.querySelector("#mBtns button").click()); await sleep(400);
    await p.evaluate(() => go("leader")); await sleep(500); await p.evaluate(() => document.getElementById("lbEloTab").click()); await sleep(1200);
    ok(!(await p.evaluate(() => document.getElementById("modal").classList.contains("on"))), "...only the first time");
    let L = await p.evaluate(LOOK);
    const TI = await p.evaluate(() => { const i = document.getElementById("eloTtlImg"), r = i.getBoundingClientRect(); return { owner: i.src === new URL(IMG.mahorat, location.href).href, w: i.naturalWidth, h: Math.round(r.height), alt: i.alt, logo: !!document.querySelector("#eloScr .eloLogo") }; });
    ok(TI.owner && TI.w === 720 && TI.h >= 30 && TI.alt === "Mahorat reytingi" && !TI.logo, "the rating screen's title is the owner's badge too (the old round logo + words are gone)", TI);
    ok(L.on && L.game === "eight" && L.scope === "world" && L.title === "Mahorat reytingi" && L.chips.length === 7 && /8-ball/.test(L.chipOn) && /^9-ball/.test(L.chips[1]), "the tab opens the Elo screen: 8-ball (the ratings screen's billiards), the world, 7 games", L);
    ok(L.rows.length === 3 && L.rows[0].name === "Ann" && L.rows[0].me && L.rows[1].name === "Cat" && L.rows[2].name === "Bob" && L.rows.every(r => /^\d[\d\s]*$/.test(r.rt.replace(/\u00a0|\u202f/g, " "))), "8-ball's world table: Ann first (it is me, gold), then Cat, then Bob", L.rows);
    ok(L.rows[0].wp === "100%" && /2/.test(L.rows[0].n) && L.rows[2].wp === "0%", "a row: games played, win %", L.rows);
    ok(/1[\s\u00a0\u202f]?239Reyting/.test(L.me) && /#1/.test(L.me) && /2 partiya/.test(L.me), "my card (the unit under the big number: Reyting): my rating (1 239: +20 against Bob, +19.4 against Cat who was a little behind), my rank #1, my games", L.me);
    ok(/Jahon reytingi/.test(L.hero) && /Har 1 daqiqada yangilanadi/.test(L.hero) && /3O'yinchilar2Partiyalar3Reytingli/.test(L.hero.replace(/\s/g, "")), "the world's card: its title, when it is drawn again (this server: every 0.4 s, shown as 1 minute), 3 players, 2 matches, 3 rated", L.hero);
    let F = await p.evaluate(FIT);
    ok(F.line && F.line.every(d => d <= 6) && F.ov <= 0 && !F.cut.length && F.side <= 0, "the header lines up with the rows, nothing is cut off, no sideways overflow", F);

    // ---- 9-ball: its own table; I have not played it
    await p.evaluate(() => document.querySelector('#eloGames .gch:nth-child(2)').click()); await sleep(1300);
    L = await p.evaluate(LOOK);
    ok(L.game === "nine" && L.rows.length === 2 && L.rows[0].name === "Cat" && L.rows[1].name === "Bob" && !L.rows.some(r => r.me), "9-ball has its own table (Cat, Bob)", L.rows);
    ok(/Hali jadvalda emassiz/.test(L.me) && /1[\s\u00a0\u202f]?200/.test(L.me) && /yana 1 ta partiya/.test(L.me), "my 9-ball card: not on the table yet, 1 200, one game to go", L.me);
    // ---- my country: only Uzbekistan's players
    await p.evaluate(() => document.querySelector('#eloSeg button[data-es="country"]').click()); await sleep(1300);
    L = await p.evaluate(LOOK);
    ok(L.scope === "country" && L.rows.length === 1 && L.rows[0].name === "Bob" && /O.zbekiston/.test(L.hero) && /Milliy reyting/.test(L.hero) && L.seg[1].startsWith("*"), "the country's table: only Uzbekistan's players (Cat is Turkish), titled with the country", L);
    await p.evaluate(() => document.querySelector('#eloSeg button[data-es="world"]').click()); await sleep(900);
    // ---- a game nobody played
    await p.evaluate(() => document.querySelector('#eloGames .gch:nth-child(3)').click()); await sleep(1300);
    L = await p.evaluate(LOOK);
    const emptyTxt = await p.evaluate(() => document.getElementById("eloList").textContent);
    ok(L.game === "shashka" && L.empty && !L.rows.length && /Hali hech kim/.test(emptyTxt) && /kamida 1 ta/.test(emptyTxt), "a game nobody played: the empty table (\"play at least 1 rated game\")", [L, emptyTxt]);
    // ---- the help
    await p.evaluate(() => document.getElementById("eloInfo").click()); await sleep(700);
    const help = await p.evaluate(() => ({ on: document.getElementById("modal").classList.contains("on"), title: document.getElementById("mTitle").textContent, n: document.querySelectorAll("#mExtra .eloHelp p").length, t: document.getElementById("mExtra").textContent, fit: document.getElementById("mExtra").scrollHeight <= document.getElementById("mExtra").clientHeight + 1 }));
    ok(help.on && help.title === "Mahorat reytingi" && /\(Elo\)/.test(help.t) && help.n === 6 && /1[\s\u00a0\u202f]?200/.test(help.t) && /har 1 daqiqada/.test(help.t) && /kamida 1 ta/.test(help.t) && /kuniga 3/.test(help.t), "the ⓘ help: 6 lines (start 1 200, the table's period, the minimum of games, 3 a day with one opponent)", help);
    ok(help.fit, "the help fits a 915x412 phone without scrolling", help);
    await p.evaluate(() => document.querySelector("#mBtns button").click()); await sleep(500);

    // ---- the page itself plays a rated 8-ball match: the server tells it at once
    await p.evaluate(() => document.querySelector('#eloGames .gch:nth-child(1)').click()); await sleep(1200); await clean();
    const Bo = client(acc.Bob); await Bo.open();
    const city = await p.evaluate(() => { window.__fo = findOpponent(CITIES[0]); return CITIES[0].id; }); await sleep(900);   // the page's own search (as its city button does)
    Bo.send({ t: "queue", city, cue: "start" });
    const bm = await Bo.wait(m => m.t === "match", 6000);
    ok(!!bm, "the page and Bob meet in the queue", bm);
    if (bm) {
      const mySeat = 1 - bm.seat;
      await p.evaluate(() => Net.send({ t: "shot", a: 1, p: 0.5 })); await sleep(60); Bo.send({ t: "shot", a: 1, p: 0.5 }); await sleep(60);
      await p.evaluate(s => Net.send({ t: "result", winner: s }), mySeat); Bo.send({ t: "result", winner: mySeat });
      const be = await Bo.wait(m => m.t === "elo", 6000);
      ok(be && be.game === "eight" && be.d < 0, "Bob is told his loss", { be, bob: Bo.msgs.map(m => m.t + (m.reason ? ":" + m.reason : "")), page: await p.evaluate(() => ({ mode, scr: (document.querySelector(".screen.on") || {}).id })) });
      await sleep(900);
      const t = await p.evaluate(() => ({ toast: [...document.querySelectorAll("#toasts > *, .toast")].map(e => e.textContent.replace(/\s+/g, " ").trim()).join(" | "), mine: ELO_UI.mine && ELO_UI.mine.eight }));
      ok(/8-ball/.test(t.toast) && /\+\d/.test(t.toast) && /Mahorat reytingi/.test(t.toast) && t.mine && t.mine.r > 1240 && t.mine.n === 3, "the page is told at once: a toast \"8-ball: <rating> (+<points>)\", its rating is the new one", t);
      const fo = await p.evaluate(async () => { const f = await window.__fo; return f && f.net ? { elo: f.net.elo, seat: f.net.seat } : null; });
      ok(fo && Array.isArray(fo.elo) && fo.elo[fo.seat] === 1239 && fo.elo[1 - fo.seat] === bm.elo[bm.seat] && bm.elo[bm.seat] < 1200, "the match message brings both ratings (mine 1 239, Bob's): shown next to the names", { fo, bob: bm.elo });
      const hud = await p.evaluate(async () => { const f = await window.__fo; earlyNet.length = 0; /* (the test's bare "shot"s of this match are not replayed) */ startMatch("ai", CITIES[0], f.opp, f.net); await new Promise(r => setTimeout(r, 400)); const e = game.players.map(q => q.elo); game.over = true; return e; });
      ok(hud[0] === 1239 && hud[1] === fo.elo[1 - fo.seat], "the match's players carry the ratings (the panel draws them next to the names)", hud);
      await p.evaluate(() => resultScreen(true, "", {name: "Bob", avatar: 2, frame: 0}, 0, [{label: "Menyu", cls: "gray", fn: () => {}}])); await sleep(900);
      const rl = await p.evaluate(() => { const r = document.querySelector("#resList .rrow.eloRow"); return r ? r.textContent.replace(/[\s\u00a0\u202f]+/g, " ").trim() : null; });
      ok(rl && rl.includes("Mahorat reytingi") && rl.includes(`1 239 → ${(t.mine.r + "").replace(/\B(?=(\d{3})+$)/g, " ")}`) && /\+\d/.test(rl), "the result screen shows \"📈 Mahorat reytingi 1 239 → <new> +<points>\"", rl);
      await p.evaluate(() => { toMenu(); go("eloScr"); }); await sleep(1800);
      L = await p.evaluate(LOOK);
      const r = Math.round(t.mine ? t.mine.r : 0);
      ok(L.on && L.rows[0] && L.rows[0].me && /3 partiya/.test(L.me) && L.me.replace(/[\s\u00a0\u202f]/g, "").includes(String(r)), "the card and the table show the new rating and 3 games", { L, r });
      Bo.ws.close();
    }

    // ---- a shashka room with Bob: the ratings next to the names (the room's seats, the board's cards), the result window's line
    {
      await p.evaluate(() => { toMenu("mini"); shPick(); }); await sleep(700);
      await p.evaluate(() => document.querySelector('#mExtra [data-id="online"]').click()); await sleep(600);
      await p.evaluate(() => document.querySelector('#brRoom [data-a="create"]').click()); await sleep(1500);
      const code = await p.evaluate(() => (document.querySelector("#brRoom .tn-codev") || {}).textContent || "");
      const Bo = client(acc.Bob); await Bo.open(); Bo.send({ t: "bjoin", code, cue: "start" }); await sleep(1500);
      const seats = await p.evaluate(() => [...document.querySelectorAll("#brRoom .tn-seat:not(.free)")].map(e => ({ nm: e.querySelector("b").textContent, elo: (e.querySelector(".eloTag") || {}).textContent })));
      ok(/^[A-Z2-9]{4}$/.test(code) && seats.length === 2 && seats.every(x => (x.elo || "").replace(/[\s\u00a0\u202f]/g, "") === "1200"), "the room's seats show each player's shashka rating (a new player: 1 200)", { code, seats });
      await p.evaluate(() => document.querySelector('#brRoom [data-a="start"]').click()); await sleep(2500);
      const cards = await p.evaluate(() => ({ on: SHU.on && SHU.mode === "online", tags: [...document.querySelectorAll("#shScr .sh-nm .eloTag")].map(e => e.textContent) }));
      ok(cards.on && cards.tags.length === 2 && cards.tags.every(x => x.replace(/[\s\u00a0\u202f]/g, "") === "1200"), "the board's player cards show both ratings next to the names", cards);
      ok(await p.evaluate(() => eloResWhere("shashka") === null), "...no result line while the match is on");
      await p.evaluate(() => shEndNow(SHU.my, "resign")); await sleep(1800);
      await p.evaluate(() => eloOnPush({ t: "elo", game: "shashka", r: 1220, d: 20, n: 1, s: 1, min: 1 })); await sleep(500);
      const rw = await p.evaluate(() => ({ on: document.getElementById("modal").classList.contains("on"), line: ((document.querySelector("#mExtra .eloRes") || {}).textContent || "").replace(/[\s\u00a0\u202f]+/g, " ").trim(), up: !!document.querySelector("#mExtra .eloRes em.up") }));
      ok(rw.on && rw.line.includes("Mahorat reytingi") && rw.line.includes("1 200 → 1 220") && rw.line.includes("+20") && rw.up, "the result window shows \"📈 Mahorat reytingi 1 200 → 1 220 +20\" (green)", rw);
      await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); shClose(); }); Bo.ws.close(); await sleep(600);
    }

    // ---- 16 languages: no Uzbek left, nothing cut off, at two phone sizes
    const langs = await p.evaluate(() => Object.keys(LANGS));
    ok(langs.length === 16, "16 languages", langs);
    for (const [w, h] of [[915, 412], [740, 360]]) {
      await p.setViewportSize({ width: w, height: h }); await sleep(500);
      for (const l of langs) {
        const r = await p.evaluate(async l => {
          applyLang(l); go("leader"); await new Promise(r => setTimeout(r, 300));
          const t = document.getElementById("lbEloTab"), tr = t.getBoundingClientRect(), row = t.parentNode;
          const bi = t.querySelector("img.eloBadge"), br = bi.getBoundingClientRect(), prev = t.previousElementSibling.getBoundingClientRect();
          const tab = { txt: bi.alt, inside: br.right <= innerWidth + 1 && br.left >= prev.right - 8 && br.top >= -1, cut: false, w: bi.naturalWidth, own: bi.src === new URL(IMG.mahorat, location.href).href, made: /^data:image\/(webp|png)/.test(bi.src) && bi.src !== new URL(IMG.mahorat0, location.href).href };
          go("eloScr"); await new Promise(r => setTimeout(r, 350));
          const ti = document.getElementById("eloTtlImg"); tab.title = ti.src === bi.src && ti.naturalWidth === 720;
          const scr = document.getElementById("eloScr").innerText; eloHelp(); await new Promise(r => setTimeout(r, 150));
          const hlp = document.getElementById("mTitle").textContent + " " + document.getElementById("mExtra").innerText; document.getElementById("modal").classList.remove("on");
          return { scr, hlp, tab };
        }, l);
        const F2 = await p.evaluate(FIT);
        if (l !== "uz") { const left = UZ_WORDS.filter(s => (r.scr + " " + r.hlp).includes(s)); ok(!left.length, `${l} ${w}x${h}: no Uzbek text left`, left); }
        ok(r.tab.inside && r.tab.w === 720 && r.tab.title && (l === "uz" ? r.tab.own : r.tab.made && !r.tab.own && !r.tab.txt.includes("Mahorat")), `${l} ${w}x${h}: the badge tab "${r.tab.txt}" (${l === "uz" ? "the owner's picture as it is" : "his picture with the words in this language"}) is inside the screen, over no other tab; the title is the same picture`, r.tab);
        ok(!F2.cut.length && F2.side <= 0 && F2.ov <= 2 && (!F2.line || F2.line.every(d => d <= 6)), `${l} ${w}x${h}: nothing cut off, the columns line up, no sideways overflow`, F2);
      }
    }
    await p.evaluate(() => applyLang("uz"));
    ok(!errs.length, "no page errors", errs);
  } catch (e) { fail++; console.log("FAIL: crashed", e && e.stack ? e.stack.slice(0, 600) : e); }
  finally { if (b) await b.close(); await new Promise(r => { srv.once("exit", r); srv.kill("SIGTERM"); setTimeout(r, 5000); }); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {} }
  console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
