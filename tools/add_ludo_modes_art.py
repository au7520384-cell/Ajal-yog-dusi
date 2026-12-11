#!/usr/bin/env python3
"""The Ludo mode window from the owner's mockup (tools/art/ludo_modes_mockup.png, Dec 11: "1chini o'rniga 2 chisini qo'yasan shundog'icha" = "put the 2nd picture in place of the 1st, exactly as it is").

python3 tools/add_ludo_modes_art.py [mockup.png]

What is cut out of the 1536 x 1024 mockup (its pixels; the panel's gold frame runs 112..1432 x 248..886):
  ldpk_hdr   the emblem above the window: the two dice, the crown, the laurels, the red and blue pawns, "Ludo" in gold and the ribbon under it
             (GrabCut, holes filled; the ribbon's words "Botga qarshi · 4 o'yinchi" are painted out: the page writes them, in the player's language)
  ldpk_r1..6 the six mode rows (number badge, picture, arrow) with their words painted out (each scan line of the words' box is filled from the colours
             left and right of it, so the row's gloss stays); a rounded-rectangle mask. The page stretches the middle (CSS border-image), so a row can be wider
  ldpk_btn   the gold "Yopish" key with its two gold sprigs (the word painted out: the page writes it)
  ldpk_x     the round ✕ key (circle found by a Hough transform)
  ldpk_ctl / ldpk_cbl / ldpk_cbr   the gold blades on the frame's corners (top-right = the top-left mirrored: the mockup's ✕ hides it)
They go into index.html as Object.assign(IMG, {...}) + const LDPK_GEO (where each row's words start and its arrow begins) between /*LDPK_ART*/ ... /*LDPK_ART_END*/
(a second run replaces them). Needs Pillow, numpy, OpenCV and SciPy (/usr/bin/python3 has them)."""
import base64, io, json, os, re, sys
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRCP = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "tools", "art", "ludo_modes_mockup.png")
SRC = np.array(Image.open(SRCP).convert("RGB"))
assert SRC.shape[:2] == (1024, 1536), "the mockup is 1536 x 1024"
cv2.setRNGSeed(7)


