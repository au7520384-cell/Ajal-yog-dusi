#!/usr/bin/env python3
"""The owner (Dec 23): "vipdagi kiyalarni yogʻonligini premyum kiyalarni yogʻonligida qil, juda ingichka bolib qolgan vipdegi kiyalar" = "make the cues of the VIP page as thick as the premium
cues, they have become far too thin".

    python3 tools/thick_vip_cues.py --out /tmp/vip     the new pictures, contact sheets (old / new) in /tmp/vip; nothing else is changed
    python3 tools/thick_vip_cues.py --apply            also writes them into index.html (VIP_ART, VIP_R) and their HD copies into web/hd
    SAME_ORIGIN=1 INLINE_UNDER=6000 NO_ZIP=1 python3 tools/build_web.py web      afterwards (CLAUDE.md)

The 82 VIP cues (VIP_ART: 6 sport / atom, 12 zodiac, 64 horror) are pictures 1160 px long too, but their body is 36 px at the butt, 26 px where the shaft begins and 18 px at the tip, inside a picture
60 px high (the rest is glow, flames, ornaments); Bronze ... Rainbow Opal (CUE_ART, the reference) are 36 px up to 45 % of the length, then 32 ... 19. And the shop stretches a picture by its
HEIGHT (cueArtHH: never thinner than 17 * wm): a reference picture is its body only, so it is drawn 1.5 times thicker there, a VIP picture (60 px) was not stretched at all.

1. The pictures: in every one the body (the tube with its bright rim; the glow round it is fainter) is found: a straight line for its upper and its lower edge, one pair for the butt, one for the shaft,
   fitted so that ornaments and flames hardly count. Every column is then stretched so that the body is as thick as the reference there and lies on the middle row (some were 3 px off it). What is outside
   the body (glow, flames, the parts of an ornament that stick out) is moved outwards with the body's edge and keeps its own size (OUT). Nothing moves along the cue: the length is the same.
   Made from the HD copies (2320 px), so the page's pictures lose nothing by it. All 82 get one height (VIP_R).
2. The drawing: c.artC = CUE_CORE tells cueArtHH() how high the body is, as for the other picture cues (tools/slim_cues.py), so the shop, the power bar and the lists stretch it like a premium cue.
Running it twice changes nothing (VIP_R in index.html says that the pictures are done)."""
import os, re, io, sys, json, base64, hashlib, argparse
from multiprocessing import Pool
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cue_slim as cs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX, HD = os.path.join(ROOT, "index.html"), os.path.join(ROOT, "web", "hd")
N = 1160
SOLID = 128                 # what the eye takes for the cue: the body and its bright rim (the glow round it is fainter); tools/test_cue_thick.js counts the same pixels
Q = 0.4                     # the shaft's outline: 40 % of its columns lie nearer to the axis. Ornaments and flames make the other columns wider, and with this the median of the 82 cues is the reference + 0 ... 9 %
JOINT = (0.285, 0.315)      # the butt ends / the shaft begins (share of the picture's length)
OUT = 1.0                   # how much what sticks out of the body is stretched

raw = lambda u: base64.b64decode(u.split(",", 1)[1])
uri = lambda b: "data:image/webp;base64," + base64.b64encode(b).decode()
h14 = lambda b: hashlib.sha1(b).hexdigest()[:14]


def load(s, name):
    i = s.find("\nconst " + name + " = "); j = s.find("\n", i + 1)
    if i < 0: raise SystemExit(f"no `const {name} =` in index.html")
    line = s[i + 1: j]; return json.loads(re.sub(r'([{,])([A-Za-z_]\w*):"data:', r'\1"\2":"data:', line[line.index("{"): line.rindex("}") + 1]))


