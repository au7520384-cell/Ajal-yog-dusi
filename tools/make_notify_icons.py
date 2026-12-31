#!/usr/bin/env python3
"""The two icons of the phone reminders, made from the owner's picture:   python3 tools/make_notify_icons.py   (needs Pillow, numpy, scipy; writes android/res-notify/)

The owner (Dec 19) sent store/notify/8balls-owner.png, three glossy 8 balls: a white one (left), a small white one (middle), a gold one (right), and said "Manashularni qoy" (= "put these").
An Android notification can show two pictures, and they work differently:
  ic_stat_rb8 (drawable-*dpi PNGs, 24 dp)   the SMALL icon: the status bar at the top of the screen and the notification's header. Android draws it from its ALPHA ONLY,
                                            in white (status bar) or in the notification's colour (#E8B64A, android/capacitor.config.json), so a coloured picture
                                            cannot be shown there: it would be a plain white disc. It is made from the white ball of the picture: its white ring and
                                            its white 8 are kept, its black disc becomes the hole; the face is made round (the picture shows it a little from above)
                                            and fills 22 of the 24 dp (Android's 1 dp margin).
  rb8_notify_big (drawable-nodpi PNG)       the LARGE icon: in colour, on the right of the notification. It is the gold ball of the picture itself, cut out round on a
                                            transparent ground (SIZE px; Android scales it down to about 64 dp). The page gives it to every reminder (NF_BIG in index.html).
The picture is only ever made smaller. tools/test_notify_icons.py checks the result.
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "store", "notify", "8balls-owner.png")
OUT = os.path.join(ROOT, "android", "res-notify")
WHITE_BOX = (130, 130, 770, 770)    # the white ball in the 1774 x 887 picture
GOLD_BOX = (1010, 130, 1660, 780)   # the gold ball
GOLD_EDGE = (324, 290, 298, 288)    # its outer gold rim in GOLD_BOX: centre x, y, radius x, y (measured on the picture and drawn over it; its glow makes a fit by colour miss the top)
DENS = {"mdpi": 1.0, "hdpi": 1.5, "xhdpi": 2.0, "xxhdpi": 3.0, "xxxhdpi": 4.0}
SMALL_DP, FACE_DP = 24, 22          # the small icon's canvas, the ball's diameter on it
SIZE = 160                          # px, the large icon (shown about 64 dp big). Keep it small: Android packs it TWICE into a waiting reminder (4 bytes a pixel, not compressed), and a message between programs may hold about 1 MB at most;
                                    # at 256 (until Dec 31) that was 524 KB, now 205 KB. (The 256 px one DID arrive on Android 13, 14 and 15: it was not why the owner saw no reminders. README, "Dec 31"; .github/workflows/notify-test.yml)
HI = 960                            # px, the small icon is drawn this big first, then made smaller


def biggest(mask, k=0):
    lab, n = ndi.label(mask)
    sizes = ndi.sum(mask, lab, range(1, n + 1))
    return lab == np.argsort(sizes)[::-1][k] + 1


def ellipse(m):
    """centre and radii of a filled ellipse from its pixels (variance of a filled ellipse = r^2 / 4)"""
    ys, xs = np.nonzero(m)
    return xs.mean(), ys.mean(), 2 * np.sqrt(xs.var()), 2 * np.sqrt(ys.var())


def small_icon(pic):
    rgb = np.asarray(pic.crop(WHITE_BOX).convert("RGB")).astype(float)
    lum, sat = rgb.mean(2), rgb.max(2) - rgb.min(2)
    white = (lum > 140) & (sat < 70)              # the white parts (the blue glow and the black disc are left out)
    ring, eight = biggest(white, 0), biggest(white, 1)
    face = ndi.binary_fill_holes(ring)
    disc = ndi.binary_fill_holes(ndi.binary_opening((face & ~ring) | eight, iterations=2))
    fx, fy, frx, fry = ellipse(face)
    dx, dy, drx, dry = ellipse(disc)
    k = frx / fry                                 # the face's height is stretched by this: round
    c, R = HI / 2, HI * FACE_DP / SMALL_DP / 2    # the face on the big canvas
    v, u = np.mgrid[0:HI, 0:HI] + 0.5
    sx, sy = fx + (u - c) * frx / R, fy + (v - c) * frx / R / k   # each canvas pixel -> the picture
    inside = (u - c) ** 2 + (v - c) ** 2 <= R * R
    hole = ((sx - dx) / drx) ** 2 + ((sy - dy) / dry) ** 2 <= 1.0   # the black disc (in the picture's own coordinates)
    soft8 = ndi.gaussian_filter(eight.astype(float), 1.2)       # the 8 of the picture, its edge smoothed
    e8 = ndi.map_coordinates(soft8, [sy, sx], order=1) > 0.5
    a = (inside & ~hole) | (inside & e8)
    big = Image.fromarray((a * 255).astype(np.uint8))
    out = {}
    for d, f in DENS.items():
        px = round(SMALL_DP * f)
        alpha = big.resize((px, px), Image.LANCZOS)
        im = Image.new("RGBA", (px, px), (255, 255, 255, 0))
        im.putalpha(alpha)
        out[d] = im
    return out


def large_icon(pic):
    box = pic.crop(GOLD_BOX).convert("RGB")
    fx, fy, frx, fry = GOLD_EDGE
    side = int(2 * frx)
    sq = box.crop((round(fx - frx), round(fy - fry), round(fx + frx), round(fy + fry))).resize((side, side), Image.LANCZOS)   # made round
    v, u = np.mgrid[0:side, 0:side] + 0.5
    d = np.sqrt((u - side / 2) ** 2 + (v - side / 2) ** 2)
    alpha = np.clip((side / 2 - d) / 1.5, 0, 1)            # a soft 1.5 px edge
    im = sq.convert("RGBA")
    im.putalpha(Image.fromarray((alpha * 255).astype(np.uint8)))
    return im.resize((SIZE, SIZE), Image.LANCZOS)


def main():
    pic = Image.open(SRC)
    for d, im in small_icon(pic).items():
        p = os.path.join(OUT, "drawable-" + d, "ic_stat_rb8.png")
        os.makedirs(os.path.dirname(p), exist_ok=True)
        im.save(p, optimize=True)
        print(p, im.size)
    p = os.path.join(OUT, "drawable-nodpi", "rb8_notify_big.png")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    big = large_icon(pic)
    big.save(p, optimize=True)
    print(p, big.size, os.path.getsize(p), "bytes")


if __name__ == "__main__":
    main()
