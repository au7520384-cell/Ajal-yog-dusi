#!/usr/bin/env python3
"""The owner's two sheets of the 13 premium cues of the Premium page (Dec 17: "put picture 1 in place of picture 2, picture 3 in place of picture 4"):
(Dec 17 (5): after this, run `python3 tools/slim_cues.py --apply`: it slims these pictures to the thickness of Bronze ... Rainbow Opal, the owner: the cues were "too thick".)
art/prem_cues_dec17_a.png (Fire, Dragon, Galaxy, Legend, Sapphire, Leopard, Dot) and art/prem_cues_dec17_b.png (Forest, Silver Fox, Viking, Sphinx, Comet, Pulsar).
They are shop cards (name, crown, "Premium" badge, the cue on a dark background with flames / nebulas / a dragon ...). Two pictures are made from every card:

  * the CUE itself, cut out with a transparent background (CUE_ART4): drawn in the game, the "View" window, the profile, the pass ... (drawCueStick),
    butt on the left, tip on the right, 1160 px long like the other cue pictures, the axis in the middle. The ornaments that stick out of the body (the dragon's head,
    the wolf, the pharaoh, the orbs, the medallions) are kept: their height sets the picture's height (the same for all 13).
  * the CARD ART (PCARD_ART): the left part of the card (the cue with its background) with the name, the crown and the badge painted out (cv2.inpaint): the shop card
    shows it behind the name and the "Premium" badge that the page writes in the player's language (no text inside a picture: it would not be translated).
  + the gold crown of the sheet (PCARD_CROWN), used by the card's title and badge.

How the cue is cut out (the backgrounds are flames, nebulas and smoke right against the cue, so a plain threshold or a saliency network fails):
  the axis runs from the butt cap to the white ferrule of the tip (measured per card, GEOM), the body's half-thickness follows the sheet's common profile (PROF, the 13 cues are one
  design), and OpenCV GrabCut decides the outline inside a band around it: the core of the body is sure foreground, everything farther than the band is sure background.
  Where a cue has an ornament the band is wider (ORN). The mask is the piece connected to the body, holes filled, its edge feathered.
  The cue is upscaled 4x with Real-ESRGAN (tools/hd/esrgan.py) before it is rotated and scaled to 1160 px, so it stays sharp.

    /usr/bin/python3 tools/make_prem_cues.py                 -> writes the pictures + contact sheets to --out (default /tmp/premcues)
    /usr/bin/python3 tools/make_prem_cues.py --apply         -> also writes CUE_ART4 / PCARD_ART / PCARD_CROWN into index.html (replacing older ones)
(Needs numpy, Pillow, opencv and onnxruntime; the ESRGAN weights are downloaded once by tools/hd/esrgan.py.)"""
import os, io, re, sys, json, base64, argparse
import numpy as np, cv2
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools", "hd"))
SHEETS = {"a": os.path.join(ROOT, "art", "prem_cues_dec17_a.png"), "b": os.path.join(ROOT, "art", "prem_cues_dec17_b.png")}
OUT_LEN = 1160          # the length of every cue picture of the game
MARGIN = 3              # empty columns at both ends (like the other cue pictures: the cue spans x = 3 .. 1156)

# card: id, sheet, card rows (y0, y1) in the sheet. The art region of a card is x = 14 .. XR[sheet] (the stat bars start right after it).
CARDS = [("olov", "a", 10, 160), ("ajdar", "a", 172, 319), ("galaktika", "a", 335, 477), ("afsona", "a", 492, 636), ("s4", "a", 650, 790), ("s9", "a", 805, 943), ("s14", "a", 958, 1094),
         ("s19", "b", 12, 164), ("s24", "b", 180, 328), ("s29", "b", 345, 495), ("s34", "b", 512, 662), ("s39", "b", 678, 829), ("s44", "b", 845, 1000)]
X0 = 14
XR = {"a": 882, "b": 942}
# the cue of each card, in card coordinates (x from X0, y from the card's y0): butt end xb, tip end xt, the axis' y at the butt / at the tip
# (measured: the butt from the two strongest horizontal edges of the grip, the tip from the white ferrule; then fitted to the body's edges)
GEOM = {"olov": (18, 846, 100.5, 98.0), "ajdar": (20, 845, 99.0, 93.5), "galaktika": (21, 846, 94.5, 89.5), "afsona": (20, 846, 94.5, 92.0), "s4": (20, 845, 93.5, 88.5),
        "s9": (20, 845, 91.5, 86.5), "s14": (21, 846, 85.5, 85.0), "s19": (24, 899, 108.5, 100.0), "s24": (24, 911, 100.0, 94.5), "s29": (24, 910, 101.0, 94.0),
        "s34": (24, 911, 99.0, 95.5), "s39": (24, 910, 104.5, 96.5), "s44": (24, 910, 101.5, 96.5)}
