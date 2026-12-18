"""Synthesizes a short arcade-funk chiptune loop (square/pulse waves + noise drums) as a WAV file.
usage: python3 -I make_music.py <out.wav> <seconds>"""
import sys, wave
import numpy as np

out, secs = sys.argv[1], float(sys.argv[2])
SR = 44100
BPM = 136
beat = 60 / BPM
n = int(SR * secs)
t = np.arange(n) / SR
mix = np.zeros(n)


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def pulse(freq, dur, duty=0.5, vol=0.3, attack=0.004, release=0.06):
    k = int(SR * dur)
    tt = np.arange(k) / SR
    ph = (tt * freq) % 1.0
    w = np.where(ph < duty, 1.0, -1.0)
    env = np.minimum(1, tt / attack) * np.minimum(1, np.maximum(0, (dur - tt) / release))
    return w * env * vol


def noise(dur, vol=0.3, decay=30):
    k = int(SR * dur)
    tt = np.arange(k) / SR
    return (np.random.default_rng(7).uniform(-1, 1, k)) * np.exp(-tt * decay) * vol


def kick(vol=0.55):
    k = int(SR * 0.18)
    tt = np.arange(k) / SR
    f = 110 * np.exp(-tt * 18) + 42
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 16) * vol


def put(sig, at):
    i = int(at * SR)
    if i >= n:
        return
    j = min(n, i + len(sig))
    mix[i:j] += sig[: j - i]


# A minor funk: Am - F - C - G, four beats each (16 steps per bar of 16th notes is too busy: use 8ths)
chords = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [48, 52, 55]), (55, [55, 59, 62])]
lead = [  # (bar, eighth index, midi, eighths length)
    (0, 0, 76, 2), (0, 2, 79, 1), (0, 3, 76, 1), (0, 4, 74, 2), (0, 6, 72, 2),
    (1, 0, 77, 2), (1, 2, 81, 1), (1, 3, 77, 1), (1, 4, 76, 2), (1, 6, 72, 2),
    (2, 0, 79, 2), (2, 2, 76, 1), (2, 3, 79, 1), (2, 4, 84, 2), (2, 6, 79, 2),
    (3, 0, 74, 2), (3, 2, 79, 1), (3, 3, 83, 1), (3, 4, 86, 3), (3, 7, 83, 1),
]
bars = int(secs / (4 * beat)) + 1
for bar in range(bars):
    root, tri = chords[bar % 4]
    bt = bar * 4 * beat
    for e in range(8):  # eighth-note funk bass, octave pops
        tt = bt + e * beat / 2
        note = root - 12 + (12 if e in (3, 7) else 0)
        put(pulse(midi(note), beat / 2 * 0.8, 0.5, 0.26), tt)
    for s in range(16):  # sixteenth-note arpeggio
        tt = bt + s * beat / 4
        put(pulse(midi(tri[s % 3] + 12), beat / 4 * 0.75, 0.25, 0.11), tt)
    for b in range(4):  # drums
        put(kick(), bt + b * beat)
        put(noise(0.12, 0.28, 26), bt + (b + 0.5) * beat)          # closed hat off-beat
        if b in (1, 3):
            put(noise(0.2, 0.42, 16), bt + b * beat)                # snare
    for (lb, le, m, ln) in lead:
        if lb == bar % 4 and bar >= 1:
            put(pulse(midi(m), ln * beat / 2 * 0.9, 0.5, 0.2, release=0.09), bt + le * beat / 2)

mix = np.tanh(mix * 1.1)
fade = np.minimum(1, np.minimum(t / 0.2, (secs - t) / 1.5))
mix *= np.clip(fade, 0, 1) * 0.9
pcm = (mix * 32767).astype(np.int16)
with wave.open(out, 'wb') as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('music ok', secs, 's')
