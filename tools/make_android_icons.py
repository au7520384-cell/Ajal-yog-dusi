#!/usr/bin/env python3
"""The Android launcher icon of the app, made from the picture of the Google Play listing:   python3 tools/make_android_icons.py   (needs Pillow; writes android/res-icons/)

WHY (Dec 4, Play Console rejected the update: "Misleading Claims policy - App store listing mismatch: your app's installed icon or name differs from its store listing", Hi-res icon vs Launch / On Device Icon):
the listing's hi-res icon is store/play/icon-512.png (then the black 8 ball with an orange glow on a blue swirl; since Dec 19 the owner's crowned 8 ball, made by tools/make_play_icon.py; the web icons icon-512.png / icon-192.png are the same picture), but the INSTALLED app showed
something else. android/assets/ held only icon-only.png and that was ANOTHER picture (the dark flame-framed icon made for the Facebook page, icon-1024.png); with only icon-only.png `capacitor-assets` makes the old
square / round PNGs (Android 7) and leaves the ADAPTIVE icon (Android 8+: every phone that matters) as the Capacitor template made it: its default blue "X" on white. Its adaptive layers are also made small (48 dp
layers shown at 72 dp: soft), so the workflow no longer runs it: the resources are made HERE, from the listing's picture, committed in android/res-icons/ (the same tree as android/app/src/main/res/) and
copied over the template's by the workflow (.github/workflows/android.yml), which then runs tools/check_android_icons.py (it fails the build if the installed icon is not exactly these files).

What is made (dp = density-independent pixel; mdpi 1 px, hdpi 1.5, xhdpi 2, xxhdpi 3, xxxhdpi 4):
  mipmap-*/ic_launcher.png, ic_launcher_round.png   48 dp   the old icons (Android 7 = our minSdk 24 only): the listing's picture itself; the round one cut to a circle
  mipmap-*/ic_launcher_foreground.png               108 dp  the adaptive icon's front layer (transparent around): the listing's picture AW dp wide in the middle, its edge faded out over the last FADE dp
  mipmap-*/ic_launcher_background.png               108 dp  the back layer: the same picture over the whole canvas, blurred (a launcher that zooms or shifts the icon only ever shows more of the same picture)
  mipmap-anydpi-v26/ic_launcher.xml, ic_launcher_round.xml   the adaptive icon (background + foreground, no inset: the layers are real 108 dp canvases)
The adaptive icon is a 108 dp canvas of which every launcher shows the middle 72 dp through its own mask (circle, squircle, rounded square ...) and asks that what matters stay inside the middle 66 dp circle.
The picture is 3 dp wider than the 72 dp window on each side (AW = 78 dp): whatever the mask, the window shows nothing but the listing's picture (tools/test_android_icons.py proves it on the pixels).
What matters must stay inside the 66 dp circle: BALL is the 8 ball of the listing's picture (Dec 19, the crowned 8 ball: centre x, y and radius in px of the 512 px picture, measured on it; the test checks
both that it IS the ball on the pixels and that it lies inside the 66 dp circle: about 24 dp of radius, within 26 dp of the centre). The crown on it reaches 38 dp above the centre, so a circle mask trims the
crown's top tips (the owner saw this in the preview before he said yes). A NEW listing picture needs BALL measured again (the test fails until it is). Pictures are only ever made SMALLER than the 512 px source (432 px is the biggest layer).
"""
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "store", "play", "icon-512.png")
OUT = os.path.join(ROOT, "android", "res-icons")
DENS = {"mdpi": 1.0, "hdpi": 1.5, "xhdpi": 2.0, "xxhdpi": 3.0, "xxxhdpi": 4.0}
AW = 78.0       # dp: the listing's picture, as wide as this, in the middle of the 108 dp canvas
FADE = 3.0      # dp: its edge fades out over this much (outside the 72 dp window: only a launcher's zoom / shift animation can reach it)
BLUR = 0.05     # of the canvas: the radius of the back layer's blur
BALL = (260, 268, 156)   # px of the 512 px listing picture: the 8 ball's centre x, y and radius (the crowned 8 ball of Dec 19)
XML = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
"""


def layers(art, px):
    """(background, foreground) of the adaptive icon at px x px (px = 108 dp)."""
    k = px / 108.0
    bg = art.resize((px, px), Image.LANCZOS).filter(ImageFilter.GaussianBlur(px * BLUR))
    w = int(round(AW * k)); x0 = (px - w) // 2; f = FADE * k
    pic = art.resize((w, w), Image.LANCZOS).convert("RGBA")
    # the edge: alpha = distance to the nearest edge / f (1 from f in, 0 at the very edge)
    a = Image.new("L", (w, w), 255); ad = a.load(); fi = max(1.0, f)
    for y in range(w):
        dy = min(y, w - 1 - y)
        for x in range(w):
            d = min(dy, x, w - 1 - x)
            if d < fi: ad[x, y] = int(round(255 * (d + 0.5) / fi)) if d + 0.5 < fi else 255
    pic.putalpha(a)
    fg = Image.new("RGBA", (px, px), (0, 0, 0, 0)); fg.alpha_composite(pic, (x0, x0))
    return bg.convert("RGB"), fg


def legacy(art, px):
    sq = art.resize((px, px), Image.LANCZOS).convert("RGBA")
    big = Image.new("L", (px * 4, px * 4), 0); ImageDraw.Draw(big).ellipse((0, 0, px * 4 - 1, px * 4 - 1), fill=255)
    rd = sq.copy(); rd.putalpha(big.resize((px, px), Image.LANCZOS))
    return sq, rd


def make():
    art = Image.open(SRC).convert("RGB")
    assert art.size == (512, 512), art.size
    n = 0
    for d, k in DENS.items():
        dd = os.path.join(OUT, "mipmap-" + d); os.makedirs(dd, exist_ok=True)
        sq, rd = legacy(art, int(round(48 * k)))
        sq.save(os.path.join(dd, "ic_launcher.png"), optimize=True); rd.save(os.path.join(dd, "ic_launcher_round.png"), optimize=True)
        bg, fg = layers(art, int(round(108 * k)))
        bg.save(os.path.join(dd, "ic_launcher_background.png"), optimize=True); fg.save(os.path.join(dd, "ic_launcher_foreground.png"), optimize=True); n += 4
    dd = os.path.join(OUT, "mipmap-anydpi-v26"); os.makedirs(dd, exist_ok=True)
    for f in ("ic_launcher.xml", "ic_launcher_round.xml"):
        open(os.path.join(dd, f), "w", encoding="utf-8", newline="\n").write(XML); n += 1
    return n


if __name__ == "__main__":
    print(make(), "files in", OUT)
