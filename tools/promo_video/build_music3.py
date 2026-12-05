#!/usr/bin/env python3
# The "pool hall" music of the promo (v3, Dec 5).  The owner: the trailer score of v2 was not billiard-like ("make the music fit billiards").  This one is a confident, swung funk / hip-hop groove at 112 bpm in A minor
# (Am9 | D9 | Fmaj7 | E7#9), and its drum kit is the GAME'S OWN BILLIARD RECORDINGS: the ball clacks are the hi-hats and ticks, the cue strike is the backbeat, a rail thud (an octave down) is the wood in the kick,
# a ball dropping in a pocket is the last note; the video's break shot is answered by a real break (cue strike + a scatter of clacks).  The recordings are REAL_HITS of index.html (the sound-lab hits the owner approved), read from
# there at run time; everything else is synthesised with numpy: a sub bass, a Rhodes-like electric piano (FM), an organ, a plucked "blues guitar" lead (additive pluck through a soft clip), brass stabs, vinyl crackle.
# usage: python3 build_music3.py CUES.json OUT.wav       CUES.json (written by storyboard.py through build_full.py's music_cues()): {"bpm": 112, "tail": 3.3, "sections": [[start_bar, end_bar, kind], ...], "hits": [[seconds, kind], ...]}
#   kinds:  intro (crackle, a slow Rhodes chord, balls being racked, a roll into the break)   groove (the break, then kick + clacks + bass + Rhodes)   build (a roll of clacks that speeds up, a rising scatter, kick out)
#           drop (everything: groove + organ + the guitar hook + brass stabs)   light (a lounge: soft clacks, a walking bass, long Rhodes chords, a quiet guitar)   big (groove + organ + the hook every other bar)   end (the 8 ball drops in the pocket)
#   hits:   [t, "tap"] a clack where a finger lands (the video's tap ripple)   [t, "cut"] a stab + a thump where the picture cuts (the VIP pages)
import sys, json, wave, io, os, base64
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
cues = json.load(open(sys.argv[1])); out = sys.argv[2]
BPM = float(cues.get("bpm", 112)); BEAT = 60.0 / BPM; BAR = BEAT * 4; STEP = BEAT / 4; TAIL = float(cues.get("tail", 3.3)); SEC = cues["sections"]; HITS = cues.get("hits", [])
nbars = max(e for s, e, k in SEC); TOTAL = nbars * BAR + TAIL; SR = 44100; N = int(TOTAL * SR); rng = np.random.default_rng(11); SWING = 0.15
Z = lambda: (np.zeros(N + SR * 6), np.zeros(N + SR * 6))
DRL, DRR = Z(); MUL, MUR = Z(); FXL, FXR = Z(); WL, WR = Z()          # drums, music (ducked by the kick), effects, reverb send
T = lambda s: np.arange(int(s * SR)) / SR
def put(bus, sig, t, g=1.0, pan=0.0, wet=0.0):
    i = int(round(t * SR))
    if i < 0 or i >= N: return
    sig = sig[: len(bus[0]) - i]; gl, gr = g * np.cos((pan + 1) * np.pi / 4), g * np.sin((pan + 1) * np.pi / 4)
    bus[0][i:i + len(sig)] += sig * gl; bus[1][i:i + len(sig)] += sig * gr
    if wet: WL[i:i + len(sig)] += sig * gl * wet; WR[i:i + len(sig)] += sig * gr * wet
def filt(x, kind, fc, order=2):   # a zero-phase Butterworth-shaped filter (no ringing on the short hits)
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-9
    H = 1 / np.sqrt(1 + (fc / f) ** (2 * order)) if kind == "hp" else 1 / np.sqrt(1 + (f / fc) ** (2 * order)); return np.fft.irfft(X * H, len(x))
def band(x, lo, hi): return filt(filt(x, "hp", lo), "lp", hi)
def fit(x, n): return np.pad(x, (0, max(0, n - len(x))))[:n]
def stp(t0, i): return t0 + i * STEP + (SWING * STEP if i % 2 else 0.0)    # the i-th sixteenth of a bar, the odd ones late (swing)
HZ = lambda n: 440.0 * 2 ** ((n - 69) / 12)

