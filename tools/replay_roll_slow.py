#!/usr/bin/env python3
"""Run once (Dec 11): the replay window's balls turn as they did on the table, and its Slow key really slows the shot.

The owner (Dec 11, a screen recording of the replay of "O'yinni yutqazgan zarba"): "the balls just slide, like a car, the ball's turning is not seen;
the last shot too: when Slow is pressed it still runs fast, the slowing does not work at all".

- the recorder (proRecFrame) keeps every ball's orientation (p, q: the game's own, turned by spinBall from the real spin each frame) beside its position;
  a shot that came by a link (positions only) gets the rolling its path gives (proRepOrient).
- the window paints the game's own textured balls (drawBall with that orientation) in place of the fixed icon balls (number always up).
- Slow = a quarter of the shot's speed (was 0.4 of a 10 s-squeezed shot: a long shot was played at its real speed), the frames in between are
  interpolated (no frame shown 2-3 times), the key is lit while it is on and the picture says "0.25x"; Again keeps the chosen speed;
  the keys wait while the 10 s clip is being recorded.
"""
import sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
f = ROOT / "index.html"
s = f.read_text(encoding="utf-8")
if "function proRepOrient(" in s:
    print("already applied"); sys.exit(0)


def rep(old, new, n=1):
    global s
    c = s.count(old)
    assert c == n, (c, old[:120])
    s = s.replace(old, new)


# 1) the recorder: orientation beside the position
rep('G.rec = {f: [], nums: G.balls.map(b => b.n), look: null,',
    'G.rec = {f: [], o: [], nums: G.balls.map(b => b.n), look: null,')
rep('''function proRecFrame(G) {
  const r = G.rec; if (!r || r.f.length >= REC_MAX) return;
  const a = new Float32Array(G.balls.length * 2);
  G.balls.forEach((b, i) => { a[2 * i] = b.out ? -9999 : b.x; a[2 * i + 1] = b.y; });
  r.f.push(a);
}''', '''function proRecFrame(G) {   // (Dec 11: and every ball's orientation, p and q, as spinBall turned it from the real spin: the replay turns the balls as they turned)
  const r = G.rec; if (!r || r.f.length >= REC_MAX) return;
  const a = new Float32Array(G.balls.length * 2), o = r.o ? new Float32Array(G.balls.length * 6) : null;
  G.balls.forEach((b, i) => { a[2 * i] = b.out ? -9999 : b.x; a[2 * i + 1] = b.y; if (o && b.p && b.q) { o[6 * i] = b.p[0]; o[6 * i + 1] = b.p[1]; o[6 * i + 2] = b.p[2]; o[6 * i + 3] = b.q[0]; o[6 * i + 4] = b.q[1]; o[6 * i + 5] = b.q[2]; } });
  r.f.push(a); if (o) r.o.push(o);
}''')

# 2) the keys: Again keeps the speed, Slow toggles a quarter speed, nothing restarts while the clip is recorded
rep('''    if (b.dataset.a === "close") proRepClose(); else if (R && b.dataset.a === "again") { R.speed = 1; proRepPlay(R); } else if (R && b.dataset.a === "slow") { R.speed = R.speed === 1 ? 0.4 : 1; proRepPlay(R); } else if (R && b.dataset.a === "share") proShareClip(R); });''',
    '''    if (b.dataset.a === "close") proRepClose(); else if (R && R.recording) return; else if (R && b.dataset.a === "again") proRepPlay(R); else if (R && b.dataset.a === "slow") { R.speed = R.speed === 1 ? REP_SLOW : 1; proRepPlay(R); } else if (R && b.dataset.a === "share") proShareClip(R); });''')
rep('''  PRO.rep = {F, entry, o, speed: 1, raf: 0};''',
    '''  PRO.rep = {F, entry, o, speed: 1, raf: 0, bo: F.nums.map(n => ({n, p: [0, 0, 1], q: [0, -1, 0]}))};   // (the window's own balls: their turned pictures are cached on them)''')

