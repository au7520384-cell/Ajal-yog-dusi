#!/usr/bin/env python3
"""The picture of the ONE row of five games of the mini-games screen: Checkers, Chess, Mafia, Air Hockey, Ludo.
The owner (Nov 28): "chess, checkers, mafia, hockey, tennis: make the scale smaller, put them in one row, like the 9-ball row". (Dec 10: table tennis was taken out, Ludo took its place:
the fifth card is made by tools/make_ludo_card.py from his arcade card, art/minirow/hk_ban_ludo.webp = hk_ban.webp with the Ludo card.)

It is MADE from his two pictures (art/minirow/sh_ban.webp: the three cards of the old Board games row, 1500 x 844; art/minirow/hk_ban_ludo.webp: the two cards of the old Arcade row, 1020 x 1024, its right card made the Ludo card):
every card is cut out of its picture (its gold frame, its crown, the leaves around it, its reflection on the floor), the arcade cards are scaled to the height of the board cards (x 0.77), every card gets a
glow of its own colour, and the five are put on one dark stage with the same gap. The 8 ball of the old board picture stays at the first card; the 9 ball of it (it lay over the corner of the Mafia card and was cut
by the picture's edge) is taken away: the corner it hid is the mirror of the other corner (the card is symmetric), the floor under it is filled from its surroundings.

Dec 17: the chess card says "Wizard Chess" (the owner: "Harry Potter chess, magic"; the name Harry Potter is a trademark): tools/make_wizard_card.py makes art/minirow/sh_ban_wizard.webp, which this reads.

  python3 tools/build_minirow.py            writes art/minirow/minirow.webp (2327 x 800, ~360 KB) and art/minirow/minirow.json (where the five cards are: left / width in % of the picture, top / height)
The picture is embedded in index.html as MR_BAN (the PRO part pro_ga_minirow.js), the numbers of the json are its MR_PANELS / MR_TOP / MR_H.
Needs Pillow, numpy, scipy and opencv (python3 -m pip install pillow numpy scipy opencv-python-headless).
"""
import io, json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
import cv2

HERE = os.path.dirname(os.path.abspath(__file__)); ART = os.path.join(HERE, "..", "art", "minirow")
# (Dec 17: sh_ban_wizard.webp = sh_ban.webp with "Wizard Chess" on the chess card, tools/make_wizard_card.py)
sh_path = os.path.join(ART, "sh_ban_wizard.webp"); hk_path = os.path.join(ART, "hk_ban_ludo.webp"); out_img = os.path.join(ART, "minirow.webp"); out_json = os.path.join(ART, "minirow.json")
if len(sys.argv) >= 5: sh_path, hk_path, out_img, out_json = sys.argv[1:5]
sh = Image.open(sh_path).convert("RGB"); hk = Image.open(hk_path).convert("RGB")
assert sh.size == (1500, 844) and hk.size == (1020, 1024), (sh.size, hk.size)

H = 800; S2 = 0.77; GAP = 44; MARGIN = 40; SY = -17
# the cards in their pictures: the gold frame (x0, y0, x1, y1), the polygon around the crown (the gold inside it is kept), the colour of its glow, extra boxes that are kept (the 8 ball)
SH_CARDS = [
    dict(id="shashka", frame=(49, 143, 488, 735), roi=[(118, 178), (122, 120), (170, 92), (215, 68), (255, 54), (278, 54), (318, 68), (362, 92), (402, 120), (408, 178)], tint=(255, 170, 60), extra=[("ellipse", (0, 690, 118, 844))]),
    dict(id="magic", frame=(529, 130, 973, 735), roi=[(636, 170), (636, 95), (688, 68), (722, 26), (774, 26), (810, 68), (862, 95), (862, 170)], tint=(170, 100, 255), extra=[]),
    dict(id="mafia", leaves=False, frame=(1020, 146, 1460, 735), roi=[(1178, 150), (1182, 96), (1300, 96), (1304, 150)], tint=(70, 140, 255), extra=[]),
]
HK_CARDS = [
    dict(id="air", frame=(10, 128, 495, 908), roi=[(148, 168), (148, 100), (200, 84), (232, 28), (268, 28), (300, 84), (352, 100), (352, 168)], tint=(70, 140, 255), extra=[]),
    dict(id="ludo", frame=(520, 118, 1006, 908), roi=[(666, 168), (666, 100), (715, 84), (745, 50), (782, 50), (812, 84), (860, 100), (860, 168)], tint=(255, 80, 130), extra=[]),
]

