#!/usr/bin/env python3
# The "trailer" music of the 75-second promo (v2): epic, loud and driving - made from scratch with numpy (synthesised taiko / kick / snare / crash, sub bass, strings, a choir-like "ah" pad, brass stabs, a super-saw lead, arps,
# risers, impacts; no samples, nothing copied, so nobody's licence is involved).  The tempo is fixed (126 bpm, 4/4): the storyboard cuts on bar lines, so every cut lands on a downbeat.
# usage: python3 build_music2.py CUES.json OUT.wav        (CUES.json is written by storyboard.py through build_full.py's music_cues(): {"bpm": 126, "tail": 4.0, "sections": [[start_bar, end_bar, kind], ...]})
#   kinds:  intro (drone, heartbeat toms, a riser)   groove (kick + bass + hats)   big (everything: taiko, kick, claps, bass, arps, strings, choir, brass stabs, lead)   light (no kick for a bar, strings + arps, then the groove)
#           build (snare roll, riser, kick drops out)   drop (the biggest: all of big + supersaw lead + crash on every beat pair)   end (one last hit and a long chord)
import sys, json, wave
import numpy as np
cues = json.load(open(sys.argv[1])); out = sys.argv[2]
BPM = float(cues.get("bpm", 126)); BEAT = 60.0 / BPM; BAR = BEAT * 4; TAIL = float(cues.get("tail", 4.0)); SEC = cues["sections"]
nbars = max(e for s, e, k in SEC); TOTAL = nbars * BAR + TAIL; SR = 44100; N = int(TOTAL * SR); rng = np.random.default_rng(7)
Z = lambda: (np.zeros(N + SR * 6), np.zeros(N + SR * 6))
DRL, DRR = Z(); MUL, MUR = Z(); FXL, FXR = Z(); WL, WR = Z()       # drums (dry), music (ducked by the kick), effects (risers, impacts), reverb send
T = lambda s: np.arange(int(s * SR)) / SR
def put(bus, sig, t, g=1.0, pan=0.0, wet=0.0):
    i = int(t * SR)
    if i < 0 or i >= N: return
    sig = sig[: len(bus[0]) - i]; gl, gr = g * np.cos((pan + 1) * np.pi / 4), g * np.sin((pan + 1) * np.pi / 4)
    bus[0][i:i + len(sig)] += sig * gl; bus[1][i:i + len(sig)] += sig * gr
    if wet: WL[i:i + len(sig)] += sig * gl * wet; WR[i:i + len(sig)] += sig * gr * wet
def band(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X[(f < lo) | (f > hi)] = 0; return np.fft.irfft(X, len(x))
# ------------------------------------------------------------------ instruments
def kick(big=False):
    t = T(0.55); f = 46 + 150 * np.exp(-t * 34); ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-t * (6.5 if big else 8.5)); click = np.sin(2 * np.pi * 2200 * t) * np.exp(-t * 220) * 0.3
    return np.tanh((body + click) * 1.6) * 0.95
def taiko(f0=62, d=1.0):   # a big drum: a sine that sags in pitch, a skin "thump" of noise, a long boomy tail
    t = T(d); f = f0 + f0 * 1.6 * np.exp(-t * 20); ph = 2 * np.pi * np.cumsum(f) / SR; thump = band(rng.standard_normal(len(t)), 120, 900) * np.exp(-t * 32) * 0.5
    return np.tanh((np.sin(ph) * np.exp(-t * 4.2) + thump) * 1.5) * 0.9
def snare():
    t = T(0.35); n = band(rng.standard_normal(len(t)), 1400, 9500) * np.exp(-t * 17); tone = np.sin(2 * np.pi * (190 + 90 * np.exp(-t * 40)) * t) * np.exp(-t * 26)
    return (n * 0.6 + tone * 0.55) * 0.9
def clap():
    t = T(0.32); n = band(rng.standard_normal(len(t)), 900, 7000); e = sum(np.exp(-np.maximum(t - d, 0) * k) * (t >= d) for d, k in ((0, 90), (0.011, 90), (0.022, 90), (0.034, 20)))
    return n * e * 0.5
def hat(open_=False):
    t = T(0.3 if open_ else 0.06); n = np.diff(np.concatenate([[0], np.diff(np.concatenate([[0], rng.standard_normal(len(t))]))])); return n * np.exp(-t * (14 if open_ else 75)) * 0.12
