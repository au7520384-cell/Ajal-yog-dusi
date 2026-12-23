#!/usr/bin/env python3
"""The real pause of the portal builds (shared by tools/build_playgama.py and tools/y8_page.py): PAUSE_JS = b8Pause() / b8Frz(), FRAME = the places of the game's frame loop that ask b8Frz().
While the game is paused a solo / bot match does not step (physics, the bot, its clocks), its animation clocks stand and the bot does not think; an online match is only silenced (b8Frz answers false for it)."""
PAUSE_JS = r'''// A REAL pause. The platform's pause message (an ad is on, the tab is hidden, the platform's own menu is open; Playgama's certification asks "Did the game pause?") used to silence the game only. Now a solo / bot / practice match STANDS STILL:
// the balls, the bot's thinking and shot, the turn clock (its number and its ring), the intro and the banners all wait, and go on from the same moment when the platform says "go on" (the clocks of the match are moved on by the time that passed).
// An ONLINE match (G.net) is only silenced: the opponent's clock keeps running and one side cannot stop the table. frame() asks b8Frz() (patched in by tools/build_playgama.py).
var b8PauseAt = 0, b8PauseSince = 0, b8PauseTimer = 0, B8_PAUSE_MAX = 180000;
function b8Pause(on, release) {
  if (on) {
    if (!b8PauseAt) b8PauseAt = b8PauseSince = performance.now();
    // a "go on" message that never comes must not freeze the solo matches for good: a visible page that has been paused for minutes (no ad lasts that long) goes on by itself
    if (!b8PauseTimer) b8PauseTimer = setInterval(() => { if (b8PauseAt && document.visibilityState === "visible" && performance.now() - b8PauseSince > B8_PAUSE_MAX) { b8Pause(false); try { release && release(); } catch (e) {} } }, 1000);
    return;
  }
  b8Frz(); b8PauseAt = 0; clearInterval(b8PauseTimer); b8PauseTimer = 0;
}
function b8Frz() {   // true while the match stands still; every call also moves the match's clocks on by the time that has passed since the last call, so the turn clock shows the same number before and after the pause
  if (!b8PauseAt) return false;
  const G = game; if (!G || G.net) return false;
  const now = performance.now(), d = now - b8PauseAt; b8PauseAt = now;
  if (d > 0) {
    G.turnStart += d;
    if (G.intro) G.intro.t0 += d;
    if (G.banner) G.banner.t0 += d;
    if (G.pill) G.pill.until += d;
    for (const b of G.bubbles) if (b) { b.until += d; if (b.t0) b.t0 += d; }
    if (G.venue && G.venue.t0) G.venue.t0 += d;
    if (G.movingSince) G.movingSince += d;
    if (G.handUntil) G.handUntil += d;
  }
  return true;
}
'''
FRAME = (("try { update(); watchdog(); } catch (e) { onFrameError(e); }", "try { if (!b8Frz()) { update(); watchdog(); } } catch (e) { onFrameError(e); }"),
         ("try { if (game && game.aiGen) aiStep(game); render(); }", "try { if (game && game.aiGen && !b8Frz()) aiStep(game); render(); }"),
         ("FXS = Math.min(3, Math.max(0, (now - lastDraw) / STEP_MS)); lastDraw = now;", "FXS = Math.min(3, Math.max(0, (now - lastDraw) / STEP_MS)); lastDraw = now; if (b8Frz()) FXS = 0;"))
