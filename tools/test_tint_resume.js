#!/usr/bin/env node
// The start of the game got faster (Dec 17 (3)) without changing a pixel:   node tools/test_tint_resume.js   (B8_ROOT=<repo copy>; about 2 minutes, no game server)
//  - the launch VIP window's table: its colouring (the 1.6 s block of a 4x slower phone) is begun in ~8 ms slices while the home screen comes up and the window finishes what is left (tintedTable takes over the
//    same generator: TINT_RUN): the window's picture must be the same as one made at once, and so must a colouring begun in slices and finished at once after 30 / 120 / 400 ms;
//  - the 🎤 -> microphone picture pass no longer reads the body's textContent (the page's own 20 MB script): no bare 🎤 may be left, and a new one is still wrapped.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); s.end(); } else { s.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); s.end(d); } }); }).listen(8399);
  const b = await chromium.launch(); let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + m + (x !== undefined ? ' ' + JSON.stringify(x) : '')); };
  for (const rate of [1, 4]) {
    const ctx = await b.newContext({ viewport: { width: 915, height: 413 }, isMobile: true, hasTouch: true, locale: 'en-US' }), p = await ctx.newPage();
    await p.addInitScript(`localStorage.setItem('billiard8v2', JSON.stringify({ name: 'Logistika', tutDone: true, games: 60, genderAsked: true, gender: 'm', lang: 'en', coins: 50000, tableSkin: 'vs_3' }))`);
    await p.route(u => !/localhost/.test(String(u)), r => r.abort());
    const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (/^tint/.test(m.text())) errs.push(m.text()); });
    const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    await p.goto('http://localhost:8399/index.html', { waitUntil: 'commit' });
    await p.waitForFunction(() => document.getElementById('modal') && document.getElementById('modal').classList.contains('on') && document.querySelector('.hwin, .vipbox'), null, { timeout: 120000 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const r = await p.evaluate(async () => {
      const hash = cv => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let h = 2166136261; for (let i = 0; i < d.length; i += 7) h = Math.imul(h ^ d[i], 16777619); return cv.width + 'x' + cv.height + ':' + (h >>> 0); };
      const P = VOP(), o = P[vipPage % P.length], t = o.tiers[(vipSel[o.id] | 0) % o.tiers.length], tb = t.table ? tableById(t.table) : null;
      if (!tb) return { none: o.id };
      const look = tintLook(tb), K = tintKeyOf(look), pic = [...document.querySelectorAll('#modal .hcol img, #modal .vitem img')].find(e => /^data:image\/jpeg/.test(e.getAttribute('src') || '')), url1 = pic && pic.getAttribute('src'), inWin = !!(pic && pic.complete && pic.naturalWidth > 100 && pic.offsetWidth > 20);   // (read from the window itself: the cache tblThumbs is emptied when a sharper photo arrives, on a slow phone before this line runs)
      delete tblThumbs[tb.id]; delete TINT_TBL[K]; const url2 = tableThumb(tb);
      const fresh = hash(TINT_TBL[K]); delete TINT_TBL[K];
      const half = [];
      for (const ms of [30, 120, 400]) {   // begun in slices, finished at once after ms
        const pr = tintSlices(look); await new Promise(r => setTimeout(r, ms)); const running = !!TINT_RUN[K] && !TINT_TBL[K]; const cv = tintedTable(look); half.push([ms, running, hash(cv) === fresh]); await pr; delete TINT_TBL[K];
      }
      const EM = '\u{1F3A4}', w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let left = 0; for (let n; (n = w.nextNode());) { const pt = n.parentNode; if (pt && !/^(SCRIPT|STYLE|TEXTAREA|OPTION|TITLE|NOSCRIPT)$/.test(pt.tagName) && n.nodeValue.includes(EM)) left++; }
      const dv = document.createElement('div'); dv.textContent = 'a ' + EM + ' b'; document.body.appendChild(dv); await new Promise(r => setTimeout(r, 50)); const added = !!dv.querySelector('.mico') && !dv.textContent.includes(EM) === false; const addedOk = !!dv.querySelector('.mico'); dv.remove();
      return { addedOk, id: tb.id, page: o.id, inWin, same: url1 === url2, half, micoLeft: left, mico: document.querySelectorAll('.mico').length, run: Object.keys(TINT_RUN).length };
    });
    console.log('rate', rate, JSON.stringify(r));
    ok(r.inWin, `${rate}x: the launch VIP window shows the table picture`);
    ok(r.same, `${rate}x: its picture (colouring begun in slices, finished by the window) is the same as one made at once`);
    ok(r.half && r.half.every(h => h[2]), `${rate}x: begun in slices and finished at once after 30 / 120 / 400 ms: the same pixels`, r.half);
    ok(r.half && r.half.some(h => h[1]), `${rate}x: (at least one of them was really half done)`);
    ok(r.micoLeft === 0 && r.addedOk, `${rate}x: every 🎤 in the page is the microphone picture (and a new one is wrapped too)`, [r.micoLeft, r.mico, r.addedOk]);
    ok(!errs.length, `${rate}x: no page errors`, errs.slice(0, 3));
    await ctx.close();
  }
  console.log(`pass ${pass}, fail ${fail}`); await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
