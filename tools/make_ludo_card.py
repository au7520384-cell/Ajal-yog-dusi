#!/usr/bin/env python3
"""The Ludo card of the mini-games row (it took the place of the Table Tennis card, Dec 10: the owner had table tennis taken out and Ludo put in its place).

The card is the owner's arcade card (the right card of art/minirow/hk_ban.webp): its gold frame, its crown, its leaves and its "Play with friends and computer" plate stay
as they are; the green of its light turns ruby; the inside (the words "Table Tennis", the table, the bats) is painted again: a ruby glow, the word "Ludo" in gold,
the gold ornament of the old card under it, the game's own Ludo board (drawn by the game's code) in perspective with its pawns, and two dice.

  NODE_PATH=/opt/node-tools/node_modules node tools/ludo_card_sprites.js /tmp/ldsp     (the board and the pawns, drawn by index.html's ldBoard / ldPin)
  python3 tools/make_ludo_card.py /tmp/ldsp                                            writes art/minirow/hk_ban_ludo.webp (1020 x 1024: hk_ban.webp with the Ludo card)
  python3 tools/build_minirow.py                                                       then makes the row's picture from it
Needs Pillow, numpy, opencv (python3 -m pip install pillow numpy opencv-python-headless) and the font Caladea Bold Italic (fonts-crosextra-caladea).
"""
import io, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import cv2

HERE = os.path.dirname(os.path.abspath(__file__)); ART = os.path.join(HERE, "..", "art", "minirow")
SP = sys.argv[1] if len(sys.argv) > 1 else "/tmp/ldsp"
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ART, "hk_ban_ludo.webp")
src = Image.open(os.path.join(ART, "hk_ban.webp")).convert("RGB"); assert src.size == (1020, 1024), src.size
W, H = src.size; X0 = 500                          # the card: its gold frame is (520, 118) - (1006, 908); its inside (536, 147) - (990, 760)
FONT = next((f for f in ["/usr/share/fonts/truetype/crosextra/Caladea-BoldItalic.ttf", "/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf"] if os.path.exists(f)), None)
assert FONT, "no serif bold italic font (apt install fonts-crosextra-caladea)"
SS = 3                                             # the drawings are made 3 times larger and scaled down (smooth edges)

# 1. the light of the card: green -> ruby (the gold keeps its colour)
a = np.asarray(src).copy(); card = a[:, X0:]
hsv = cv2.cvtColor(card, cv2.COLOR_RGB2HSV).astype(np.float32)
hh, ss = hsv[..., 0], hsv[..., 1]
w = np.clip(1 - (np.abs(hh - 62) - 18) / 10, 0, 1) * np.clip((ss - 50) / 40, 0, 1)      # green (opencv hue 44 .. 80) with colour in it
sh = hsv.copy(); sh[..., 0] = (hh + 110) % 180; sh[..., 1] = np.minimum(255, ss * 1.05)
ruby = cv2.cvtColor(sh.astype(np.uint8), cv2.COLOR_HSV2RGB).astype(np.float32)
card = card.astype(np.float32) * (1 - w[..., None]) + ruby * w[..., None]
a[:, X0:] = np.clip(card, 0, 255).astype(np.uint8); base = Image.fromarray(a)
orig = np.asarray(base, dtype=np.int16)
R, G, B = orig[..., 0], orig[..., 1], orig[..., 2]
gold = ((R > 110) & (R > B * 1.3) & (G > B * 1.05) & (G > 70)) | ((R > 205) & (G > 175) & (B < 200))

# 2. the new inside
def radial(w, h, cx, cy, stops):   # stops: [(r, (r, g, b))] (r in px)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); d = np.hypot(xx - cx, (yy - cy) * 0.92)
    rs = np.array([s[0] for s in stops], np.float32); cs = np.array([s[1] for s in stops], np.float32)
    out = np.zeros((h, w, 3), np.float32)
    for i in range(3): out[..., i] = np.interp(d, rs, cs[:, i])
    return out
inside = radial(W, H, 763, 470, [(0, (150, 26, 64)), (170, (104, 14, 46)), (330, (52, 6, 26)), (520, (18, 2, 10))])
lay = Image.fromarray(np.clip(inside, 0, 255).astype(np.uint8)).convert("RGBA")

