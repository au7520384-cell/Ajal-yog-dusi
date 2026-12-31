#!/usr/bin/env node
// Reminders on the phone (the Android app only), seen from the page: the real server + a browser with a fake plugin "LocalNotifications":  node tools/test_notify.js   (~2.5 min)
// The Java side is the official @capacitor/local-notifications 8.2.1 (android/package.json); the workflow proves it is in the app with our small icon and without an exact-alarm permission.
// Checks:
//  1) nfPlan (what should wait on the phone), on a fixed clock in Tashkent time: the daily reward today 19:00 / tomorrow 10:00, the streak line only while the streak would go on, the free wheel
//     24 h after the last free spin (moved out of the night, left out next to the daily one), the evening of a day whose reward is taken (19:00), come back after 2 and 5 days at 18:00; over 96 starting times x 4 profiles: never 22:00-09:00,
//     never in the past, no id twice; the switch off = nothing; every text in en, ru and the 13 other languages (not the Uzbek key)
//  2) outside the app (website, Telegram, Y8, Playgama): the plugin is never called, Settings has no "Notifications" row
//  3) the app, permission granted: at start ours are scheduled again and only the left-over ids cancelled, never a moment without them (our ids, our small icon, the colour, allowWhileIdle), again when the page is hidden, after the daily reward
//     (it moves to tomorrow) and after a free spin; the Settings switch off cancels and schedules nothing, on schedules again and sends one real reminder a few seconds later; a tapped reminder opens the wheel / the rewards
//  4) the app, Android 13+, a first start (a new player, the sign-in screen still up): Android's own window comes by itself within seconds, with no window of ours before it; allowed = scheduled at once; not again within
//     a week, a second time after it, never a third; never in a match, over an ad, or while the loading picture is up; Google's consent form (the ads) waits for the answer
//  5) refused: no nagging text at the first refusal; in Settings the switch is OFF, a tap on the row, the text under it or the switch opens the phone's notification settings (RbApp.notifySettings); back from there with the
//     permission = the switch is ON and the reminders are scheduled; back without it = still OFF; a phone where that page does not open = the old line of help; a plugin that throws changes nothing in the game; no page error
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = path.resolve(__dirname, ".."), P = 8671;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
const NF_KEYS = ["Kunlik sovg'a tayyor!", "Kirib bugungi sovg'angizni oling", "{0} kunlik seriyangiz uzilmasin: kirib sovg'ani oling", "Bepul aylantirish tayyor!", "Omad g'ildiragini bepul aylantiring va sovrin yuting",
  "Stol sizni kutyapti!", "Bitta o'yin o'ynang: bugun g'alaba sizniki bo'lishi mumkin", "Sovg'alaringiz kutyapti", "Kunlik sovg'a va bepul Omad g'ildiragi tayyor", "Eslatmalar yoqildi",
  "Telefon sozlamalarida bildirishnomalarga ruxsat bering", "Bildirishnomalar", "Kunlik sovg'a va bepul aylantirish tayyor bo'lganda telefoningizga xabar keladi"];
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8nf-"));
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" });
  await sleep(2800);
  const b = await chromium.launch(), errs = [];
  const phone = async (app, perm, seed, mode, o = {}) => {   // o: {fresh: a phone where the game was never opened, answer: what the player says to Android, noSet: the phone's settings page does not open, ads: a fake RbAds}
    const ctx = await b.newContext({ viewport: { width: 1100, height: 520 }, locale: "en-US", timezoneId: "Asia/Tashkent", serviceWorkers: "block" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 160)));
    await p.addInitScript(([app, perm, seed, mode, o]) => {
      const C = window.__nf = { sched: [], hi: [], alarms: {}, bare: 0, cancel: [], req: 0, perm, answer: o.answer || "granted", on: {}, mode, set: 0, hold: null, reqAt: 0, seen: null, adInit: 0, adInitAt: 0, toasts: [] };
      document.addEventListener("DOMContentLoaded", () => new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => { const t = n.textContent || ""; if (t.length < 200 && /reminders|notifications|eslatmalar|напоминания/i.test(t)) C.toasts.push(t); }))).observe(document.body, { childList: true, subtree: true }));
      const ln = {
        async schedule(o) { if (C.mode === "throw") throw new Error("boom"); const l = JSON.parse(JSON.stringify(o.notifications)); l.forEach(n => C.alarms[n.id] = n.schedule.at); (l[0].id === 8105 ? C.hi : C.sched).push(l); return { notifications: o.notifications.map(n => ({ id: n.id })) }; },
        async cancel(o) { C.cancel.push(o.notifications.map(n => n.id)); if (C.mode === "throw") throw new Error("boom"); o.notifications.forEach(n => delete C.alarms[n.id]); if (C.sched.length && !C.alarms[8102]) C.bare++; },
        async checkPermissions() { if (C.mode === "throw") throw new Error("boom"); return { display: C.perm }; },
        async requestPermissions() {
          C.req++; C.reqAt = Date.now(); C.seen = { boot: !!document.getElementById("boot"), modal: document.getElementById("modal").classList.contains("on") ? document.getElementById("modal").textContent : "", login: !!document.getElementById("loginSplash"), mode: mode2() };
          if (C.hold) await C.hold; if (C.perm.startsWith("prompt")) C.perm = C.answer; return { display: C.perm };
        },
        async addListener(ev, fn) { C.on[ev] = fn; return { remove() {} }; },
      };
      const mode2 = () => (0, eval)("mode");   // (the page's own variable)
      const RbApp = { async notifySettings() { C.set++; if (o.noSet) return { ok: false, error: "x" }; return { ok: true }; }, async diag() { return {}; }, async guard() { return {}; }, async note() { return {}; } };
      const RbAds = { async init() { C.adInit++; C.adInitAt = Date.now(); return { inited: false }; }, async ready() { return {}; }, async banner() { return {}; } };
      if (app) window.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: ln, RbApp, ...(o.ads ? { RbAds } : {}), Browser: { async open() {}, async close() {}, async addListener() { return { remove() {} }; } } } };
      if (o.hold) C.hold = new Promise(r => C.release = r);
      if (!o.fresh && !localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify(Object.assign({ name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en", coins: 1000, won: 77920, wins: 12 }, seed || {})));
    }, [app, perm, seed || null, mode || "ok", o]);
    if (o.ads) await p.route("**/api/auth/config*", r => r.fulfill({ json: { admob: { rewarded: "ca-app-pub-0/1" } } }));
    await p.goto(`http://localhost:${P}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); if (o.fresh) return p; await sleep(800);
    await p.evaluate(() => { const g = document.getElementById("lsGuest"); if (g) g.click(); }); await sleep(1200);
    return p;
  };
  const closeModals = p => p.evaluate(() => { for (let i = 0; i < 4 && document.getElementById("modal").classList.contains("on"); i++) { const x = document.querySelector("#mBtns button"); if (x) x.click(); } });
  const last = p => p.evaluate(() => { const s = window.__nf.sched; return s.length ? s[s.length - 1] : null; });
  try {
    // ---- 1) the plan, on a fixed clock
    let p = await phone(false, "granted");
    const r = await p.evaluate(() => {
      const at = (y, mo, d, h, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime(), H = 36e5, out = {};
      const hm = t => { const d = new Date(t); return `${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };
      const plan = (now, set) => { const keep = JSON.parse(JSON.stringify(profile)); Object.assign(profile, set); const x = nfPlan(now).map(n => ({ ...n, w: hm(n.at) })); for (const k of Object.keys(profile)) if (!(k in keep)) delete profile[k]; Object.assign(profile, keep); return x; };
      const now = at(2026, 12, 19, 10);
      out.fresh = plan(now, { lastClaim: "", streak: 0, freeT: {} });
      out.claimed = plan(now, { lastClaim: "2026-12-19", streak: 3, freeT: {} });
      out.late = plan(at(2026, 12, 19, 20), { lastClaim: "2026-12-18", streak: 5, freeT: {} });
      out.streak = plan(now, { lastClaim: "2026-12-18", streak: 4, freeT: {} });
      out.broken = plan(now, { lastClaim: "2026-12-16", streak: 4, freeT: {} });
      out.wheelDay = plan(now, { lastClaim: "2026-12-19", streak: 1, freeT: { wheel: at(2026, 12, 19, 9, 30) } });     // ready tomorrow 9:30 -> next to the daily 10:00: left out
      out.wheelEve = plan(now, { lastClaim: "2026-12-19", streak: 1, freeT: { wheel: at(2026, 12, 19, 15) } });        // ready tomorrow 15:00
      out.wheelNight = plan(now, { lastClaim: "2026-12-19", streak: 1, freeT: { wheel: at(2026, 12, 18, 23, 40) } });  // ready tonight 23:40 -> tomorrow 10:00 = the daily: left out
      out.wheelNight2 = plan(now, { lastClaim: "2026-12-18", streak: 1, freeT: { wheel: at(2026, 12, 19, 1) } });   // ready tomorrow 01:00 -> 10:00 (the daily one is today 19:00)
      out.eve16 = plan(at(2026, 12, 19, 16), { lastClaim: "2026-12-19", streak: 1, freeT: {} });
      out.eveWheel = plan(now, { lastClaim: "2026-12-19", streak: 1, freeT: { wheel: at(2026, 12, 18, 18) } });
      out.off = plan(now, { set: { ...(profile.set || {}), pushRem: false } });
      // over many starting times and profiles: never at night, never in the past, ids once
      const bad = []; let n = 0;
      for (let k = 0; k < 96; k++) for (const s of [{ lastClaim: "", streak: 0, freeT: {} }, { lastClaim: "2026-12-19", streak: 2, freeT: { wheel: at(2026, 12, 19, 0) + k * 0.5 * H } },
        { lastClaim: "2026-12-18", streak: 9, freeT: { wheel: at(2026, 12, 18, 13) + k * 0.25 * H } }, { lastClaim: "2026-12-20", streak: 1, freeT: { wheel: at(2026, 12, 19, 7) + k * 0.5 * H, lucky: 5 } }]) {
        const t0 = at(2026, 12, 19, 0) + k * 0.5 * H, x = plan(t0, s); n += x.length;
        for (const e of x) { const h = new Date(e.at).getHours(); if (h < 9 || h >= 22 || e.at <= t0) bad.push([hm(t0), e.id, e.w]); }
        if (new Set(x.map(e => e.id)).size !== x.length || x.some(e => ![8101, 8102, 8103, 8104, 8106].includes(e.id))) bad.push([hm(t0), "ids", x.map(e => e.id)]);
        if (!x.some(e => e.id === 8102) || !x.some(e => e.id === 8103) || !x.some(e => e.id === 8104)) bad.push([hm(t0), "missing", x.map(e => e.id)]);
      }
      out.bad = bad; out.n = n;
      return out;
    });
    const ids = x => x.map(e => e.id), find = (x, id) => x.find(e => e.id === id) || {};
    ok(JSON.stringify(ids(r.fresh)) === JSON.stringify([8102, 8103, 8104]) && find(r.fresh, 8102).w === "19 19:00", "not taken today, 10:00: the daily reward reminder today 19:00 (no wheel: it was never spun)", r.fresh.map(e => [e.id, e.w]));
    ok(find(r.fresh, 8103).w === "21 18:00" && find(r.fresh, 8104).w === "24 18:00", "come back after 2 and 5 days at 18:00", r.fresh.map(e => [e.id, e.w]));
    ok(find(r.claimed, 8102).w === "20 10:00", "taken today: the next one tomorrow 10:00", find(r.claimed, 8102));
    ok(find(r.claimed, 8106).w === "19 19:00" && find(r.claimed, 8106).title === "🎱 Your table is waiting!", "taken today, 10:00: the evening reminder today 19:00", find(r.claimed, 8106));
    ok(![r.fresh, r.late, r.streak, r.wheelNight2].some(x => x.some(e => e.id === 8106)), "not taken yet: no evening one besides the daily one");
    ok(r.eve16.length && !r.eve16.some(e => e.id === 8106) && !r.eveWheel.some(e => e.id === 8106) && r.eveWheel.some(e => e.id === 8101), "the game open at 16:00 or later, or a free spin ready near 19:00: no evening one", [r.eve16.map(e => [e.id, e.w]), r.eveWheel.map(e => [e.id, e.w])]);
    ok(find(r.late, 8102).w === "20 10:00", "not taken, but already 20:00: tomorrow 10:00 (never in the evening rush or at night)", find(r.late, 8102));
    ok(/🔥/.test(find(r.claimed, 8102).body) && /\b3\b/.test(find(r.claimed, 8102).body), "a streak that goes on tomorrow: 'do not break your 3-day streak'", find(r.claimed, 8102).body);
    ok(/🔥/.test(find(r.streak, 8102).body) && /\b4\b/.test(find(r.streak, 8102).body), "taken yesterday, not yet today: the streak line (4 days)", find(r.streak, 8102).body);
    ok(!/🔥/.test(find(r.broken, 8102).body) && find(r.broken, 8102).body === "Come in and collect today's reward", "a broken streak: the plain line, no streak promised", find(r.broken, 8102).body);
    ok(find(r.fresh, 8102).title === "🎁 Daily reward is ready!" && find(r.fresh, 8103).title === "🎱 Your table is waiting!" && find(r.fresh, 8104).title === "🎁 Your rewards are waiting", "the titles (English page)", r.fresh.map(e => e.title));
    ok(!r.wheelDay.some(e => e.id === 8101), "the free wheel ready 30 min before the daily reminder: left out (one message, not two)", r.wheelDay.map(e => [e.id, e.w]));
    ok(find(r.wheelEve, 8101).w === "20 15:00" && find(r.wheelEve, 8101).title === "🎡 Free spin is ready!" && find(r.wheelEve, 8101).body === "Spin the Lucky wheel for free and win a prize", "the free wheel: exactly 24 h after the last free spin", find(r.wheelEve, 8101));
    ok(!r.wheelNight.some(e => e.id === 8101), "ready at 23:40: moved to 10:00, where the daily one already is: left out", r.wheelNight.map(e => [e.id, e.w]));
    ok(find(r.wheelNight2, 8101).w === "20 10:00" && find(r.wheelNight2, 8102).w === "19 19:00", "the free wheel ready at 01:00: moved to 10:00 (never at night)", r.wheelNight2.map(e => [e.id, e.w]));
    ok(r.off.length === 0, "the switch off: nothing is planned", r.off);
    ok(r.bad.length === 0 && r.n > 900, "96 starting times x 4 profiles: never 22:00-09:00, never in the past, our ids once, the three always there", { bad: r.bad.slice(0, 5), n: r.n });
    // every text in every language
    const tr = await p.evaluate(keys => { const keep = LANG, out = {}; for (const l of ["en", "ru", ...XT_LANGS]) { LANG = l; out[l] = keys.map(k => T(k)); } LANG = keep; return { ready: XT_READY, out }; }, NF_KEYS);
    const miss = []; for (const [l, v] of Object.entries(tr.out)) v.forEach((t, i) => { if (!t || t === NF_KEYS[i] || (NF_KEYS[i].includes("{0}") && !t.includes("{0}"))) miss.push([l, NF_KEYS[i]]); });
    ok(tr.ready && Object.keys(tr.out).length === 15 && miss.length === 0, "every reminder text exists in en, ru and the 13 other languages (16 with Uzbek)", miss.slice(0, 6));
    const ruPlan = await p.evaluate(() => { const keep = LANG; LANG = "ru"; const x = nfPlan(new Date(2026, 11, 19, 10).getTime()); LANG = keep; return x; });
    ok(ruPlan[0].title === "🎁 Ежедневная награда готова!", "the reminder is written in the player's language when it is scheduled", ruPlan[0].title);
    // ---- 2) outside the app
    await sleep(7000);
    ok(await p.evaluate(() => typeof nfNP === "function" && nfNP() === null && window.__nf.sched.length + window.__nf.cancel.length === 0), "outside the app nothing is scheduled (website, Telegram, Y8, Playgama)");
    await p.evaluate(() => go("settingsScr")); await sleep(1000);
    ok(await p.evaluate(() => !document.querySelector('#setBody [data-t="pushRem"]')), "outside the app: no Notifications row in Settings");
    await p.context().close();

    // ---- 3) the app, permission granted (older Android, or already allowed)
    p = await phone(true, "granted", { lastClaim: "", streak: 0, freeT: {} });
    await p.waitForFunction(() => window.__nf.sched.length >= 1, null, { timeout: 30000 }).catch(() => {});
    let s = await last(p), c = await p.evaluate(() => window.__nf.cancel);
    ok(c.length >= 1 && JSON.stringify(c[0]) === "[8101,8106]", "at start: scheduled first, then only the left-over ids are cancelled (the free spin and the evening, not planned now)", c);
    ok(s && s.length === 3 && s.every(n => n.smallIcon === "ic_stat_rb8" && n.largeIcon === "rb8_notify_big" && n.iconColor === "#E8B64A" && n.schedule && n.schedule.allowWhileIdle === true && Date.parse(n.schedule.at) > Date.now() && n.autoCancel === true), "then scheduled: 3 reminders, our small and large icons and colour, allowed while the phone sleeps, in the future", s);
    ok(s && s.every(n => n.title && n.body && !/sovg'a|kutyapti|o'ynang|tayyor/.test(n.title + n.body)), "the texts are English on an English phone (no Uzbek key)", s && s.map(n => n.title));
    const n0 = (await p.evaluate(() => window.__nf.sched.length));
    await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); document.dispatchEvent(new Event("visibilitychange")); });
    await sleep(800);
    ok(await p.evaluate(() => window.__nf.sched.length) === n0 + 1, "the game goes to the background: scheduled again from this moment");
    ok(await p.evaluate(() => window.__nf.bare === 0 && Object.keys(window.__nf.alarms).join() === "8102,8103,8104"), "the phone is never without the daily reminder in between, and nothing else waits on it", await p.evaluate(() => [window.__nf.bare, window.__nf.alarms]));
    ok(await p.evaluate(() => window.__nf.hi.length) === 0, "no 'reminders are on' message by itself (the player did not switch anything)");
    await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" }); document.dispatchEvent(new Event("visibilitychange")); });
    await sleep(800);
    // the daily reward
    await p.evaluate(() => go("rewards")); await sleep(1200);
    const had = await p.evaluate(() => !!document.querySelector("#routeList .rw.now"));
    await p.evaluate(() => document.querySelector("#routeList .rw.now").click()); await sleep(600); await closeModals(p); await sleep(3200);
    s = await last(p);
    const d = s && s.find(n => n.id === 8102), tmr = await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d.toISOString(); });
    ok(had && d && d.schedule.at === tmr, "after the daily reward: the next reminder moves to tomorrow 10:00", { had, at: d && d.schedule.at, tmr });
    // a free wheel spin
    const n1 = await p.evaluate(() => window.__nf.sched.length);
    await p.evaluate(() => takeTry("wheel")); await sleep(3200);
    s = await last(p);
    const w = s && s.find(n => n.id === 8101);
    ok(await p.evaluate(() => window.__nf.sched.length) > n1 && (!w || Date.parse(w.schedule.at) > Date.now() + 20 * 36e5), "after a free spin: scheduled again, the wheel one about a day later (or merged into the daily one)", w);
    // the switch in Settings
    await p.evaluate(() => go("settingsScr")); await sleep(1000);
    ok(await p.evaluate(() => { const t = document.querySelector('#setBody [data-t="pushRem"]'); return !!t && t.classList.contains("on") && /Notifications/.test(t.parentElement.textContent); }), "the app: Settings has the Notifications switch, on");
    const n2 = await p.evaluate(() => window.__nf.sched.length), c2 = (await p.evaluate(() => window.__nf.cancel.length));
    await p.evaluate(() => document.querySelector('#setBody [data-t="pushRem"]').click()); await sleep(1200);
    ok(await p.evaluate(() => window.__nf.sched.length) === n2 && await p.evaluate(() => window.__nf.cancel.length) > c2 && await p.evaluate(() => opt("pushRem") === false && !document.querySelector('#setBody [data-t="pushRem"]').classList.contains("on")), "switched off: ours are cancelled, nothing is scheduled");
    ok(await p.evaluate(() => Object.keys(window.__nf.alarms).length) === 0, "switched off: nothing is left on the phone", await p.evaluate(() => window.__nf.alarms));
    await p.evaluate(() => document.querySelector('#setBody [data-t="pushRem"]').click()); await sleep(1200);
    ok(await p.evaluate(() => window.__nf.sched.length) === n2 + 1 && await p.evaluate(() => window.__nf.req) === 0, "switched on again (permission already there): scheduled again, Android not asked");
    const hi = await p.evaluate(() => ({ hi: window.__nf.hi, now: Date.now() })), h0 = hi.hi.length === 1 && hi.hi[0][0], hd = h0 ? Date.parse(h0.schedule.at) - hi.now : 0;
    ok(h0 && hd > 2000 && hd <= 6000 && h0.title === "🔔 Reminders are on" && h0.smallIcon === "ic_stat_rb8" && h0.largeIcon === "rb8_notify_big" && h0.schedule.allowWhileIdle === true, "and a real reminder comes a few seconds later, the same way as the others: the player sees that they work", { hi: hi.hi, hd });
    // a tapped reminder
    await p.evaluate(() => go("home")); await sleep(800);
    await p.evaluate(() => window.__nf.on.localNotificationActionPerformed({ actionId: "tap", notification: { id: 8101 } })); await sleep(2500);
    ok(await p.evaluate(() => document.querySelector(".screen.on").id) === "wheelScr", "tapping the free-spin reminder opens the Lucky wheel");
    await p.evaluate(() => go("home")); await sleep(800);
    await p.evaluate(() => window.__nf.on.localNotificationActionPerformed({ actionId: "tap", notification: { id: 8102 } })); await sleep(2500);
    ok(await p.evaluate(() => document.querySelector(".screen.on").id) === "rewards", "tapping the daily reminder opens the rewards");
    await p.context().close();

    // ---- 4) Android 13+, the first start: Android's own window by itself
    const front = (p, hidden) => p.evaluate(h => { Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => h ? "hidden" : "visible" }); document.dispatchEvent(new Event("visibilitychange")); }, hidden);
    const st = p => p.evaluate(() => { const t = document.querySelector('#setBody [data-t="pushRem"]'); return { on: !!t && t.classList.contains("on"), opt: opt("pushRem"), req: window.__nf.req, set: window.__nf.set, sched: window.__nf.sched.length, ask: localStorage.getItem("rb8nfAsk"), toasts: window.__nf.toasts.slice() }; });
    p = await phone(true, "prompt", null, "ok", { fresh: true, ads: true, hold: true });
    const t0 = await p.evaluate(() => Date.now());
    await p.waitForFunction(() => window.__nf.req > 0, null, { timeout: 15000 }).catch(() => {});
    let q = await p.evaluate(() => ({ req: window.__nf.req, at: window.__nf.reqAt, seen: window.__nf.seen, ask: localStorage.getItem("rb8nfAsk"), claim: profile.lastClaim }));
    ok(q.req === 1 && q.at - t0 < 3000 && !q.claim, "a new player's first start: Android's own window comes by itself within 3 s, before any reward", { ...q, ms: q.at - t0 });
    ok(q.seen && !q.seen.boot && !/reminder|notification/i.test(q.seen.modal) && q.seen.mode === "menu", "no question of ours about it before, and the loading picture is gone", q.seen);
    ok(/"n":1/.test(q.ask || ""), "it is remembered on the phone", q.ask);
    await sleep(8000);
    ok(await p.evaluate(() => window.__nf.adInit) === 0, "while Android's window waits for the answer, Google's consent form (the ads) is not started");
    await p.evaluate(() => window.__nf.release()); await sleep(1500);
    s = await last(p); await p.waitForFunction(() => window.__nf.toasts.length && window.__nf.adInit, null, { timeout: 12000 }).catch(() => {}); q = await p.evaluate(() => ({ ad: window.__nf.adInit, toasts: window.__nf.toasts }));
    ok(s && s.length >= 2, "one tap on Allow: the reminders are scheduled at once", s && s.length);
    ok(q.ad >= 1 && q.toasts.length === 1, "then the ads start, and the player sees once that the reminders are on (in the phone's language)", q);
    await p.context().close();
    // the limits: a week apart, at most twice; never in a match / over an ad
    p = await phone(true, "prompt", null, "ok", { answer: "prompt-with-rationale" }); await sleep(800);
    q = await st(p);
    ok(q.req === 1 && q.sched === 0 && !q.toasts.length, "a returning player who was never asked gets it too; refused: nothing scheduled, no text about it", q);
    await p.evaluate(() => { nfAskTries = 0; nfMaybeAsk(); }); await sleep(1200);
    ok((await st(p)).req === 1, "not asked again within a week");
    const week = () => p.evaluate(() => { const a = JSON.parse(localStorage.getItem("rb8nfAsk")); a.at = Date.now() - 8 * 864e5; localStorage.setItem("rb8nfAsk", JSON.stringify(a)); nfAskTries = 0; });
    await week(); await p.evaluate(() => { mode = "play"; nfMaybeAsk(); }); await sleep(1500);
    const inMatch = (await st(p)).req; await p.evaluate(() => { mode = "menu"; Y8.busy = true; }); await sleep(1200); const overAd = (await st(p)).req;
    await p.evaluate(() => { Y8.busy = false; }); await sleep(1500);
    ok(inMatch === 1 && overAd === 1 && (await st(p)).req === 2, "a week later once more, but not in a match and not over an ad: it waits", { inMatch, overAd, then: (await st(p)).req });
    await week(); await p.evaluate(() => nfMaybeAsk()); await sleep(1500);
    ok((await st(p)).req === 2, "never a third time");
    // ---- 5) refused: Settings opens the phone's own page
    await p.evaluate(() => go("settingsScr")); await sleep(1000);
    q = await st(p);
    ok(!q.on && q.opt === true && await p.evaluate(() => /Allow notifications in your phone's settings/.test(document.getElementById("setBody").textContent)), "refused: the switch is shown OFF, the line under it says what to do", q);
    await p.evaluate(() => document.querySelector('#setBody [data-t="pushRem"]').click()); await sleep(800);
    q = await st(p);
    ok(q.set === 1 && q.req === 2 && !q.on && q.opt === true, "a tap on the switch: the phone's notification settings open once (Android's window is not asked for again)", q);
    await front(p, true); await sleep(500); await p.evaluate(() => { window.__nf.perm = "granted"; window.__nf.toasts.length = 0; }); await front(p, false); await sleep(1500);
    q = await st(p);
    ok(q.on && q.sched >= 1 && q.toasts.length > 0, "allowed there and back in the game: the switch is ON by itself, the reminders are scheduled, a short text says so", q);
    ok(await p.evaluate(() => window.__nf.hi.length) === 1, "and one real reminder a few seconds later");
    await p.evaluate(() => { window.__nf.toasts.length = 0; }); await front(p, true); await sleep(400); await front(p, false); await sleep(900);
    ok(!(await st(p)).toasts.length, "an ordinary leaving and coming back shows no text");
    // allowed before, then switched off in the phone: the row itself and the text under it work too
    await p.evaluate(() => { window.__nf.perm = "denied"; }); await front(p, false); await sleep(900);
    const rows = await p.evaluate(() => document.querySelectorAll("#setBody [data-nfo]").length), s0 = (await st(p)).set;
    await p.evaluate(() => document.querySelectorAll("#setBody [data-nfo]")[0].querySelector("b").click()); await sleep(600); const s1 = (await st(p)).set;
    await front(p, true); await front(p, false); await sleep(900);
    await p.evaluate(() => document.querySelectorAll("#setBody [data-nfo]")[1].click()); await sleep(600); const s2 = (await st(p)).set;
    await front(p, true); await front(p, false); await sleep(900); q = await st(p);
    ok(rows === 2 && s1 === s0 + 1 && s2 === s1 + 1, "switched off in the phone: a tap on the row or on the text under it opens the phone's settings too", { rows, s0, s1, s2 });
    ok(!q.on && q.opt === true && q.req === 2, "back without allowing: still OFF, the player's own choice is kept", q);
    await p.context().close();
    // permission already there: the row is an ordinary switch (part 3); the phone's page does not open: the old help
    p = await phone(true, "denied", { lastClaim: "2026-12-18" }, "ok", { noSet: true });
    await sleep(6500);
    await p.evaluate(() => go("settingsScr")); await sleep(1000);
    ok(await p.evaluate(() => window.__nf.sched.length === 0 && window.__nf.req === 0 && /Allow notifications in your phone's settings/.test(document.getElementById("setBody").textContent)), "denied for good: nothing scheduled, Android's window is not tried by itself, Settings says how to allow it");
    await p.evaluate(() => { window.__nf.toasts.length = 0; document.querySelector('#setBody [data-t="pushRem"]').click(); }); await sleep(900);
    q = await st(p);
    ok(q.set === 1 && q.toasts.some(t => /phone's settings/.test(t)), "a phone where that page does not open: the short text says where to allow it", q);
    await p.context().close();
    p = await phone(true, "granted", { lastClaim: "" }, "throw");
    await sleep(7000);
    await p.evaluate(() => go("rewards")); await sleep(1000);
    await p.evaluate(() => document.querySelector("#routeList .rw.now").click()); await sleep(3500); await closeModals(p);
    ok(await p.evaluate(() => profile.lastClaim === today() && typeof go === "function"), "a plugin that throws: the daily reward still works, the page keeps going");
    await p.context().close();
    ok(errs.length === 0, "no page error", errs.slice(0, 3));
  } finally { await b.close(); srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {} }
  console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