def crash(d=3.0):
    t = T(d); n = band(rng.standard_normal(len(t)), 3500, 16000); sh = sum(np.sin(2 * np.pi * f * t) for f in (4100, 5300, 6700, 8900)) * 0.04
    return (n * 0.5 + sh) * (np.exp(-t * 1.5) * 0.85 + 0.15 * np.exp(-t * 7)) * 0.7
def saw(f, t, hmax):
    return sum(np.sin(2 * np.pi * f * h * t + h * 1.3) / h for h in range(1, max(2, min(hmax, int(15000 / f)))))
def bass(f, d):   # a saw + square through a falling filter (harmonic by harmonic) over a sine sub
    t = T(d); e = np.minimum(1, t / 0.005) * np.exp(-t * 2.4) * np.minimum(1, (d - t) / 0.03); br = 2 + 14 * np.exp(-t * 9)
    s = sum(np.sin(2 * np.pi * f * h * t) / h * np.exp(-h / br) for h in range(1, 22) if f * h < 8000); sub = np.sin(2 * np.pi * f * t)
    return np.tanh(2.0 * (0.8 * s + 0.9 * sub)) * e * 0.6
def strings(freqs, d, g=1.0):
    t = T(d); e = np.minimum(1, t / 0.4) * np.minimum(1, (d - t) / 0.6); s = np.zeros(len(t))
    for f in freqs:
        for c in (-13, -5, 0, 6, 12): s += saw(f * 2 ** (c / 1200), t, 16) * 0.05
    return s * e * g
def choir(freqs, d):   # "ah": a saw stack shaped by the vowel's formants (700, 1150, 2600 Hz)
    t = T(d); e = np.minimum(1, t / 0.6) * np.minimum(1, (d - t) / 0.7); s = np.zeros(len(t))
    for f in freqs:
        for c in (-9, 0, 8): s += saw(f * 2 ** (c / 1200), t + 0.0009 * np.sin(2 * np.pi * 5.2 * t), 30) * 0.05
    X = np.fft.rfft(s); fr = np.fft.rfftfreq(len(s), 1 / SR); H = sum(a * np.exp(-0.5 * ((fr - c) / w) ** 2) for a, c, w in ((1.0, 700, 160), (0.7, 1150, 200), (0.35, 2600, 350))) + 0.04
    return np.fft.irfft(X * H, len(s)) * e * 1.5
def stab(f, d=0.7):   # a brass stab: a stack of detuned saws whose brightness rises fast then falls, over a low octave
    t = T(d); br = 3 + 26 * np.exp(-((t - 0.09) / 0.12) ** 2) + 3 * np.exp(-t * 4); e = np.minimum(1, t / 0.012) * np.exp(-t * 3.2); s = np.zeros(len(t))
    for c in (-14, -5, 5, 14):
        ff = f * 2 ** (c / 1200); s += sum(np.sin(2 * np.pi * ff * h * t + h) / h * np.exp(-h / br) for h in range(1, 30) if ff * h < 9000)
    return np.tanh(1.3 * s * 0.5) * e * 0.55
def lead(f, d):
    t = T(d); e = np.minimum(1, t / 0.015) * np.minimum(1, (d - t) / 0.1) * (1 - 0.15 * np.sin(2 * np.pi * 5 * t) ** 2); tt = t + 0.0011 * np.sin(2 * np.pi * 5.6 * t); s = np.zeros(len(t))
    for c in (-17, -7, 0, 8, 18): s += saw(f * 2 ** (c / 1200), tt, 12) * 0.2
    return np.tanh(1.5 * s) * e * 0.34
def pluck(f, d=0.4):
    t = T(d); return (saw(f, t, 9) * 0.5 + np.sign(np.sin(2 * np.pi * f * t)) * 0.15) * np.exp(-t * 9.5) * 0.33
def riser(d, hi=1.0):
    t = T(d); base = rng.standard_normal(len(t)); o = np.zeros(len(t)); k = 8
    for i in range(k):
        lo = 250 * 1.65 ** i; bnd = band(base, lo, lo * 2.3); w = np.clip((t / d) * k - i, 0, 1) * np.clip(1.7 - ((t / d) * k - i) * 0.5, 0, 1); o += bnd * w * 0.5
    sweep = np.sin(2 * np.pi * np.cumsum(140 + 3200 * (t / d) ** 2.2) / SR) * 0.14
    return (o + sweep) * (t / d) ** 1.7 * 0.65 * hi