# the body's half-thickness along the cue (u = 0 butt .. 1 tip), one profile per sheet (the cues of a sheet are one design)
PROF = {"a": [(0, 22), (0.03, 24), (0.25, 25), (0.55, 25), (0.62, 23), (0.75, 21), (0.8, 16), (0.85, 12), (0.9, 10), (0.95, 8.5), (1, 8)],
        "b": [(0, 24), (0.03, 27), (0.35, 28), (0.45, 26), (0.55, 23), (0.65, 21), (0.75, 18), (0.8, 14), (0.85, 11), (0.9, 9.5), (0.95, 8.5), (1, 8)]}
BAND = (6, 3)           # how far beyond the profile GrabCut may still find the cue (gold wraps, rims): on the butt half / on the shaft (flame wisps hang there)
# ornaments: (x from, x to, extra reach in px) in card coordinates
ORN = {"ajdar": [(225, 330, 14), (330, 520, 8)], "galaktika": [(300, 400, 10)], "afsona": [(260, 470, 8)], "s4": [(395, 470, 4)],
       "s24": [(190, 420, 14)], "s29": [(270, 420, 10)], "s34": [(200, 470, 16)], "s39": [(270, 360, 8)], "s44": [(290, 420, 10)]}

def hprof(k, u):
    p = PROF[k]; return np.interp(u, [a for a, _ in p], [b for _, b in p])

def card_crop(sheets, cid):
    k, y0, y1 = next((c[1], c[2], c[3]) for c in CARDS if c[0] == cid)
    return k, sheets[k][y0:y1, X0:XR[k]]

def cue_mask(c, k, cid):
    """0/1 mask (card coordinates) of the cue: GrabCut inside a band around the body"""
    H, W = c.shape[:2]; xb, xt, ab, at = GEOM[cid]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    u = (xx - xb) / (xt - xb); ay = ab + (at - ab) * u; dy = np.abs(yy - ay); h = hprof(k, np.clip(u, 0, 1))
    near = (u >= -4 / (xt - xb)) & (u <= 1 + 4 / (xt - xb))
    extra = np.zeros_like(dy)
    for oa, ob, r in ORN.get(cid, []): extra = np.where((xx >= oa) & (xx <= ob), np.maximum(extra, r), extra)
    m = np.full((H, W), cv2.GC_BGD, np.uint8)
    band = np.where(u < 0.42, BAND[0], BAND[1])
    m[near & (dy < h + band + extra)] = cv2.GC_PR_BGD
    m[near & (dy < h)] = cv2.GC_PR_FGD
    m[(dy < h * 0.55) & (u > 0.01) & (u < 0.99)] = cv2.GC_FGD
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

