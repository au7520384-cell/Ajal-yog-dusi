#!/usr/bin/env python3
"""Fits the table tennis camera to the owner's hall picture (art/tt_hall.webp, 1672 x 940):   python3 tools/fit_tt_camera.py

The owner (Dec 2, two pictures: the golden hall of before and a dark wooden hall with a trophy and a blue table): "put the 2nd in place of the 1st, exactly like that".  The picture is the room AND the table, so
the game's camera has to look at the game's table (274 x 152.5 cm, lying in y = 0, my end at -X) the way the picture does: a pinhole (position (cx, cy) in the XY plane, z = 0 = the middle of the table's width;
pitch; focal length f; the principal point is the middle of the picture, shifted sideways by ox) that puts the table's long sides, its near and its far edge where they are in the picture.

What was measured on the picture (tools/measure_tt_hall.py reads the picture and gives it; px of the 1672 x 940, the outer boundary of the table's white outline):
  - the two long sides: 27 rows (row, x of the left side, x of the right side), from ONE straight line per side (the far and the near parts of a side agree within 0.5 px; rms 0.2 px);
    the near end of the table is the row 794.0, the far end the row 415.8;  the net: its top tape starts at the row 497.7, its foot (where it meets the table) is the row 560.0;
  - the table's real size: the half length LX = 137 cm, the half width LZ = 76.25 cm, the net 15.25 cm.
Fit: least squares on the 54 side points + the two edge rows (weighted x3: the corners must be exact), from many starts (the pinhole's depth and focal length are nearly interchangeable; the edge rows settle it).
The picture's table is a little crooked (the near end is 2.8 px to the right of the far end's middle: a painting, not a photograph); a sideways shift of the principal point (ox, 1.1 px of the picture) halves the
largest error of the corners (a pinhole that looks straight along the table cannot do better): the corners land within 1.8 px of the picture's (1.4 px of the 1280 x 720 canvas).
Result (printed; pro_g_tennis.js has it as TBT_CAM; the canvas is the picture / 1.3063, 1672 px -> 1280 px):
    camera x = -336.03 cm, y = 93.70 cm, pitch = 0.231284 rad (13.3 deg), f = 1527.4 px of the picture = 1169.3 px of the canvas, ox = 1.06 px = 0.81 px of the canvas; rms 1.1 px.
A pinhole cannot put BOTH the net and the two edges right (the picture is a painting, its perspective is not exact): the net's foot says x = -21.9 cm of the model table, the top of its tape (15.25 cm up) says -27.8 cm
(the painted net is 10 % lower than the game's 15.25 cm), the table's real middle (x = 0) would be 28 px too high.  So the game's X is WARPED by a smooth curve (tbtWx in pro_g_tennis.js: through (-137, -137), (0, TBT_WM),
(137, 137)) before it is projected: the table's ends and the net land on the picture's (the foot and the top of the net each within 3 px of the picture, the two errors equal).  The racket planes (x = +-162) are warped
by the same curve.
tools/test_tt3d.js checks the result: the four corners of the table within 2 px of the 1280 x 720 and the net within 4 px.
Dec 6 (the owner: "make it like Ping Pong Fury: the camera's distance from the table the same"): this fit is of the PICTURE and is unchanged.  The game puts a ZOOM LAYER on top of it (TBT_Z in index.html, k = 0.82 about the
foot of the net: the picture AND the camera are scaled together, so the picture still fits the table exactly; tbtCamBuild folds it into s / X0 / Y0, tbtBg paints the picture smaller and its mirror images around it).  The near end of
the table is then 53 % of the screen's width, as in Ping Pong Fury's recording (it was 64.8 %).  tools/test_tt3d.js therefore checks the corners through the zoom layer (TBT_Z).
Dec 10 (the owner sent a new hall: brick walls, wall lamps, wooden columns and benches, palms, a herringbone floor and a blue table: "put this hall, with its table"): the numbers above are the Dec 2 hall's. The same two
scripts, re-run on the new picture (tools/measure_tt_hall.py: the near end row 763.4, the far end 433.9, the net's tape top 508.4 and foot 577.0), give
    camera x = -322.71 cm, y = 80.29 cm, pitch = 0.199010 rad (11.4 deg), f = 1382.9 px of the picture = 1058.7 px of the canvas, ox = 0.80 px = 0.61 px of the canvas; rms 0.04 px (this picture is a true
    perspective: the corners land within 0.1 px), TBT_WM = -40.1 (the painted net is at -40 cm of the model table: the warp moves it to x = 0, the foot and the top of the net within 0.8 px).
The zoom layer is unchanged in kind (TBT_Z k = 0.82, now about the picture's point (640.6, 441.7)); the net's band that shakes (TBN in index.html) was measured again on this picture.
Needs numpy, scipy and PIL."""
import os, sys
import numpy as np
from scipy.optimize import least_squares, brentq
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import measure_tt_hall as MT
W, H = 1672, 940
LX, LZ, NET = 137.0, 76.25, 15.25                                      # the game's table (cm)
M = MT.measure()
rows = M["rows"]                                                       # (row, x of the table's LEFT side, x of the RIGHT side) in the picture: the far part of the sides (above the net) and the near part (below it)
Y_FAR, Y_NEAR, Y_NET_TOP, Y_NET_BASE = M["y_far"], M["y_near"], M["y_top"], M["y_base"]   # the picture's rows: the table's far edge, near edge; the net's top tape and foot