def impact(d=3.2):
    t = T(d); boom = np.sin(2 * np.pi * np.cumsum(64 * np.exp(-t * 1.3) + 26) / SR) * np.exp(-t * 1.7); nz = band(rng.standard_normal(len(t)), 60, 3000) * np.exp(-t * 5) * 0.7
    hit = band(rng.standard_normal(len(t)), 2000, 12000) * np.exp(-t * 14) * 0.4
    return np.tanh((boom * 1.0 + nz + hit) * 1.2) * 0.95
def braam(f=36.7, d=2.6):   # the trailer "BRAAAM": detuned low saws with a closing filter, distorted, over a sub
    t = T(d); br = 4 + 40 * np.exp(-t * 2.2); e = np.minimum(1, t / 0.03) * np.exp(-t * 1.5); s = np.zeros(len(t))
    for c in (-30, -12, 0, 12, 30):
        ff = f * 2 ** (c / 1200); s += sum(np.sin(2 * np.pi * ff * h * t + h) / h * np.exp(-h / br) for h in range(1, 40) if ff * h < 9000)
    return np.tanh(2.4 * s * 0.45 + 0.8 * np.sin(2 * np.pi * f * t)) * e * 0.85
HZ = lambda n: 440.0 * 2 ** ((n - 69) / 12)
PROG = [(38, [50, 53, 57]), (34, [46, 50, 53]), (41, [53, 57, 60]), (36, [48, 52, 55])]   # Dm | Bb | F | C : bass note + chord (i - VI - III - VII)
MEL = [[(0, 74, 1.5), (1.5, 77, 0.5), (2, 81, 2)], [(0, 82, 1.5), (1.5, 81, 0.5), (2, 77, 2)], [(0, 77, 1), (1, 81, 1), (2, 84, 2)], [(0, 79, 1), (1, 76, 1), (2, 72, 1), (3, 74, 1)]]
KICKS = []   # where the kick hits (the music bus ducks on them)
KK, KKB, SN, CL, HH, HO, CR = kick(), kick(True), snare(), clap(), hat(), hat(True), crash()
def on_kick(t, big=False, g=0.9): KICKS.append(t); put((DRL, DRR), KKB if big else KK, t, g)
# ------------------------------------------------------------------ the arrangement
def sect_at(bar):
    for s, e, k in SEC:
        if s <= bar < e: return k, s, e
    return "end", bar, bar + 1
