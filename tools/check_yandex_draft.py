"""checks store/yandex/ (the texts, pictures and the video of the Yandex Games draft) against the draft's own limits:  python3 tools/check_yandex_draft.py"""
import json, os, re, subprocess, sys
R = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "store", "yandex"); bad = []
def ok(c, w, x=""): bad.append(w) if not c else None; print(("ok   " if c else "FAIL ") + w, x)
D = json.load(open(os.path.join(R, "draft.json"), encoding="utf-8")); LIM = {"title": (1, 50), "short": (1, 70), "description": (100, 1000), "howto": (100, 1000), "seo": (50, 160), "keywords": (1, 100)}
for l, t in D.items():
    for k, (a, b) in LIM.items(): ok(a <= len(t[k]) <= b, f"{l} {k}: {a}..{b}", len(t[k]))
    ok(t["title"] == "Royal Billiard 8", f"{l}: the same name everywhere (5.x)"); ok(len(set(t.values())) == len(t), f"{l}: no text twice (5.11)")
    ok(t["keywords"] == t["keywords"].lower() and all(x.strip() for x in t["keywords"].split(",")), f"{l}: keywords in small letters, commas between them")
    ok(t["seo"][-1] in ".!" and not re.search(r"[(=/\\+_]", t["seo"]), f"{l}: the search text ends with . or ! and has no refused sign"); ok("royal" not in (t["short"] + t["seo"]).lower(), f"{l}: no name of the game in the short texts")
    allt = " ".join(v for k, v in t.items() if k != "title"); ok(not re.search(r"бесплатн|лучш|\bтоп\b|\bfree\b|\bbest\b|ücretsiz|en iyi|\bbedava\b|онлайн|\bonline\b|çevrimiçi|https?:|www\.|казино|casino|kumar", allt, re.I), f"{l}: no advertising words, no address, nothing the package does not have")
    ok(not re.search(r"[A-ZА-ЯЁÇĞİÖŞÜ]{5,}", allt), f"{l}: no word in capitals")
from PIL import Image
for f, s in (("icon-512.png", (512, 512)), ("cover-800x470.png", (800, 470))):
    im = Image.open(os.path.join(R, f)); ok(im.size == s and im.format == "PNG" and im.mode == "RGB", f"{f}: {s}, PNG, no transparency", (im.size, im.mode))
for l in ("", "en/", "tr/"):   # the words on the pictures are the game's own: a set for each language
  for d in ("desktop", "mobile"):
    fs = sorted(l + x for x in os.listdir(os.path.join(R, l)) if x.startswith(d)); ok(2 <= len(fs) <= 10, f"{l}{d}: 2 to 10 pictures", len(fs))
    for f in fs: im = Image.open(os.path.join(R, f)); ok(im.size == (1920, 1080), f"{f}: 1920 x 1080 (16:9, the long side 1280..2560)", im.size)
for name, a, b in (("gameplay.mp4", 16, 9), ("en/gameplay.mp4", 16, 9), ("tr/gameplay.mp4", 16, 9), ("gameplay_vertical.mp4", 9, 16)):   # the upright one is optional in the draft (tools/make_yandex_vertical.py)
    v = os.path.join(R, name); p = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", v], capture_output=True, text=True).stdout or "{}")
    if not p.get("streams"): ok(False, name + " is there"); continue
    s = next(x for x in p["streams"] if x["codec_type"] == "video"); ok(s["width"] * b == s["height"] * a and s["height"] >= 400, f"{name}: {a}:{b}, 400 px high or more", (s["width"], s["height"]))
    ok(float(p["format"]["duration"]) <= 28 and os.path.getsize(v) <= 100 * 1048576, name + ": 28 s, 100 MB at most", (p["format"]["duration"], os.path.getsize(v)))
print("FAILED" if bad else "all good", len(bad)); sys.exit(bool(bad))
