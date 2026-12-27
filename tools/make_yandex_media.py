#!/usr/bin/env python3
"""The Yandex Games draft's icon and cover -> store/yandex/ (run from the repo root: python3 tools/make_yandex_media.py).

icon-512.png       a square cut out of the owner's icon art (store/play/icon-art.png) INSIDE its golden frame: Yandex 8.3.3 wants no frame and no rounded corners
                   (the Play icon still shows where the frame's round corners were).
cover-800x470.png  the loading picture (tools/yandex/splash.webp: the logo without the English advertising line), cut to 800 : 470. No advertising words, no mosques of the Play feature picture (3.4.5)."""
import os
import cv2
import numpy as np
from PIL import Image, ImageFilter

OUT = "store/yandex"
BOX = (186, 78, 1154, 1046)          # the square inside the frame (icon-art.png is 1254 x 1254)
ARCS = [[(380, 0), (425, 7), (458, 24), (484, 50), (495, 72), (514, 122), (514, 0)], [(0, 0), (104, 0), (78, 12), (48, 17), (22, 30), (0, 50)]]   # what is left of the frame's round corners (in the 512 px icon): filled from the dark room around it


def icon():
    a = Image.open("store/play/icon-art.png").convert("RGB")
    im = np.array(a.crop(BOX))[:, :, ::-1].copy()
    k = im.shape[0] / 512
    m = np.zeros(im.shape[:2], np.uint8)
    for p in ARCS:
        cv2.fillPoly(m, [np.round(np.array(p) * k).astype(np.int32)], 255)
    fill = cv2.inpaint(im, m, 9, cv2.INPAINT_TELEA)
    soft = cv2.GaussianBlur(fill, (0, 0), 9)
    q = cv2.GaussianBlur(m, (0, 0), 5)[:, :, None].astype(np.float32) / 255
    out = np.where(m[:, :, None] > 0, soft * q + fill * (1 - q), fill).astype(np.uint8)
    Image.fromarray(out[:, :, ::-1]).resize((512, 512), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.0, 40, 2)).save(f"{OUT}/icon-512.png", optimize=True)


def cover():
    a = Image.open("tools/yandex/splash.webp").convert("RGB")
    w = round(a.size[1] * 800 / 470)
    x = (a.size[0] - w) // 2
    a.crop((x, 0, x + w, a.size[1])).resize((800, 470), Image.LANCZOS).filter(ImageFilter.UnsharpMask(0.8, 40, 2)).save(f"{OUT}/cover-800x470.png", optimize=True)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    icon()
    cover()
    for f in ("icon-512.png", "cover-800x470.png"):
        im = Image.open(f"{OUT}/{f}")
        print(f, im.size, im.mode, os.path.getsize(f"{OUT}/{f}") // 1024, "KB")