# ------------------------------------------------------------------ the owner's billiard recordings
def load_bank():
    src = open(ROOT + "/index.html", encoding="utf-8").read(); k = src.index("const REAL_HITS = ") + len("const REAL_HITS = "); d, _ = json.JSONDecoder().raw_decode(src[k:]); bank = {}
    for name, lst in d.items():
        bank[name] = []
        for u in lst:
            w = wave.open(io.BytesIO(base64.b64decode(u.split(",", 1)[1]))); x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(float) / 32768; sr = w.getframerate()
            if sr != SR: x = np.interp(np.arange(int(len(x) * SR / sr)) * sr / SR, np.arange(len(x)), x)
            bank[name].append(x)
    return bank
BANK = load_bank()
def rs(x, ratio):   # a recording played faster (ratio > 1: higher, shorter) or slower
    n = int((len(x) - 1) / ratio); y = np.interp(np.arange(n) * ratio, np.arange(len(x)), x); m = min(len(y), int(0.004 * SR)); y[-m:] *= np.linspace(1, 0, m); return y
def smp(name, i=None, ratio=1.0):
    lst = BANK[name]; x = lst[int(rng.integers(len(lst))) if i is None else i % len(lst)]; return rs(x, ratio) if ratio != 1 else x.copy()

# ------------------------------------------------------------------ the drum kit
def kick():   # a round 808-like body; the rail thud an octave down is the wood of its attack
    t = T(0.55); ph = 2 * np.pi * np.cumsum(46 + 110 * np.exp(-t * 28)) / SR; body = np.sin(ph) * np.exp(-t * 6.5); th = fit(rs(BANK["rail"][2], 0.55), len(t)) * 0.55
    return np.tanh((body * 1.2 + th) * 1.5) * 0.92
def backbeat(big=False):   # the cue strike, a clap and the thud of a rail an octave up: one crack
    t = T(0.3); cue = fit(smp("cue", 2), len(t)); n = band(rng.standard_normal(len(t)), 900, 6500)
    clap = n * sum(np.exp(-np.maximum(t - d, 0) * k) * (t >= d) for d, k in ((0, 110), (0.012, 110), (0.024, 90), (0.036, 26))) * 0.45; snap = fit(smp("rail", 4, 1.5), len(t)) * 0.5
    tone = np.sin(2 * np.pi * (180 + 70 * np.exp(-t * 45)) * t) * np.exp(-t * 24) * 0.35
    return np.tanh(cue * (1.0 if big else 0.8) + clap + snap + tone) * 0.9
def hat(vel=1.0, ratio=None):   # a bright ball clack, high-passed, cut short: the closed hi-hat
    x = smp("clack", int(rng.integers(8, 19)), float(rng.uniform(1.2, 1.5)) if ratio is None else ratio); x = filt(x, "hp", 1800); n = len(x); return x * np.exp(-np.arange(n) / SR * 38) * vel * 0.8
def ohat():   # open hi-hat: a hard clack and a hush of air
    t = T(0.22); a = fit(smp("hard", 0, 1.1), len(t)); air = band(rng.standard_normal(len(t)), 6000, 14000) * np.exp(-t * 17) * 0.16; return a * 0.35 + air
def shaker():   # a short burst of air: the sheen on top of the clacks
    t = T(0.06); return band(rng.standard_normal(len(t)), 6500, 13000) * np.minimum(1, t / 0.004) * np.exp(-t * 60) * 0.5
def wood(ratio=0.5): return filt(smp("clack", None, ratio), "hp", 300) * 0.9       # a clack an octave down: a wood block
def tom(f0=130, d=0.3):
    t = T(d); ph = 2 * np.pi * np.cumsum(f0 * (1 + 0.8 * np.exp(-t * 28))) / SR; return np.tanh((np.sin(ph) * np.exp(-t * 11) + fit(rs(smp("clack", 3), 0.4), len(t)) * 0.35) * 1.3) * 0.8
def brush(d=0.18):   # a soft noise swish (the lounge's snare)
    t = T(d); return band(rng.standard_normal(len(t)), 2500, 9000) * np.minimum(1, t / 0.03) * np.exp(-t * 15) * 0.2
