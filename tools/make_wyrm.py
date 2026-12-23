#!/usr/bin/env python3
"""The owner (Dec 23) sent a video of the Fire cue with a golden dragon winding round it: "can you put the animated dragon of these two on the dragon cues", "your own animation stays".

    ffmpeg -i video.mp4 -vsync 0 frames/%03d.png        (the owner's video, 1280 x 720, 96 frames; it is not in the repository)
    python3 -I tools/make_wyrm.py frames art/wyrm.webp   -> the picture whose base64 is WYRM_ART in index.html (module CLV)

Cuts the dragon into the parts the game puts together again: the head (frame 51), two paws (1), the tail (49) and a piece of the body that repeats (61).
Layout, 512 x 256 (px), as wyrm() in index.html reads it:  tail 284 x 100 at 2,2;  body 3 x 70 px at 296 (4 px more on both sides), rows 2-102: spikes, the ridge at 34, the belly at 90;
head 170 x 152 at 2,103 (the neck's joint at 26,61, eye 103,80, mouth 150,118, jaw's hinge 84,92);  the hanging paw 72 x 118 at 180,104;  the raised paw 70 x 70 at 260,104."""
import os, sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
D, OUT = sys.argv[1], sys.argv[2]
fr = lambda n: np.asarray(Image.open(f"{D}/{n:03d}.png").convert("RGB")).astype(np.float32) / 255
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
SS = 4
def poly(shape, pts, blur=0.0):
    h, w = shape; im = Image.new("L", (w * SS, h * SS), 0); ImageDraw.Draw(im).polygon([((x + .5) * SS, (y + .5) * SS) for x, y in pts], fill=255); im = im.resize((w, h), Image.BOX)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(blur)) if blur else im).astype(np.float32) / 255
def shrink(m, r): return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(2 * r + 1)).filter(ImageFilter.GaussianBlur(1))).astype(np.float32) / 255
def cut(n, box, pts, lo=.17, hi=.42, core=3, bg=(.10, .09, .085)):   # the polygon is drawn a little outside; its rim is keyed by brightness (the video's background is almost black), the inside stays whole
    f = fr(n); x0, y0, x1, y1 = box; c = f[y0:y1, x0:x1]; m = poly(c.shape[:2], [(x - x0, y - y0) for x, y in pts], .5); key = ss(lo, hi, c.max(2)); a = m * np.maximum(key, shrink(m, core))
    bg = np.array(bg, np.float32); col = np.clip((c - (1 - a[..., None]) * bg) / np.maximum(a[..., None], .25), 0, 1); return np.dstack([col, a])
HEAD = [(758, 203), (753, 189), (753, 184), (762, 184), (770, 189), (767, 182), (762, 173), (768, 171), (775, 176), (780, 187), (788, 195), (794, 197), (795, 192), (792, 184), (787, 177), (793, 174), (799, 178), (805, 187), (812, 195), (814, 196), (812, 190), (807, 178), (812, 175), (819, 178), (824, 190), (831, 199), (840, 205), (841, 202), (847, 202), (849, 211), (853, 218), (864, 227), (874, 235), (880, 243), (881, 250), (889, 257), (897, 257), (906, 261), (910, 268), (912, 275), (910, 282), (904, 287), (893, 285), (881, 281), (875, 279),
        (880, 285), (887, 291), (890, 299), (888, 307), (881, 312), (872, 313), (865, 311), (858, 304), (851, 297), (843, 291), (833, 286), (820, 281), (806, 279), (798, 274), (788, 269), (780, 264), (775, 259), (782, 258), (788, 260), (784, 256), (776, 251), (768, 248), (758, 247)]
