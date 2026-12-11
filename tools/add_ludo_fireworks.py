#!/usr/bin/env python3
"""Ludo: the win show, fireworks and applause (the owner, Dec 11).

He sent a screen recording of another Ludo app's win ("Buni yutsa qara mushaklar otilib qarsaklar" =
"when you win this, look: fireworks shooting up, applause"): the board goes dark, rockets rise and burst
all over the screen for the whole time the result window is open (behind it), with the bangs and a crowd
clapping. Our own drawing and our own synthesised sounds (no pictures or recordings of that app):

  - #ldFw: a canvas over the Ludo screen; when the result window opens it moves INTO the window's dark
    veil (between the veil and the window), so the show goes on behind the window and no finger is
    taken (pointer-events: none)
  - rockets rise from the bottom (a spark trail) and burst at 8 - 48 % of the height (behind the window: where it does not hide them): peony, two-tone,
    ring (tilted), willow (gold, long, drooping), glitter (gold-white, twinkling, crackling), crossette
    (8 stars that split in 4), heart, star; a flash at every burst; trails by fading the old frame
    (destination-out), the sparks added with "lighter"; a finale salvo at ~9 s; launches for 18 s
  - the sounds (Snd.fwApplause / fwLaunch / fwBoom, built once from maths: fwsGen): 34 people clapping,
    each at his own pace with his own hands, a cheer, two finger whistles; a rocket's hiss or whistle;
    a burst = a crack, a low falling thump, the air, a long low roll and two echoes (one kind with the
    glitter's crackle, one small)
  - only the winner's phone: against the bots when I win, on one phone always (somebody won), online
    the winner; stopped by the window's keys, Back, a new match or leaving the screen

Run once from the repo root: python3 tools/add_ludo_fireworks.py
"""
import sys

PATH = "index.html"
s = open(PATH, encoding="utf-8").read()
if "function ldFwStart" in s:
    sys.exit("already applied")


def rep(src, a, b, cnt=1):
    assert src.count(a) == cnt, (a[:120], src.count(a))
    return src.replace(a, b)