def crack_break():   # the break: cue strike + hard clack + a rail thud two octaves down + the pocket's thump
    t = T(0.9); a = fit(smp("cue", 2), len(t)) + fit(smp("hard", 0), len(t)) * 0.9 + fit(rs(BANK["rail"][0], 0.5), len(t)) * 0.9 + fit(rs(BANK["pocket"][0], 0.7), len(t)) * 0.7
    return np.tanh(a * 1.4) * 0.95
def scatter(t0, d, n, g0, g1, p0=0.8, p1=1.6, spread=0.8, bus=None, wet=0.35, power=1.0):   # n clacks between t0 and t0 + d (power > 1: they bunch up at the end), the level and the pitch glide from (g0, p0) to (g1, p1)
    bus = bus or (DRL, DRR)
    for i in range(n):
        u = (i / max(1, n - 1)); tt = t0 + d * u ** power; g = g0 + (g1 - g0) * u; pr = p0 + (p1 - p0) * u * float(rng.uniform(0.85, 1.15)); x = smp("clack", None, max(0.3, pr))
        put(bus, filt(x, "hp", 250) * np.exp(-np.arange(len(x)) / SR * 25) * 0.9, tt, g, float(rng.uniform(-spread, spread)), wet)

# ------------------------------------------------------------------ the tonal instruments
def sub(f, d, slide=0.0, drive=2.0):   # the 808-like sub: a sine with a short pitch drop, soft-clipped so that its harmonics carry on a phone's speaker
    t = T(d); fr = f * (1 + 0.55 * np.exp(-t * 55)); fr = fr * (2 ** (slide * np.minimum(1, t / max(0.05, d * 0.5)) / 12)); ph = 2 * np.pi * np.cumsum(fr) / SR
    e = np.minimum(1, t / 0.004) * np.exp(-t * 3.0) * np.minimum(1, (d - t) / 0.04); return np.tanh(drive * np.sin(ph)) * e * 0.7
def upright(f, d):   # a plucked acoustic-bass-like note (lounge): a sine + its overtones, fast decay
    t = T(d); e = np.minimum(1, t / 0.006) * np.exp(-t * 5.5) * np.minimum(1, (d - t) / 0.05); s = sum(np.sin(2 * np.pi * f * h * t) / h ** 1.4 * np.exp(-t * 3.5 * (h - 1)) for h in range(1, 7)); return np.tanh(1.6 * s) * e * 0.6
def rhodes(f, d, vel=1.0, tre=4.8):   # an electric piano: FM with a bell-like start, a tine, a slow tremolo; d = how long the key is held (it decays by itself)
    L = d + 0.45; t = T(L); idx = (1.1 + 1.2 * vel) * np.exp(-t * 4.5) + 0.25; mod = np.sin(2 * np.pi * f * t); car = np.sin(2 * np.pi * f * t + idx * mod)
    tine = np.sin(2 * np.pi * f * 5.99 * t + 2 * mod) * np.exp(-t * 22) * 0.12 * vel; e = np.minimum(1, t / 0.004) * np.exp(-t * 2.6) * np.minimum(1, (L - t) / 0.4)
    return (car * 0.8 + tine) * e * (1 + 0.14 * np.sin(2 * np.pi * tre * t)) * 0.5
def organ(freqs, d, g=1.0):   # a warm drawbar organ pad with a slow vibrato
    t = T(d); e = np.minimum(1, t / 0.05) * np.minimum(1, (d - t) / 0.25); vib = 0.0035 * np.sin(2 * np.pi * 5.6 * t); s = np.zeros(len(t))
    for f in freqs:
        for h, w in ((1, 0.8), (2, 0.55), (3, 0.38), (4, 0.2)): s += np.sin(2 * np.pi * f * h * (t + vib)) * w * 0.12
    return np.tanh(s * 0.9) * e * g
def guitar(f, d, slide=0.0, drive=3.0, vib=True):   # a plucked "blues guitar": harmonics with their own decays, a soft-clipped crunch, a late vibrato, a little slide into the note
    L = d + 0.3; t = T(L); v = (0.006 * np.minimum(1, np.maximum(0, t - 0.18) / 0.25) * np.sin(2 * np.pi * 5.3 * t)) if vib else 0.0
    fr = f * 2 ** (v - slide / 12 * np.exp(-t * 38)); ph = 2 * np.pi * np.cumsum(fr) / SR; s = np.zeros(len(t))
    for h in range(1, 14):
        if f * h > 7000: break
        s += np.sin(h * ph + 0.7 * h) / h ** 1.05 * np.exp(-t * (1.4 + 0.55 * h))
    e = np.minimum(1, t / 0.003) * np.minimum(1, (L - t) / 0.25); pick = band(rng.standard_normal(len(t)), 2000, 7000) * np.exp(-t * 120) * 0.12
    return filt(np.tanh(drive * (s * 0.7 + pick)), "lp", 4800) * e * 0.4
