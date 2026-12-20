#!/usr/bin/env python3
"""The owner's picture of the 10 animated cues of the shop's Horror page (Dec 20, art/anim_cues_dec20.png, "Royal Billiard 8 - Premium Cues Collection", 1672 x 941):
the owner (Dec 20 (2)): "Nega bu kiyalarga animatsiyali qilmading esgiga qilib qoyibsanu" = the cues of the game must be THESE cues (his picture), animated, not cues drawn by code.

Every card of the sheet shows a cue (butt on the left, tip on the right, tilted by about 2 px) on a dark background with lightning, sparks and smoke right against it.
The cue itself is cut out with a transparent background, like the 13 cues of the Premium page (tools/make_prem_cues.py, same method):
  the axis runs from the butt cap to the end of the tip (GEOM, measured on the sheet), the body's half-thickness follows the sheet's common profile (PROF, the 10 cues are one design),
  and OpenCV GrabCut decides the outline inside a band around it (the core of the body is sure foreground, everything farther than the band is sure background); the middle ornament
  (the gem, the snowflake, the crown) gets a wider band (ORN). The mask is the piece connected to the body, holes filled, its edge feathered.
  The cue is upscaled 4x with Real-ESRGAN (tools/hd/esrgan.py), rotated level and scaled to 1160 px like every cue picture of the game, then squeezed to the thickness of
  Bronze ... Rainbow Opal (tools/cue_slim.py, as tools/slim_cues.py does for the other sets) and all 10 get one height.
What moves (the lightning, frost, flames, sparks ... of each cue) is drawn by the page on top of the picture (index.html, drawAuraCue / auMove): a picture cannot move.

    /usr/bin/python3 tools/make_anim_cues.py                 -> writes the pictures + a contact sheet to --out (default /tmp/animcues)
    /usr/bin/python3 tools/make_anim_cues.py --apply         -> also writes CUE_ART5 and CUE5_R into index.html
(Needs numpy, Pillow, opencv and onnxruntime; the ESRGAN weights are downloaded once by tools/hd/esrgan.py.)"""
import os, io, re, sys, json, base64, argparse
import numpy as np, cv2
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools", "hd")); sys.path.insert(0, os.path.join(ROOT, "tools"))
import cue_slim as cs
SHEET = os.path.join(ROOT, "art", "anim_cues_dec20.png")
OUT_LEN = 1160          # the length of every cue picture of the game
MARGIN = 3              # empty columns at both ends (the cue spans x = 3 .. 1156)
# the cards, in the order of the game's ids an_0 .. an_9 (index.html: Тьма Короля, Ледяной Вихрь, Изумрудная Сила, Золотой Гладиатор, Королевский Стиль = the left column,
# Небесный Бриллиант, Дракон Пламени, Волшебная Волна, Розовая Мечта, Пылающий Феникс = the right column): the cue's butt end xb, tip end xt (sheet x), the axis' y at the butt / at the tip
# (measured: the butt cap and the tip from the strongest vertical edges on the axis, the axis from the grip's two strongest horizontal edges and the tip's)
GEOM = {"an_0": (52, 707, 261.0, 259.0), "an_1": (52, 707, 392.0, 390.0), "an_2": (52, 707, 521.0, 519.0), "an_3": (52, 707, 649.5, 647.5), "an_4": (52, 707, 774.5, 772.5),
        "an_5": (876, 1530, 261.5, 259.0), "an_6": (876, 1530, 392.0, 390.0), "an_7": (876, 1530, 521.5, 519.0), "an_8": (876, 1530, 650.0, 647.0), "an_9": (876, 1530, 774.0, 770.5)}
# the body's half-thickness along the cue (u = 0 butt .. 1 tip): 34 px at the grip, 15 at the tip
PROF = [(0, 16), (0.03, 17), (0.3, 16), (0.5, 15), (0.66, 13), (0.8, 10), (0.9, 8.5), (1, 7.5)]
BAND = (4, 2)           # how far beyond the profile GrabCut may still find the cue: on the butt half / on the shaft (the lightning and sparks hang there)
ORN = (0.47, 0.64, 9)   # the middle ornament (the gem, the snowflake, the lion's crown ...): u from, u to, extra reach in px


def hprof(u):
    return np.interp(u, [a for a, _ in PROF], [b for _, b in PROF])