def cut_cue(up, c, k, cid, fg):
    """the cue picture: 4x upscale (ESRGAN), rotated so that the axis is level, scaled to OUT_LEN, transparent outside the mask. Returns RGBA (height = 2 * reach + 1)"""
    H, W = c.shape[:2]; xb, xt, ab, at = GEOM[cid]
    ys, xs = np.where(fg > 0); pad = 6
    bx0, bx1, by0, by1 = max(0, xs.min() - pad), min(W, xs.max() + pad + 1), max(0, ys.min() - pad), min(H, ys.max() + pad + 1)
    sub = Image.fromarray(c[by0:by1, bx0:bx1])
    big = np.asarray(up.run(sub)).astype(np.float32)                                         # 4x
    S = 4
    a = cv2.GaussianBlur(fg[by0:by1, bx0:bx1].astype(np.float32), (0, 0), 0.6)
    a = cv2.resize(a, (big.shape[1], big.shape[0]), interpolation=cv2.INTER_CUBIC)
    a = np.clip(cv2.GaussianBlur(a, (0, 0), 1.2), 0, 1)
    rgba = np.dstack([big, a * 255]).astype(np.float32)
    # rotate about the butt so that the axis is level, then cut the rows around it
    pb = (float((xb - bx0) * S), float((ab - by0) * S)); pt = (float((xt - bx0) * S), float((at - by0) * S))
    ang = float(np.degrees(np.arctan2(pt[1] - pb[1], pt[0] - pb[0]))); L = np.hypot(pt[0] - pb[0], pt[1] - pb[1])
    M = cv2.getRotationMatrix2D(pb, ang, 1.0)
    rot = cv2.warpAffine(rgba, M, (rgba.shape[1], rgba.shape[0]), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    sc = (OUT_LEN - 2 * MARGIN) / L
    x0 = pb[0] - MARGIN / sc
    out = cv2.resize(rot, None, fx=sc, fy=sc, interpolation=cv2.INTER_AREA)
    cy = pb[1] * sc; ox = int(round(x0 * sc))
    return out, cy, ox

def finish(out, cy, ox, reach):
    """crop the scaled picture to OUT_LEN x (2 * reach + 1) around the axis"""
    Hh = 2 * reach + 1; pic = np.zeros((Hh, OUT_LEN, 4), np.float32)
    y0 = int(round(cy)) - reach
    for yy in range(Hh):
        sy = y0 + yy
        if 0 <= sy < out.shape[0]:
            xs0 = max(0, ox); xs1 = min(out.shape[1], ox + OUT_LEN)
            if xs1 > xs0: pic[yy, xs0 - ox: xs1 - ox] = out[sy, xs0:xs1]
    pic[..., 3] = np.where(pic[..., 3] < 6, 0, pic[..., 3])
    return Image.fromarray(np.clip(pic, 0, 255).astype(np.uint8), "RGBA")

def card_art(sheets, cid):
    """the left part of the card (inside its gold frame) with the crown, the name and the badge painted out"""
    k, c = card_crop(sheets, cid); H, W = c.shape[:2]
    g = (c[..., 0] > 170) & (c[..., 1] > 110) & (c[..., 2] < 150)
    rows = [y for y in range(H) if g[y, 100:W - 100].mean() > 0.45]
    top = max([y for y in rows if y < H // 3], default=0) + 6
    bot = min([y for y in rows if y > 2 * H // 3], default=H - 1) - 6
    left = 6
    art = c[top:bot, left:].copy(); h, w = art.shape[:2]
    lum = art.astype(np.float32).max(axis=2)
    mask = np.zeros((h, w), np.uint8)
    # crown + name (top left) and badge (top right): every bright pixel there, grown by 3 px; the badge's dark inside is masked whole
    tl = np.zeros_like(mask); tl[: int(h * 0.48), : int(w * 0.40)] = 1
    mask |= ((lum > 95) & (tl > 0)).astype(np.uint8)
    bx0 = int(w * (0.765 if k == "a" else 0.775))
    mask[: int(h * 0.47), bx0:] = 1
    mask = cv2.dilate(mask, np.ones((7, 7), np.uint8))
    bgr = cv2.cvtColor(art, cv2.COLOR_RGB2BGR)
    fill = cv2.inpaint(bgr, mask, 9, cv2.INPAINT_TELEA)
    # the painted-out parts are dark (they sit under the page's title and badge): darken them a little so no smear shows around the letters
    dark = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 4)[..., None]
    fill = (fill.astype(np.float32) * (1 - 0.55 * dark)).astype(np.uint8)
    return Image.fromarray(cv2.cvtColor(fill, cv2.COLOR_BGR2RGB))

def crown(sheets):
    """the gold crown of the first card, cut out of its dark background"""
    c = sheets["a"][18:80, 20:92].astype(np.float32)
    lum = c.max(axis=2); sat = c.max(axis=2) - c.min(axis=2)
    a = np.clip((lum - 70) / 70, 0, 1) * np.clip((sat + lum * 0.3 - 60) / 60, 0, 1)
    a = cv2.GaussianBlur(a, (0, 0), 0.6)
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 0.1).astype(np.uint8), connectivity=8)    # the crown only, not the frame's corner
    big = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    a = a * cv2.dilate((lab == big).astype(np.uint8), np.ones((3, 3), np.uint8))
    ys, xs = np.where(a > 0.1); c = c[ys.min(): ys.max() + 1, xs.min(): xs.max() + 1]; a = a[ys.min(): ys.max() + 1, xs.min(): xs.max() + 1]
    return Image.fromarray(np.dstack([c, a * 255]).clip(0, 255).astype(np.uint8), "RGBA")

def webp(im, q=86, **kw):
    buf = io.BytesIO(); im.save(buf, "WEBP", quality=q, method=6, **kw); return buf.getvalue()

def build(out_dir):
    from esrgan import Upscaler
    up = Upscaler()
    sheets = {k: np.asarray(Image.open(p).convert("RGB")) for k, p in SHEETS.items()}
    cues, arts, outs = {}, {}, {}
    for cid, k, y0, y1 in CARDS:
        _, c = card_crop(sheets, cid)
        fg = cue_mask(c, k, cid)
        outs[cid] = cut_cue(up, c, k, cid, fg)
        arts[cid] = webp(card_art(sheets, cid), q=84)
        print(cid, "cut", flush=True)
    # one height for all 13: the farthest opaque pixel from the axis
    reach = 0
    for cid, (out, cy, ox) in outs.items():
        ys = np.where(out[..., 3].max(axis=1) > 20)[0]
        reach = max(reach, int(np.ceil(max(cy - ys.min(), ys.max() - cy))) + 2)
    for cid, (out, cy, ox) in outs.items():
        pic = finish(out, cy, ox, reach)
        cues[cid] = webp(pic, q=86, alpha_quality=95)
        if out_dir: pic.save(os.path.join(out_dir, cid + ".png"))
    cr = crown(sheets); crown_b = webp(cr, q=90, alpha_quality=95)
    if out_dir:
        cr.save(os.path.join(out_dir, "crown.png"))
        for cid, b in arts.items(): open(os.path.join(out_dir, "card_" + cid + ".webp"), "wb").write(b)
    return cues, arts, crown_b, reach

def contact(cues, arts, out_dir):
    ims = [Image.open(io.BytesIO(b)).convert("RGBA") for b in cues.values()]
    W = 580; H = sum(int(i.height * W / i.width) + 6 for i in ims)
    sheet = Image.new("RGBA", (W, H), (40, 44, 60, 255)); y = 0
    for i in ims:
        t = i.resize((W, int(i.height * W / i.width)), Image.LANCZOS); sheet.alpha_composite(t, (0, y)); y += t.height + 6
    sheet.convert("RGB").save(os.path.join(out_dir, "contact_cues.png"))
    ims = [Image.open(io.BytesIO(b)).convert("RGB") for b in arts.values()]
    W = max(i.width for i in ims); out = Image.new("RGB", (W, sum(i.height + 4 for i in ims))); y = 0
    for i in ims: out.paste(i, (0, y)); y += i.height + 4
    out.save(os.path.join(out_dir, "contact_cards.png"))

def put(s, name, line):
    pat = r"^const " + name + r" = .*$"
    if re.search(pat, s, re.M): return re.sub(pat, lambda m: line, s, count=1, flags=re.M)
    raise SystemExit(f"no `const {name} =` line in index.html yet: add it first (next to CUE_ART3)")

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--out", default="/tmp/premcues"); ap.add_argument("--apply", action="store_true")
    o = ap.parse_args(); os.makedirs(o.out, exist_ok=True)
    cues, arts, crown_b, reach = build(o.out)
    for cid in cues: print(cid, "cue %.1f KB" % (len(cues[cid]) / 1024), "card %.1f KB" % (len(arts[cid]) / 1024))
    print("picture height", 2 * reach + 1, "total %.2f MB" % ((sum(map(len, cues.values())) + sum(map(len, arts.values())) + len(crown_b)) / 1048576))
    contact(cues, arts, o.out)
    if o.apply:
        u = lambda b: "data:image/webp;base64," + base64.b64encode(b).decode()
        p = os.path.join(ROOT, "index.html"); s = open(p, encoding="utf-8").read()
        s = put(s, "CUE_ART4", "const CUE_ART4 = " + json.dumps({k: u(v) for k, v in cues.items()}, separators=(",", ":")) + ";")
        s = put(s, "PCARD_ART", "const PCARD_ART = " + json.dumps({k: u(v) for k, v in arts.items()}, separators=(",", ":")) + ";")
        s = put(s, "PCARD_CROWN", "const PCARD_CROWN = " + json.dumps(u(crown_b)) + ";")
        s, n = re.subn(r"c\.artR = \d+ / 1160;", f"c.artR = {2 * reach + 1} / {OUT_LEN};", s)   # the cues' height / length, used by cueCanvas() for its own height
        if n != 1: raise SystemExit("no `c.artR = ... / 1160;` in index.html")
        open(p, "w", encoding="utf-8").write(s); print("index.html updated")
