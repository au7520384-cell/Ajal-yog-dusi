// Store pictures and video for Yandex Games, made from the built game.
// usage: python3 ../make_yandex_build.py && node yandex_media.js [images | video ru|en | vertical ru|en]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'dist-yandex');
const OUT = path.join(__dirname, '..', 'dist-yandex-media');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webp': 'image/webp', '.wav': 'audio/wav', '.ogg': 'audio/ogg' };

const SDK = lang => `window.YaGames={init:async()=>({environment:{i18n:{lang:'${lang}'}},getStorage:async()=>localStorage})};`;

async function serve(context, lang) {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/sdk.js') return route.fulfill({ contentType: 'text/javascript', body: SDK(lang) });
    if (url.pathname === '/blank') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="fonts.css"><body style="margin:0">' });
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
    if (url.host !== 'game.local' || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: MIME[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
}

// Plays by itself: steers to the highest platform within reach and jumps.
const BOT = () => {
  clearInterval(window.__bot);
  window.__bot = setInterval(() => {
    if (!isGamePlaying || gameOver) return;
    const feet = player.y + player.h;
    let best = null;
    for (const p of platforms) {
      if (p.broken) continue;
      const rise = feet - p.y;
      if (rise > 6 && rise < 165 && (!best || p.floor > best.floor)) best = p;
    }
    if (!best) return;
    const dx = best.x + best.w / 2 - (player.x + player.w / 2);
    keys.left = dx < -12; keys.right = dx > 12;
    if (player.grounded && Math.abs(dx) < best.w / 2 + 70) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
  }, 25);
};

async function openGame(browser, lang, options) {
  const context = await browser.newContext(options);
  await serve(context, lang);
  await context.addInitScript(() => {
    if (localStorage.getItem('yx_demo')) return;
    localStorage.setItem('yx_demo', '1');
    localStorage.setItem('icyTowerOnboardSeen', '1');
    localStorage.setItem('it_owned_heroes', JSON.stringify([0, 1, 2, 3, 4, 5]));
    localStorage.setItem('it_coins', '38450');
  });
  const page = await context.newPage();
  await page.goto('https://game.local/');
  await page.waitForFunction(() => window.YX && YX.ready);
  await page.waitForTimeout(900);
  return { context, page };
}

const reload = async page => { await page.reload(); await page.waitForFunction(() => window.YX && YX.ready); await page.waitForTimeout(900); };
const useHero = async (page, id) => { await page.evaluate(id => { currentHeroId = id; saveGameDataNow(); }, id); await reload(page); };

async function climb(page, floor) {
  await page.click('#btn-play');
  await page.evaluate(BOT);
  const start = Date.now();
  while (Date.now() - start < 45000) {
    const state = await page.evaluate(() => ({ floor: highestFloor, over: gameOver }));
    if (state.floor >= floor) break;
    if (state.over) await page.click('#btn-restart');
    await page.waitForTimeout(150);
  }
}

async function screenshots(browser) {
  const sizes = { mobile: { viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 },
    'mobile-horizontal': { viewport: { width: 960, height: 540 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } };
  for (const lang of ['ru', 'en']) for (const [kind, options] of Object.entries(sizes)) {
    const dir = path.join(OUT, lang);
    fs.mkdirSync(dir, { recursive: true });
    const { context, page } = await openGame(browser, lang, options);
    const shot = name => page.screenshot({ path: path.join(dir, `${kind}-${name}.png`) });
    await shot('1-menu');
    await climb(page, 14); await page.waitForTimeout(120); await shot('2-game');
    await useHero(page, 3); await climb(page, 24); await page.waitForTimeout(120); await shot('3-game-ninja');
    await useHero(page, 5); await page.click('#btn-menu-shop'); await page.click('[data-hero="6"]'); await page.waitForTimeout(700); await shot('4-heroes');
    await page.click('#btn-close-shop'); await page.click('#btn-menu-spin'); await page.waitForTimeout(500); await shot('5-wheel');
    await context.close();
  }
}

// Icon and cover are composed from the game's own hero art and fonts.
async function artwork(browser) {
  const tower = `background:radial-gradient(circle at 50% 46%,#1a6a92 0,#0a2c44 38%,#04101c 78%)`;
  const hero = (file, style) => `<img src="assets/generated/${file}.png" style="position:absolute;filter:drop-shadow(0 8px 10px #0009);${style}">`;
  const ledge = (x, y, w, color) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:22px;border-radius:7px;background:linear-gradient(#e8fbff,${color} 26%,#0a3450);box-shadow:0 0 22px ${color}"></div>`;
  const render = async (lang, width, height, html, file) => {
    const context = await browser.newContext({ viewport: { width, height } });
    await serve(context, lang);
    const page = await context.newPage();
    await page.goto('https://game.local/blank');
    await page.evaluate(html => { document.body.innerHTML = html; }, html);
    await page.evaluate(async () => {
      await Promise.all([...document.images].map(im => im.decode()));
      await Promise.all(['800 italic 80px "Barlow Condensed"', '700 80px Oswald'].map(f => document.fonts.load(f, 'ABЖЯ40')));
      await document.fonts.ready;
    });
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file });
    await context.close();
  };
  const frame = (width, height, inner) => `<div style="position:relative;width:${width}px;height:${height}px;overflow:hidden;${tower}">${inner}</div>`;
  // icon: one hero, no words, everything important inside the central safe circle
  const icon = scale => frame(512, 512,
    `<div style="position:absolute;inset:0;transform:scale(${scale})">${ledge(40, 432, 190, '#22b8ff')}${ledge(330, 118, 150, '#ffb52e')}${ledge(30, 190, 120, '#b05cff')}${ledge(150, 455, 250, '#22b8ff')}` +
    hero('hero-00-jump', 'left:100px;top:34px;height:420px') + '</div>');
  await render('en', 512, 512, icon(1), path.join(OUT, 'icon-512.png'));
  await render('en', 512, 512, icon(0.8), path.join(OUT, 'icon-maskable-512.png'));
  for (const [lang, first, second] of [['ru', 'НЕОНОВАЯ<br>БАШНЯ', '40 ГЕРОЕВ'], ['en', 'NEON<br>TOWER', '40 HEROES']]) {
    const title = `<div style="position:absolute;left:34px;top:${lang === 'ru' ? 66 : 54}px;width:440px;font-family:'Barlow Condensed','Oswald',sans-serif;font-style:italic;font-weight:800;` +
      `color:#dff7ff;line-height:1.02;font-size:${lang === 'ru' ? 92 : 128}px;text-shadow:0 0 26px #19b5ff,0 6px 0 #07476b,0 0 4px #000">${first}` +
      `<div style="font-size:${lang === 'ru' ? 58 : 66}px;color:#ffd84d;text-shadow:0 0 18px #ff9d00,0 4px 0 #6b3b00;margin-top:12px">${second}</div></div>`;
    await render(lang, 800, 470, frame(800, 470,
      ledge(468, 424, 300, '#22b8ff') + ledge(384, 352, 118, '#b05cff') + ledge(690, 150, 130, '#ffb52e') +
      hero('hero-06', 'left:396px;top:210px;height:150px') + hero('hero-12', 'left:676px;top:12px;height:146px') +
      hero('hero-00-jump', 'left:490px;top:58px;height:382px') + hero('hero-03', 'left:700px;top:286px;height:142px') + title),
      path.join(OUT, lang, 'cover-800x470.png'));
  }
}

// A play session: desktop 16:9, or a phone held upright 9:16.
async function video(browser, lang, upright) {
  const size = upright ? { width: 720, height: 1280 } : { width: 1280, height: 720 };
  const name = `${upright ? 'vertical' : 'horizontal'}-${lang}`, raw = path.join(OUT, 'raw-' + name);
  const { context, page } = await openGame(browser, lang, { viewport: size, recordVideo: { dir: raw, size }, hasTouch: upright, isMobile: upright });
  const started = Date.now();
  await page.evaluate(() => { currentHeroId = 0; saveGameDataNow(); });
  await reload(page);
  const trim = (Date.now() - started) / 1000;
  await page.waitForTimeout(1500);
  await climb(page, 0); await page.waitForTimeout(8000);
  await useHero(page, 3); await climb(page, 0); await page.waitForTimeout(6500);
  await useHero(page, 5); await page.click('#btn-menu-shop'); await page.waitForTimeout(800);
  for (const id of [6, 8, 20, 39]) { await page.click(`[data-hero="${id}"]`); await page.waitForTimeout(900); }
  const clip = page.video();
  await context.close();
  fs.copyFileSync(await clip.path(), path.join(OUT, name + '.webm'));
  fs.writeFileSync(path.join(OUT, name + '.trim'), trim.toFixed(2));
  fs.rmSync(raw, { recursive: true, force: true });
}

(async () => {
  const what = process.argv[2] || 'images';
  const browser = await chromium.launch();
  if (what === 'video' || what === 'vertical') await video(browser, process.argv[3] || 'ru', what === 'vertical');
  else { await artwork(browser); await screenshots(browser); }
  await browser.close();
  console.log('done:', OUT);
})();
