#!/usr/bin/env python3
"""The owner (Dec 17): the 29 glowing cues (CUE_ART3, Oltin Toj, Moviy Chaqin, Qizil Ajdar ...) and the 13 cues of his card pictures (CUE_ART4 / PCARD_ART: Fire, Dragon,
Galaxy ... Pulsar) are "too thick": "make them the size of the cues from Bronze to Rainbow Opal ... the thickness and the length".

    python3 tools/slim_cues.py --out /tmp/slim     the new pictures and contact sheets in /tmp/slim; nothing else is changed
    python3 tools/slim_cues.py --apply             also writes them into index.html (CUE_ART3, CUE_ART4, PCARD_ART, CUE3_R, c.artR) and their HD copies into web/hd
    SAME_ORIGIN=1 INLINE_UNDER=6000 NO_ZIP=1 python3 tools/build_web.py web      afterwards (CLAUDE.md)

The length was the same already (every cue picture is 1160 px long and is drawn at the same length); the thickness was not: the body of a glowing cue was about 50 px thick and stayed
so for 3/4 of the cue, the owner's cues about 62 px, while Bronze ... Rainbow Opal (CUE_ART, the reference) are 36 px at the butt and taper from the middle to 19 px at the tip.

1. The pictures (tools/cue_slim.py): every column of a picture is squeezed towards the cue's axis by reference thickness / the set's body thickness at that point of the cue,
   so the body follows the reference's profile (thick butt, thinner shaft). The ornaments (the dragon's head, the orbs, the crowns) are squeezed with their column: they keep their place
   and width and get lower. A picture is never made thicker. All pictures of a set get one height (the farthest ornament), so the page knows it before a picture is loaded (CUE3_R, c.artR).
2. The drawing (index.html, cueArtHH()): a cue picture is never drawn thinner than 17 * wm px (the shop's cue canvas: 56 px for a 1076 px cue). A Bronze ... Opal picture is just its body
   (36-41 px), so in the shop it is drawn 1.5-1.7 times thicker than on the table. A slimmed picture is taller than its body (its ornaments), so the page is told the height of its body
   (c.artC = CORE) and stretches it exactly like a Bronze ... Opal picture of that height: on the table and in the shop the new cues are then as thick as the reference cues.
3. The shop shows the 13 cues as the owner's card pictures (PCARD_ART), cue painted in. The thin cue is laid on the card (stretched like the shop's cue canvas: SHOP_STRETCH)
   where the thick one was (tools/make_prem_cues.py GEOM), and the card's background is stretched towards it over the band the old cue covered (its GrabCut mask): no smears, no gap.
4. HD copies (web/hd/<hash>.webp, see tools/build_hd.py): the same squeeze / card made from the old HD copies at twice the size. The old copies are deleted.

Run it again after tools/make_new_cues.py --apply or tools/make_prem_cues.py --apply (they cut the pictures at the sheets' own thickness). A set that is already as thin as the
reference (every factor >= SKIP) is left alone, so running it twice changes nothing."""
import os, re, io, sys, json, base64, hashlib, argparse
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cue_slim as cs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, "index.html")
HD = os.path.join(ROOT, "web", "hd")
N = 1160                                   # the length of every cue picture
CORE = 38                                  # c.artC: a slimmed picture is stretched like a reference picture of this height (their median; their body is 36 px at the butt)
SHOP_STRETCH = 17 * 3.3 * N / (1076 * CORE)  # what cueCanvas() (L = 1076, wm = 3.3) does to such a picture: the shop's card pictures get their cue at the same thickness
SKIP = 0.95                                 # a set whose factors are all above this is as thin as the reference already (measured again: 0.97-0.98)


def load(s, name):
    i = s.find("\nconst " + name + " = "); j = s.find("\n", i + 1)
    if i < 0: raise SystemExit(f"no `const {name} =` in index.html")
    line = s[i + 1: j]; return json.loads(line[line.index("{"): line.rindex("}") + 1])


