"""The home screen's banner of the Playgama and Y8 packages (the owner, Dec 24: "bungayam banner o'rnat y8 gayam" = a banner here too, and on Y8), as in the Android app (index.html hbanTick).
It stands in the free strip between the top bar and the play cards, and only while nothing of the game lies anywhere on it: never over a button, never in a match or a window, never for an Ad-Free
player, never on the turned (portrait phone) page. tools/build_playgama.py and tools/y8_page.py put these pieces into their pages; index.html, the website and the app do not change."""
import json

# Playgama "advanced banners" are placed in PERCENT of the window: the same numbers go into playgama-bridge-config.json and into the page's own "is that box free" check. The free strip's height and place
# differ between screens (measured on 844x390, 915x412, 932x430, 740x360, 667x375, 568x320, 1280x720, 1920x1080), so there are several placements and the page takes the first one that fits NOW.
PG_LEFT, PG_WIDTH = 18, 58
PG_PLACES = [(f"home{i + 1}", top, height) for i, (top, height) in enumerate((t, h) for h in (14, 16.5) for t in (17, 18.7, 15.5, 20))]   # (name, top %, height %)


def pg_config():
    return {name: {"default": [{"left": f"{PG_LEFT}%", "width": f"{PG_WIDTH}%", "top": f"{top}%", "height": f"{height}%"}]} for name, top, height in PG_PLACES}


COMMON = r'''// ---- the home screen's banner (tools/portal_banner.py) ----
function pbIdle() {   // the home screen is up, nothing else is going on, the first practice is behind the player, and the page is not turned (a portrait phone has no room for a wide banner there)
  try { return !profile.adfree && !!profile.tutDone && !Y8.busy && !document.hidden && !document.documentElement.classList.contains("rot") && mode === "menu" && !$("modal").classList.contains("on") && !SHU.on && !MCU.on && !HK.on && !LDU.on && !MFX.on && !playBusy && !appLoginBusy; } catch (e) { return false; }
}
function pbToast(b) {   // a toast lies over the box b = {x, y, w, h} (the toasts let taps through: elementsFromPoint does not see them)
  const t = $("toasts"); if (t) for (const c of t.children) { const r = c.getBoundingClientRect(); if (r.width && r.bottom > b.y && r.top < b.y + b.h && r.right > b.x && r.left < b.x + b.w) return true; }
  return false;
}
function pbFree(b, mine) {   // before a banner is shown: nothing of the page lies anywhere on the box; mine(element): the banner's own elements
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 2; j++) {
    const e = document.elementsFromPoint(b.x + 1 + (b.w - 2) * i / 8, b.y + 1 + (b.h - 2) * j / 2).find(n => !mine(n));
    if (!e || !HBAN_BG.has(e.id)) return false;
  }
  return !pbToast(b);
}
function pbStill(b) {   // while it is up (what the portal draws on the box is not looked at): no toast on it, and nothing lies over the home screen (its first play card is still the topmost thing at its own middle)
  const c = document.querySelector("#home .hmc .hmci"); if (!c) return false;
  const r = c.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!e && !!e.closest("#home") && !pbToast(b);
}
'''

PLAYGAMA = r'''const PG_BAN = @@PLACES@@, PG_BAN_X = @@X@@;   // PG_BAN: [name, top %, height %] as in the config; PG_BAN_X: [left %, width %]
function pgBanner(B) {
  const A = B.advertisement; let sup = false; try { sup = !!A.isAdvancedBannersSupported; } catch (e) {}
  if (!sup) return;
  let on = "", since = 0, next = 0;
  const box = p => ({x: PG_BAN_X[0] * innerWidth / 100, y: p[1] * innerHeight / 100, w: PG_BAN_X[1] * innerWidth / 100, h: p[2] * innerHeight / 100});
  const theirs = n => n.tagName === "IFRAME" || n.tagName === "INS" || (!n.closest("#home") && !!n.querySelector("iframe,ins"));   // (what Playgama draws over the box once the banner is up)
  const fits = (z, b) => b.w >= 320 && b.h >= 50 && b.x >= z.x - 1 && b.y >= z.y - 1 && b.x + b.w <= z.x + z.w + 1 && b.y + b.h <= z.y + z.h + 1;
  const want = () => {   // the placement to show now, "" = none
    if (!pbIdle()) return "";
    const z = hbanZone(); if (!z) return "";
    if (on) { const b = box(PG_BAN.find(p => p[0] === on)); return fits(z, b) && pbStill(b) ? on : ""; }
    for (const p of PG_BAN) { const b = box(p); if (fits(z, b) && pbFree(b, theirs)) return p[0]; }
    return "";
  };
  const hide = () => { if (!on) return; on = ""; try { A.hideAdvancedBanners(); } catch (e) {} };
  setInterval(() => {
    const w = want(), now = Date.now();
    if (!w) { since = 0; return hide(); }
    if (on === w) return;
    if (!since) since = now;
    if (now - since < 1500 || now < next) return;   // (the strip has stood free for a moment; at most one show in 10 s)
    on = w; next = now + 10000; try { A.showAdvancedBanners(w); } catch (e) { on = ""; }
  }, 300);
  try { A.on(B.EVENT_NAME.ADVANCED_BANNERS_STATE_CHANGED || "advanced_banners_state_changed", s => { if (s === "failed") { on = ""; next = Date.now() + 60000; } }); } catch (e) {}
}
'''

