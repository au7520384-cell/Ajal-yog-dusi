#!/usr/bin/env python3
"""Measures the table of the owner's hall picture (art/tt_hall.webp, 1672 x 940) for the camera fit:   python3 tools/measure_tt_hall.py

The picture is the room AND the table of the table tennis screen (the owner, Dec 2: "put the 2nd picture in place of the 1st, exactly like that"); tools/fit_tt_camera.py fits the game's camera to what this prints
(it imports measure() from here, so the two always agree with the picture that ships).  All numbers are in the picture's own pixels (1672 x 940), in CONTINUOUS coordinates (pixel r covers the rows r .. r + 1,
the middle of the picture is (836, 470)), and are the OUTER boundary of the white outline of the table (the half-level crossing of the luminance, 100 of 255, from the dark floor / the dark apron into the white line):
  - the two long sides: for every 4th row of the far part (the sides above the net) and of the near part (below it) the x where the white line starts, then ONE straight line through all of them per side
    (a table's side is a straight line in any perspective; the far and the near part agree within 0.5 px: rms 0.2 px on the left, 0.4 on the right);
  - the table's near edge and far edge (the rows of the outer boundary of the white end lines: the near one is 5 px thick, the far one 1.7);
  - the net: the row of the upper boundary of its white top tape, and of its foot (where the dark band of the net meets the table's blue).
Needs numpy and PIL (with WebP)."""
import os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
PIC = os.path.join(HERE, "..", "art", "tt_hall.webp")
LV = 100.0   # the luminance level of the outer boundary of a white line


def _load(path=PIC):
    im = np.asarray(Image.open(path).convert("RGB")).astype(float)
    return im, 0.299 * im[..., 0] + 0.587 * im[..., 1] + 0.114 * im[..., 2], im[..., 2] - im[..., 0]


def _left(lum, br, row, x0, x1):   # from the floor (left) into the table: the first pixel that is bright and bluish-white (the floor's reflections are orange: B - R < 0)
    l = lum[row]
    for x in range(x0, x1):
        if l[x] > LV and br[row, x] > 0:
            return (x - 0.5) + (LV - l[x - 1]) / (l[x] - l[x - 1])
    return None


def _right(lum, br, row, x0, x1):
    l = lum[row]
    for x in range(x1, x0, -1):
        if l[x] > LV and br[row, x] > 0:
            return (x + 1.5) - (LV - l[x + 1]) / (l[x] - l[x + 1])
    return None


def _edge_row(lum, cols, r0, r1, down):   # the outer boundary row of an end line: scanning from the table (inside) outward... see the callers
    prof = lum[:, cols].mean(axis=1)
    if down:   # near edge: the line is bright, below it the dark apron: the last crossing of LV going down
        for r in range(r0, r1):
            if prof[r] > LV and prof[r + 1] <= LV: return (r + 0.5) + (prof[r] - LV) / (prof[r] - prof[r + 1])
    else:      # far edge: above the line is the dark wall: the first crossing of LV going down
        for r in range(r0, r1):
            if prof[r] <= LV and prof[r + 1] > LV: return (r + 0.5) + (LV - prof[r]) / (prof[r + 1] - prof[r])
    return None


def _robust_line(pts):   # x = a * row + b through the points, dropping the ones that are not on it (a bright streak of the glossy floor beside the table): refit until stable
    p = np.array([q for q in pts if q[1] is not None], float)
    for _ in range(8):
        a, b = np.polyfit(p[:, 0], p[:, 1], 1); res = np.abs(p[:, 1] - (a * p[:, 0] + b)); keep = res < max(1.0, 3.0 * np.median(res))
        if keep.all(): break
        p = p[keep]
    return a, b, float(np.sqrt(np.mean((p[:, 1] - (a * p[:, 0] + b)) ** 2))), len(p)


def measure(path=PIC):
    im, lum, br = _load(path)
    rows4 = list(range(424, 492, 4)) + list(range(580, 790, 4))
    lines, rms, used = {}, {}, {}
    for k, find, x0, x1 in (("L", _left, 250, 700), ("R", _right, 960, 1450)):
        a, b, _, _ = _robust_line([(r, find(lum, br, r, x0, x1)) for r in rows4])           # pass 1: the first bright bluish-white pixel from the floor
        pts = [(r, find(lum, br, r, int(a * r + b - 6), int(a * r + b + 6))) for r in rows4]   # pass 2: only within 6 px of that line
        a, b, rms[k], used[k] = _robust_line(pts); lines[k] = (a, b)
    cols = list(range(560, 800)) + list(range(880, 1100))   # (not the table's centre line at x = 836 - 841)
    y_near = _edge_row(lum, cols, 780, 800, True); y_far = _edge_row(lum, cols, 405, 425, False)
    tape = lum[:, 600:800].mean(axis=1) * 0.5 + lum[:, 880:1080].mean(axis=1) * 0.5
    y_top = next((r + 0.5) + (LV - tape[r]) / (tape[r + 1] - tape[r]) for r in range(485, 510) if tape[r] <= LV < tape[r + 1])   # the upper boundary of the white top tape
    y_base = next(r + 1.0 for r in range(552, 566) if tape[r] < 38 <= tape[r + 1])                                                 # the foot: the last row of the net's dark band, + 1
    rows = list(range(424, 492, 8)) + list(range(580, 790, 12))
    data = [(r, lines["L"][0] * r + lines["L"][1], lines["R"][0] * r + lines["R"][1]) for r in rows]
    return {"rows": data, "y_far": y_far, "y_near": y_near, "y_top": y_top, "y_base": y_base, "lines": lines, "rms": rms, "used": used}


if __name__ == "__main__":
    m = measure(sys.argv[1] if len(sys.argv) > 1 else PIC)
    print("far  = [" + ", ".join("(%d, %.1f, %.1f)" % d for d in m["rows"] if d[0] < 500) + "]")
    print("near = [" + ", ".join("(%d, %.1f, %.1f)" % d for d in m["rows"] if d[0] > 500) + "]")
    print("Y_FAR, Y_NEAR, Y_NET_TOP, Y_NET_BASE = %.1f, %.1f, %.1f, %.1f" % (m["y_far"], m["y_near"], m["y_top"], m["y_base"]))
    for k, n in (("L", "left"), ("R", "right")):
        a, b = m["lines"][k]; print("%s side: x = %.4f * row + %.2f  (rms of the %d points kept %.2f px; at the far edge %.1f, at the near edge %.1f)" % (n, a, b, m["used"][k], m["rms"][k], a * m["y_far"] + b, a * m["y_near"] + b))
