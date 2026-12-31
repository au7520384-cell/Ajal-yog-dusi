#!/usr/bin/env python3
"""Tests of the two icons of the phone reminders.   python3 tools/test_notify_icons.py   (needs Pillow, numpy, scipy; a few seconds)

Dec 19: the owner sent three glossy 8 balls (store/notify/8balls-owner.png) and said "Manashularni qoy" (= "put these"). tools/make_notify_icons.py makes from them:
  ic_stat_rb8     the SMALL icon (status bar, notification header): Android uses its alpha only, so it is a white silhouette of the white ball
  rb8_notify_big  the LARGE icon (in colour, right side of every reminder): the gold ball, cut out round
Everything is proved on the PIXELS of android/res-notify/ (the files the workflow copies into the app):
  1  the folder holds exactly these files (no old vector ic_stat_rb8.xml left: two resources of one name would be ambiguous)
  2  the folder is what the script makes from the picture TODAY, pixel for pixel (nobody painted over a file)
  3  small icon: 24 dp at every density, white only, a transparent margin, a round face 22 dp wide, its white ring, its black disc as a hole and its white 8 in the middle
  4  large icon: 256 px, round (transparent corners, opaque middle), gold (not a grey or white picture), and the white face with the gold 8 in the middle
  5  the page gives every reminder both icons, the app config names the small one, and the workflow copies the folder and checks the two files
"""
import importlib.util
import os
import sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "android", "res-notify")
DENS = {"mdpi": 1.0, "hdpi": 1.5, "xhdpi": 2.0, "xxhdpi": 3.0, "xxxhdpi": 4.0}

passed = failed = 0


def ok(cond, msg):
    global passed, failed
    if cond:
        passed += 1
    else:
        failed += 1
    print(("  ok   " if cond else "  FAIL ") + msg)


def load(p):
    return np.asarray(Image.open(p).convert("RGBA")).astype(int)


print("1  the files")
want = sorted(["drawable-%s/ic_stat_rb8.png" % d for d in DENS] + ["drawable-nodpi/rb8_notify_big.png"])
have = sorted(os.path.relpath(os.path.join(dp, f), RES) for dp, _, fs in os.walk(RES) for f in fs)
ok(have == want, "android/res-notify holds exactly the 5 small icons and the large one: %s" % have)
ok(not os.path.exists(os.path.join(RES, "drawable", "ic_stat_rb8.xml")), "no old vector ic_stat_rb8.xml beside the PNGs")
ok(os.path.isfile(os.path.join(ROOT, "store", "notify", "8balls-owner.png")), "the owner's picture is kept (store/notify/8balls-owner.png)")

print("2  made by the script from the picture")
spec = importlib.util.spec_from_file_location("mni", os.path.join(ROOT, "tools", "make_notify_icons.py"))
mni = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mni)
pic = Image.open(mni.SRC)
small = mni.small_icon(pic)
for d in DENS:
    a = load(os.path.join(RES, "drawable-" + d, "ic_stat_rb8.png"))
    b = np.asarray(small[d].convert("RGBA")).astype(int)
    ok(a.shape == b.shape and np.abs(a[..., 3] - b[..., 3]).max() == 0, "small icon %s is the script's, pixel for pixel" % d)
a = load(os.path.join(RES, "drawable-nodpi", "rb8_notify_big.png"))
b = np.asarray(mni.large_icon(pic).convert("RGBA")).astype(int)
ok(a.shape == b.shape and np.abs(a - b).max() == 0, "large icon is the script's, pixel for pixel")

