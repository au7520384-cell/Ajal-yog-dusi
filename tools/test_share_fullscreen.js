#!/usr/bin/env node
// The owner, Dec 17 (screenshot): "Taklif qilish" (invite a friend) -> the phone's share window -> back in the game the top of the screen stays black (a strip the height of the
// status bar) and the page is squeezed in below it; it never comes back.   node tools/test_share_fullscreen.js   (B8_ROOT=<repo copy>)
// The phone itself cannot be run here, so its two outcomes are played in Chromium (a phone-sized touch screen, the full screen faked as in test_fs_keyboard.js):
//  A. back from the share sheet still "full screen" but 39 px shorter (the screenshot): the page is laid out for the shorter height at once, and the next tap leaves the full screen
//     and enters it again (a fresh layout); that tap still reaches what it was on
//  B. back from the share sheet with the full screen gone: the next tap enters it again
//  C. back as it was: nothing happens (no leave / enter)
//  D. the share sheet answered while the page was hidden: nothing is decided until the page is visible again
//  E. the next tap is on the ⛶ key: the player's own choice wins (the key toggles as before, no extra leave / enter)
//  F. Telegram (a fake telegram-web-app.js): "Taklif qilish" goes through Telegram's chat picker; back with Telegram's full screen gone -> the next tap asks Telegram for it again
//  G. no share at all: a tap does nothing new (the first-tap full screen of the page stays as it was)
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), PORT = +process.env.TEST_PORT || 8311;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log("ok  ", m); } else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
const FAKE_TG = `(function () { const ev = {}; const fire = n => (ev[n] || []).forEach(f => { try { f(); } catch (e) {} });
  window.__tg = { links: [], req: 0, exit: 0 };
  const W = window.Telegram = { WebApp: { initData: "", initDataUnsafe: {}, version: "8.0", platform: "android", isFullscreen: true, safeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 }, contentSafeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 },
    ready() {}, expand() {}, setHeaderColor() {}, setBackgroundColor() {}, disableVerticalSwipes() {}, enableClosingConfirmation() {}, isVersionAtLeast() { return true; },
    onEvent(n, f) { (ev[n] = ev[n] || []).push(f); }, offEvent() {}, __fire: fire,
    requestFullscreen() { window.__tg.req++; this.isFullscreen = true; fire("fullscreenChanged"); }, exitFullscreen() { window.__tg.exit++; this.isFullscreen = false; fire("fullscreenChanged"); },
    openTelegramLink(u) { window.__tg.links.push(u); }, openLink() {}, showAlert() {}, HapticFeedback: { impactOccurred() {}, notificationOccurred() {}, selectionChanged() {} },
    BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} }, MainButton: { show() {}, hide() {}, setText() {}, onClick() {}, offClick() {} }, CloudStorage: { getItem(k, cb) { cb && cb(null, ""); }, setItem(k, v, cb) { cb && cb(null, true); } } } }; })();`;