Y8 = r'''// Y8's in-game banners need Y8's approval for the game (docs.y8.com, "Ad placement guidelines"): while the game is in draft / review Y8 shows test banners; a released game without the approval answers
// "bannersUnavailable" and nothing is asked again in that visit. A new banner is asked only when the player comes back to the home screen from somewhere else, never on a timer (Y8's "Advertising" page:
// AdSense forbids that); a banner that is up stays where it is while its box stays free.
const Y8_BAN_SIZES = [[728, 90], [468, 60], [320, 50]];
let y8BanEl = null, y8BanAt = null, y8BanSince = 0, y8BanSize = "", y8BanAsked = 0, y8BanBusy = false, y8BanDead = false, y8BanLeft = true;   // y8BanAt: the box the element is shown in (null: hidden); y8BanLeft: the player left the home screen since the banner was last shown
function y8BanBox() {
  if (!pbIdle() || !$("home").classList.contains("on")) { y8BanLeft = true; return null; }   // (another screen, a window, a match, an ad: the player left)
  const zones = hbanZones(), at = y8BanAt;
  if (at && zones.some(z => at.x >= z.x - 1 && at.y >= z.y - 1 && at.x + at.w <= z.x + z.w + 1 && at.y + at.h <= z.y + z.h + 1)) return pbStill(at) ? at : null;   // the one that is up stays where it is
  for (const z of zones) {
    if (pbToast(z)) continue;   // (a passing message lies over the strip: wait until it goes, so that the biggest size that fits is taken)
    for (const [w, h] of Y8_BAN_SIZES) {
      if (z.w < w + 4 || z.h < h + 2) continue;   // (a 740x360 phone has a 53.6 px strip: 320x50 still fits)
      const b = {x: Math.round(z.x + (z.w - w) / 2), y: Math.round(z.y + (z.h - h) / 2), w, h};
      if (pbFree(b, n => !!y8BanEl && y8BanEl.contains(n))) return b;
    }
  }
  return null;
}
function y8BanTick() {
  if (y8BanDead || !Y8.sdk || !Y8.adsReady || typeof Y8.sdk.requestBanner !== "function") return;
  const b = y8BanBox(), now = Date.now();
  if (!b) { y8BanSince = 0; y8BanAt = null; if (y8BanEl) y8BanEl.style.display = "none"; return; }
  if (!y8BanSince) y8BanSince = now;
  if (!y8BanAt && now - y8BanSince < 1500) return;   // (the strip has stood free for a moment)
  if (!y8BanEl) { y8BanEl = document.createElement("div"); y8BanEl.id = "y8ban"; document.body.appendChild(y8BanEl); }
  y8BanEl.style.cssText = `position:fixed;left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;z-index:14;display:block;overflow:hidden`;
  const size = b.w + "x" + b.h, was = !!y8BanAt;
  y8BanAt = b;
  if (was) return;   // (it stayed up: nothing new is asked)
  const left = y8BanLeft; y8BanLeft = false;
  if (y8BanBusy || (size === y8BanSize && (!left || now - y8BanAsked < 30000))) return;   // (the banner that is already there shows again with its element)
  if (y8BanSize && size !== y8BanSize) { try { Y8.sdk.clearBanner("y8ban"); } catch (e) {} }
  y8BanSize = size; y8BanAsked = now; y8BanBusy = true;
  let p; try { p = Promise.resolve(Y8.sdk.requestBanner({id: "y8ban", width: b.w, height: b.h})); } catch (e) { p = Promise.reject(e); }
  p.catch(e => { if (String((e && e.code) || "") === "bannersUnavailable") { y8BanDead = true; y8BanAt = null; if (y8BanEl) y8BanEl.style.display = "none"; } }).finally(() => { y8BanBusy = false; });
}
setInterval(y8BanTick, 300);
'''


def playgama_js():
    return COMMON + PLAYGAMA.replace("@@PLACES@@", json.dumps(PG_PLACES)).replace("@@X@@", json.dumps([PG_LEFT, PG_WIDTH]))


def y8_js():
    return COMMON + Y8
