# Builds IMG.homeExtD of index.html: the sharp picture above the home scene on a computer (html.desk), in place of the
# blurred strip (the owner, Dec 20: "the marked places are blurry, make them sharp ... all of this for the computer").
#   python3 tools/make_home_ext_desk.py <outpaint.png> <homeBg.png> <out.png>   (then cwebp/PIL to webp q85, alpha)
# <outpaint.png>: the home art (IMG.homeBg, 3200x1212) extended upward by Higgsfield's outpaint (2752x1536, Dec 20, 2 credits, the
# owner's yes); <homeBg.png>: IMG.homeBg itself. The model re-draws the whole picture, so only its new top is used, joined to the
# original along its least visible seam; in the middle (the skyline) its towers are laid BEHIND the original's buildings.
# The output's row Y (422) is the art's row 0: in design px top = -Y/W*1866 = -286.14, height = H/W*1866 = 428.53 (index.html #hExtD).
import sys, numpy as np
from PIL import Image, ImageFilter
outp, orig, dst = sys.argv[1], sys.argv[2], sys.argv[3]
O = Image.open(outp).convert("RGB"); W = O.width
A = Image.open(orig).convert("RGB").resize((W, round(1212 * W / 3200)), Image.LANCZOS)
On = np.asarray(O).astype(np.float32); An = np.asarray(A).astype(np.float32)
# 1) refine the vertical offset at full resolution (top band of the original vs the result)
best = None
for y0 in range(416, 433):
    d = np.abs(On[y0:y0 + 120] - An[:120]).mean()
    if best is None or d < best[0]: best = (d, y0)
Y = best[1]; print("offset", Y, "diff", round(float(best[0]), 2))
# 2) remove the painted mail key the model drew at the top left (clone the palms right of it, feathered)
x0, y0, x1, y1 = 160, 14, 296, 142
src = On[y0:y1, x1:x1 + (x1 - x0)].copy()
m = np.zeros((y1 - y0, x1 - x0), np.float32); f = 14
for yy in range(y1 - y0):
    for xx in range(x1 - x0):
        m[yy, xx] = min(1, (yy + 1) / f, (y1 - y0 - yy) / f, (xx + 1) / f, (x1 - x0 - xx) / f)
On[y0:y1, x0:x1] = On[y0:y1, x0:x1] * (1 - m[..., None]) + src * m[..., None]
# 3) the least visible seam (image quilting): a path through the band where the result and the original agree
R = 70
E = np.abs(On[Y:Y + R] - An[:R]).sum(axis=2)
k = np.ones(5) / 5; E = np.apply_along_axis(lambda v: np.convolve(v, k, "same"), 1, E); E = np.apply_along_axis(lambda v: np.convolve(v, k, "same"), 0, E)   # (a 5x5 box blur)
E = E + np.linspace(0, 6, R)[:, None]   # (a small pull upward: the less of the re-drawn band, the better)
C = E.copy(); B = np.zeros(E.shape, np.int8)
for c in range(1, W):
    prev = C[:, c - 1]; up = np.r_[np.inf, prev[:-1]]; dn = np.r_[prev[1:], np.inf]
    st = np.stack([up, prev, dn]); k = st.argmin(0); C[:, c] += st.min(0); B[:, c] = k - 1
cut = np.zeros(W, int); r = int(C[:, -1].argmin())
for c in range(W - 1, -1, -1):
    cut[c] = r; r = max(0, min(R - 1, r + (B[r, c] if c else 0)))
print("cut rows", int(cut.min()), int(cut.max()), "mean err along it", round(float(E[cut, np.arange(W)].mean()), 1))
# 3b) the skyline (behind-the-buildings): in the middle the result's towers would stand cut off at the seam where the
#     original shows sky, so there the result is laid BEHIND the original's buildings: it shows only through the original's
#     sky (the sky joined to the top edge), down to the buildings' tops; the original's buildings stay in front, untouched
import cv2
def grad(img):
    L = img.mean(2); return cv2.GaussianBlur(np.hypot(cv2.Sobel(L, cv2.CV_32F, 1, 0), cv2.Sobel(L, cv2.CV_32F, 0, 1)), (0, 0), 2)
R2 = 210; ZX0, ZX1, RAMP = 520, 1700, 40
gA = grad(An[:R2])
cand = gA < 10
skyc = np.zeros((R2, 3), np.float32)
for r in range(R2):
    m = cand[r, ZX0:ZX1]
    skyc[r] = np.median(An[r, ZX0:ZX1][m], 0) if m.sum() > 20 else skyc[r - 1]
for ch in range(3): skyc[:, ch] = np.convolve(np.pad(skyc[:, ch], 7, mode="edge"), np.ones(15) / 15, "valid")
dist = np.abs(An[:R2] - skyc[:, None, :]).sum(2)
sky = ((gA < 18) & (dist < 60)).astype(np.uint8)
sky = cv2.morphologyEx(sky, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
n, lab = cv2.connectedComponents(sky, connectivity=4)
top = set(np.unique(lab[0][sky[0] > 0]).tolist()) - {0}
conn = np.isin(lab, list(top)).astype(np.float32)
conn = cv2.erode(conn, np.ones((3, 3), np.uint8))          # (keep a pixel off the buildings' edges)
az = cv2.GaussianBlur(conn, (0, 0), 1.0)
for r in range(10): az[r] = np.maximum(az[r], 1 - (r + 1) / 11)   # (a short fade where a building crosses the top edge)
# 4) RGBA: the result above the original's top edge; below it the seam (sides) or the sky-only layer (middle)
H = Y + R2; a = np.zeros((H, W), np.float32); a[:Y] = 1
F = 6
for c in range(W):
    k = Y + cut[c]
    a[Y:k, c] = 1
    for i in range(F):
        if k + i < H: a[k + i, c] = 1 - (i + 1) / (F + 1)
wz = np.clip(np.minimum(np.arange(W) - (ZX0 - RAMP), (ZX1 + RAMP) - np.arange(W)) / (2 * RAMP), 0, 1)
a[Y:] = a[Y:] * (1 - wz) + az * wz
print("zone sky px", int(conn[:, ZX0:ZX1].sum()))
rgba = np.dstack([On[:H], a[..., None] * 255]).clip(0, 255).astype(np.uint8)
Image.fromarray(rgba, "RGBA").save(dst)
print("size", W, H, "Y", Y, "design top", round(Y / W * 1866, 2), "design height", round(H / W * 1866, 2))