(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: ROOT, stdio: "ignore" }); await sleep(800);
  const b = await chromium.launch(), errs = [];
  const VP = { width: 915, height: 412 };
  const open = async (name, hash) => {
    const ctx = await b.newContext({ locale: "en-US", viewport: VP, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 200)));
    await p.addInitScript(() => {
      localStorage.setItem("billiard8v2", JSON.stringify({ name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en" }));
      // a share sheet that stays open until the test answers it
      window.__share = { n: 0, last: null, done: null };
      navigator.share = d => new Promise(res => { window.__share.n++; window.__share.last = d; window.__share.done = res; });
      // the full screen, faked (headless Chromium needs a real gesture for it): counts how often the page leaves / enters it
      window.__fs = false; window.__fsLog = { req: 0, exit: 0 };
      Object.defineProperty(Document.prototype, "fullscreenElement", { get: () => window.__fs ? document.documentElement : null, configurable: true });
      Element.prototype.requestFullscreen = function () { window.__fsLog.req++; window.__fs = true; if (window.__onReq) window.__onReq(); setTimeout(() => document.dispatchEvent(new Event("fullscreenchange")), 0); return Promise.resolve(); };
      Document.prototype.exitFullscreen = function () { window.__fsLog.exit++; window.__fs = false; setTimeout(() => document.dispatchEvent(new Event("fullscreenchange")), 0); return new Promise(r => setTimeout(r, 60)); };
      window.__vis = "visible"; Object.defineProperty(Document.prototype, "visibilityState", { get: () => window.__vis, configurable: true });
    });
    await p.route(u => /telegram\.org\/js\/telegram-web-app\.js/.test(String(u)), r => r.fulfill({ status: 200, contentType: "application/javascript", body: FAKE_TG }));
    await p.route(u => !/localhost|127\.0\.0\.1|telegram\.org\/js/.test(String(u)), r => r.abort());
    await p.goto(`http://localhost:${PORT}/index.html${hash || ""}`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(600);
    await p.evaluate(() => { const g = document.getElementById("lsGuest"); if (g) g.click(); try { closeModal(); } catch (e) {} }); await sleep(500);
    await p.evaluate(() => { try { go("home"); } catch (e) {} try { closeModal(); } catch (e) {} }); await sleep(400);
    return p;
  };
  const st = p => p.evaluate(() => ({ fs: !!document.fullscreenElement, log: Object.assign({}, window.__fsLog), fix: FSK.fix, armed: !!FSK.armed, ih: innerHeight, vh: Math.round(vh), share: window.__share.n }));
  const tapNeutral = async p => { await p.touchscreen.tap(458, 300); await sleep(300); };   // the home screen's empty middle (between the big cards and the goal bar)
  const invite = async p => { await p.evaluate(() => { try { closeModal(); } catch (e) {} go("home"); }); await sleep(300); await p.evaluate(() => document.getElementById("hInvite").click()); await sleep(200); };
  try {
    const p = await open("web");
    // G. a tap with no share before it: only the page's own first-tap full screen (as before)
    await tapNeutral(p); let s = await st(p);
    ok(s.fs && s.log.req === 1 && s.log.exit === 0 && !s.fix, "G. the first tap puts the page in full screen, as before (one enter, no leave)", s);
    await tapNeutral(p); s = await st(p);
    ok(s.log.req === 1 && s.log.exit === 0, "G. later taps with no share change nothing", s);

    // A. back still "full screen" but 39 px shorter (the screenshot)
    await p.evaluate(() => { window.__fsLog = { req: 0, exit: 0 }; });
    await invite(p); s = await st(p);
    ok(s.share === 1 && s.armed && !s.fix, "A. 'Taklif qilish' opens the share sheet (navigator.share) and the full screen is noted", s);
    await p.setViewportSize({ width: VP.width, height: VP.height - 39 });   // the page comes back below a status-bar-high strip
    await p.evaluate(() => window.__share.done()); await sleep(3400); s = await st(p);
    ok(s.fix && s.ih === VP.height - 39 && s.vh === VP.height - 39, "A. back shorter: the page is laid out for the shorter height and the next tap is set to put it right", s);
    ok(s.log.req === 0 && s.log.exit === 0, "A. nothing is done before the player taps (the browser allows full screen only on a tap)", s);
    await p.evaluate(() => { window.__onReq = () => { window.__onReq = null; window.__grow = 1; }; window.__clicks = 0; document.getElementById("hInvite").addEventListener("click", () => window.__clicks++, { once: true }); });
    await p.evaluate(() => { window.__share.n = 0; });
    const r = await p.evaluate(() => { const e = document.getElementById("hWatch"); window.__watch = 0; e.addEventListener("click", () => window.__watch++); const b = e.getBoundingClientRect(); return { id: e.id, x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    await p.touchscreen.tap(r.x, r.y); await sleep(500);
    if (await p.evaluate(() => window.__grow)) await p.setViewportSize(VP);   // entering again gives the page its whole screen (what a fresh full screen does on the phone)
    await sleep(400); s = await st(p);
    ok(s.log.exit === 1 && s.log.req === 1 && s.fs && !s.fix && !s.armed, "A. the next tap leaves the full screen and enters it again (once each)", s);
    ok(s.ih === VP.height && s.vh === VP.height, "A. the page has its whole height again", s);
    ok(await p.evaluate(() => window.__watch) === 1, "A. that tap still reached the key under the finger (#hWatch, 'Tomosha')", await p.evaluate(() => window.__watch));
    await p.evaluate(() => { try { closeModal(); } catch (e) {} go("home"); }); await sleep(300);
    await tapNeutral(p); s = await st(p);
    ok(s.log.exit === 1 && s.log.req === 1, "A. after that, taps change nothing", s);

    // B. back with the full screen gone
    await p.evaluate(() => { window.__fsLog = { req: 0, exit: 0 }; });
    await invite(p);
    await p.evaluate(() => { window.__fs = false; document.dispatchEvent(new Event("fullscreenchange")); window.__share.done(); }); await sleep(3400); s = await st(p);
    ok(s.fix && !s.fs, "B. back without full screen: the next tap is set to bring it back", s);
    await tapNeutral(p); s = await st(p);
    ok(s.fs && s.log.req === 1 && s.log.exit === 0 && !s.fix, "B. the next tap enters full screen again (no leave first)", s);

    // C. back as it was
    await p.evaluate(() => { window.__fsLog = { req: 0, exit: 0 }; });
    await invite(p); await p.evaluate(() => window.__share.done()); await sleep(3400); s = await st(p);
    ok(!s.fix && !s.armed, "C. back as it was: nothing is set", s);
    await tapNeutral(p); s = await st(p);
    ok(s.log.req === 0 && s.log.exit === 0, "C. and the next tap changes nothing", s);

    // D. answered while the page was hidden (the friend's chat app in front)
    await p.evaluate(() => { window.__fsLog = { req: 0, exit: 0 }; });
    await invite(p);
    await p.evaluate(() => { window.__vis = "hidden"; window.__fs = false; window.__share.done(); }); await sleep(3400); s = await st(p);
    ok(!s.fix && s.armed, "D. answered while hidden: nothing decided yet, still watching", s);
    await p.evaluate(() => { window.__vis = "visible"; document.dispatchEvent(new Event("visibilitychange")); }); await sleep(400); s = await st(p);
    ok(s.fix, "D. visible again without full screen: the next tap is set to bring it back", s);
    await tapNeutral(p); s = await st(p);
    ok(s.fs && s.log.req === 1 && !s.fix, "D. the next tap enters full screen again", s);

    // E. the next tap is on the ⛶ key
    await p.evaluate(() => { window.__fsLog = { req: 0, exit: 0 }; });
    await invite(p); await p.setViewportSize({ width: VP.width, height: VP.height - 39 });
    await p.evaluate(() => window.__share.done()); await sleep(3400); s = await st(p);
    ok(s.fix, "E. (back shorter again)", s);
    const fb = await p.evaluate(() => { const e = document.getElementById("fsBtn"); const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, shown: b.width > 0 }; });
    if (fb.shown) { await p.touchscreen.tap(fb.x, fb.y); await sleep(500); s = await st(p);
      ok(!s.fix && !s.fs && s.log.exit === 1 && s.log.req === 0, "E. a tap on ⛶ does only what ⛶ does (leaves the full screen), the fix steps aside", s); }
    else ok(false, "E. the ⛶ key is on the home screen", fb);
    await p.setViewportSize(VP);
    await p.context().close();

    // F. Telegram: the chat picker instead of the share sheet
    const q = await open("tg", "#tgWebAppData=x&tgWebAppVersion=8.0&tgWebAppPlatform=android");
    await q.waitForFunction(() => TG && TG.onEvent, null, { timeout: 20000 }).catch(() => {});
    ok(await q.evaluate(() => !!TG && TG.isFullscreen === true), "F. (the fake Telegram is loaded, in its full screen)");
    await invite(q); let t = await q.evaluate(() => ({ links: window.__tg.links.length, share: window.__share.n, armed: !!FSK.armed, tg: FSK.tg }));
    ok(t.links === 1 && t.share === 0 && t.armed && t.tg, "F. 'Taklif qilish' opens Telegram's chat picker and Telegram's full screen is noted", t);
    await q.evaluate(() => { TG.isFullscreen = false; TG.__fire("fullscreenChanged"); TG.__fire("activated"); }); await sleep(3400);
    t = await q.evaluate(() => ({ fix: FSK.fix, req: window.__tg.req, exit: window.__tg.exit }));
    ok(t.fix && t.req === 0, "F. back from the picker without Telegram's full screen: the next tap is set to ask for it", t);
    await tapNeutral(q); t = await q.evaluate(() => ({ fix: FSK.fix, req: window.__tg.req, exit: window.__tg.exit, fs: TG.isFullscreen, web: window.__fsLog.req }));
    ok(!t.fix && t.req === 1 && t.exit === 0 && t.fs && t.web === 0, "F. the next tap asks Telegram for its full screen again (the page's own full screen is not used inside Telegram)", t);
    await invite(q); await q.evaluate(() => TG.__fire("activated")); await sleep(3400);
    t = await q.evaluate(() => ({ fix: FSK.fix, armed: !!FSK.armed, req: window.__tg.req }));
    ok(!t.fix && !t.armed && t.req === 1, "F. back from the picker as it was: nothing is set", t);
    await q.context().close();
  } catch (e) { fail++; console.log("FAIL: exception", e.message); }
  const mine = errs.filter(e => /FSK|fsShare|fsNow|share/i.test(e));
  ok(mine.length === 0, "no page errors from this code", mine);
  if (errs.length) console.log("(other page errors, not from this code:", errs.length, JSON.stringify(errs.slice(0, 4)) + ")");
  console.log(`pass ${pass}, fail ${fail}`);
  await b.close(); srv.kill(); process.exit(fail ? 1 : 0);
})();