def rrect_mask(w, h, box, rad, ss=4):   # a rounded rectangle, antialiased (supersampled)
    x0, y0, x1, y1 = [v * ss for v in box]; r = int(rad * ss)
    big = np.zeros((h * ss, w * ss), np.uint8)
    cv2.rectangle(big, (int(x0 + r), int(y0)), (int(x1 - r), int(y1)), 255, -1); cv2.rectangle(big, (int(x0), int(y0 + r)), (int(x1), int(y1 - r)), 255, -1)
    for cx, cy in ((x0 + r, y0 + r), (x1 - r, y0 + r), (x0 + r, y1 - r), (x1 - r, y1 - r)): cv2.circle(big, (int(cx), int(cy)), r, 255, -1)
    return cv2.resize(big, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def fill_rows(img, ys, xa, xb, k=5):   # paint out the words: every scan line between xa and xb = the straight blend of the colours just left of xa and right of xb
    for y in ys:
        a = np.median(img[y, xa - k:xa], 0); b = np.median(img[y, xb:xb + k], 0); t = np.linspace(0, 1, xb - xa)[:, None]
        img[y, xa:xb] = a * (1 - t) + b * t


def keep_big(a, frac):
    lab, n = ndi.label(a)
    if n <= 1: return a
    sz = ndi.sum(a, lab, range(1, n + 1)); return np.isin(lab, [i + 1 for i, s in enumerate(sz) if s >= max(sz) * frac])


def rgba(img, al): return Image.fromarray(np.dstack([np.clip(img, 0, 255).astype(np.uint8), np.clip(al * 255, 0, 255).astype(np.uint8)]))


OUT, GEO = {}, {"rows": []}

# ---- the six rows: the pill (measured on the mockup), the words' left edge (after the picture), the arrow (found as the gold in the row's right end)
ROWS = [(154, 764, 360, 480, 402), (780, 1388, 361, 480, 999), (154, 760, 498, 623, 401), (781, 1388, 497, 623, 1008), (154, 760, 642, 776, 402), (780, 1389, 642, 777, 1014)]
for k, (L, R, T, B, tx) in enumerate(ROWS, 1):
    im = SRC.astype(np.float32).copy()
    gold = (im[..., 0] > 170) & (im[..., 1] > 120) & (im[..., 2] < 120) & (im[..., 0] - im[..., 2] > 90)
    xr0 = R - int(0.16 * (R - L)); ys, xs = np.where(gold[T + 20:B - 20, xr0:R - 5]); ax0 = xs.min() + xr0
    ex0, ex1 = tx - 8, ax0 - 6
    fill_rows(im, range(T - 2, B + 3), ex0, ex1)
    X0, Y0, X1, Y1 = L - 2, T - 2, R + 3, B + 3; crop = im[Y0:Y1, X0:X1]; h, w = crop.shape[:2]
    al = rrect_mask(w, h, (2.3, 2.3, w - 2.3, h - 2.3), 0.45 * (B - T))
    OUT["ldpk_r%d" % k] = rgba(crop, al)
    GEO["rows"].append({"w": int(w), "h": int(h), "l": int(ex0 - X0), "r": int(w - (ex1 - X0))})

# ---- the emblem
x0, y0, x1, y1 = 400, 55, 1140, 352
img = SRC[y0:y1, x0:x1].copy(); h, w = img.shape[:2]
m = np.full((h, w), cv2.GC_PR_BGD, np.uint8); yy, xx = np.mgrid[0:h, 0:w]
el = ((xx - w / 2) / (w * 0.47)) ** 2 + ((yy - h * 0.52) / (h * 0.55)) ** 2 < 1
m[el] = cv2.GC_PR_FGD; hsv = cv2.cvtColor(img, cv2.COLOR_RGB2HSV); m[(hsv[..., 2] > 200) & el] = cv2.GC_FGD; m[230:290, 110:630] = cv2.GC_FGD
m[:6] = cv2.GC_BGD; m[:, :6] = cv2.GC_BGD; m[:, -6:] = cv2.GC_BGD
cv2.grabCut(cv2.cvtColor(img, cv2.COLOR_RGB2BGR), m, None, np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_MASK)
a = ndi.binary_fill_holes((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD)); a[228:290, 100:640] = True
al = cv2.GaussianBlur(a.astype(np.float32), (0, 0), 0.9)
for y in range(290, h): al[y] *= max(0, 1 - (y - 290) / 6)
im = img.astype(np.float32); fill_rows(im, range(233, 283), 151, 604)
OUT["ldpk_hdr"] = rgba(im, al)
GEO["hdr"] = {"w": w, "h": h, "frameY": 248 - y0, "rib": [116, 233, 622, 283]}   # frameY: where the frame's top line meets the emblem; rib: the ribbon's inside

# ---- the gold key
X0, Y0, X1, Y1 = 474, 792, 1066, 922
im = SRC[Y0:Y1, X0:X1].astype(np.float32).copy(); h, w = im.shape[:2]
fill_rows(im, range(h), 672 - X0, 862 - X0, 4)
pill = rrect_mask(w, h, (567 - X0, 797 - Y0, 973 - X0, 918 - Y0), (918 - 797) / 2)
H = cv2.cvtColor(np.clip(im, 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV)
g = (H[..., 0] >= 6) & (H[..., 0] <= 34) & (H[..., 1] > 70) & (H[..., 2] > 110); side = np.zeros((h, w), bool); side[:, :582 - X0] = True; side[:, 958 - X0:] = True
g = ndi.binary_closing(g & side, iterations=1); lab, n = ndi.label(g); g = np.isin(lab, [i + 1 for i, s in enumerate(ndi.sum(g, lab, range(1, n + 1))) if s > 40])
OUT["ldpk_btn"] = rgba(im, np.maximum(pill, cv2.GaussianBlur(g.astype(np.float32), (0, 0), 0.7)))
GEO["btn"] = {"w": w, "h": h, "pill": [567 - X0, 797 - Y0, 973 - X0, 918 - Y0]}

# ---- the ✕ key
reg = cv2.cvtColor(SRC[200:330, 1330:1460], cv2.COLOR_RGB2GRAY)
c = cv2.HoughCircles(reg, cv2.HOUGH_GRADIENT, 1, 50, param1=100, param2=30, minRadius=38, maxRadius=60)[0][0]
cx, cy, r = 1330 + c[0], 200 + c[1], c[2] + 0.8
X0, Y0 = int(cx - 52), int(cy - 52); im = SRC[Y0:Y0 + 104, X0:X0 + 104]
big = np.zeros((832, 832), np.uint8); cv2.circle(big, (int((cx - X0) * 8), int((cy - Y0) * 8)), int(r * 8), 255, -1)
OUT["ldpk_x"] = rgba(im, cv2.resize(big, (104, 104), interpolation=cv2.INTER_AREA) / 255.)
GEO["x"] = {"cx": round(float(cx) - 1432, 1), "cy": round(float(cy) - 248, 1), "s": 104}   # the centre, from the frame's top-right corner


# ---- the gold blades on the corners
def corner(box, top_n):
    x0, y0, x1, y1 = box; img = SRC[y0:y1, x0:x1].copy()
    H = cv2.cvtColor(img, cv2.COLOR_RGB2HSV).astype(int)
    strong = keep_big((H[..., 0] >= 8) & (H[..., 0] <= 32) & (H[..., 1] > 70) & (H[..., 2] > 185), 0.0)
    lab, n = ndi.label(strong); strong = np.isin(lab, [i + 1 for i, s in enumerate(ndi.sum(strong, lab, range(1, n + 1))) if s > 60])
    weak = (H[..., 0] >= 4) & (H[..., 0] <= 34) & (H[..., 1] > 60) & (H[..., 2] > 80); near = ndi.binary_dilation(strong, iterations=14)
    m = np.full(img.shape[:2], cv2.GC_BGD, np.uint8); m[near] = cv2.GC_PR_BGD; m[near & weak] = cv2.GC_PR_FGD; m[ndi.binary_erosion(strong, iterations=1)] = cv2.GC_FGD
    cv2.grabCut(cv2.cvtColor(img, cv2.COLOR_RGB2BGR), m, None, np.zeros((1, 65)), np.zeros((1, 65)), 10, cv2.GC_INIT_WITH_MASK)
    a = ndi.binary_fill_holes(ndi.binary_opening((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD), iterations=1))
    lab, n = ndi.label(a); sz = ndi.sum(a, lab, range(1, n + 1)); order = np.argsort(sz)[::-1][:top_n]; a = np.isin(lab, [i + 1 for i in order if sz[i] > 200])
    return rgba(img, cv2.GaussianBlur(a.astype(np.float32), (0, 0), 0.7))


OUT["ldpk_ctl"] = corner((88, 218, 262, 350), 2); OUT["ldpk_cbl"] = corner((84, 768, 262, 906), 1); OUT["ldpk_cbr"] = corner((1286, 768, 1464, 906), 1)
GEO["c"] = {"tl": [88 - 112, 218 - 248, 174, 132], "bl": [84 - 112, 768 - 886, 178, 138], "br": [1286 - 1432, 768 - 886, 178, 138]}   # x, y from their frame corner; w, h
GEO["frame"] = {"w": 1320, "h": 638}

ent = []
for k, im in OUT.items():
    b = io.BytesIO(); im.save(b, "WEBP", quality=90, method=6)
    ent.append('"%s": "data:image/webp;base64,%s"' % (k, base64.b64encode(b.getvalue()).decode())); print(k, im.size, len(b.getvalue()))
block = "/*LDPK_ART*/Object.assign(IMG, {%s}); const LDPK_GEO = %s;/*LDPK_ART_END*/" % (", ".join(ent), json.dumps(GEO, separators=(",", ":")))
if os.environ.get("LDPK_DRY"):
    d = os.environ["LDPK_DRY"]; os.makedirs(d, exist_ok=True)
    for k, im in OUT.items(): im.save(os.path.join(d, k + ".png"))
    print(json.dumps(GEO)); sys.exit(0)
p = os.path.join(ROOT, "index.html"); s = open(p, encoding="utf-8").read()
if "/*LDPK_ART*/" in s: s = re.sub(r"/\*LDPK_ART\*/.*?/\*LDPK_ART_END\*/", lambda m: block, s, flags=re.S)
else:
    i = s.index("\nconst IMG = {"); j = s.index("\n", i + 1)
    s = s[:j + 1] + block + "\n" + s[j + 1:]
open(p, "w", encoding="utf-8").write(s); print("index.html updated")