def glow_layer(draw_fn, blur, gain=1.0):   # something drawn in light (white on black), blurred: its glow and itself are added
    L = Image.new("L", (W * SS, H * SS), 0); draw_fn(ImageDraw.Draw(L), SS)
    L = L.resize((W, H), Image.LANCZOS); g = np.asarray(L.filter(ImageFilter.GaussianBlur(blur)), np.float32) / 255; s = np.asarray(L, np.float32) / 255
    return np.clip(g * 1.6 * gain + s * 0.8, 0, 1.4)
def arcs(d, k):   # the streaks of light (as the old card's green streaks), ruby / pink
    for bb, a0, a1, wd in [((520, 170, 930, 980), 150, 232, 4), ((548, 210, 900, 930), 158, 222, 2), ((596, 170, 1006, 980), -52, 30, 4), ((626, 210, 978, 930), -42, 22, 2),
                           ((560, 560, 966, 840), 198, 342, 3), ((590, 600, 936, 810), 205, 335, 2)]:
        d.arc([v * k for v in bb], a0, a1, fill=255, width=wd * k)
lt = glow_layer(arcs, 7)
rng = np.random.default_rng(8)
def sparks(d, k):
    for _ in range(46):
        x, y, r = rng.uniform(546, 980), rng.uniform(160, 740), rng.uniform(0.8, 2.4)
        if 600 < x < 930 and 380 < y < 700: continue
        d.ellipse([(x - r) * k, (y - r) * k, (x + r) * k, (y + r) * k], fill=255)
sp = glow_layer(sparks, 3, 0.8)
la = np.asarray(lay, np.float32)
light = np.array([255, 120, 160], np.float32); spark = np.array([255, 226, 170], np.float32)
la[..., :3] = la[..., :3] + lt[..., None] * light * 0.75 + sp[..., None] * spark * 0.9
lay = Image.fromarray(np.clip(la, 0, 255).astype(np.uint8))

# 2a. the board: the game's board turned so that red is bottom-left (as a match shows it), in perspective, on a gold rim with its thickness
board = Image.open(os.path.join(SP, "board.png")).convert("RGB").rotate(90, expand=True)   # (counter-clockwise: red top-left -> bottom-left)
BS = board.size[0]
Q = np.float32([[652, 402], [874, 402], [950, 650], [576, 650]])                             # the board's corners on the card: TL, TR, BR, BL
Hm = cv2.getPerspectiveTransform(np.float32([[0, 0], [BS, 0], [BS, BS], [0, BS]]), Q)
def proj(x, y):   # a point of the board (cells: 0 .. 15) -> the card
    v = Hm @ np.array([x / 15 * BS, y / 15 * BS, 1.0]); return v[0] / v[2], v[1] / v[2]
def quad_grow(q, m):   # the quad grown by m px (about its middle)
    c = q.mean(0); return np.float32([c + (p - c) * (1 + m / np.linalg.norm(p - c)) for p in q])
rim = quad_grow(Q, 15); side = rim.copy(); side[2, 1] += 16; side[3, 1] += 16
shadow = Image.new("L", (W, H), 0); ImageDraw.Draw(shadow).polygon([tuple(p) for p in quad_grow(side, 10)], fill=200)
shadow = np.asarray(shadow.filter(ImageFilter.GaussianBlur(16)), np.float32) / 255
la = np.asarray(lay, np.float32); la[..., :3] *= (1 - shadow[..., None] * 0.75); lay = Image.fromarray(np.clip(la, 0, 255).astype(np.uint8))
big = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0)); d = ImageDraw.Draw(big)
d.polygon([tuple(p * SS) for p in [rim[3], rim[2], side[2], side[3]]], fill=(150, 92, 18, 255))                 # the thickness (front side)
d.polygon([tuple(p * SS) for p in rim], fill=(236, 186, 64, 255))
d.polygon([tuple(p * SS) for p in quad_grow(Q, 6)], fill=(122, 74, 10, 255))
lay = Image.alpha_composite(lay.convert("RGBA"), big.resize((W, H), Image.LANCZOS))
rimhi = Image.new("L", (W * SS, H * SS), 0); ImageDraw.Draw(rimhi).line([tuple(rim[0] * SS), tuple(rim[1] * SS)], fill=255, width=3 * SS)
rimhi = np.asarray(rimhi.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1)), np.float32) / 255
la = np.asarray(lay, np.float32); la[..., :3] += rimhi[..., None] * 120; lay = Image.fromarray(np.clip(la, 0, 255).astype(np.uint8))
bw = cv2.warpPerspective(np.asarray(board), Hm, (W, H), flags=cv2.INTER_LINEAR)
bm = cv2.warpPerspective(np.full((BS, BS), 255, np.uint8), Hm, (W, H), flags=cv2.INTER_LINEAR)
bm = cv2.erode(bm, np.ones((2, 2), np.uint8)).astype(np.float32) / 255
yy = np.arange(H, dtype=np.float32)[:, None]; shade = np.clip(0.86 + (yy - 402) / 248 * 0.14, 0.86, 1.0)    # the far side a little darker
la = np.asarray(lay.convert("RGB"), np.float32); la = la * (1 - bm[..., None]) + bw.astype(np.float32) * shade[..., None] * bm[..., None]
lay = Image.fromarray(np.clip(la, 0, 255).astype(np.uint8)).convert("RGBA")

