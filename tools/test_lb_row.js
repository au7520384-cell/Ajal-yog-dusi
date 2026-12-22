#!/usr/bin/env node
// The row of games on the rating screen must keep its height when the board has loaded:   node tools/test_lb_row.js   (B8_ROOT=<repo copy>; SHOT=<dir> saves pictures; about 2 minutes, the real server + 12 players)
// The owner (Dec 4, two pictures of the rating screen on his phone, ~915 x 412): "before the rating is opened shashka / chess / mafia / hockey / tennis are there; after it has opened they vanish".
// Why: #leader is a .screen = a flex COLUMN with overflow:auto, and .lbgames (the row of games) has overflow-x:auto, so its automatic minimum height is 0. While the board says "Yuklanmoqda..." the screen is short and the row
// is whole; as soon as the loaded rows are taller than the screen (a phone turned sideways: 412 px) the row is the ONE flex item that shrinks, to a 1 px line (measured: 1 px, its chips 7 px). Fixed with flex:none.
// Checked here, on every board (billiard + the five games) and on phones of several sizes (the owner's 915 x 412 at 2.19 pixel ratio first, a portrait phone = the turned page, other languages):
//  - the row is exactly as tall after the rows have arrived as it was while the board loaded, and as tall as its chips (nothing clipped), and every chip is on the screen;
//  - the test really exercises the bug: at the owner's phone the loaded board is taller than the screen (so the old CSS shrinks the row: run this against a copy with the old rule to see it fail).
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8843, base = `http://localhost:${P}`, SHOT = process.env.SHOT || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const weekStart = t => { const d = new Date(t), day = (d.getUTCDay() + 6) % 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day); };
const iso = t => new Date(t).toISOString().slice(0, 10);
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8lbrow-")), now = Date.now(), cur = iso(weekStart(now));
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const NAMES = ["Ann", "Bob", "Cat", "Dan", "Eve", "Fay", "Gus", "Hal", "Ivy", "Jon", "Kim", "Leo"], acct = {};
  const db = { users: {}, codes: {}, purchases: {}, meta: { state: { week: cur } }, clubs: {}, dms: {}, p2p: {} };
  NAMES.forEach((n, i) => {   // 12 players with wins in shashka and Ludo: a loaded board of 12 rows (taller than any phone's screen turned sideways)
    const nn = String(i).padStart(2, "0"), id = ("h" + nn).padEnd(16, "a"), token = ("t" + nn + "h").padEnd(48, "k"), code = ("H" + nn).padEnd(7, "Z"); acct[n] = { id, token };
    db.users[id] = { id, token, code, name: n, avatar: i + 1, frame: i % 5, level: 4 + i * 7, xp: 0, won: 0, wins: 0, games: 0, friends: [], referredBy: null, referrals: [], grants: [], inbox: [], gifted: {}, created: now - 20 * 864e5, lastSeen: now - 6 * 864e5 + i,
      gw: { week: cur, w: { shashka: 12 - i, ludo: 6 + (i % 4) }, at: { shashka: 10 + i, ludo: 10 + i }, vs: {} } };
    db.codes[code] = id; });
  fs.writeFileSync(path.join(tmp, "db.json"), JSON.stringify(db));
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch (e) {} await sleep(300); }
  const b = await chromium.launch(), errs = [];
  const openAs = async (lang, vp, dsf, mobile) => {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: dsf, isMobile: mobile, hasTouch: mobile, locale: lang === "uz" ? "uz-UZ" : "en-US", serviceWorkers: "block" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message.slice(0, 200)));
    const prof = { name: "Cat", avatar: 3, tutDone: true, games: 60, genderAsked: true, gender: "m", lang, coins: 1000, cash: 5, cues: ["start"], cue: "start", country: "UZ", countryManual: true, lwSeen: "", level: 18 };
    await p.addInitScript(([pr, a]) => { try { if (!localStorage.getItem("billiard8v2")) { localStorage.setItem("billiard8v2", JSON.stringify(pr)); localStorage.setItem("b8acct", JSON.stringify(a)); localStorage.setItem("b8_hd", "off"); } } catch (e) {} }, [prof, acct.Cat]);
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
    await p.route(/\/api\/(gboard|leaderboard)/, async r => { await sleep(700); try { await r.continue(); } catch (e) {} });   // (the boards come 0.7 s late: the "Yuklanmoqda..." state is really on the screen while it is measured)
    await p.goto(`${base}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 });
    await p.evaluate(() => { try { vipShownSession = true; const st = document.createElement("style"); st.textContent = "#toasts,.toast{display:none!important}"; document.head.appendChild(st); } catch (e) {} });   // (the toasts of a fresh test profile - a medal, a reward - are hidden)
    await sleep(1200);
    return { p, ctx };
  };
  const measure = p => p.evaluate(() => {   // layout sizes (offsetHeight / offsetTop): the same numbers on a turned page (the portrait phone shows the page rotated) as on a phone held sideways
    const sc = document.getElementById("leader"), g = document.getElementById("lbGames"), hd = sc.querySelector(".head"), chips = [...g.querySelectorAll(".gch")];
    return { rowH: g.offsetHeight, chipH: Math.max(...chips.map(c => c.offsetHeight)), n: chips.length, chipsIn: chips.every(c => c.offsetHeight > 4 && c.offsetTop - g.offsetTop + c.offsetHeight <= g.offsetHeight + 1) && g.offsetTop >= hd.offsetTop + hd.offsetHeight - 1 && g.offsetTop + g.offsetHeight <= sc.clientHeight,
      scrollH: sc.scrollHeight, clientH: sc.clientHeight, rows: document.querySelectorAll("#lbList .lbr").length, loading: /Yuklanmoqda|Loading|Загрузка/.test(document.getElementById("lbList").textContent) };
  });
  let overflowed = 0;
  try {
    for (const [lang, vp, dsf, mobile, tag] of [["uz", { width: 915, height: 412 }, 2.19, true, "the owner's phone 915x412 @2.19"], ["en", { width: 844, height: 390 }, 3, true, "844x390"], ["en", { width: 740, height: 360 }, 2, true, "740x360"], ["ru", { width: 667, height: 375 }, 2, true, "667x375 (ru)"],
        ["en", { width: 568, height: 320 }, 2, true, "568x320"], ["en", { width: 393, height: 851 }, 3, true, "portrait phone 393x851 (the turned page)"], ["en", { width: 1280, height: 600 }, 1, false, "desktop 1280x600"]]) {
      const { p, ctx } = await openAs(lang, vp, dsf, mobile);
      for (const game of ["billiard", "shashka", "ludo"]) {
        if (game === "billiard") await p.evaluate(() => { lbGame = "billiard"; toMenu("home"); go("leader"); });   // the screen is opened ...
        else await p.click(`#lbGames .gch[data-g="${game}"]`);                                                 // ... and the games are pressed one after another, as the owner does
        await sleep(150); const a = await measure(p);   // the board is loading: the screen is short, the row is whole
        ok(a.loading && a.rows === 0, `${tag} / ${game}: the test looked while the board was loading ("Yuklanmoqda...", no rows)`, a);
        await p.waitForFunction(() => document.querySelectorAll("#lbList .lbr").length >= 5 && !/Yuklanmoqda|Loading|Загрузка/.test(document.getElementById("lbList").textContent), null, { timeout: 15000 }); await sleep(300);
        const c = await measure(p);   // the rows have arrived
        if (c.scrollH > c.clientH + 2) overflowed++;
        ok(a.n === 6 && c.n === 6, `${tag} / ${game}: six chips (billiard + 5 games)`, { a: a.n, c: c.n });
        ok(a.rowH >= a.chipH && Math.abs(c.rowH - a.rowH) < 0.6 && c.rowH >= c.chipH - 0.6, `${tag} / ${game}: the games row is as tall after the rows have arrived as while the board loaded (${a.rowH} -> ${c.rowH} px, its chips ${c.chipH} px): it is not squeezed`, { loading: a, loaded: c });
        ok(c.chipsIn, `${tag} / ${game}: every chip is whole, under the head and on the first screen`, c);
        if (SHOT && game === "shashka") await p.screenshot({ path: path.join(SHOT, `lb_${vp.width}x${vp.height}.png`) });
      }
      await ctx.close();
    }
    ok(overflowed >= 3, "the test really exercises the bug: at several phones the loaded board is taller than the screen (so the old CSS shrank the row)", overflowed);
    ok(errs.length === 0, "no page errors", errs.slice(0, 3));
  } finally { await b.close(); srv.kill("SIGTERM"); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {} }
  console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log("ERR", e); process.exit(1); });
