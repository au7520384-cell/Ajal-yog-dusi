#!/usr/bin/env python3
"""The app's icon, made from the owner's picture:   python3 tools/make_play_icon.py   (needs Pillow; from the repo root), then   python3 tools/make_android_icons.py   (the Android launcher icon)

Dec 19: the owner's new icon picture is store/play/icon-art.png (1254 x 1254: the black 8 ball wearing a gold crown, the 3 and 1 balls and a cue on green felt, in a rounded GOLD FRAME on black).
Google Play draws the listing's icon through its own rounded mask and asks for a full square without a frame or rounded corners; a phone's launcher cuts the adaptive icon to a circle / squircle.
With the frame left in, Play showed an icon inside an icon (a black rim around the gold frame) and a launcher showed bits of the frame at the edges. So the frame is cut away:
  - the square is cut C px in from each side (the frame's inner edge is about 66 - 72 px in);
  - the frame's rounded inner corners still reach into that square: the art is kept inside a rounded square (inset C, radius R) and the corners are filled with the inner art stretched over the whole square
    and blurred (the same idea as the adaptive icon's back layer); Play's own mask (radius 20 %) cuts almost all of that fill away.
The owner saw this result (Play, circle and squircle previews) and said yes ("Ha").
Written: store/play/icon-512.png (Play's Hi-res icon) and the web / PWA icons that are the same picture (icon-512.png, icon-192.png, apple-touch-icon.png, favicon-48.png).
NOT icon.svg (the Royal Billiard 8 logo) and not icon-1024.png (the old flame-framed picture, kept only for the Facebook page).
"""
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "store", "play", "icon-art.png")
C = 78       # px of the 1254 px picture: cut away from each side (the gold frame)
R = 310      # px: the radius of the rounded square the art is kept in (the frame's inner corners lie outside it)
OUT = {"store/play/icon-512.png": 512, "icon-512.png": 512, "icon-192.png": 192, "apple-touch-icon.png": 180, "favicon-48.png": 48}


def frameless():
    im = Image.open(SRC).convert("RGB"); w = im.size[0]
    assert im.size == (1254, 1254), im.size
    m = Image.new("L", (w * 4, w * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle((C * 4, C * 4, (w - C) * 4 - 1, (w - C) * 4 - 1), radius=R * 4, fill=255)
    m = m.resize((w, w), Image.LANCZOS).filter(ImageFilter.GaussianBlur(7))
    fill = im.crop((C + 40, C + 40, w - C - 40, w - C - 40)).resize((w, w), Image.LANCZOS).filter(ImageFilter.GaussianBlur(28))
    return Image.composite(im, fill, m).crop((C, C, w - C, w - C))


def make():
    art = frameless(); n = 0
    for rel, px in OUT.items():
        art.resize((px, px), Image.LANCZOS).save(os.path.join(ROOT, rel), optimize=True); n += 1
    return n


if __name__ == "__main__":
    print(make(), "icons from", SRC)