# 2b. the pawns (the game's own pawns), back to front
pins = [Image.open(os.path.join(SP, f"pin_{k}.png")).convert("RGBA") for k in range(4)]
P = []
yards = {1: (2, 2), 2: (11, 2), 3: (11, 11), 0: (2, 11)}   # (turned board) green top-left, yellow top-right, blue bottom-right, red bottom-left: the corner of each yard's four spots
for k, (x0, y0) in yards.items():
    for t in range(3): P.append((k, x0 + (2 if t & 1 else 0), y0 + (2 if t & 2 else 0)))
P += [(1, 6.5, 2.5), (2, 12.5, 6.5), (3, 8.5, 12.5), (0, 2.5, 8.5)]
P.sort(key=lambda p: proj(p[1], p[2])[1])
for k, x, y in P:
    cx, cy = proj(x, y); l, _ = proj(x - 0.5, y); r, _ = proj(x + 0.5, y); cell = r - l
    s = cell * 0.6 / 72; im = pins[k].resize((max(1, round(240 * s)), max(1, round(300 * s))), Image.LANCZOS)
    lay.alpha_composite(im, (int(round(cx - 120 * s)), int(round(cy - 250 * s))))

# 2c. two dice in front
def die(img, cx, cy, s, tilt, sx, top, front, side):   # a cube seen from above and the front: the top face (U along the front edge, V away), the front face (Z down), one side face
    k = SS; L = Image.new("RGBA", (W * k, H * k), (0, 0, 0, 0)); g = ImageDraw.Draw(L)
    U = np.array([math.cos(tilt), math.sin(tilt)]) * s; V = np.array([sx, -0.46]) * s; Z = np.array([0, 0.9]) * s
    o = np.array([cx, cy], float) - U / 2 - V / 2 - Z / 2
    faces = [(o, U, Z, (236, 236, 242), front), (o + U if sx > 0 else o, V, Z, (198, 198, 210), side), (o, U, V, (255, 255, 255), top)]
    pipc = {1: [(.5, .5)], 2: [(.27, .27), (.73, .73)], 3: [(.25, .25), (.5, .5), (.75, .75)], 4: [(.27, .27), (.73, .27), (.27, .73), (.73, .73)],
            5: [(.25, .25), (.75, .25), (.5, .5), (.25, .75), (.75, .75)], 6: [(.27, .22), (.73, .22), (.27, .5), (.73, .5), (.27, .78), (.73, .78)]}
    for O, A, Bv, col, n in faces:
        poly = [O, O + A, O + A + Bv, O + Bv]; g.polygon([tuple(p * k) for p in poly], fill=col + (255,), outline=(140, 140, 158, 255), width=max(1, k))
        for (u, v) in pipc[n]:
            pts = [O + A * (u + 0.09 * math.cos(t)) + Bv * (v + 0.09 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 28, endpoint=False)]
            g.polygon([tuple(p * k) for p in pts], fill=(206, 26, 44, 255) if n == 1 else (26, 24, 52, 255))
    sm = L.resize((W, H), Image.LANCZOS)
    shd = Image.new("L", (W, H), 0); ImageDraw.Draw(shd).ellipse([cx - s * 0.85, cy + s * 0.2, cx + s * 0.85, cy + s * 0.8], fill=180)
    shd = np.asarray(shd.filter(ImageFilter.GaussianBlur(7)), np.float32) / 255
    ia = np.asarray(img, np.float32); ia[..., :3] *= (1 - shd[..., None] * 0.7); img = Image.fromarray(np.clip(ia, 0, 255).astype(np.uint8))
    img.alpha_composite(sm); return img