# ------------------------------------------------------------------ the sounds (inside Snd: they use ac / master / ok)
GEN = r"""// ---- the Ludo win show's sounds (the owner, Dec 11, with a video of another Ludo app's win: "mushaklar otilib qarsaklar" = fireworks going off and applause):
// pure maths into AudioBuffers once (no recordings, so no files): a crowd of 34 people clapping (each at his own pace, with hands of his own), a cheer and two finger whistles;
// a burst = the crack of the shell, a low thump falling in pitch, the air, a long low roll and two echoes (kind 1 with the glitter's crackle, kind 2 a small one);
// a rocket going up = a puff, a hiss rising and fading (kind 1 also whistles). Snd.fwApplause / fwLaunch / fwBoom; tools/add_ludo_fireworks.py
const fwsGen = (() => {
  const rng = seed => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
  const ss = x => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
  function bq(x, type, f, Q, SR) {   // RBJ biquad: "lp" / "hp" / "bp" (0 dB peak)
    const w = 2 * Math.PI * Math.min(f, SR * 0.45) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * Q), a0 = 1 + al, a1 = -2 * c / a0, a2 = (1 - al) / a0; let b0, b1, b2;
    if (type === "lp") { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === "hp") { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
    b0 /= a0; b1 /= a0; b2 /= a0; const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const o = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = o; y[i] = o; }
    return y;
  }
  const nz = (n, R) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = R() * 2 - 1; return x; };
  const add = (L, Rr, y, at, g, pan) => {   // y into both channels from sample at, panned (-1 .. 1) at constant power
    const a = (pan + 1) * Math.PI / 4, gl = g * Math.cos(a), gr = g * Math.sin(a);
    for (let i = 0, j = at; i < y.length && j < L.length; i++, j++) if (j >= 0) { L[j] += y[i] * gl; Rr[j] += y[i] * gr; }
  };
  const fin = (L, Rr, pk) => {   // to the wanted peak, a 10 ms fade at the end
    let p = 0; for (let i = 0; i < L.length; i++) { const a = Math.abs(L[i]), b = Math.abs(Rr[i]); if (a > p) p = a; if (b > p) p = b; }
    const k = pk / (p || 1), f = Math.min(L.length, 480); for (let i = 0; i < L.length; i++) { const e = i > L.length - f ? (L.length - i) / f : 1; L[i] *= k * e; Rr[i] *= k * e; }
    return [L, Rr];
  };
  function room(L, Rr, SR, wet, rt) {   // the open air between houses: four early reflections (to the other ear) and a soft tail (four low-passed feedback combs)
    const N = L.length, eL = new Float32Array(N), eR = new Float32Array(N), mono = new Float32Array(N), tl = new Float32Array(N), tr = new Float32Array(N);
    for (const [ms, g] of [[11, 0.3], [19, 0.22], [29, 0.16], [43, 0.1]]) { const d = Math.round(ms * SR / 1000); for (let i = d; i < N; i++) { eL[i] += Rr[i - d] * g; eR[i] += L[i - d] * g; } }
    for (let i = 0; i < N; i++) mono[i] = (L[i] + Rr[i]) * 0.5;
    for (const [ms, side] of [[29.7, 1], [37.1, -1], [41.1, 1], [43.7, -1]]) {
      const d = Math.round(ms * SR / 1000), fb = Math.pow(0.001, ms / 1000 / rt), buf = new Float32Array(d), A = side > 0 ? tl : tr, B = side > 0 ? tr : tl; let k = 0, lp = 0;
      for (let i = 0; i < N; i++) { const o = buf[k]; lp += (o - lp) * 0.4; buf[k] = mono[i] + lp * fb; k = k + 1 === d ? 0 : k + 1; A[i] += o; B[i] += o * 0.35; }
    }
    for (let i = 0; i < N; i++) { L[i] += eL[i] + tl[i] * wet; Rr[i] += eR[i] + tr[i] * wet; }
  }
  function applause(SR) {
    const R = rng(52177), D = 7.4, N = Math.ceil(D * SR), L = new Float32Array(N), Rr = new Float32Array(N), CL = Math.round(0.045 * SR);
    for (let p = 0; p < 34; p++) {   // one person: how near, where, the hands (the colour of the clap and its thud), the pace, when he stops
      const near = R(), amp = 0.2 + 0.8 * near * near, pan = (R() * 2 - 1) * 0.9, fc = 750 + R() * 1800, q = 0.9 + R() * 1.4, tau = (0.0022 + R() * 0.0055) * SR, thud = 0.2 + R() * 0.5, tf = 260 + R() * 260,
        rate = 3.3 + R() * 2.3, t1 = 3.6 + R() * 3.2;
      let t = R() * 0.55 + (near < 0.35 ? 0.15 : 0);
      while (t < t1) {
        const x = nz(CL, R), a = amp * (0.65 + 0.35 * R()) * ss((t1 - t) / 0.9) * ss(t / 0.25 + 0.3);
        for (let i = 0; i < CL; i++) x[i] *= Math.exp(-i / tau) * (1 - Math.exp(-i / (0.00025 * SR)));
        const h = bq(x, "bp", fc * (0.94 + 0.12 * R()), q, SR), b = bq(x, "bp", tf, 1.3, SR), y = new Float32Array(CL);
        for (let i = 0; i < CL; i++) y[i] = h[i] + b[i] * thud * 1.6;
        add(L, Rr, y, Math.round(t * SR), a, pan);
        t += (1 / rate) * (0.88 + 0.24 * R());
      }
    }
    {   // the cheer under it: two voice-like bands of noise that swell and fall slowly
      const a = bq(nz(N, R), "bp", 620, 1.6, SR), b = bq(nz(N, R), "bp", 1350, 2.2, SR), c = bq(nz(N, R), "bp", 880, 1.3, SR); let m1 = 0, m2 = 0;
      for (let i = 0; i < N; i++) {
        const t = i / SR; m1 = m1 * 0.9995 + (R() - 0.5) * 0.02; m2 = m2 * 0.9995 + (R() - 0.5) * 0.02;
        const e = 0.07 * ss(t / 0.45) * ss((6.6 - t) / 2.2); L[i] += (a[i] + b[i] * 0.6) * e * Math.max(0.2, 1 + m1 * 3); Rr[i] += (c[i] + b[i] * 0.4) * e * Math.max(0.2, 1 + m2 * 3);
      }
    }
    const whistle = (t0, segs, pan, g) => {   // a finger whistle: glides [seconds, f(u) for u 0 .. 1, the gap after], a little vibrato and breath
      let t = t0, ph = 0;
      for (const [dur, fu, gap] of segs) {
        const n = Math.round(dur * SR), y = new Float32Array(n), br = bq(nz(n, R), "bp", fu(0.5), 5, SR);
        for (let i = 0; i < n; i++) { const u = i / n; ph += 2 * Math.PI * (fu(u) + 30 * Math.sin(2 * Math.PI * 6.2 * i / SR)) / SR; y[i] = (Math.sin(ph) + br[i] * 0.6) * ss(u / 0.08) * ss((1 - u) / 0.12); }
        add(L, Rr, y, Math.round(t * SR), g, pan); t += dur + (gap || 0);
      }
    };
    whistle(0.85, [[0.75, u => u < 0.2 ? 2300 + 800 * ss(u / 0.2) : u < 0.8 ? 3100 - 150 * (u - 0.2) : 3010 - 600 * ss((u - 0.8) / 0.2)]], -0.55, 0.12);
    whistle(2.35, [[0.24, u => 1800 + 1300 * ss(u), 0.12], [0.6, u => u < 0.3 ? 2000 + 1300 * ss(u / 0.3) : 3300 - 1600 * ss((u - 0.3) / 0.7)]], 0.6, 0.1);
    room(L, Rr, SR, 0.12, 0.9);
    return fin(L, Rr, 0.9);
  }
  function boom(SR, kind) {   // kind 0 a big shell, 1 with the glitter's crackle, 2 a small one
    const R = rng(8111 + kind * 131), sm = kind === 2, D = kind === 1 ? 3 : 2.4, N = Math.ceil(D * SR), L = new Float32Array(N), Rr = new Float32Array(N);
    {   // the crack of the shell
      const n = Math.round(0.03 * SR), x = nz(n, R); for (let i = 0; i < n; i++) x[i] *= Math.exp(-i / (0.0035 * SR));
      add(L, Rr, bq(x, "hp", 1200, 0.7, SR), 0, sm ? 0.55 : 0.5, 0);
    }
    const n = Math.round(0.9 * SR), y = new Float32Array(n), x = bq(bq(nz(n, R), "lp", sm ? 1600 : 800, 0.7, SR), "lp", sm ? 1600 : 800, 0.7, SR);
    {   // the blast: a low thump falling in pitch, and the air
      const tb = (sm ? 0.05 : 0.1) * SR, tt = (sm ? 0.06 : 0.12) * SR, f0 = sm ? 110 : 72; let ph = 0;
      for (let i = 0; i < n; i++) {
        ph += 2 * Math.PI * f0 * (0.62 + 0.38 * Math.exp(-i / (0.08 * SR))) / SR;
        y[i] = (1 - Math.exp(-i / (0.0015 * SR))) * (x[i] * 2.4 * Math.exp(-i / tb) + Math.sin(ph) * 0.9 * Math.exp(-i / tt));
      }
      add(L, Rr, y, Math.round(0.002 * SR), 1, 0);
    }
    {   // the roll: the bang coming back from far away, low and long; two darker echoes, one from each side
      const rl = bq(bq(nz(N, R), "lp", sm ? 400 : 230, 0.7, SR), "lp", sm ? 400 : 230, 0.7, SR), rt = (sm ? 0.35 : 0.75) * SR, g = sm ? 2 : 3.5;
      for (let i = 0; i < N; i++) { const e = (1 - Math.exp(-i / (0.035 * SR))) * Math.exp(-i / rt) * g; L[i] += rl[i] * e; Rr[i] += rl[(i + 997) % N] * e; }
      const ec = bq(y, "lp", 520, 0.7, SR);
      add(L, Rr, ec, Math.round((0.27 + R() * 0.06) * SR), sm ? 0.18 : 0.3, -0.7);
      add(L, Rr, ec, Math.round((0.62 + R() * 0.1) * SR), sm ? 0.08 : 0.15, 0.7);
    }
    if (kind === 1) {   // the glitter's crackle: some 160 tiny pops, thick at first, thinning out
      const m = Math.round(0.004 * SR);
      for (let t = 0.3; t < 2.6;) {
        t += -Math.log(1 - R() * 0.999) / (260 * Math.exp(-(t - 0.3) / 0.55) + 8); if (t >= 2.6) break;
        const p = nz(m, R); for (let i = 0; i < m; i++) p[i] *= Math.exp(-i / (0.0007 * SR));
        add(L, Rr, bq(p, "hp", 2500 + R() * 2500, 0.8, SR), Math.round(t * SR), 0.12 + 0.3 * R() * R(), R() * 1.6 - 0.8);
      }
    }
    room(L, Rr, SR, 0.1, 1.2);
    return fin(L, Rr, 0.95);
  }
  function launch(SR, kind) {   // kind 0 the hiss of a rocket going up, 1 a whistling one
    const R = rng(4409 + kind * 17), D = 1.5, N = Math.ceil(D * SR), L = new Float32Array(N), Rr = new Float32Array(N), y = new Float32Array(N), x = nz(N, R);
    {   // the lift charge: a soft low puff
      const n = Math.round(0.12 * SR), p = bq(nz(n, R), "lp", 500, 0.8, SR);
      for (let i = 0; i < n; i++) y[i] += p[i] * 3 * Math.exp(-i / (0.025 * SR)) * (1 - Math.exp(-i / (0.001 * SR)));
    }
    {   // the hiss: a band of noise rising (the rocket speeds up) and fading (it goes away)
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, a1 = 0, a2 = 0;
      for (let i = 0; i < N; i++) {
        const t = i / SR;
        if (!(i & 31)) { const w = 2 * Math.PI * (700 + 2600 * ss(t / 1.1)) / SR, al = Math.sin(w) / 4.4, a0 = 1 + al; b0 = al / a0; a1 = -2 * Math.cos(w) / a0; a2 = (1 - al) / a0; }
        const o = b0 * x[i] - b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = o;
        y[i] += o * 1.6 * ss(t / 0.05) * Math.exp(-t / 0.55) * (kind ? 0.6 : 1);
      }
    }
    if (kind === 1) { let ph = 0; for (let i = 0; i < N; i++) { const t = i / SR; ph += 2 * Math.PI * (1250 + 1700 * Math.pow(Math.min(1, t / 1.15), 0.8) + 40 * Math.sin(2 * Math.PI * 23 * t)) / SR; y[i] += Math.sin(ph) * 0.35 * ss(t / 0.07) * ss((1.25 - t) / 0.25); } }
    add(L, Rr, y, 0, 1, 0);
    room(L, Rr, SR, 0.06, 0.6);
    return fin(L, Rr, 0.8);
  }
  return {applause, boom, launch};
})();
const FWS_MK = {applause: SR => fwsGen.applause(SR), boom0: SR => fwsGen.boom(SR, 0), boom1: SR => fwsGen.boom(SR, 1), boom2: SR => fwsGen.boom(SR, 2), launch0: SR => fwsGen.launch(SR, 0), launch1: SR => fwsGen.launch(SR, 1)};
const fwBuf = {}, fwSrc = new Set(); let fwWarmed = false;
function fwMake(k) {   // the buffer of one of them, built the first time it is needed (fwWarm builds them a little before)
  if (fwBuf[k] || !ac || !FWS_MK[k]) return fwBuf[k];
  const ch = FWS_MK[k](ac.sampleRate), b = ac.createBuffer(2, ch[0].length, ac.sampleRate);
  ch.forEach((c, i) => b.getChannelData(i).set(c));
  return (fwBuf[k] = b);
}
function fwPlay(b, vol, pan, rate, delay) {   // a show sound: its level, its place left / right, its pitch, a little later (a far bang comes after its flash)
  const s = ac.createBufferSource(); s.buffer = b; s.playbackRate.value = rate || 1;
  const g = ac.createGain(); g.gain.value = vol; s.connect(g);
  if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan || 0)); g.connect(p); p.connect(master); } else g.connect(master);
  fwSrc.add(s); s.onended = () => fwSrc.delete(s);
  s.start(ac.currentTime + (delay || 0));
}
"""
s = rep(s, "// ---- the sounds of the air hockey", GEN + "// ---- the sounds of the air hockey")

