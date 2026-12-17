#!/usr/bin/env python3
"""The chess card of the mini-games row says "Wizard Chess" instead of "Chess".

The owner (Dec 17): "Shaxmat oʻrniga harry poter shaxmat sexirli deyish kerak" = "instead of Chess it must say Harry Potter chess, magic".
The game's chess IS the magic one ("Sehrli shaxmat", the 3D Wizard Chess); its card in his picture (art/minirow/sh_ban.webp) said only "Chess".
"Harry Potter" is not written: it is Warner Bros.' trademark, and a game on Google Play / Y8 / Playgama that uses it is taken down for infringement.
"Wizard Chess" says the same (chess of wizards, the game of the films) in words no one owns, in English like every word on the cards.

What it does to his picture (1500 x 844): the word "Chess" is taken off its plate (its pixels and their halo, every row filled from the plate on its left and its
right: the plate is dark and only shaded from top to bottom), and "Wizard Chess" is written on it in a bold serif (Caladea Bold) with the colours of the old word,
row by row (light gold at the top to deep gold at the bottom), a thin dark edge and a soft shadow, centred where "Chess" was, as wide as the plate allows.

  python3 tools/make_wizard_card.py        writes art/minirow/sh_ban_wizard.webp; then python3 tools/build_minirow.py makes the row from it (MR_BAN in index.html)
Needs Pillow, numpy, opencv and the font Caladea Bold (fonts-crosextra-caladea).
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import cv2

HERE = os.path.dirname(os.path.abspath(__file__)); ART = os.path.join(HERE, "..", "art", "minirow")
src = os.path.join(ART, "sh_ban.webp"); out = os.path.join(ART, "sh_ban_wizard.webp")
if len(sys.argv) >= 3: src, out = sys.argv[1:3]
FONT = "/usr/share/fonts/truetype/crosextra/Caladea-Bold.ttf"
assert os.path.exists(FONT), "no Caladea Bold (apt install fonts-crosextra-caladea)"
TEXT = "Wizard Chess"

im = Image.open(src).convert("RGB"); assert im.size == (1500, 844), im.size
a = np.asarray(im).astype(np.float32)

# the old word: the bright pixels inside the plate (the plate is dark purple, its frame is outside this box)
BX0, BX1, BY0, BY1 = 662, 846, 522, 590          # around "Chess" (it is x 672-835, y 530-580)
PX0, PX1 = 590, 917                              # the dark inside of the plate, where the new word may go
box = a[BY0:BY1, BX0:BX1]
word = box[..., 1] > 40                          # gold has green, the plate has almost none
ys, xs = np.nonzero(word)
wy0, wy1 = ys.min() + BY0, ys.max() + BY0 + 1   # the old word's rows (its cap height)
wx0, wx1 = xs.min() + BX0, xs.max() + BX0 + 1
# its colours from top to bottom (the brightest half of its pixels in each row: the face of the letters, not their dark edge)
prof = []
for y in range(wy0, wy1):
    row = a[y, wx0:wx1]; px = row[row[:, 1] > 60]
    if len(px) < 3: prof.append(prof[-1] if prof else np.array([255, 230, 150.])); continue
    lum = px @ np.array([0.3, 0.59, 0.11]); px = px[lum >= np.median(lum)]
    prof.append(px.mean(0))
prof = np.array(prof)

# take the word off: its pixels and a halo of 6 px (its glow); each row filled from the plate on both sides (3..9 px out)
m = np.zeros(a.shape[:2], np.uint8); m[BY0:BY1, BX0:BX1] = word.astype(np.uint8) * 255
m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
clean = a.copy()
for y in range(BY0 - 2, BY1 + 2):
    xs_ = np.nonzero(m[y])[0]
    if not len(xs_): continue
    l, r = xs_.min(), xs_.max()
    L = a[y, l - 9:l - 2].mean(0); R = a[y, r + 3:r + 10].mean(0)
    t = (np.arange(l, r + 1) - (l - 1)) / (r - l + 2)
    fill = L[None] * (1 - t[:, None]) + R[None] * t[:, None]
    sel = m[y, l:r + 1] > 0
    clean[y, l:r + 1][sel] = fill[sel]
# a soft blend at the edge of the filled area (no seam), and the plate's own fine grain
soft = cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), 1.2)[..., None]
filled = cv2.GaussianBlur(clean, (0, 0), 0.8)
rng = np.random.default_rng(17)
clean = a * (1 - soft) + (filled + rng.normal(0, 1.2, a.shape)) * soft

# the new word, 4x supersampled
SS = 4
capH = wy1 - wy0                                  # the old word's height (its "C" and "h")
def mk(size):
    f = ImageFont.truetype(FONT, size * SS); tb = ImageDraw.Draw(Image.new("L", (1, 1))).textbbox((0, 0), TEXT, font=f); return f, tb
size = 60
while True:   # the size whose "W"/"h" are as high as the old word, then smaller until it fits the plate with a margin
    f, tb = mk(size); h = (tb[3] - tb[1]) / SS
    if h <= capH: break
    size -= 1
while (tb[2] - tb[0]) / SS > (PX1 - PX0) - 30: size -= 1; f, tb = mk(size)
tw, th = (tb[2] - tb[0]) / SS, (tb[3] - tb[1]) / SS
cx, cy = (wx0 + wx1) / 2, (wy0 + wy1) / 2         # where the old word was centred
W, H = a.shape[1] * SS, a.shape[0] * SS
ox, oy = cx * SS - (tb[0] + tb[2]) / 2, cy * SS - (tb[1] + tb[3]) / 2
def layer(stroke=0):
    L = Image.new("L", (W, H), 0); ImageDraw.Draw(L).text((ox, oy), TEXT, font=f, fill=255, stroke_width=stroke * SS, stroke_fill=255)
    return np.asarray(L.resize((a.shape[1], a.shape[0]), Image.LANCZOS)).astype(np.float32) / 255
face = layer(0); edge = layer(1); shadow = cv2.GaussianBlur(np.roll(np.roll(layer(2), 3, 0), 2, 1), (0, 0), 2.2)
ny0, ny1 = int(round(cy - th / 2)), int(round(cy + th / 2))
grad = np.zeros_like(a)
for y in range(a.shape[0]):   # the old word's colours, stretched over the new word's rows
    t = min(1, max(0, (y - ny0) / max(1, ny1 - ny0 - 1)))
    grad[y] = prof[int(round(t * (len(prof) - 1)))]
res = clean * (1 - 0.75 * shadow[..., None])                                      # soft shadow under it
res = res * (1 - edge[..., None]) + np.array([70, 32, 6.])[None, None] * edge[..., None]   # thin dark edge
res = res * (1 - face[..., None]) + grad * face[..., None]                        # the gold face
res = np.clip(res, 0, 255).astype(np.uint8)
Image.fromarray(res).save(out, "WEBP", quality=95, method=6)
print(f"{out}: '{TEXT}' {tw:.0f} x {th:.0f} px (font {size}), the old word {wx1 - wx0} x {capH} px at x {wx0}-{wx1}")
