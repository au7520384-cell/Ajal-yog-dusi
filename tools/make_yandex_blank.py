#!/usr/bin/env python3
"""tools/yandex/blank_*.webp: eight pictures of the game for the Yandex Games package without the word drawn INSIDE them (8.2.3: every text the player sees is in the player's language,
and no translation reaches a picture): the plates of four cups ("WORLD BILLIARDS CUP", "ASIA", "SOUTH AMERICA CUP", "EUROPEAN CUP"), the sign of the shop ("GAMBIT"), the label of the
collection cards ("Common"), a scrap of an Uzbek word under the crown sign, and the Ludo emblem for Russian players ("Лудо"). The crowns, the laurels and the map stay; a leftover of the
cutting under two cups (a light square) goes too. The names of the cups are written beside them by the page, in the player's language.
python3 tools/make_yandex_blank.py   (only when one of these pictures changes in index.html)"""
import base64, os, re, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter, ImageFont
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(root, "index.html"), encoding="utf-8").read()

# key in IMG: its size, the boxes of the words, the brightness from which a pixel belongs to a letter, what to erase altogether (x0, y0, x1, y1)
PICS = {
    "cup_c4": ((341, 705), [(114, 612, 232, 642), (92, 643, 254, 668)], 56, None),
    "cup_c1": ((312, 690), [(122, 556, 218, 592)], 62, (246, 668, 312, 690)),
    "cup_c2": ((285, 670), [(62, 565, 246, 594), (122, 597, 190, 624)], 74, (234, 648, 285, 670)),
    "cup_c3": ((249, 642), [(70, 566, 200, 590), (110, 592, 170, 616)], 62, None),
    "ev_gs":  ((336, 308), [(116, 50, 254, 106)], 74, None),
}
def pic(key, size):   # the picture named key (a few names stand in two lists: the one of this size is meant)
    for m in re.finditer(r'\b%s"?\s*:\s*"data:image/webp;base64,' % key, src):
        im = cv2.imdecode(np.frombuffer(base64.b64decode(src[m.end():src.index('"', m.end())]), np.uint8), cv2.IMREAD_UNCHANGED)
        if im.shape[1::-1] == size: return im
    raise SystemExit("no picture %s of %s" % (key, size))
def put(key, im, q=90): f = os.path.join(root, "tools", "yandex", "blank_%s.webp" % key); cv2.imwrite(f, im, [cv2.IMWRITE_WEBP_QUALITY, q]); print(key, im.shape[1::-1], os.path.getsize(f))

for key, (size, boxes, lum, cut) in PICS.items():
    im = pic(key, size)
    m = np.zeros(im.shape[:2], np.uint8)
    for x0, y0, x1, y1 in boxes: m[y0:y1, x0:x1] = (im[y0:y1, x0:x1, :3].max(axis=2) > lum) * np.uint8(255)
    m = cv2.dilate(m, np.ones((5, 5), np.uint8)); out = im.copy(); out[..., :3] = cv2.inpaint(im[..., :3], m, 4, cv2.INPAINT_TELEA)
    if cut: x0, y0, x1, y1 = cut; out[y0:y1, x0:x1, 3] = 0
    put(key, out)

# the crown sign: nothing below the crown's rim (row 88)
im = pic("crown", (128, 112))
im[..., 3] = (im[..., 3] * np.clip((92 - np.arange(112)) / 4, 0, 1)[:, None]).astype(np.uint8); put("crown", im)
# the collection card: its blue label without the word
im = pic("ch_card", (174, 220))
x0, x1 = 53, 121; k = (np.arange(x1 - x0) / (x1 - x0 - 1))[None, :, None]; im[:10, x0:x1] = im[:10, x0:x0 + 1] * (1 - k) + im[:10, x1 - 1:x1] * k; put("ch_card", im)

# the Ludo emblem with the Russian word: the letters are painted out, the new ones are drawn over the same place (a thick golden letter with a dark side, like the old ones)
im = pic("ldpk_hdr", (740, 297))
b, g, r = (im[..., i].astype(int) for i in range(3)); m = np.zeros(im.shape[:2], np.uint8)
box = np.zeros_like(m); cv2.fillPoly(box, [np.array([[216, 226], [232, 120], [282, 118], [306, 150], [404, 150], [424, 126], [458, 126], [460, 146], [500, 146], [522, 170], [520, 212], [500, 226]])], 1)
m[((r > 105) & (r > b + 45)) & (box > 0)] = 255; m = cv2.dilate(m, np.ones((7, 7), np.uint8)); im[..., :3] = cv2.inpaint(im[..., :3], m, 5, cv2.INPAINT_TELEA)
K = 4; W, H = 740 * K, 297 * K; font = ImageFont.truetype("/usr/share/fonts/truetype/freefont/FreeSerifBoldItalic.ttf", 112 * K); word = "Лудо"
mask = Image.new("L", (W, H), 0); d = ImageDraw.Draw(mask); x = 370 * K - font.getlength(word) / 2; d.text((x, 207 * K), word, font=font, fill=255, anchor="ls", stroke_width=2 * K)
def grow(n): return mask.filter(ImageFilter.MaxFilter(2 * n + 1))
def shift(a, dx, dy): o = Image.new("L", a.size, 0); o.paste(a, (dx, dy)); return o
out = Image.fromarray(cv2.cvtColor(im, cv2.COLOR_BGRA2RGBA)).resize((W, H), Image.LANCZOS)
dark = shift(grow(9), 0, 2 * K).filter(ImageFilter.GaussianBlur(3 * K)); out.paste((20, 9, 6, 255), (0, 0), dark)   # the dark halo round the word
side = np.zeros((H, W), np.uint8)
for i in range(5 * K): side = np.maximum(side, np.asarray(shift(mask, -i // 3, i)))   # the letter's side: it goes down and a little to the left
yy = np.arange(H)[:, None] / K; ramp = lambda stops: np.stack([np.interp(yy, [s[0] for s in stops], [s[1][c] for s in stops]) for c in range(3)] + [np.full_like(yy, 255.)], -1).repeat(W, 1).astype(np.uint8)
out.paste(Image.fromarray(ramp([(130, (190, 96, 12)), (222, (120, 48, 6))])), (0, 0), Image.fromarray(side))
out.paste(Image.fromarray(ramp([(132, (255, 246, 150)), (165, (255, 216, 44)), (196, (250, 176, 18)), (216, (238, 142, 10))])), (0, 0), mask)
edge = np.clip(np.asarray(mask).astype(int) - np.asarray(shift(mask, K // 2, int(1.4 * K))).astype(int), 0, 255).astype(np.uint8); out.paste((255, 253, 214, 255), (0, 0), Image.fromarray((edge * .8).astype(np.uint8)))   # the light on the upper edge
out = np.asarray(out.resize((740, 297), Image.LANCZOS)); put("ldru", cv2.cvtColor(out, cv2.COLOR_RGBA2BGRA))
