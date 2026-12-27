// A stand-in for the platform's /sdk.js, for our tests only (never in the zip). It behaves as the documentation says and writes down what the game asked: window.__yxLog.
// Settings in the page address: ?mlang=tr (the platform's language), ?mad=close|error|noreward (the answer of a rewarded video)
(function () {
  var q = new URLSearchParams(location.search), log = window.__yxLog = [], on = {}, KEY = "__mockcloud";
  function put(n, d) { log.push([n, Math.round(performance.now()), d]); }
  function fire(n) { put("event " + n); (on[n] || []).forEach(function (f) { f(); }); }
  function cloud() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  window.__yxFire = fire;
  function ad(kind, cb) {
    put("ad " + kind); if (window.__yxAdOn) { put("ad while an ad is on"); }
    window.__yxAdOn = true;
    setTimeout(function () { fire("game_api_pause"); cb.onOpen && cb.onOpen(); }, 30);
    setTimeout(function () {
      var how = window.__yxAd || q.get("mad") || "";
      window.__yxAdOn = false;
      if (how === "error") { cb.onError && cb.onError({message: "no ad"}); }
      else { if (kind === "reward" && how !== "noreward") cb.onRewarded && cb.onRewarded(); }
      if (kind === "reward") { cb.onClose && cb.onClose(); } else cb.onClose && cb.onClose(how !== "error");
      fire("game_api_resume");
    }, window.__yxAdMs || 400);
  }
  var player = {
    getData: function (keys) { put("getData", keys); return new Promise(function (r) { setTimeout(function () { var c = cloud(); if (!keys) return r(c); var o = {}; keys.forEach(function (k) { if (k in c) o[k] = c[k]; }); r(o); }, 60); }); },
    setData: function (o, flush) { var s = JSON.stringify(o); put("setData", s.length); if (s.length > 200 * 1024) return Promise.reject(new Error("200 KB")); try { localStorage.setItem(KEY, s); } catch (e) {} return Promise.resolve(true); },
    isAuthorized: function () { return false; }, getName: function () { return ""; }, getUniqueID: function () { return "mock"; }
  };
  window.YaGames = {init: function () {
    put("init");
    return new Promise(function (r) { setTimeout(function () { r({
      environment: {app: {id: "0"}, i18n: {lang: q.get("mlang") || (navigator.language || "en").slice(0, 2), tld: "com"}, payload: ""},
      EVENTS: {EXIT: "EXIT", HISTORY_BACK: "HISTORY_BACK", ACCOUNT_SELECTION_DIALOG_OPENED: "ACCOUNT_SELECTION_DIALOG_OPENED", ACCOUNT_SELECTION_DIALOG_CLOSED: "ACCOUNT_SELECTION_DIALOG_CLOSED"},
      on: function (n, f) { (on[n] = on[n] || []).push(f); }, off: function (n, f) { on[n] = (on[n] || []).filter(function (g) { return g !== f; }); },
      features: {LoadingAPI: {ready: function () { put("ready"); }}, GameplayAPI: {start: function () { put("start"); }, stop: function () { put("stop"); }}},
      adv: {showFullscreenAdv: function (o) { ad("full", o.callbacks || {}); }, showRewardedVideo: function (o) { ad("reward", o.callbacks || {}); }, getBannerAdvStatus: function () { return Promise.resolve({stickyAdvIsShowing: false}); }, showBannerAdv: function () {}, hideBannerAdv: function () {}},
      getPlayer: function () { put("getPlayer"); return new Promise(function (r) { setTimeout(function () { r(player); }, 40); }); },
      auth: {openAuthDialog: function () { put("openAuthDialog"); return Promise.reject(new Error("no")); }}, isAvailableMethod: function () { return Promise.resolve(true); }
    }); }, 50); });
  }};
})();