def put(s, name, d):
    line = "const " + name + " = " + json.dumps(d, separators=(",", ":")) + ";"
    s2, n = re.subn(r"^const " + name + r" = \{.*\};$", lambda m: line, s, count=1, flags=re.M)
    if n != 1: raise SystemExit(f"`const {name} = {{...}};` not found in index.html")
    return s2


def raw(uri): return base64.b64decode(uri.split(",", 1)[1])
def uri(b): return "data:image/webp;base64," + base64.b64encode(b).decode()
def h14(b): return hashlib.sha1(b).hexdigest()[:14]


def hd_of(u):
    p = os.path.join(HD, h14(raw(u)) + ".webp")
    return (Image.open(p).convert("RGBA"), p) if os.path.exists(p) else (None, None)


def alpha(im): return np.asarray(im)[..., 3]


def slim_set(d, ref, name):
    """the squeeze of a set: k(u) from the set's median body, one height for all (None: the set is as thin as the reference already)"""
    body = cs.set_profile([alpha(i) for i in d.values()])
    k = cs.factors(body, ref)
    print(f"{name}: body at u=.1/.5/.7/.9 {body[116]:.1f} {body[580]:.1f} {body[812]:.1f} {body[1044]:.1f} px, k {k[116]:.2f} {k[580]:.2f} {k[812]:.2f} {k[1044]:.2f}")
    if k.min() >= SKIP:
        print(f"{name}: as thin as the reference already, left alone"); return None, None
    spans = {c: cs.span(alpha(i)) for c, i in d.items()}
    H = max(cs.need_h(i, k, *spans[c]) for c, i in d.items())
    H += (H % 2) != (next(iter(d.values())).height % 2)          # same parity as the old pictures: the axis stays on a row boundary / on the middle row
    return k, (spans, H)


# ---------- the card pictures ----------
def place(pic, xb, yb, xt, yt, shape, margin, ys=1.0):
    """a level cue picture (butt at x = margin, axis in the middle) laid on a card from (xb, yb) to (xt, yt) (pixel-centre coordinates), its thickness times ys:
    premultiplied RGBA float of the card's size"""
    import cv2
    P = np.asarray(pic).astype(np.float32); Hp, Wp = P.shape[:2]
    a = P[..., 3:4] / 255.0; pre = np.concatenate([P[..., :3] * a, a * 255], axis=2)
    L = float(np.hypot(xt - xb, yt - yb)); sc = L / (Wp - 2 * margin); ang = np.arctan2(yt - yb, xt - xb)
    small = cv2.resize(pre, (max(1, int(round(Wp * sc))), max(1, int(round(Hp * sc * ys)))), interpolation=cv2.INTER_AREA)
    sx = small.shape[1] / Wp; sy = small.shape[0] / Hp
    bx, by = margin * sx, (Hp / 2) * sy - 0.5                      # the butt on the axis, in the small picture
    ca, sa = np.cos(ang), np.sin(ang)
    M = np.array([[ca, -sa, xb - (ca * bx - sa * by)], [sa, ca, yb - (sa * bx + ca * by)]], np.float32)
    return cv2.warpAffine(small, M, (shape[1], shape[0]), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))


def extents(mask, ya):
    """per column: how far the mask reaches above / below the axis line ya"""
    H, W = mask.shape; up = np.zeros(W); dn = np.zeros(W)
    for x in range(W):
        ys = np.where(mask[:, x] > 0)[0]
        if len(ys): up[x] = max(0, ya[x] - ys.min()); dn[x] = max(0, ys.max() - ya[x])
    return up, dn


