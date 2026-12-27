#!/usr/bin/env python3
"""tools/yandex/splash.webp + bg.webp: two pictures of the game for the Yandex Games package. From index.html (the loading picture and shop_bg, the room behind most menus):
the English line under the name on the loading picture is replaced with stars (8.2.3: every text in the player's language), the bundles of dollars and the decanters in the room are painted over (3.7: nothing that looks like real money; 2.7).
python3 tools/make_yandex_pics.py   (only when one of the two pictures changes in index.html)"""
import base64, os, re, numpy as np, cv2
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(root, "index.html"), encoding="utf-8").read()

def pic(start):   # the data: picture that follows the text `start`
    i = src.index(start) + len(start); j = src.index(",", i) + 1; k = re.compile(r"[^A-Za-z0-9+/=]").search(src, j).start()
    return cv2.imdecode(np.frombuffer(base64.b64decode(src[j:k]), np.uint8), cv2.IMREAD_COLOR)

def save(name, im, q): cv2.imwrite(os.path.join(root, "tools/yandex", name), im, [cv2.IMWRITE_WEBP_QUALITY, q]); print(name, im.shape[1], "x", im.shape[0], os.path.getsize(os.path.join(root, "tools/yandex", name)) // 1024, "KB")

# ---- the loading picture
im = pic('<div id="boot" style="background-image:url('); assert im.shape[:2] == (720, 1280), im.shape
star = im[466:520, 270:324].copy()
band = np.zeros(im.shape[:2], np.uint8); cv2.fillPoly(band, [np.array([[330, 470], [480, 466], [638, 463], [800, 465], [955, 470], [955, 516], [800, 511], [638, 508], [480, 511], [330, 516]])], 255)
m = ((im.max(axis=2) > 78) & (band > 0)).astype(np.uint8) * 255; m = cv2.dilate(m, np.ones((9, 9), np.uint8)) & band
im = cv2.inpaint(im, m, 7, cv2.INPAINT_TELEA)
s = cv2.GaussianBlur(im, (0, 0), 5); a = cv2.GaussianBlur((cv2.erode(band, np.ones((5, 5), np.uint8)) / 255).astype(np.float32), (0, 0), 2)[..., None]; im = (im * (1 - a) + s * a).astype(np.uint8)
hsv = cv2.cvtColor(star, cv2.COLOR_BGR2HSV); gold = ((star[..., 2] > 95) & (star[..., 2].astype(int) > star[..., 0].astype(int) + 25)).astype(np.uint8) * 255
gold = cv2.morphologyEx(gold, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)); n, lab, st, _ = cv2.connectedComponentsWithStats(gold); gold = (lab == 1 + st[1:, cv2.CC_STAT_AREA].argmax()).astype(np.uint8) * 255
for cx, cy, k in ((411, 491, .8), (525, 489, .8), (638, 487, .8), (751, 489, .8), (865, 491, .8)):
    w = int(54 * k); st_, al = cv2.resize(star, (w, w), interpolation=cv2.INTER_AREA), cv2.resize(gold, (w, w), interpolation=cv2.INTER_AREA).astype(np.float32)[..., None] / 255
    y, x = cy - w // 2, cx - w // 2; im[y:y + w, x:x + w] = (im[y:y + w, x:x + w] * (1 - al) + st_ * al).astype(np.uint8)
save("splash.webp", im, 90)

# ---- the room behind the menus
im = pic('"shop_bg":"'); H, W = im.shape[:2]; assert (W, H) == (2526, 1664), (W, H)
def felt(poly):   # things on the cloth: covered with the cloth around them (a smooth fill + its own grain)
    m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [np.array(poly)], 255); x, y, w, h = cv2.boundingRect(np.array(poly)); p = 60
    x0, y0, x1, y1 = max(0, x - p), max(0, y - p), min(W, x + w + p), min(H, y + h + p); part, pm = im[y0:y1, x0:x1], m[y0:y1, x0:x1]; k = 4
    small = cv2.resize(part, None, fx=1 / k, fy=1 / k, interpolation=cv2.INTER_AREA); sm = cv2.resize(pm, (small.shape[1], small.shape[0]), interpolation=cv2.INTER_NEAREST); sm = cv2.dilate(sm, np.ones((3, 3), np.uint8))
    fill = cv2.GaussianBlur(cv2.inpaint(small, sm, 12, cv2.INPAINT_NS), (0, 0), 4); fill = cv2.resize(fill, (part.shape[1], part.shape[0]), interpolation=cv2.INTER_CUBIC).astype(np.float32)
    rnd = np.random.default_rng(8).normal(0, 1.6, part.shape[:2] + (1,)); a = cv2.GaussianBlur(cv2.dilate(pm, np.ones((9, 9), np.uint8)).astype(np.float32) / 255, (0, 0), 5)[..., None]
    im[y0:y1, x0:x1] = np.clip(part * (1 - a) + (fill + rnd) * a, 0, 255).astype(np.uint8)
felt([[765, 1300], [930, 1222], [1030, 1230], [1108, 1262], [1135, 1300], [1125, 1366], [955, 1402], [765, 1360]])
felt([[495, 1470], [620, 1405], [800, 1395], [928, 1430], [945, 1540], [680, 1572], [495, 1510]])
def rub(x0, y0, x1, y1):
    m = np.zeros((H, W), np.uint8); m[y0:y1, x0:x1] = 255; im[:] = cv2.inpaint(im, m, 9, cv2.INPAINT_TELEA)
rub(528, 762, 666, 880); rub(1930, 762, 2050, 880)
save("bg.webp", im, 86)
