#!/usr/bin/env python3
"""Thickness of the cue pictures: the owner (Dec 17): "make them the size of the cues from Bronze to Rainbow Opal ... thickness and length".

Every illustrated cue of the game is a horizontal picture (butt on the left, tip on the right, the axis in the middle, transparent background), about 1160 px long.
The 12 limited Premium cues (CUE_ART: Bronze ... Rainbow Opal, `pc_*`) are the reference: 36 px at the butt, tapering to 19 px at the tip.
The 29 glowing cues (CUE_ART3, `nc_*`, tools/make_new_cues.py) were about 50 px at the butt, the 13 cues of the owner's card pictures (CUE_ART4, tools/make_prem_cues.py) about 62 px.

slim() makes such a picture as thick as the reference without changing its length: every column is squeezed towards the axis by k(u) = reference thickness / the set's body
thickness at that point of the cue (u = 0 butt .. 1 tip; the body thickness is the median over all the pictures of the set, so an ornament of one cue does not count; k is smoothed
along the cue, so nothing ripples). The resampling is an exact box filter per column (premultiplied alpha), so a squeezed picture stays clean.
What sticks out of the body (the dragon's head, the orbs, the crowns) is squeezed with the column it is in: it keeps its place on the cue and its width, it gets lower.

Used by tools/slim_cues.py (the pictures in index.html and their HD copies) and by tools/make_new_cues.py / tools/make_prem_cues.py (their output), so that a picture made again
comes out at the same thickness."""
import io, base64, numpy as np
from PIL import Image

ALPHA_ON = 128            # a pixel with more alpha than this counts as part of the cue when the thickness is measured
SMOOTH = 0.025            # Gaussian sigma of k along the cue, as a share of its length (29 px of 1160)


def thickness(a, n=1160):
    """the cue's thickness (opaque rows) in every column, resampled to n columns and expressed at a length of n px"""
    a = np.asarray(a)
    H, W = a.shape
    on = a > ALPHA_ON
    any_ = on.any(axis=0)
    top = np.where(any_, on.argmax(axis=0), 0)
    bot = np.where(any_, H - 1 - on[::-1].argmax(axis=0), -1)
    t = np.where(any_, bot - top + 1, 0).astype(np.float64) * (n / W)
    return np.interp(np.linspace(0, W - 1, n), np.arange(W), t)


def span(a):
    """first and last column with an opaque pixel, as shares of the width"""
    cols = np.where((np.asarray(a) > ALPHA_ON).any(axis=0))[0]
    W = np.asarray(a).shape[1]
    return cols.min() / W, (cols.max() + 1) / W


def on_cue(prof, s0, s1, n=1160):
    """a thickness profile (n columns of the picture) as a function of u = 0 (butt) .. 1 (tip) of the cue itself, sampled at n points"""
    x = np.linspace(s0, s1, n) * (n - 1)
    return np.interp(x, np.arange(n), prof)


def gsmooth(v, sigma):
    if sigma <= 0: return v
    r = int(3 * sigma) + 1
    x = np.arange(-r, r + 1); g = np.exp(-x * x / (2 * sigma * sigma)); g /= g.sum()
    p = np.pad(v, r, mode="edge")
    return np.convolve(p, g, mode="valid")


def set_profile(alphas, n=1160):
    """the body thickness of a set of pictures along the cue (u = 0 .. 1, n points): the median over the set (an ornament of one cue does not count)"""
    rows = []
    for a in alphas:
        s0, s1 = span(a)
        rows.append(on_cue(thickness(a, n), s0, s1, n))
    return np.median(np.array(rows), axis=0)


def factors(body, ref, n=1160, lo=0.4, cap=0.02):
    """k(u): how much each point of the cue is squeezed (<= 1: a picture is never made thicker), smoothed along the cue.
    The last 2 % at both ends (the butt's rounded cap, the tip's ferrule) are not compared: they get the squeeze next to them (otherwise the cap pulls k towards 1 and the butt stays thicker)."""
    k = np.clip(ref / np.maximum(body, 1), lo, 1.0)
    i0, i1 = int(cap * (n - 1)), int((1 - cap) * (n - 1))
    k[:i0] = k[i0]; k[i1:] = k[i1]
    return np.clip(gsmooth(k, SMOOTH * n), lo, 1.0)


