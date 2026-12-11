#!/usr/bin/env python3
"""The Ludo win show's sound becomes the owner's own fireworks recording (Dec 11 (5)).

The owner, Dec 11, with his recording (tools/art/ludo_salyut.m4a, 7.85 s) and our video of the win show:
"Galaba qilganda salyutni ovozi g'alati chiqyapti shuning uchun 1 chidegini qoy 2 chidegini ovozini o'rniga"
= "when you win, the salute's sound comes out strange, so put the first one in place of the second one's sound".

What this does to index.html (run once; it stops if FW_REC is already there):
- the computed sounds of the show (fwsGen: the crowd, the bangs, the rockets) are removed; his recording goes in as an mp3
  data URL (FW_REC, 128 kb/s, made here with ffmpeg) and is decoded when a Ludo match starts (Snd.fwWarm);
- the show plays it twice (LDFW_PLAYS: 0.9 s after the win, then right after the first ends) and a shell bursts on each of
  its bangs (LDFW_HITS: the times of the bangs in the decoded mp3, measured; tools/test_ludo_fw_sound.js checks them
  against the audio): a rocket is sent up so that it bursts on the bang; the small far bangs are small bursts high up;
- no sound per rocket / burst any more (ldFwSnd is gone);
- ldFinish runs once per match (a late second call counted the win twice and restarted the show and its sound).
"""
import base64, os, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, "index.html")
SRC = os.path.join(ROOT, "tools", "art", "ludo_salyut.m4a")
s = open(P, encoding="utf-8").read()
if "const FW_REC = " in s:
    sys.exit("FW_REC is already in index.html")


def rep(old, new, n=1):
    global s
    c = s.count(old)
    assert c == n, (c, old[:120])
    s = s.replace(old, new)


def cut(a, b, new):   # replace from the text a up to (not including) the text b
    global s
    i = s.index(a); j = s.index(b, i)
    assert s.count(a) == 1
    s = s[:i] + new + s[j:]


with tempfile.TemporaryDirectory() as td:
    mp3 = os.path.join(td, "rec.mp3")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", SRC, "-c:a", "libmp3lame", "-b:a", "128k", "-ar", "44100", mp3], check=True)
    b64 = base64.b64encode(open(mp3, "rb").read()).decode()

# 1. the computed sounds out, his recording in
cut("// ---- the Ludo win show's sounds (the owner, Dec 11,", "function fwPlay(",
    "// ---- the Ludo win show's sound: the owner's own fireworks recording (Dec 11: \"salyutni ovozi g'alati chiqyapti ... 1 chidegini qoy\" = the salute sounds strange,\n"
    "// put my recording in its place), 7.85 s: bangs (the show's bursts fall on them: LDFW_HITS) and two whistles; the show plays it twice. tools/add_ludo_fw_rec.py, tools/art/ludo_salyut.m4a\n"
    f"const FW_REC = \"data:audio/mpeg;base64,{b64}\";\n"
    "const fwSrc = new Set(); let fwRecBuf = null, fwRecBusy = null;\n"
    "function fwRecGet() {   // decoded once (Snd.fwWarm does it when a Ludo match starts)\n"
    "  if (fwRecBuf || !ac) return Promise.resolve(fwRecBuf);\n"
    "  return fwRecBusy || (fwRecBusy = fetch(FW_REC).then(r => r.arrayBuffer()).then(buf => new Promise((res, rej) => ac.decodeAudioData(buf, res, rej))).then(b => (fwRecBuf = b)).catch(() => null).finally(() => { fwRecBusy = null; }));\n"
    "}\n")
rep("function fwPlay(b, vol, pan, rate, delay) {   // a show sound: its level, its place left / right, its pitch, a little later (a far bang comes after its flash)",
    "function fwPlay(b, vol, pan, rate, delay, off) {   // a show sound: its level, its place left / right, its pitch, a little later; off: from that second of it")
rep("  s.start(ac.currentTime + (delay || 0));\n}\n// ---- the sounds of the air hockey",
    "  s.start(ac.currentTime + (delay || 0), off || 0);\n}\n// ---- the sounds of the air hockey")
cut("fwWarm() {   // the win show's sounds, built a little ahead", "fwStop() {",
    "fwWarm() { if (ac) fwRecGet(); },   // the win show's recording, decoded a little ahead (a Ludo match has begun)\n"
    "fwRec(at) {   // the owner's fireworks recording, from performance.now() = at (decoded late: it starts at once from where it would be, so its bangs stay on the bursts)\n"
    "  if (!ok()) return;\n"
    "  const go = b => { if (!b || !ac || !LDFW.cv) return; const d = (at - performance.now()) / 1000; if (-d < b.duration - 0.3) fwPlay(b, 0.85, 0, 1, Math.max(0, d), Math.max(0, -d)); };\n"
    "  if (fwRecBuf) go(fwRecBuf); else fwRecGet().then(go);\n"
    "},\n")

# 2. the program of the show: his bangs
rep('const LDFW_KIND = [["peony", 26],',
    "const LDFW_HITS = [[0.06, 1], [1.695, 0.85], [1.87, 0.45], [1.965, 0.5], [3.935, 1], [4.07, 0.5], [4.26, 0.8], [4.43, 1], [4.515, 0.7], [4.685, 0.8], [5.045, 0.85], [5.25, 0.8], [5.825, 0.3], [6.045, 0.35], [6.18, 0.3]];   // the bangs of the owner's recording (s, size): a shell bursts on each\n"
    "const LDFW_PLAYS = [0.9, 8.75];   // his recording (7.85 s) starts at these seconds of the show: twice, one after the other\n"
    'const LDFW_KIND = [["peony", 26],')
