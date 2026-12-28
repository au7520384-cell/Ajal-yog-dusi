// Yandex Games package: the first script after <script src="/sdk.js"></script>. It starts the SDK, reads the player's saved game (this browser + the player's Yandex data) and only then lets the game run (window.__B8_READY, see LOADER in tools/yandex_page.py).
(function () {
  var LSK = "royalbilliard8", LS = null, C = window.__B8C = {}, stamp = 0, player = null, sdk = null, hold = false, stop = false;
  var localTimer = 0, cloudTimer = 0, cloudAt = 0, cloudDirty = false, GAP = 6000;   // the player's data takes 100 writes in 5 minutes: one in 6 seconds is 50
  try { LS = window.localStorage; } catch (e) {}
  var YX = window.__YX = {sdk: null, player: null, paused: false, onPause: null, lang: "", online: false};
  function readLocal() { try { var o = JSON.parse(LS.getItem(LSK) || "null"); return o && o.d && typeof o.d === "object" ? o : null; } catch (e) { return null; } }
  function take(o) { for (var k in C) delete C[k]; for (var q in o.d) if (typeof o.d[q] === "string") C[q] = o.d[q]; stamp = +o.t || 0; }
  function writeLocal() { clearTimeout(localTimer); localTimer = 0; if (stop) return; try { LS.setItem(LSK, JSON.stringify({t: stamp, d: C})); } catch (e) {} }
  function writeCloud() {
    clearTimeout(cloudTimer); cloudTimer = 0;
    if (!player || !cloudDirty || hold || stop) return;
    cloudDirty = false; cloudAt = Date.now();
    try {
      var p = player.setData({save: {t: stamp, d: C}}, true);
      if (p && p.catch) p.catch(function () { cloudDirty = true; });   // (no network: the next change sends it again; this browser has the save already)
    } catch (e) { cloudDirty = true; }
  }
  function touch() {
    stamp = Date.now(); cloudDirty = true;
    if (!localTimer) localTimer = setTimeout(writeLocal, 0);   // this browser: right after the action that changed something
    if (!cloudTimer) cloudTimer = setTimeout(writeCloud, Math.max(400, GAP - (Date.now() - cloudAt)));
  }
  window.__b8Put = function (k, v) { if (C[k] === v) return; C[k] = v; touch(); };
  window.__b8Del = function (k) { if (!(k in C)) return; delete C[k]; touch(); };
  window.__b8Flush = function () { writeLocal(); if (cloudDirty && Date.now() - cloudAt > 1500) writeCloud(); };
  window.__b8Wipe = function () {   // "Delete my progress": both places, then the page starts again
    for (var k in C) delete C[k]; stamp = Date.now(); writeLocal(); stop = true;
    var again = function () { location.reload(); }, done = false, once = function () { if (!done) { done = true; again(); } };
    try { var p = player && player.setData({save: {t: stamp, d: {}}}, true); if (p && p.then) { p.then(once, once); setTimeout(once, 3000); return; } } catch (e) {}
    once();
  };
  addEventListener("pagehide", window.__b8Flush); document.addEventListener("visibilitychange", function () { if (document.hidden) window.__b8Flush(); });
  var mine = readLocal(); if (mine) take(mine);

  // 1.6: a long press or the right key opens no browser menu, nothing is selected or dragged (a text field may be selected and dragged in, its menu stays closed too)
  function field(e) { var t = e.target; return !!(t && t.closest && t.closest("input,textarea,[contenteditable=true]")); }
  ["contextmenu", "selectstart", "dragstart"].forEach(function (n) { document.addEventListener(n, function (e) { if (n === "contextmenu" || !field(e)) e.preventDefault(); }, true); });

  function limit(p, ms) { return Promise.race([p, new Promise(function (r, x) { setTimeout(function () { x(new Error("time")); }, ms); })]); }
  function loadPlayer() {
    return Promise.resolve(sdk.getPlayer()).then(function (p) {
      player = YX.player = p; return p.getData(["save"]);
    }).then(function (v) {
      var o = v && v.save; if (!o || !o.d || typeof o.d !== "object") { if (stamp) cloudDirty = true; return false; }
      if ((+o.t || 0) > stamp) { take(o); writeLocal(); return true; }   // the newer of the two saves
      if ((+o.t || 0) < stamp) cloudDirty = true;
      return false;
    });
  }
  // the languages of this package: ru, en, tr. The platform's language decides (its own fallbacks: be, kk, uk, uz -> ru); a language the player chose in Settings holds until the platform's language changes
  function near(l) { return l === "ru" || l === "tr" || l === "en" ? l : /^(be|kk|uk|uz)$/.test(l) ? "ru" : "en"; }
  YX.pick = function (p) { var l = p && p.lang; if ((l === "ru" || l === "tr" || l === "en") && (p.langOf === YX.lang || !YX.lang)) return l; return near(YX.lang || (navigator.language || "en").slice(0, 2).toLowerCase()); };
  YX.bootLang = function () { var p = null; try { p = JSON.parse(C.billiard8v2 || "null"); } catch (e) {} return YX.lang ? YX.pick(p) : p && p.lang ? near(p.lang) : near((navigator.language || "en").slice(0, 2).toLowerCase()); };
  function setLang() { try { YX.lang = String(sdk.environment.i18n.lang || "").toLowerCase().slice(0, 2); } catch (e) {} }
  var boot = typeof YaGames === "undefined" ? Promise.reject(new Error("no sdk")) : Promise.resolve().then(function () { return YaGames.init(); }).then(function (y) {
    sdk = YX.sdk = window.ysdk = y; YX.online = true; setLang();
    y.on("game_api_pause", function () { YX.paused = true; if (YX.onPause) YX.onPause(true); });
    y.on("game_api_resume", function () { YX.paused = false; if (YX.onPause) YX.onPause(false); });
    var E = y.EVENTS || {};
    if (E.ACCOUNT_SELECTION_DIALOG_OPENED) y.on(E.ACCOUNT_SELECTION_DIALOG_OPENED, function () { hold = true; });
    if (E.ACCOUNT_SELECTION_DIALOG_CLOSED) y.on(E.ACCOUNT_SELECTION_DIALOG_CLOSED, function () {   // the player may have chosen another account: its save is read, and the game starts again with it
      hold = false; stamp = 0;
      loadPlayer().then(function (got) { if (got) { stop = true; location.reload(); } }).catch(function () {});
    });
    return limit(loadPlayer(), 6000).catch(function () {});   // (no player data in time: the save of this browser)
  });
  window.__B8_READY = limit(boot, 12000).catch(function (e) { if (window.console) console.info("Yandex Games SDK is not here, the game runs without it"); });
})();
