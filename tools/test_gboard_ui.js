#!/usr/bin/env node
// The weekly boards of the other games on the PLAYER'S side (server: server/test_gboard.js):  node tools/test_gboard_ui.js   (B8_ROOT=<repo copy>; SHOT=<dir> saves pictures; about 2 minutes)
// The owner (Dec 2): "each game (shashka, chess, mafia, air hockey, table tennis - Ludo since Dec 10) gets its own rating, a 7-day contest like billiard's, prizes 1st 150, 2nd 100, 3rd 50, announced after the 7 days like billiard's,
// use billiard's rating look, everything in a row".
//  - the rating screen has a ROW of games (billiard + the five); billiard is the default and its tabs work as before
//  - a game's board: billiard's header (emblem, title, countdown, the prizes 150 / 100 / 50, "O'tgan hafta"), billiard's rows, the number is WINS with a cup; my own row is marked; an empty board says so; a note says what counts
//  - the same on narrow phones and in other languages: nothing clipped, no horizontal scrolling of the page
//  - "O'tgan hafta" of a game: billiard's window with a tab for every game, my place and prize, the top 3
//  - the week closes: the prizes (150 / 100 / 50 TABLE COINS, the games' own currency) arrive once with a toast "Game ranking prize · #1 Checkers", the window opens once for a player who took part, not for anybody else
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8813, base = `http://localhost:${P}`, SHOT = process.env.SHOT || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const weekStart = t => { const d = new Date(t), day = (d.getUTCDay() + 6) % 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day); };
const iso = t => new Date(t).toISOString().slice(0, 10);
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8gbui-")), now = Date.now(), cur = iso(weekStart(now)), prev = iso(weekStart(now) - 7 * 864e5);
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const NAMES = ["Ann", "Bob", "Cat", "Dan", "Eve", "Fay", "Gus", "Hal"], acct = {};
  // ---- the databases: this week's wins (run A) / last week's wins, closed at the start of the server (run B)
  const W = { Ann: { shashka: 12, magic: 2 }, Bob: { shashka: 9, magic: 5 }, Cat: { shashka: 9, mafia: 7 }, Dan: { shashka: 4, mafia: 6, hockey: 3 }, Eve: { shashka: 3, mafia: 6 }, Fay: { shashka: 2 }, Gus: { shashka: 1 }, Hal: {} };
  const AT = { Ann: 10, Bob: 20, Cat: 30, Dan: 40, Eve: 50, Fay: 60, Gus: 70, Hal: 80 };
  const makeDb = (week, stateWeek) => {
    const db = { users: {}, codes: {}, purchases: {}, meta: { state: { week: stateWeek } }, clubs: {}, dms: {}, p2p: {} };
    NAMES.forEach((n, i) => { const nn = String(i).padStart(2, "0"), id = ("h" + nn).padEnd(16, "a"), token = ("t" + nn + "h").padEnd(48, "k"), code = ("H" + nn).padEnd(7, "Z"); acct[n] = { id, token };
      db.users[id] = { id, token, code, name: n, avatar: i + 1, frame: i % 5, level: 4 + i * 7, xp: 0, won: 0, wins: 0, games: 0, friends: [], referredBy: null, referrals: [], grants: [], inbox: [], gifted: {}, created: now - 20 * 864e5, lastSeen: now - 6 * 864e5, country: ["UZ", "RU", "TH", "TR", "US", "JP", "UZ", "DE"][i], league: 0,
        gw: Object.keys(W[n]).length ? { week, w: { ...W[n] }, at: Object.fromEntries(Object.keys(W[n]).map(k => [k, AT[n]])), vs: {} } : undefined };
      db.codes[code] = id; });
    return db;
  };
  let srv; const startServer = async db => {
    if (srv) { srv.kill("SIGTERM"); await sleep(1100); }
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); fs.mkdirSync(tmp, { recursive: true }); fs.writeFileSync(path.join(tmp, "db.json"), JSON.stringify(db));
    srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" });
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch (e) {} await sleep(300); }
  };
  const b = await chromium.launch(), errs = [];
  const openAs = async (who, lang = "en", vp = { width: 844, height: 390 }) => {
    const ctx = await b.newContext({ viewport: vp, locale: lang === "uz" ? "uz-UZ" : "en-US", serviceWorkers: "block" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(who + ": " + e.message.slice(0, 200)));
    const prof = { name: who, avatar: NAMES.indexOf(who) + 1, tutDone: true, games: 60, genderAsked: true, gender: "m", lang, coins: 1000, cash: 5, cues: ["start"], cue: "start", country: "UZ", countryManual: true, lwSeen: "", level: 4 + NAMES.indexOf(who) * 7, medals: Object.fromEntries([...Array(32).keys()].map(k => [k, 1])) };   // (every medal is there already: no "NEW MEDAL" windows over the pictures)
    await p.addInitScript(([pr, a]) => { try { if (!localStorage.getItem("billiard8v2")) { localStorage.setItem("billiard8v2", JSON.stringify(pr)); localStorage.setItem("b8acct", JSON.stringify(a)); localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); } } catch (e) {} }, [prof, acct[who]]);
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
    await p.goto(`${base}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 });
    await p.evaluate(() => { try { vipShownSession = true; } catch (e) {} });
    return { p, ctx };
  };
  const board = async (p, game) => {   // opens the rating screen on a game and waits for its rows / empty text
    await p.evaluate(g => { lbGame = g; go("leader"); }, game);
    await p.waitForFunction(() => document.querySelector("#lbList .lbr, #lbList .muted") && !/Yuklanmoqda|Loading/.test(document.getElementById("lbList").textContent), null, { timeout: 15000 });
    await sleep(250);
  };
  const info = p => p.evaluate(() => {
    const rows = [...document.querySelectorAll("#lbList .lbr")], num = e => (e.querySelector(".amt") || {}).textContent.trim();
    return {
      game: lbGame, chips: [...document.querySelectorAll("#lbGames .gch")].map(c => ({ g: c.dataset.g, t: c.textContent.trim(), on: c.classList.contains("on"), clip: c.scrollWidth > c.clientWidth + 1 })),
      tabsOn: [...document.querySelectorAll("[data-lb].on")].map(t => t.dataset.lb), ttl: (document.querySelector("#lbInfo .ttl") || {}).textContent, emb: (document.querySelector("#lbInfo .lbemb span") || {}).textContent,
      pz: [...document.querySelectorAll("#lbInfo .pzr > span")].map(s => s.textContent.trim()), pzTcn: document.querySelectorAll("#lbInfo .pzr .tcn").length, pzCash: document.querySelectorAll("#lbInfo .pzr .cash").length, pzCoinPic: (e => e ? getComputedStyle(e).backgroundImage.startsWith("url(") && e.getBoundingClientRect().width > 8 : false)(document.querySelector("#lbInfo .pzr .tcn")), ends: (document.getElementById("lbEnds") || {}).textContent, last: !!document.getElementById("lbLast"),
      names: rows.map(r => r.querySelector(".nm b").textContent), amts: rows.map(num), cups: rows.every(r => r.querySelector(".amt .gwi")), coins: rows.some(r => r.querySelector(".amt .coin")), me: rows.map(r => r.classList.contains("me")), cls: rows.map(r => /r([123])/.exec(r.className) ? RegExp.$1 : ""),
      hs: [...new Set(rows.map(r => Math.round(r.getBoundingClientRect().height)))], note: (document.querySelector("#lbList .lbnote") || {}).textContent || "", empty: !rows.length ? document.getElementById("lbList").textContent.trim().slice(0, 80) : "",
      cols: document.querySelector("#leader .lbcols span:last-child").textContent, over: document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1, box: (b => ({ sw: b.scrollWidth, cw: b.clientWidth }))(document.getElementById("lbGames")),
      avs: rows.map(r => r.querySelector(".avc") ? Math.round(r.querySelector(".avc").getBoundingClientRect().width) : 0),
    };
  });
  const T0 = (p, k) => p.evaluate(k => T(k), k);
  const shot = async (p, name) => { if (!SHOT) return; await p.evaluate(() => { const t = document.getElementById("toasts"); if (t) t.style.visibility = "hidden"; }); await p.screenshot({ path: path.join(SHOT, name) }); };   // (the toasts of a fresh test profile - a daily reward, an achievement - are hidden for the pictures)
  try {
    // ============================================================ run A: this week's boards
    await startServer(makeDb(cur, cur));
    let { p, ctx } = await openAs("Cat"); await sleep(1500);
    await board(p, "billiard");
    let i = await info(p);
    ok(i.chips.length === 6 && i.chips.map(c => c.g).join() === "billiard,shashka,magic,mafia,hockey,ludo", "the rating screen has a row of 6 games: billiard + shashka, chess, mafia, air hockey, Ludo", i.chips);
    ok(i.chips[0].on && i.chips.filter(c => c.on).length === 1 && i.game === "billiard" && i.tabsOn.join() === "world", "billiard is on by default, with its own tab (world)", { chips: i.chips.map(c => c.on), tabs: i.tabsOn });
    ok(i.coins && !i.cups && i.cols.toLowerCase().includes("weekly"), "billiard's rows still show the coins won, the column says 'Weekly winnings'", { cols: i.cols, coins: i.coins });
    ok(i.pzCash === 3 && i.pzTcn === 0, "billiard's prizes stay cash (💵): three cash icons, no table coin", { cash: i.pzCash, tcn: i.pzTcn });
    await shot(p, "01_billiard.png");
    // ---- shashka: 7 players, Cat is #3 (9 wins, after Bob who reached it first)
    await p.click('#lbGames .gch[data-g="shashka"]'); await p.waitForFunction(() => document.querySelectorAll("#lbList .lbr").length >= 5, null, { timeout: 15000 }); await sleep(300);
    i = await info(p);
    ok(i.game === "shashka" && i.chips[1].on && i.chips.filter(c => c.on).length === 1 && i.tabsOn.length === 0, "a click on 'Shashka' shows its board; billiard's tabs have no 'on' mark", { game: i.game, tabs: i.tabsOn });
    ok(i.ttl === await T0(p, "Shashka") && i.emb.includes("♟"), "the header: the game's emblem and name", [i.ttl, i.emb]);
    ok(i.pz.join() === "150,100,50", "...the prizes 150 / 100 / 50 (like billiard's header)", i.pz);
    ok(i.pzTcn === 3 && i.pzCash === 0 && i.pzCoinPic, "...paid in TABLE COINS: the owner's golden coin picture (three of them, no cash icon)", { tcn: i.pzTcn, cash: i.pzCash, pic: i.pzCoinPic });
    ok(/^\d+[a-zа-я]*\s*\d+[a-zа-я]*\s*\d+[a-zа-я]*\s*\d+s$/i.test(i.ends || "") || /\d/.test(i.ends || ""), "...and a countdown", i.ends);
    ok(i.names.join() === "Ann,Bob,Cat,Dan,Eve,Fay,Gus" && i.amts.map(x => x.replace(/\D/g, "")).join() === "12,9,9,4,3,2,1", "the rows: best first, equal wins -> the earlier win first (Ann 12, Bob 9, Cat 9, Dan 4, Eve 3, Fay 2, Gus 1); Hal has no wins and is not listed", { n: i.names, a: i.amts });
    ok(i.cups && !i.coins && i.cols.toLowerCase().includes("win"), "the number is WINS with a cup (no coins); the column says 'Wins'", { cols: i.cols, cups: i.cups });
    ok(i.me.join() === "false,false,true,false,false,false,false" && i.cls.slice(0, 3).join() === "1,2,3", "my own row (Cat) is marked, the first three have the gold / silver / bronze look", { me: i.me, cls: i.cls });
    ok(i.hs.length === 1, "all rows have the same height (framed avatars do not stretch a row)", i.hs);
    ok(i.last && /real players/i.test(i.note) && /3 wins/i.test(i.note), "an 'O'tgan hafta' button and the note of what counts (real players, at most 3 wins from the same pair)", i.note);
    ok(/table coins/i.test(i.note) && /virtual/i.test(i.note), "...and the note says the prize is table coins, a virtual in-game coin", i.note);
    ok(!i.over, "the page does not scroll sideways", i);
    await shot(p, "02_shashka.png");
    // ---- mafia: another note; a game nobody won (Ludo): empty
    await p.click('#lbGames .gch[data-g="mafia"]'); await p.waitForFunction(() => /mafia|Mafia/i.test((document.querySelector("#lbInfo .ttl") || {}).textContent || "") || document.querySelectorAll("#lbList .lbr").length, null, { timeout: 15000 }); await sleep(300);
    i = await info(p);
    ok(i.names.join() === "Cat,Dan,Eve" && i.amts.map(x => x.replace(/\D/g, "")).join() === "7,6,6" && i.me[0] === true && /at least 3 real players/i.test(i.note), "mafia: Cat 7, Dan 6, Eve 6 (Dan won first); Cat is #1 and marked; the note names the 3-player rule", { n: i.names, a: i.amts, note: i.note });
    await p.click('#lbGames .gch[data-g="ludo"]'); await sleep(900);
    i = await info(p);
    ok(i.names.length === 0 && /./.test(i.empty) && i.pz.join() === "150,100,50" && /real players/i.test(i.note), "Ludo: nobody has won yet: an empty board says so, the prizes and the note are still there", { empty: i.empty, pz: i.pz });
    await shot(p, "03_ludo_empty.png");
    await p.click('#lbGames .gch[data-g="hockey"]'); await sleep(900); i = await info(p);
    ok(i.names.join() === "Dan" && i.amts[0].replace(/\D/g, "") === "3" && i.me.join() === "false", "air hockey: Dan with 3 wins", i);
    // ---- "O'tgan hafta" of a game (no week has closed yet: the window opens, empty)
    await p.click("#lbLast"); await p.waitForSelector("#modal .wk", { timeout: 5000 }); await sleep(300);
    const w = await p.evaluate(() => ({ tabs: [...document.querySelectorAll("#modal .wktab")].map(t => [t.dataset.wk, t.classList.contains("on")]), pz: [...document.querySelectorAll("#modal .wkpz div b")].map(x => x.textContent), rows: document.querySelectorAll("#modal .wkrow").length, empty: !!document.querySelector("#modal .wkempty"), cols: [...document.querySelectorAll("#modal .wkcols span")].map(x => x.textContent), rank: (document.querySelector("#modal .wkrank") || {}).textContent, over: document.getElementById("modal").scrollWidth > innerWidth + 1 }));
    ok(w.tabs.map(t => t[0]).join() === "shashka,magic,mafia,hockey,ludo" && w.tabs.filter(t => t[1]).map(t => t[0]).join() === "hockey", "'O'tgan hafta': billiard's window with a tab for each of the five games, the current game's tab is on", w.tabs);
    ok(w.pz.join() === "150,100,50" && w.rows === 0 && w.empty && w.rank === "—", "...before any week has closed: no rows, 'no result yet', no rank, the prizes", w);
    ok(/WINS|G'ALABALAR/i.test(w.cols[2]), "...the last column says WINS", w.cols);
    await shot(p, "04_lastweek_empty.png");
    await p.evaluate(() => document.getElementById("modal").classList.remove("on")); await sleep(200);
    // ---- back to billiard: its tabs work as before
    await p.click("[data-lb=country]"); await sleep(1200); i = await info(p);
    ok(i.game === "billiard" && i.tabsOn.join() === "country" && i.chips[0].on && i.chips.filter(c => c.on).length === 1 && !i.cups, "a billiard tab brings the billiard board back (the game row goes to billiard)", { game: i.game, tabs: i.tabsOn });
    await p.click('#lbGames .gch[data-g="magic"]'); await sleep(300); await p.click('#lbGames .gch[data-g="shashka"]'); await sleep(1200); i = await info(p);
    ok(i.game === "shashka" && i.names.length === 7, "pressing games quickly one after another ends on the last one, with its rows (no old answer overwrites it)", { game: i.game, n: i.names.length });
    await ctx.close();

    // ---- narrow phones and other languages: nothing clipped
    for (const [lang, vp] of [["en", { width: 667, height: 375 }], ["en", { width: 740, height: 360 }], ["uz", { width: 844, height: 390 }], ["ru", { width: 740, height: 360 }], ["tr", { width: 667, height: 375 }], ["th", { width: 740, height: 360 }], ["en", { width: 1100, height: 520 }]]) {
      ({ p, ctx } = await openAs("Cat", lang, vp)); await sleep(1200);
      await board(p, "shashka"); i = await info(p);
      const tag = `${lang} ${vp.width}x${vp.height}`;
      ok(i.names.length === 7 && !i.over && i.chips.every(c => !c.clip) && i.hs.length === 1, `${tag}: the board fits (7 rows of one height, chips not clipped, no sideways scrolling)`, { names: i.names.length, over: i.over, chips: i.chips.filter(c => c.clip).map(c => c.g), hs: i.hs });
      ok(i.chips.every(c => c.t.length >= 3) && !!i.ttl, `${tag}: every chip has its text`, i.chips.map(c => c.t));
      await shot(p, `05_${lang}_${vp.width}.png`);
      await ctx.close();
    }

    // ============================================================ run B: the week has just closed
    await startServer(makeDb(prev, prev));
    ({ p, ctx } = await openAs("Ann")); await sleep(7000);
    const wl = await p.evaluate(() => ({ cash: profile.cash | 0, tc: TCX.n, log: (profile.prizeLog || []).map(x => x.k + ":" + x.tc + ":" + x.from), seen: profile.gwSeen || "", wk: !!document.querySelector("#modal .wk"), open: document.getElementById("modal").classList.contains("on") }));
    ok(wl.cash === 5 && wl.tc === 12 + 150 + 100, "Ann: shashka #1 = 150 and chess #2 = 100 TABLE COINS are in the wallet once each (12 + 250); her 💵 cash is untouched (5)", wl);
    ok(wl.log.includes("gweekly:150:#1 shashka") && wl.log.includes("gweekly:100:#2 magic") && wl.log.length === 2, "the page remembers the prizes it was given ('#1 shashka', '#2 magic')", wl.log);
    // the window opens once (the first visit of the menu), for a player who took part
    for (let k = 0; k < 5 && !(await p.evaluate(() => !!document.querySelector("#modal .wk"))); k++) { await p.evaluate(async () => { document.getElementById("modal").classList.remove("on"); try { await Net.sync(); } catch (e) {} }); await sleep(2500); }
    const rc = await p.evaluate(() => ({ tabs: [...document.querySelectorAll("#modal .wktab")].map(t => [t.dataset.wk, t.classList.contains("on")]), rank: (document.querySelector("#modal .wkrank") || {}).textContent, rows: [...document.querySelectorAll("#modal .wkrow .nm")].map(x => x.textContent), won: [...document.querySelectorAll("#modal .wkrow .wkwon")].map(x => x.textContent.replace(/\D/g, "")), got: (document.querySelector("#modal .wkgot") || {}).textContent || "", pz: [...document.querySelectorAll("#modal .wkpz div b")].map(x => x.textContent), seen: profile.gwSeen }));
    ok(rc.tabs.length === 5 && rc.tabs.find(t => t[1]) && rc.tabs.find(t => t[1])[0] === "shashka", "the once-a-week window opens on the first game the player has a place in (shashka), with five tabs", rc.tabs);
    ok(rc.rank === "1" && rc.rows.join() === "Ann,Bob,Cat" && rc.won.join() === "12,9,9" && rc.pz.join() === "150,100,50", "...Ann is #1; the top 3 (Ann 12, Bob 9, Cat 9) and the prizes 150 / 100 / 50", rc);
    ok(/\+150/.test(rc.got) && /Game ranking prize/.test(rc.got) && /#1/.test(rc.got), "...and it says what was credited ('+150 ... Game ranking prize · #1 Checkers')", rc.got);
    { const wp = await p.evaluate(() => { const pic = e => getComputedStyle(e).backgroundImage.startsWith("url(") && e.getBoundingClientRect().width > 8 && e.getBoundingClientRect().height > 8;
        const cells = [...document.querySelectorAll("#modal .wkpz .tcn")], got = [...document.querySelectorAll("#modal .wkgot .tcn")];
        return { cells: cells.length, cellsOk: cells.every(pic), cash: document.querySelectorAll("#modal .wkpz .cash, #modal .wkgot .cash").length, got: got.length, gotOk: got.every(pic) }; });
      ok(wp.cells === 3 && wp.cellsOk && wp.got === 1 && wp.gotOk && wp.cash === 0, "...the prize cells and the 'credited' line show the golden coin picture (no cash icon)", wp); }
    ok(rc.seen === prev, "the page remembers that it showed this week's window", rc.seen);
    await shot(p, "06_lastweek_shashka.png");
    await p.click('#modal .wktab[data-wk="magic"]'); await sleep(300);
    const mg = await p.evaluate(() => ({ rank: (document.querySelector("#modal .wkrank") || {}).textContent, rows: [...document.querySelectorAll("#modal .wkrow .nm")].map(x => x.textContent), got: (document.querySelector("#modal .wkgot") || {}).textContent || "", on: (document.querySelector("#modal .wktab.on") || {}).dataset.wk }));
    ok(mg.on === "magic" && mg.rank === "2" && mg.rows.join() === "Bob,Ann" && /\+100/.test(mg.got), "the chess tab: Bob 5, Ann 2 (Ann is #2, +100 credited)", mg);
    await p.click('#modal .wktab[data-wk="ludo"]'); await sleep(300);
    const tn = await p.evaluate(() => ({ rank: (document.querySelector("#modal .wkrank") || {}).textContent, rows: document.querySelectorAll("#modal .wkrow").length, empty: !!document.querySelector("#modal .wkempty"), got: !!document.querySelector("#modal .wkgot") }));
    ok(tn.rank === "—" && tn.rows === 0 && tn.empty && !tn.got, "the Ludo tab: nobody played: no rows, no rank, nothing credited", tn);
    await p.evaluate(() => document.getElementById("modal").classList.remove("on")); await sleep(300);
    await p.evaluate(async () => { try { await Net.sync(); } catch (e) {} }); await sleep(1500);
    ok(!(await p.evaluate(() => !!document.querySelector("#modal.on .wk"))), "the window does not open again in the same week", await p.evaluate(() => document.getElementById("modal").className));
    const wallet = await p.evaluate(() => ({ cash: profile.cash | 0, tc: TCX.n })); ok(wallet.cash === 5 && wallet.tc === 12 + 150 + 100, "Ann's table coins: 12 + 150 (shashka #1) + 100 (chess #2) = 262, each prize once; cash still 5", wallet);
    // the board of the new week is empty, the last week stays readable
    await board(p, "shashka"); i = await info(p); ok(i.names.length === 0 && i.pz.join() === "150,100,50", "the new week's shashka board starts empty", i);
    await p.click("#lbLast"); await p.waitForSelector("#modal .wk", { timeout: 5000 }); await sleep(300);
    ok(await p.evaluate(() => [...document.querySelectorAll("#modal .wkrow .nm")].map(x => x.textContent).join()) === "Ann,Bob,Cat", "'O'tgan hafta' on the board shows last week's top 3 (Ann, Bob, Cat)");
    await ctx.close();
    // a player who won nothing last week gets no window
    ({ p, ctx } = await openAs("Hal")); await sleep(7000);
    for (let k = 0; k < 2; k++) { await p.evaluate(async () => { try { await Net.sync(); } catch (e) {} }); await sleep(1500); }
    ok(!(await p.evaluate(() => !!document.querySelector("#modal.on .wk"))) && (await p.evaluate(() => (profile.cash | 0))) === 5 && !(await p.evaluate(() => profile.gwSeen)), "Hal (no wins in any game): no window, no prize", await p.evaluate(() => ({ cash: profile.cash, seen: profile.gwSeen })));
    await ctx.close();
    // Eve: #5 in shashka (no prize) and #2 in mafia (100): the window opens on shashka, the mafia tab says what was credited
    ({ p, ctx } = await openAs("Eve")); await sleep(7000);
    for (let k = 0; k < 5 && !(await p.evaluate(() => !!document.querySelector("#modal .wk"))); k++) { await p.evaluate(async () => { document.getElementById("modal").classList.remove("on"); try { await Net.sync(); } catch (e) {} }); await sleep(2500); }
    const ev = await p.evaluate(() => ({ on: (document.querySelector("#modal .wktab.on") || {}).dataset.wk, rank: (document.querySelector("#modal .wkrank") || {}).textContent, got: !!document.querySelector("#modal .wkgot") }));
    ok(ev.on === "shashka" && ev.rank === "5" && !ev.got, "Eve: the window opens on shashka (#5), no prize line there", ev);
    await p.click('#modal .wktab[data-wk="mafia"]'); await sleep(300);
    const em = await p.evaluate(() => ({ rank: (document.querySelector("#modal .wkrank") || {}).textContent, got: (document.querySelector("#modal .wkgot") || {}).textContent || "" }));
    ok(em.rank === "3" && /\+50/.test(em.got) && /#3/.test(em.got), "Eve on the mafia tab: #3 (Cat 7, Dan 6, Eve 6 - Dan was first), +50 credited", em);
    await ctx.close();
    ok(errs.length === 0, "no page errors", errs.slice(0, 4));
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  await b.close(); if (srv) srv.kill("SIGTERM"); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {}
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