print("3  the small icon")
for d, f in DENS.items():
    im = load(os.path.join(RES, "drawable-" + d, "ic_stat_rb8.png"))
    px = round(24 * f)
    al = im[..., 3]
    ok(im.shape[:2] == (px, px), "%s: %d x %d px (24 dp)" % (d, px, px))
    ok((im[..., :3][al > 0] == 255).all(), "%s: white only (Android takes the shape from the alpha)" % d)
    ys, xs = np.nonzero(al > 127)
    w = xs.max() - xs.min() + 1
    ok(abs(w - 22 * f) <= 1.5 and abs((ys.max() - ys.min() + 1) - w) <= 1, "%s: a round face %d px wide (22 dp, 1 dp margin)" % (d, w))
    ok(al[0, 0] == 0 and al[-1, -1] == 0 and al[0, -1] == 0 and al[-1, 0] == 0, "%s: transparent corners" % d)
    if f >= 2:   # big enough to see the parts
        c, R = px / 2, 11 * f
        ring = al[int(c), int(c - 0.92 * R)]
        hole = min(al[int(c), int(c - 0.45 * R)], al[int(c), int(c + 0.45 * R)])   # in the black disc (radius 0.63 of the face), left and right of the 8 (half as wide as 0.27)
        mid8 = [al[int(c + dy * R), int(c)] for dy in (-0.33, -0.25, 0.25, 0.35)]
        ok(ring > 200, "%s: the white ring (alpha %d)" % (d, ring))
        ok(hole < 60, "%s: the black disc is a hole (alpha %d)" % (d, hole))
        ok(max(mid8) > 200, "%s: the white 8 in the middle (alpha %s)" % (d, mid8))

print("4  the large icon")
im = load(os.path.join(RES, "drawable-nodpi", "rb8_notify_big.png"))
al = im[..., 3]
S = im.shape[0]
q = lambda v: int(round(v * S / 256))   # the places below were measured on a 256 px ball
ok(im.shape[:2] == (S, S) and S >= 144, "%d x %d px, square and sharp enough (Android shows it at 48 dp = 144 px on most phones)" % (S, S))
ok(2 * S * S * 4 <= 260000, "small enough to be handed over: Android packs it twice into a waiting reminder, %d KB of at most about 508 KB (at 256 px it was 524 KB and no reminder ever arrived)" % (2 * S * S * 4 // 1000))
ok(all(al[y, x] == 0 for y, x in ((0, 0), (0, S - 1), (S - 1, 0), (S - 1, S - 1), (q(20), q(20)), (q(235), q(235)))), "round: transparent corners")
ok((al[q(60):q(196), q(60):q(196)] == 255).all(), "opaque inside")
rim = im[(al == 255)][:, :3]
r, g, b = rim[:, 0].mean(), rim[:, 1].mean(), rim[:, 2].mean()
ok(r > 150 and r - b > 60 and g > b, "gold (mean R %d G %d B %d)" % (r, g, b))
face = im[q(118):q(138), q(84):q(96), :3].mean(axis=(0, 1))        # left of the 8, on the ivory face
ok(face.mean() > 200 and face.mean() > (r + g + b) / 3 + 30, "the light ivory face round the 8 (RGB %s)" % face.astype(int).tolist())
gold8 = im[q(100):q(156), q(118):q(138), :3].reshape(-1, 3)
ok(((gold8[:, 0] - gold8[:, 2]) > 80).mean() > 0.25, "the gold 8 in the middle")

print("5  the page, the app config, the workflow")
html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
ok('NF_ICON = "ic_stat_rb8"' in html and 'NF_BIG = "rb8_notify_big"' in html, "index.html names both icons (NF_ICON, NF_BIG)")
ok("smallIcon: NF_ICON" in html and "largeIcon: NF_BIG" in html, "every scheduled reminder carries both")
cfg = open(os.path.join(ROOT, "android", "capacitor.config.json"), encoding="utf-8").read()
ok('"smallIcon": "ic_stat_rb8"' in cfg.replace('":"', '": "'), "capacitor.config.json: smallIcon ic_stat_rb8")
wf = open(os.path.join(ROOT, ".github", "workflows", "android.yml"), encoding="utf-8").read()
ok("cp -r res-notify/. android/app/src/main/res/" in wf, "the workflow copies android/res-notify into the app")
ok("drawable-xxhdpi/ic_stat_rb8.png" in wf and "drawable-nodpi/rb8_notify_big.png" in wf and "ic_stat_rb8.xml" not in wf, "the workflow checks the two PNGs (not the old vector)")

print("\n%d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)
