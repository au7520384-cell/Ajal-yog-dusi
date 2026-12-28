/* Yandex build: the look. The game's own coin everywhere, menu cards, and reasons to unlock the next hero.
   Loaded after yandex.js. Everything added here is pictures and numbers, so there is nothing to translate. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const q = selector => document.querySelector(selector);

  const coin = new Image();
  coin.src = 'art/coin.webp';
  YX.coin = coin;

  const element = (tag, className, html = '') => {
    const el = document.createElement(tag);
    el.className = className;
    el.innerHTML = html;
    return el;
  };

  /* ---------- every ◉ in a text becomes the coin ---------- */
  function coinify(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const found = [];
    for (let node = walker.currentNode; node; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE && node.nodeValue.includes('◉')) found.push(node);
    }
    for (const node of found) {
      const pieces = document.createDocumentFragment();
      node.nodeValue.split('◉').forEach((part, i) => {
        if (i) pieces.append(element('i', 'coin-ic'));
        if (part) pieces.append(part);
      });
      node.replaceWith(pieces);
    }
  }
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData') coinify(record.target);
      else record.addedNodes.forEach(coinify);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  coinify(document.body);

  /* ---------- reward windows show the pile of coins ---------- */
  const baseMessage = showMsg;
  showMsg = function (text, icon) {
    const box = $('custom-msg-icon');
    box.classList.toggle('yx-pile', icon === '🎉');
    baseMessage(text, icon);
    if (icon === '🎉') box.textContent = '';
  };
  const jackpotIcon = $('jackpot-win-modal').firstElementChild;
  jackpotIcon.textContent = '';
  jackpotIcon.className = 'yx-pile';

  /* ---------- main menu: coin balance and the next hero to unlock ---------- */
  const balance = element('div', '', '<i class="coin-ic"></i><b></b>');
  balance.id = 'menu-coins';
  q('.menu-topline').insertBefore(balance, $('btn-menu-sett'));

  const next = element('button', '', '<span class="ring"><span class="face"></span></span><span class="padlock"></span><span class="price"><i class="coin-ic"></i><b></b></span>');
  next.id = 'next-hero';
  next.type = 'button';
  q('.hero-showcase').append(next);

  const short = n => n >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? +(n / 1e3).toFixed(1) + 'K' : String(n);
  const nextHero = () => HEROES.filter(h => !ownedHeroes.includes(h.id)).sort((a, b) => a.coins - b.coins)[0];
  let shown = '';
  function updateMenu() {
    $('btn-menu-spin').classList.toggle('ready', Date.now() - lastSpinTime >= 86400000);
    const hero = nextHero();
    const state = [totalCoins, hero?.id, currentLang].join();
    if (state === shown) return;
    shown = state;
    balance.querySelector('b').textContent = totalCoins.toLocaleString(YX.locale());
    next.hidden = !hero;
    if (!hero) return;
    next.dataset.next = hero.id;
    next.setAttribute('aria-label', hero.name);
    next.querySelector('.face').style.backgroundImage = `url(assets/generated/hero-${String(hero.id).padStart(2, '0')}.png)`;
    next.querySelector('b').textContent = short(hero.coins);
    next.style.setProperty('--part', Math.min(1, totalCoins / hero.coins));
    next.classList.toggle('ready', totalCoins >= hero.coins);
  }
  next.onclick = () => {
    const id = next.dataset.next;
    $('btn-menu-shop').click();
    const card = q(`.modern-hero-card[data-hero="${id}"]`), grid = $('shop-items-container');
    if (!card) return;
    card.click();
    grid.scrollTop = card.offsetTop - grid.offsetTop;
  };
  const baseCoinsUI = updateCoinsUI;
  updateCoinsUI = function () { baseCoinsUI(); updateMenu(); };
  setInterval(updateMenu, 500);

  /* ---------- hero collection: how far the player is from a locked hero ---------- */
  const meter = element('div', 'yx-meter', '<i></i>');
  meter.hidden = true;
  $('preview-hero-action').after(meter);
  YX.onPreview = (hero, owned) => {
    meter.hidden = owned;
    if (!owned) meter.firstElementChild.style.width = Math.min(100, totalCoins / hero.coins * 100) + '%';
  };

  /* the footnote gets its own box, so long languages can shrink inside the capsule */
  const note = q('.menu-footnote'), words = element('b', '');
  words.textContent = note.lastChild.textContent.trim();
  note.lastChild.replaceWith(words);

  /* ---------- headers that have their own emblem drop the emoji ---------- */
  const baseLanguage = applyCurrentLanguage;
  applyCurrentLanguage = function () {
    baseLanguage();
    for (const id of ['lbl-shop-header', 'lbl-lead-header', 'lbl-spin-header']) {
      $(id).textContent = $(id).textContent.replace(/^[^\p{L}\p{N}]+/u, '');
    }
    shown = '';
    updateMenu();
  };

  /* ---------- lucky wheel ---------- */
  const baseSpinUI = updateSpinUI;
  updateSpinUI = function () {
    baseSpinUI();
    $('btn-do-spin').classList.toggle('ad', Date.now() - lastSpinTime < 86400000);
  };
  const canvas = $('spin-canvas');
  canvas.width = canvas.height = 480;
  const colours = [['#5fd2ff', '#1672d6'], ['#d28cff', '#7526c4'], ['#4ff0d0', '#0c8f86'],
    ['#ffd45a', '#e07a00'], ['#ff9a4d', '#d2431a'], ['#ff6b8d', '#c11245']];
  drawWheel = function () {
    const g = canvas.getContext('2d'), count = spinSlices.length, arc = Math.PI * 2 / count;
    const disc = (radius, fill) => { g.beginPath(); g.arc(0, 0, radius, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); };
    const gold = () => {
      const fill = g.createLinearGradient(0, -120, 0, 120);
      fill.addColorStop(0, '#fff0a8'); fill.addColorStop(0.5, '#ffb81f'); fill.addColorStop(1, '#a86200');
      return fill;
    };
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, 240, 240);
    g.translate(120, 120);
    disc(120, gold());
    disc(108, '#0a1650');
    for (let i = 0; i < count; i++) {
      const start = wheelAngle + i * arc;
      const fill = g.createRadialGradient(0, 0, 10, 0, 0, 106);
      fill.addColorStop(0, colours[i][0]); fill.addColorStop(1, colours[i][1]);
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 106, start, start + arc); g.closePath();
      g.fillStyle = fill; g.fill();
      g.strokeStyle = '#ffe08a'; g.lineWidth = 2; g.stroke();
      g.save();
      g.rotate(start + arc / 2);
      g.font = "800 15px 'Barlow Condensed', 'Oswald', Arial, sans-serif";
      g.textAlign = 'right'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const amount = spinSlices[i].val.toLocaleString(YX.locale());
      g.lineWidth = 3; g.strokeStyle = '#1a0b33aa'; g.strokeText(amount, 82, 0);
      g.fillStyle = '#fff'; g.fillText(amount, 82, 0);
      if (coin.naturalWidth) g.drawImage(coin, 85, -10, 20, 20);
      g.restore();
    }
    const blink = Math.floor(wheelAngle * 4) & 1;
    for (let i = 0; i < 18; i++) {
      g.save(); g.rotate(i * Math.PI / 9);
      g.beginPath(); g.arc(114, 0, 2.6, 0, Math.PI * 2);
      g.fillStyle = (i & 1) === blink ? '#fffdf0' : '#ffef8a'; g.shadowColor = '#fff6c0'; g.shadowBlur = (i & 1) === blink ? 8 : 0;
      g.fill(); g.restore();
    }
    disc(29, gold());
    disc(24, '#0d2a8c');
    if (coin.naturalWidth) g.drawImage(coin, -23, -23, 46, 46);
    g.setTransform(1, 0, 0, 1, 0, 0);
  };
  coin.addEventListener('load', () => drawWheel());
})();
