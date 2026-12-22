#!/usr/bin/env node
// Google Play Games in the ANDROID APP, seen from the page (the Java side: bash tools/test_games_plugin.sh): the real server + a browser with a fake plugin "RbGames":  node tools/test_games_app.js
// Checks: the table GPG maps EVERY achievement of the game (9 base + 62 + 32 medals = 103) to its own Play id (no id twice, none missing) and holds the two leaderboards; outside the app nothing is sent and the settings show no
// Play Games buttons; in the app the page sends what the player already has (gpSyncAll), each new achievement / medal when it opens (and only once), the two scores, shows the two buttons and opens Google's windows;
// a plugin that throws or never answers changes nothing in the game.
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = path.resolve(__dirname, ".."), P = 8668;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 500) : ""); } };
(async () => {
  const xml = fs.readFileSync(path.join(ROOT, "android", "native", "games-ids.xml"), "utf8");
  const xmlIds = [...xml.matchAll(/name="(achievement|leaderboard)_[^"]+"[^>]*>([^<]+)</g)].map(m => [m[1], m[2]]);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8gp-"));
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" });
  await sleep(2800);
  const b = await chromium.launch(), errs = [];
  const phone = async (app, mode, owned) => {   // owned: progress the player already has when the page starts (in the saved profile, so it never depends on how long the start-up takes)
    const ctx = await b.newContext({ viewport: { width: 1100, height: 520 }, locale: "en-US", serviceWorkers: "block" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 160)));
    await p.addInitScript(([app, mode, owned]) => {
      const C = window.__gp = { unlock: [], submit: [], show: [], mode };
      const rb = {
        async unlock(o) { C.unlock.push(o.ids); if (C.mode === "throw") throw new Error("boom"); return { ok: true, n: o.ids.split(",").length }; },
        async submit(o) { C.submit.push(o); if (C.mode === "throw") throw new Error("boom"); return { ok: true }; },
        async show(o) { C.show.push(o.what); if (C.mode === "hang") return new Promise(() => {}); return { ok: true }; },
        async status() { return { signedIn: true }; }, async signIn() { return { signedIn: true }; },
      };
      if (app) window.Capacitor = { isNativePlatform: () => true, Plugins: { RbGames: rb, Browser: { async open() {}, async close() {}, async addListener() { return { remove() {} }; } } } };
      if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify(Object.assign({ name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en", coins: 1000, won: 77920, wins: 12 }, owned ? { ach: { first_win: "2026-11-01" }, ach2: { w1: Date.now(), city_par: Date.now() }, medals: { 0: Date.now(), 31: Date.now() } } : {})));
    }, [app, mode, !!owned]);
    await p.goto(`http://localhost:${P}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(800);
    await p.evaluate(() => { const g = document.getElementById("lsGuest"); if (g) g.click(); }); await sleep(1200);
    return p;
  };
  const sent = p => p.evaluate(() => window.__gp.unlock.join(",").split(",").filter(Boolean));
  try {
    // ---- 1) the table
    let p = await phone(false, "ok");
    const t = await p.evaluate(() => ({ a: GPG.a, lbC: GPG.lbCoins, lbW: GPG.lbWins, ids: [...Object.keys(ACHS), ...ACH2.map(a => a.id), ...MEDALS.map((_, i) => "md" + i)] }));
    ok(t.ids.length === 103, "the game has 103 achievements + medals (9 + 62 + 32)", t.ids.length);
    ok(t.ids.every(k => typeof t.a[k] === "string" && /^CgkI[\w-]{10,}$/.test(t.a[k])), "every one of them has a Play id", t.ids.filter(k => !t.a[k]));
    ok(new Set(Object.values(t.a)).size === 103 && Object.keys(t.a).length === 103, "no Play id is used twice, no extra key", Object.keys(t.a).length);
    const xa = xmlIds.filter(x => x[0] === "achievement").map(x => x[1]), xl = xmlIds.filter(x => x[0] === "leaderboard").map(x => x[1]);
    ok(xa.length === 103 && xa.every(i => Object.values(t.a).includes(i)) && Object.values(t.a).every(i => xa.includes(i)), "the table and android/native/games-ids.xml hold the same 103 achievement ids", { xml: xa.length });
    ok(xl.length === 2 && xl.includes(t.lbC) && xl.includes(t.lbW) && t.lbC !== t.lbW, "the two leaderboard ids are the ones of games-ids.xml");
    // outside the app: nothing is sent, no buttons
    await sleep(13000);
    ok(await p.evaluate(() => window.__gp.unlock.length + window.__gp.submit.length) === 0, "outside the app (browser / Telegram / portal) nothing is sent");
    await p.evaluate(() => { go("settingsScr"); }); await sleep(1500);
    ok(await p.evaluate(() => !document.getElementById("setGpA") && !document.getElementById("setGpL")), "outside the app: no Play Games buttons in Settings");
    await p.context().close();

    // ---- 2) the app: what the player already has is sent once
    p = await phone(true, "ok", true);   // (seeded in the saved profile: the light build opens with a resource download screen that takes ~21 s here (7 s of files + 10 s wait for a service worker the test blocks), and the page's own 12 s sync timer starts when the page starts: an edit made after the page is up could come after the sync)
    await sleep(13500);
    let u = await sent(p);
    const G = await p.evaluate(() => GPG.a);
    ok(u.includes(G.first_win) && u.includes(G.w1) && u.includes(G.city_par) && u.includes(G.md0) && u.includes(G.md31), "the start sync sends the achievements and medals the player already has", u);
    ok(u.length === new Set(u).size, "…each one once", u.length);
    const sc = await p.evaluate(() => window.__gp.submit);
    ok(sc.some(s => s.id === G.first_win) === false && sc.length >= 2, "the two scores were sent", sc);
    const lb = await p.evaluate(() => ({ c: GPG.lbCoins, w: GPG.lbWins }));
    ok(sc.some(s => s.id === lb.c && s.score === 77920) && sc.some(s => s.id === lb.w && s.score === 12), "Coins Won = profile.won (77920) and Wins = profile.wins (12)", sc);

    // ---- 3) a NEW achievement / medal opens: sent after a moment, only once
    const n0 = (await sent(p)).length;
    await p.evaluate(() => { unlock("double"); }); await sleep(2200);
    u = await sent(p); ok(u.length === n0 + 1 && u[u.length - 1] === G.double, "unlock('double') sends the Play id of 'Double Trouble'", u.slice(-2));
    await p.evaluate(() => { profile.wins = 12; profile.potted = 150; checkAch(); }); await sleep(2200);
    u = await sent(p); ok(u.includes(G.p100), "checkAch(): a new generated achievement (pot 100 balls) is sent", u.length);
    await p.evaluate(() => { profile.games = 1; profile.wins = 1; profile.won = 77920; profile.medals = {}; checkMedals(); }); await sleep(2200);
    u = await sent(p); ok(u.includes(G.md1), "checkMedals(): a new medal is sent", u.length);
    const n1 = u.length; await p.evaluate(() => { unlock("double"); checkAch(); checkMedals(); }); await sleep(2200);
    ok((await sent(p)).length === n1, "nothing already sent goes out again");
    ok(await p.evaluate(() => profile.ach.double) !== undefined && await p.evaluate(() => profile.coins) > 0, "the game's own reward is untouched (the achievement is in the profile)");

    // ---- 4) Settings: two buttons that open Google's windows
    await p.evaluate(() => { go("settingsScr"); }); await sleep(1500);
    ok(await p.evaluate(() => !!document.getElementById("setGpA") && !!document.getElementById("setGpL")), "in the app Settings show the two Play Games buttons");
    await p.evaluate(() => { document.getElementById("setGpA").click(); }); await sleep(300);
    await p.evaluate(() => { document.getElementById("setGpL").click(); }); await sleep(300);
    ok(JSON.stringify(await p.evaluate(() => window.__gp.show)) === '["ach","lb"]', "the buttons open the achievements and the leaderboards windows");
    await p.context().close();

    // ---- 5) a plugin that throws never breaks the game
    p = await phone(true, "throw");
    await p.evaluate(() => { unlock("double"); gpSyncAll(); }); await sleep(2500);
    ok(await p.evaluate(() => profile.ach.double) !== undefined, "a plugin that throws: the game's achievement still opens");
    await p.context().close();
    // a plugin that never answers (the sign-in window stays open): the settings button just returns, nothing hangs
    p = await phone(true, "hang");
    await p.evaluate(() => { go("settingsScr"); }); await sleep(1200);
    await p.evaluate(() => { document.getElementById("setGpA").click(); }); await sleep(500);
    ok(await p.evaluate(() => typeof go === "function" && !!document.getElementById("setGpA")), "a plugin that never answers: the page keeps working");
    await p.context().close();
    ok(errs.length === 0, "no page error", errs.slice(0, 3));
  } finally { await b.close(); const gone = new Promise(r => srv.once("exit", r)); srv.kill(); await Promise.race([gone, sleep(5000)]); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {} }   // (the server saves its db.json when it is told to stop: the folder is removed after that)
  console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
