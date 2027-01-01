#!/usr/bin/env node
// Google Play Billing in the ANDROID APP, seen from the page (the real server + a fake Google + a browser with a fake Capacitor plugin):  node tools/test_play_ui.js
// The app build has no card payments (NO_CARD, built by tools/build_android.sh - here the same switch is made on the fly) and used to say "buying diamonds is not open yet". With the Capacitor plugin @capgo/native-purchases
// present, the six 💎 packs are bought through Google Play: the page asks the server first (can it verify? the account tag), opens the Google window (purchaseProduct), sends the purchase token to the server (it asks Google, pays once, consumes) and the 💎 arrive with the next sync.
// Checks: the packs and Google's prices in the shop and in "Not enough diamonds", the 💎 chip opens the packs, a purchase pays 250 💎 (account tag, no auto-acknowledge, consumed), a closed Google window changes nothing,
// a verification that failed is repeated later (restore) and pays exactly once, a purchase left over from an earlier session is delivered at start, a server that cannot verify never opens the Google window, an app without the plugin /
// on a phone without Google Play still says "not open yet", no dead "watch ads" buttons in the app, the texts are translated;
// "Ad-Free Forever" (adfree): on top of the Money page with Google's price, bought once (acknowledged by the server, consumed by nobody), the card goes away, a restore does not ask the server again,
// a lost flag comes back from the restore, a refund ("unad" grant) turns the ads back on.
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os"), crypto = require("crypto");
const startFakePlay = require("../server/fake_play");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = path.resolve(__dirname, ".."), P = 8654, P2 = 8655, GP = 8656;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 500) : ""); } };
const tag = id => crypto.createHash("sha256").update("rb8-play:" + id).digest("hex").slice(0, 32);
(async () => {
  const fake = await startFakePlay(GP);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8pui-")), tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), "b8pui2-"));
  const base = { ...process.env, PLAY_API_BASE: `http://localhost:${GP}`, PLAY_OAUTH_URL: `http://localhost:${GP}/token`, PLAY_PACKAGE: fake.PKG }; delete base.PLAY_SERVICE_ACCOUNT;
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...base, PORT: String(P), DATA_DIR: tmp, PLAY_VOID_MS: "1500", PLAY_VOID_FIRST_MS: "500", PLAY_SERVICE_ACCOUNT: fake.saJson }, stdio: "ignore" });
  const srv2 = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...base, PORT: String(P2), DATA_DIR: tmp2 }, stdio: "ignore" });   // a server without the Google key
  await sleep(2800);
  const b = await chromium.launch(), errs = [];
  let n = 0; const T = () => "ptok" + String(++n).padStart(3, "0") + "y".repeat(36);   // purchase tokens
  const reg = async (port, name) => (await (await fetch(`http://localhost:${port}/api/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, avatar: 1 }) })).json());
  // a phone: a page with a fake window.Capacitor; "Google Play" on this phone = the fake Google's orders made through the plugin
  const phone = async (port, o = {}) => {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 520 }, locale: o.lang || "en-US", serviceWorkers: "block" })   /* (a service worker would answer the page's reloads itself, past the route below) */, p = await ctx.newPage(), mine = new Set(); p.on("pageerror", e => errs.push(e.message.slice(0, 160)));
    await p.exposeFunction("__gpBuy", async (opt) => { const token = T(); mine.add(token); const rec = fake.order(token, opt.productIdentifier, { account: opt.appAccountToken || "" }); return { transactionId: token, productIdentifier: opt.productIdentifier, purchaseToken: token, orderId: rec.orderId, isAcknowledged: false, purchaseState: "1", appAccountToken: opt.appAccountToken || null, productType: "inapp" }; });
    await p.exposeFunction("__gpConsume", async (token) => { const r = fake.orders.get(token); if (!r || r.consumed) throw new Error("Failed to consume purchase: Item is not owned"); r.consumed = true; r.acked = true; });
    await p.exposeFunction("__gpOwned", async () => [...fake.orders].filter(([t, r]) => !r.consumed && (mine.has(t) || r.leftover)).map(([t, r]) => ({ transactionId: t, productIdentifier: r.productId, purchaseToken: t, orderId: r.orderId, isAcknowledged: r.acked, purchaseState: r.state === 2 ? "2" : "1", appAccountToken: r.account || null })));
    await p.addInitScript(o2 => {
      const calls = window.__np = { purchase: [], consume: [], getProducts: 0, getPurchases: 0 };
      const np = o2.plugin === false ? undefined : {
        async isBillingSupported() { return { isBillingSupported: o2.billing !== false }; },
        async getProducts({ productIdentifiers }) { calls.getProducts++; return { products: productIdentifiers.map(id => ({ identifier: id, priceString: "€" + (id === "cash_15" ? "1,89" : id === "cash_50" ? "4,69" : id === "cash_110" ? "9,49" : id === "cash_256" ? "18,99" : id === "cash_800" ? "47,99" : id === "cash_2000" ? "94,99" : id === "gems_100" ? "1,89" : id === "gems_250" ? "4,69" : id === "gems_500" ? "9,49" : id === "gems_1000" ? "18,99" : id === "gems_2500" ? "47,99" : id === "adfree" ? "6,49" : "94,99"), price: 1 })) }; },
        async purchaseProduct(opt) { calls.purchase.push(opt); if (window.__mode === "cancel") throw Object.assign(new Error("Purchase is not purchased"), { code: "USER_CANCELED" }); if (window.__mode === "pending") throw new Error("Purchase is pending"); await new Promise(r => setTimeout(r, 150)); return await window.__gpBuy(opt); },
        async consumePurchase(opt) { calls.consume.push(opt.purchaseToken); await window.__gpConsume(opt.purchaseToken); },
        async getPurchases() { calls.getPurchases++; return { purchases: await window.__gpOwned() }; },
      };
      window.Capacitor = { isNativePlatform: () => true, Plugins: { Browser: { async open() {}, async close() {}, async addListener() { return { remove() {} }; } }, ...(np ? { NativePurchases: np } : {}) } };
      if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: o2.lang || "en", coins: 1000, ...o2.save }));
      if (o2.acct) localStorage.setItem("b8acct", JSON.stringify(o2.acct));
    }, { plugin: o.plugin, billing: o.billing, lang: o.lang, save: o.save || {}, acct: o.acct || null });
    // the app build has CARD_PAY = false (tools/build_android.sh): the same switch here
    await p.route(`http://localhost:${port}/`, async route => { const r = await route.fetch(); const body = (await r.text()).replace("const CARD_PAY = true,", "const CARD_PAY = false,"); await route.fulfill({ status: 200, headers: { "content-type": "text/html; charset=utf-8" }, body }); });
    await p.goto(`http://localhost:${port}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(800);
    await p.evaluate(() => { const g = document.getElementById("lsGuest"); if (g) g.click(); }); await sleep(1500);
    await p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; });
    return p;
  };
  const toasts = p => p.evaluate(() => document.getElementById("toasts").innerText);
  const gems = p => p.evaluate(() => profile.gems | 0);
  const money = async p => { await p.evaluate(() => go("shop")); await sleep(700); await p.evaluate(() => buildShop("money")); await sleep(900); };
  try {
    // ---- 1) the app with Google Play Billing: the shop
    let p = await phone(P);
    ok(await p.evaluate(() => NO_CARD && isApp() && playOn()), "the app build: no card payments, Google Play Billing on");
    await money(p);
    const shop = await p.evaluate(() => ({ cols: document.querySelectorAll("#shopBody .packcol").length, cash: [...document.querySelectorAll("#shopBody .packcol .pk [data-sku]")].map(k => k.dataset.sku + "=" + k.textContent.trim()), pk: [...document.querySelectorAll("#shopBody .dsc")].map(k => ({ sku: k.querySelector("[data-sku]").dataset.sku, price: k.querySelector("[data-sku]").textContent.trim(), amt: k.querySelector(".dsamt").textContent.replace(/\D/g, "") })), card: document.querySelectorAll("#shopBody [data-card-sku]").length, ex: document.querySelectorAll("#shopBody .xcard").length, txt: document.getElementById("shopBody").innerText }));
    const byAmt = [...shop.pk].sort((a, c) => a.amt - c.amt);   // (the page lists the biggest pack first)
    ok(shop.cols === 1 && shop.cash.length === 6 && shop.pk.length === 6 && byAmt.map(k => k.sku).join() === "gems_100,gems_250,gems_500,gems_1000,gems_2500,gems_5000", "the Money page of the app: one column with the six 💵 cash packs, then the six diamond packs (no coin packs)", shop);
    ok([...shop.cash].sort((a, c) => parseFloat(a.split("€")[1].replace(",", ".")) - parseFloat(c.split("€")[1].replace(",", "."))).join() === "cash_15=€1,89,cash_50=€4,69,cash_110=€9,49,cash_256=€18,99,cash_800=€47,99,cash_2000=€94,99", "the cash packs show Google's own prices too", shop.cash);
    ok(byAmt.map(k => k.price).join() === "€1,89,€4,69,€9,49,€18,99,€47,99,€94,99" && byAmt.map(k => k.amt).join() === "100,250,500,1000,2500,5000", "the buttons show Google's own prices, the packs 100 ... 5 000 💎", shop.pk);
    ok(shop.card === 0 && shop.ex === 10 && /Google Play/.test(shop.txt), "no card buttons, the 💎 → 🪙 exchange stays, the page says it is paid through Google Play");
    // the 💎 chip of the top bar leads here
    await p.evaluate(() => { go("home"); }); await sleep(500); await p.evaluate(() => document.querySelector(".gemchip").click()); await sleep(1000);
    ok(await p.evaluate(() => document.querySelectorAll("#modal .dstore .dsc").length) === 6, "the 💎 chip of the top bar opens the big diamond store");
    // "Not enough diamonds" shows the packs, with Google's prices
    await p.evaluate(() => { go("home"); gemShort(); }); await sleep(900);
    const gs = await p.evaluate(() => ({ pk: document.querySelectorAll("#modal .dsc").length, price: (document.querySelector('#modal [data-sku="gems_100"]') || {}).textContent, txt: document.getElementById("modal").innerText }));
    ok(gs.pk === 6 && gs.price === "€1,89" && !/not open in this app yet/i.test(gs.txt), "'Not enough diamonds' shows the six packs with Google's prices (not the 'not open yet' note)", gs);
    await p.evaluate(() => closeModal && closeModal()).catch(() => {}); await p.evaluate(() => { const m = document.getElementById("modal"); m.classList.remove("on"); });
    // ---- 2) a purchase
    ok(await gems(p) === 0, "the player has 0 💎 (nothing is ever free)");
    await money(p);
    await p.evaluate(() => document.querySelector('#shopBody [data-sku="gems_250"]').click());
    await p.waitForFunction(() => (profile.gems | 0) >= 250, null, { timeout: 15000 }).catch(() => {}); await sleep(500);
    const acct = await p.evaluate(() => JSON.parse(localStorage.getItem("b8acct")));
    const c1 = await p.evaluate(() => window.__np);
    ok(await gems(p) === 250, "buying the 250-pack pays exactly 250 💎", await gems(p));
    ok(c1.purchase.length === 1 && c1.purchase[0].productIdentifier === "gems_250" && c1.purchase[0].productType === "inapp" && c1.purchase[0].appAccountToken === tag(acct.id) && c1.purchase[0].autoAcknowledgePurchases === false && c1.purchase[0].isConsumable === false, "the Google window is opened for gems_250 with the account tag and NO auto-acknowledge (the server confirms first)", c1.purchase);
    const rec1 = [...fake.orders.values()].find(r => r.productId === "gems_250");
    ok(rec1 && rec1.consumed === true && fake.st.consume >= 1 && c1.consume.length === 1, "the purchase is consumed (by the server, and by the app afterwards), so the pack can be bought again", { rec1, st: fake.st, c1 });
    ok(/\+250/.test(await toasts(p)), "the player is told '+250 💎'", await toasts(p));
    // buy again right away: works (not 'already owned'), and a double tap opens the Google window once
    await p.evaluate(() => { const b = document.querySelector('#shopBody [data-sku="gems_100"]'); b.click(); b.click(); });
    await p.waitForFunction(() => (profile.gems | 0) >= 350, null, { timeout: 15000 }).catch(() => {}); await sleep(400);
    ok(await gems(p) === 350 && (await p.evaluate(() => window.__np.purchase.length)) === 2, "a second purchase works, a double tap opens the Google window only once", [await gems(p), await p.evaluate(() => window.__np.purchase.length)]);
    // a 💵 cash pack goes the same way: the server pays the cash (no 💎), consumes it, the price is Google's
    const cash0 = await p.evaluate(() => profile.cash | 0), gemsB = await gems(p);
    await p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; document.querySelector('#shopBody [data-sku="cash_50"]').click(); });
    await p.waitForFunction(c => (profile.cash | 0) >= c + 50, cash0, { timeout: 15000 }).catch(() => {}); await sleep(500);
    const recC = [...fake.orders.values()].find(r => r.productId === "cash_50");
    ok((await p.evaluate(() => profile.cash | 0)) === cash0 + 50 && await gems(p) === gemsB && recC && recC.consumed === true, "a 💵 cash pack (cash_50) pays exactly 50 💵, no 💎, and is consumed", { cash: await p.evaluate(() => profile.cash), g: await gems(p), recC });
    // ---- 3) the Google window closed / a payment pending: nothing changes
    await p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; window.__mode = "cancel"; document.querySelector('#shopBody [data-sku="gems_500"]').click(); }); await sleep(1200);
    ok(await gems(p) === 350 && !/⚠|failed|Purchase failed/i.test(await toasts(p)), "closing the Google window changes nothing and shows no error", await toasts(p));
    await p.evaluate(() => { window.__mode = "pending"; document.querySelector('#shopBody [data-sku="gems_500"]').click(); }); await sleep(1200);
    ok(await gems(p) === 350 && /Payment pending/i.test(await toasts(p)), "a payment that is still pending says so", await toasts(p));
    await p.evaluate(() => { window.__mode = ""; });
    // ---- 4) the verification fails (Google refuses the server): the 💎 are not paid, the purchase stays at Google, the retry pays exactly once
    fake.opts.getStatus = 500; await p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; document.querySelector('#shopBody [data-sku="gems_1000"]').click(); }); await sleep(2500);
    const left = [...fake.orders.values()].filter(r => !r.consumed && r.productId === "gems_1000");
    ok(await gems(p) === 350 && left.length === 1 && /Purchase received/i.test(await toasts(p)) && /arrive shortly/i.test(await toasts(p)) && !/no connection|check the internet/i.test(await toasts(p)), "Google/server trouble after paying: no 💎 yet, the player is told the purchase was received and the 💎 follow (not \"no connection\"), the purchase stays unconsumed at Google", { g: await gems(p), left: left.length, t: await toasts(p) });
    fake.opts.getStatus = 200; await p.evaluate(() => playRestore(true)); await sleep(2500);
    const sku2 = left[0] && left[0].productId, want2 = +String(sku2).slice(5);
    ok(await gems(p) === 350 + want2 && left[0].consumed === true, "the next restore (start / resume / shop open) delivers it: +" + want2 + " 💎, consumed", { g: await gems(p), sku2 });
    const g2 = await gems(p); await p.evaluate(() => playRestore(true)); await sleep(1500);
    ok(await gems(p) === g2, "restoring again pays nothing more");
    // ---- 4a) the app asks again BY ITSELF: Google gives the money back if a purchase stays unconfirmed (a test one after 3 minutes)
    { const g0 = await gems(p); fake.opts.getStatus = 500;
      await p.evaluate(() => document.querySelector('#shopBody [data-sku="gems_100"]').click()); await sleep(2000);
      ok(await gems(p) === g0, "(the check fails: nothing paid yet)", [await gems(p), g0]);
      fake.opts.getStatus = 200; await p.waitForFunction(g => (profile.gems | 0) >= g + 100, g0, { timeout: 30000 }).catch(() => {}); await sleep(800);
      const rec = [...fake.orders.values()].filter(r => r.productId === "gems_100").pop();
      ok(await gems(p) === g0 + 100 && rec && rec.consumed === true, "with no restart and no tap the app asks the server again within seconds: +100 💎, consumed", { g: await gems(p), g0, rec: rec && rec.consumed }); }

    // ---- 4b) Google refunded a purchase: the server sends a "refund" grant, the app takes those 💎 back (what was spent stays spent: never below 0)
    const gKeep = await gems(p);
    await p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; Net.applyGrant({ kind: "refund", take: 250, from: "250 💎" }); });
    ok(await gems(p) === gKeep - 250 && /−250/.test(await toasts(p)) && /refunded/i.test(await toasts(p)), "a refund grant takes the 250 💎 back and says so", [await gems(p), gKeep, await toasts(p)]);
    await p.evaluate(() => Net.applyGrant({ kind: "refund", take: 99999 }));
    ok(await gems(p) === 0, "a refund bigger than the balance leaves 0 💎, never a negative number", await gems(p));
    // the VIP points go back with the purchase (Dec 22): exactly what it gave, never below 0; in the same message
    const vip = () => p.evaluate(() => profile.vip), clrV = () => p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; });
    const vipIs = async (have, g) => { await clrV(); await p.evaluate(([h, g]) => { profile.vip = h; profile.gems = 1000; profile.cash = 100; Net.applyGrant({ kind: "refund", ...g }); }, [have, g]); await sleep(250); return { vip: await vip(), saved: await p.evaluate(() => JSON.parse(localStorage.getItem("billiard8v2")).vip), gems: await gems(p), cash: await p.evaluate(() => profile.cash), t: (await toasts(p)).replace(/\s+/g, " "), n: await p.evaluate(() => toastQ.length + document.getElementById("toasts").children.length) }; };
    { const v = await vipIs(500, { take: 250, takeVip: 364 }); ok(v.vip === 136 && v.saved === 136 && v.gems === 750 && v.cash === 100 && /−250 💎 −364 VIP/.test(v.t) && v.n === 1, "a 💎 pack refunded: 250 💎 and its 364 VIP points go back, one message", v);
      const w = await vipIs(500, { take: 0, takeCash: 50, takeVip: 364 }); ok(w.vip === 136 && w.saved === 136 && w.cash === 50 && w.gems === 1000 && /−50 💵 −364 VIP/.test(w.t) && w.n === 1, "a 💵 pack refunded: 50 💵 and its 364 VIP points go back, one message", w);
      const x = await vipIs(500, { take: 0, takeVip: 65 }); ok(x.vip === 435 && x.saved === 435 && x.gems === 1000 && x.cash === 100 && /−65 VIP/.test(x.t) && !/💎|💵|diamond/i.test(x.t) && x.n === 1, "only points (table coins, or points that waited for this version): −65 VIP, nothing else", x);
      const y = await vipIs(100, { take: 0, takeVip: 13000 }); ok(y.vip === 0 && y.saved === 0 && /−100 VIP/.test(y.t), "more than there is: 0 points, never a negative number", y);
      const z = await vipIs(0, { take: 0, takeVip: 65 }); ok(z.vip === 0 && z.n === 0, "nothing left to take: no message", z);
      const a = await p.evaluate(() => { const h = profile.adfree; profile.adfree = 1; profile.vip = 400; Net.applyGrant({ kind: "refund", take: 0, unad: 1, takeVip: 325 }); const r = { vip: profile.vip, ad: profile.adfree }; profile.adfree = h; save(); return r; }); ok(a.vip === 75 && !a.ad, "ad-free refunded: the ads are back and its 325 points go back", a);
      const b = await p.evaluate(() => { profile.vip = 0; Net.applyGrant({ kind: "purchase", cash: 50, vip: 364, from: "50 Cash" }); const up = profile.vip; profile.vip += 40; Net.applyGrant({ kind: "refund", take: 0, takeCash: 50, takeVip: 364 }); return [up, profile.vip]; }); ok(b[0] === 364 && b[1] === 40, "points earned meanwhile by levelling up stay (364 bought + 40 earned - 364 = 40)", b); }
    await p.evaluate(k => { profile.gems = k; profile.owe = {}; save(); }, gKeep);
    // the 💵 pack bought above is refunded by Google for real: the server sees it in Google's list, the next sync takes the same 50 💵 back (Dec 22: before, the pack's 💵 stayed and the player read "−0 💎")
    { const cash = () => p.evaluate(() => profile.cash || 0), clr = () => p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; }), k0 = await cash(), v0 = await p.evaluate(() => (profile.vip = 1000)), tk = [...fake.orders].find(([, r]) => r.productId === "cash_50")[0];
      fake.voidOrder(tk, 1); await sleep(2600); await clr(); await p.evaluate(() => Net.sync()); await sleep(700);
      const tt = await toasts(p), pill = await p.evaluate(() => document.body.innerText.includes("undefined") || document.body.innerText.includes("NaN"));
      ok(await vip() === v0 - 364, "...and the 364 VIP points the pack gave (the server's own number)", await vip());
      ok(await cash() === k0 - 50 && await gems(p) === gKeep && /−50 💵/.test(tt) && /refunded/i.test(tt) && !/💎|diamond/i.test(tt) && !pill, "Google refunded the 50 💵 pack: exactly 50 💵 are taken back, the 💎 stay, the player is told so", [k0, await cash(), gKeep, await gems(p), tt]);
      const top = await p.evaluate(() => ["cashTxt", "gemTxt"].map(i => +document.getElementById(i).textContent.replace(/\D/g, ""))); ok(top[0] === k0 - 50 && top[1] === gKeep, "...the numbers at the top of the screen follow at once", [top, k0 - 50, gKeep]);
      await sleep(1800); await p.evaluate(() => Net.sync()); await sleep(500); ok(await cash() === k0 - 50 && await vip() === v0 - 364, "...only once", [await cash(), await vip()]);
      ok(await p.evaluate(() => JSON.parse(localStorage.getItem("billiard8v2")).cash) === k0 - 50, "...and it is saved (a reload does not bring the 💵 back)");
      await p.evaluate(() => { profile.cash = 7; Net.applyGrant({ kind: "refund", takeCash: 50, from: "50 Cash" }); }); ok(await cash() === 0 && await gems(p) === gKeep, "a 💵 refund bigger than what is left leaves 0 💵, never a negative number", await cash());
      await p.evaluate(k => { profile.cash = k; profile.owe = {}; save(); }, k0); }
    // ---- 4b1) what was BOUGHT with refunded 💎 / 💵 goes back too (the owner, Dec 27: "the diamonds went back and the avatar stayed mine for free")
    { const keep = await p.evaluate(() => JSON.stringify({ gems: profile.gems, cash: profile.cash, avatar: profile.avatar, avs: profile.avs, cues: profile.cues, cue: profile.cue }));
      const fresh = (gems, cash) => p.evaluate(([g, c]) => { profile.gems = g; profile.cash = c; profile.paid = []; profile.owe = {}; toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; }, [gems, cash]);
      const st = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem("billiard8v2")); return { g: profile.gems, c: profile.cash, av: profile.avatar, avs: profile.avs, cue: profile.cue, cues: profile.cues, owe: profile.owe || {}, sAvs: s.avs, sG: s.gems }; });
      const refund = async g => { await p.evaluate(g => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; Net.applyGrant({ kind: "refund", ...g }); }, g); await sleep(300); };
      const AV = await p.evaluate(() => AV_SHOP().find(i => !profile.avs.includes(i) && avPrice(i).v > 0));
      const buyAv = (cur, price) => p.evaluate(async ([i, c, pr]) => { await buyAvatar(i, c, pr); }, [AV, cur, price]);
      await fresh(1000, 0); await buyAv("gems", 650); let s = await st(); ok(s.g === 350 && s.avs.includes(AV) && s.av === AV, "(1 000 💎, an avatar for 650: it is worn)", s);
      await refund({ take: 1000 }); s = await st();
      ok(s.g === 0 && !s.avs.includes(AV) && s.av !== AV && !s.sAvs.includes(AV) && !s.owe.gems && /taken back too/i.test(await toasts(p)), "the 1 000 refunded: the 350 left AND the avatar go back, saved, the player is told", [s, await toasts(p)]);
      await fresh(1000, 0); await buyAv("gems", 650); await refund({ take: 250 }); s = await st();
      ok(s.g === 100 && s.avs.includes(AV), "enough 💎 left for the refund: the avatar stays", s);
      await p.evaluate(i => { profile.avs = profile.avs.filter(x => x !== i); }, AV);
      await fresh(650, 0); await buyAv("gems", 650); await refund({ take: 100 }); s = await st();
      ok(s.g === 550 && !s.avs.includes(AV) && !s.owe.gems, "only 100 missing: the avatar goes back and what it cost above that returns (550 💎)", s);
      await fresh(500, 0); await p.evaluate(() => paidSpend("gems", 200)); await sleep(100); await refund({ take: 500 }); s = await st();
      ok(s.g === 0 && s.owe.gems === 200 && /next purchase/i.test(await toasts(p)), "spent on something that cannot be taken back: 200 💎 are owed, never a negative balance", [s, await toasts(p)]);
      await p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; Net.applyGrant({ kind: "purchase", gems: 500, dm: 1, from: "500 Diamonds" }); }); await sleep(400); s = await st();
      ok(s.g === 300 && !s.owe.gems && /taken for the refunded purchase/i.test(await toasts(p)), "the next pack pays the debt off first (500 → 300 💎) and says so", [s, await toasts(p)]);
      await fresh(700, 0); await buyAv("gems", 300); await p.evaluate(() => paidSpend("gems", 400)); await sleep(100); await refund({ take: 400 }); s = await st();
      ok(s.avs.includes(AV) && s.owe.gems === 400, "the newest spending answers for the refund: an earlier avatar is not touched", s);
      await p.evaluate(i => { profile.avs = profile.avs.filter(x => x !== i); }, AV);
      await fresh(0, 400); await buyAv("cash", 400); await refund({ take: 0, takeCash: 400 }); s = await st();
      ok(s.c === 0 && !s.avs.includes(AV) && !s.owe.cash, "the same for 💵: the avatar bought with a refunded 💵 pack goes back", s);
      await fresh(1000, 0); const cueId = await p.evaluate(() => { const c = CUES.find(x => !profile.cues.includes(x.id)); paidSpend("gems", 500); profile.cues.push(c.id); profile.cue = c.id; save(); return c.id; }); await sleep(100); await refund({ take: 1000 }); s = await st();
      ok(!s.cues.includes(cueId) && s.cue === "start", "a cue goes back and the starting cue takes its place", [cueId, s.cue]);
      await fresh(300, 0); const pc = await p.evaluate(() => { const c = CUES.find(x => x.pieces > 1 && !profile.cues.includes(x.id) && !(profile.pieces || {})[x.id]); paidSpend("gems", 300); addCuePiece(c); return c.id; }); await sleep(100); await refund({ take: 300 });
      ok(await p.evaluate(id => !(profile.pieces || {})[id], pc), "a cue piece from a box goes back", pc);
      await fresh(300, 0); await p.evaluate(() => { profile.eliteUntil = 0; paidSpend("gems", 300); grantElite(30); }); await sleep(100); await refund({ take: 300 });
      ok(await p.evaluate(() => !isElite()), "Elite membership bought with them ends", await p.evaluate(() => profile.eliteUntil));
      // 💎 changed into 💵, the 💵 spent on an avatar: the refund reaches the avatar too
      await fresh(1000, 0); await p.evaluate(() => { paidSpend("gems", 1000); profile.cash += 400; save(); }); await sleep(100); await buyAv("cash", 400); await refund({ take: 1000 }); s = await st();
      ok(s.g === 0 && s.c === 0 && !s.avs.includes(AV) && !s.owe.gems && !s.owe.cash, "💎 → 💵 → avatar: the refund takes the avatar back, nothing is left over or owed", s);
      // the premium pass: what it was claimed for goes back with it
      await fresh(500, 0); const ps = await p.evaluate(() => { profile.pass = { season: 7, pts: 9999, prem: false, got: { "1f": 1 }, ms: [] }; const c = CUES.find(x => !profile.cues.includes(x.id)); paidSpend("gems", 500); profile.pass.prem = true; save(); return c.id; });
      await sleep(100); await p.evaluate(id => { profile.pass.got["1p"] = 1; paidAlso("pass:7", () => profile.cues.push(id)); }, ps); await refund({ take: 500 });
      ok(await p.evaluate(id => !profile.cues.includes(id) && !profile.pass.prem && !profile.pass.got["1p"] && profile.pass.got["1f"] === 1, ps), "the premium pass goes back with what its premium rewards gave; the free ones stay", await p.evaluate(() => profile.pass));
      // a box's timer skipped with 💎: the box was won, its prizes stay; the 💎 price is owed
      await fresh(5, 0); const bx = await p.evaluate(() => { const c0 = profile.coins; profile.gems -= 5; paidNote("gems", 5, paidOwned()); addCoins(3000); return c0; }); await refund({ take: 5 });
      ok(await p.evaluate(c => profile.coins === c + 3000 && profile.owe.gems === 5, bx), "a skipped box timer: the coins of the box stay, 5 💎 are owed", await p.evaluate(() => [profile.coins, profile.owe]));
      await p.evaluate(k => { Object.assign(profile, JSON.parse(k)); profile.paid = []; profile.owe = {}; profile.eliteUntil = 0; save(); updateNav(); }, keep); }
    // ---- 4b2) the table coins (Dec 22): the wallet window sells tc_2k / tc_4k / tc_10k through Google Play, with Google's prices; the coins are there at once; until Play Console has the products there is only the video
    { const pack = () => p.evaluate(() => [...document.querySelectorAll('#tcW [data-tcw="buy"]')].map(x => ({ sku: x.dataset.sku, t: x.innerText.replace(/\s+/g, " ").trim(), dis: x.disabled })));
      await p.evaluate(() => { for (const k of PLAY_TC) delete playPrice[k]; tcWallet(); }); await sleep(900);
      ok(await p.evaluate(() => !tcCanBuy() && !!document.getElementById("tcW")) && (await pack()).length === 0, "Google has no price for the coin packs yet: the wallet shows no packs", await pack());
      await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); playPriceAt = 0; tcWallet(); }); await p.waitForFunction(() => document.querySelectorAll('#tcW [data-tcw="buy"]').length === 3, null, { timeout: 8000 }).catch(() => {});
      const pk = await pack(), w0 = await p.evaluate(() => TCX.n);
      ok(pk.map(x => x.sku).join() === "tc_2k,tc_4k,tc_10k" && pk.every(x => /€/.test(x.t) && !/\$/.test(x.t) && !x.dis) && /2 000 🎲/.test(pk[0].t), "the wallet shows the three packs with Google's own prices", pk);
      const n0 = await p.evaluate(() => window.__np.purchase.length), g0 = await gems(p);
      await p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; document.querySelector('#tcW [data-sku="tc_2k"]').click(); }); await p.waitForFunction(n => TCX.n >= n + 2000, w0, { timeout: 15000 }).catch(() => {}); await sleep(500);
      const rec = [...fake.orders.values()].find(r => r.productId === "tc_2k"), aft = await p.evaluate(() => ({ n: TCX.n, left: TCX.buy.left, c: window.__np.purchase.length }));
      ok(aft.n === w0 + 2000 && aft.c === n0 + 1 && rec && rec.consumed === true && aft.left === 8000 && await gems(p) === g0 && /\+2.000/.test(await toasts(p)), "tc_2k: 2 000 table coins at once (consumed, no 💎 moved), the player is told '+2 000'", { aft, w0, rec, t: await toasts(p) });
      ok((await pack()).find(x => x.sku === "tc_10k").dis && !(await pack()).find(x => x.sku === "tc_4k").dis, "8 000 may still be bought today: the 10 000 pack is off, the 4 000 one is on", await pack());
      // (the owner, Dec 23, with a picture of this window: "the payment part flickers while it stands still": after a purchase the wallet is read every 3 s for a minute and the window was made again each time)
      const L0 = await p.evaluate(() => LANG), calm = await p.evaluate(async () => { LANG = "ru"; const o = { ...playPrice }; playPrice.tc_2k = "12\u00a0070,00\u00a0so\u02bbm"; playPrice.tc_4k = "24\u00a0140,00\u00a0so\u02bbm"; playPrice.tc_10k = "60\u00a0340,00\u00a0so\u02bbm"; tcWalletPaint(); await new Promise(r => setTimeout(r, 900));
        const el = document.getElementById("tcW"), shape = () => el.offsetHeight + " " + [...el.querySelectorAll(".tcw-pk .btn")].map(b => [b.offsetWidth, b.offsetHeight, getComputedStyle(b.firstElementChild).fontSize].join("/")).join(" "), seen = new Set(); let made = 0, asked = 0; const mo = new MutationObserver(l => { for (const m of l) made += m.addedNodes.length; }); mo.observe(el, { childList: true, subtree: true });
        const a0 = Net.api; Net.api = function (u, ...a) { if (u === "/api/tc") asked++; return a0.call(this, u, ...a); }; const t0 = performance.now(); while (performance.now() - t0 < 6600) { seen.add(shape()); await new Promise(requestAnimationFrame); } mo.disconnect(); Net.api = a0;
        const B = [...el.querySelectorAll(".tcw-pk .btn")], one = B.every(b => { const r = document.createRange(); r.selectNodeContents(b.firstElementChild); return r.getClientRects().length > 0 && r.getBoundingClientRect().height < 26 && b.firstElementChild.scrollWidth <= b.clientWidth; }), box = el.closest(".panel").getBoundingClientRect(), out = B.some(b => { const r = b.getBoundingClientRect(); return r.left < box.left || r.right > box.right; });
        const v = el.querySelector('[data-tcw="buy"][data-sku="tc_4k"]'), big = el.querySelector('[data-sku="tc_10k"]'); v.disabled = true; big.disabled = false; tcWalletPaint(); const back = [v.disabled, big.disabled]; Object.assign(playPrice, o); return { made, asked, shapes: [...seen], one, out, back, same: new Set(B.map(b => b.offsetHeight + "/" + b.offsetWidth)).size }; });
      ok(calm.asked >= 1 && calm.made === 0 && calm.shapes.length === 1, "after a purchase the wallet is read again and again: not one thing in its window moves", calm);
      ok(calm.one && !calm.out && calm.same === 1, "the three packs: the same size, each price in one line, inside the window", calm); ok(calm.back[0] === false && calm.back[1] === true, "a key that was held during a purchase works again, a pack over the day's limit stays off", calm.back);
      await p.evaluate(l => { LANG = l; tcWalletPaint(); }, L0);
      const c1 = await p.evaluate(async () => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; await playBuy("tc_10k"); return window.__np.purchase.length; }); await sleep(300);
      ok(c1 === aft.c && /8.000/.test(await toasts(p)), "over the daily limit the Google window does not even open (nobody is charged)", await toasts(p));
      await p.evaluate(() => document.getElementById("modal").classList.remove("on")); }
    // ---- 4c) "Ad-Free Forever" (adfree): bought ONCE through Google Play, acknowledged by the server, never consumed (the player keeps it); no more ads for this player
    await money(p);
    const af = await p.evaluate(() => { const b = document.querySelector('#shopBody [data-sku="adfree"]'), c = b && b.closest(".card"); return b ? { price: b.textContent.trim(), txt: c.innerText, first: document.getElementById("shopBody").firstElementChild === c } : null; });
    ok(af && af.price === "€6,49" && /Ad-Free Forever/.test(af.txt) && /Pay once/.test(af.txt) && af.first, "the app's Money page shows 'Ad-Free Forever' on top, with Google's own price", af);
    const gAf = await gems(p), cashAf = await p.evaluate(() => profile.cash | 0), consAf = (await p.evaluate(() => window.__np.consume.length)), fConsAf = fake.st.consume;
    await p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; window.__vcalls = 0; const o = Net.api; Net.api = function (u, ...a) { if (u === "/api/play/verify") window.__vcalls++; return o.call(this, u, ...a); }; document.querySelector('#shopBody [data-sku="adfree"]').click(); });
    await p.waitForFunction(() => profile.adfree === 1, null, { timeout: 15000 }).catch(() => {}); await sleep(1200);
    const afRec = [...fake.orders.entries()].find(([t, r]) => r.productId === "adfree"), afCalls = await p.evaluate(() => window.__np);
    const afBuy = afCalls.purchase.find(x => x.productIdentifier === "adfree");
    ok(await p.evaluate(() => profile.adfree) === 1, "after the purchase the player is ad-free (profile.adfree)", await p.evaluate(() => profile.adfree));
    ok(afBuy && afBuy.productType === "inapp" && afBuy.appAccountToken === tag(acct.id) && afBuy.autoAcknowledgePurchases === false, "the Google window is opened for adfree with the account tag, no auto-acknowledge", afBuy);
    ok(afRec && afRec[1].acked === true && afRec[1].consumed === false && afCalls.consume.length === consAf && fake.st.consume === fConsAf, "the adfree purchase is ACKNOWLEDGED by the server and consumed by nobody (Google keeps listing it as owned)", { rec: afRec && afRec[1], st: fake.st });
    ok(await gems(p) === gAf && (await p.evaluate(() => profile.cash | 0)) === cashAf, "it gives no 💎 / 💵", [await gems(p), gAf]);
    ok(/Ad-Free Forever/.test(await toasts(p)) && /Thanks for your purchase/i.test(await toasts(p)), "the player is told 'Ad-Free Forever · Thanks for your purchase'", await toasts(p));
    ok(await p.evaluate(() => !document.querySelector('[data-sku="adfree"]')), "the ad-free card is gone from the page");
    await money(p); ok(await p.evaluate(() => !document.querySelector('#shopBody [data-sku="adfree"]')), "...and stays gone when the Money page is opened again");
    const vc1 = await p.evaluate(() => window.__vcalls); await p.evaluate(() => playRestore(true)); await sleep(1500);
    ok((await p.evaluate(() => window.__vcalls)) === vc1 && await p.evaluate(() => profile.adfree) === 1, "a restore does not send the owned, acknowledged adfree to the server again (no server call on every resume)", [vc1, await p.evaluate(() => window.__vcalls)]);
    await p.evaluate(() => { profile.adfree = 0; save(); }); await p.evaluate(() => playRestore(true)); await sleep(2000);   // the flag got lost (another device's profile, a reset): Google still lists it as owned
    ok(await p.evaluate(() => profile.adfree) === 1 && (await p.evaluate(() => window.__vcalls)) === vc1 + 1, "the flag lost on this phone: the restore asks the server once and the player is ad-free again", [await p.evaluate(() => profile.adfree), await p.evaluate(() => window.__vcalls)]);
    await p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; Net.applyGrant({ kind: "refund", take: 0, unad: 1, from: "Ad-Free Forever" }); });
    ok(await p.evaluate(() => profile.adfree) === 0 && await gems(p) === gAf && /ads are back/i.test(await toasts(p)), "Google refunded the ad-free: the 'unad' refund grant turns the ads back on (no 💎 taken) and says so", [await p.evaluate(() => profile.adfree), await toasts(p)]);
    // a server that does not list adfree yet (deployed before this change): the Google window is not opened for it
    await money(p); await p.evaluate(() => { profile.adfree = 0; toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; const o = Net.api; window.__np.purchase.length = 0; Net.api = async function (u, ...a) { const r = await o.call(this, u, ...a); return u === "/api/play/status" ? { ...r, skus: r.skus.filter(k => k !== "adfree") } : r; }; document.querySelector('#shopBody [data-sku="adfree"]').click(); }); await sleep(1500);
    ok((await p.evaluate(() => window.__np.purchase.length)) === 0 && /not enabled yet/i.test(await toasts(p)) && await p.evaluate(() => profile.adfree) === 0, "a server that cannot verify adfree yet: the Google window is NOT opened for it (nobody is charged)", await toasts(p));
    // ---- 5) no dead 'watch ads' button on a premium row in the app
    await p.evaluate(() => go("shop")); await sleep(600); await p.evaluate(() => { cueCat = "premium"; buildShop("cues"); }); await sleep(900);
    const rowBtns = await p.evaluate(() => { const r = [...document.querySelectorAll("#shopBody .cuerow")].find(e => e.querySelector('[data-p="gems"]')); return r ? { gems: !!r.querySelector('[data-p="gems"]'), usd: !!r.querySelector('[data-p="usd"]'), ads: /📺/.test(r.innerText) } : null; });
    ok(rowBtns && rowBtns.gems && !rowBtns.usd && !rowBtns.ads, "a premium cue row in the app has the 💎 button and no dead 'watch ads' / card button", rowBtns);
    await p.context().close();
    // ---- 6) a purchase left over from an earlier session is delivered at start
    const old = await reg(P, "Olga"), oldTok = T();
    fake.order(oldTok, "gems_500", { account: tag(old.id), leftover: true });   // owned on the phone, never delivered
    p = await phone(P, { acct: old, save: { name: "Olga" } });
    await p.waitForFunction(() => (profile.gems | 0) >= 500, null, { timeout: 25000 }).catch(() => {});
    ok(await gems(p) === 500 && fake.orders.get(oldTok).consumed === true, "a paid purchase that was never delivered (the app was closed during it) is delivered by itself a few seconds after the app starts", { g: await gems(p) });
    await p.context().close();
    // ---- 7) a server that cannot verify never opens the Google window
    p = await phone(P2);
    ok(await p.evaluate(() => playOn()), "(the app with the plugin, server without the Google key)");
    await money(p); await p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; document.querySelector('#shopBody [data-sku="gems_100"]').click(); }); await sleep(1800);
    ok((await p.evaluate(() => window.__np.purchase.length)) === 0 && /not enabled yet/i.test(await toasts(p)) && await gems(p) === 0, "the server cannot verify: the Google window is NOT opened (nobody is charged), the player is told", await toasts(p));
    await p.context().close();
    // ---- 8) an app without the plugin / a phone without Google Play: as before
    for (const [label, o] of [["no plugin in the app", { plugin: false }], ["Google Play billing not supported on this phone", { billing: false }]]) {
      p = await phone(P, o); await sleep(800);
      ok(!(await p.evaluate(() => playOn())), label + ": Google Play Billing is off");
      await p.evaluate(() => { go("home"); gemShort(); }); await sleep(700);
      ok(await p.evaluate(() => /not open in this app yet/i.test(document.getElementById("modal").innerText) && !document.querySelector("#modal .dsc")), label + ": 'Not enough diamonds' says buying is not open yet (no packs that do nothing)");
      await money(p); ok(await p.evaluate(() => document.querySelectorAll("#shopBody .dsc").length === 0 && document.querySelectorAll("#shopBody .xcard").length === 10 && document.querySelectorAll("#shopBody .packcol").length === 0), label + ": the Money page has only the exchange");
      await p.context().close();
    }
    // ---- 9) the texts are translated
    p = await phone(P, { lang: "ru-RU", save: { lang: "ru" } }); await sleep(500);
    const ru = await p.evaluate(() => { LANG = "ru"; return [T("To'lov kutilmoqda"), T("Xarid bo'lmadi"), T("Bu xarid boshqa hisobga tegishli"), T("To'lov Google Play orqali. Olmos hisobingizga avtomatik tushadi.")].join(" | "); });
    ok(/Платёж ожидается/.test(ru) && /Покупка не удалась/.test(ru) && /другому аккаунту/.test(ru) && /Google Play/.test(ru), "the new texts are translated (ru)", ru);
    const tr = await p.evaluate(() => { LANG = "tr"; return [T("To'lov kutilmoqda"), T("Xarid bo'lmadi")].join(" | "); });
    ok(/Ödeme bekleniyor/.test(tr) && /Satın alma başarısız/.test(tr), "...and tr", tr);
    const afT = await p.evaluate(() => ["ru", "tr", "de", "ja", "th"].map(l => { LANG = l; return [T("Reklamasiz — abadiy"), T("Bir marta to'lang: o'yinlar orasida reklama chiqmaydi, video mukofotlar videosiz beriladi"), T("Google Play pulni qaytardi, reklamalar yana chiqadi"), T("Google Play to'lovni tasdiqlagach reklamalar o'chadi"), T("Reklamalar birozdan keyin o'chadi. O'chmasa, ilovani qayta oching.")]; }));
    const afUz = ["Reklamasiz — abadiy", "Bir marta to'lang: o'yinlar orasida reklama chiqmaydi, video mukofotlar videosiz beriladi", "Google Play pulni qaytardi, reklamalar yana chiqadi", "Google Play to'lovni tasdiqlagach reklamalar o'chadi", "Reklamalar birozdan keyin o'chadi. O'chmasa, ilovani qayta oching."];
    ok(afT.every(a => a.every((t, i) => t && t !== afUz[i])) && /Один платёж/.test(afT[0][1]) && /Werbung/.test(afT[2][2]) && /広告/.test(afT[3][0]), "the ad-free texts are translated (ru, tr, de, ja, th)", afT);
    await p.context().close();
    ok(errs.length === 0, "no page errors", errs);
  } finally { srv.kill(); srv2.kill(); fake.close(); await b.close(); for (const d of [tmp, tmp2]) try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
