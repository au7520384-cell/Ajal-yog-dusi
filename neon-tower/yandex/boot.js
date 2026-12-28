/* Starts the Yandex Games build: SDK, safe storage, cloud save, language, then the game scripts. */
(() => {
  'use strict';

  // No browser context menu, image dragging or text selection (rules 1.6.1.8 and 1.6.2.7).
  const editable = e => e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
  for (const type of ['contextmenu', 'dragstart', 'selectstart', 'gesturestart']) {
    document.addEventListener(type, e => { if (!editable(e)) e.preventDefault(); }, { capture: true });
  }
  // The page never scrolls or pull-to-refreshes (rule 1.10.2); only the game's own lists scroll.
  const SCROLLABLE = '#shop-items-container,#sett-items-container,#lead-items-container,#privacy-content-box';
  document.addEventListener('touchmove', e => {
    if (!(e.target.closest && e.target.closest(SCROLLABLE))) e.preventDefault();
  }, { passive: false });

  // Everything the game plays goes through one softer, compressed output, so no sound is harsh.
  const NativeAudio = window.AudioContext || window.webkitAudioContext;
  if (NativeAudio) {
    class SoftAudioContext extends NativeAudio {
      constructor(...args) {
        super(...args);
        const output = this.destination;
        const limiter = this.createDynamicsCompressor();
        limiter.threshold.value = -20; limiter.knee.value = 12; limiter.ratio.value = 8;
        limiter.attack.value = 0.004; limiter.release.value = 0.2;
        const master = this.createGain();
        master.gain.value = 0.55;
        master.connect(limiter); limiter.connect(output);
        Object.defineProperty(this, 'destination', { configurable: true, get: () => master });
      }
    }
    window.AudioContext = SoftAudioContext;
    window.webkitAudioContext = SoftAudioContext;
  }

  const SCRIPTS = ['tower-course.js', 'engine.js', 'tower-music.js', 'modern-world.js', 'hero-motion.js', 'hero-actions.js',
    'retro-audio.js', 'hero-anatomy.js', 'hero-eye-profiles.js', 'hero-life.js', 'hero-cast-rig.js', 'hero-rig.js',
    'modern-ui.js', 'yandex.js', 'look.js'];
  const SAVE_KEYS = ['it_coins', 'it_owned_heroes', 'it_curr_hero', 'it_last_spin', 'it_best_score',
    'it_claimed_jackpots', 'it_run_history', 'it_settings', 'icyTowerOnboardSeen', 'yx_manual', 'yx_ts'];

  const within = (promise, ms) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
  const read = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch (e) {} };
  const parse = (text, fallback) => { try { const v = JSON.parse(text); return v ?? fallback; } catch (e) { return fallback; } };

  // The newer save wins; unlocked heroes, claimed bonuses and the best score are never lost.
  function mergeCloud(cloud) {
    if (!cloud || typeof cloud !== 'object') return;
    const union = key => JSON.stringify([...new Set([...parse(read(key), []), ...parse(cloud[key], [])])]);
    const max = key => String(Math.max(Number(read(key)) || 0, Number(cloud[key]) || 0));
    const owned = union('it_owned_heroes'), claimed = union('it_claimed_jackpots');
    const best = max('it_best_score'), spin = max('it_last_spin');
    if ((Number(cloud.yx_ts) || 0) > (Number(read('yx_ts')) || 0)) {
      for (const key of SAVE_KEYS) if (typeof cloud[key] === 'string') write(key, cloud[key]);
    }
    write('it_owned_heroes', owned); write('it_claimed_jackpots', claimed);
    write('it_best_score', best); write('it_last_spin', spin);
  }

  function startCloudSync(player) {
    const snapshot = () => Object.fromEntries(SAVE_KEYS.filter(k => k !== 'yx_ts').map(k => [k, read(k)]).filter(p => p[1] !== null));
    let saved = '';
    function push() {
      const data = snapshot(), text = JSON.stringify(data);
      if (text === saved) return;
      const stamp = String(Date.now());
      write('yx_ts', stamp);
      if (!player) { saved = text; return; }
      saved = text;
      Promise.resolve(player.setData({ save: { ...data, yx_ts: stamp } }, true)).catch(() => { saved = ''; });
    }
    saved = JSON.stringify(snapshot());
    setInterval(push, 5000); // at most 60 requests in 5 minutes; the platform allows 100
    document.addEventListener('visibilitychange', () => { if (document.hidden) push(); });
    window.addEventListener('pagehide', push);
  }

  function loadScripts() {
    return Promise.all(SCRIPTS.map(src => new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src; el.async = false;
      el.onload = resolve; el.onerror = () => reject(new Error('Could not load ' + src));
      document.body.appendChild(el);
    })));
  }

  const loaded = src => new Promise(resolve => { const im = new Image(); im.onload = im.onerror = resolve; im.src = src; });

  async function start() {
    let sdk = null, player = null;
    try { if (window.YaGames) sdk = await within(window.YaGames.init(), 10000); } catch (e) { console.warn('Yandex SDK unavailable:', e.message); }
    if (sdk) {
      try {
        const safeStorage = await within(sdk.getStorage(), 4000);
        Object.defineProperty(window, 'localStorage', { configurable: true, get: () => safeStorage });
      } catch (e) {}
      try {
        player = await within(sdk.getPlayer(), 4000);
        const data = await within(player.getData(['save']), 4000);
        mergeCloud(data && data.save);
      } catch (e) {}
    }
    // Language: the platform's choice (rule 2.14). A manual switch holds while the platform language is the same.
    const sdkLang = sdk?.environment?.i18n?.lang || (navigator.language || 'en');
    const manual = parse(read('yx_manual'), null);
    const lang = manual && manual.sdk === YX.resolve(sdkLang) && YX.data[manual.lang] ? manual.lang : YX.resolve(sdkLang);
    write('it_lang', lang);
    Object.assign(YX, { sdk, player, sdkLang: YX.resolve(sdkLang), lang });
    document.documentElement.lang = lang;
    document.title = YX.t('title');

    await loadScripts();
    const hero = Math.min(39, Math.max(0, parseInt(read('it_curr_hero') || '0', 10) || 0));
    await within(Promise.all([
      loaded(`assets/generated/${hero ? 'hero-' + String(hero).padStart(2, '0') : 'hero-00-idle'}.png`),
      document.fonts ? document.fonts.ready : null,
      ...['coin', 'card-heroes', 'card-records', 'card-bonus', 'pill'].map(name => loaded(`art/${name}.webp`)),
    ]), 6000).catch(() => {});
    YX.afterLoad();
    startCloudSync(player);
    document.getElementById('yx-loader').remove();
    YX.ready = true;
    sdk?.features?.LoadingAPI?.ready();
  }

  start().catch(e => console.error(e));
})();