def per_column(W, k_u, s0, s1):
    """k(u) for every column of a picture W px wide whose cue runs from the share s0 of its width (butt) to s1 (tip)"""
    u = (np.arange(W) + 0.5) / W
    uu = np.clip((u - s0) / max(1e-6, s1 - s0), 0, 1)
    return np.interp(uu, np.linspace(0, 1, len(k_u)), k_u)


def reach(rgba, k_u, s0, s1):
    """how far from the axis the squeezed picture still has a visible pixel"""
    im = np.asarray(rgba); H, W = im.shape[:2]; cy = H / 2.0
    k = per_column(W, k_u, s0, s1); on = im[..., 3] > 8; r = 0.0
    for x in np.where(on.any(axis=0))[0]:
        ys = np.where(on[:, x])[0]
        r = max(r, (cy - ys.min()) * k[x], (ys.max() + 1 - cy) * k[x])
    return r


def need_h(rgba, k_u, s0, s1):
    """the height slim() gives the picture by default: just high enough for what is left, the axis in the middle"""
    return int(np.ceil(reach(rgba, k_u, s0, s1))) * 2 + 2 + (np.asarray(rgba).shape[0] % 2)


def slim(rgba, k_u, s0, s1, out_h=None):
    """squeeze every column of an RGBA picture (H x W x 4, uint8 or float, axis at the middle row) towards the axis by k(u), u measured from the cue's butt (share s0 of the width)
    to its tip (s1). Box-filter resampling per column, premultiplied alpha. Returns float RGBA of height out_h (default: just high enough for what is left, axis in the middle)."""
    im = np.asarray(rgba).astype(np.float64)
    H, W = im.shape[:2]
    cy = H / 2.0                                        # the axis (between rows for an even height, on the middle row for an odd one)
    k = per_column(W, k_u, s0, s1)
    a = im[..., 3:4] / 255.0
    pre = np.concatenate([im[..., :3] * a, a], axis=2)   # premultiplied
    C = np.concatenate([np.zeros((1, W, 4)), np.cumsum(pre, axis=0)], axis=0)   # C[y] = sum of rows < y (pixel edges 0 .. H)
    if out_h is None: out_h = need_h(im, k_u, s0, s1)
    ocy = out_h / 2.0
    yo = np.arange(out_h + 1)[:, None]                  # output pixel edges
    src = cy + (yo - ocy) / k[None, :]                  # their place in the source, per column
    src = np.clip(src, 0, H)
    i0 = np.floor(src).astype(int); f = (src - i0)[..., None]
    i1 = np.minimum(i0 + 1, H)
    cols = np.arange(W)[None, :]
    Cs = C[i0, cols] * (1 - f) + C[i1, cols] * f       # the integral at the output edges (linear inside a source pixel = box filter)
    area = (Cs[1:] - Cs[:-1])                          # sum over the source span of each output pixel
    ln = (src[1:] - src[:-1])[..., None]
    avg = np.where(ln > 1e-9, area / np.maximum(ln, 1e-9), 0)
    al = np.clip(avg[..., 3:4], 0, 1)
    rgb = np.where(al > 1e-6, avg[..., :3] / np.maximum(al, 1e-6), 0)
    return np.concatenate([np.clip(rgb, 0, 255), al * 255], axis=2)


def to_img(arr):
    return Image.fromarray(np.clip(np.round(arr), 0, 255).astype(np.uint8), "RGBA")


def decode(uri):
    return Image.open(io.BytesIO(base64.b64decode(uri.split(",", 1)[1]))).convert("RGBA")


def webp(im, q=86, aq=95):
    buf = io.BytesIO(); im.save(buf, "WEBP", quality=q, alpha_quality=aq, method=6); return buf.getvalue()
