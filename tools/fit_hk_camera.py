#!/usr/bin/env python3
"""Fits the air hockey camera to the owner's picture (art/hk_hall.webp, 1672 x 940):   python3 tools/fit_hk_camera.py

The owner (Dec 2: "put the 7th picture in the air hockey, exactly like that"): the picture is the room AND the table, so the game's camera has to look at the game's table (200 x 100 cm, lying in y = 0, my end at -X,
the +Z side on my right) the way the picture does.  The camera is a pinhole at (cx, cy, cz) that looks along (cos th, -sin th, 0) (no yaw), focal length f, its principal point is the middle of the picture shifted
sideways by ox: six numbers.  The picture's table is slightly crooked (its axis leans 0.7 degrees: a painting, not a photograph) and a camera that is a little to the side of the table's axis (cz) draws exactly that.
What tools/measure_hk_hall.py measures is exactly six numbers: the two long sides (each a line of the picture: 4 numbers), the far edge of the surface (a row) and the red centre line (a row); the six numbers of the
camera are solved from them (a least squares that ends at zero residual).  Everything else the picture shows is only a CHECK, printed below: the two light blue lines across the table (they must lie at x = -L, +L: the table is
symmetric), the red ring (its size and flatness must agree with the camera), the table's near end (it is hidden behind the near rail: the rail's top edge must be a few cm of height above where the surface ends) and the
goal slots (the game's goal is 38 cm wide of 100: 38 %).
Result (printed; pro_f_hockey.js has it as HK_CAM; the canvas is the picture / 1.3063, 1672 px -> 1280 px).
Needs numpy and scipy."""
import os, sys
import numpy as np
from scipy.optimize import least_squares, brentq
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import measure_hk_hall as MH
W, H = 1672, 940
LX, LZ = 100.0, 50.0                                  # the game's table: half length, half width (cm)
M = MH.measure()
(aL, bL), (aR, bR) = M["lines"]["L"], M["lines"]["R"]
Y_FAR, Y_MID = M["y_far"], M["y_mid"]


def proj(p, q):   # a point (x, y, z) of the game -> (px, py, depth) of the picture; q = (cx, cy, cz, th, f, ox)
    cx, cy, cz, th, f, ox = q
    d = np.array(p, float) - np.array([cx, cy, cz]); fw = np.array([np.cos(th), -np.sin(th), 0.0]); up = np.array([np.sin(th), np.cos(th), 0.0])
    zc = d @ fw; return W / 2 + ox + f * d[2] / zc, H / 2 - f * (d @ up) / zc, zc


def residuals(q):
    r = []
    for x in (-85, -60, -35, -10, 15, 40, 65, 90, 100):
        for z, a, b in ((-LZ, aL, bL), (LZ, aR, bR)):
            px, py, _ = proj((x, 0, z), q); r.append(px - (a * py + b))   # how far (horizontally) the projected side is from the picture's line
    r.append(3.0 * (proj((LX, 0, 0), q)[1] - Y_FAR)); r.append(3.0 * (proj((0, 0, 0), q)[1] - Y_MID))   # the far edge row and the centre line row (weighted: they must be exact)
    return np.array(r)


def x_at_row(row, q, z=0.0, y=0.0):   # the x along the table that is seen on a given row of the picture
    return brentq(lambda x: proj((x, y, z), q)[1] - row, q[0] + 5, 3000)


if __name__ == "__main__":
    best = None
    for cx in (-300, -200, -120):
        for cy in (90, 140, 200, 280):
            for th in (0.3, 0.5, 0.7):
                for f in (1100, 1700, 2500):
                    try: s = least_squares(residuals, [cx, cy, 0.0, th, f, 0.0], method="lm", max_nfev=600)
                    except Exception: continue
                    c = np.sqrt(np.mean(s.fun ** 2))
                    if best is None or c < best[0]: best = (c, s.x)
    c, q = best; cx, cy, cz, th, f, ox = q; k = 1280 / W
    print("rms %.3f px   camera x = %.2f, y = %.2f, z = %.2f cm   pitch %.6f rad (%.1f deg)   f %.1f px of the picture = %.1f px of the 1280 x 720 canvas   ox %.2f px = %.2f px of the canvas" % (c, cx, cy, cz, th, np.degrees(th), f, f * k, ox, ox * k))
    P = lambda p: tuple(round(float(v), 1) for v in proj(p, q)[:2])
    print("the surface's corners in the picture (far-left, far-right, near-left, near-right):", P((LX, 0, -LZ)), P((LX, 0, LZ)), P((-LX, 0, -LZ)), P((-LX, 0, LZ)))
    print("  the picture's far corners (side ridge x far edge): (%.1f, %.1f) (%.1f, %.1f)" % (aL * Y_FAR + bL, Y_FAR, aR * Y_FAR + bR, Y_FAR))
    # CHECKS
    for name, row in (("far light blue line", M["y_blue_far"]), ("near light blue line", M["y_blue_near"])):
        print("check: the %s (row %.2f) lies at x = %.1f cm (symmetric table: -L and +L)" % (name, row, x_at_row(row, q)))
    r = M["ring"]; xc_w = x_at_row(r["yc"], q); R_h = abs(proj((0, 0, 1), q)[0] - proj((0, 0, 0), q)[0])
    print("check: the red ring: its half width %.1f px = %.1f cm at the centre (the game's old ring had 15 cm), its half height %.1f px; the camera says a circle of R cm is %.2f px wide per cm and flat by %.3f" % (
        r["a"], r["a"] / R_h, r["b"], R_h, abs(proj((0, 0, 1), q)[1] - proj((0, 0, -1), q)[1]) / 2 / R_h if False else (proj((1, 0, 0), q)[1] - proj((-1, 0, 0), q)[1]) / 2 / R_h * -1))
    near = proj((-LX, 0, 0), q)[1]
    print("check: the symmetric model puts the near edge (x = -100) at row %.1f; the picture's slot ends at its lip, row %.2f, and the rail's inner top edge (a few cm higher than the foot of the wall) is the row %.2f" % (near, M["y_lip"], M["y_rail"]))
    xl = x_at_row(M["y_lip"], q); wc = xl + LX; hrail = (M["y_lip"] - M["y_rail"]) / abs((proj((xl, 4, 0), q)[1] - proj((xl, 0, 0), q)[1]) / 4)
    print("the foot of the near wall (the lip, row %.2f) is at x = %.2f cm of the symmetric model: the game's near half (x in -100 .. 0) is compressed to -%.1f .. 0: X' = x + HK_WC * (x / 100)^2 with HK_WC = %.1f (the far half is not touched); the rail is %.1f cm high" % (M["y_lip"], xl, -xl, wc, hrail))
    for gz, nm in ((19, "the game's goal half width"),):
        pn = [proj((-LX, 0, s * gz), q)[0] for s in (-1, 1)]; pf = [proj((LX, 0, s * gz), q)[0] for s in (-1, 1)]
        print("check: the goal (%s %d cm) would span x = %.0f .. %.0f at the near end and %.0f .. %.0f at the far end; the picture's slots: near ~ 673 .. 1012 (inside the rail), far ~ 755 .. 920" % (nm, gz, pn[0], pn[1], pf[0], pf[1]))
    print("HK_CAM = {x: %.3f, y: %.3f, z: %.3f, pitch: %.6f, f: %.2f, ox: %.3f}" % (cx, cy, cz, th, f * k, ox * k))
    print("HK_WC = %.2f" % wc)