def stretch_map(f, Hf, Wf, ya, up, dn, ru, rd):
    """the background of a card at f times its size: per column, on each side of the axis, the band [r, R + D] is filled from [R, R + D] (R: how far the old cue reached, r: the new
    cue, D: the background taken along), so the old cue is covered by the background next to it, stretched a little, and the rest of the card stays where it was"""
    xs1 = (np.arange(Wf) + 0.5) / f - 0.5
    g = lambda v: np.interp(xs1, np.arange(len(v)), v)
    YA, UP, DN, RU, RD = g(ya) * f + (f - 1) / 2, g(up) * f, g(dn) * f, g(ru) * f, g(rd) * f
    mapy = np.tile(np.arange(Hf, dtype=np.float32)[:, None], (1, Wf)); mapx = np.tile(np.arange(Wf, dtype=np.float32)[None, :], (Hf, 1))
    hole = np.zeros((Hf, Wf), np.uint8)
    y = np.arange(Hf, dtype=np.float32)
    for x in range(Wf):
        for side, R, r in ((-1, UP[x], RU[x]), (1, DN[x], RD[x])):
            if R - r < 0.5 * f: continue
            d = (y - YA[x]) * side
            E = YA[x] if side < 0 else Hf - 1 - YA[x]                      # how far the card's edge is
            if R >= E - 2 * f:                                             # the old cue (an ornament) reaches the edge: no background beyond it, filled from around
                hole[(d >= r) & (d <= E + 1), x] = 1; continue
            D = min(max(10.0 * f, 1.3 * (R - r)), E - R)                   # never past the edge (a mirrored copy of the ornament would show)
            band = (d >= 0) & (d <= R + D)
            src = np.where(d < r, R, R + (d - r) * D / (R + D - r))
            mapy[band, x] = (YA[x] + side * src)[band]
    return mapx, mapy, hole


