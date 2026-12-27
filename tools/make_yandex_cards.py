#!/usr/bin/env python3
"""tools/yandex/cards.webp: the picture of the four table games (checkers, chess, air hockey, Ludo) for the Yandex Games package. From art/minirow/minirow.webp (the row of five cards):
the Mafia card is cut out and the English words painted on the cards are painted over (Yandex 8.2.3: every text in the player's language): the page writes the names over it (tools/yandex/layer.js)."""
import os, numpy as np, cv2
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
im = cv2.imread(os.path.join(root, "art/minirow/minirow.webp"), cv2.IMREAD_COLOR)
H, W = im.shape[:2]

def rub(x0, y0, x1, y1, thr, grow=5, r=9, blur=0):   # takes the bright letters inside a box away and fills them from around
    box = im[y0:y1, x0:x1]; g = box.max(axis=2)
    m = (g > thr).astype(np.uint8) * 255; m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * grow + 1, 2 * grow + 1)))
    full = np.zeros((H, W), np.uint8); full[y0:y1, x0:x1] = m
    out = cv2.inpaint(im, full, r, cv2.INPAINT_TELEA)
    if blur: s = cv2.GaussianBlur(out, (0, 0), blur); a = cv2.GaussianBlur(full.astype(np.float32) / 255, (0, 0), 3)[..., None]; out = (out * (1 - a) + s * a).astype(np.uint8)
    im[y0:y1, x0:x1] = out[y0:y1, x0:x1]

def plate(x0, y0, x1, y1):   # a dark plate: its letters are covered with the plate's own dark colour, soft at the edge
    g = im[y0:y1, x0:x1].reshape(-1, 3); dark = np.median(g[g.max(axis=1) < 45], axis=0) if (g.max(axis=1) < 45).any() else np.array([12, 10, 14])
    a = np.zeros((H, W), np.float32); a[y0 + 4:y1 - 4, x0 + 6:x1 - 6] = 1; a = cv2.GaussianBlur(a, (0, 0), 3.2)[..., None]
    im[:] = (im * (1 - a) + dark * a).astype(np.uint8)

plate(112, 508, 416, 572); plate(96, 598, 412, 668)          # Checkers
plate(586, 508, 910, 574); plate(588, 598, 908, 668)         # Wizard Chess
rub(1530, 166, 1840, 290, 0, 1, 12, 9); plate(1558, 610, 1804, 676)   # Air Hockey (the whole box: the letters have a dark outline)
rub(1960, 166, 2240, 284, 0, 1, 12, 9); plate(1974, 610, 2224, 676)   # Ludo
a, b, f = 1002, 1476, 26   # the Mafia card lies between these columns
left, right = im[:, :a + f].astype(np.float32), im[:, b - f:].astype(np.float32)
t = np.linspace(0, 1, 2 * f, dtype=np.float32)[None, :, None]; mix = left[:, -2 * f:] * (1 - t) + right[:, :2 * f] * t
out = np.concatenate([left[:, :-2 * f], mix, right[:, 2 * f:]], axis=1).astype(np.uint8)
p = os.path.join(root, "tools/yandex/cards.webp"); cv2.imwrite(p, out, [cv2.IMWRITE_WEBP_QUALITY, 88])
print(out.shape, os.path.getsize(p))
