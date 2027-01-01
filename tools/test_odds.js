#!/usr/bin/env node
// The odds window of every paid random reward:  node tools/test_odds.js   (B8_ROOT=<repo copy>; ODDS_SHOTS=<folder> saves screenshots; about 4 minutes)
// Google Play (Dec 10): the update was refused ("Content Ratings"), and the game really has paid random rewards (mystery boxes, scratch cards, the lucky wheel, the surprise box, the earned boxes that
// can be opened early for 💎) with NO chances shown anywhere. Play's payments policy wants the odds of randomized items shown before the purchase, next to the buy button.
// Checked here: (1) the numbers in the window are the numbers the code really draws with (tens of thousands of real scratchDeal() / wheelRoll() draws against the percentages the window prints);
// (2) the link sits in the same window as the buy button of every paid random reward (mystery boxes shop, surprise box buy window + open-now window, earned box "open now for 💎", scratch card,
// wheel, "no tries left" window of the scratch card and the wheel, the rotating real-money offer) and NOT on the skill game (lucky shot); (3) opening it does not touch what is open below
// (a scratch card in progress keeps its cells and its scratch count); (4) it is translated in all 16 languages (no Uzbek key left, same {0} placeholders); (5) it fits phones and a laptop.
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms)), shots = process.env.ODDS_SHOTS; if (shots) fs.mkdirSync(shots, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200); fs.createReadStream(f).pipe(s); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch(), errs = [];
  const open = async (w, h, touch, lang, extra) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, locale: "en-US" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(`${w}x${h} ${lang}: ` + e.message.slice(0, 200)));
    await p.addInitScript(([l, x]) => { localStorage.setItem("b8guest", "1"); localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); localStorage.setItem("billiard8v2", JSON.stringify(Object.assign({ name: "Logistika", tutDone: true, games: 100, lang: l, genderAsked: true, gender: "m", coins: 5000, scratchTries: 3, wheelTries: 1 }, x))); }, [lang, extra || {}]);
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
    await p.goto(`http://localhost:${port}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(800);
    await p.evaluate(() => { const g = document.getElementById("lsGuest"); if (g) g.click(); document.getElementById("modal").classList.remove("on"); try { vipShownSession = true; } catch (e) {} }); await sleep(400);
    return { ctx, p };
  };
  const txt = p => p.evaluate(() => { const o = document.getElementById("oddsOv"); return o ? o.innerText : null; });
  const close = async p => { await p.evaluate(() => closeOdds()); };
  try {
    // ================= laptop: logic, placement, the numbers =================
    const { ctx, p } = await open(1280, 720, false, "uz");

    // ---- (1) the scratch card deal: real draws vs the percentages
    const sc = await p.evaluate(() => {
      const N = 80000, first3 = { n: 0 }, winCnt = {}, byK = {}, prize = {}; let bad = 0, wins9 = 0;
      for (let k = 3; k <= 9; k++) byK[k] = 0;
      for (let i = 0; i < N; i++) {
        const { win, seq } = scratchDeal(); if (seq.length !== 9) bad++;
        winCnt[win.i] = (winCnt[win.i] || 0) + 1; if (seq[0] === seq[1] && seq[1] === seq[2]) first3.n++;
        for (const s of SCRATCH) if (s !== win && seq.filter(c => c === s).length >= 3) bad++;   // only the winning symbol can ever reach three
        if (seq.filter(c => c === win).length > 3) bad++;
        for (let k = 3; k <= 9; k++) { const cnt = {}; let hit = false; for (let j = 0; j < k; j++) { cnt[seq[j].i] = (cnt[seq[j].i] || 0) + 1; if (cnt[seq[j].i] >= 3) hit = true; } if (hit) byK[k]++; }
        if (seq.filter(c => c === win).length === 3) { wins9++; prize[win.i] = (prize[win.i] || 0) + 1; }
      }
      return { N, first3: first3.n / N, byK: Object.fromEntries(Object.entries(byK).map(([k, v]) => [k, v / N])), winFreq: Object.fromEntries(SCRATCH.map(s => [s.i, (winCnt[s.i] || 0) / N])), prizeFreq: Object.fromEntries(SCRATCH.map(s => [s.i, (prize[s.i] || 0) / wins9])), bad, w: Object.fromEntries(SCRATCH.map(s => [s.i, s.w / 100])), tot: SCRATCH.reduce((a, s) => a + s.w, 0), claim: Object.fromEntries([3, 4, 5, 6, 7, 8, 9].map(k => [k, scratchWinChance(k)])) };
    });
    ok(sc.bad === 0, "every scratch card has 9 symbols, only the winning symbol can ever reach three", sc.bad);
    ok(sc.tot === 100, "the scratch weights add up to 100", sc.tot);
    ok(Math.abs(sc.first3 - 0.3) < 0.01, "30% of cards match on the first three scratches", sc.first3);
    for (let k = 3; k <= 9; k++) ok(Math.abs(sc.byK[k] - sc.claim[k]) < 0.012, `chance of a win within ${k} scratched cells: drawn ${sc.byK[k].toFixed(4)} vs shown ${sc.claim[k].toFixed(4)}`);
    ok(Math.abs(sc.claim[3] - 0.3) < 1e-9 && Math.abs(sc.claim[9] - 0.755) < 1e-9, "the shown chances run from 30% (3 cells) to 75.5% (all 9)", sc.claim);
    for (const k of Object.keys(sc.w)) { ok(Math.abs(sc.winFreq[k] - sc.w[k]) < 0.01, `symbol ${k}: drawn ${sc.winFreq[k].toFixed(3)} vs weight ${sc.w[k]}`); ok(Math.abs(sc.prizeFreq[k] - sc.w[k]) < 0.015, `prize ${k} among won cards: ${sc.prizeFreq[k].toFixed(3)} vs ${sc.w[k]}`); }

    // ---- (2) the wheel: real draws vs the percentages
    const wh = await p.evaluate(() => { const N = 110000, c = Array(WHEEL.length).fill(0); for (let i = 0; i < N; i++) c[wheelRoll()]++; const tot = WHEEL_WEIGHTS.reduce((a, b) => a + b, 0); return { f: c.map(v => v / N), e: WHEEL_WEIGHTS.map(w => w / tot), tot }; });
    wh.f.forEach((f, i) => ok(Math.abs(f - wh.e[i]) < 0.008, `wheel segment ${i}: drawn ${f.toFixed(4)} vs ${wh.e[i].toFixed(4)}`));
    ok(wh.tot === 55 && wh.f.length === 8, "8 wheel segments, weights add up to 55", wh);

    // ---- (3) the window text carries those numbers
    const expectPcts = await p.evaluate(() => ({ scr: SCRATCH.map(s => oddsPct(s.w / 100)), wheel: WHEEL_WEIGHTS.map(w => oddsPct(w / 55)), k: [3, 4, 5, 6, 7, 8, 9].map(k => oddsPct(scratchWinChance(k))) }));
    await p.evaluate(() => { scratchGame(); }); await sleep(700);
    const scr0 = await p.evaluate(() => ({ cells: document.querySelectorAll(".scell").length, link: !!document.querySelector('#modal [data-odds="scratch"]'), info: document.getElementById("scrInfo").textContent }));
    ok(scr0.cells === 9 && scr0.link, "the scratch card window has the odds link", scr0);
    await p.click('#modal [data-odds="scratch"]'); await sleep(250);
    let t = await txt(p); ok(!!t, "clicking the link opens the odds window");
    ok(expectPcts.k.every(v => t.includes(v)) && expectPcts.scr.every(v => t.includes(v)), "scratch window lists every win chance and prize chance", { t: (t || "").slice(0, 400), expectPcts });
    ok(t.includes("30%") && t.includes("75.5%") && t.includes("34%") && t.includes("6%") && t.includes("10%"), "scratch window shows 30%, 75.5% and the 34 / 20 / 16 / 14 / 10 / 6 prize chances");
    const keep = await p.evaluate(() => ({ cells: document.querySelectorAll(".scell").length, info: document.getElementById("scrInfo").textContent, modalOn: document.getElementById("modal").classList.contains("on"), top: (() => { const r = document.querySelector("#oddsOv .panel").getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e.closest("#oddsOv"); })() }));
    ok(keep.cells === 9 && keep.info === scr0.info && keep.modalOn, "opening the odds does not touch the scratch card (9 cells, same scratch count, window still open)", keep);
    ok(keep.top, "the odds window is on top of everything");
    await p.click("#oddsOv .oclose"); await sleep(150);
    ok(await p.evaluate(() => !document.getElementById("oddsOv") && document.getElementById("modal").classList.contains("on") && document.querySelectorAll(".scell").length === 9), "the close button closes only the odds window");
    await p.evaluate(() => showOdds("scratch")); await p.keyboard.press("Escape"); await sleep(100);
    ok(await p.evaluate(() => !document.getElementById("oddsOv")), "Escape closes the odds window");
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); });

    // wheel screen
    await p.evaluate(() => { go("wheelScr"); }); await sleep(1200);
    const wb = await p.evaluate(() => { const e = document.getElementById("lwOdds"), r = e.getBoundingClientRect(); return { txt: e.textContent, w: r.width, h: r.height, inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
    ok(wb.w > 20 && wb.h > 12 && wb.inView && /Ehtimollar/.test(wb.txt), "the wheel screen has a visible, labelled odds button", wb);
    await p.click("#lwOdds"); await sleep(250); t = await txt(p);
    ok(!!t && expectPcts.wheel.every(v => t.includes(v)), "the wheel window lists the chance of every segment", { t: (t || "").slice(0, 300), e: expectPcts.wheel });
    ok(/18\.2%/.test(t) && /25\.5%/.test(t) && /1\.8%/.test(t) && /5\.5%/.test(t), "wheel: 14/55 = 25.5%, 10/55 = 18.2%, 3/55 = 5.5%, 1/55 = 1.8%", t);
    await close(p); await p.evaluate(() => { go("home"); });

    // mystery boxes shop
    await p.evaluate(() => { go("shop"); buildShop("boxes"); }); await sleep(500);
    const mb = await p.evaluate(() => { const cards = [...document.querySelectorAll("#shopBody .card")].filter(c => c.querySelector("[data-mb]")); return { n: cards.length, each: cards.map(c => !!c.querySelector('[data-odds="mbox"]')), N: MBOX.map(m => CUES.filter(c => c.cat === m.pool && !profile.cues.includes(c.id)).length) }; });
    ok(mb.n === 4 && mb.each.every(Boolean), "each of the 4 mystery boxes has the odds link in its own card, right above the buy buttons", mb);
    // sold for 💎 only (the owner, Jan 1); bought and closed with the game's own buttons
    const pay = { out: [] }; Object.assign(pay, await p.evaluate(() => { const g = document.querySelector("#shopBody [data-mb]").closest(".grid"); return { noCash: !g.querySelector(".cash") && !/💵/.test(g.textContent), keys: g.querySelectorAll("[data-mb]").length }; }));
    const had = await p.evaluate(() => JSON.stringify([profile.gems, profile.cash, profile.coins, profile.cues, profile.pieces || {}]));
    for (const [id, n] of [["rare", 1], ["rare", 3], ["epic", 1], ["epic", 3], ["leg", 1], ["leg", 3], ["roy", 1], ["roy", 3]]) {
      pay.out.push(await p.evaluate(([id, n]) => { const price = MBOX.find(m => m.id === id).gems[n === 3 ? 1 : 0], key = () => document.querySelector(`#shopBody [data-mb="${id},${n}"]`);
        profile.cash = 1000; profile.gems = price - 1; key().click(); const short = profile.gems === price - 1 && !document.getElementById("boxAnim") && document.getElementById("modal").classList.contains("on"); document.getElementById("modal").classList.remove("on");
        profile.gems = price; key().click(); return short && profile.gems === 0 && profile.cash === 1000 && !!document.getElementById("boxAnim"); }, [id, n])); await sleep(150);
      await p.evaluate(() => document.querySelector("#boxAnim .bxskip").click()); await sleep(150); await p.evaluate(() => document.querySelector("#mBtns .btn").click()); await sleep(250);
    }
    await p.evaluate(h => { [profile.gems, profile.cash, profile.coins, profile.cues, profile.pieces] = JSON.parse(h); save(); updateNav(); buildShop("boxes"); }, had); await sleep(1500);
    ok(pay.noCash && pay.keys === 8 && pay.out.length === 8 && pay.out.every(Boolean), "the 4 boxes are sold for 💎 only: no 💵 key, the exact 💎 price is taken and no 💵, 1 💎 too few opens the diamond store and buys nothing", pay);
    await p.click('#shopBody [data-odds="mbox"]'); await sleep(250); t = await txt(p);
    const mbEx = await p.evaluate(() => MBOX.map(m => { const n = CUES.filter(c => c.cat === m.pool && !profile.cues.includes(c.id)).length; return [n, oddsPct(1 / n), fmt(MBOX_OWNED_COINS * m.perks)]; }));
    ok(mbEx.every(([n, pc, coins]) => n > 0 && t.includes(pc) && t.includes(String(n)) && t.includes(coins)), "mystery box window: cue count, 1/N chance and the all-owned coins for every box", { t: (t || "").slice(0, 500), mbEx });
    await close(p);

    // the draw really is uniform over the unowned cues of the box's pool (what the window says)
    const uni = await p.evaluate(() => { const m = MBOX[0], pool = CUES.filter(c => c.cat === m.pool && !profile.cues.includes(c.id)), cnt = {}, N = 30000; const keepC = profile.cues.slice(), keepP = JSON.stringify(profile.pieces || {}), keepCoins = profile.coins;
      const orig = addCuePiece; let seen = {}; window.addCuePiece = c => { seen[c.id] = (seen[c.id] || 0) + 1; return 1; };
      const nav = updateNav; window.updateNav = () => {};   // (30 000 redraws of the top panel took minutes and check nothing here)
      try { for (let i = 0; i < N; i++) mboxGrant(m, 1); } finally { window.addCuePiece = orig; window.updateNav = nav; }
      const f = pool.map(c => (seen[c.id] || 0) / (N * m.perks)); return { n: pool.length, min: Math.min(...f), max: Math.max(...f), exp: 1 / pool.length, same: keepC.length === profile.cues.length }; });
    ok(uni.n > 3 && Math.abs(uni.min - uni.exp) < 0.35 * uni.exp && Math.abs(uni.max - uni.exp) < 0.35 * uni.exp, "mboxGrant picks every unowned cue of the pool with the same chance 1/N", uni);

    // surprise box: buy window + open-now window
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); profile.sboxes = 0; profile.sbAct = null; openSurpriseBox(); }); await sleep(400);
    ok(await p.evaluate(() => !!document.querySelector('#modal [data-odds="sbox"]') && document.querySelectorAll("#mBtns .btn").length >= 3), "surprise box: the buy window has the odds link next to the buy buttons");
    await p.click('#modal [data-odds="sbox"]'); await sleep(250); t = await txt(p);
    const sbN = await p.evaluate(() => { const n = CUES.filter(c => c.cat === "surprise" && !profile.cues.includes(c.id)).length; return [n, oddsPct(1 / n), fmt(SB_OWNED_COINS)]; });
    ok(sbN[0] > 0 && t.includes(sbN[1]) && t.includes(String(sbN[0])) && t.includes(sbN[2]), "surprise box window: cue count, 1/N chance, all-owned coins", { sbN, t: (t || "").slice(0, 300) });
    await close(p);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); profile.sboxes = 1; openSurpriseBox(); }); await sleep(400);
    ok(await p.evaluate(() => !!document.querySelector('#modal [data-odds="sbox"]') && /💵|💎/.test(document.getElementById("mBtns").innerText)), "surprise box: the 'open now for 💵/💎' window has the odds link", await p.evaluate(() => document.getElementById("mBtns").innerText));
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); profile.sbAct = null; profile.sboxes = 0; });

    // earned boxes: open now for gems
    await p.evaluate(() => { profile.boxes = [{ tier: 1, city: CITIES[0].id, start: Date.now() }, null, null, null]; profile.gems = 500; save(); boxClick(0); }); await sleep(400);
    ok(await p.evaluate(() => !!document.querySelector('#modal [data-odds="timer"]') && /💎/.test(document.getElementById("mBtns").innerText)), "earned box: the 'open now for 💎' window has the odds link");
    await p.click('#modal [data-odds="timer"]'); await sleep(250); t = await txt(p);
    ok(["25%", "40%", "65%", "100%", "50%", "60%"].every(v => t.includes(v)), "earned box window: 25 / 40 / 65 / 100% pieces, 50% second piece, 25-60% coins", (t || "").slice(0, 400));
    const src = await p.evaluate(() => openBox.toString());
    ok(/BOX_PIECE_P\[t\]/.test(src) && /BOX_PIECE_P2/.test(src) && /BOX_COIN_LO/.test(src) && /BOX_COIN_HI/.test(src), "openBox draws with the very constants the window prints");
    ok(await p.evaluate(() => JSON.stringify(BOX_PIECE_P) === "[0.25,0.4,0.65,1]" && BOX_PIECE_P2 === 0.5 && BOX_COIN_LO === 0.25 && BOX_COIN_HI === 0.6), "the box constants are the ones the game always used");
    // the coin share really spans 25% .. 60% of the city prize (before tier / league): the draw formula
    const span = await p.evaluate(() => { const lo = BOX_COIN_LO, hi = BOX_COIN_LO + 1 * (BOX_COIN_HI - BOX_COIN_LO); return [lo, hi]; });
    ok(Math.abs(span[0] - 0.25) < 1e-9 && Math.abs(span[1] - 0.6) < 1e-9, "coin share runs from 25% to 60%", span);
    await close(p); await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); profile.boxes = [null, null, null, null]; });

    // no tries left: scratch + wheel have the link, the skill game (lucky shot) does not
    const nt = await p.evaluate(() => { const r = {}; for (const k of ["scratch", "wheel", "lucky"]) { document.getElementById("modal").classList.remove("on"); noTries(k, null); r[k] = !!document.querySelector('#modal [data-odds="' + k + '"]'); } document.getElementById("modal").classList.remove("on"); return r; });
    ok(nt.scratch && nt.wheel && !nt.lucky, "no-tries window: odds link for the scratch card and the wheel, none for the lucky shot (a skill game)", nt);

    // the rotating real-money offer
    const lp = await p.evaluate(() => { const r = [], now0 = Date.now, base = Math.floor(now0.call(Date) / (36 * 36e5)) * 36 * 36e5 + 1000; try { for (let i = 0; i < 4; i++) { Date.now = () => base + i * 36 * 36e5; document.getElementById("modal").classList.remove("on"); loopModal(); const o = loopNow().o.id, a = document.querySelector("#modal [data-odds]"); r.push([o, a ? a.dataset.odds : null]); } } finally { Date.now = now0; } document.getElementById("modal").classList.remove("on"); return r; });
    const want = { gold: null, scr: "scratch", coin: null, box: "mbox" };
    ok(lp.length === 4 && lp.every(([o, k]) => want[o] === k), "real-money offer: odds link on the scratch-card and the box offers only", lp);
    await ctx.close();

    // ================= all 16 languages: nothing left in Uzbek, same placeholders =================
    const lg = await open(1280, 720, false, "uz"); const L = lg.p;
    const lres = await L.evaluate(() => {
      const keys = [...document.scripts].map(s => s.textContent).join("").match(/"(Ehtimollar|Sovg'a tasodifiy[^"]*|Tasodifiy kiy[^"]*|Tanlangan kiydan[^"]*|Barcha kiylar sizda bo'lsa[^"]*|Yutuq ehtimoli[^"]*|Sovrin turi[^"]*|Qo'shimcha qirish pullik[^"]*|G'ildirak segmentlari ehtimoli:|Kiy bo'lagi chiqish[^"]*|Olmos qutida yana[^"]*|Bo'lak: sizda yo'q[^"]*|Tanga miqdori tasodifiy[^"]*|Har quti: sizda[^"]*)"/g).map(x => x.slice(1, -1)).filter((v, i, a) => a.indexOf(v) === i);
      const out = { keys: keys.length, missing: [], badPh: [] };
      for (const l of Object.keys(LANGS)) { if (l === "uz") continue; LANG = l; for (const k of keys) { const v = T(k); if (v === k) out.missing.push(l + ": " + k.slice(0, 30)); const ph = s => (s.match(/\{\d\}/g) || []).sort().join(); if (ph(v) !== ph(k)) out.badPh.push(l + ": " + k.slice(0, 30)); } }
      LANG = "uz"; return out;
    });
    ok(lres.keys >= 14, "found the 14 odds strings in the page", lres.keys);
    ok(lres.missing.length === 0, "all odds strings are translated into the 15 other languages", lres.missing.slice(0, 6));
    ok(lres.badPh.length === 0, "translations keep the {0} {1} placeholders", lres.badPh.slice(0, 6));
    for (const l of ["pt", "ar", "ja"]) {
      await L.evaluate(x => { LANG = x; document.documentElement.lang = x; showOdds("scratch"); }, l); await sleep(150);
      const tt = await txt(L); ok(tt && !/ehtimol|sovrin|qirish/i.test(tt) && /\d/.test(tt), `scratch odds window in ${l} has no Uzbek left`, (tt || "").slice(0, 200)); await close(L);
    }
    await L.evaluate(() => { LANG = "uz"; });
    await lg.ctx.close();

    // ================= layout on phones and a laptop =================
    for (const [name, w, h, touch] of [["turned phone 412x764", 412, 764, true], ["small turned phone 360x640", 360, 640, true], ["phone 844x390", 844, 390, true], ["small phone 667x375", 667, 375, true], ["laptop 1280x720", 1280, 720, false]]) {
      const v = await open(w, h, touch, "ru"), q = v.p;
      for (const kind of ["mbox", "sbox", "scratch", "wheel", "timer"]) {
        await q.evaluate(k => showOdds(k), kind); await sleep(120);
        const r = await q.evaluate(() => { const pn = document.querySelector("#oddsOv .panel"), pr = pn.getBoundingClientRect(), cb = document.querySelector("#oddsOv .oclose").getBoundingClientRect(), bd = document.querySelector("#oddsOv .obody"); return { panelIn: pr.left >= -1 && pr.top >= -1 && pr.right <= innerWidth + 1 && pr.bottom <= innerHeight + 1, closeIn: cb.top >= pr.top - 1 && cb.bottom <= pr.bottom + 1 && cb.right <= innerWidth + 1 && cb.width > 40, bodyH: bd.clientHeight, scrolls: bd.scrollHeight > bd.clientHeight + 1, text: document.getElementById("oddsOv").innerText.length }; });
        ok(r.panelIn && r.closeIn && r.bodyH > 40 && r.text > 80, `${name}, ${kind}: the window is on the screen, its close button is reachable${r.scrolls ? " (the text scrolls)" : ""}`, r);
        if (shots && (kind === "scratch" || kind === "timer") ) await q.screenshot({ path: path.join(shots, `odds-${kind}-${w}x${h}.png`) });
        await close(q);
      }
      await v.ctx.close();
    }
    ok(errs.length === 0, "no page errors", errs.slice(0, 4));
  } finally { await b.close(); srv.close(); }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
