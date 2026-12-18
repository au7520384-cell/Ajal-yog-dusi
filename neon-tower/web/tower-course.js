/* Varied, reachable routes for the original jump physics. No hero-stat changes. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IcyTowerCourse = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  function next({floor, width, previous, boss = false, gate = false, random = Math.random}) {
    const roll = () => clamp(random(), 0, 1 - Number.EPSILON);
    const difficulty = clamp((floor - 1) / 160, 0, 1);
    const usable = width - 70;
    const special = boss || gate;
    let w = special ? Math.min(boss ? 240 : 210, usable - 8)
      : clamp(usable * (.37 - difficulty * .11 + roll() * .16), 78, 178 - difficulty * 46);
    if (floor === 1) w = Math.min(usable * .58, 170);
    w = Math.round(w);
    // A standing jump peaks around 145px in the discrete engine. Leave headroom.
    const gap = special ? (boss ? 126 : 112)
      : Math.round(84 + difficulty * 12 + roll() * (33 + difficulty * 8));
    const left = 35, right = width - 35 - w;
    const previousLeft = previous.moveMin ?? previous.x;
    const previousRight = (previous.moveMax ?? previous.x) + previous.w;
    const reachableGap = 74 + difficulty * 24;
    // Bound separation even at opposite extremes of two moving platforms.
    const lo = Math.max(left, previousRight - previous.w - reachableGap - w);
    const hi = Math.min(right, previousLeft + previous.w + reachableGap);
    const anchors = [.09, .87, .26, .73, .14, .56, .92, .34];
    const motif = Math.floor((floor - 1) / anchors.length);
    const sector = anchors[(floor - 1 + motif * 3) % anchors.length];
    let x = special ? (width - w) / 2 : left + (right - left) * clamp(sector + (roll() - .5) * .22, 0, 1);
    x = clamp(x, lo, hi);
    const moving = !special && floor >= 5 && (floor % 5 === 0 || (floor >= 45 && floor % 9 === 4));
    const danger = !special && floor >= 6 && (floor % 6 === 0 || (floor >= 65 && floor % 11 === 7));
    const maxTravel = 22 + difficulty * 28;
    const moveMin = moving ? Math.max(lo, x - maxTravel) : x;
    const moveMax = moving ? Math.min(hi, x + maxTravel) : x;
    const vx = moving ? (roll() < .5 ? -1 : 1) * (1.05 + difficulty * 1.35) : 0;
    const crumbleAfter = Math.round(95 - difficulty * 40);
    return {x, y: previous.y - gap, w, vx, moveMin, moveMax,
      gap, alert: danger, crumbleAfter, crumbleWarn: Math.round(crumbleAfter * .57),
      isGold: !special && floor % 10 === 0, difficulty};
  }
  return Object.freeze({next});
});