def stab(freqs, d=0.38, g=1.0):   # a short brass chord: detuned saws that open and close fast
    t = T(d); br = 3 + 18 * np.exp(-((t - 0.05) / 0.07) ** 2) + 2.5 * np.exp(-t * 5); e = np.minimum(1, t / 0.01) * np.exp(-t * 6.5); s = np.zeros(len(t))
    for f in freqs:
        for c in (-9, 8):
            ff = f * 2 ** (c / 1200); s += sum(np.sin(2 * np.pi * ff * h * t + h) / h * np.exp(-h / br) for h in range(1, 24) if ff * h < 7500) * 0.18
    return np.tanh(1.2 * s) * e * 0.6 * g
def crackle(d):   # vinyl: sparse clicks over a faint hiss
    t = T(d); x = np.zeros(len(t)); k = rng.integers(0, len(t), int(d * 55)); x[k] = rng.exponential(0.5, len(k)) * rng.choice([-1, 1], len(k)); return filt(x + rng.standard_normal(len(t)) * 0.012, "hp", 900) * 0.5
def riser(d, g=1.0):   # rising filtered noise: the air of a rack being lifted
    t = T(d); base = rng.standard_normal(len(t)); o = np.zeros(len(t)); k = 7
    for i in range(k):
        lo = 300 * 1.7 ** i; w = np.clip((t / d) * k - i, 0, 1) * np.clip(1.6 - ((t / d) * k - i) * 0.55, 0, 1); o += band(base, lo, lo * 2.2) * w * 0.4
    return o * (t / d) ** 1.6 * 0.5 * g

# ------------------------------------------------------------------ harmony
CH = {"Am9": (33, [60, 64, 67, 71]), "D9": (38, [60, 64, 66, 69]), "Fmaj7": (41, [53, 57, 60, 64]), "E7#9": (40, [56, 59, 62, 67])}
HOOK = {   # the guitar's hook, per chord: (beat in the bar, MIDI note, length in beats, slide-in in semitones)
    "Am9":   [(0, 76, 1.0, 1), (1, 79, 0.5, 0), (1.5, 76, 0.5, 0), (2, 74, 0.75, 0), (2.75, 72, 0.25, 0), (3, 69, 1.0, 0)],
    "D9":    [(0, 74, 0.5, 0), (0.5, 76, 0.5, 0), (1, 78, 1.0, 1), (2, 76, 0.5, 0), (2.5, 74, 0.5, 0), (3, 72, 1.0, 0)],
    "Fmaj7": [(0, 72, 1.5, 0), (1.5, 76, 0.5, 0), (2, 77, 1.0, 1), (3, 76, 0.5, 0), (3.5, 72, 0.5, 0)],
    "E7#9":  [(0, 79, 0.5, 0), (0.5, 80, 0.5, 0), (1, 83, 1.0, 1), (2, 79, 0.5, 0), (2.5, 76, 0.5, 0), (3, 74, 0.5, 0), (3.5, 76, 0.5, 0)]}
SEQS = {"build": ["Fmaj7", "E7#9"], "intro": ["Am9"], "end": ["Am9"]}; CYCLE = ["Am9", "D9", "Fmaj7", "E7#9"]
def sect_at(bar):
    for s, e, k in SEC:
        if s <= bar < e: return k, s, e
    return "end", bar, bar + 1
KICKS = []
KK = kick()
def on_kick(t, g=0.9): KICKS.append(t); put((DRL, DRR), KK, t, g, 0, 0.05)
def sw(p): return p + (0.07 if abs(p * 2 - round(p * 2)) < 1e-6 and int(round(p * 2)) % 2 == 1 else 0.0)

