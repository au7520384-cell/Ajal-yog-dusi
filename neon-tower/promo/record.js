// usage: node record.js <game_dir> <out_dir>   -> <out_dir>/raw.webm and trim.txt (seconds to cut at the start)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const root = process.argv[2], out = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };

const BOT = () => {
  if (window.__bot) clearInterval(window.__bot);
  const press = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
  window.__bot = setInterval(() => {
    if (typeof isGamePlaying === 'undefined' || !isGamePlaying) return;
    if (gameOver) { document.getElementById('btn-restart').click(); return; }
    const feet = player.y + player.h;
    let best = null;
    for (const p of platforms) {
      if (p.broken) continue;
      const dy = feet - p.y;
      if (dy > 6 && dy < 165) { if (!best || p.floor > best.floor) best = p; }
    }
    if (!best) return;
    const dx = best.x + best.w / 2 - (player.x + player.w / 2);
    keys.left = dx < -12; keys.right = dx > 12;
    if (player.grounded && Math.abs(dx) < best.w / 2 + 70) press('Space');
  }, 25);
};

const CAPTION = (text, sub, pos) => {
  let el = document.getElementById('__cap');
  if (!el) {
    const st = document.createElement('style');
    st.textContent = `#__cap{position:fixed;left:0;right:0;top:15%;text-align:center;z-index:99999;pointer-events:none;font-family:Inter,Arial,sans-serif;color:#fff}
      #__cap b{display:block;font-weight:900;font-size:40px;letter-spacing:1px;text-shadow:0 0 20px #19b5ff,0 4px 0 #06334f,0 0 6px #000;animation:capin .45s cubic-bezier(.2,1.6,.4,1)}
      #__cap i{display:block;margin-top:6px;font-style:normal;font-weight:700;font-size:20px;color:#ffe27a;text-shadow:0 2px 6px #000}
      @keyframes capin{from{transform:scale(.4);opacity:0}to{transform:scale(1);opacity:1}}`;
    document.head.appendChild(st);
    el = document.createElement('div'); el.id = '__cap'; document.body.appendChild(el);
  }
  el.style.top = pos === 'low' ? '60%' : '17%';
  el.innerHTML = text ? `<b>${text}</b>${sub ? `<i>${sub}</i>` : ''}` : '';
  const bb = el.querySelector('b');
  if (bb && pos) { bb.style.fontSize = '32px'; bb.style.whiteSpace = 'nowrap'; }
  el.style.top = pos === 'low' ? '58%' : pos === 'bottom' ? '83%' : '17%';
};