LEGA = [(606, 354), (601, 365), (595, 376), (594, 382), (598, 388), (606, 393), (612, 399), (616, 404), (616, 409), (609, 414), (602, 416), (590, 415), (583, 420), (582, 428), (585, 433), (584, 441), (589, 447), (595, 447), (598, 440), (597, 449), (603, 456), (610, 457), (611, 450), (609, 442), (615, 431), (616, 440), (622, 448), (631, 450), (631, 444), (627, 437), (626, 425), (626, 418), (631, 412), (643, 408), (645, 397), (640, 394), (635, 401), (631, 399), (626, 391), (622, 384), (620, 379), (628, 375), (632, 366), (628, 356), (616, 350)]
LEGB = [(641, 331), (655, 330), (666, 331), (668, 325), (665, 317), (660, 308), (659, 300), (663, 295), (670, 295), (673, 298), (677, 294), (683, 293), (690, 297), (692, 302), (699, 303), (703, 309), (702, 319), (697, 318), (694, 313), (690, 315), (685, 323), (682, 333), (679.5, 342), (678.5, 350), (673, 353), (665, 350), (657, 346), (651, 342.5), (647, 349), (643, 342)]
head = cut(51, (748, 166, 918, 318), HEAD); h, w = head.shape[:2]; xs = np.arange(w)[None, :] + 748; head[..., 3] *= ss(757, 774, xs)
lega = cut(1, (578, 344, 650, 462), LEGA); ys, xs = np.mgrid[344:462, 578:650]; lega[..., 3] *= ss(352, 363, ys + (xs - 615) * -.25)
legb = cut(1, (636, 288, 706, 358), LEGB, lo=.20, hi=.40); ys, xs = np.mgrid[288:358, 636:706]; legb[..., 3] *= ss(645, 656, xs)
def spline(P, step):   # evenly spaced points of a smooth line through P, with their directions
    P = np.array(P, np.float64); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); o = []
    for i in range(1, len(Q) - 2):
        t = np.linspace(0, 1, 60, endpoint=False)[:, None]; a, b, c, d = Q[i - 1:i + 3]; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    o = np.vstack(o + [P[-1:]]); L = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(o, axis=0).T))]); s = np.arange(0, L[-1], step); X = np.interp(s, L, o[:, 0]); Y = np.interp(s, L, o[:, 1]); T = np.stack([np.gradient(X), np.gradient(Y)], 1); T /= np.linalg.norm(T, axis=1, keepdims=True); return X, Y, T
def strip(n, P, up, dn, step=.5):   # the body along a line laid straight: rows from `up` px over the line to `dn` px under it
    f = fr(n); X, Y, T = spline(P, step); v = np.arange(-up, dn, step); gx = X[None, :] + (-T[None, :, 1]) * v[:, None]; gy = Y[None, :] + T[None, :, 0] * v[:, None]
    x0 = np.clip(gx.astype(int), 0, f.shape[1] - 2); y0 = np.clip(gy.astype(int), 0, f.shape[0] - 2); a = (gx - x0)[..., None]; b = (gy - y0)[..., None]; return (f[y0, x0] * (1 - a) + f[y0, x0 + 1] * a) * (1 - b) + (f[y0 + 1, x0] * (1 - a) + f[y0 + 1, x0 + 1] * a) * b, v
def level(a, ridge, belly, x0, x1, top=32, mid=56, bot=12):   # the ridge (where the spikes grow) and the belly get straight: rows top | mid | bot
    X = np.arange(x0, x1); r = np.interp(X, *zip(*ridge)); b = np.interp(X, *zip(*belly)); v = (np.arange(top + mid + bot) + .5 - top) / mid; y = r[None] + v[:, None] * (b - r)[None]
    y0 = np.clip(y.astype(int), 0, a.shape[0] - 2); t = np.clip(y - y0, 0, 1)[..., None]; return a[y0, X[None]] * (1 - t) + a[y0 + 1, X[None]] * t
def key(c, lo=.16, hi=.40, bg=(.10, .09, .085)): a = ss(lo, hi, c.max(2)); bg = np.array(bg, np.float32); return np.dstack([np.clip((c - (1 - a[..., None]) * bg) / np.maximum(a[..., None], .25), 0, 1), a])
def resize(a, w, h): p = a.copy(); p[..., :3] *= p[..., 3:]; p = np.dstack([np.asarray(Image.fromarray(p[..., i]).resize((w, h), Image.LANCZOS)) for i in range(4)]); p = np.clip(p, 0, 1); p[..., :3] = np.clip(p[..., :3] / np.maximum(p[..., 3:], .02), 0, 1); return p
def rich(a, k=.62):   # deeper gold: seen small on the green cloth the video's pale highlight looks grey
    l = (a[..., :3] * [.35, .5, .15]).sum(2); R = np.array([[0, 0, 0], [.30, .14, .02], [.70, .40, .08], [.98, .74, .24], [1, .94, .58]]); g = np.stack([np.interp(l, [0, .16, .42, .72, .97], R[:, i]) for i in range(3)], 2); o = a.copy(); o[..., :3] = a[..., :3] * (1 - k) + g * k; return o
def gold(a, k):   # the fire's red light on a paw becomes gold (k: where, 0..1)
    l = (a[..., :3] * [.35, .5, .15]).sum(2); R = np.array([[0, 0, 0], [.30, .15, .03], [.62, .38, .12], [.93, .72, .34], [1, .97, .74]]); g = np.stack([np.interp(l, [0, .16, .40, .70, .95], R[:, i]) for i in range(3)], 2); o = a.copy(); o[..., :3] = a[..., :3] * (1 - k[..., None]) + g * k[..., None]; return o