def region(cid):
    """the part of the sheet around a cue (sheet coordinates of its top-left corner, and the crop)"""
    xb, xt, ab, at = GEOM[cid]
    x0, x1 = xb - 14, xt + 14; y0, y1 = int(min(ab, at)) - 40, int(max(ab, at)) + 41
    return x0, y0, x1, y1


def cue_mask(c, cid, x0, y0):
    """0/1 mask (region coordinates) of the cue: GrabCut inside a band around the body"""
    H, W = c.shape[:2]; xb, xt, ab, at = GEOM[cid]; xb -= x0; xt -= x0; ab -= y0; at -= y0
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    u = (xx - xb) / (xt - xb); ay = ab + (at - ab) * u; dy = np.abs(yy - ay); h = hprof(np.clip(u, 0, 1))
    near = (u >= -3 / (xt - xb)) & (u <= 1 + 2 / (xt - xb))
    extra = np.where((u >= ORN[0]) & (u <= ORN[1]), ORN[2], 0)
    m = np.full((H, W), cv2.GC_BGD, np.uint8)
    band = np.where(u < 0.45, BAND[0], BAND[1])
    m[near & (dy < h + band + extra)] = cv2.GC_PR_BGD
    m[near & (dy < h)] = cv2.GC_PR_FGD
    m[(dy < h * 0.6) & (u > 0.01) & (u < 0.99)] = cv2.GC_FGD
    bgd = np.zeros((1, 65), np.float64); fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(cv2.cvtColor(c, cv2.COLOR_RGB2BGR), m, None, bgd, fgd, 6, cv2.GC_INIT_WITH_MASK)
    fg = ((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD)).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))     # cut sparks hanging on 1 px bridges
    n, lab = cv2.connectedComponents(fg, connectivity=8)
    core = lab[int(round(ab + (at - ab) * 0.3)), int(xb + 0.3 * (xt - xb))]
    fg = (lab == core).astype(np.uint8)
    inv = 1 - fg; n, lab = cv2.connectedComponents(inv, connectivity=4)                                   # fill holes
    outside = set(lab[0, :]) | set(lab[-1, :]) | set(lab[:, 0]) | set(lab[:, -1])
    fg[np.isin(lab, [l for l in range(1, n) if l not in outside]) & (inv == 1)] = 1
    return fg


