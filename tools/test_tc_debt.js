#!/usr/bin/env node
// The page's part of "Jan 1":  node tools/test_tc_debt.js [shots dir]   (~40 s; the real server + a fake Google + a fake Cloudflare + a browser with a fake Capacitor plugin)
//  - a refunded pack of table coins, 1 500 of its 2 000 already spent: the player is told what went and what is owed, the wallet window shows the debt; the next pack bought IN THE APP pays it off and the player is told so;
//  - voice: the relay's login is asked once and kept, a failed call makes the page ask for every relay the server knows.
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os"), crypto = require("crypto"), http = require("http");
const startFakePlay = require("../server/fake_play"), sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8661, GP = P + 1, CF = P + 2, OUT = process.argv[2] || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
const tag = id => crypto.createHash("sha256").update("rb8-play:" + id).digest("hex").slice(0, 32), pid = t => "gp_" + crypto.createHash("sha256").update(t).digest("hex").slice(0, 40), TOK = "oldtok" + "z".repeat(36);
(async () => {
  const fake = await startFakePlay(GP), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8td-")), file = path.join(tmp, "db.json");
  const cf = http.createServer((q, s) => { q.resume(); s.writeHead(201, { "Content-Type": "application/json" }); s.end(JSON.stringify({ iceServers: [{ urls: ["turn:turn.cloudflare.com:3478?transport=udp"], username: "u", credential: "c" }] })); }); await new Promise(r => cf.listen(CF, r));
  const env = { ...process.env, PORT: String(P), DATA_DIR: tmp, PLAY_API_BASE: `http://localhost:${GP}`, PLAY_OAUTH_URL: `http://localhost:${GP}/token`, PLAY_PACKAGE: fake.PKG, PLAY_SERVICE_ACCOUNT: fake.saJson, PLAY_VOID_MS: "700", PLAY_VOID_FIRST_MS: "300", TURN_API_BASE: `http://localhost:${CF}`, TURN_KEY_ID: "k", TURN_KEY_API_TOKEN: "t", TURN_URLS: "turn:relay.example:80", TURN_USER: "m", TURN_PASS: "m" };
  const run = async () => { const s = spawn("node", [path.join(ROOT, "server", "server.js")], { env, stdio: "ignore" }); for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://localhost:${P}/api/health`)).ok) break; } catch (e) {} await sleep(200); } return s; };
  let srv = await run(), b = null; const errs = [];
  try {
    const u = await (await fetch(`http://localhost:${P}/api/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Alex", avatar: 1 }) })).json();
    await fetch(`http://localhost:${P}/api/tc`, { headers: { Authorization: `Bearer ${u.id}:${u.token}` } }); await sleep(300); srv.kill("SIGTERM"); await new Promise(r => srv.once("exit", r));
    const db = JSON.parse(fs.readFileSync(file, "utf8")); db.users[u.id].tc = 500; db.purchases = db.purchases || {}; db.purchases[pid(TOK)] = { user: u.id, sku: "tc_2k", at: Date.now(), amount: 100, fin: "consumed" }; fs.writeFileSync(file, JSON.stringify(db));
    fake.order(TOK, "tc_2k", { account: tag(u.id), consumed: true }); srv = await run();
    b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: OUT ? 2 : 1, locale: "en-US", serviceWorkers: "block" }), p = await ctx.newPage(), ice = []; p.on("pageerror", e => errs.push(e.message.slice(0, 160))); p.on("request", r => { if (/\/api\/ice/.test(r.url())) ice.push(r.url().replace(/.*\/api/, "/api")); });
    let n = 0; await p.exposeFunction("__gpBuy", async opt => { const t = "newtok" + (++n) + "y".repeat(36), r = fake.order(t, opt.productIdentifier, { account: opt.appAccountToken || "" }); return { transactionId: t, productIdentifier: opt.productIdentifier, purchaseToken: t, orderId: r.orderId, isAcknowledged: false, purchaseState: "1", appAccountToken: opt.appAccountToken || null, productType: "inapp" }; });
    await p.addInitScript(a => {
      window.Capacitor = { isNativePlatform: () => true, Plugins: { Browser: { async open() {}, async close() {}, async addListener() { return { remove() {} }; } }, NativePurchases: { async isBillingSupported() { return { isBillingSupported: true }; }, async getProducts({ productIdentifiers }) { return { products: productIdentifiers.map(id => ({ identifier: id, priceString: "$1.00", price: 1 })) }; }, async purchaseProduct(o) { return await window.__gpBuy(o); }, async consumePurchase() {}, async getPurchases() { return { purchases: [] }; } } } };
      if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en", coins: 1000 })); localStorage.setItem("b8acct", JSON.stringify(a));
    }, { id: u.id, token: u.token, code: u.code });
    await p.route(`http://localhost:${P}/`, async route => { const r = await route.fetch(); await route.fulfill({ status: 200, headers: { "content-type": "text/html; charset=utf-8" }, body: (await r.text()).replace("const CARD_PAY = true,", "const CARD_PAY = false,") }); });
    await p.goto(`http://localhost:${P}/`, { waitUntil: "commit" }); await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 90000 }); await sleep(1500);
    const seen = [], look = async f => { for (let i = 0; i < 40; i++) { const t = await p.evaluate(() => document.getElementById("toasts").innerText); if (t && !seen.includes(t)) seen.push(t); if (seen.some(x => f.test(x))) return true; await sleep(150); } return false; }, all = () => seen.join(" | ");
    const wal = () => p.evaluate(() => ({ n: TCX.n, owe: TCX.owe | 0, txt: [...document.querySelectorAll(".tcw-need")].map(x => x.textContent.trim()) }));
    await p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; });
    // ---- the refund
    fake.voidOrder(TOK, 1); await sleep(1200); await p.evaluate(() => Net.sync()); const t1 = await look(/−500 🎲/), t2 = await look(/1.?500 🎲/);
    ok(t1 && /refunded the payment, the table coins were taken back/i.test(all()), "the player is told: 500 table coins went back, and why", all()); if (OUT) await p.screenshot({ path: path.join(OUT, "refund.png") });
    ok(t2 && /next purchase/i.test(all()), "...and that 1 500 more come off the next purchase", all());
    ok(!/💎|diamond/i.test(all()), "nothing is said about diamonds", all());
    await p.evaluate(() => tcWallet()); await sleep(900); let w = await wal(); ok(w.n === 0 && w.owe === 1500 && w.txt.length === 1 && /1.?500 🎲/.test(w.txt[0]), "the wallet window shows 0 coins and the debt of 1 500", w); if (OUT) await p.screenshot({ path: path.join(OUT, "wallet.png") });
    const fit = await p.evaluate(() => { const e = document.querySelector(".tcw-need"), r = e.getBoundingClientRect(), m = e.closest(".mcard,.modal,.tcw") || e.parentElement, q = m.getBoundingClientRect(); return { w: e.scrollWidth <= e.clientWidth + 1, in: r.left >= q.left - 1 && r.right <= q.right + 1 && r.bottom <= innerHeight }; }); ok(fit.w && fit.in, "the line fits in the window", fit);
    // ---- the next pack, bought in the app
    seen.length = 0; await p.evaluate(() => { toastQ.length = 0; document.getElementById("toasts").innerHTML = ""; playBuy("tc_2k"); }); const b1 = await look(/\+2.?000/), b2 = await look(/−1.?500 🎲/); await sleep(600); w = await wal();
    ok(b1 && b2 && /taken for the refunded purchase/i.test(all()) && !/debt/i.test(all()), "a pack bought in the app: +2 000, then 1 500 for the old debt, both are said", all()); ok(w.n === 500 && w.owe === 0 && !w.txt.length, "the wallet has 500 coins and no debt line any more", w); if (OUT) await p.screenshot({ path: path.join(OUT, "bought.png") });
    // ---- voice
    ice.length = 0; const k = s => s.map(x => /stun/.test([].concat(x.urls)[0]) ? "stun" : /cloudflare/.test([].concat(x.urls)[0]) ? "cf" : "metered").join(), v1 = k(await p.evaluate(async () => { await Voice.iceServers(); return await Voice.iceServers(); })), c1 = ice.length;
    const v2 = k(await p.evaluate(async () => { Voice.iceFail(); return await Voice.iceServers(); })); ok(v1 === "stun,cf" && c1 <= 1 && v2 === "stun,cf,metered" && /all=1/.test(ice.at(-1) || ""), "voice: Cloudflare's relay, asked once; after a failed call both relays", [v1, c1, v2, ice]);
    ok(!errs.length, "no page errors", errs); await ctx.close();
  } catch (e) { fail++; console.log("ERROR", e.stack); } finally { if (b) await b.close(); srv.kill("SIGKILL"); fake.close(); cf.close(); await sleep(200); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
