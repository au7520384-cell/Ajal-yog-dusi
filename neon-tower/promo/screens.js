// usage: node screens.js <game_dir> <out_dir>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const root = process.argv[2], out = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };

const BOT = () => {
  if (window.__bot) clearInterval(window.__bot);
  const press = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
  window.__bot = setInterval(() => {
    if (!isGamePlaying || gameOver) return;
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

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, hasTouch: true });
  const page = await ctx.newPage();
  const logs = [];
  page.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.host === 'game.local') {
      const f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
      if (fs.existsSync(f)) return route.fulfill({ body: fs.readFileSync(f), contentType: MIME[path.extname(f)] || 'application/octet-stream' });
      return route.fulfill({ status: 404, body: '' });
    }
    return route.abort();
  });
  const load = async () => { await page.goto('https://game.local/index.html'); await page.waitForTimeout(2500); };
  const setHero = async (id) => {
    await page.evaluate((id) => { ownedHeroes = HEROES.map(h => h.id); currentHeroId = id; totalCoins = 38450; saveGameDataNow(); }, id);
    await page.reload(); await page.waitForTimeout(2500);
  };
  const shot = (name) => page.screenshot({ path: path.join(out, name + '.png') });
  const play = async () => { await page.click('#btn-play'); await page.waitForTimeout(1200); await page.evaluate(BOT); };
  const climb = async (floor, ms = 60000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const s = await page.evaluate(() => ({ f: highestFloor, over: gameOver, playing: isGamePlaying }));
      if (s.f >= floor) return s.f;
      if (s.over) { await page.evaluate(() => document.getElementById('btn-restart').click()); await page.waitForTimeout(800); await page.evaluate(BOT); }
      await page.waitForTimeout(400);
    }
    return await page.evaluate(() => highestFloor);
  };

  await load();
  await shot('1-menu');
  // 2: classic hero climbing
  await play();
  console.log('classic reached', await climb(14));
  await shot('2-classic-climb');
  // 3: ninja higher
  await setHero(3); await play();
  console.log('ninja reached', await climb(26));
  await shot('3-ninja-climb');
  // 4: wizard
  await setHero(12); await play();
  console.log('wizard reached', await climb(32));
  await shot('4-wizard-climb');
  // 5: hero shop
  await page.evaluate(() => { clearInterval(window.__bot); keys.left = keys.right = false; });
  await setHero(6);
  await page.evaluate(() => { document.getElementById('btn-open-shop').click(); });
  await page.waitForTimeout(1200);
  await shot('5-heroes');
  await page.evaluate(() => { document.getElementById('btn-close-shop').click(); });
  // 6: daily wheel
  await page.evaluate(() => { document.getElementById('btn-open-spin').click(); });
  await page.waitForTimeout(1200);
  await shot('6-wheel');
  console.log('errors:', logs);
  await browser.close();
})();