# ------------------------------------------------------------------ the arrangement
for bar in range(nbars):
    k, s0, e0 = sect_at(bar); t0 = bar * BAR; ph = bar - s0; first = ph == 0; last = bar == e0 - 1; nxt = sect_at(bar + 1)[0] if bar + 1 < nbars else "end"
    seq = SEQS.get(k, CYCLE); cname = seq[ph % len(seq)]; root, chord = CH[cname]
    if k == "end":
        put((MUL, MUR), rhodes(HZ(57), 5.0, 1.0, 3.8), t0, 0.8, -0.2, 0.6)
        for n in (64, 67, 71, 76): put((MUL, MUR), rhodes(HZ(n), 5.0, 0.8, 3.8), t0 + 0.01, 0.55, float(rng.uniform(-0.4, 0.4)), 0.6)
        put((MUL, MUR), organ([HZ(n) for n in (45, 57, 64)], 5.5, 0.7), t0, 0.7, 0, 0.5)
        put((DRL, DRR), sub(HZ(33), 3.2, 0, 1.8), t0, 1.0); on_kick(t0, 1.0)
        put((FXL, FXR), filt(smp("pocket", 1, 0.9), "hp", 80), t0 + 0.02, 1.0, 0, 0.35)       # the 8 ball drops in the pocket
        scatter(t0 + 0.05, 0.12, 4, 0.8, 0.5, 0.9, 1.1, 0.5, (FXL, FXR), 0.4)
        continue
    # ---------------- the drums
    g_drums = {"groove": 1, "big": 1, "drop": 1, "light": 0, "build": 0, "intro": 0}.get(k, 0)
    if k == "intro":
        put((MUL, MUR), organ([HZ(n) for n in (45, 57, 64, 71)], BAR * 1.02, 0.6), t0, 0.45, 0, 0.5)
        put((MUL, MUR), rhodes(HZ(60), 3.0, 0.5, 4.2), t0 + 0.30 * BEAT, 0.6, -0.3, 0.7)
        for n, dt in ((64, 0.34), (67, 0.50), (71, 0.66)): put((MUL, MUR), rhodes(HZ(n), 2.5, 0.45, 4.2), t0 + dt * BEAT, 0.45, float(rng.uniform(-0.4, 0.4)), 0.7)
        put((DRL, DRR), sub(HZ(33), BAR * 0.98, 0, 1.2), t0, 0.7)
        put((MUL, MUR), crackle(BAR + 0.2), t0, 0.7)
        for u in (0.10, 0.22, 0.33, 0.43, 0.52): put((DRL, DRR), filt(smp("clack", None, float(rng.uniform(0.7, 0.95))), "hp", 200), t0 + u * BAR, 0.3, float(rng.uniform(-0.6, 0.6)), 0.5)   # balls being racked
        put((FXL, FXR), riser(BAR * 0.45, 0.7), t0 + BAR * 0.55, 0.6, 0, 0.3)
        scatter(t0 + BAR * 0.62, BAR * 0.38 - 0.02, 14, 0.15, 0.75, 0.9, 1.5, 0.5, power=1.7)       # the roll into the break
    if k == "light":
        put((MUL, MUR), crackle(BAR), t0, 0.5)
    for i in range(16):
        tt = stp(t0, i); big = k == "drop"
        if k in ("groove", "big", "drop"):
            kp = [0, 7, 10] + ([14] if bar % 2 else []) + ([3] if (big and bar % 4 == 3) else [])
            if i in kp and not (first and k == "groove" and i == 0): on_kick(tt, 0.88 if big else 0.8)
            if first and k == "groove" and i == 0: on_kick(tt, 1.0)
            if i in (4, 12): put((DRL, DRR), backbeat(big), tt, 0.78 if big else 0.6, 0.05, 0.25)
            hv = (0.62 if i % 4 == 0 else 0.42 if i % 2 == 0 else 0.2) if k != "drop" else (0.7 if i % 4 == 0 else 0.5 if i % 2 == 0 else 0.28)
            if i % 2 == 0 or k in ("big", "drop"): put((DRL, DRR), hat(hv), tt, 0.9, 0.3 if (i // 2) % 2 else -0.3)
            put((DRL, DRR), shaker(), tt, (0.55 if i % 4 == 2 else 0.3) * (1.2 if k == "drop" else 1.0), -0.2 if (i // 2) % 2 else 0.2)
            if i == 14 and bar % 2 == 0: put((DRL, DRR), ohat(), tt, 0.5, -0.2, 0.2)
            if i == 11: put((DRL, DRR), wood(0.5), tt, 0.28, 0.35, 0.3)
            if i == 3 and bar % 2: put((DRL, DRR), wood(0.42), tt, 0.24, -0.35, 0.3)
            if k in ("big", "drop") and i in (9, 15) and bar % 2 == 0: put((DRL, DRR), backbeat(False), tt, 0.16, 0.0)   # ghost notes
            if k != "groove" and last and i >= 13: put((DRL, DRR), tom(150 - 18 * (i - 13), 0.26), tt, 0.5 + 0.1 * (i - 13), (-0.3, 0.0, 0.3)[i - 13], 0.25)   # a fill into the next section
        elif k == "light":
            if i in (0, 10): on_kick(tt, 0.5)
            if i in (4, 12): put((DRL, DRR), brush(), tt, 0.7, 0.1, 0.3)
            if i % 4 == 2: put((DRL, DRR), hat(0.35, 1.3), tt, 0.35, 0.3 if (i // 4) % 2 else -0.3)
            if i == 12: put((DRL, DRR), filt(smp("soft", 1, 0.8), "hp", 250), tt, 0.35, 0.2, 0.4)
        elif k == "build":
            n8 = ph == 0 or e0 - s0 == 1                                          # the first bar of a build: eighths; the last: sixteenths, and thirty-seconds in the final beat
            if n8 and i % 2 == 0: put((DRL, DRR), hat(0.3 + 0.5 * i / 16), tt, 0.7, float(rng.uniform(-0.5, 0.5)), 0.2)
            if not n8: put((DRL, DRR), hat(0.4 + 0.5 * i / 16), tt, 0.75, float(rng.uniform(-0.5, 0.5)), 0.2)
            if i in (0, 8) and ph == 0: put((DRL, DRR), kick(), tt, 0.5, 0, 0.05)
            if i in (4, 12): put((DRL, DRR), wood(0.5), tt, 0.5, 0.3, 0.3)
    if k == "build":
        if first: put((FXL, FXR), riser(BAR * (e0 - s0), 0.9), t0, 0.9, 0, 0.3)
        if last: scatter(t0 + BAR * 0.5, BAR * 0.5 - 0.03, 22, 0.25, 0.9, 1.0, 2.0, 0.9, power=1.6)
        if not last: scatter(t0 + BAR * 0.62, BAR * 0.36, 9, 0.2, 0.5, 0.9, 1.4, 0.8, power=1.4)
    # ---------------- a section begins: the break
    if first and k in ("groove", "drop"):
        big = k == "drop"; put((DRL, DRR), crack_break(), t0, 1.0 if big else 0.95, 0, 0.35); put((DRL, DRR), sub(HZ(root), BEAT * 1.6, 0, 2.2), t0, 0.9)
        scatter(t0 + 0.02, 0.9, 34 if big else 40, 0.7, 0.18, 1.5 if big else 1.4, 0.7, 1.0, power=0.6, wet=0.45)
        if big: put((MUL, MUR), stab([HZ(n + 12) for n in chord[:3]], 0.5, 1.0), t0, 0.75, 0, 0.4)
    if k == "big" and first: scatter(t0, 0.5, 14, 0.5, 0.15, 1.2, 0.8, 0.9, power=0.7); put((DRL, DRR), crack_break(), t0, 0.7, 0, 0.3)
    if k == "light" and first: put((DRL, DRR), filt(smp("pocket", 0, 1.0), "hp", 100), t0, 0.4, 0, 0.5)
    # ---------------- the bass
    if k in ("groove", "big", "drop"):
        riff = [(0, root, 6, 0), (7, root + 12, 1.6, 0), (10, root + 7, 2.6, 0), (13, root + 5, 1.8, 0)]
        for i, n, d, sl in riff:
            if first and k == "groove" and i == 0: continue
            put((DRL, DRR), sub(HZ(n), d * STEP * 0.95, sl, 2.3), stp(t0, i), 0.8 if k != "drop" else 0.88)
    elif k == "light":
        for q, n in enumerate((root, root + 7, root + 12, root + 7)): put((MUL, MUR), upright(HZ(n), BEAT * 0.92), t0 + q * BEAT, 0.8, -0.1, 0.1)
    elif k == "build":
        put((DRL, DRR), sub(HZ(root), BAR * 0.95, 0, 1.6), t0, 0.7)
    # ---------------- the keys: Rhodes comping, a pad, the guitar, the stabs
    if k in ("groove", "big", "drop"):
        for i, d, v in ((2, 0.3, 0.85), (6, 0.3, 0.7), (11, 0.55, 0.95)):
            for j, n in enumerate(chord): put((MUL, MUR), rhodes(HZ(n), d, v), stp(t0, i) + 0.006 * j, 0.38 if k == "groove" else 0.42, -0.25 + 0.17 * j, 0.35)
        if k in ("big", "drop") or ph >= 1: put((MUL, MUR), organ([HZ(n + 12) for n in chord[:3]] + [HZ(root + 12)], BAR * 1.02, 0.85 if k == "drop" else 0.6), t0, 0.28, 0.0, 0.5)
        if k in ("big", "drop") and (k == "drop" or ph % 2 == 1):
            for p, n, d, sl in HOOK[cname]: put((MUL, MUR), guitar(HZ(n), d * BEAT * 0.97, sl, 3.2), t0 + sw(p) * BEAT, 0.62 if k == "drop" else 0.48, 0.12, 0.45)
        if k == "drop" and ph % 2 == 0 and not first:
            put((MUL, MUR), stab([HZ(n + 12) for n in chord[:3]], 0.28, 0.9), stp(t0, 10), 0.45, 0.1, 0.35)
        if k == "groove" and ph == 1:
            for p, n, d, sl in HOOK[cname][:4]: put((MUL, MUR), guitar(HZ(n - 12), d * BEAT * 0.97, sl, 2.6), t0 + sw(p) * BEAT, 0.4, 0.12, 0.45)
    elif k == "light":
        put((MUL, MUR), rhodes(HZ(chord[0]), BAR * 0.95, 0.7, 4.0), t0, 0.4, -0.3, 0.6)
        for j, n in enumerate(chord[1:]): put((MUL, MUR), rhodes(HZ(n), BAR * 0.9, 0.6, 4.0), t0 + 0.012 * (j + 1), 0.34, -0.1 + 0.2 * j, 0.7)
        for j, n in enumerate(chord + [chord[1] + 12]): put((MUL, MUR), rhodes(HZ(n + 12), 0.5, 0.5, 4.0), stp(t0, 8 + j * 2), 0.3, -0.5 + 0.25 * j, 0.6)    # an arpeggio on the second half
        if ph >= 1:
            for p, n, d, sl in HOOK[cname][:3]: put((MUL, MUR), guitar(HZ(n), d * BEAT * 0.97, sl, 1.8), t0 + sw(p) * BEAT, 0.3, 0.2, 0.6)
    elif k == "build":
        for j, n in enumerate(chord): put((MUL, MUR), organ([HZ(n)], BAR * 1.02, 0.7), t0, 0.3, -0.3 + 0.2 * j, 0.5)
        for q in range(8): put((MUL, MUR), rhodes(HZ(chord[q % 4] + 12 * (1 + q // 4)), 0.3, 0.6), t0 + q * BEAT / 2, 0.4, -0.5 + 0.14 * q, 0.5)
    # a lift into the next section
    if last and nxt in ("groove", "big", "drop") and k not in ("build",): put((FXL, FXR), riser(BAR * 0.6, 0.6), t0 + BAR * 0.4, 0.5, 0, 0.3)
# ---------------- the video's own moments: a clack where a finger lands, a stab and a thump where the picture cuts
for t, kind in HITS:
    if kind == "tap": put((DRL, DRR), filt(smp("clack", 14, 1.0), "hp", 300), t, 0.8, 0.0, 0.4); put((DRL, DRR), wood(0.5), t, 0.4, 0.0, 0.2)
    elif kind == "cut":
        put((DRL, DRR), crack_break() * 0.7, t, 0.55, 0, 0.3); put((MUL, MUR), stab([HZ(n + 12) for n in (60, 64, 67)], 0.34, 0.9), t, 0.55, 0, 0.4); on_kick(t, 0.8)

# ------------------------------------------------------------------ the mix: duck the music on the kick, a room reverb, a soft limiter
duck = np.ones(len(MUL)); env = 1 - 0.4 * np.exp(-T(0.35) / 0.1)
for t in KICKS:
    i = int(t * SR)
    if i >= N: continue
    seg = duck[i:i + len(env)]; seg *= env[: len(seg)]
ML, MR = MUL * duck, MUR * duck
def eq(x, bells=(), shelf=None):   # zero-phase EQ on the whole signal: bells = [(centre Hz, dB, width in octaves)], shelf = (from Hz, dB)
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-9; g = np.zeros(len(f))
    for c, db, wd in bells: g += db * np.exp(-0.5 * (np.log2(f / c) / wd) ** 2)
    if shelf: g += shelf[1] / (1 + (shelf[0] / f) ** 4)
    return np.fft.irfft(X * 10 ** (g / 20), len(x))
ML, MR = eq(ML, [(330, -4.0, 0.55), (110, -1.5, 0.5)]), eq(MR, [(330, -4.0, 0.55), (110, -1.5, 0.5)])      # the keys and the guitar sit in the low mids: make room
ir = T(1.7); irl, irr = rng.standard_normal(len(ir)) * np.exp(-ir * 3.0), rng.standard_normal(len(ir)) * np.exp(-ir * 3.0)   # a warm room: short, dark
irl, irr = band(irl, 180, 6500), band(irr, 180, 6500); nn = 1 << int(np.ceil(np.log2(len(WL) + len(ir))))
conv = lambda x, h: np.fft.irfft(np.fft.rfft(x, nn) * np.fft.rfft(h, nn), nn)[: len(x)]
RL, RR = conv(WL * duck ** 0.5, irl) * 0.09, conv(WR * duck ** 0.5, irr) * 0.09
L = DRL + ML + FXL + RL; R = DRR + MR + FXR + RR
mix = np.stack([L[:N], R[:N]], 1)
mix = np.stack([eq(mix[:, 0], (), (2800, 3.5)), eq(mix[:, 1], (), (2800, 3.5))], 1)   # a little air on top
Xh = np.fft.rfft(mix, axis=0); fr = np.fft.rfftfreq(N, 1 / SR); Xh[fr < 26] = 0; mix = np.fft.irfft(Xh, N, axis=0)
# the dynamics of the arrangement: a level (dB) for every kind of section, ramped inside it
LEV = {"intro": (-12, -8), "groove": (-4, -3), "build": (-4.5, -0.5), "drop": (0, 0), "light": (-7, -5.5), "big": (-2, -1), "end": (0, 0)}
gdb = np.zeros(N)
for s0, e0, kk in SEC: a0 = int(s0 * BAR * SR); b0 = min(N, int(e0 * BAR * SR)); gdb[a0:b0] = np.linspace(*LEV[kk], b0 - a0)
def movavg(x, n):   # a centred moving average in O(N) (np.convolve is O(N * n): minutes here)
    c = np.concatenate([[0.0], np.cumsum(np.concatenate([np.full(n, x[0]), x, np.full(n, x[-1])]))]); i = np.arange(len(x)) + n; return (c[i + n // 2 + 1] - c[i - (n - n // 2) + 1]) / n
kn = int(0.3 * SR); gdb = movavg(gdb, kn); mix = mix * (10 ** (gdb / 20))[:, None]
rms = np.sqrt(movavg((mix ** 2).mean(1), 2205)); gain = 1 / np.maximum(1, (rms / 0.2) ** 0.5); mix = mix * gain[:, None]
fade = np.ones(N); fi, fo = int(0.01 * SR), int(2.6 * SR); fade[:fi] = np.linspace(0, 1, fi); fade[-fo:] = np.linspace(1, 0, fo) ** 1.6; mix *= fade[:, None]
mix = np.tanh(mix * 1.2); mix *= 0.92 / max(1e-6, np.abs(mix).max())
w = wave.open(out, "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype("<i2").tobytes()); w.close()
print(f"wrote {out}: {TOTAL:.1f} s, {BPM:g} bpm, {nbars} bars, {len(KICKS)} kicks")