API = r"""fwWarm() {   // the win show's sounds, built a little ahead (a Ludo match has begun), one at a time when the browser is idle
  if (fwWarmed || !ac) return; fwWarmed = true;
  Object.keys(FWS_MK).forEach((k, i) => setTimeout(() => { const go = () => { try { fwMake(k); } catch (e) {} }; if (window.requestIdleCallback) requestIdleCallback(go, {timeout: 4000}); else go(); }, 700 + i * 450));
},
fwApplause(r) { if (!ok()) return; const b = fwMake("applause"); if (b) fwPlay(b, r && r < 1 ? 0.6 : 0.8, 0, r || 1); },   // the crowd: 7 s of clapping, a cheer, two whistles (r < 1: again, lower and a little slower)
fwLaunch(pan, k) { if (!ok()) return; const b = fwMake(k ? "launch1" : "launch0"); if (b) fwPlay(b, 0.3, pan, 0.9 + Math.random() * 0.2); },   // a rocket going up
fwBoom(pan, size, k, delay) { if (!ok()) return; const b = fwMake("boom" + (k | 0)); if (b) fwPlay(b, 0.4 + 0.55 * size, pan, (k === 2 ? 1.08 : 0.92) + Math.random() * 0.14, delay); },   // a burst
fwStop() { for (const s of fwSrc) { try { s.stop(); } catch (e) {} } fwSrc.clear(); },   // the show is over (a key of the window, Back, a new match): silence at once
"""
s = rep(s, "mfWarm() {", API + "mfWarm() {")