# 3) playing: frames per second from the speed, fractional frames
rep('''function proRepPlay(R) {
  cancelAnimationFrame(R.raf); R.t0 = performance.now(); R.trail = []; R.pots = []; R.vis = null; R.last = -1; R.finished = false;
  const N = R.F.f.length, stride = Math.max(1, N / (REP_SEC * 60)), hold = 0.9, total = N / (60 * stride * R.speed) + hold;
  const tick = now => {
    if (PRO.rep !== R) return;
    const el = Math.max(0, (now - R.t0) / 1000), pos = Math.max(0, Math.min(N - 1, Math.floor(el * 60 * stride * R.speed)));   // (the frame's time stamp can be a few ms older than t0)
    try { proRepPaint(R, pos, Math.min(1, el / total)); } catch (e) { console.error("replay", e); }''',
    '''// Speed (Dec 11, the owner: "when Slow is pressed it still runs fast"): normal = the shot's own speed (a shot longer than 10 s is played in 10 s, the clip's length);
// Slow = a quarter of the shot's own speed (at most 40 s). It was 0.4 of the normal one, so a long shot squeezed into 10 s was played at about its real speed, and every frame was shown 2-3 times.
const REP_SLOW = 0.25;
function proRepRate(R) {   // recorded frames per second of the window
  const N = R.F.f.length;
  return R.speed === 1 ? 60 * Math.max(1, N / (REP_SEC * 60)) : Math.max(60 * R.speed, N / 40);
}
function proRepKeys(R) {   // the Slow key is lit while the shot is played slowly
  const k = document.querySelector("#proRep [data-a=slow]"); if (k) k.classList.toggle("pr-on", R.speed !== 1);
}
function proRepPlay(R) {
  cancelAnimationFrame(R.raf); R.t0 = performance.now(); R.trail = []; R.pots = []; R.vis = null; R.last = -1; R.finished = false;
  const N = R.F.f.length, rate = proRepRate(R), hold = 0.9, total = (N - 1) / rate + hold;
  proRepKeys(R);
  const tick = now => {
    if (PRO.rep !== R) return;
    const el = Math.max(0, (now - R.t0) / 1000), pos = Math.max(0, Math.min(N - 1, el * rate));   // (the frame's time stamp can be a few ms older than t0; pos has a fraction: the balls are placed between two recorded frames)
    try { proRepPaint(R, pos, Math.min(1, el / total)); } catch (e) { console.error("replay", e); }''')

# 4) painting: the game's own balls, turned; between two frames
rep('''function proRepPaint(R, pos, prog) {
  const c = $("proRepC"), g = c.getContext("2d"), F = R.F, saved = ctx, nb = F.nums.length;''',
    '''function proRepOrient(F) {   // each frame's orientation of every ball: the recorded one, or (a shot that came by a link: positions only) the rolling its path gives
  if (F.o && F.o.length === F.f.length) return F.o;
  if (F.oR) return F.oR;
  const nb = F.nums.length, out = [], bs = F.nums.map((n, i) => { const p = norm3([0.35 * Math.sin(i * 1.7 + 0.4), 0.35 * Math.cos(i * 2.3 + 1.1), 1]), q0 = [Math.cos(i * 0.9), Math.sin(i * 0.9), 0], d = q0[0] * p[0] + q0[1] * p[1]; return {p, q: norm3([q0[0] - p[0] * d, q0[1] - p[1] * d, -p[2] * d])}; });
  for (let k = 0; k < F.f.length; k++) {
    const a = F.f[k], pr = F.f[k ? k - 1 : 0], o = new Float32Array(nb * 6);
    for (let i = 0; i < nb; i++) {
      const b = bs[i];
      if (k && a[2 * i] > -9000 && pr[2 * i] > -9000) { const dx = a[2 * i] - pr[2 * i], dy = a[2 * i + 1] - pr[2 * i + 1]; if (dx * dx + dy * dy < 1600) rollBall(b, dx, dy); }
      o.set(b.p, 6 * i); o.set(b.q, 6 * i + 3);
    }
    out.push(o);
  }
  return (F.oR = out);
}
function proRepPaint(R, fpos, prog) {
  const c = $("proRepC"), g = c.getContext("2d"), F = R.F, saved = ctx, nb = F.nums.length, N = F.f.length, pos = Math.floor(fpos), t = fpos - pos, nx = Math.min(N - 1, pos + 1);''')
