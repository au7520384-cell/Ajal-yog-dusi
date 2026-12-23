#!/usr/bin/env python3
"""Y8's Media tab: cuts the raw pictures of tools/make_y8_shots.js to Y8's exact sizes and composes the promo pictures (the game's own art + a real table + the logo).
   python3 tools/y8_media_pack.py <raw dir> <out dir> <dir of the built Y8 package>      (docs.y8.com, "Media": no menus, no addresses, no badges, no bars, nothing stretched)"""
import sys, os, json, subprocess, tempfile
from PIL import Image
RAW, OUT, SITE = [os.path.abspath(a) for a in sys.argv[1:4]]; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CUT = json.load(open(os.path.join(ROOT, "tools", "y8_media_pack.json")))   # which raw picture goes where
os.makedirs(OUT, exist_ok=True)
raw = lambda n: Image.open(os.path.join(RAW, n + ".png")).convert("RGB")
def save(im, name, limit):
    for q in (95, 92, 88, 84, 78):
        p = os.path.join(OUT, name + ".jpg"); im.save(p, quality=q, subsampling=0, optimize=True)
        if os.path.getsize(p) < limit: break
    print(name, im.size, os.path.getsize(p) // 1024, "KB")
for i, (n, x, y, w) in enumerate(CUT["standard"], 1):   # 4:3, cut out of the 2560x1440 picture (never squeezed)
    save(raw(n).crop((x, y, x + w, y + round(w * 0.75))).resize((760, 570), Image.LANCZOS), f"standard-{i}-760x570", 2e6)
for i, n in enumerate(CUT["wide"], 1): save(raw(n).resize((1280, 720), Image.LANCZOS), f"widescreen-{i}-1280x720", 5e6)

tmp = tempfile.mkdtemp()
def table(n):   # the table alone: in the raw picture it is x 243..2385, y 197..1412. The little trophy count on the upper left rail is covered with the rail's own ornament (its right half, mirrored)
    im = raw(n); im.paste(im.crop((1562, 199, 1638, 230)).transpose(Image.FLIP_LEFT_RIGHT), (990, 199)); p = os.path.join(tmp, n + ".png"); im.crop((243, 197, 2385, 1412)).save(p); return p
    im = raw(n); a = im.crop((960, 1604 - 240, 1100, 1604 - 190)).transpose(Image.FLIP_TOP_BOTTOM); im.paste(a, (960, 190)); p = os.path.join(tmp, n + ".png"); im.crop((246, 194, 2394, 1410)).save(p); return p
LOGO = os.path.join(ROOT, "art", "login_logo.webp"); BG = {"hall": SITE + "/img/433f46dd150a70.webp", "night": os.path.join(ROOT, "art", "login_bg_istanbul.webp")}
CSS = """*{margin:0}body{width:%(w)dpx;height:%(h)dpx;overflow:hidden;position:relative;background:#05060f}
.bg{position:absolute;inset:-20px;background-size:cover;filter:brightness(%(dim)s) saturate(1.15)}
.st{position:absolute;left:0;right:0;top:0;bottom:0;perspective:%(per)dpx;perspective-origin:50%% %(po)s}
.tb{position:absolute;left:50%%;top:%(ty)dpx;width:%(tw)dpx;height:%(th)dpx;margin-left:-%(hw)dpx;transform:%(tr)s;border-radius:%(rad)dpx;overflow:hidden;box-shadow:0 40px 90px 20px #000c,0 0 130px %(glow)s}
.tb img{position:absolute;left:0;top:0;width:100%%;height:100%%}
.tb.v img{width:%(th)dpx;height:%(tw)dpx;transform-origin:0 0;transform:translateX(%(tw)dpx) rotate(90deg)}
.sh{position:absolute;inset:0;background:radial-gradient(ellipse at 50%% 45%%,transparent 45%%,#0009),linear-gradient(#0008,transparent 45%%)}
.lg{position:absolute;left:50%%;top:%(ly)dpx;width:%(lw)dpx;margin-left:-%(lh)dpx;filter:drop-shadow(0 0 34px #ffb02c88) drop-shadow(0 10px 16px #000c)}"""
jobs = []
for i, o in enumerate(CUT["promo"]):
    w, h = o["size"]; v = o.get("v", 0); tw = o["tw"]; th = round(tw * (2142 / 1215 if v else 1215 / 2142))
    d = dict(w=w, h=h, dim=o.get("dim", ".8"), per=o["per"], po=o.get("po", "20%"), ty=o["ty"], tw=tw, th=th, hw=tw // 2, tr=o["tr"], rad=round(tw * (0.055 if v else 0.031)), glow=o.get("glow", "#ffb02c66"), ly=o["ly"], lw=o["lw"], lh=o["lw"] // 2)
    tb = f'<div class="st"><div class="tb{" v" if v else ""}"><img src="file://{table(o["t"])}"></div></div>' if o.get("t") else ""
    p = os.path.join(tmp, f"p{i}.html"); open(p, "w").write(f'<!doctype html><html lang="en"><style>{CSS % d}</style><body><div class="bg" style="background-image:url(file://{BG[o["bg"]]});background-position:{o.get("bp", "50% 50%")}"></div>{tb}<div class="sh"></div><img class="lg" src="file://{LOGO}"></body></html>')
    jobs.append([p, w, h, os.path.join(tmp, o["name"] + ".png")])
js = os.path.join(tmp, "r.js"); open(js, "w").write("""const{chromium}=require("playwright");(async()=>{const b=await chromium.launch();for(const[p,w,h,o]of JSON.parse(process.argv[2])){const k=w<1000?2:1,c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:k}),q=await c.newPage();await q.goto("file://"+p);await q.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));await q.waitForTimeout(150);await q.screenshot({path:o});await c.close()}await b.close()})()""")
subprocess.run(["node", js, json.dumps(jobs)], check=True)
for (p, w, h, o), c in zip(jobs, CUT["promo"]): save(Image.open(o).convert("RGB").resize((w, h), Image.LANCZOS), f'{c["name"]}-{w}x{h}', 2e6 if w == 760 else 5e6)