# ------------------------------------------------------------------ the show (the Ludo code)
SHOW = r"""// ---- the win show (the owner, Dec 11, a video of another Ludo app's win: "Buni yutsa qara mushaklar otilib qarsaklar" = "when you win, look: fireworks shooting up, applause"):
// rockets rise from the bottom and burst all over the screen, first over the board, then (ldFwDock) behind the result window, with the bangs and the crowd (Snd.fw*); tools/add_ludo_fireworks.py
const LDFW = {on: 0, n: 0, b: 0, cv: null};
const LDFW_COL = [[46, 100], [0, 100], [125, 90], [212, 100], [280, 95], [188, 100], [330, 100], [56, 100], [24, 100]];   // hue, saturation: gold, red, green, blue, violet, cyan, pink, yellow, orange
const LDFW_KIND = [["peony", 26], ["two", 16], ["ring", 12], ["willow", 12], ["glitter", 14], ["cross", 8], ["heart", 6], ["star", 6]];
function ldFwStart() {   // I won (or, on one phone, somebody did): the show begins
  ldFwStop(1);
  const cv = document.createElement("canvas"); cv.id = "ldFw"; document.body.appendChild(cv);
  const t = performance.now();
  Object.assign(LDFW, {on: 1, cv, cx: cv.getContext("2d"), p: [], r: [], fl: [], gw: [], q: [], t0: t, last: t, next: 0, fin: 0, tok: LDU.tok, dock: 0, n: 0, b: 0, snd: 0});
  requestAnimationFrame(() => cv.classList.add("on"));
  [[250, 1], [6900, 0.94]].forEach(([ms, r]) => setTimeout(() => { try { if (LDFW.cv === cv) Snd.fwApplause(r); } catch (e) {} }, ms));   // the crowd, and once more (a little lower) while the show goes on
  LDFW.raf = requestAnimationFrame(ldFwFrame);
}
function ldFwDock() {   // the result window is open: the show goes on behind it (between its dark veil and the window)
  const F = LDFW, m = $("modal"); if (!F.cv || !m || !m.classList.contains("on")) return;
  m.insertBefore(F.cv, m.firstChild); F.dock = 1;
}
function ldFwStop(hard) {
  const F = LDFW; if (!F.cv) return;
  cancelAnimationFrame(F.raf); try { F.cv.remove(); } catch (e) {}
  F.cv = null; F.on = 0; F.p = []; F.r = []; F.fl = []; F.gw = []; F.q = [];
  if (hard) try { Snd.fwStop(); } catch (e) {}
}
function ldFwSnd(kind, x, W, size, k) {   // a sound of the show, placed left / right where it happens
  const pan = (x / (W || 1) * 2 - 1) * 0.75;
  try { if (kind === "launch") Snd.fwLaunch(pan, k); else Snd.fwBoom(pan, size, k, 0.04 + Math.random() * 0.1); } catch (e) {}
}
function ldFwBurst(F, x, y, big, W, H, u) {   // a shell bursts at x, y
  let w = Math.random() * LDFW_KIND.reduce((a, k) => a + k[1], 0), kind = "peony";
  for (const [k, n] of LDFW_KIND) { if ((w -= n) < 0) { kind = k; break; } }
  if (F.b < 2) kind = F.b ? "two" : "peony";   // the first two: big round ones, so the show starts clearly
  const pick = () => LDFW_COL[Math.random() * LDFW_COL.length | 0], col = kind === "willow" ? [42, 92] : kind === "glitter" ? [48, 70] : kind === "heart" ? [345, 100] : kind === "star" ? [50, 100] : pick();
  const R0 = Math.min(W, H) * (big ? 0.36 : 0.27) * (0.85 + Math.random() * 0.3), sp = R0 * 1.9, sz = (big ? 2.5 : 2.1) * u;
  const add = (vx, vy, o) => { if (F.p.length < 2200) F.p.push(Object.assign({x, y, px: x, py: y, vx, vy, age: 0, life: 1.15 + Math.random() * 0.5, h: col[0], s: col[1], drag: 1.7, g: 55 * u, sz, tr: 1}, o)); };
  const ball = (n, v, o) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, z = Math.random() * 2 - 1, r = Math.sqrt(1 - z * z) * v * (0.93 + Math.random() * 0.1); add(Math.cos(a) * r, Math.sin(a) * r, o); } };
  const shape = (pts, v, o) => { for (const [px, py] of pts) add(px * v, py * v, Object.assign({g: 22 * u}, o)); };
  switch (kind) {
    case "peony": ball(big ? 150 : 110, sp); break;
    case "two": { const c2 = pick(); ball(big ? 125 : 95, sp); ball(big ? 55 : 40, sp * 0.5, {h: c2[0], s: c2[1]}); break; }
    case "ring": { const n = big ? 72 : 56, q = 0.3 + Math.random() * 0.7, th = Math.random() * Math.PI, c = Math.cos(th), si = Math.sin(th);
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rx = Math.cos(a) * sp, ry = Math.sin(a) * sp * q; add(rx * c - ry * si, rx * si + ry * c); }
      ball(14, sp * 0.25, {h: 50, s: 60}); break; }
    case "willow": ball(big ? 90 : 70, sp * 0.85, {life: 2.3 + Math.random() * 0.8, drag: 2.3, g: 120 * u, sz: sz * 0.8, tr: 2.6}); break;
    case "glitter": ball(big ? 110 : 85, sp, {gl: 1, life: 1.5 + Math.random() * 0.5}); break;
    case "cross": ball(9, sp * 0.8, {cr: 1, life: 0.55 + Math.random() * 0.1, sz: sz * 1.3}); ball(30, sp * 0.45, {}); break;
    case "heart": { const pts = []; for (let i = 0; i < 76; i++) { const t = i / 76 * Math.PI * 2; pts.push([16 * Math.pow(Math.sin(t), 3) / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17]); } shape(pts, sp); break; }
    case "star": { const pts = [], V = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.42 : 1; V.push([Math.cos(a) * r, Math.sin(a) * r]); }
      for (let k = 0; k < 10; k++) { const [ax, ay] = V[k], [bx, by] = V[(k + 1) % 10]; for (let j = 0; j < 8; j++) pts.push([ax + (bx - ax) * j / 8, ay + (by - ay) * j / 8]); } shape(pts, sp); break; }
  }
  F.fl.push({x, y, r: R0 * 0.75, age: 0, life: 0.25, h: col[0]});
  F.gw.push({x, y, r: R0, age: 0, life: kind === "willow" ? 2.4 : 1.5, h: col[0], s: col[1]});   // the lit smoke of the burst: a soft coloured glow that spreads and fades
  F.b++;
  ldFwSnd("boom", x, W, big ? 1 : 0.6, kind === "glitter" ? 1 : big ? 0 : 2);
}
function ldFwLaunch(F, W, H, u) {   // a rocket from the bottom of the screen; it bursts when it stops rising (T s later, at 8 - 48 % of the height); behind the window: where the window does not hide it
  const pn = F.dock && F.cv.parentNode ? F.cv.parentNode.querySelector(".panel") : null, m = Math.min(W, H) * 0.1; let x, ty;
  for (let k = 0; k < 8; k++) {
    x = W * (0.06 + Math.random() * 0.88); ty = H * (0.08 + Math.random() * 0.4);
    if (!pn || x < pn.offsetLeft - m || x > pn.offsetLeft + pn.offsetWidth + m || ty < pn.offsetTop - m || ty > pn.offsetTop + pn.offsetHeight) break;
  }
  const T = 0.85 + Math.random() * 0.45, y0 = H + 4 * u, h = y0 - ty;
  F.r.push({x, y: y0, vx: (Math.random() - 0.5) * 50 * u, vy: -2 * h / T, g: 2 * h / (T * T), t: 0, T, big: F.n < 2 || Math.random() < 0.35});
  F.n++; ldFwSnd("launch", x, W, 0, Math.random() < 0.35 ? 1 : 0);
}
function ldFwFrame(now) {
  const F = LDFW, m = $("modal"); if (!F.cv) return;
  if (F.tok !== LDU.tok || !LDU.on || (F.dock && !(m && m.classList.contains("on")))) return ldFwStop(1);   // a key of the window, Back, a new match, the screen left
  F.raf = requestAnimationFrame(ldFwFrame);
  const cv = F.cv, cx = F.cx, dpr = Math.min(1.5, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const dt = Math.min(0.05, Math.max(0, (now - F.last) / 1000)), t = (now - F.t0) / 1000, u = Math.min(W, H) / 400; F.last = now;
  // the program: two rockets at once, then one every 0.3 - 0.7 s (now and then a salvo of 2 - 3), a finale of five at ~9 s; nothing new after 18 s
  if (t < 18) {
    if (t >= F.next) { const k = F.n < 2 ? 1 : Math.random() < 0.25 ? 2 + (Math.random() < 0.4) : 1; for (let i = 0; i < k; i++) F.q.push(t + i * 0.14); F.next = t + (F.n < 2 ? 0.25 : 0.28 + Math.random() * 0.4); }
    if (!F.fin && t > 9) { F.fin = 1; for (let i = 0; i < 5; i++) F.q.push(t + 0.2 + i * 0.16); F.next = t + 2.2; }
  } else if (!F.r.length && !F.p.length && !F.fl.length && !F.gw.length) return ldFwStop(0);
  F.q = F.q.filter(at => at > t || (ldFwLaunch(F, W, H, u), false));
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cx.globalCompositeOperation = "destination-out"; cx.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 14).toFixed(3)})`; cx.fillRect(0, 0, W, H);   // the old frame fades: that is the trails
  cx.globalCompositeOperation = "lighter"; cx.lineCap = "round";
  for (const f of F.fl) {   // the flash of a burst
    f.age += dt; const a = Math.max(0, 1 - f.age / f.life), gr = cx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
    gr.addColorStop(0, `rgba(255,255,240,${(0.55 * a).toFixed(3)})`); gr.addColorStop(0.35, `hsla(${f.h},100%,65%,${(0.22 * a).toFixed(3)})`); gr.addColorStop(1, "hsla(0,0%,0%,0)");
    cx.fillStyle = gr; cx.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
  }
  F.fl = F.fl.filter(f => f.age < f.life);
  for (const g of F.gw) {   // the glow of a burst
    g.age += dt; const a = Math.pow(Math.max(0, 1 - g.age / g.life), 1.5), r = g.r * (0.35 + 0.85 * (1 - Math.exp(-3 * g.age))), gr = cx.createRadialGradient(g.x, g.y, 0, g.x, g.y, r);
    gr.addColorStop(0, `hsla(${g.h},${g.s}%,62%,${(0.2 * a).toFixed(3)})`); gr.addColorStop(0.6, `hsla(${g.h},${g.s}%,55%,${(0.08 * a).toFixed(3)})`); gr.addColorStop(1, "hsla(0,0%,0%,0)");
    cx.fillStyle = gr; cx.fillRect(g.x - r, g.y - r, r * 2, r * 2);
  }
  F.gw = F.gw.filter(g => g.age < g.life);
  for (const r of F.r) {   // the rockets: a bright head and a trail of falling gold sparks
    r.t += dt; r.vy += r.g * dt; r.x += r.vx * dt; r.y += r.vy * dt;
    for (let i = 0; i < 2 && F.p.length < 2200; i++) F.p.push({x: r.x, y: r.y, px: r.x, py: r.y, vx: (Math.random() - 0.5) * 30 * u, vy: (20 + Math.random() * 40) * u, age: 0, life: 0.3 + Math.random() * 0.25, h: 40, s: 90, drag: 3, g: 120 * u, sz: 1.3 * u, tr: 1, hot: 1});
    cx.fillStyle = "hsla(48,100%,88%,1)"; cx.beginPath(); cx.arc(r.x, r.y, 1.9 * u, 0, Math.PI * 2); cx.fill();
    if (r.t >= r.T) { r.done = 1; ldFwBurst(F, r.x, r.y, r.big, W, H, u); }
  }
  F.r = F.r.filter(r => !r.done);
  const born = [];
  for (const q of F.p) {   // the stars
    q.age += dt; const k = Math.exp(-q.drag * dt); q.px = q.x; q.py = q.y; q.vx *= k; q.vy = q.vy * k + q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt;
    const f = q.age / q.life; if (f >= 1) { if (q.cr) for (let j = 0; j < 4; j++) { const a = Math.atan2(q.vy, q.vx) + Math.PI / 4 + j * Math.PI / 2, v = 95 * u; born.push({x: q.x, y: q.y, px: q.x, py: q.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 0.6 + Math.random() * 0.3, h: q.h, s: q.s, drag: 1.8, g: 60 * u, sz: q.sz * 0.75, tr: 1}); } continue; }
    let a = Math.pow(1 - f, 1.2); const l = q.hot ? 70 : f < 0.1 ? 90 : 64 - 12 * f;
    if (q.gl && f > 0.4) { a *= Math.random() < 0.5 ? 1 : 0.12; if (Math.random() < 0.2) born.push({x: q.x, y: q.y, px: q.x, py: q.y, vx: (Math.random() - 0.5) * 40 * u, vy: (Math.random() - 0.3) * 40 * u, age: 0, life: 0.12 + Math.random() * 0.15, h: 50, s: 20, drag: 4, g: 40 * u, sz: 1.1 * u, tr: 1}); }
    else if (f > 0.75) a *= 0.6 + 0.4 * Math.random();   // they twinkle out
    cx.strokeStyle = `hsla(${q.h},${q.s}%,${l | 0}%,${a.toFixed(3)})`; cx.lineWidth = q.sz * (1 - 0.45 * f);
    cx.beginPath(); cx.moveTo(q.x - (q.x - q.px) * q.tr, q.y - (q.y - q.py) * q.tr); cx.lineTo(q.x, q.y); cx.stroke();
  }
  F.p = F.p.filter(q => q.age < q.life);
  for (const b of born) if (F.p.length < 2200) F.p.push(b);
}
"""
s = rep(s, "function ldExitAsk() {", SHOW + "function ldExitAsk() {")

