#!/usr/bin/env node
// Ads in the ANDROID APP (Google AdMob through the Capacitor plugin "RbAds"), seen from the page: the real server + a browser with a fake plugin:  node tools/test_ads_app.js
// Checks: the server's own AdMob ad units are the owner's (no env needed), ADMOB_OFF=1 = no ads and no ad buttons; with ids the page initialises the plugin with them; rewarded video pays free coins / 💵 (2 a day), a video closed early or not loaded pays nothing and says so;
// an interstitial comes every 2nd game (not for new players, not for the Ad-Free owner); the App open ad comes once when the game is opened and when the player comes back after a minute away
// (never to a new player or the Ad-Free owner, never over a match or a window, never within 3 minutes of the last ad); "watch N ads" buttons exist only where 💵 buys (frames, stickers, ordinary tables) and never on premium / horror / country cues, premium tables or avatars.
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = path.resolve(__dirname, ".."), P = 8664, P2 = 8665, P3 = 8666;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 500) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8ad-")), tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), "b8ad2-")), tmp3 = fs.mkdtempSync(path.join(os.tmpdir(), "b8ad3-"));
  const base = { ...process.env }; for (const k of ["ADMOB_REWARDED_ID", "ADMOB_INTERSTITIAL_ID", "ADMOB_APP_OPEN_ID", "ADMOB_BANNER_ID", "ADMOB_OFF", "APPLOVIN_SDK_KEY", "APPLOVIN_REWARDED_ID", "APPLOVIN_INTERSTITIAL_ID"]) delete base[k];
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...base, PORT: String(P), DATA_DIR: tmp, ADMOB_REWARDED_ID: "ca-app-pub-1/rw1", ADMOB_INTERSTITIAL_ID: "ca-app-pub-1/in1", ADMOB_APP_OPEN_ID: "ca-app-pub-1/ao1", ADMOB_BANNER_ID: "ca-app-pub-1/bn1" }, stdio: "ignore" });
  const srv2 = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...base, PORT: String(P2), DATA_DIR: tmp2, ADMOB_OFF: "1" }, stdio: "ignore" });   // the app's ads switched off on Render
  const srv3 = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...base, PORT: String(P3), DATA_DIR: tmp3 }, stdio: "ignore" });   // nothing set on Render: the server's own ad units
  await sleep(2800);
  const b = await chromium.launch(), errs = [];
  const phone = async (port, save = {}, pre = "") => {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 520 }, locale: "en-US", serviceWorkers: "block" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message.slice(0, 160)));
    if (pre) await p.addInitScript(pre);
    await p.addInitScript(o => {
      const A = window.__ad = { init: [], rew: 0, inter: 0, ao: 0, mode: "ok", ready: true, aoReady: !window.__aoLate };
      const rb = {
        async init(x) { A.init.push(x); return { inited: !window.__noConsent }; },
        async ready() { return { inited: true, rewarded: A.ready, interstitial: A.ready, appOpen: A.aoReady, privacy: !!window.__privacy }; },
        async privacy() { A.priv = (A.priv | 0) + 1; return { inited: true, privacy: true, ...(window.__privErr ? { error: "no form" } : {}) }; },
        async showAppOpen() { A.ao++; await new Promise(r => setTimeout(r, 80)); return { shown: true }; },
        async showRewarded() { A.rew++; await new Promise(r => setTimeout(r, 80)); return A.mode === "ok" ? { shown: true, rewarded: true } : A.mode === "early" ? { shown: true, rewarded: false } : { shown: false, rewarded: false, reason: "not_ready" }; },
        async showInterstitial() { A.inter++; return { shown: true }; },
        async banner(x) { A.banN = (A.banN | 0) + 1; A.ban = x; return { shown: !!x.show, loaded: true }; },
      };
      window.Capacitor = { isNativePlatform: () => true, Plugins: { RbAds: rb, Browser: { async open() {}, async close() {}, async addListener() { return { remove() {} }; } } } };
      if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en", coins: 1000, ...o }));
    }, save);
    await p.route(`http://localhost:${port}/`, async route => { const r = await route.fetch(); const body = (await r.text()).replace("const CARD_PAY = true,", "const CARD_PAY = false,"); await route.fulfill({ status: 200, headers: { "content-type": "text/html; charset=utf-8" }, body }); });
    await p.goto(`http://localhost:${port}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(800);
    await p.evaluate(() => { const g = document.getElementById("lsGuest"); if (g) g.click(); }); await sleep(1200);
    return p;
  };
  const toasts = p => p.evaluate(() => document.getElementById("toasts").innerText);
  const clear = p => p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; });
  const A = p => p.evaluate(() => ({ rew: __ad.rew, inter: __ad.inter, ao: __ad.ao }));
  // the player leaves the game for `ms` and comes back (the page's visibilitychange, with document.hidden faked)
  const away = (p, ms) => p.evaluate(ms => { if (!window.__hidOk) { window.__hidOk = 1; Object.defineProperty(document, "hidden", { configurable: true, get: () => !!window.__hid }); }
    window.__hid = true; document.dispatchEvent(new Event("visibilitychange")); if (aoAway) aoAway = Date.now() - ms; window.__hid = false; document.dispatchEvent(new Event("visibilitychange")); }, ms);
  try {
    // ---- 0) the server's own ad units (nothing set on Render) are the owner's, ADMOB_OFF=1 gives none
    const cfg = async port => { for (let i = 0; i < 20; i++) { try { return await (await fetch(`http://localhost:${port}/api/auth/config?app=2`)).json(); } catch (e) { await sleep(500); } } return {}; };
    const c3 = await cfg(P3), c2 = await cfg(P2);
    ok(c3.admob && c3.admob.rewarded === "ca-app-pub-5392719663952138/2751264649" && c3.admob.interstitial === "ca-app-pub-5392719663952138/9598231254" && c3.admob.appOpen === "ca-app-pub-5392719663952138/6974414833", "the server hands the app the owner's 3 AdMob ad units (rewarded, interstitial, App open)", c3.admob);
    ok(c2.admob === null, "ADMOB_OFF=1: the server hands out no ad units", c2.admob);
    ok(c3.admob && c3.admob.banner === "ca-app-pub-5392719663952138/1175658205", "nothing on Render: the server hands out the owner's own Banner ad unit (Dec 22)", c3.admob);
    // ---- 1) ads switched off on the server: no ads at all
    let p = await phone(P2); await sleep(6500);
    ok(await p.evaluate(() => isApp() && !Y8.sdk && !Y8.adsReady && __ad.init.length === 0), "ADMOB_OFF=1: the plugin is not started, no ads");
    await p.evaluate(() => { go("shop"); buildShop("frames"); }); await sleep(900);
    ok(await p.evaluate(() => document.querySelectorAll('#shopBody [data-p="usd"]').length === 0), "…and no 'watch ads' button anywhere in the shop");
    await p.evaluate(() => { go("home"); buildFree && 0; }); await p.context().close();
    // ---- 1b) the server has the ids but Google's consent step did not allow ads (inited=false): no ads, no ad buttons, nothing breaks
    p = await phone(P, {}, "window.__noConsent = true;"); await sleep(6500);
    ok(await p.evaluate(() => isApp() && __ad.init.length >= 1 && !Y8.sdk && !Y8.adsReady), "no consent / SDK not ready (inited=false): no ads, the page does not switch the ad buttons on");
    await p.context().close();
    // ---- 2) with ids
    p = await phone(P); await sleep(6500);
    const init = await p.evaluate(() => ({ init: __ad.init, adsReady: Y8.adsReady, every: Y8.every, sdk: !!Y8.sdk }));
    ok(init.adsReady && init.sdk && init.every === 2 && init.init.length === 1 && init.init[0].rewardedId === "ca-app-pub-1/rw1" && init.init[0].interstitialId === "ca-app-pub-1/in1" && init.init[0].appOpenId === "ca-app-pub-1/ao1" && !("sdkKey" in init.init[0]), "the page starts the plugin with the server's AdMob ad unit ids (rewarded, interstitial, App open)", init);
    // ---- 2b) the App open ad ("an ad when the game is entered", as on Y8): never over the offer window the game opens with, it waits until the player closes it
    ok((await A(p)).ao === 0 && await p.evaluate(() => $("modal").classList.contains("on")), "the game opens with a window (an offer): no App open ad over it", await A(p));
    await p.evaluate(() => $("modal").classList.remove("on")); await sleep(2500);
    ok((await A(p)).ao === 1 && (await A(p)).inter === 0 && await p.evaluate(() => Date.now() - Y8.lastBreak < 20000), "the game just opened (a regular player on the home screen): one App open ad, no interstitial", await A(p));
    await sleep(2500); ok((await A(p)).ao === 1, "…only once (it does not repeat while the player stays)", await A(p));
    // (aoSeq++: a try still waiting from the step before stops)
    const ret = async (ms, pre, post) => { await p.evaluate(() => { aoSeq++; }); const a0 = (await A(p)).ao; await p.evaluate(pre || (() => {})); await away(p, ms); await sleep(2200); const n = (await A(p)).ao - a0; await p.evaluate(post || (() => {})); return n; };
    const old = () => { Y8.lastBreak = Date.now() - 10 * 60000; };
    ok(await ret(70000, old) === 1, "back to the game after 70 s away: one App open ad");
    ok(await ret(20000, old) === 0, "back after only 20 s: none");
    ok(await ret(70000, () => { Y8.lastBreak = Date.now() - 60000; }) === 0, "back after 70 s, but the last ad was 1 minute ago: none (at least 3 minutes between ads)");
    ok(await ret(70000, () => { Y8.lastBreak = Date.now() - 10 * 60000; profile.adfree = 1; }, () => { profile.adfree = 0; }) === 0, "the Ad-Free owner: none");
    ok(await ret(70000, () => { Y8.lastBreak = Date.now() - 10 * 60000; profile.games = 2; }, () => { profile.games = 60; }) === 1, "a new player (fewer than 3 games): it comes too (the owner, Dec 22 (3))");
    ok(await ret(70000, () => { Y8.lastBreak = Date.now() - 10 * 60000; profile.tutDone = false; }, () => { profile.tutDone = true; }) === 1, "a player who has not finished the tutorial: it comes too");
    ok(await p.evaluate(() => { Y8.lastBreak = Date.now() - 10 * 60000; const ok1 = appOpenOk(); mode = "game"; const r = appOpenOk(); mode = "menu"; SHU.on = true; const r2 = appOpenOk(); SHU.on = false; return ok1 && !r && !r2; }), "in the middle of a match or a board game: none");
    ok(await ret(70000, () => { Y8.lastBreak = Date.now() - 10 * 60000; $("modal").classList.add("on"); }, () => { $("modal").classList.remove("on"); }) === 0, "a window open over the menu: none");
    ok(await ret(70000, () => { Y8.lastBreak = Date.now() - 10 * 60000; go("shop"); }, () => { go("home"); }) === 1, "on another menu screen (shop): it comes");
    // the player was away inside Google Play's payment window / the sign-in browser / our own ad: that is not "away"
    for (const [nm, on, off] of [["Google Play's payment window", () => { playBusy = true; }, () => { playBusy = false; }], ["the sign-in browser", () => { appLoginBusy = true; }, () => { appLoginBusy = false; }], ["an ad", () => { Y8.busy = true; }, () => { Y8.busy = false; }]]) {
      await p.evaluate(() => { aoSeq++; }); const a0 = (await A(p)).ao; await p.evaluate(old); await p.evaluate(on);
      await p.evaluate(() => { if (!window.__hidOk) { window.__hidOk = 1; Object.defineProperty(document, "hidden", { configurable: true, get: () => !!window.__hid }); } window.__hid = true; document.dispatchEvent(new Event("visibilitychange")); });
      await p.evaluate(off); await p.evaluate(() => { aoAway = aoAway ? Date.now() - 70000 : 0; window.__hid = false; document.dispatchEvent(new Event("visibilitychange")); }); await sleep(2200);
      ok((await A(p)).ao === a0, "coming back from " + nm + ": no App open ad", await A(p));
    }
    // free coins / 💵 by rewarded video
    await p.evaluate(() => { go("shop"); buildFree(); }); await sleep(800);
    ok(await p.evaluate(() => !!$("frVid") && !!$("frCash")), "the Free page shows the two video buttons (+300 🪙, +1 💵)");
    const c0 = await p.evaluate(() => profile.coins), h0 = await p.evaluate(() => profile.cash | 0);
    await clear(p); await p.evaluate(() => $("frVid").click()); await sleep(900);
    ok(await p.evaluate(() => profile.coins) === c0 + 300 && (await A(p)).rew === 1, "a watched video pays +300 🪙", [await p.evaluate(() => profile.coins), c0]);
    await p.evaluate(() => { __ad.mode = "early"; }); await clear(p); await p.evaluate(() => $("frVid").click()); await sleep(900);
    ok(await p.evaluate(() => profile.coins) === c0 + 300 && /not (watched|seen)|to the end|completely/i.test(await toasts(p)), "a video closed early pays nothing and says so", await toasts(p));
    await p.evaluate(() => { __ad.mode = "nofill"; }); await clear(p); await p.evaluate(() => $("frVid").click()); await sleep(900);
    ok(await p.evaluate(() => profile.coins) === c0 + 300 && /not available/i.test(await toasts(p)), "no ad loaded yet: nothing paid, 'ads are not available right now'", await toasts(p));
    await p.evaluate(() => { __ad.mode = "ok"; });
    for (let i = 0; i < 2; i++) { await p.evaluate(() => $("frCash").click()); await sleep(700); }
    ok(await p.evaluate(() => profile.cash | 0) === h0 + 2, "two videos pay +1 💵 each", await p.evaluate(() => profile.cash | 0));
    const r2 = (await A(p)).rew; await clear(p); await p.evaluate(() => $("frCash").click()); await sleep(700);
    ok(await p.evaluate(() => profile.cash | 0) === h0 + 2 && (await A(p)).rew === r2 && /over|tomorrow|ended/i.test(await toasts(p)), "the third 💵 video of the day is refused before any ad is shown", await toasts(p));
    // ---- 2c) Settings -> "Ad privacy choices": only where Google's consent library asks for the button (a page of its own each: `p` goes on below)
    for (const [pre, want, again] of [["", false, 0], ["window.__privacy = true;", true, 0], ["window.__privacy = true; window.__privErr = true;", true, 0], ["window.__privacy = true; window.__noConsent = true;", true, 1]]) {
      const q = await phone(P, {}, pre); await sleep(6500);
      await q.evaluate(() => { $("modal").classList.remove("on"); aoSeq++; go("settingsScr"); }); await sleep(1500);
      const r = await q.evaluate(() => { const row = document.getElementById("setAdPrivRow"); return { row: !!row, seen: !!row && row.getClientRects().length > 0, text: row ? row.textContent.replace(/\s+/g, " ").trim() : "" }; });
      ok(r.row && r.seen === want && (!want || /Ad privacy choices.*Choose/.test(r.text)), want ? "a privacy choice is required: Settings shows 'Ad privacy choices'" : "no choice required: the row stays hidden", r);
      if (want) {
        const inits = await q.evaluate(() => __ad.init.length);
        await q.evaluate(() => document.getElementById("setAdPriv").click()); await sleep(1800);
        const a = await q.evaluate(() => ({ priv: __ad.priv, init: __ad.init.length, said: document.body.textContent.includes("Couldn't open it right now") }));
        ok(a.priv === 1 && a.said === /__privErr/.test(pre), "a tap opens Google's form once (and says so if it could not open)", a);
        ok(a.init === inits + again, again ? "ads not allowed before: after the form the app asks Google again" : "ads already on: they are not set up twice", { ...a, inits });
      }
      await q.context().close();
    }
    // ---- 3) the short ad between games: every 2nd game, for new players too, not for the Ad-Free owner
    const brk = n => p.evaluate(async n => { for (let i = 0; i < n; i++) { Y8.lastBreak = 0; await new Promise(r => y8Break(r)); } }, n);
    await p.evaluate(() => { Y8.matches = 0; __ad.inter = 0; __ad.ao = 0; }); await brk(8);
    ok((await A(p)).ao === 0, "the ads between games are interstitials, never the App open ad", await A(p));
    ok((await A(p)).inter === 4, "8 games = 4 short ads (every 2nd game)", await A(p));
    await p.evaluate(() => { Y8.matches = 0; __ad.inter = 0; profile.adfree = 1; }); await brk(8);
    ok((await A(p)).inter === 0, "the Ad-Free owner sees none", await A(p));
    await p.evaluate(() => { Y8.matches = 0; __ad.inter = 0; profile.adfree = 0; profile.games = 1; profile.tutDone = false; }); await brk(8);
    ok((await A(p)).inter === 4, "a new player (fewer than 3 games) sees them as well (every 2nd game)", await A(p));
    await p.evaluate(() => { profile.games = 60; profile.tutDone = true; });
    // ---- 4) 'watch N ads' buttons: only where 💵 buys
    // (editionsAt: opening the shop asks the server for the limited-edition counts once a minute, and the late answer draws the cues again even if the player is on another tab by then: a known fault of the page, not what is tested here)
    await p.evaluate(() => { editionsAt = Date.now(); go("shop"); buildShop("frames"); }); await sleep(1000);
    const fr = await p.evaluate(() => [...document.querySelectorAll('#shopBody [data-p="usd"]')].map(e => e.textContent.trim()));
    ok(fr.length > 5 && fr.every(t => /^📺 \d+\/\d+$/.test(t)), "frames: every row has a 'watch N ads' button (no card price)", fr.slice(0, 4));
    const rew0 = (await A(p)).rew; await p.evaluate(() => document.querySelector('#shopBody [data-p="usd"]').click()); await sleep(1200);
    ok((await A(p)).rew === rew0 + 1 && await p.evaluate(() => Object.values(profile.adBuy || {}).some(e => e.n === 1)), "one watched video = 1 step towards the frame", await p.evaluate(() => profile.adBuy));
    await p.evaluate(() => { cueCat = "premium"; buildShop("cues"); }); await sleep(900);
    ok(await p.evaluate(() => document.querySelectorAll("#shopBody .cuerow").length > 3 && document.querySelectorAll('#shopBody [data-p="usd"]').length === 0 && !/📺/.test(document.getElementById("shopBody").innerText)), "premium cues: no ad button");
    for (const cat of ["horror", "country"]) { await p.evaluate(c => { cueCat = c; buildShop("cues"); }, cat); await sleep(800); ok(await p.evaluate(() => document.querySelectorAll('#shopBody [data-p="usd"]').length === 0), cat + " cues: no ad button"); }
    await p.evaluate(() => buildShop("avatars")); await sleep(900);
    ok(await p.evaluate(() => document.querySelectorAll("#shopBody .tpay, #shopBody .card").length > 3 && document.querySelectorAll('#shopBody [data-p="usd"]').length === 0), "avatars: no ad button");
    await p.evaluate(() => buildShop("tables")); await sleep(1000);
    const tb = await p.evaluate(() => [...document.querySelectorAll("#shopBody .tpay")].map(e => ({ cash: !!e.querySelector('[data-p="cash"]'), ad: !!e.querySelector('[data-p="usd"]') })));
    ok(tb.length > 4 && tb.every(t => t.cash === t.ad) && tb.some(t => t.cash) && tb.some(t => !t.cash), "tables: the ad button sits exactly where 💵 works (never on premium tables)", tb);
    await p.evaluate(() => buildShop("stickers")); await sleep(800);
    ok(await p.evaluate(() => [...document.querySelectorAll('#shopBody [data-p="usd"], #shopBody [data-sku^="stk_"]')].every(e => !/\$/.test(e.textContent))), "stickers: no card price in the app");
    // the guard also holds when the function is called directly
    const before = (await A(p)).rew; await p.evaluate(() => adCheckout("cue_fire")); await p.evaluate(() => adCheckout("av_3")); await sleep(300);
    ok((await A(p)).rew === before, "adCheckout refuses a premium cue and an avatar even when called directly");
    // links the app shares use the game server's public address (the app itself runs from https://localhost, which nobody else can open)
    await p.evaluate(() => { go("settingsScr"); }); await sleep(1000);
    const shared = await p.evaluate(() => ({ base: Net.base, pub: pubOrigin(), card: (document.querySelector(".instcard code") || {}).textContent || "" }));
    ok(shared.pub === shared.base && shared.card.startsWith(shared.base), "in the app the shared / install link is the game server's address, not the app's own https://localhost", shared);
    await p.context().close();
    // ---- 5) the App open ad at launch: Google's ad loads a few seconds after the start (it waits for it), and a new player never gets it
    p = await phone(P, {}, "window.__aoLate = true;"); await sleep(6500); await p.evaluate(() => $("modal").classList.remove("on")); await sleep(2000);
    ok((await A(p)).ao === 0, "launch: Google has no App open ad loaded yet: nothing shown", await A(p));
    await p.evaluate(() => { __ad.aoReady = true; }); await sleep(2500);
    ok((await A(p)).ao === 1, "…the ad loads a moment later: it is shown then, once", await A(p));
    await p.context().close();
    // a new player on his very first start: the sign-in screen first (no ad, no banner over it), then the App open ad and the banner
    p = await phone(P, { tutDone: false, games: 0 }); await p.evaluate(() => { if (!$("loginSplash")) { const d = document.createElement("div"); d.id = "loginSplash"; document.body.appendChild(d); } }); await sleep(6500); await p.evaluate(() => $("modal").classList.remove("on")); await sleep(2500);
    ok(await p.evaluate(() => Y8.adsReady) && (await A(p)).ao === 0 && await p.evaluate(() => !__ad.ban || !__ad.ban.show), "launch for a new player: no App open ad and no banner over the sign-in screen", await A(p));
    await p.evaluate(() => { $("loginSplash").remove(); $("modal").classList.remove("on"); toastQ.length = 0; $("toasts").innerHTML = ""; }); await sleep(2800);
    ok((await A(p)).ao === 1, "...when it closes he gets the App open ad, once", await A(p));
    for (let i = 0; i < 12 && !(await p.evaluate(() => !!(__ad.ban && __ad.ban.show))); i++) { await p.evaluate(() => { $("modal").classList.remove("on"); toastQ.length = 0; $("toasts").innerHTML = ""; }); await sleep(400); }
    ok(await p.evaluate(() => !!(__ad.ban && __ad.ban.show) && !profile.tutDone && !(profile.games | 0)), "...and the home banner, before his first game", await p.evaluate(() => __ad.ban));
    await p.context().close();
    p = await phone(P, { adfree: 1 }); await sleep(6500); await p.evaluate(() => $("modal").classList.remove("on")); await sleep(2000);
    ok((await A(p)).ao === 0 && (await A(p)).inter === 0, "launch for the Ad-Free owner: no App open ad", await A(p));
    ok(await p.evaluate(() => !__ad.ban || !__ad.ban.show), "…and no home banner", await p.evaluate(() => __ad.ban));
    await p.context().close();
    // ---- 6) the home screen's banner (Dec 20, the owner's rectangle between the top bar and the play cards): Google's 320x50 banner, only while nothing lies over that strip
    p = await phone(P); await sleep(6500);
    await p.evaluate(() => { $("modal").classList.remove("on"); toastQ.length = 0; $("toasts").innerHTML = ""; aoSeq++; Y8.lastBreak = Date.now(); }); await sleep(1200);
    ok(await p.evaluate(() => __ad.init[0].bannerId === "ca-app-pub-1/bn1"), "the plugin gets the Banner ad unit of the server", await p.evaluate(() => __ad.init[0]));
    const ban = () => p.evaluate(() => __ad.ban || {});
    const b0 = await ban();
    ok(b0.show && b0.w >= 324 && b0.h >= 54 && b0.dpr > 0, "the home screen: the banner is shown, in a strip big enough for 320x50", b0);
    ok(await p.evaluate(z => { const nav = $("nav").getBoundingClientRect(), cards = [...document.querySelectorAll("#home .hmc .hmci")].map(c => c.getBoundingClientRect().top), pass = document.querySelector("#home .hpassart").getBoundingClientRect(), mail = document.querySelector('#home [data-go="inbox"]').getBoundingClientRect();
      const cx = z.x + z.w / 2, cy = z.y + z.h / 2, bx = [cx - 160, cx + 160], by = [cy - 25, cy + 25];
      return by[0] >= nav.bottom && by[1] <= Math.min(...cards) - 8 && bx[0] >= mail.right && bx[1] <= pass.left; }, b0), "…between the top bar and the play cards, clear of the mail key and the pass card (no button under it)", b0);
    const hidden = async (nm, on, off, extra) => { await p.evaluate(on); await sleep(800); const a = await ban(); await p.evaluate(off); await sleep(800); const b2 = await ban(); ok(!a.show && (!extra || extra(a)) && b2.show, nm + ": the banner hides, and comes back after", [a, b2]); };
    await hidden("a window over the home screen", () => $("modal").classList.add("on"), () => $("modal").classList.remove("on"));
    await hidden("a toast over its strip", () => { toast("🏅", "New medal", "Test"); }, () => { toastQ.length = 0; $("toasts").innerHTML = ""; });
    await hidden("another menu screen (shop)", () => go("shop"), () => go("home"));
    await hidden("a match", () => { mode = "game"; }, () => { mode = "menu"; });
    await hidden("Google's full-screen ad", () => { Y8.busy = true; }, () => { Y8.busy = false; });
    await hidden("Google Play's payment window", () => { playBusy = true; }, () => { playBusy = false; });
    await p.evaluate(() => { profile.games = 0; profile.tutDone = false; }); await sleep(800); ok((await ban()).show, "a new player (no game yet, the tutorial not done): the banner stays", await ban()); await p.evaluate(() => { profile.games = 60; profile.tutDone = true; });
    await hidden("the Ad-Free owner", () => { profile.adfree = 1; }, () => { profile.adfree = 0; }, a => a.destroy === true);
    ok(await p.evaluate(() => { const k = hbanId; hbanId = ""; const r = hbanWant(); hbanId = k; return r === null; }), "no Banner ad unit: no banner");
    const n0 = await p.evaluate(() => __ad.banN); await sleep(2000);
    ok(await p.evaluate(() => __ad.banN) === n0, "the plugin is told only what changes (not every 300 ms)", [n0, await p.evaluate(() => __ad.banN)]);
    await p.setViewportSize({ width: 900, height: 420 }); await sleep(1200);
    const b3 = await ban(); ok(b3.show && Math.abs(b3.w - b0.w) > 4, "the screen changes size: the banner is moved to the new strip", [b0, b3]);
    // a computer (Dec 20, the owner: "bigger top-bar buttons, moved right to the 💎; if the banner fits up there, put it up there"): html.desk, the buttons 1.3x, next to the money plate
    await p.setViewportSize({ width: 2560, height: 1440 }); await sleep(1500);
    const big = await p.evaluate(() => { const nb = document.querySelector("#nav .navbtns").getBoundingClientRect(), m = document.querySelector("#nav .money").getBoundingClientRect(), pc = $("pchip").getBoundingClientRect(), n = $("nav").getBoundingClientRect(), b1 = document.querySelector("#nav .nb").getBoundingClientRect(), uz = parseFloat(document.documentElement.style.getPropertyValue("--uiz"));
      return { desk: document.documentElement.classList.contains("desk"), bw: b1.width / uz, gapMoney: m.left - nb.right, pcRight: pc.right, nbLeft: nb.left, navTop: n.top, navBottom: n.bottom }; });
    ok(big.desk && Math.abs(big.bw - 46 * 1.3) < 1 && big.gapMoney >= 0 && big.gapMoney < 20, "a big computer screen: the top bar's buttons are 1.3x bigger and stand right next to the money plate", big);
    const b4 = await ban(); ok(b4.show && b4.x >= big.pcRight && b4.x + b4.w <= big.nbLeft && b4.y >= big.navTop - 1 && b4.y + b4.h <= big.navBottom + 1, "…and the banner fits in the top bar's gap: it is shown up there", [b4, big]);
    await p.setViewportSize({ width: 1280, height: 800 }); await sleep(1500);
    const b5 = await ban(), nb5 = await p.evaluate(() => $("nav").getBoundingClientRect().bottom);
    ok(await p.evaluate(() => document.documentElement.classList.contains("desk")) && b5.show && b5.y >= nb5, "a 1280x800 computer: no room for 320 px in the top bar: the banner stays in the strip under it", [b5, nb5]);
    await p.setViewportSize({ width: 1100, height: 520 }); await sleep(1200);
    ok(await p.evaluate(() => !document.documentElement.classList.contains("desk") && document.querySelector("#nav .nb").getBoundingClientRect().width < 50), "a small window / a phone: the top bar is as it was", await p.evaluate(() => document.querySelector("#nav .nb").getBoundingClientRect().width));
    ok(errs.length === 0, "no page errors", errs);
    await p.context().close();
  } finally { srv.kill(); srv2.kill(); srv3.kill(); await b.close(); for (const d of [tmp, tmp2, tmp3]) fs.rmSync(d, { recursive: true, force: true }); }
  console.log("pass " + pass + ", fail " + fail); process.exit(fail ? 1 : 0);
})();