rep('''    const a = F.f[pos];
    for (const p of R.pots) { const age = pos - p.k; if (age < 26) { g.strokeStyle = `rgba(255,230,140,${1 - age / 26})`; g.lineWidth = 4; g.beginPath(); g.arc(p.x, p.y, 20 + age * 1.5, 0, 7); g.stroke(); } }
    for (let i = nb - 1; i >= 0; i--) { if (a[2 * i] < -9000) continue; drawBall(iconBall(F.nums[i]), a[2 * i], a[2 * i + 1], 1); }   // (the cue ball is index 0: painted last, on top)''',
    '''    const a = F.f[pos], a1 = F.f[nx], O = proRepOrient(F), o0 = O[pos], o1 = O[nx];
    for (const p of R.pots) { const age = fpos - p.k; if (age < 26) { g.strokeStyle = `rgba(255,230,140,${1 - age / 26})`; g.lineWidth = 4; g.beginPath(); g.arc(p.x, p.y, 20 + age * 1.5, 0, 7); g.stroke(); } }
    const sb = sprBudget; sprBudget = 99;   // (the game's per-frame share of re-turned ball pictures is for the table behind: every ball of the window may turn)
    try {
      for (let i = nb - 1; i >= 0; i--) {   // the game's own textured balls, turned as they were (the cue ball is index 0: painted last, on top)
        if (a[2 * i] < -9000) continue;
        const b = R.bo[i], j = 6 * i, x0 = a[2 * i], y0 = a[2 * i + 1], x1 = a1[2 * i], y1 = a1[2 * i + 1], mv = x1 > -9000 && (x1 - x0) ** 2 + (y1 - y0) ** 2 < 1600, u = mv ? t : 0;
        for (let m = 0; m < 3; m++) { b.p[m] = o0[j + m] + (o1[j + m] - o0[j + m]) * u; b.q[m] = o0[j + 3 + m] + (o1[j + 3 + m] - o0[j + 3 + m]) * u; }
        norm3(b.p); const d = b.p[0] * b.q[0] + b.p[1] * b.q[1] + b.p[2] * b.q[2]; for (let m = 0; m < 3; m++) b.q[m] -= b.p[m] * d; norm3(b.q);
        drawBall(b, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, 1);
      }
    } finally { sprBudget = sb; }''')
rep('''    g.shadowBlur = 0; g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(0, REP_H - 5, REP_W, 5); g.fillStyle = "#ffd24d"; g.fillRect(0, REP_H - 5, REP_W * prog, 5);''',
    '''    if (R.speed !== 1) { const sl = "🐢 " + R.speed + "×"; g.font = `26px ${FONT}`; const sw = g.measureText(sl).width + 24; g.shadowBlur = 0; g.fillStyle = "rgba(6,10,24,.78)"; rr(REP_W - 14 - sw, 10, sw, 40, 10); g.fill(); g.strokeStyle = "rgba(159,230,255,.7)"; g.lineWidth = 2; g.stroke(); g.textAlign = "right"; g.fillStyle = "#9fe6ff"; g.fillText(sl, REP_W - 26, 31); }   // slow motion, said on the picture too (on a dark plate: the rail's pattern is behind it)
    g.shadowBlur = 0; g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(0, REP_H - 5, REP_W, 5); g.fillStyle = "#ffd24d"; g.fillRect(0, REP_H - 5, REP_W * prog, 5);''')

# 5) the 10 s clip: recorded at the normal speed, the player's speed comes back afterwards, the keys wait meanwhile
rep('''  mr.onstop = () => cb(chunks.length ? new Blob(chunks, {type: mr.mimeType || mt || "video/webm"}) : null);
  R.speed = 1; proRepPlay(R); mr.start(250);''',
    '''  const sp = R.speed; R.recording = true;
  mr.onstop = () => { R.recording = false; R.speed = sp; proRepKeys(R); cb(chunks.length ? new Blob(chunks, {type: mr.mimeType || mt || "video/webm"}) : null); };
  R.speed = 1; proRepPlay(R); mr.start(250);''')

# 6) the lit Slow key (the game's orange key)
rep('''html.mh460 #proRep .btn{min-height:34px;padding:2px 10px!important;border-width:8px!important;border-image-width:16px!important;font-size:16px}''',
    '''html.mh460 #proRep .btn{min-height:34px;padding:2px 10px!important;border-width:8px!important;border-image-width:16px!important;font-size:16px}
#proRep .btn.pr-on{border-image-source:var(--b-green2)!important;filter:hue-rotate(-62deg) brightness(1.08)}''')

f.write_text(s, encoding="utf-8")
print("ok")