# the end of a match: the show for the winner (burst() was the billiards' confetti, drawn under the Ludo screen: nobody saw it)
s = rep(s, 'try { if (mine) { burst(); Snd.win(); } else Snd.lose(); } catch (e) {}', 'try { if (mine) { Snd.win(); ldFwStart(); } else Snd.lose(); } catch (e) {}', 2)
s = rep(s, 'scene: mine ? "room" : ""});\n  }, 1300);', 'scene: mine ? "room" : ""}); ldFwDock();\n  }, 1300);')
s = rep(s, 'scene: mine ? "room" : ""});\n  }, 1500);', 'scene: mine ? "room" : ""}); ldFwDock();\n  }, 1500);')
# leaving the screen: the show stops at once (its sounds too)
s = rep(s, 'function ldClose() { LDU.tok++; LDU.on = false;', 'function ldClose() { ldFwStop(1); LDU.tok++; LDU.on = false;')
# a match begins: the show's sounds are built a little ahead
s = rep(s, 'function ldGo(o) {   // o: {mode: "bot" | "local", n (2 / 3 / 4), gm (classic / quick / kill)}  |  {mode: "online", ...} (ldNetOpen)\n',
        'function ldGo(o) {   // o: {mode: "bot" | "local", n (2 / 3 / 4), gm (classic / quick / kill)}  |  {mode: "online", ...} (ldNetOpen)\n  ldFwStop(1); try { Snd.fwWarm(); } catch (e) {}\n')

CSS = r"""#ldScr.on{display:block}
#ldFw{position:fixed;inset:0;width:100%;height:100%;z-index:99986;pointer-events:none;opacity:0;transition:opacity .35s;background:radial-gradient(ellipse 80% 75% at 50% 50%,#0002 20%,#000a 100%)}
#ldFw.on{opacity:1}
#modal>#ldFw{position:absolute;z-index:0;background:none}   /* behind the result window, over its dark veil */
#modal:has(>#ldFw)>.panel{position:relative;z-index:1}"""
s = rep(s, "#ldScr.on{display:block}", CSS)

open(PATH, "w", encoding="utf-8").write(s)
print("ok")
