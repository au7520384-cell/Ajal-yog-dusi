#!/usr/bin/env node
// Two wishes of the owner (Dec 31):  node tools/test_adfree_pass.js   (TEST_PORT; about 40 s)
//  A. "Ad-Free Forever" also comes up between the VIP cues when the player goes through them (it stays in the shop as well): only where Google Play sells it and until it is bought
//     - pages: after the 3rd cue and then after every 10th one, the same going back; the counter "n / 82" does not count it; the first page of a visit is never the offer; the window and its arrows stay in the same place
//     - Google's own price once it has loaded; the button buys "adfree" and nothing else; bought = the page gives way to the next cue and never comes back; outside the app it does not exist
//  B. the season pass gives its presents four times slower: one match with its missions no longer gives several levels; nobody's level goes down; the bar says "n/240"
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), P = +(process.env.TEST_PORT || 8981);
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8ap-")), srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch(), errs = [];
  const open = async (app, vp) => {
    const ctx = await b.newContext({ viewport: vp || { width: 933, height: 420 }, hasTouch: true, isMobile: true, locale: "en-US", serviceWorkers: "block" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message.slice(0, 200)));
    await p.addInitScript(app => {
      if (app) window.Capacitor = { isNativePlatform: () => true, Plugins: { Browser: { async open() {}, async close() {}, async addListener() { return { remove() {} }; } }, NativePurchases: { async isBillingSupported() { return { isBillingSupported: true }; }, async getProducts({ productIdentifiers }) { return { products: productIdentifiers.map(id => ({ identifier: id, priceString: id === "adfree" ? "72 000 soʻm" : "1 soʻm" })) }; }, async purchaseProduct() { throw Object.assign(new Error("x"), { code: "USER_CANCELED" }); }, async consumePurchase() {}, async getPurchases() { return { purchases: [] }; } } } };
      localStorage.setItem("b8_hd", "off"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Alice", tutDone: true, games: 60, wins: 20, lang: "en", genderAsked: true, gender: "m", coins: 50000, gems: 250, country: "UZ" })); }, app);
    if (app) await p.route(`http://localhost:${P}/`, async route => { const r = await route.fetch(), body = (await r.text()).replace("const CARD_PAY = true,", "const CARD_PAY = false,"); await route.fulfill({ status: 200, headers: { "content-type": "text/html; charset=utf-8" }, body }); });   // (the app build has no card payments: tools/build_android.sh)
    await p.goto(`http://localhost:${P}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 90000 }); await sleep(900);
    await p.evaluate(() => { const g = document.getElementById("lsGuest"); if (g) g.click(); }); await sleep(1200);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); window.toast = () => {}; }); return p; };
  const walk = (p, key, n) => p.evaluate(async ([key, n]) => { const o = []; for (let i = 0; i < n; i++) { const w = document.querySelector(".hwin").getBoundingClientRect(), k = document.getElementById("hNext").getBoundingClientRect(); o.push({ at: document.getElementById("hAdfree") ? "AD" : document.querySelector(".hdots").textContent.split(" ")[0], box: [w.x, w.y, w.width, w.height].map(Math.round), key: [k.x, k.y].map(Math.round) }); document.getElementById(key).click(); await new Promise(r => setTimeout(r, 40)); } return o; }, [key, n]);
  try {
    // ---- A. the app
    let p = await open(true);
    const n = await p.evaluate(() => VOP().length);
    await p.evaluate(() => { vipPaged = true; vipPage = 2; vipAd = true; vipOpen(); }); ok(await p.evaluate(() => !document.getElementById("hAdfree") && document.querySelector(".hdots").textContent.startsWith("3 ")), "the window opens on a cue, not on the offer");
    const tour = await p.evaluate(n => { const keep = vipOffers, o = []; vipOffers = () => {}; vipPage = 0; vipAd = false; for (let i = 0; i < n + 12; i++) { o.push(vipAd ? "AD" : String(vipPage + 1)); vipStep(1); } vipOffers = keep; return o; }, n);   // (the whole round without drawing the cues)
    const want = []; for (let k = 0; k < n; k++) { want.push(String(k + 1)); if (k % 10 === 2) want.push("AD"); }
    ok(tour.slice(0, want.length).join() === want.slice(0, tour.length).join() && tour[want.length] === "1", "going forward: every cue once, the offer after the 3rd, 13th, 23rd ... one, then from the start again", tour);
    await p.evaluate(() => { vipPage = 0; vipAd = false; vipOffers(); }); let w = await walk(p, "hNext", 6); ok(w.map(x => x.at).join() === "1,2,3,AD,4,5", "and so with the arrow", w.map(x => x.at));
    ok(new Set(w.map(x => x.box.join())).size === 1 && Math.max(...w.map(x => x.key[1])) === Math.min(...w.map(x => x.key[1])), "the window and its arrows stay where they are on every page", [...new Set(w.map(x => x.box.join() + "|" + x.key[1]))]);
    await p.evaluate(() => { vipPage = 14; vipAd = false; vipOffers(); }); w = await walk(p, "hPrev", 4); ok(w.map(x => x.at).join() === "15,14,AD,13", "going back: the same places", w.map(x => x.at));
    await p.waitForFunction(() => playPrice.adfree, null, { timeout: 15000 }).catch(() => {}); await p.evaluate(() => { try { playLoadPrices && playLoadPrices(); } catch (e) {} });
    const a = await p.evaluate(() => { playPrice.adfree = "72 000 soʻm"; vipPage = 2; vipAd = true; vipOffers(); const q = window.__buy = []; Net.checkout = (s, b) => { q.push([s, !!b]); }; document.getElementById("hAdfree").click(); return { txt: document.querySelector(".hwin").innerText, buy: q, price: document.getElementById("hAdfree").textContent }; });
    ok(a.price === "72 000 soʻm" && /Ad-Free Forever/i.test(a.txt), "the page: the name and Google's own price", a); ok(JSON.stringify(a.buy) === '[["adfree",true]]', "its button buys the ad-free product, nothing else", a.buy);
    const all = await p.evaluate(() => { document.getElementById("hAll").click(); const o = { first: document.querySelector(".vgrid").firstElementChild.id, n: document.querySelectorAll("[data-vg]").length }; document.getElementById("vgAd").click(); o.open = !!document.getElementById("hAdfree"); return o; });
    ok(all.first === "vgAd" && all.n === n && all.open, "the list of all packs starts with it, and it opens there", all);
    ok(await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); go("shop", "money"); return new Promise(r => { let n = 0; const t = setInterval(() => { const q = !!document.querySelector('.card [data-sku="adfree"]'); if (q || ++n > 40) { clearInterval(t); r(q); } }, 100); }); }), "the card in the shop stays", await p.evaluate(() => ({ on: playOn(), ad: profile.adfree, body: [...document.querySelectorAll("[data-sku]")].slice(0, 6).map(e => e.dataset.sku) })));
    // bought: the page gives way, everything is gone
    const got = await p.evaluate(async () => { vipPage = 2; vipAd = true; vipOffers(); profile.adfree = 1; document.querySelectorAll('[data-sku="adfree"]').forEach(b => { const c = b.closest(".card"); if (c) c.remove(); else if (b.id === "hAdfree" && $("modal").classList.contains("on")) vipOffers(); }); return { at: document.querySelector(".hdots").textContent, ad: !!document.getElementById("hAdfree"), src: /else if \(b\.id === "hAdfree"/.test(playClaim.toString()) }; });
    ok(!got.ad && got.at.startsWith("3 ") && got.src, "bought while the page is open: it gives way to a cue", got);
    w = await walk(p, "hNext", 3); ok(!w.some(x => x.at === "AD") && await p.evaluate(() => { document.getElementById("hAll").click(); return !document.getElementById("vgAd"); }), "bought: it never comes up again, not in the list either", w.map(x => x.at));
    // every language: nothing is cut on a phone, a tablet
    await p.evaluate(() => { profile.adfree = 0; });
    const cut = await p.evaluate(async () => { const o = []; for (const l of ["uz", "en", "ru", ...XT_LANGS]) { await applyLang(l); vipPage = 2; vipAd = true; vipOffers(); await new Promise(r => setTimeout(r, 60)); const w = document.querySelector(".hwin"), W = w.getBoundingClientRect(); if (w.scrollHeight > w.clientHeight + 1 || w.scrollWidth > w.clientWidth + 1 || W.top < 0 || W.bottom > innerHeight) o.push([l, "window"]); for (const e of w.querySelectorAll(".hlogo,.nadr p,.nadv,#hAdfree,.hnav")) { const r = e.getBoundingClientRect(); if (r.left < W.left || r.right > W.right || r.bottom > W.bottom) o.push([l, e.className || e.id]); } } await applyLang("en"); return o; });
    ok(cut.length === 0, "16 languages: the page fits its window", cut);
    // ---- B. the pass
    const q = await p.evaluate(() => {
      const s = passState(), o = {}, lv = () => Math.floor(s.pts / PASS_STEP), london = CITIES[0], top = Math.max(...CITIES.map(c => passOf(c)));
      s.pts = 0; const day = MISSIONS.map(m => m.pts).sort((a, b) => b - a).slice(0, 4).reduce((a, b) => a + b, 0);
      o.win = passOf(london); passPoints(o.win); o.winPts = s.pts; s.pts = 0; passPoints(top); o.topLv = s.pts / PASS_STEP; s.pts = 0; passPoints(o.win); passPoints(day); o.dayLv = lv(); o.day = day;
      s.pts = 14 * 60 + 47; o.keep = lv(); passPoints(10); o.keep2 = lv(); s.pts = 14 * 60 + 27; s.ptsSeen = s.pts; save(); document.getElementById("modal").classList.remove("on"); go("passScr"); o.bar = document.querySelector("#passBody .p2lvl span").textContent; o.em = document.querySelector("#passBody .p2lvl em").textContent;
      s.pts = PASS_TIERS * PASS_STEP - 1; passPoints(1e6); o.max = lv(); return o; });
    ok(q.winPts === q.win / 4 && q.winPts / 60 < 0.5, "one London win: well under half a level", q); ok(q.topLv <= 1.1, "a win in the dearest city: about one level (it was more than four)", q);
    ok(q.dayLv <= 2, "a win and the four dearest missions of a day together: at most two levels (it was nine)", q); ok(q.keep === 14 && q.keep2 === 14 && q.em === "14", "a level reached before the change stays", q);
    ok(q.bar === "108/240", "the bar counts to 240", q.bar); ok(q.max === 400, "the last level is still 400", q.max);
    await p.context().close();
    // ---- outside the app
    p = await open(false, { width: 1100, height: 620 }); await p.evaluate(() => { vipPage = 0; vipOffers(); }); w = await walk(p, "hNext", 5); ok(w.map(x => x.at).join() === "1,2,3,4,5", "the website, Telegram, the portals: no such page", w.map(x => x.at));
    ok(await p.evaluate(() => { document.getElementById("hAll").click(); return !document.getElementById("vgAd"); }), "nor in the list"); await p.context().close();
    ok(errs.length === 0, "no page error", errs);
  } catch (e) { fail++; console.log("FAIL: the test stopped:", String(e && e.stack || e).slice(0, 700)); }
  await b.close(); srv.kill(); await sleep(200); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) {}
  console.log(`ad-free page + pass: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
