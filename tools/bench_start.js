#!/usr/bin/env node
// How fast the game starts and its menus open (the owner, Dec 17: "oyinga kirishlarini tezlatishimiz menyularni tezroq ishlaydigon qilishimiz kerak hechnarsani oʻzgartirmasdan").
//   node tools/bench_start.js      (B8_ROOT=<repo copy> PORT=8395 RATE=4 RUNS=3 OUT=<file.json> SKIN=<table skin id>; about 4 minutes; needs the server's node_modules)
// The web/ build served by the real server (a fresh DATA_DIR), the CPU slowed RATE x (a mid / low phone), warm visits (the first visit fills the caches). Per visit:
//  boot: ms from the navigation to the boot logo gone (wall), the long tasks of the first ~10 s (start+duration, sum, max), frames per second of the idle home screen and its worst frame,
//        and how many frames of the demo match behind the menus were drawn there (sprFrame);  menus: ms from a real tap on the home button to the screen painted (two frames);
//  match: a bot match started from the home screen: ms to its first frame and the long tasks of its first 3 s.  SUMMARY: the median of the visits.
// To compare two commits: a worktree of the old one (git worktree add --detach <dir> <commit>; link server/node_modules), then B8_ROOT=<dir> PORT=8401 and the current tree with PORT=8402, one after the other.
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, '..'), RATE = +process.env.RATE || 4, RUNS = +process.env.RUNS || 2, P = +process.env.PORT || 8395;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'b8bench-'));
  const srv = spawn('node', [path.join(ROOT, 'server', 'server.js')], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: 'ignore' }); await sleep(2500);
  const out = { boot: [], menus: {}, match: [] };
  try {
    const b = await chromium.launch();
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'en-US' });
    const SKIN = JSON.stringify(process.env.SKIN || null);
    await ctx.addInitScript(`
      if (!localStorage.getItem('billiard8v2')) localStorage.setItem('billiard8v2', JSON.stringify({ name: 'Alex', tutDone: true, games: 60, lang: 'en', genderAsked: true, gender: 'm', tableSkin: ${SKIN} }));
      localStorage.setItem('b8_assets', localStorage.getItem('b8_assets') || 'x'); localStorage.setItem('b8_hd', 'off');
      window.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
      addEventListener('pointerdown', e => { window.__tap = e.timeStamp; }, true);
    `);
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('pageerror', e.message.slice(0, 160)));
    const ready = () => p.waitForFunction(() => !document.getElementById('boot') && typeof profile !== 'undefined', null, { timeout: 600000 });
    await p.goto(`http://localhost:${P}/`); await ready(); await sleep(6000);   // first visit fills the caches
    const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    for (let run = 0; run < RUNS; run++) {
      const t0 = Date.now(); await p.goto(`http://localhost:${P}/`, { waitUntil: 'commit' }); await ready(); const wall = Date.now() - t0;
      const goneAt = await p.evaluate(() => performance.now());
      await sleep(5000);
      const r = await p.evaluate(g => { const lt = window.__lt; return { lt: lt.filter(x => x[1] >= 50).map(x => x.join('+')).slice(0, 14), ltSum: lt.reduce((s, x) => s + x[1], 0), ltMax: lt.reduce((m, x) => Math.max(m, x[1]), 0), ltAfter: lt.filter(x => x[0] > g).reduce((s, x) => s + x[1], 0) }; }, goneAt);
      // idle home: frames the page delivers in 3 s and how many demo frames were drawn
      await p.evaluate(() => { try { closeModal(); } catch (e) {} });
      await sleep(1500);
      const idle = await p.evaluate(() => new Promise(res => { const f0 = sprFrame; let n = 0, worst = 0, last = performance.now(); const t0 = last; const lp = t => { n++; worst = Math.max(worst, t - last); last = t; if (t - t0 < 3000) requestAnimationFrame(lp); else res({ fps: Math.round(n / 3), worst: Math.round(worst), demoFrames: sprFrame - f0 }); }; requestAnimationFrame(lp); }));
      out.boot.push({ wall, ...r, ...idle });
      console.log('boot', JSON.stringify(out.boot[out.boot.length - 1]));
      // menus: tap the real buttons on the home screen
      for (const [id, sel] of [['shop', '[data-go="shop"]'], ['mini', '[data-go="mini"]'], ['rewards', '#home [data-go="rewards"]'], ['friendsScr', '#home [data-go="friendsScr"]'], ['leader', '[data-go="leader"]'], ['settingsScr', '[data-go="settingsScr"]'], ['passScr', '[data-go="passScr"]'], ['clubsScr', '[data-go="clubsScr"]'], ['inbox', '#home [data-go="inbox"]']]) {
        await p.evaluate(() => { try { closeModal(); } catch (e) {} toMenu('home'); }); await sleep(2500);
        const box = await p.evaluate(sel => { const e = [...document.querySelectorAll(sel)].find(x => { const r = x.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(x).visibility !== 'hidden'; }); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
        if (!box) { console.log('no button', id); continue; }
        await p.evaluate(id => { window.__tap = 0; window.__opened = new Promise(res => { const chk = () => { const s = document.getElementById(id); if (s && s.classList.contains('on') && window.__tap) requestAnimationFrame(() => requestAnimationFrame(() => res(performance.now() - window.__tap))); else setTimeout(chk, 2); }; chk(); }); }, id);
        await p.touchscreen.tap(box.x, box.y);
        const ms = await p.evaluate(() => Promise.race([window.__opened, new Promise(r => setTimeout(() => r(-1), 20000))]));
        (out.menus[id] = out.menus[id] || []).push(Math.round(ms));
      }
      console.log('menus', JSON.stringify(out.menus));
      // entering a match (a bot match from the home screen)
      await p.evaluate(() => { try { closeModal(); } catch (e) {} toMenu('home'); }); await sleep(2500);
      const m = await p.evaluate(() => new Promise(res => { const n0 = window.__lt.length, t0 = performance.now(); startMatch('ai', CITIES[1], botPlayer(1, 4)); const ts = performance.now() - t0; requestAnimationFrame(() => requestAnimationFrame(() => { const first = performance.now() - t0; setTimeout(() => { const lt = window.__lt.slice(n0); res({ sync: Math.round(ts), firstFrame: Math.round(first), lt3s: lt.reduce((s, x) => s + x[1], 0), ltMax: lt.reduce((m, x) => Math.max(m, x[1]), 0) }); }, 3000); })); }));
      out.match.push(m); console.log('match', JSON.stringify(m));
    }
    const sum = { bootWall: med(out.boot.map(x => x.wall)), ltSum: med(out.boot.map(x => x.ltSum)), ltMax: med(out.boot.map(x => x.ltMax)), ltAfterBoot: med(out.boot.map(x => x.ltAfter)), homeFps: med(out.boot.map(x => x.fps)), homeWorst: med(out.boot.map(x => x.worst)), demoFrames: med(out.boot.map(x => x.demoFrames)), menus: Object.fromEntries(Object.entries(out.menus).map(([k, v]) => [k, med(v)])), matchFirst: med(out.match.map(x => x.firstFrame)), matchLt: med(out.match.map(x => x.lt3s)) };
    console.log('SUMMARY', JSON.stringify(sum));
    if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify({ sum, out }, null, 1));
    await b.close();
  } finally { srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
})().catch(e => { console.error(e); process.exit(1); });