rep("  Object.assign(LDFW, {on: 1, cv, cx: cv.getContext(\"2d\"), p: [], r: [], fl: [], gw: [], q: [], t0: t, last: t, next: 0, fin: 0, tok: LDU.tok, dock: 0, n: 0, b: 0, snd: 0});\n",
    "  const q = []; for (const p of LDFW_PLAYS) for (const [h, z] of LDFW_HITS) { const T = (z < 0.5 ? 0.75 : 0.85) + Math.random() * 0.3; q.push([Math.max(0, p + h - T), p + h, z]); }   // [rocket up, burst, size]\n"
    "  Object.assign(LDFW, {on: 1, cv, cx: cv.getContext(\"2d\"), p: [], r: [], fl: [], gw: [], q: q.sort((a, b) => a[0] - b[0]), t0: t, last: t, tok: LDU.tok, dock: 0, n: 0, b: 0});\n")
rep("  [[250, 1], [6900, 0.94]].forEach(([ms, r]) => setTimeout(() => { try { if (LDFW.cv === cv) Snd.fwApplause(r); } catch (e) {} }, ms));   // the crowd, and once more (a little lower) while the show goes on\n",
    "  LDFW_PLAYS.forEach(p => setTimeout(() => { try { if (LDFW.cv === cv) Snd.fwRec(t + p * 1000); } catch (e) {} }, Math.max(0, p * 1000 - 600)));   // his recording, twice (each asked for a little before: a sleeping sound wakes up for the second): its bangs fall on the bursts\n")
cut("  // the program: two rockets at once, then one every 0.3 - 0.7 s", "  cx.setTransform(dpr, 0, 0, dpr, 0, 0);",
    "  // the program (ldFwStart): his recording twice, a rocket goes up so that its shell bursts on a bang of it; the show ends when the last star is out\n"
    "  F.q = F.q.filter(e => e[0] > t || (ldFwLaunch(F, W, H, u, t, e), false));\n"
    "  if (!F.q.length && !F.r.length && !F.p.length && !F.fl.length && !F.gw.length) return ldFwStop(0);\n")
rep("    if (r.t >= r.T) { r.done = 1; ldFwBurst(F, r.x, r.y, r.big, W, H, u); }",
    "    if (t >= r.at) { r.done = 1; ldFwBurst(F, r.x, r.y, r.big, W, H, u, r.z); }   // on its bang (by the clock: a slow frame does not make it late)")
rep("function ldFwLaunch(F, W, H, u) {   // a rocket from the bottom of the screen; it bursts when it stops rising (T s later, at 8 - 48 % of the height); behind the window: where the window does not hide it\n"
    "  const pn = F.dock",
    "function ldFwLaunch(F, W, H, u, t, e) {   // a rocket from the bottom of the screen (e = [up, burst, size]); it bursts when it stops rising, on its bang, at 8 - 48 % of the height (a small far one higher); behind the window: where the window does not hide it\n"
    "  const far = e[2] < 0.5, pn = F.dock")
rep("    x = W * (0.06 + Math.random() * 0.88); ty = H * (0.08 + Math.random() * 0.4);",
    "    x = W * (0.06 + Math.random() * 0.88); ty = H * (far ? 0.06 + Math.random() * 0.18 : 0.08 + Math.random() * 0.4);")
rep("  const T = 0.85 + Math.random() * 0.45, y0 = H + 4 * u, h = y0 - ty;\n"
    "  F.r.push({x, y: y0, vx: (Math.random() - 0.5) * 50 * u, vy: -2 * h / T, g: 2 * h / (T * T), t: 0, T, big: F.n < 2 || Math.random() < 0.35});\n"
    "  F.n++; ldFwSnd(\"launch\", x, W, 0, Math.random() < 0.35 ? 1 : 0);\n",
    "  const T = Math.max(0.3, e[1] - t), y0 = H + 4 * u, h = y0 - ty;\n"
    "  F.r.push({x, y: y0, vx: (Math.random() - 0.5) * 50 * u, vy: -2 * h / T, g: 2 * h / (T * T), t: 0, T, at: e[1], z: e[2], big: e[2] >= 0.75});\n"
    "  F.n++;\n")
cut("function ldFwSnd(kind, x, W, size, k) {", "function ldFwBurst(", "")
rep("function ldFwBurst(F, x, y, big, W, H, u) {   // a shell bursts at x, y",
    "function ldFwBurst(F, x, y, big, W, H, u, z) {   // a shell bursts at x, y (z: the size of its bang; a small far one is small)")
rep("  const R0 = Math.min(W, H) * (big ? 0.36 : 0.27) * (0.85 + Math.random() * 0.3),",
    "  const R0 = Math.min(W, H) * (big ? 0.36 : 0.27) * (0.85 + Math.random() * 0.3) * (z < 0.5 ? 0.6 : 1),")
rep("  F.b++;\n  ldFwSnd(\"boom\", x, W, big ? 1 : 0.6, kind === \"glitter\" ? 1 : big ? 0 : 2);\n}", "  F.b++;\n}")

# 3. a match ends once: a second ldFinish (a late ldTurn timer) counted the win twice and started the show (and his recording) again
rep("function ldFinish() {   // the end of a match on this phone\n  const G = LDU.G,",
    "function ldFinish() {   // the end of a match on this phone (once per match: a second call, e.g. a late timer, would count the win twice and start the show again)\n  if (LDU.finTok === LDU.tok) return; LDU.finTok = LDU.tok;\n  const G = LDU.G,")

for k in ("fwsGen", "FWS_MK", "fwMake", "ldFwSnd", "fwApplause", "fwLaunch", "fwBoom"):
    assert k not in s, k
open(P, "w", encoding="utf-8").write(s)
print("index.html: the win show plays the owner's recording (%d KB mp3)" % (len(b64) * 3 // 4 // 1024))