lay = die(lay, 836, 700, 52, 0.12, 0.34, 5, 6, 3)
lay = die(lay, 690, 706, 44, -0.16, -0.3, 1, 4, 2)

# 2d. the word "Ludo": gold, a dark edge, a shadow under it
f = ImageFont.truetype(FONT, 150 * SS); txt = "Ludo"
tb = ImageDraw.Draw(Image.new("L", (1, 1))).textbbox((0, 0), txt, font=f, stroke_width=7 * SS)
tw, th = tb[2] - tb[0], tb[3] - tb[1]; tx, ty = 763 * SS - tw / 2 - tb[0], 262 * SS - th / 2 - tb[1]
m_fill = Image.new("L", (W * SS, H * SS), 0); ImageDraw.Draw(m_fill).text((tx, ty), txt, font=f, fill=255)
m_edge = Image.new("L", (W * SS, H * SS), 0); ImageDraw.Draw(m_edge).text((tx, ty), txt, font=f, fill=255, stroke_width=7 * SS, stroke_fill=255)
m_fill, m_edge = [np.asarray(m.resize((W, H), Image.LANCZOS), np.float32) / 255 for m in (m_fill, m_edge)]
y0t, y1t = 262 - th / SS / 2, 262 + th / SS / 2; tt = np.clip((yy - y0t) / max(1, y1t - y0t), 0, 1)
gold_g = np.stack([np.interp(tt[:, 0], [0, .35, .55, .75, 1], c) for c in ([255, 255, 214, 236, 255], [246, 214, 150, 176, 226], [190, 92, 36, 60, 140])], -1)[:, None, :]
la = np.asarray(lay, np.float32); rgb = la[..., :3]
sh_m = np.asarray(Image.fromarray((m_edge * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7)), np.float32) / 255; sh_m = np.roll(sh_m, 7, axis=0)
rgb *= (1 - sh_m[..., None] * 0.7)
rgb = rgb * (1 - m_edge[..., None]) + np.array([58, 26, 6], np.float32) * m_edge[..., None]
rgb = rgb * (1 - m_fill[..., None]) + gold_g * m_fill[..., None]
inner = np.asarray(Image.fromarray((m_fill * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)), np.float32) / 255
rim_t = np.clip(m_fill - inner, 0, 1); rgb = rgb + rim_t[..., None] * np.array([60, 50, 20], np.float32)
la[..., :3] = rgb; lay = Image.fromarray(np.clip(la, 0, 255).astype(np.uint8))

# 3. the inside goes into the frame: the rounded inside of the frame, without the crown, the old gold ornament under the title and the leaves (they stay)
M = Image.new("L", (W * SS, H * SS), 0); ImageDraw.Draw(M).rounded_rectangle([536 * SS, 146 * SS, 990 * SS, 762 * SS], radius=44 * SS, fill=255)
M = np.asarray(M.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255
keep = np.zeros((H, W), bool)
yy2, xx2 = np.mgrid[0:H, 0:W]
keep |= gold & (yy2 < 178) & (xx2 > 650) & (xx2 < 880)                                    # the crown
keep |= gold & (yy2 > 336) & (yy2 < 380) & (xx2 > 620) & (xx2 < 910)                      # the ornament under the title
hs = cv2.cvtColor(np.asarray(base), cv2.COLOR_RGB2HSV)
leafy = (hs[..., 0] >= 8) & (hs[..., 0] <= 28) & (hs[..., 1] > 100) & (hs[..., 2] > 80)    # saturated gold (the light streaks are not)
keep |= leafy & (yy2 > 704) & ((xx2 < 602) | (xx2 > 922))                                 # the leaves (below the old bats' handles)
keep = cv2.dilate(keep.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32)
keep = cv2.GaussianBlur(keep, (0, 0), 0.9)
al = (M * (1 - keep))[..., None]
out = np.asarray(base, np.float32) * (1 - al) + np.asarray(lay.convert("RGB"), np.float32) * al
img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
b = io.BytesIO(); img.save(b, "WEBP", quality=92, method=6); open(OUT, "wb").write(b.getvalue())
print("wrote", OUT, img.size, len(b.getvalue()), "bytes")