def _no_ball(img, box, keep_rect):   # the 9 ball: inpainted from its surroundings inside keep_rect
    a = np.asarray(img).copy(); m = np.zeros(a.shape[:2], np.uint8); x0, y0, x1, y1 = box
    cv2.ellipse(m, ((x0 + x1) // 2, (y0 + y1) // 2), ((x1 - x0) // 2 + 3, (y1 - y0) // 2 + 3), 0, 0, 360, 255, -1)
    r = np.zeros_like(m); kx0, ky0, kx1, ky1 = keep_rect; r[ky0:ky1, kx0:kx1] = 255
    return Image.fromarray(cv2.inpaint(a, cv2.bitwise_and(m, r), 4, cv2.INPAINT_TELEA))
def _mafia_corner(img):   # the corner of the Mafia card that the 9 ball hid = the mirror of the other corner (the card is symmetric about x = 1240)
    a = np.asarray(img).astype(np.float32).copy(); cx2 = 2 * 1240; y0, y1, x0, x1 = 698, 750, 1378, 1478
    src = a[y0:y1, cx2 - x1 + 1:cx2 - x0 + 1][:, ::-1]
    yy = np.arange(y0, y1, dtype=np.float32)[:, None]; xx = np.arange(x0, x1, dtype=np.float32)[None, :]
    al = (np.clip((yy - y0) / 14, 0, 1) * np.clip((xx - x0) / 14, 0, 1))[..., None]
    a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - al) + src * al
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
sh = _no_ball(_mafia_corner(sh), (1383, 710, 1500, 844), (0, 748, 1500, 844))

def disk(r): y, x = np.ogrid[-r:r + 1, -r:r + 1]; return x * x + y * y <= r * r

def silhouette(img, c):   # 0..1: the card = its rounded frame + the gold of its crown + the gold leaves just outside the frame (+ extra boxes)
    arr = np.asarray(img, dtype=np.int16); h, w, _ = arr.shape
    base = Image.new("L", (w, h), 0); d = ImageDraw.Draw(base); x0, y0, x1, y1 = c["frame"]; m = 3
    d.rounded_rectangle((x0 - m, y0 - m, x1 + m, y1 + m), radius=56, fill=255)
    for kind, box in c["extra"]: (d.ellipse if kind == "ellipse" else d.rectangle)(box, fill=255)
    sil = np.asarray(base) > 0
    roi = Image.new("L", (w, h), 0); ImageDraw.Draw(roi).polygon(c["roi"], fill=255); roi = np.asarray(roi) > 0
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    gold = (r > 105) & (r > b * 1.25) & (g > b * 1.0) | ((r > 200) & (g > 170))
    k = ndi.binary_fill_holes(ndi.binary_closing(gold & roi, structure=disk(5)))
    lab, _ = ndi.label(k | sil); keep = np.zeros_like(k)
    for t in set(np.unique(lab[sil])) - {0}: keep |= lab == t
    k = (keep & roi) | sil
    band = np.zeros((h, w), bool); band[y0 + 250:y1 + 4, max(0, x0 - 18):x1 + 18] = True
    band[y1 - 6:y1 + 18, :] = band[y1 - 6:y1 + 18, :] | ((np.arange(w)[None, :] > (x0 + x1) // 2 - 46) & (np.arange(w)[None, :] < (x0 + x1) // 2 + 46))
    out = ndi.binary_dilation(gold & band & ~ndi.binary_erosion(sil, iterations=1), structure=disk(1))
    lab2, _ = ndi.label(out | sil); keep2 = np.zeros_like(k)
    for t in set(np.unique(lab2[sil])) - {0}: keep2 |= lab2 == t
    if c.get("leaves", True): k = k | (keep2 & band)
    return np.asarray(Image.fromarray((k * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)), dtype=np.float32) / 255.0

def layers(img, c, refl_h):   # the card, its reflection on the floor (it fades out downwards), its glow
    w, h = img.size; sil = silhouette(img, c); x0, y0, x1, y1 = c["frame"]
    yy = np.arange(h, dtype=np.float32)[:, None]; xx = np.arange(w, dtype=np.float32)[None, :]; ry0, ry1 = y1 + 8, y1 + 8 + refl_h
    fade = np.clip(1 - (yy - ry0) / (ry1 - ry0), 0, 1) * (yy >= ry0 - 4) * np.clip((xx - (x0 + 10)) / 26, 0, 1) * np.clip(((x1 - 10) - xx) / 26, 0, 1) * 0.9
    glow = np.asarray(Image.fromarray((sil * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(26)), dtype=np.float32) / 255.0
    return sil, fade, glow

def stage(W, H):   # a dark navy, a little lighter in the middle of the top
    yy = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]; xx = np.linspace(-1, 1, W, dtype=np.float32)[None, :, None]
    top = np.array([12, 14, 36], np.float32); bot = np.array([5, 5, 13], np.float32)
    return (top + (bot - top) * np.clip(yy * 1.25, 0, 1)) * (1 - 0.3 * np.clip(np.abs(xx) ** 3, 0, 1))

placements = []; x = MARGIN
for c in SH_CARDS: placements.append((sh, c, 1.0, x - c["frame"][0], SY, 70)); x += (c["frame"][2] - c["frame"][0]) + GAP
HY = int(round(735 + SY - 908 * S2))   # the arcade frames end where the board frames end
for c in HK_CARDS: placements.append((hk, c, S2, x - c["frame"][0] * S2, HY, 62)); x += (c["frame"][2] - c["frame"][0]) * S2 + GAP
W = int(round(x - GAP + MARGIN)); canvas = stage(W, H)

def put(layer, ox, oy, alpha):   # canvas = canvas * (1 - alpha) + layer * alpha, clipped to the canvas
    lh, lw = layer.shape[:2]; x0c, y0c = max(0, ox), max(0, oy); x1c, y1c = min(W, ox + lw), min(H, oy + lh)
    if x1c <= x0c or y1c <= y0c: return
    sub = layer[y0c - oy:y1c - oy, x0c - ox:x1c - ox]; a = alpha[y0c - oy:y1c - oy, x0c - ox:x1c - ox][..., None]
    canvas[y0c:y1c, x0c:x1c] = canvas[y0c:y1c, x0c:x1c] * (1 - a) + sub * a

panels = []
for src, c, s, dx, dy, refl in placements:
    sil, fade, glow = layers(src, c, refl); arr = np.asarray(src, dtype=np.float32)
    if s != 1.0:
        arr = np.asarray(src.resize((round(src.size[0] * s), round(src.size[1] * s)), Image.LANCZOS), dtype=np.float32)
        sil, fade, glow = [np.asarray(Image.fromarray(m).resize((arr.shape[1], arr.shape[0]), Image.LANCZOS)) for m in (sil, fade, glow)]
    ox, oy = int(round(dx)), int(round(dy))
    put(np.zeros_like(arr) + np.array(c["tint"], np.float32), ox, oy, np.clip(glow * 0.34, 0, 1))   # the glow of the card's colour
    put(arr, ox, oy, fade)                                                                          # its reflection on the floor
    put(arr, ox, oy, sil)                                                                           # the card
    fx0, fy0, fx1, fy1 = c["frame"]; panels.append(dict(id=c["id"], x0=fx0 * s + dx, x1=fx1 * s + dx, y0=fy0 * s + dy, y1=fy1 * s + dy))

img = Image.fromarray(np.clip(canvas, 0, 255).astype(np.uint8)); b = io.BytesIO(); img.save(b, "WEBP", quality=86, method=6); open(out_img, "wb").write(b.getvalue())
top = min(p["y0"] for p in panels); bot = max(p["y1"] for p in panels)
meta = dict(w=W, h=H, panels=[dict(id=p["id"], left=round(p["x0"] / W * 100, 2), width=round((p["x1"] - p["x0"]) / W * 100, 2)) for p in panels], top=round(top / H * 100, 2), height=round((bot - top) / H * 100, 2), bytes=len(b.getvalue()))
json.dump(meta, open(out_json, "w"), indent=1); print(json.dumps(meta))