def sharp(a, k=.5): b = np.asarray(Image.fromarray((a[..., :3] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))) / 255.; o = a.copy(); o[..., :3] = np.clip(a[..., :3] + k * (a[..., :3] - b), 0, 1); return o
if __name__ == "__main__":
    body, _ = strip(61, [(676, 237.5), (700, 229), (720, 225.5), (738, 225), (756, 226.5), (774, 231), (792, 237), (808, 245)], 42, 30)
    tail, _ = strip(49, [(316, 273), (334, 268), (352, 265.5), (370, 265.5), (388, 268), (404, 274), (418, 282), (432, 292), (446, 304)], 42, 30)
    # the piece of body that repeats: three spikes long, its end flows into its beginning
    P, F = 102, 18; b = level(body, [(32, 51), (75, 47), (125, 45), (175, 46), (225, 53), (275, 59)], [(0, 142), (50, 134), (100, 128), (150, 127.5), (200, 128), (250, 130), (275, 130)], 122 - F, 122 + P)
    w = ss(0, 1, np.linspace(0, 1, F))[None, :, None]; c = b[:, F:].copy(); c[:, P - F:] = c[:, P - F:] * (1 - w) + b[:, :F] * w
    sh = c[32:88].mean((0, 2)); c *= (sh.mean() / np.convolve(np.concatenate([sh[-20:], sh, sh[:20]]), np.ones(41) / 41, "valid"))[None, :, None]; c = np.clip(c, 0, 1); a = key(c); v = (np.arange(100) + .5 - 32) / 56; a[..., 3] = np.maximum(a[..., 3], ((v > .02) & (v < .95))[:, None]); a[..., 3] *= ss(1.02, .96, v)[:, None]
    a = resize(a, 70, 100); a = np.concatenate([a, a, a], 1); n = a.shape[1]
    # small scales, as in the video's first pictures (there the body is seen from near)
    yy, xx = np.mgrid[0:100, 0:n]; vv = (yy + .5 - 32) / 56; ro = np.floor(vv * 9); px = 70 / 10.; fx = ((xx + (ro % 2) * px / 2) / px) % 1; fy = vv * 9 - ro; e = np.hypot((fx - .5) * 1.0, fy - .25); sc = ss(.36, .54, e) * ss(.02, .14, vv) * ss(.80, .62, vv); a[..., :3] *= 1 - (.62 * sc)[..., None] * np.array([.38, .55, .80], np.float32)
    yb = ss(.66, .72, vv) * ss(1., .94, vv); a[..., :3] *= 1 - (.45 * yb * (((xx / (70 / 8.)) % 1) > .78))[..., None] * np.array([.45, .6, .8], np.float32)   # the belly's plates
    t = level(tail, [(0, 56), (150, 55), (200, 53), (250, 56), (284, 59)], [(0, 110), (150, 107.5), (200, 111), (250, 116), (284, 118)], 0, 284); ta = key(t, .20, .42); yy, xx = np.mgrid[0:100, 0:284]
    vt = (yy + .5 - 32) / 56; ta[..., 3] = np.maximum(ta[..., 3], ((xx > 120) & (vt > .06) & (vt < .9))); lim = np.interp(xx, [0, 40, 80, 84, 130, 150, 284], [31, 29, 25, 12, 10, 2, 0]); ta[..., 3] *= (yy > lim) * ss(1.24, 1.14, vt)
    A = np.zeros((256, 512, 4), np.float32)
    def put(p, x, y): h, w = p.shape[:2]; A[y:y + h, x:x + w] = p
    ta = rich(ta); a = rich(a); w = ss(214, 280, xx)[..., None]; bb = a[:, np.arange(284) % 210]; ta = ta * (1 - w) + bb * w;   # the tail grows out of the body
    put(sharp(ta), 2, 2); put(np.concatenate([a[:, -4:], a, a[:, :4]], 1), 292, 2)
    put(sharp(rich(head, .5), .35), 2, 103); yy, xx = np.mgrid[0:lega.shape[0], 0:lega.shape[1]]; put(rich(gold(lega, ss(58, 30, yy)), .5), 180, 104); put(rich(legb, .5), 260, 104)
    Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8), "RGBA").save(OUT, quality=88, method=6, alpha_quality=92, exact=False)
    print("bytes", os.path.getsize(OUT))