def cut_cue(up, c, cid, fg, x0, y0):
    """the cue picture: 4x upscale (ESRGAN), rotated so that the axis is level, scaled to OUT_LEN, transparent outside the mask; returns (RGBA float, axis row, x offset)"""
    H, W = c.shape[:2]; xb, xt, ab, at = GEOM[cid]; xb -= x0; xt -= x0; ab -= y0; at -= y0
    ys, xs = np.where(fg > 0); pad = 6
    bx0, bx1, by0, by1 = max(0, xs.min() - pad), min(W, xs.max() + pad + 1), max(0, ys.min() - pad), min(H, ys.max() + pad + 1)
    big = np.asarray(up.run(Image.fromarray(c[by0:by1, bx0:bx1]))).astype(np.float32)
    S = 4
    a = cv2.GaussianBlur(fg[by0:by1, bx0:bx1].astype(np.float32), (0, 0), 0.6)
    a = cv2.resize(a, (big.shape[1], big.shape[0]), interpolation=cv2.INTER_CUBIC)
    a = np.clip(cv2.GaussianBlur(a, (0, 0), 1.2), 0, 1)
    rgba = np.dstack([big, a * 255]).astype(np.float32)
    pb = (float((xb - bx0) * S), float((ab - by0) * S)); pt = (float((xt - bx0) * S), float((at - by0) * S))
    ang = float(np.degrees(np.arctan2(pt[1] - pb[1], pt[0] - pb[0]))); L = np.hypot(pt[0] - pb[0], pt[1] - pb[1])
    M = cv2.getRotationMatrix2D(pb, ang, 1.0)
    rot = cv2.warpAffine(rgba, M, (rgba.shape[1], rgba.shape[0]), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    sc = (OUT_LEN - 2 * MARGIN) / L
    out = cv2.resize(rot, None, fx=sc, fy=sc, interpolation=cv2.INTER_AREA)
    return out, pb[1] * sc, int(round((pb[0] - MARGIN / sc) * sc))


def level(out, cy, ox, reach):
    """crop the scaled picture to OUT_LEN x (2 * reach) around the axis (the axis between the two middle rows)"""
    Hh = 2 * reach; pic = np.zeros((Hh, OUT_LEN, 4), np.float32); y0 = int(round(cy)) - reach
    for yy in range(Hh):
        sy = y0 + yy
        if 0 <= sy < out.shape[0]:
            xs0 = max(0, ox); xs1 = min(out.shape[1], ox + OUT_LEN)
            if xs1 > xs0: pic[yy, xs0 - ox: xs1 - ox] = out[sy, xs0:xs1]
    pic[..., 3] = np.where(pic[..., 3] < 6, 0, pic[..., 3])
    return pic


def load_const(s, name):
    i = s.find("\nconst " + name + " = "); j = s.find("\n", i + 1)
    line = s[i + 1: j]; return json.loads(line[line.index("{"): line.rindex("}") + 1])


def build(out_dir):
    from esrgan import Upscaler
    up = Upscaler()
    sheet = np.asarray(Image.open(SHEET).convert("RGB"))
    raw = {}
    for cid in GEOM:
        x0, y0, x1, y1 = region(cid); c = np.ascontiguousarray(sheet[y0:y1, x0:x1])
        fg = cue_mask(c, cid, x0, y0)
        out, cy, ox = cut_cue(up, c, cid, fg, x0, y0)
        ys = np.where(out[..., 3].max(axis=1) > 20)[0]
        raw[cid] = (out, cy, ox, int(np.ceil(max(cy - ys.min(), ys.max() + 1 - cy))) + 2)
        print(cid, "cut", flush=True)
    R = max(r for *_, r in raw.values())
    pics = {cid: cs.to_img(level(out, cy, ox, R)) for cid, (out, cy, ox, _) in raw.items()}
    # as thick as Bronze ... Rainbow Opal (the reference set CUE_ART of index.html), one height for all 10
    s = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    ref = cs.set_profile([np.asarray(cs.decode(v))[..., 3] for v in load_const(s, "CUE_ART").values()])
    body = cs.set_profile([np.asarray(p)[..., 3] for p in pics.values()])
    k = cs.factors(body, ref)
    print("body at u=.1/.5/.7/.9: %.1f %.1f %.1f %.1f px, reference %.1f %.1f %.1f %.1f, k %.2f %.2f %.2f %.2f" % (body[116], body[580], body[812], body[1044], ref[116], ref[580], ref[812], ref[1044], k[116], k[580], k[812], k[1044]))
    spans = {c: cs.span(np.asarray(p)[..., 3]) for c, p in pics.items()}
    Hh = max(cs.need_h(p, k, *spans[c]) for c, p in pics.items()); Hh += Hh % 2
    slim = {c: cs.to_img(cs.slim(p, k, *spans[c], out_h=Hh)) for c, p in pics.items()}
    if out_dir:
        for c, p in slim.items(): p.save(os.path.join(out_dir, c + ".png"))
        W = 1160; sh = Image.new("RGBA", (W, (Hh + 8) * len(slim)), (40, 44, 60, 255))
        for i, p in enumerate(slim.values()): sh.alpha_composite(p, (0, i * (Hh + 8) + 4))
        sh.convert("RGB").save(os.path.join(out_dir, "contact_cues.png"))
    return slim, Hh


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--out", default="/tmp/animcues"); ap.add_argument("--apply", action="store_true")
    o = ap.parse_args(); os.makedirs(o.out, exist_ok=True)
    pics, Hh = build(o.out)
    b = {c: cs.webp(p, 86, 95) for c, p in pics.items()}
    for c in b: print(c, "%.1f KB" % (len(b[c]) / 1024))
    print("pictures 1160 x %d, total %.2f MB" % (Hh, sum(map(len, b.values())) / 1048576))
    if o.apply:
        p = os.path.join(ROOT, "index.html"); s = open(p, encoding="utf-8").read()
        line = "const CUE_ART5 = " + json.dumps({c: "data:image/webp;base64," + base64.b64encode(v).decode() for c, v in b.items()}, separators=(",", ":")) + ";"
        s, n = re.subn(r"^const CUE_ART5 = \{.*\};$", lambda m: line, s, count=1, flags=re.M)
        if n != 1: raise SystemExit("no `const CUE_ART5 = {...};` line in index.html yet: add it first")
        s, n = re.subn(r"\bCUE5_R = \d+ / 1160;", f"CUE5_R = {Hh} / 1160;", s)
        if n != 1: raise SystemExit("no `CUE5_R = ... / 1160;` in index.html")
        open(p, "w", encoding="utf-8").write(s); print("index.html updated")