def cards(old_art, new_cues, new_hd, out_dir):
    """PCARD_ART again: the thin cue on the owner's card picture, and the HD copies"""
    import cv2
    from scipy.ndimage import maximum_filter1d, minimum_filter1d
    import make_prem_cues as mp
    sheets = {k: np.asarray(Image.open(p).convert("RGB")) for k, p in mp.SHEETS.items()}
    arts, hds = {}, {}
    for cid, k, y0, y1 in mp.CARDS:
        _, c = mp.card_crop(sheets, cid); H, W = c.shape[:2]
        gold = (c[..., 0] > 170) & (c[..., 1] > 110) & (c[..., 2] < 150)                 # the card's frame, as make_prem_cues.card_art() finds it
        rows = [y for y in range(H) if gold[y, 100:W - 100].mean() > 0.45]
        top = max([y for y in rows if y < H // 3], default=0) + 6
        bot = min([y for y in rows if y > 2 * H // 3], default=H - 1) - 6
        art = Image.open(io.BytesIO(raw(old_art[cid]))).convert("RGB"); Wa, Ha = art.size
        fg = mp.cue_mask(c, k, cid)[top:bot, 6:]
        if fg.shape != (Ha, Wa): raise SystemExit(f"{cid}: the card's cue mask is {fg.shape}, the card picture {(Ha, Wa)}: tools/make_prem_cues.py changed?")
        m = cv2.dilate(fg, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
        xb, xt, ab, at = mp.GEOM[cid]; xb -= 6; xt -= 6; ab -= top; at -= top
        ya = ab + (at - ab) * (np.arange(Wa) - xb) / (xt - xb)
        up, dn = extents(m, ya)
        sm = lambda v: cs.gsmooth(maximum_filter1d(v, 7), 3) + 3                           # the old cue's reach, + 3 px (its glow)
        up, dn = sm(up), sm(dn)
        lay = place(new_cues[cid], xb, ab, xt, at, (Ha, Wa), mp.MARGIN, SHOP_STRETCH)
        ru, rd = extents((lay[..., 3] > 160).astype(np.uint8), ya)
        smin = lambda v: cs.gsmooth(minimum_filter1d(v, 9), 3) * 0.85                     # the new cue's body (a little inside it: the background meets its soft edge)
        ru, rd = np.minimum(smin(ru), up), np.minimum(smin(rd), dn)
        def comp(f, card, pic, margin):
            Hf, Wf = card.shape[:2]
            mx, my, hole = stretch_map(f, Hf, Wf, ya, up, dn, ru, rd)
            bg = cv2.remap(card, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
            if hole.any(): bg = cv2.inpaint(np.clip(bg, 0, 255).astype(np.uint8), hole, 4 * f, cv2.INPAINT_TELEA).astype(np.float32)
            q = lambda v: f * v + (f - 1) / 2
            ly = place(pic, q(xb), q(ab), q(xt), q(at), (Hf, Wf), margin, SHOP_STRETCH)
            return Image.fromarray(np.clip(bg * (1 - ly[..., 3:4] / 255.0) + ly[..., :3], 0, 255).astype(np.uint8))
        o1 = comp(1, np.asarray(art).astype(np.float32), new_cues[cid], mp.MARGIN)
        arts[cid] = o1
        hd, _ = hd_of(old_art[cid])
        if hd is not None and new_hd.get(cid) is not None:
            f = hd.width / Wa
            if abs(f - 2) > 1e-6 or hd.height != 2 * Ha: print(f"{cid}: HD card {hd.size} is not twice {art.size}: no HD copy")
            else: hds[cid] = comp(2, np.asarray(hd.convert("RGB")).astype(np.float32), new_hd[cid], 2 * mp.MARGIN)
        if out_dir: o1.save(os.path.join(out_dir, "card_" + cid + ".png"))
        print(cid, "card", art.size, "HD" if cid in hds else "no HD", flush=True)
    return arts, hds


def webp(im, q, aq=None):
    buf = io.BytesIO()
    if aq: im.save(buf, "WEBP", quality=q, alpha_quality=aq, method=6)
    else: im.save(buf, "WEBP", quality=q, method=6)
    return buf.getvalue()


def sheet(pairs, path, W=1160, bg=(40, 44, 60, 255)):
    rows = [im for p in pairs for im in p]
    sc = [W / r.width for r in rows]
    Ht = sum(int(r.height * s) + 8 for r, s in zip(rows, sc))
    out = Image.new("RGBA", (W, Ht), bg); y = 0
    for r, s in zip(rows, sc):
        t = r.convert("RGBA").resize((W, max(1, int(r.height * s))), Image.LANCZOS); out.alpha_composite(t, (0, y)); y += t.height + 8
    out.convert("RGB").save(path)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--out", default=""); ap.add_argument("--apply", action="store_true")
    o = ap.parse_args()
    if o.out: os.makedirs(o.out, exist_ok=True)
    s = open(INDEX, encoding="utf-8").read()
    ref = cs.set_profile([alpha(cs.decode(v)) for v in load(s, "CUE_ART").values()])
    print("reference (Bronze ... Rainbow Opal) at u=.1/.5/.7/.9: %.1f %.1f %.1f %.1f px" % (ref[116], ref[580], ref[812], ref[1044]))
    new, old_hd_files, hd_new = {}, [], {}
    # ---- CUE_ART3: the 29 glowing cues (no HD copies) ----
    d3u = load(s, "CUE_ART3"); d3 = {c: cs.decode(v) for c, v in d3u.items()}
    k3, g3 = slim_set(d3, ref, "CUE_ART3")
    if k3 is not None:
        spans, H3 = g3; out = {}
        for c, im in d3.items():
            p = cs.to_img(cs.slim(im, k3, *spans[c], out_h=H3)); out[c] = p
            if hd_of(d3u[c])[0] is not None: print(f"{c}: has an HD copy, it is not remade (it would show the old thickness): run tools/build_hd.py for it")
        new["CUE_ART3"] = {c: uri(webp(p, 86, 96)) for c, p in out.items()}; new["CUE3_H"] = H3
        if o.out:
            for c, p in out.items(): p.save(os.path.join(o.out, c + ".png"))
            sheet([(d3[c], out[c]) for c in list(d3)[:10]], os.path.join(o.out, "contact_art3.png"))
        print(f"CUE_ART3: 29 pictures 1160 x {H3} (were {sorted(set(i.height for i in d3.values()))})")
    # ---- CUE_ART4: the 13 cues of the owner's cards, and the cards ----
    d4u = load(s, "CUE_ART4"); d4 = {c: cs.decode(v) for c, v in d4u.items()}
    k4, g4 = slim_set(d4, ref, "CUE_ART4")
    if k4 is not None:
        spans, H4 = g4; out, outhd = {}, {}
        for c, im in d4.items():
            out[c] = cs.to_img(cs.slim(im, k4, *spans[c], out_h=H4))
            hd, p = hd_of(d4u[c])
            if hd is not None:
                if hd.size != (2 * im.width, 2 * im.height): print(f"{c}: HD copy {hd.size} is not twice {im.size}: no HD copy"); continue
                outhd[c] = cs.to_img(cs.slim(hd, k4, *spans[c], out_h=2 * H4)); old_hd_files.append(p)
        pu = load(s, "PCARD_ART")
        arts, ahd = cards(pu, out, outhd, o.out)
        for c in arts:
            hp = hd_of(pu[c])[1]
            if hp and c in ahd: old_hd_files.append(hp)
        b4 = {c: webp(p, 86, 95) for c, p in out.items()}; ba = {c: webp(p, 84) for c, p in arts.items()}
        new["CUE_ART4"] = {c: uri(b) for c, b in b4.items()}; new["PCARD_ART"] = {c: uri(b) for c, b in ba.items()}; new["CUE4_H"] = H4
        for c, im in outhd.items(): hd_new[h14(b4[c])] = webp(im, 82, 95)
        for c, im in ahd.items(): hd_new[h14(ba[c])] = webp(im, 82)
        if o.out:
            for c, p in out.items(): p.save(os.path.join(o.out, c + ".png"))
            sheet([(d4[c], out[c]) for c in d4], os.path.join(o.out, "contact_art4.png"))
            sheet([(Image.open(io.BytesIO(raw(pu[c]))), arts[c]) for c in arts], os.path.join(o.out, "contact_cards.png"), W=862, bg=(255, 255, 255, 255))
        print(f"CUE_ART4: 13 pictures 1160 x {H4} (were {d4['olov'].height}); HD copies: {len(outhd)} cues, {len(ahd)} cards")
    if not new: print("nothing to do"); return
    if not o.apply: print("(not written: --apply writes index.html and web/hd)"); return
    for name in ("CUE_ART3", "CUE_ART4", "PCARD_ART"):
        if name in new: s = put(s, name, new[name])
    if "CUE3_H" in new:
        s, n = re.subn(r"\bCUE3_R = \d+ / 1160;", f"CUE3_R = {new['CUE3_H']} / 1160;", s)
        if n != 1: raise SystemExit("no `CUE3_R = ... / 1160;` in index.html")
    if "CUE4_H" in new:
        s, n = re.subn(r"c\.artR = \d+ / 1160;", f"c.artR = {new['CUE4_H']} / 1160;", s)        # the line tools/make_prem_cues.py writes too
        if n != 1: raise SystemExit("no `c.artR = ... / 1160;` in index.html")
    if not re.search(r"\bCUE_CORE = %d\b" % CORE, s): raise SystemExit(f"index.html has no `CUE_CORE = {CORE}` (c.artC of the slimmed cues)")
    open(INDEX, "w", encoding="utf-8").write(s)
    for h, b in hd_new.items(): open(os.path.join(HD, h + ".webp"), "wb").write(b)
    for p in old_hd_files:
        if os.path.exists(p) and os.path.basename(p)[:-5] not in hd_new: os.remove(p)
    print(f"index.html updated; web/hd: {len(hd_new)} new copies, {len(old_hd_files)} old ones deleted")


if __name__ == "__main__":
    main()