const END = () => {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:radial-gradient(circle at 50% 40%,#0f4666,#04101a 70%);color:#fff;font-family:Inter,Arial,sans-serif;text-align:center;opacity:0;transition:opacity .6s';
  d.innerHTML = '<div style="font-weight:900;font-size:58px;letter-spacing:2px;text-shadow:0 0 28px #19b5ff,0 5px 0 #06334f">NEON TOWER</div>'
    + '<div style="font-weight:800;font-size:26px;color:#ffe27a">40 HEROES · ENDLESS CLIMB</div>'
    + '<div style="margin-top:18px;font-weight:700;font-size:22px">No ads · Plays offline</div>'
    + '<div style="font-weight:700;font-size:22px;color:#8fd9ff">Android · Windows · Linux</div>'
    + '<div style="margin-top:26px;padding:12px 28px;border-radius:14px;background:#fa5c5c;font-weight:900;font-size:26px">Get it on itch.io</div>';
  document.body.appendChild(d);
  requestAnimationFrame(() => { d.style.opacity = 1; });
};

(async () => {
  const browser = await chromium.launch();
  const t0 = Date.now();
  const ctx = await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 1, recordVideo: { dir: out, size: { width: 540, height: 960 } } });
  const page = await ctx.newPage();
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.host === 'game.local') {
      const f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
      if (fs.existsSync(f)) return route.fulfill({ body: fs.readFileSync(f), contentType: MIME[path.extname(f)] || 'application/octet-stream' });
      return route.fulfill({ status: 404, body: '' });
    }
    return route.abort();
  });
  const cap = (t, s, pos) => page.evaluate(([t, s, pos]) => window.__capFn(t, s, pos), [t, s, pos]);
  const prep = async () => { await page.evaluate(`window.__capFn = ${CAPTION.toString()}`); };
  await page.goto('https://game.local/index.html'); await page.waitForTimeout(2500);
  // set up a rich save: every hero owned, plenty of coins
  await page.evaluate(() => { ownedHeroes = HEROES.map(h => h.id); currentHeroId = 0; totalCoins = 38450; saveGameDataNow(); });
  await page.reload(); await page.waitForTimeout(2500);
  const trim = (Date.now() - t0) / 1000;
  await prep();
  // scene 1: menu
  await cap('CLIMB. COMBO. CONQUER.', 'Free your inner hero', 'low'); await page.waitForTimeout(2400);
  await cap('', '');
  // scene 2: classic hero
  await page.click('#btn-play'); await page.waitForTimeout(900); await page.evaluate(BOT);
  await cap('CHAIN COMBOS', 'Jump higher, score bigger'); await page.waitForTimeout(3800);
  await cap('BOOST PADS', 'Rocket to the next floor'); await page.waitForTimeout(3400);
  // scene 3: ninja
  await page.evaluate(() => { clearInterval(window.__bot); keys.left = keys.right = false; currentHeroId = 3; saveGameDataNow(); });
  await page.reload(); await page.waitForTimeout(1400); await prep();
  await cap('SHADOW NINJA', 'Hero #4 of 40', 'low'); await page.waitForTimeout(1300);
  await page.click('#btn-play'); await page.waitForTimeout(700); await page.evaluate(BOT);
  await cap('40 UNIQUE HEROES', 'Ninja · Wizard · Viking · Robot…'); await page.waitForTimeout(5200);
  // scene 4: wizard
  await page.evaluate(() => { clearInterval(window.__bot); keys.left = keys.right = false; currentHeroId = 12; saveGameDataNow(); });
  await page.reload(); await page.waitForTimeout(1400); await prep();
  await cap('WIZARD OF ARCANA', 'Hero #13 of 40', 'low'); await page.waitForTimeout(1300);
  await page.click('#btn-play'); await page.waitForTimeout(700); await page.evaluate(BOT);
  await cap('EVERY HERO IS DIFFERENT', 'Speed · Jump height · Coin bonus'); await page.waitForTimeout(5200);
  // scene 5: shop
  await page.evaluate(() => { clearInterval(window.__bot); keys.left = keys.right = false; currentHeroId = 6; saveGameDataNow(); });
  await page.reload(); await page.waitForTimeout(1200); await prep();
  await page.evaluate(() => { document.getElementById('btn-open-shop').click(); });
  await page.waitForTimeout(700);
  await cap('COLLECT THEM ALL', 'Earn coins to unlock every hero', 'bottom');
  await page.evaluate(async () => {
    const sc = [...document.querySelectorAll('#shop-modal *')].find(e => e.scrollHeight > e.clientHeight + 40 && getComputedStyle(e).overflowY !== 'visible');
    if (sc) { const h = sc.scrollHeight - sc.clientHeight; for (let i = 0; i <= 60; i++) { sc.scrollTop = h * i / 60; await new Promise(r => setTimeout(r, 55)); } }
  });
  await page.waitForTimeout(500);
  // scene 6: end card
  await page.evaluate(END); await page.waitForTimeout(3000);
  fs.writeFileSync(path.join(out, 'trim.txt'), String(trim));
  const vid = page.video();
  await ctx.close();
  const p = await vid.path();
  fs.copyFileSync(p, path.join(out, 'raw.webm'));
  console.log('recorded; trim', trim.toFixed(1), 's ->', path.join(out, 'raw.webm'));
  await browser.close();
})();