def edges(a):
    """per column: first and last row of the opaque run through the axis (nan: none)"""
    H, W = a.shape; on = a >= SOLID; top = np.full(W, np.nan); bot = np.full(W, np.nan)
    for x in range(W):
        c = [y for y in range(H // 2 - 8, H // 2 + 14) if on[y, x]]
        if not c: continue
        y = c[len(c) // 2]; t = b = y
        while t > 0 and on[t - 1, x]: t -= 1
        while b < H - 1 and on[b + 1, x]: b += 1
        top[x], bot[x] = t, b + 1
    return top, bot


def line(x, y, q):
    """y = p + r x with the share q of the points below it (quantile regression, reweighted least squares)"""
    ok = ~np.isnan(y); x, y = x[ok], y[ok]; A = np.stack([np.ones_like(x), x], 1); w = np.ones_like(y)
    for _ in range(60):
        p = np.linalg.lstsq(A * w[:, None], y * w, rcond=None)[0]; r = y - A @ p
        w = np.sqrt(np.where(r > 0, q, 1 - q) / np.maximum(np.abs(r), 0.05))
    return p


def body(a):
    """the body's upper / lower edge for every column"""
    H, W = a.shape; t, b = edges(a); u = (np.arange(W) + 0.5) / W; s0, s1 = cs.span(a); lo, hi = np.empty(W), np.empty(W)
    for x0, x1, qt, qb in ((s0 + 0.015, JOINT[0], 0.5, 0.5), (JOINT[1], s1 - 0.03, Q, 1 - Q)):
        m = (u > x0) & (u < x1); pt, pb = line(u[m], t[m], qt), line(u[m], b[m], qb); sel = u < sum(JOINT) / 2 if x0 < 0.2 else u >= sum(JOINT) / 2
        lo[sel], hi[sel] = (pt[0] + pt[1] * u)[sel], (pb[0] + pb[1] * u)[sel]
    k = 0.006 * W; return cs.gsmooth(lo, k), cs.gsmooth(hi, k), s0, s1


def tidy(o, R, u, f):
    """two flaws of the old pictures that would show more on a thicker cue (premultiplied picture, body on the middle row): short black dashes in the glow along the butt, and a bright upright line
    just behind the tip. The glow runs along the cue, so a median along it takes the dashes out; the line gets the colour of the darkest column between it and the tip. The body itself is not touched"""
    from scipy.ndimage import median_filter
    H, W = o.shape[:2]; x1 = int(np.searchsorted(u, 0.27)); d = np.abs(np.arange(H)[:, None] + 0.5 - H / 2)
    m = median_filter(o[:, :x1 + 60], size=(1, int(40 * f) + 1, 1), mode="nearest")[:, :x1]; x0 = int(0.03 * W)
    w = np.clip((d - R[None, :x1] - 0.5) / 1.0, 0, 1) * np.clip((np.arange(x1) - x0) / 20, 0, 1) * np.clip((x1 - np.arange(x1)) / 20, 0, 1); o[:, :x1] += (np.maximum(m, 0) - o[:, :x1]) * w[..., None]
    e = int(np.where((o[..., 3] >= 128).any(0))[0].max()); al = o[..., 3:4]; q = e - 10 + int(np.argmin(o[:, e - 10:e - 3, :3].sum((0, 2))))
    c = o[:, q:q + 1, :3] / np.maximum(al[:, q:q + 1], 1); o[:, q:, :3] = c * al[:, q:]
    return o


def thicken(im, ref, H2):
    """an HD picture (W x H RGBA) with its body as thick as ref(u) (px per 1160) on the middle row of a picture H2 px high"""
    import cv2
    a = np.asarray(im).astype(np.float32); H, W = a.shape[:2]; f = W / N
    lo, hi, s0, s1 = body(a[..., 3]); u = np.clip(((np.arange(W) + 0.5) / W - s0) / (s1 - s0), 0, 1)
    R = np.interp(u, np.linspace(0, 1, len(ref)), ref) * f / 2; mid, half = (lo + hi) / 2, (hi - lo) / 2; k = R / half
    y = np.arange(H2)[:, None] + 0.5 - H2 / 2; d = np.abs(y)
    src = np.where(d <= R, d / k, half + (d - R) / OUT) * np.sign(y) + mid - 0.5
    pre = a.copy(); pre[..., :3] *= a[..., 3:4] / 255
    pre = cv2.copyMakeBorder(pre, 4, 4, 0, 0, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))
    mx = np.tile(np.arange(W, dtype=np.float32), (H2, 1)); o = cv2.remap(pre, mx, (src + 4).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    o = tidy(o, R, u, f)
    al = np.clip(o[..., 3:4], 0, 255); o[..., :3] = np.where(al > 0.5, o[..., :3] * 255 / np.maximum(al, 0.5), 0); o[..., 3:4] = al
    return cs.to_img(o), k


def job(im, ref):
    lo, hi, _, _ = body(np.asarray(im)[..., 3].astype(np.float32)); return thicken(im, ref, 240)[0], (hi - lo) / 2


def pack(i): one = half_size(i); return one, cs.webp(one, 86, 95), cs.webp(i, 82, 95)


def half_size(im):
    a = np.asarray(im).astype(np.float64); al = a[..., 3:4] / 255; p = np.concatenate([a[..., :3] * al, al], 2); H, W = p.shape[:2]
    p = p.reshape(H // 2, 2, W // 2, 2, 4).mean((1, 3)); al = p[..., 3:4]
    return cs.to_img(np.concatenate([np.where(al > 1e-3, p[..., :3] / np.maximum(al, 1e-3), 0), al * 255], 2))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--out", default=""); ap.add_argument("--apply", action="store_true"); ap.add_argument("--only", default=""); o = ap.parse_args()
    s = open(INDEX, encoding="utf-8").read(); art = load(s, "VIP_ART")
    ref = cs.set_profile([np.asarray(cs.decode(v))[..., 3] for v in load(s, "CUE_ART").values()])
    ref = cs.gsmooth(ref, 6)
    ims, th = {}, []
    for c, v in art.items():
        if o.only and not re.search(o.only, c): continue
        p = os.path.join(HD, h14(raw(v)) + ".webp")
        if not os.path.exists(p): raise SystemExit(f"{c}: no HD copy {p}")
        ims[c] = Image.open(p).convert("RGBA")
    if re.search(r"\bVIP_R = \d+ / 1160;", s): print("the VIP pictures are as thick as the premium cues already (VIP_R): nothing to do"); return
    big = {}
    with Pool(4) as pool:
        for c, (n, t) in zip(ims, pool.starmap(job, [(im, ref) for im in ims.values()])): big[c] = n; th.append(t)
    med = np.median(th, axis=0); print("body before (px per 1160) at 5/20/35/50/70/90 %:", *("%.1f" % med[int(u * 2320)] for u in (.05, .2, .35, .5, .7, .9)), "| wanted", *("%.1f" % ref[int(u * 1160)] for u in (.05, .2, .35, .5, .7, .9)))
    reach = {c: int(max(120 - np.where((np.asarray(i)[..., 3] > 8).any(1))[0].min(), np.where((np.asarray(i)[..., 3] > 8).any(1))[0].max() - 119)) for c, i in big.items()}
    h = (max(reach.values()) + 3) // 2; H1 = 2 * h; print("height", H1, "farthest", sorted(reach.items(), key=lambda q: -q[1])[:5])
    hd = {c: i.crop((0, 120 - H1, 2320, 120 + H1)) for c, i in big.items()}
    with Pool(4) as pool: got = dict(zip(hd, pool.map(pack, hd.values())))
    one, b1, b2 = ({c: g[i] for c, g in got.items()} for i in range(3))
    print("bytes: pictures", sum(map(len, b1.values())), "(were", sum(len(raw(art[c])) for c in b1), ") HD", sum(map(len, b2.values())), "(were", sum(os.path.getsize(os.path.join(HD, h14(raw(art[c])) + ".webp")) for c in b2), ")")
    if o.out:
        os.makedirs(o.out, exist_ok=True)
        ks = list(one)
        for n in range(0, len(ks), 14):
            q = ks[n: n + 14]; sh = Image.new("RGBA", (1160, len(q) * (H1 + 68)), (40, 44, 60, 255))
            for i, c in enumerate(q): sh.alpha_composite(cs.decode(art[c]), (0, i * (H1 + 68) + 2)); sh.alpha_composite(one[c], (0, i * (H1 + 68) + 64))
            sh.convert("RGB").save(os.path.join(o.out, f"sheet{n // 14}.png"))
    if not o.apply: print("(not written: --apply writes index.html and web/hd)"); return
    new = "const VIP_ART = {" + ",".join(f'{c}:"{uri(b1[c])}"' for c in art) + "};"
    s, n = re.subn(r"^const VIP_ART = \{.*\};$", lambda m: new, s, count=1, flags=re.M)
    old = "VIP_CUES.forEach(c => { if (VIP_ART[c.id]) { c.art = VIP_ART[c.id]; bgCue(c); } });"
    if n != 1 or s.count(old) != 1: raise SystemExit("VIP_ART / its forEach line not found in index.html")
    s = s.replace(old, "// Dec 23: their body is as thick as Bronze ... Rainbow Opal's (tools/thick_vip_cues.py), all to one height (VIP_R); CUE_CORE: see cueArtHH()\n"
                       f"const VIP_R = {H1} / 1160;\nVIP_CUES.forEach(c => {{ if (VIP_ART[c.id]) {{ c.art = VIP_ART[c.id]; c.artR = VIP_R; c.artC = CUE_CORE; bgCue(c); }} }});")
    open(INDEX, "w", encoding="utf-8").write(s)
    keep = set()
    for c in art: open(os.path.join(HD, h14(b1[c]) + ".webp"), "wb").write(b2[c]); keep.add(h14(b1[c]))
    gone = {h14(raw(v)) for v in art.values()} - keep
    for q in gone: os.remove(os.path.join(HD, q + ".webp"))
    print(f"index.html written (VIP_R = {H1} / 1160); web/hd: {len(keep)} new copies, {len(gone)} old ones deleted")


if __name__ == "__main__":
    main()
