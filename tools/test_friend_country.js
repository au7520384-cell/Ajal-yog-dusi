#!/usr/bin/env node
// "Friends: their country is not shown" (the owner, Dec 10, a screenshot of the Friends tab):  node tools/test_friend_country.js   (B8_ROOT=<repo copy>)
// Two real browsers + the real server: Alpha plays from Uzbekistan, Beta from Turkey; Alpha sends a friend request by Beta's code, Beta accepts.
//  - Alpha's Friends tab shows Beta's flag before his name and "Turkey" on the second line (and Beta's shows Alpha's "Uzbekistan")
//  - the "waiting for an answer" row and the Gifts tab show the flag too
//  - a friend with no country shows no flag and no empty "·"
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8773;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 500) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8frc-")), errs = [];
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch();
  const mk = async (nm, cc, tz) => {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: cc ? "en-US" : "en", timezoneId: tz || (cc ? undefined : "Etc/UTC"), serviceWorkers: "block" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(nm + ": " + e.message.slice(0, 200)));
    await p.route(/flagcdn\.com/, r => r.fulfill({ status: 200, contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") }));
    await p.addInitScript(([n, c]) => { localStorage.setItem("b8_hd", "off"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 5000000, country: c, countryManual: !!c })); }, [nm, cc]);
    await p.goto(`http://localhost:${P}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(800);
    const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(500);
    await p.evaluate(() => Net.sync()); await sleep(300);
    return p;
  };
  const rows = p => p.evaluate(() => [...document.querySelectorAll("#frList .frow")].map(r => ({ t: r.innerText.replace(/\s+/g, " ").trim(), flags: [...r.querySelectorAll(".info img.flag")].map(i => i.src.replace(/.*\//, "")) })));
  try {
    const A = await mk("Alpha", "UZ"), B = await mk("Beta", "TR"), C = await mk("Gamma", "");
    const codeB = await B.evaluate(() => Net.acct.code), codeC = await C.evaluate(() => Net.acct.code);
    await A.evaluate(c => Net.api("/api/friends/request", { code: c }), codeB);
    await A.evaluate(() => go("friendsScr")); await sleep(2500);
    const wait = await rows(A);
    const wr = wait.find(r => /Beta/.test(r.t));
    ok(wr && wr.flags.includes("tr.png") && /Turkey|Türkiye/i.test(wr.t), "the 'waiting for an answer' row shows Beta's flag and country", wait);
    const aId = await A.evaluate(() => Net.acct.id);
    await B.evaluate(id => Net.api("/api/friends/respond", { id, accept: true }), aId);
    await C.evaluate(id => Net.api("/api/friends/request", { id }), aId);
    const cId = await C.evaluate(() => Net.acct.id);
    await A.evaluate(id => Net.api("/api/friends/respond", { id, accept: true }), cId);
    await A.evaluate(() => loadFriends()); await sleep(2000);
    const ra = await rows(A);
    const beta = ra.find(r => /Beta/.test(r.t)), gamma = ra.find(r => /Gamma/.test(r.t));
    ok(beta && beta.flags.length === 1 && beta.flags[0] === "tr.png", "Alpha's Friends tab: Beta's flag (Turkey) before his name", ra);
    ok(beta && /(Turkey|Türkiye) · (🟢 )?(online|offline)/i.test(beta.t), "...and his country's name on the second line, before online/offline", beta);
    ok(gamma && gamma.flags.length === 0 && !/^· |· ·/.test(gamma.t) && /Gamma ⭐\d+ (🟢 )?(online|offline)/.test(gamma.t), "a friend with no country: no flag, no empty separator", gamma);
    await B.evaluate(() => go("friendsScr")); await sleep(2500);
    const rb = await rows(B), alpha = rb.find(r => /Alpha/.test(r.t));
    ok(alpha && alpha.flags[0] === "uz.png" && /Uzbekistan/i.test(alpha.t), "Beta's Friends tab shows Alpha's flag and Uzbekistan", rb);
    const gf = await A.evaluate(() => [...document.querySelectorAll("#gfList .frow")].map(r => ({ t: r.innerText.replace(/\s+/g, " ").trim(), f: [...r.querySelectorAll("img.flag")].map(i => i.src.replace(/.*\//, "")) })));
    ok(gf.some(r => /Beta/.test(r.t) && r.f.includes("tr.png")), "the Gifts tab shows the flag too", gf);
    // "in Friends everyone has the Uzbek flag" (the owner, Dec 19): a friend's flag is HIS OWN country, found from HIS phone's clock,
    // never the viewer's. Delta's phone is set to Tokyo, Echo's to Moscow; neither chose a country by hand, and Alpha (who views them) is from Uzbekistan.
    const D = await mk("Delta", "", "Asia/Tokyo"), E = await mk("Echo", "", "Europe/Moscow");
    const own = await Promise.all([D, E].map(p => p.evaluate(() => [profile.country, !!profile.countryManual])));
    ok(own[0][0] === "JP" && own[1][0] === "RU" && !own[0][1] && !own[1][1], "each phone finds its own country from its clock (Tokyo -> JP, Moscow -> RU), not chosen by hand", own);
    for (const p of [D, E]) await p.evaluate(id => Net.api("/api/friends/request", { id }), aId);
    for (const p of [D, E]) { const id = await p.evaluate(() => Net.acct.id); await A.evaluate(i => Net.api("/api/friends/respond", { id: i, accept: true }), id); }
    await A.evaluate(() => loadFriends()); await sleep(2000);
    const ra2 = await rows(A), delta = ra2.find(r => /Delta/.test(r.t)), echo = ra2.find(r => /Echo/.test(r.t));
    ok(delta && delta.flags[0] === "jp.png" && /Japan/.test(delta.t), "Alpha (Uzbekistan) sees Delta with Japan's flag, not his own", delta);
    ok(echo && echo.flags[0] === "ru.png" && /Russia/.test(echo.t), "...and Echo with Russia's flag", echo);
    ok(!ra2.filter(r => !/Alpha/.test(r.t)).some(r => r.flags.includes("uz.png")), "no friend of Alpha gets the Uzbek flag (none of them is from Uzbekistan)", ra2);
    // the row still fits: the name line does not push the buttons out of the row
    await A.evaluate(() => { document.querySelector('[data-ft="fr"]') && document.querySelector('[data-ft="fr"]').click(); }); await sleep(300);
    const fit = await A.evaluate(() => [...document.querySelectorAll("#frList .frow")].map(r => { const rr = r.getBoundingClientRect(), b = r.querySelector(".frb").getBoundingClientRect(); return { inside: b.right <= rr.right + 1 && b.left >= rr.left, h: Math.round(rr.height) }; }));
    ok(fit.length >= 2 && fit.every(x => x.inside && x.h < 90), "the buttons stay inside the row and the row stays short", fit);
    if (process.env.SHOT) await A.screenshot({ path: /\.(png|jpe?g)$/.test(process.env.SHOT) ? process.env.SHOT : process.env.SHOT + "/friend_country.png" });
    ok(errs.length === 0, "no page errors", errs.slice(0, 4));
  } finally { await b.close(); srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
