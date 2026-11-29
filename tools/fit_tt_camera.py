#!/usr/bin/env python3
"""Fits the table tennis camera to the owner's hall picture (art/tt_hall.webp, 1672 x 940):   python3 tools/fit_tt_camera.py

The owner (Nov 29, two pictures: his golden hall with a blue table, and the 3D pub look of before): "put the first in the place of the second, exactly like that".  The picture is the room AND the table, so
the game's camera has to look at the game's table (274 x 152.5 cm, lying in y = 0, my end at -X) the way the picture does: a pinhole (position (cx, cy) in the XY plane, z = 0 = the middle of the table's width;
pitch; focal length f; the principal point is the middle of the picture) that puts the table's long sides, its near and its far edge where they are in the picture.

What was measured on the picture (px of the 1672 x 940; by eye on the enlarged picture, then with a line fit):
  - the two long sides of the table: 28 rows (row, x of the left side, x of the right side); the near end of the table is the row 823.5, the far end the row 415.5 (the edges that stand on the table's own
    outline, the white line);  the net: its top tape is the row 497, its foot (where it meets the table) the row 562;
  - the table's real size: the half length LX = 137 cm, the half width LZ = 76.25 cm, the net 15.25 cm.
Fit: least squares on the 56 side points + the two edge rows (weighted x3: the corners must be exact), from many starts (the pinhole's depth and focal length are nearly interchangeable; the edge rows settle it).
Result (printed; pro_g_tennis.js has it as TBT_CAM; the canvas is the picture / 1.3063, 1672 px -> 1280 px):
    camera x = -316.29 cm, y = 93.28 cm, pitch = 0.240525 rad (13.8 deg), f = 1449.55 px of the picture = 1109.7 px of the canvas; rms 1.13 px; the long sides within 2.7 px.
    (The game's TBT_CAM.f is 1110.3, 0.05 % above the fit: the four corners of the table land within 0.4 px of the picture's with it, 0.2 px with 1109.7; it was left as it is.)
A pinhole cannot put BOTH the net and the two edges right (the picture is a painting, its perspective is not exact): the net (-18.9 cm by the fit, the picture's tape says -22 cm) would be 2 px high at the
table's real middle (x = 0), so the game's X is WARPED by a smooth curve (tbtWx in pro_g_tennis.js: through (-137, -137), (0, -20.5), (137, 137)) before it is projected: the table's ends and the net land on the
picture's.  The racket planes (x = +-162) are warped by the same curve (-154.5 / +169.5).
tools/test_tt3d.js checks the result: the four corners of the table within 2 px of the 1280 x 720 (measured 0.2 - 0.4 px) and the net within 4 px (1 - 2 px).
Needs numpy and scipy."""
import numpy as np, json, sys
from scipy.optimize import least_squares, brentq
W, H = 1672, 940
# (row, x of the table's LEFT side, x of the RIGHT side) in the picture: the far part of the sides (above the net) and the near part (below it)
far = [(438, 580, 1091), (444, 575, 1096), (450, 570, 1101), (456, 565, 1106), (462, 560, 1111), (468, 555, 1116), (474, 550, 1121), (480, 545, 1126)]
near = [(572, 471, 1200), (584, 462, 1209), (596, 453, 1219), (608, 443, 1229), (620, 434, 1239), (632, 424, 1248), (644, 415, 1258), (656, 406, 1267), (668, 397, 1277), (680, 387, 1286),
        (692, 378, 1296), (704, 369, 1305), (716, 359, 1315), (728, 350, 1324), (740, 341, 1333), (752, 332, 1343), (764, 322, 1352), (776, 313, 1362), (788, 304, 1371), (800, 294, 1380)]
rows = far + near
Y_FAR, Y_NEAR, Y_NET_TOP, Y_NET_BASE = 415.5, 823.5, 497.0, 562.0   # the picture's rows: the table's far edge, near edge; the net's top tape and foot
LX, LZ, NET = 137.0, 76.25, 15.25                                      # the game's table (cm)

def proj(p, C, th, f):   # a point (x, y, z) of the game -> (px, py, depth) of the picture; the camera at (C[0], C[1], 0) looks along (cos th, -sin th, 0)
    d = np.array(p, float) - np.array([C[0], C[1], 0.0]); fw = np.array([np.cos(th), -np.sin(th), 0.0]); up = np.array([np.sin(th), np.cos(th), 0.0])
    zc = d @ fw; return W / 2 + f * d[2] / zc, H / 2 - f * (d @ up) / zc, zc

def x_at_row(row, C, th, f, z=0.0, y=0.0):   # the x along the table that is seen on a given row of the picture
    return brentq(lambda x: proj((x, y, z), C, th, f)[1] - row, C[0] + 5, 3000)

def residuals(q):
    cx, cy, th, f = q; C = (cx, cy); r = []
    for row, xl, xr in rows:
        x = x_at_row(row, C, th, f, -LZ); r.append(proj((x, 0, -LZ), C, th, f)[0] - xl)
        x = x_at_row(row, C, th, f, +LZ); r.append(proj((x, 0, LZ), C, th, f)[0] - xr)
    r.append(3.0 * (proj((-LX, 0, 0), C, th, f)[1] - Y_NEAR)); r.append(3.0 * (proj((LX, 0, 0), C, th, f)[1] - Y_FAR))   # the table's near and far edge rows, weighted x3
    return np.array(r)

if __name__ == "__main__":
    best = None
    for cx in (-500, -380, -260):
        for cy in (60, 100, 150, 220):
            for th in (0.15, 0.3, 0.5):
                for f in (1100, 1500, 2000):
                    try: s = least_squares(residuals, [cx, cy, th, f], method="lm", max_nfev=400)
                    except Exception: continue
                    c = np.sqrt(np.mean(s.fun ** 2))
                    if best is None or c < best[0]: best = (c, s.x)
    c, q = best; cx, cy, th, f = q; C = (cx, cy)
    print("rms %.2f px   camera x = %.2f, y = %.2f cm   pitch %.6f rad (%.1f deg)   f %.1f px of the picture = %.1f px of the 1280 x 720 canvas" % (c, cx, cy, th, np.degrees(th), f, f * 1280 / W))
    r = residuals(q); print("near / far edge row residuals (px):", np.round(r[-2:] / 3, 2), "   largest residual of a long side: %.2f px" % np.abs(r[:-2]).max())
    xn = x_at_row(Y_NEAR, C, th, f); xnet = x_at_row(Y_NET_BASE, C, th, f); xf = x_at_row(Y_FAR, C, th, f)
    print("the picture's near edge row / net foot row / far edge row are at x = %.1f / %.1f / %.1f cm of the model table (the game's: -137 / 0 / 137, hence the warp)" % (xn, xnet, xf))
    P = lambda p: tuple(round(float(v), 1) for v in proj(p, C, th, f)[:2])
    print("table corners in the picture:", P((-LX, 0, -LZ)), P((-LX, 0, LZ)), P((LX, 0, -LZ)), P((LX, 0, LZ)), "(wanted: the rows %.1f / %.1f)" % (Y_NEAR, Y_FAR))
    print("TBT_CAM = {x: %.2f, y: %.2f, pitch: %.6f, f: %.1f}   (the game has f: 1110.3)" % (cx, cy, th, f * 1280 / W))
