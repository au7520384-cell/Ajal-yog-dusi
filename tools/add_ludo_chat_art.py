#!/usr/bin/env python3
"""The Ludo chat's 3D stickers from the owner's sticker sheet (tools/art/ludo_stickers.gif, Dec 11: 9 frames, one sticker each, on a transparent ground:
"5 ta animatsiyali stikerlarni 6 chidagini o'rniga qo'y" = "put the 5 animated stickers in place of the 6th", the 6th being our chat window).

python3 tools/add_ludo_chat_art.py [sheet.gif]

Each frame is cut to its sticker (the bounding box of its opaque pixels), given a few pixels of air, scaled (with premultiplied alpha, so the GIF's hard
1-bit edge comes out smooth) to at most 320 px and stored as WebP: IMG.ldst_<id>. They go into index.html between /*LDST_ART*/ ... /*LDST_ART_END*/
(a second run replaces them). Needs Pillow."""
import base64, io, os, re, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "tools", "art", "ludo_stickers.gif")
IDS = ["wave", "heart", "like", "joy", "cool", "love", "plead", "angry", "party"]   # the sheet's order: 👋 ❤️ 👍 😂 😎 😍 🥺 😡 🥳
MAX = 320

g = Image.open(SRC); assert g.n_frames == len(IDS), "the sheet has 9 frames"
ent = []
for i, k in enumerate(IDS):
    g.seek(i); f = g.convert("RGBA"); x0, y0, x1, y1 = f.getbbox(); pad = 6
    im = f.crop((max(0, x0 - pad), max(0, y0 - pad), min(f.width, x1 + pad), min(f.height, y1 + pad)))
    sc = min(1, MAX / max(im.size)); w, h = max(1, round(im.width * sc)), max(1, round(im.height * sc))
    im = im.convert("RGBa").resize((w, h), Image.LANCZOS).convert("RGBA")
    b = io.BytesIO(); im.save(b, "WEBP", quality=88, method=6)
    ent.append('"ldst_%s": "data:image/webp;base64,%s"' % (k, base64.b64encode(b.getvalue()).decode())); print(k, im.size, len(b.getvalue()))
    if os.environ.get("LDST_DRY"): os.makedirs(os.environ["LDST_DRY"], exist_ok=True); im.save(os.path.join(os.environ["LDST_DRY"], k + ".png"))
if os.environ.get("LDST_DRY"): sys.exit(0)
block = "/*LDST_ART*/Object.assign(IMG, {%s});/*LDST_ART_END*/" % ", ".join(ent)
p = os.path.join(ROOT, "index.html"); s = open(p, encoding="utf-8").read()
if "/*LDST_ART*/" in s: s = re.sub(r"/\*LDST_ART\*/.*?/\*LDST_ART_END\*/", lambda m: block, s, flags=re.S)
else:
    i = s.index("\nconst IMG = {"); j = s.index("\n", i + 1)
    s = s[:j + 1] + block + "\n" + s[j + 1:]
open(p, "w", encoding="utf-8").write(s); print("index.html updated")
