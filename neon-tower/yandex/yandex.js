/* Yandex Games layer, loaded after the game: texts, ads, records, gameplay events and screen fit. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const q = selector => document.querySelector(selector);
  const t = (key, vars) => YX.t(key, vars);
  const text = (el, value) => { if (el) el.textContent = value; };
  const upper = value => value.toLocaleUpperCase(YX.locale());

  for (const code of YX.codes) TRANSLATIONS[code] = Object.assign(TRANSLATIONS[code] || {}, YX.engineDict(code));

  /* ---------- texts ---------- */
  function nameThings() {
    HEROES.forEach(h => { h.name = YX.hero(h.id); });
    BOSSES.forEach((b, i) => { b.name = YX.boss(i); });
    PLATFORM_THEMES.forEach((theme, i) => { theme.name = t('zone', { n: i + 1 }); });
    MILESTONES.forEach(m => { m.title = t('jpReached', { floor: m.floor }); });
  }

  function applyTexts() {
    document.title = t('title');
    q('.edition-chip').lastChild.textContent = ' ' + t('edition');
    text(q('.menu-eyebrow'), t('eyebrow'));
    text(q('.modern-logo'), upper(t('name1')));
    text(q('.modern-subtitle'), upper(t('name2')));
    text(q('.menu-description'), t('tagline'));
    for (const [id, label, sub] of [['btn-menu-shop', 'mHeroes', 'mHeroesSub'], ['btn-menu-lead', 'mLead', 'mLeadSub'], ['btn-menu-spin', 'mSpin', 'mSpinSub']]) {
      text($(id).querySelectorAll('span')[1], t(label));
      text($(id).querySelector('small'), t(sub));
    }
    q('.menu-footnote').lastChild.textContent = t('footnote');
    const pauseBox = $('modern-pause-modal');
    text(pauseBox.querySelector('.modal-kicker'), t('pauseKicker'));
    text(pauseBox.querySelector('h2'), t('pauseTitle'));
    text(pauseBox.querySelector('p'), t('pauseText'));
    text($('modern-resume'), '▶ ' + t('resume'));
    text($('modern-menu'), t('menu'));
    text($('modern-gameover-menu'), t('menu'));
    text($('boss-attack-btn'), '⚔️ ' + t('attack'));
    text($('boss-victory-text').firstElementChild, '🎉 ' + t('victory'));
    text(q('#hero-preview .modal-kicker'), t('yourHero'));
    text(q('.hero-grid-heading span'), t('explore'));
    text($('menu-hero-name'), upper(YX.hero(currentHeroId)));
    $('menu-hero').setAttribute('aria-label', YX.hero(currentHeroId));
    $('btn-menu-sett').setAttribute('aria-label', t('settings'));
    $('menu-change-hero').setAttribute('aria-label', t('mHeroes'));
    $('modern-pause').setAttribute('aria-label', t('pause'));
    text(q('#privacy-modal .modal-header>button'), '✕ ' + t('close'));
    text($('custom-msg-ok'), t('ok'));
    text($('custom-msg-cancel'), t('cancel'));
  }

  const baseApplyLanguage = applyCurrentLanguage;
  applyCurrentLanguage = function () {
    YX.lang = currentLang;
    document.documentElement.lang = currentLang;
    nameThings();
    baseApplyLanguage();
    applyTexts();
    requestFit();
  };
  const baseCycleLanguage = cycleLanguageSetting;
  cycleLanguageSetting = function () {
    baseCycleLanguage();
    localStorage.setItem('yx_manual', JSON.stringify({ sdk: YX.sdkLang, lang: currentLang }));
  };
  speakZoneAnnouncement = function () {};

  showOnboardHint = function () {
    try {
      if (localStorage.getItem('icyTowerOnboardSeen') || !matchMedia('(pointer: fine)').matches) return;
    } catch (e) { return; }
    const box = $('onboard-hint');
    box.innerHTML = '<div class="onboard-key" style="left:14px;bottom:90px"><div class="key-icon">←</div><div class="key-label"></div></div>' +
      '<div class="onboard-key" style="left:74px;bottom:90px;animation-delay:.2s"><div class="key-icon">→</div></div>' +
      '<div class="onboard-key" style="right:24px;bottom:90px;animation-delay:.4s"><div class="key-icon yx-space"></div><div class="key-label"></div></div>' +
      '<div id="onboard-skip"></div>';
    const labels = box.querySelectorAll('.key-label');
    text(labels[0], t('move')); text(labels[1], t('jump'));
    text(box.querySelector('.yx-space'), t('space'));
    text($('onboard-skip'), t('skip') + ' ✕');
    box.classList.add('show');
    let dismissed = false;
    const onKey = e => { if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space', 'ArrowUp'].includes(e.code)) dismiss(); };
    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      box.classList.remove('show');
      localStorage.setItem('icyTowerOnboardSeen', '1');
      window.removeEventListener('keydown', onKey);
    }
    window.addEventListener('keydown', onKey);
    $('onboard-skip').onclick = dismiss;
    setTimeout(dismiss, 4500);
  };

  /* ---------- records kept for this player ---------- */
  submitGlobalScore = function () {};
  renderLeaderboard = function () {
    const box = $('lead-items-container');
    box.textContent = '';
    const element = (tag, className, value) => { const el = document.createElement(tag); el.className = className; text(el, value); return el; };
    const row = (label, value, best) => {
      const card = element('div', 'setting-row yx-record' + (best ? ' best' : ''), '');
      card.append(element('b', '', label), element('strong', '', value));
      box.append(card);
    };
    const points = n => `${n.toLocaleString(YX.locale())} ${t('pts')}`;
    const today = new Date().toISOString().slice(0, 10);
    const runs = localRunHistory.filter(r => r.date === today).sort((a, b) => b.score - a.score).slice(0, 10);
    row('🏆 ' + t('allTime'), points(bestScore), true);
    box.append(element('div', 'yx-heading', t('todayRuns')));
    if (!runs.length) box.append(element('div', 'yx-empty', t('noRuns')));
    runs.forEach((r, i) => row(`#${i + 1} · ${t('floorN', { n: r.floor })}`, points(r.score)));
    requestFit();
  };

  updateSpinUI = function () {
    const day = 86400000, waited = Date.now() - lastSpinTime, button = $('btn-do-spin'), info = $('spin-timer-info');
    if (waited >= day) {
      text(button, t('freeSpin')); button.style.background = '#27ae60'; text(info, t('freeReady'));
    } else {
      const left = Math.ceil((day - waited) / 60000);
      text(button, t('adSpin')); button.style.background = 'linear-gradient(180deg, #f39c12, #d35400)';
      text(info, t('nextIn', { h: Math.floor(left / 60), m: left % 60 }));
    }
  };

  /* ---------- ads: the game and its sound stop while one is on screen (rule 4.7) ---------- */
  let adOpen = false, platformPaused = false;
  function syncPause() {
    const paused = adOpen || platformPaused;
    window.__sdkAdPaused = paused;
    if (paused) { keys.left = false; keys.right = false; }
    if (!audioCtx) return;
    if (paused) Promise.resolve(audioCtx.suspend()).catch(() => {});
    else if (!document.hidden) Promise.resolve(audioCtx.resume()).catch(() => {});
  }
  showFullscreenAd = function (onComplete) {
    if (adOpen) return;
    if (!YX.sdk?.adv) { onComplete?.(); return; }
    let done = false;
    const finish = () => { if (done) return; done = true; adOpen = false; syncPause(); onComplete?.(); };
    adOpen = true; syncPause(); report(false);
    try { YX.sdk.adv.showFullscreenAdv({ callbacks: { onClose: finish, onError: finish } }); } catch (e) { finish(); }
  };
  showRewardedAd = function (onReward) {
    if (adOpen) return;
    const fail = () => showMsg(t('adFail'), '📺');
    if (!YX.sdk?.adv) { fail(); return; }
    let rewarded = false, done = false;
    const finish = () => {
      if (done) return;
      done = true; adOpen = false; syncPause();
      if (rewarded) onReward?.(); else fail();
    };
    const closed = () => {
      if (done) return;
      done = true; adOpen = false; syncPause();
      if (rewarded) onReward?.(); // closing early is the player's choice: no reward, no error message
    };
    adOpen = true; syncPause(); report(false);
    try { YX.sdk.adv.showRewardedVideo({ callbacks: { onRewarded: () => { rewarded = true; }, onClose: closed, onError: finish } }); }
    catch (e) { finish(); }
  };
  const spinClick = $('btn-do-spin').onclick;
  $('btn-do-spin').onclick = e => { if (!isSpinningWheel && !adOpen) spinClick(e); };
  YX.sdk?.on?.('game_api_pause', () => { platformPaused = true; syncPause(); });
  YX.sdk?.on?.('game_api_resume', () => { platformPaused = false; syncPause(); });

  /* ---------- gameplay markup (GameplayAPI) ---------- */
  let reported = false;
  function report(playing) {
    if (playing === reported) return;
    reported = playing;
    const api = YX.sdk?.features?.GameplayAPI;
    if (playing) api?.start(); else api?.stop();
  }
  const active = () => isGamePlaying && !gameOver && !window.__sdkAdPaused && !window.__modernPaused && !document.hidden && !isOverlayOpen();
  notifyGameplayStart = () => report(active());
  notifyGameplayStop = () => report(false);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && isGamePlaying && !gameOver && !window.__modernPaused && !isOverlayOpen()) $('modern-pause').click();
  });

  /* ---------- zoom only shrinks, so nothing gets cut off (rule 1.10.1) ---------- */
  adjustGameZoom = function (deltaPercent) {
    settings.zoom = Math.min(1, Math.max(0.6, Math.round(settings.zoom * 100 + deltaPercent) / 100));
    saveSettings();
  };

  /* ---------- labels shrink until they fit (longer languages) ---------- */
  const FIT = '.modern-logo,.modern-subtitle,.menu-eyebrow,.edition-chip,.menu-quick-btn>span:not(.quick-icon),' +
    '.menu-quick-btn small,.hero-nameplate,.personal-best,.hud-stats,.btn-top,.ctrl-btn,#btn-play,.play-btn,.ghost-btn,' +
    '.modal-header>div:first-child,.modal-header>button,.sett-btn-toggle,.revive-btn,.restart-btn,.spin-action-btn,' +
    '.jackpot-txt,.hero-grid-heading,#preview-hero-action,.hero-card-price,.yx-record,.menu-footnote>b';
  function fit(el) {
    if (el.dataset.fitBase === undefined) el.dataset.fitBase = el.style.fontSize;
    el.style.fontSize = el.dataset.fitBase;
    if (!el.clientWidth) return;
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollWidth > el.clientWidth + 1 && size > 5) {
      size -= 0.5;
      el.style.setProperty('font-size', size + 'px', 'important');
    }
  }
  let fitFrame = 0;
  function requestFit() {
    cancelAnimationFrame(fitFrame);
    fitFrame = requestAnimationFrame(() => document.querySelectorAll(FIT).forEach(fit));
  }
  const watcher = new MutationObserver(requestFit);
  for (const id of ['main-menu', 'gameover-modal', 'shop-modal', 'sett-modal', 'lead-modal', 'spin-modal', 'privacy-modal',
    'jackpot-win-modal', 'custom-msg-modal', 'boss-battle-modal', 'modern-pause-modal']) {
    watcher.observe($(id), { attributes: true, attributeFilter: ['style'] });
  }
  document.addEventListener('click', requestFit);

  /* ---------- one fixed design size, scaled to any screen: nothing is cropped or stretched ---------- */
  const wrap = $('game-wrap'), pad = $('touch-controls-wrap');
  fitGameToScreen = function () {
    const W = window.innerWidth, H = window.innerHeight;
    if (!W || !H) return;
    let lh = 740, lw = lh * W / H;
    if (lw < 360) { lw = 360; lh = lw * H / W; }
    lw = Math.min(460, lw);
    const scale = Math.min(W / lw, H / lh);
    wrap.style.width = lw + 'px';
    wrap.style.height = lh + 'px';
    wrap.style.transform = `translate(-50%, -50%) scale(${scale})`;
    // Landscape phones and tablets: the buttons move out to the screen edges, where the thumbs are.
    const side = matchMedia('(pointer: coarse)').matches && (W - lw * scale) / 2 >= 205;
    if (side !== pad.classList.contains('side')) {
      (side ? document.body : wrap).append(pad);
      pad.classList.toggle('side', side);
      keys.left = false; keys.right = false;
    }
    if (!isGamePlaying || gameOver) VIEW_W = Math.max(320, Math.min(500, Math.round(VIEW_H * lw / lh)));
    renderScale = Math.min(1.6, Math.max(1, (lh * scale / VIEW_H) * (window.devicePixelRatio || 1)));
    applyCanvasResolution();
    if (!isGamePlaying) { ctx.save(); ctx.scale(renderScale, renderScale); drawWall(); ctx.restore(); }
    requestFit();
  };

  setInterval(() => {
    report(active());
    if (pad.classList.contains('side')) {
      pad.classList.toggle('hidden', !!window.__modernPaused || gameOver || isOverlayOpen());
    }
    if (isGamePlaying && !gameOver) fit(q('.hud-stats'));
  }, 250);

  YX.afterLoad = function () {
    if (!(settings.zoom <= 1)) settings.zoom = 1;
    applyCurrentLanguage();
    applyGameZoom();
    fitGameToScreen();
  };
})();
