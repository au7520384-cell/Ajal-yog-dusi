#!/usr/bin/env node
// Reminders on the phone (the Android app only), seen from the page: the real server + a browser with a fake plugin "LocalNotifications":  node tools/test_notify.js   (~2.5 min)
// The Java side is the official @capacitor/local-notifications 8.2.1 (android/package.json); the workflow proves it is in the app with our small icon and without an exact-alarm permission.
// Checks:
//  1) nfPlan (what should wait on the phone), on a fixed clock in Tashkent time: the daily reward today 19:00 / tomorrow 10:00, the streak line only while the streak would go on, the free wheel
//     24 h after the last free spin (moved out of the night, left out next to the daily one), come back after 2 and 5 days at 18:00; over 96 starting times x 4 profiles: never 22:00-09:00,
//     never in the past, no id twice; the switch off = nothing; every text in en, ru and the 13 other languages (not the Uzbek key)
//  2) outside the app (website, Telegram, Y8, Playgama): the plugin is never called, Settings has no "Notifications" row
//  3) the app, permission granted: at start ours are cancelled and scheduled again (our ids, our small icon, the colour, allowWhileIdle), again when the page is hidden, after the daily reward
//     (it moves to tomorrow) and after a free spin; the Settings switch off cancels and schedules nothing, on schedules again; a tapped reminder opens the wheel / the rewards
//  4) the app, permission not asked yet: nothing is scheduled; after the daily reward our short question comes once, "Turn on" asks Android, then they are scheduled; not again within a week
//  5) permission denied: Settings says how to allow it; a plugin that throws changes nothing in the game; no page error
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = path.resolve(__dirname, ".."), P = 8671;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
const NF_KEYS = ["Kunlik sovg'a tayyor!", "Kirib bugungi sovg'angizni oling", "{0} kunlik seriyangiz uzilmasin: kirib sovg'ani oling", "Bepul aylantirish tayyor!", "Omad g'ildiragini bepul aylantiring va sovrin yuting",
  "Stol sizni kutyapti!", "Bitta o'yin o'ynang: bugun g'alaba sizniki bo'lishi mumkin", "Sovg'alaringiz kutyapti", "Kunlik sovg'a va bepul Omad g'ildiragi tayyor", "Eslatmalar yoqildi",
  "Telefon sozlamalarida bildirishnomalarga ruxsat bering", "Eslatmalarni yoqaylikmi?", "Kunlik sovg'a va bepul aylantirish tayyor bo'lganda telefoningizga qisqa xabar keladi. Sozlamalardan istalgan vaqtda o'chirasiz.",
  "Yoqish", "Bildirishnomalar", "Kunlik sovg'a va bepul aylantirish tayyor bo'lganda telefoningizga xabar keladi"];
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8nf-"));
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" });
  await sleep(2800);
  const b = await chromium.launch(), errs = [];
  const phone = async (app, perm, seed, mode) => {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 520 }, locale: "en-US", timezoneId: "Asia/Tashkent", serviceWorkers: "block" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 160)));
    await p.addInitScript(([app, perm, seed, mode]) => {
      const C = window.__nf = { sched: [], cancel: [], req: 0, perm, answer: "granted", on: {}, mode };
      const ln = {
        async schedule(o) { if (C.mode === "throw") throw new Error("boom"); C.sched.push(JSON.parse(JSON.stringify(o.notifications))); return { notifications: o.notifications.map(n => ({ id: n.id })) }; },
        async cancel(o) { C.cancel.push(o.notifications.map(n => n.id)); if (C.mode === "throw") throw new Error("boom"); },
        async checkPermissions() { if (C.mode === "throw") throw new Error("boom"); return { display: C.perm }; },
        async requestPermissions() { C.req++; if (C.perm.startsWith("prompt")) C.perm = C.answer; return { display: C.perm }; },
        async addListener(ev, fn) { C.on[ev] = fn; return { remove() {} }; },
      };
      if (app) window.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: ln, Browser: { async open() {}, async close() {}, async addListener() { return { remove() {} }; } } } };
      if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify(Object.assign({ name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en", coins: 1000, won: 77920, wins: 12 }, seed || {})));
    }, [app, perm, seed || null, mode || "ok"]);
    await p.goto(`http://localhost:${P}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(800);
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
      out.off = plan(now, { set: { ...(profile.set || {}), pushRem: false } });
      // over many starting times and profiles: never at night, never in the past, ids once
      const bad = []; let n = 0;
      for (let k = 0; k < 96; k++) for (const s of [{ lastClaim: "", streak: 0, freeT: {} }, { lastClaim: "2026-12-19", streak: 2, freeT: { wheel: at(2026, 12, 19, 0) + k * 0.5 * H } },
        { lastClaim: "2026-12-18", streak: 9, freeT: { wheel: at(2026, 12, 18, 13) + k * 0.25 * H } }, { lastClaim: "2026-12-20", streak: 1, freeT: { wheel: at(2026, 12, 19, 7) + k * 0.5 * H, lucky: 5 } }]) {
        const t0 = at(2026, 12, 19, 0) + k * 0.5 * H, x = plan(t0, s); n += x.length;
        for (const e of x) { const h = new Date(e.at).getHours(); if (h < 9 || h >= 22 || e.at <= t0) bad.push([hm(t0), e.id, e.w]); }
        if (new Set(x.map(e => e.id)).size !== x.length || x.some(e => ![8101, 8102, 8103, 8104].includes(e.id))) bad.push([hm(t0), "ids", x.map(e => e.id)]);
        if (!x.some(e => e.id === 8102) || !x.some(e => e.id === 8103) || !x.some(e => e.id === 8104)) bad.push([hm(t0), "missing", x.map(e => e.id)]);
      }
      out.bad = bad; out.n = n;
      return out;
    });
    const ids = x => x.map(e => e.id), find = (x, id) => x.find(e => e.id === id) || {};
    ok(JSON.stringify(ids(r.fresh)) === JSON.stringify([8102, 8103, 8104]) && find(r.fresh, 8102).w === "19 19:00", "not taken today, 10:00: the daily reward reminder today 19:00 (no wheel: it was never spun)", r.fresh.map(e => [e.id, e.w]));
    ok(find(r.fresh, 8103).w === "21 18:00" && find(r.fresh, 8104).w === "24 18:00", "come back after 2 and 5 days at 18:00", r.fresh.map(e => [e.id, e.w]));
    ok(find(r.claimed, 8102).w === "20 10:00", "taken today: the next one tomorrow 10:00", find(r.claimed, 8102));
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
    ok(c.length >= 1 && JSON.stringify(c[0].sort()) === "[8101,8102,8103,8104]", "at start our four ids are cancelled first", c);
    ok(s && s.length === 3 && s.every(n => n.smallIcon === "ic_stat_rb8" && n.largeIcon === "rb8_notify_big" && n.iconColor === "#E8B64A" && n.schedule && n.schedule.allowWhileIdle === true && Date.parse(n.schedule.at) > Date.now() && n.autoCancel === true), "then scheduled: 3 reminders, our small and large icons and colour, allowed while the phone sleeps, in the future", s);
    ok(s && s.every(n => n.title && n.body && !/sovg'a|kutyapti|o'ynang|tayyor/.test(n.title + n.body)), "the texts are English on an English phone (no Uzbek key)", s && s.map(n => n.title));
    const n0 = (await p.evaluate(() => window.__nf.sched.length));
    await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); document.dispatchEvent(new Event("visibilitychange")); });
    await sleep(800);
    ok(await p.evaluate(() => window.__nf.sched.length) === n0 + 1, "the game goes to the background: scheduled again from this moment");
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
    await p.evaluate(() => document.querySelector('#setBody [data-t="pushRem"]').click()); await sleep(1200);
    ok(await p.evaluate(() => window.__nf.sched.length) === n2 + 1 && await p.evaluate(() => window.__nf.req) === 0, "switched on again (permission already there): scheduled again, Android not asked");
    // a tapped reminder
    await p.evaluate(() => go("home")); await sleep(800);
    await p.evaluate(() => window.__nf.on.localNotificationActionPerformed({ actionId: "tap", notification: { id: 8101 } })); await sleep(2500);
    ok(await p.evaluate(() => document.querySelector(".screen.on").id) === "wheelScr", "tapping the free-spin reminder opens the Lucky wheel");
    await p.evaluate(() => go("home")); await sleep(800);
    await p.evaluate(() => window.__nf.on.localNotificationActionPerformed({ actionId: "tap", notification: { id: 8102 } })); await sleep(2500);
    ok(await p.evaluate(() => document.querySelector(".screen.on").id) === "rewards", "tapping the daily reminder opens the rewards");
    await p.context().close();

    // ---- 4) Android 13+, not asked yet
    p = await phone(true, "prompt", { lastClaim: "", streak: 0, freeT: {} });
    await sleep(7000);
    ok(await p.evaluate(() => window.__nf.sched.length === 0 && window.__nf.cancel.length >= 1 && window.__nf.req === 0), "no permission yet: nothing scheduled, Android not asked at start (a new player)");
    await p.evaluate(() => go("rewards")); await sleep(1200);
    await p.evaluate(() => document.querySelector("#routeList .rw.now").click()); await sleep(600); await closeModals(p);
    await p.evaluate(() => go("home"));
    await p.waitForFunction(() => document.getElementById("modal").classList.contains("on") && /reminders/i.test(document.getElementById("modal").textContent), null, { timeout: 20000 }).catch(() => {});
    const q = await p.evaluate(() => ({ on: document.getElementById("modal").classList.contains("on"), t: document.getElementById("modal").textContent, b: [...document.querySelectorAll("#mBtns button")].map(x => x.textContent) }));
    ok(q.on && /Turn on reminders\?/.test(q.t) && q.b.includes("Turn on") && q.b.includes("Later"), "after the daily reward: our short question (Turn on / Later)", q);
    await p.evaluate(() => [...document.querySelectorAll("#mBtns button")].find(x => x.textContent === "Turn on").click()); await sleep(1500);
    s = await last(p);
    ok(await p.evaluate(() => window.__nf.req) === 1 && s && s.length >= 2, "'Turn on': Android asks, the player allows, the reminders are scheduled", { req: await p.evaluate(() => window.__nf.req), s: s && s.length });
    ok(await p.evaluate(() => (profile.nfAskN | 0) === 1 && profile.nfAskAt > 0), "the question is remembered");
    // a second chance only after a week (and at most twice)
    await p.evaluate(() => { window.__nf.perm = "prompt"; nfAskTries = 0; nfMaybeAsk(); }); await sleep(1500);
    ok(await p.evaluate(() => !document.getElementById("modal").classList.contains("on")), "not asked again within a week");
    await p.evaluate(() => { profile.nfAskAt = Date.now() - 8 * 864e5; nfMaybeAsk(); }); await sleep(1500);
    ok(await p.evaluate(() => document.getElementById("modal").classList.contains("on")), "a week later: asked once more");
    await closeModals(p);
    await p.evaluate(() => { profile.nfAskAt = Date.now() - 8 * 864e5; nfMaybeAsk(); }); await sleep(1500);
    ok(await p.evaluate(() => !document.getElementById("modal").classList.contains("on") && profile.nfAskN === 2), "never a third time");
    // (Dec 27) after "Later" twice the Settings switch is the only way left: it must not look ON without the phone's permission, and one tap on it must ask
    await p.evaluate(() => { window.__nf.perm = "prompt"; return nfSync(); }); await sleep(800);
    await p.evaluate(() => go("settingsScr")); await sleep(1000);
    const sw = () => p.evaluate(() => { const t = document.querySelector('#setBody [data-t="pushRem"]'); return { on: !!t && t.classList.contains("on"), opt: opt("pushRem"), req: window.__nf.req }; });
    const before = await sw();
    ok(!before.on && before.opt === true, "no permission from the phone: the switch is shown OFF", before);
    await p.evaluate(() => document.querySelector('#setBody [data-t="pushRem"]').click()); await sleep(1500);
    const after = await sw(); s = await last(p);
    ok(after.on && after.opt === true && after.req === before.req + 1 && s && s.length >= 2, "one tap: Android asks, the player allows, the switch is ON and the reminders are scheduled", { before, after, s: s && s.length });
    await p.context().close();

    // ---- 5) denied, and a plugin that throws
    p = await phone(true, "denied", { lastClaim: "2026-12-18" });
    await sleep(7000);
    await p.evaluate(() => go("settingsScr")); await sleep(1000);
    ok(await p.evaluate(() => window.__nf.sched.length === 0 && /Allow notifications in your phone's settings/.test(document.getElementById("setBody").textContent)), "denied: nothing scheduled, Settings says how to allow it");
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