for bar in range(nbars):
    k, s0, e0 = sect_at(bar); t0 = bar * BAR; first = bar == s0; last = bar == e0 - 1; root, chord = PROG[bar % 4]; ph = bar - s0
    nxt = sect_at(bar + 1)[0] if bar + 1 < nbars else "end"
    if k == "end":
        put((MUL, MUR), strings([HZ(n + 12) for n in (50, 57, 62, 66)], 5.5 if ph == 0 else BAR * 1.05, 1.1), t0, 0.7, 0, 0.7); put((MUL, MUR), choir([HZ(n + 12) for n in (50, 57, 62)], 5.5 if ph == 0 else BAR), t0, 0.6, 0, 0.7)
        if first: put((FXL, FXR), impact(3.6), t0, 1.0, 0, 0.6); put((FXL, FXR), braam(36.7, 3.2), t0, 0.7, 0, 0.5); put((FXL, FXR), crash(4.5), t0, 0.9, 0, 0.5); on_kick(t0, True, 1.0); put((DRL, DRR), taiko(55, 1.6), t0, 1.0, 0, 0.5)
        continue
    # the pad under everything: strings (and from "big" on the choir an octave up)
    gs = {"intro": 0.5, "groove": 0.55, "light": 0.8, "build": 0.7, "big": 0.8, "drop": 0.95}.get(k, 0.6)
    put((MUL, MUR), strings([HZ(n) for n in chord] + [HZ(chord[0] + 12)], BAR * 1.03, 1.0), t0, gs, -0.1, 0.5)
    if k in ("big", "drop", "light"): put((MUL, MUR), choir([HZ(n + 12) for n in chord], BAR * 1.03), t0, 0.7 if k != "light" else 0.5, 0.1, 0.65)
    if k == "intro":
        put((DRL, DRR), taiko(52, 1.2), t0, 0.7 + 0.12 * ph, 0, 0.5)                                       # a heartbeat: one low drum a bar, then two
        if ph >= 1: put((DRL, DRR), taiko(60, 0.9), t0 + 2 * BEAT, 0.6, 0.1, 0.5)
        if ph == 0: put((FXL, FXR), riser(sum(e - s for s, e, kk in SEC if kk == "intro") * BAR, 1.0), t0, 0.6, 0, 0.3)
        if last:                                                                                         # the snare roll into the first impact: eight hits, then sixteen
            for q in range(16): put((DRL, DRR), SN, t0 + BAR / 2 + q * BAR / 32, 0.15 + 0.5 * q / 16, 0, 0.3)
    big_layers = k in ("big", "drop"); groove = k in ("groove", "big", "drop", "light", "build")
    if first and k in ("groove", "big", "drop"):                                                          # a new section hits: impact, crash, big drum, a brass stab
        put((FXL, FXR), impact(2.4 if k == "groove" else 3.2), t0, 0.8 if k == "groove" else 1.0, 0, 0.5); put((FXL, FXR), crash(3.0), t0, 0.7, 0, 0.4); put((DRL, DRR), taiko(58, 1.2), t0, 0.9, 0, 0.4)
        if k != "groove": put((MUL, MUR), stab(HZ(root + 24), 0.9), t0, 0.7, 0, 0.4); put((FXL, FXR), braam(HZ(root), 2.4), t0, 0.55 if k == "big" else 0.75, 0, 0.4)
    for q in range(4):
        tb = t0 + q * BEAT
        if k == "intro": continue
        kick_on = groove and not (k == "light" and ph == 0) and not (k == "build" and (last or ph >= 1))
        if kick_on: on_kick(tb, big_layers, 0.9 if big_layers else 0.8)
        if k in ("groove", "big", "drop", "light") and (q in (1, 3)) and not (k == "light" and ph == 0): put((DRL, DRR), CL, tb, 0.7, 0.05, 0.3); put((DRL, DRR), SN, tb, 0.45 if big_layers else 0.3, 0, 0.25)
        if groove and not (k == "build" and last):
            put((DRL, DRR), HH, tb + BEAT / 2, 0.55, 0.25)
            if q % 2: put((DRL, DRR), HH, tb, 0.25, -0.25)
            if q in (0, 2): put((DRL, DRR), HO, tb + BEAT * 0.75, 0.45, -0.2)
        if big_layers and q in (0, 2): put((DRL, DRR), taiko(root + 24 if False else 58 + (q == 2) * 6, 0.9), tb, 0.65 if k == "big" else 0.8, (-0.15, 0.15)[q // 2], 0.35)   # taiko on 1 and 3
    if groove and not (k == "build" and last) and not (k == "light" and ph == 0):        # the bass: a rolling eighth pattern with octave jumps
        for i, p in enumerate((0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5)): put((MUL, MUR), bass(HZ(root + (12 if i % 4 == 3 else 0)), BEAT * 0.42), t0 + p * BEAT, 0.85 if big_layers else 0.7)
    if k in ("big", "drop", "light", "build") and not (k == "build" and last):         # 16th arps on the chord
        for q in range(16): put((MUL, MUR), pluck(HZ(chord[[0, 1, 2, 1][q % 4]] + 12 * (2 + (q // 4) % 2))), t0 + q * BEAT / 4, (0.5 if k != "light" else 0.4), -0.55 + 0.1 * (q % 12), 0.55)
    if big_layers:                                                                      # brass stabs on the off-beats, the lead over the whole bar
        if bar % 2 == 0: put((MUL, MUR), stab(HZ(root + 24), 0.55), t0 + 1.5 * BEAT, 0.5, -0.1, 0.4); put((MUL, MUR), stab(HZ(root + 24), 0.55), t0 + 3.5 * BEAT, 0.45, 0.1, 0.4)
        mel = MEL[bar % 4]; oc = 12 if (k == "drop" or ph % 4 >= 2) else 0
        if k == "drop" or ph >= 2:
            for p, n, d in mel: put((MUL, MUR), lead(HZ(n + oc), d * BEAT * 0.97), t0 + p * BEAT, 0.8 if k == "drop" else 0.6, 0.0, 0.5)
        if k == "drop" and ph % 2 == 0: put((FXL, FXR), crash(2.2), t0, 0.45, 0, 0.3)
    if k == "light":
        for p, n, d in MEL[bar % 4]: put((MUL, MUR), lead(HZ(n), d * BEAT * 0.97), t0 + p * BEAT, 0.42, 0.0, 0.7) if ph >= 1 else None
    if k == "build":                                                                    # snare roll, tightening; the last bar: a riser and a hit of silence before the next section
        n = 32 if last else 16 if ph >= 1 else 8
        for q in range(n): put((DRL, DRR), SN, t0 + q * BAR / n, 0.2 + 0.55 * q / n, 0, 0.3)
        if ph == 0 and (e0 - s0) >= 2: put((FXL, FXR), riser((e0 - s0) * BAR, 1.0), t0, 0.7, 0, 0.3)
        elif ph == 0: put((FXL, FXR), riser(BAR, 1.0), t0, 0.6, 0, 0.3)
    if last and nxt in ("groove", "big", "drop", "end") and k != "build": put((FXL, FXR), riser(BAR * 0.99, 0.8), t0, 0.5, 0, 0.3)        # a lift into every new section
    if k == "drop" and last and nxt in ("end",): put((DRL, DRR), SN, t0 + 3.75 * BEAT, 0.8, 0, 0.3)
# ------------------------------------------------------------------ the mix: duck the music on the kick, a reverb, a soft limiter
duck = np.ones(len(MUL)); env = 1 - 0.55 * np.exp(-T(0.4) / 0.11)
for t in KICKS:
    i = int(t * SR)
    if i >= N: continue
    seg = duck[i:i + len(env)]; seg *= env[: len(seg)]
ML, MR = MUL * duck, MUR * duck
ir = T(2.4); irl, irr = rng.standard_normal(len(ir)) * np.exp(-ir * 2.1), rng.standard_normal(len(ir)) * np.exp(-ir * 2.1); nn = 1 << int(np.ceil(np.log2(len(WL) + len(ir))))
conv = lambda x, h: np.fft.irfft(np.fft.rfft(x, nn) * np.fft.rfft(h, nn), nn)[: len(x)]
RL, RR = conv(WL * duck ** 0.5, irl) * 0.075, conv(WR * duck ** 0.5, irr) * 0.075
L = DRL + ML + FXL + RL; R = DRR + MR + FXR + RR
mix = np.stack([L[:N], R[:N]], 1)
# a high-pass at ~28 Hz (no inaudible rumble), a gentle bus compression, a tanh limiter, the fades
Xh = np.fft.rfft(mix, axis=0); fr = np.fft.rfftfreq(N, 1 / SR); Xh[fr < 28] = 0; mix = np.fft.irfft(Xh, N, axis=0)
# the dynamics of the arrangement: a level (dB) for every kind of section, ramped inside it - quiet intro, a build that climbs, the drops at full level, the "light" part a few dB lower so the next hit lands
LEV = {"intro": (-13, -9), "groove": (-5, -3.5), "build": (-4.5, 0.5), "drop": (0, 0), "light": (-6.5, -5), "big": (-2, -1), "end": (0, 0)}
gdb = np.zeros(N)
for s0, e0, kk in SEC: a0 = int(s0 * BAR * SR); b0 = min(N, int(e0 * BAR * SR)); gdb[a0:b0] = np.linspace(*LEV[kk], b0 - a0)
kn = int(0.35 * SR); gdb = np.convolve(np.concatenate([np.full(kn, gdb[0]), gdb, np.full(kn, gdb[-1])]), np.ones(kn) / kn, "same")[kn:-kn]; mix = mix * (10 ** (gdb / 20))[:, None]
rms = np.sqrt(np.convolve((mix ** 2).mean(1), np.ones(2205) / 2205, "same")); gain = 1 / np.maximum(1, (rms / 0.22) ** 0.5); mix = mix * gain[:, None]
fade = np.ones(N); fi, fo = int(0.01 * SR), int(3.0 * SR); fade[:fi] = np.linspace(0, 1, fi); fade[-fo:] = np.linspace(1, 0, fo) ** 1.6; mix *= fade[:, None]
mix = np.tanh(mix * 1.25); mix *= 0.92 / max(1e-6, np.abs(mix).max())
w = wave.open(out, "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype("<i2").tobytes()); w.close()
print(f"wrote {out}: {TOTAL:.1f} s, {BPM:g} bpm, {nbars} bars, {len(KICKS)} kicks")
