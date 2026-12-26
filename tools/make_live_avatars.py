#!/usr/bin/env python3
"""The 60 living avatars (the owner, Dec 26: "put the avatars of the 3rd, 4th and 5th picture in place of the old 50, animated, at a premium level"; the look-alikes and the two that were only a billiard ball are left out).
    python3 tools/make_live_avatars.py            puts them into index.html (IMG.ga20 .. ga79, GAX, LAV) and their 512 px copies into web/hd/
Then: rebuild web/ (CLAUDE.md section 1) and node tools/test_live_avatars.js.
What it reads, art/avatars_dec26/:
  hd/<n>.webp   512 x 512, the finished picture (sheet - place in the owner's sheet)
  ax/<n>.webp   512 x 256: left half = the background with the character painted out (it burns / flows by itself), right = the character's outline (128 x 128 at 256,0); red = what sways (hair, feathers, cloth), green and blue = how near each point is, so the head can turn (128 x 128 at 384,0); the billiard ball without its figure (128 x 128 at 384,128)
  data.json     for every avatar, in thousandths of the picture: f face [x, y, half width, half height, chin y], e eyes that blink [x, y, half width as a vector, how far up and down the lids are, how much skin the lid has], g eyes that glow [x, y, r],
                l dark glasses [x, y, rx, ry], b the ball [x, y, r], lb where its figure lies [x, y, size on the sphere, 1 / 2 = cut off at the right / left edge], bs 1 = the ball is held in a hand (it turns, but does not hop), s gems that catch the light [x, y, size],
                j a jaw [x, y, half width, how high the mouth is, how far it opens], m the mouth that smiles [x, y, half width], mv its way of waiting (MV in index.html), k its four antics, one after another (ACT in index.html), top how far it may rise,
                p parts that move by themselves [kind, x1, y1, x2, y2, radius, soft edge, ...]: c a cue, h a hand / hat / ear, b a heart, k a finger over the ball that stays where it is, w the background [kind, strength, particles, colour]
  order.json    which avatar has which number: 420 .. 479
How the pictures were made (tools/avatars/*.py, kept for the next change; they need the sheets sheet3..5.webp and the models named in them): cut, sharpened 4 x with Real-ESRGAN, outlines from two finders and by hand (ann.py), backgrounds filled in (plate.py); depth, sway, the ball's figure, the antics (depth.py, prep2.py, prep3.py, lab_el.py, data3.py)."""
import os, re, io, sys, json, base64, hashlib
from PIL import Image
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); art = os.path.join(root, "art", "avatars_dec26"); page = os.path.join(root, "index.html"); hd = os.path.join(root, "web", "hd")
order = json.load(open(os.path.join(art, "order.json"))); data = json.load(open(os.path.join(art, "data.json"))); assert len(order) == 60 == len(set(order)) == len(data)
rd = lambda *p: open(os.path.join(art, *p), "rb").read()
src = open(page, encoding="utf-8").read(); big = 0
def b64(raw): return "data:image/webp;base64," + base64.b64encode(raw).decode()
for k, n in enumerate(order):
    im = Image.open(io.BytesIO(rd("hd", n + ".webp"))).convert("RGB"); assert im.size == (512, 512)
    o = io.BytesIO(); im.resize((256, 256), Image.LANCZOS).save(o, "WEBP", quality=80, method=6); raw = o.getvalue(); big += len(raw); key = "ga%d" % (20 + k)
    m = re.search(r'"%s":\s?"data:image/webp;base64,[A-Za-z0-9+/=]+"' % key, src)
    if m: src = src[:m.start()] + '"%s":"%s"' % (key, b64(raw)) + src[m.end():]
    else:
        p = re.search(r'"ga%d":\s?"data:image/webp;base64,[A-Za-z0-9+/=]+"' % (19 + k), src); src = src[:p.end()] + ',"%s":"%s"' % (key, b64(raw)) + src[p.end():]
    open(os.path.join(hd, hashlib.sha1(raw).hexdigest()[:14] + ".webp"), "wb").write(rd("hd", n + ".webp"))
def line(name, val):
    global src
    new = "const %s = %s;" % (name, val); m = re.search(r"^const %s = .*;$" % name, src, re.M)
    if m: src = src[:m.start()] + new + src[m.end():]
    else: i = src.index("\nconst VFX = (() => {") + 1; src = src[:i] + new + "\n" + src[i:]
line("LAV", json.dumps([data[n] for n in order], separators=(",", ":"))); line("GAX", json.dumps([b64(rd("ax", n + ".webp")) for n in order], separators=(",", ":")))
open(page, "w", encoding="utf-8").write(src); print("60 avatars:", big, "bytes in the page +", sum(len(rd("ax", n + ".webp")) for n in order), "outlines and backgrounds")
