#!/usr/bin/env python3
"""Measures the table of the owner's air hockey picture (art/hk_hall.webp, 1672 x 940) for the camera fit:   python3 tools/measure_hk_hall.py

The picture is the room AND the table of the air hockey screen (the owner, Dec 2: "put the 7th picture in the air hockey, exactly like that": a blue table with a red centre line and a ring,
black marble floor with gold veins, gold columns, two orange lamps in the goal slots).  tools/fit_hk_camera.py fits the game's camera to what this prints (it imports measure() from here, so the two
always agree with the picture that ships).  All numbers are in the picture's own pixels (1672 x 940), in CONTINUOUS coordinates (pixel r covers the rows r .. r + 1, the middle of the picture is (836, 470)).
What is measured (everything on the plane of the playing surface):
  - the two long sides: the RIDGE of the bright cyan light strip that runs along the foot of each side wall (a soft 10 px wide band, its brightest line is found per row as the maximum of G - R / 2 and
    refined by a parabola), for every 4th row from the far end to the near rail, then ONE straight line per side (a table's side is a straight line in any perspective; robust refit drops the rows where a
    reflection or a dot of the playing field is brighter).  Just outside the strip there is a hair-thin black line (the foot of the wall) 10 - 14 px further out: the strip's ridge is used because it is
    smooth and measurable on every row; the puck then bounces visibly on the light strip, never inside the wall.
  - the far edge of the playing surface: the row where the dark far wall (its inner face) ends and the bright blue surface starts (the half-level crossing of G), the median of the columns beside the goal slot.
  - the red centre line (a horizontal line, the middle of the table, x = 0 of the game): the centroid of its row at many columns (the picture's line is horizontal within 0.3 px).
  - the two light blue lines across the table (rows 245 / 556) and the red ring (an ellipse): only for checking that the picture is a perspective view of a table 2 : 1 (tools/fit_hk_camera.py prints them).
  - the near end: in the goal slot the lit surface runs on to a thin light edge (the LIP of the slot, row 793.7) and the dark slot starts under it: that is where the surface really ends = the foot of the near wall.
    Beside the slot the rail's top (grey) hides the last 25 px of the surface: its inner top edge is the row 768.6 (the wall is about 4.6 cm high).  The picture is a painting: its near half is shorter
    than the perspective of the far half says (tools/fit_hk_camera.py: the foot of the near wall is at x = -91.8 cm of the symmetric model, not -100): the game's X is warped there, see HK_WC in pro_f_hockey.js.
Needs numpy and PIL (with WebP)."""
import os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
PIC = os.path.join(HERE, "..", "art", "hk_hall.webp")
# a rough guess of the two sides (the picture's corners of the playing surface), only to start the search: x = x0 + k * (row - 148)
GUESS = {"L": (628.0, -0.3661), "R": (1050.0, 0.358)}
ROWS = list(range(168, 752, 4))


def _load(path=PIC):
    im = np.asarray(Image.open(path).convert("RGB")).astype(float)
    return im, im[..., 1] - 0.5 * im[..., 0], 0.299 * im[..., 0] + 0.587 * im[..., 1] + 0.114 * im[..., 2]


def _ridge(cyan, row, xc, half):   # the sub-pixel x of the brightest line of the cyan strip near xc
    x0, x1 = int(round(xc - half)), int(round(xc + half))
    seg = np.convolve(cyan[row, x0 - 2:x1 + 3], np.ones(3) / 3, mode="same")[2:-2]
    i = int(np.argmax(seg))
    if 0 < i < len(seg) - 1:
        a, b, c = seg[i - 1], seg[i], seg[i + 1]; d = a - 2 * b + c
        off = 0.5 * (a - c) / d if d < 0 else 0.0
    else:
        off = 0.0
    return x0 + i + off + 0.5, float(seg[i])


def _robust_line(pts, tol=1.0):   # x = a * row + b, dropping the rows that are not on it (a bright dot or a reflection next to the strip): refit until stable
    p = np.array([q for q in pts if q[1] is not None], float)
    for _ in range(10):
        a, b = np.polyfit(p[:, 0], p[:, 1], 1); res = np.abs(p[:, 1] - (a * p[:, 0] + b)); keep = res < max(tol, 3.0 * np.median(res))
        if keep.all(): break
        p = p[keep]
    return a, b, float(np.sqrt(np.mean((p[:, 1] - (a * p[:, 0] + b)) ** 2))), len(p)


def _centroid(sig, r0, r1):
    s = sig[r0:r1 + 1]; s = np.clip(s - np.median(s), 0, None); rows = np.arange(r0, r1 + 1)
    return float((rows * s).sum() / s.sum()) + 0.5


