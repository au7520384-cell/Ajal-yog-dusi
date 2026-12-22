#!/usr/bin/env node
// The TABLE COIN picture:  node tools/test_tcoin.js   (B8_ROOT=<repo copy>; SHOT=<dir> saves pictures; about 40 seconds)
// The owner (Dec 3, with the picture of a golden coin: crown, "R" in laurels, the five games): "shashka, chess, mafia, hockey, tennis have their own currency; the winners of the rating get that currency, it is the coin in this picture".
//  - the currency of the five table games is the table coin (u.tc); its sign 🎲 is drawn as the owner's golden coin everywhere (the wallet, the stake chips, the toasts, the lobby cards, the HUD ...):
//    the page's emoji wrapper (class "nsh") gives the sign the class "tcg" too (the sign stays in the DOM for copy / tests, the coin covers it)
//  - the picture itself: a round coin with a transparent outside, small (it stays inside index.html)
//  - a prize of a weekly board (grant.tc) shows "+150 <coin>" and is NOT added to the phone's own cash / coins (the balance is the server's wallet)
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8814, base = `http://localhost:${P}`, SHOT = process.env.SHOT || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8tcoin-")), now = Date.now();
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const id = "c00".padEnd(16, "a"), token = "t00c".padEnd(48, "k"), code = "C00".padEnd(7, "Z");
  const db = { users: { [id]: { id, token, code, name: "Ann", avatar: 3, frame: 0, level: 6, xp: 0, won: 0, wins: 0, games: 0, friends: [], referredBy: null, referrals: [], grants: [], inbox: [], gifted: {}, created: now - 20 * 864e5, lastSeen: now - 6 * 864e5, country: "UZ", league: 0, tc: 262, tcLog: [{ at: now - 1e5, d: 12, k: "start", g: "" }, { at: now - 5e4, d: 150, k: "gweekly", g: "#1 shashka" }, { at: now - 4e4, d: 100, k: "gweekly", g: "#2 magic" }] } },
    codes: { [code]: id }, purchases: {}, meta: { state: { week: "2000-01-03" } }, clubs: {}, dms: {}, p2p: {} };
  fs.writeFileSync(path.join(tmp, "db.json"), JSON.stringify(db));
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch (e) {} await sleep(300); }
  const b = await chromium.launch(), errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, locale: "en-US", serviceWorkers: "block", deviceScaleFactor: 2 }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message.slice(0, 200)));
    const prof = { name: "Ann", avatar: 3, tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en", coins: 1000, cash: 5, cues: ["start"], cue: "start", country: "UZ", countryManual: true, level: 6, medals: {} };
    await p.addInitScript(([pr, a]) => { try { if (!localStorage.getItem("billiard8v2")) { localStorage.setItem("billiard8v2", JSON.stringify(pr)); localStorage.setItem("b8acct", JSON.stringify(a)); localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); } } catch (e) {} }, [prof, { id, token }]);
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
    await p.goto(`${base}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 });
    await p.evaluate(() => { try { vipShownSession = true; } catch (e) {} }); await sleep(1500);

    // ---------------------------------------------------------------- the picture
    const pic = await p.evaluate(() => new Promise(res => {
      const im = new Image(); im.onload = () => {
        const c = document.createElement("canvas"); c.width = c.height = im.naturalWidth; const g = c.getContext("2d"); g.drawImage(im, 0, 0);
        const a = (x, y) => g.getImageData(x, y, 1, 1).data, n = im.naturalWidth, mid = a(n >> 1, n >> 1), corner = [a(0, 0)[3], a(n - 1, 0)[3], a(0, n - 1)[3], a(n - 1, n - 1)[3]];
        let gold = 0, tot = 0; const d = g.getImageData(0, 0, n, n).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { tot++; if (d[i] > 150 && d[i] > d[i + 2] * 1.6 && d[i + 1] > 90) gold++; }
        res({ w: n, h: im.naturalHeight, corner, midAlpha: mid[3], goldShare: tot ? gold / tot : 0, uri: IMG.tcoin.slice(0, 22), len: IMG.tcoin.length, cssVar: getComputedStyle(document.documentElement).getPropertyValue("--i-tc").trim().slice(0, 18) });
      }; im.onerror = () => res(null); im.src = IMG.tcoin;
    }));
    ok(pic && pic.w === 96 && pic.h === 96 && pic.uri.startsWith("data:image/webp") && pic.len < 9000, "IMG.tcoin: a 96 x 96 WebP under 9 KB (stays inside index.html)", pic);
    ok(pic && pic.corner.every(a => a < 20) && pic.midAlpha === 255, "...round: the four corners are transparent, the middle is solid", pic);
    ok(pic && pic.goldShare > 0.12, "...and it is GOLD (the rim, the R, the crown): a clear share of the pixels is gold (the engraving is dark)", pic);
    ok(pic && pic.cssVar.startsWith("url("), "the CSS variable --i-tc carries it (for the .tcn / .tcg boxes)", pic);

    // ---------------------------------------------------------------- the sign is swapped for the coin
    const sw = await p.evaluate(async () => {
      const box = document.createElement("div"); box.id = "tt1"; box.style.cssText = "position:fixed;left:20px;top:20px;z-index:999999;background:#1b2338;color:#fff;font:700 22px sans-serif;padding:10px;width:520px";
      box.innerHTML = `<div id="a">Need: 12 \u{1F3B2} and \u{1F3B2}</div><button id="b">\u{1F3B2} 40</button><textarea id="c">\u{1F3B2}</textarea><select id="d"><option>\u{1F3B2}</option></select><div id="e">no sign here</div>`;
      document.body.appendChild(box); await new Promise(r => setTimeout(r, 120));
      const q = s => document.querySelector(s), cnt = s => q(s) ? q(s).querySelectorAll(".tcg").length : -1;
      const r0 = { a: cnt("#a"), b: cnt("#b"), c: cnt("#c"), d: cnt("#d"), e: cnt("#e"), aText: q("#a").textContent, bText: q("#b").textContent };
      q("#b").textContent = "\u{1F3B2} 99"; await new Promise(r => setTimeout(r, 120)); r0.bAgain = cnt("#b"); r0.bText2 = q("#b").textContent;
      const tcg = q("#a .tcg").getBoundingClientRect(), cs = getComputedStyle(q("#a .tcg")), fs = parseFloat(getComputedStyle(q("#a")).fontSize);
      r0.size = [Math.round(tcg.width), Math.round(tcg.height), Math.round(fs * 1.15)]; r0.bg = cs.backgroundImage.slice(0, 12); r0.overflow = cs.overflow;
      const n1 = document.querySelectorAll("#tt1 .tcg").length; await new Promise(r => setTimeout(r, 400)); r0.stable = n1 === document.querySelectorAll("#tt1 .tcg").length;
      return r0;
    });
    ok(sw.a === 2 && sw.b === 1 && sw.c === 0 && sw.d === 0 && sw.e === 0, "every sign in a text is wrapped (two in one sentence, one in a button); none in a textarea / option / a text without the sign", sw);
    ok(/🎲/.test(sw.aText) && sw.aText === "Need: 12 🎲 and 🎲" && sw.bText === "🎲 40", "...the sign stays in the DOM: textContent is unchanged (tests, copy)", sw);
    ok(sw.bAgain === 1 && sw.bText2 === "🎲 99", "a text that is set again (textContent = ...) is wrapped again", sw);
    ok(Math.abs(sw.size[0] - sw.size[2]) <= 1 && Math.abs(sw.size[1] - sw.size[2]) <= 1 && sw.bg.startsWith("url(") && sw.overflow === "hidden", "...the coin box is 1.15 em square, with the picture as its background", sw);
    ok(sw.stable, "...and the swap does not loop (the number of coins is stable)", sw);
    if (SHOT) await p.screenshot({ path: path.join(SHOT, "tcoin_01_swap.png") });
    await p.evaluate(() => document.getElementById("tt1").remove());

    // ---------------------------------------------------------------- the places that say 🎲 in the game
    await p.evaluate(() => toast("🎲", "+150", "Stol tangasi"));
    await p.waitForSelector(".toast .ti .tcg", { timeout: 4000 }); await sleep(900);
    const tw = await p.evaluate(() => { const e = document.querySelector(".toast .ti .tcg"), r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), t: document.querySelector(".toast b").textContent }; });
    ok(tw.w >= 40 && tw.w <= 54 && Math.abs(tw.w - tw.h) <= 1, "a toast with the 🎲 icon shows the coin in its round medallion (46 px)", tw);
    if (SHOT) await p.screenshot({ path: path.join(SHOT, "tcoin_02_toast.png") });
    await sleep(3400);

    // the wallet window
    await p.evaluate(() => tcWallet()); await p.waitForSelector("#tcW .tcw-top", { timeout: 6000 }); await sleep(1200);
    const wl = await p.evaluate(() => ({ top: (document.querySelector("#tcW .tcw-top b") || {}).textContent, coins: document.querySelectorAll("#tcW .tcg").length, n: (document.querySelector("#tcW [data-tcn]") || {}).textContent, log: [...document.querySelectorAll("#tcW .tcw-log span")].map(s => s.textContent.trim()) }));
    ok(wl.coins >= 1 && /262/.test(wl.n || "") && /🎲/.test(wl.top), "the wallet window: the balance (262) with the golden coin", wl);
    ok(wl.log.join("|").includes("🥇 +100") && wl.log.join("|").includes("🥇 +150"), "...and its history names the prizes of the weekly boards (🥇 +150, 🥇 +100)", wl.log);
    if (SHOT) await p.screenshot({ path: path.join(SHOT, "tcoin_03_wallet.png") });
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); }); await sleep(300);

    // ---------------------------------------------------------------- a prize of a weekly board
    const before = await p.evaluate(() => ({ cash: profile.cash | 0, coins: profile.coins | 0 }));
    await p.evaluate(() => Net.applyGrant({ cash: 0, coins: 0, tc: 150, kind: "gweekly", from: "#1 shashka" }));
    await p.waitForFunction(() => [...document.querySelectorAll(".toast b")].some(x => /150/.test(x.textContent)), null, { timeout: 4000 }); await sleep(900);
    const gr = await p.evaluate(() => ({ cash: profile.cash | 0, coins: profile.coins | 0, log: (profile.prizeLog || []).slice(-1)[0], title: [...document.querySelectorAll(".toast b")].map(x => x.textContent).join("|"), sub: [...document.querySelectorAll(".toast small")].map(x => x.textContent).join("|"), pic: !!document.querySelector(".toast b .tcg"), icon: !!document.querySelector(".toast .ti .tcg") }));
    ok(gr.cash === before.cash && gr.coins === before.coins, "a prize in table coins is NOT added to the phone's cash / coins (the balance lives on the server)", { before, gr });
    ok(/\+150/.test(gr.title) && gr.pic && gr.icon && /Game ranking prize/.test(gr.sub) && /#1/.test(gr.sub), "...the toast says '+150 <coin>' with the coin as its picture, 'Game ranking prize · #1 Checkers'", gr);
    ok(gr.log && gr.log.k === "gweekly" && gr.log.tc === 150 && gr.log.cash === 0 && /#1 shashka/.test(gr.log.from), "...and the page remembers it for the 'last week' window (k gweekly, tc 150)", gr.log);
    if (SHOT) await p.screenshot({ path: path.join(SHOT, "tcoin_04_prize.png") });
    await sleep(3400);

    // a grant of cash only still reads the old way (billiard's prizes)
    await p.evaluate(() => Net.applyGrant({ cash: 100, coins: 0, kind: "weekly", from: "#3" }));
    await p.waitForFunction(() => [...document.querySelectorAll(".toast b")].some(x => /100/.test(x.textContent)), null, { timeout: 4000 });
    const cg = await p.evaluate(() => ({ cash: profile.cash | 0, title: [...document.querySelectorAll(".toast b")].map(x => x.textContent).join("|"), tcg: document.querySelectorAll(".toast b .tcg").length }));
    ok(cg.cash === before.cash + 100 && /\+100 💵/.test(cg.title) && cg.tcg === 0, "a billiard prize (cash) is unchanged: +100 💵, no table coin", cg);
    ok(errs.length === 0, "no page errors", errs.slice(0, 4));
    await ctx.close();
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  await b.close(); srv.kill("SIGTERM"); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {}
  console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