def proj(p, q):   # a point (x, y, z) of the game -> (px, py, depth) of the picture; q = (cx, cy, th, f, ox): the camera at (cx, cy, 0) looks along (cos th, -sin th, 0), the principal point is (W / 2 + ox, H / 2)
    cx, cy, th, f, ox = q
    d = np.array(p, float) - np.array([cx, cy, 0.0]); fw = np.array([np.cos(th), -np.sin(th), 0.0]); up = np.array([np.sin(th), np.cos(th), 0.0])
    zc = d @ fw; return W / 2 + ox + f * d[2] / zc, H / 2 - f * (d @ up) / zc, zc


def x_at_row(row, q, z=0.0, y=0.0):   # the x along the table that is seen on a given row of the picture
    return brentq(lambda x: proj((x, y, z), q)[1] - row, q[0] + 5, 3000)


def residuals(q):
    r = []
    for row, xl, xr in rows:
        x = x_at_row(row, q, -LZ); r.append(proj((x, 0, -LZ), q)[0] - xl)
        x = x_at_row(row, q, +LZ); r.append(proj((x, 0, LZ), q)[0] - xr)
    r.append(3.0 * (proj((-LX, 0, 0), q)[1] - Y_NEAR)); r.append(3.0 * (proj((LX, 0, 0), q)[1] - Y_FAR))   # the table's near and far edge rows, weighted x3
    return np.array(r)


if __name__ == "__main__":
    best = None
    for cx in (-500, -380, -260):
        for cy in (60, 100, 150, 220):
            for th in (0.15, 0.3, 0.5):
                for f in (1100, 1500, 2000):
                    try: s = least_squares(residuals, [cx, cy, th, f, 0.0], method="lm", max_nfev=400)
                    except Exception: continue
                    c = np.sqrt(np.mean(s.fun ** 2))
                    if best is None or c < best[0]: best = (c, s.x)
    c, q = best; cx, cy, th, f, ox = q; k = 1280 / W
    print("rms %.2f px   camera x = %.2f, y = %.2f cm   pitch %.6f rad (%.1f deg)   f %.1f px of the picture = %.1f px of the 1280 x 720 canvas   ox %.2f px = %.2f px of the canvas" % (c, cx, cy, th, np.degrees(th), f, f * k, ox, ox * k))
    r = residuals(q); print("near / far edge row residuals (px):", np.round(r[-2:] / 3, 2), "   largest residual of a long side: %.2f px" % np.abs(r[:-2]).max())
    row = lambda x, y: proj((x, y, 0), q)[1]
    xn = x_at_row(Y_NEAR, q); xf = x_at_row(Y_FAR, q); xfoot = x_at_row(Y_NET_BASE, q); xtop = x_at_row(Y_NET_TOP, q, y=NET)
    print("the picture's near edge row / far edge row are at x = %.1f / %.1f cm of the model table (the game's: -137 / 137)" % (xn, xf))
    print("the picture's net: its foot (row %.1f) is at x = %.1f cm, the top of its tape (row %.1f, %.2f cm up) at x = %.1f cm; the game's net is at x = 0, hence the warp" % (Y_NET_BASE, xfoot, Y_NET_TOP, NET, xtop))
    wm = brentq(lambda x: (row(x, 0) - Y_NET_BASE) + (row(x, NET) - Y_NET_TOP), -137, 0)   # the warp's middle: the foot's error and the top's error are equal and opposite
    print("TBT_WM = %.1f   (the foot of the net %.1f px, the top %.1f px off the picture's rows (of the 1672 x 940))" % (wm, row(wm, 0) - Y_NET_BASE, row(wm, NET) - Y_NET_TOP))
    P = lambda p: tuple(round(float(v), 1) for v in proj(p, q)[:2])
    print("table corners in the picture:", P((-LX, 0, -LZ)), P((-LX, 0, LZ)), P((LX, 0, -LZ)), P((LX, 0, LZ)), "(wanted: the rows %.1f / %.1f; the sides at x = %.1f / %.1f (near), %.1f / %.1f (far))" % (
        Y_NEAR, Y_FAR, M["lines"]["L"][0] * Y_NEAR + M["lines"]["L"][1], M["lines"]["R"][0] * Y_NEAR + M["lines"]["R"][1], M["lines"]["L"][0] * Y_FAR + M["lines"]["L"][1], M["lines"]["R"][0] * Y_FAR + M["lines"]["R"][1]))
    print("TBT_CAM = {x: %.2f, y: %.2f, pitch: %.6f, f: %.1f, ox: %.2f}" % (cx, cy, th, f * k, ox * k))