def measure(path=PIC):
    im, cyan, lum = _load(path)
    R, G, B = im[..., 0], im[..., 1], im[..., 2]
    lines, rms, used = {}, {}, {}
    for k in ("L", "R"):
        x0, sl = GUESS[k]
        a, b, _, _ = _robust_line([(r, _ridge(cyan, r, x0 + sl * (r - 148), 28)[0]) for r in ROWS])          # pass 1: the brightest cyan within 28 px of the guess
        pts = [(r, _ridge(cyan, r, a * r + b, 7)[0]) for r in ROWS]                                          # pass 2: within 7 px of the line of pass 1
        a, b, rms[k], used[k] = _robust_line(pts, 0.8); lines[k] = (a, b)
    # the far edge of the surface: the dark wall's inner face (G ~ 15) ends, the bright blue surface (G ~ 100) starts
    ys = []
    for x in list(range(650, 735, 5)) + list(range(945, 1035, 5)):
        col = G[:, x]; lo, hi = np.median(col[134:144]), np.median(col[154:160]); lv = 0.5 * (lo + hi)
        r = next((r for r in range(140, 156) if col[r] <= lv < col[r + 1]), None)
        if r is not None: ys.append((r + 0.5) + (lv - col[r]) / (col[r + 1] - col[r]))
    y_far = float(np.median(ys))
    # the red centre line (x = 0): its row at many columns, away from the red ring
    red = R - 0.5 * B
    y_mid = float(np.median([_centroid(red[:, x - 2:x + 3].mean(axis=1), 360, 385) for x in list(range(560, 735, 15)) + list(range(950, 1130, 15))]))
    # the light blue lines across the table: the centroid of G - 0.3 B near the rows 245 and 556 at the columns that are free of the dots
    lt = G - 0.3 * B
    y_bf = float(np.median([_centroid(lt[:, x - 2:x + 3].mean(axis=1), 238, 253) for x in (660, 700, 1020, 1060)]))
    y_bn = float(np.median([_centroid(lt[:, x - 2:x + 3].mean(axis=1), 548, 563) for x in (540, 580, 620, 1060, 1100, 1140, 1180)]))
    # the red ring: an axis-aligned ellipse through its pixels (the centre line's rows are left out)
    yy, xx = np.mgrid[322:424, 736:946]; m = (red[322:424, 736:946] > 110) & (np.abs(yy - y_mid) > 5)
    X, Y = xx[m].astype(float) + 0.5, yy[m].astype(float) + 0.5
    A = np.c_[X ** 2, Y ** 2, X, Y]; c = np.linalg.lstsq(A, np.ones(len(X)), rcond=None)[0]
    xc, yc = -c[2] / (2 * c[0]), -c[3] / (2 * c[1]); k = 1 + c[0] * xc ** 2 + c[1] * yc ** 2
    ring = {"xc": float(xc), "yc": float(yc), "a": float(np.sqrt(k / c[0])), "b": float(np.sqrt(k / c[1])), "n": int(m.sum())}
    # the near end: the lip of the goal slot (the lit surface -> the dark slot, columns beside the lamp) and the rail's inner top edge (the blue surface -> the grey rail, columns beside the slot)
    ys = []
    for x in list(range(700, 800, 6)) + list(range(890, 1000, 6)):
        col = lum[:, x]; lv = 0.5 * (np.median(col[774:784]) + np.median(col[806:816]))
        r = next((r for r in range(782, 806) if col[r] >= lv > col[r + 1]), None)
        if r is not None: ys.append((r + 0.5) + (col[r] - lv) / (col[r] - col[r + 1]))
    y_lip = float(np.median(ys))
    br = B - 0.5 * R; ys = []
    for x in list(range(450, 640, 10)) + list(range(1060, 1250, 10)):
        col = br[:, x]; lv = 0.5 * (np.median(col[750:760]) + np.median(col[775:785]))
        r = next((r for r in range(758, 780) if col[r] >= lv > col[r + 1]), None)
        if r is not None: ys.append((r + 0.5) + (col[r] - lv) / (col[r] - col[r + 1]))
    y_rail = float(np.median(ys))
    return {"lines": lines, "rms": rms, "used": used, "y_far": y_far, "y_mid": y_mid, "y_lip": y_lip, "y_rail": y_rail, "y_blue_far": y_bf, "y_blue_near": y_bn, "ring": ring,
            "rows": [(r, lines["L"][0] * r + lines["L"][1], lines["R"][0] * r + lines["R"][1]) for r in range(160, 752, 16)]}


if __name__ == "__main__":
    m = measure(sys.argv[1] if len(sys.argv) > 1 else PIC)
    for k, n in (("L", "left"), ("R", "right")):
        a, b = m["lines"][k]
        print("%s side ridge: x = %.4f * row + %.2f  (rms of the %d rows kept %.2f px; at the far edge %.1f, at the red line %.1f, at row 768 %.1f)" % (n, a, b, m["used"][k], m["rms"][k], a * m["y_far"] + b, a * m["y_mid"] + b, a * 768 + b))
    print("Y_FAR (far edge of the surface) = %.2f   Y_MID (red centre line) = %.2f   blue lines: %.2f / %.2f" % (m["y_far"], m["y_mid"], m["y_blue_far"], m["y_blue_near"]))
    print("near end: the lip of the goal slot (the foot of the near wall) = row %.2f, the rail's inner top edge beside it = row %.2f" % (m["y_lip"], m["y_rail"]))
    r = m["ring"]; print("red ring: centre (%.1f, %.1f), half axes %.1f x %.1f px (%d pixels)" % (r["xc"], r["yc"], r["a"], r["b"], r["n"]))
