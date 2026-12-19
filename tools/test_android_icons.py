#!/usr/bin/env python3
"""Tests of the Android launcher icon.   python3 tools/test_android_icons.py   (needs Pillow, about 10 s)

Dec 4: Google Play rejected the update ("Misleading Claims policy - App store listing mismatch: the installed icon or name differs from its store listing"): the installed icon was Capacitor's default blue X,
the listing's is the black 8 ball (since Dec 19 the owner's crowned 8 ball: tools/make_play_icon.py). Everything below is proved on the PIXELS of android/res-icons/ (the files the workflow copies into the app), not on a drawing of them:
  1  the 22 files are there with the right sizes (48 dp old icons, 108 dp adaptive layers; mdpi 1 px per dp ... xxxhdpi 4 px per dp) and nothing else is in the folder
  2  the folder is what tools/make_android_icons.py makes from store/play/icon-512.png TODAY, pixel for pixel: nobody painted over a layer, and a new listing icon without a re-run fails here
  3  the listing's icon is the web / PWA icon (icon-512.png): one picture on every surface, and it is not the old flame-framed icon-1024.png (the picture the shell used to ship)
  4  the old (Android 7) square icon IS the listing's picture, the round one is the same picture cut to a circle
  5  the adaptive icon (Android 8+: every phone that matters): the middle 72 dp of the 108 dp canvas is what a launcher shows through its mask (circle, squircle, rounded square ...);
     there the front layer is fully opaque and, over the back layer, it IS the listing's picture; the 8 ball (BALL of make_android_icons.py, checked on the picture's pixels) is inside the 66 dp safe circle; the front layer's outer edge fades out; the back layer is the same picture, blurred (as the generator blurs it)
  6  the adaptive XML is exactly the two mipmap layers (no inset, no colour, no drawable)
  7  the workflow copies the folder over the template's resources and runs the guard (tools/check_android_icons.py), and runs no capacitor-assets; the guard passes on the folder and FAILS on every way the
     installed icon was wrong (Capacitor's template left in, another file in a layer's place, a wrong app / launcher name, a manifest without the icon)
"""
import importlib.util
import os
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from PIL import Image, ImageChops, ImageFilter, ImageStat

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "android", "res-icons")
STORE = os.path.join(ROOT, "store", "play", "icon-512.png")
GUARD = os.path.join(ROOT, "tools", "check_android_icons.py")
WORKFLOW = os.path.join(ROOT, ".github", "workflows", "android.yml")
DENS = {"mdpi": 1.0, "hdpi": 1.5, "xhdpi": 2.0, "xxhdpi": 3.0, "xxxhdpi": 4.0}
ANDROID_NS = "{http://schemas.android.com/apk/res/android}"

passed = failed = 0


def ok(cond, msg):
    global passed, failed
    if cond:
        passed += 1
    else:
        failed += 1
        print("FAIL:", msg)


def load(path):
    return Image.open(path)


def mad(a, b, box=None):
    """mean absolute difference of two images (per channel, 0 - 255) over a box"""
    if box:
        a, b = a.crop(box), b.crop(box)
    return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / len(a.getbands())


def same_pixels(a, b):
    return a.size == b.size and ImageChops.difference(a.convert("RGBA"), b.convert("RGBA")).getbbox() is None


def expected_files():
    out = []
    for d in DENS:
        for f in ("ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png", "ic_launcher_background.png"):
            out.append("mipmap-%s/%s" % (d, f))
    out += ["mipmap-anydpi-v26/ic_launcher.xml", "mipmap-anydpi-v26/ic_launcher_round.xml"]
    return sorted(out)


def listing(root):
    out = []
    for d, _, fs in os.walk(root):
        for f in fs:
            out.append(os.path.relpath(os.path.join(d, f), root).replace(os.sep, "/"))
    return sorted(out)


# ---------------------------------------------------------------------------- 1: the files and their sizes
have, want = listing(RES), expected_files()
ok(have == want, "android/res-icons holds %s, expected %s" % (sorted(set(have) ^ set(want)), "exactly the 22 files"))
for d, k in DENS.items():
    for f in ("ic_launcher.png", "ic_launcher_round.png"):
        im = load(os.path.join(RES, "mipmap-" + d, f))
        ok(im.size == (round(48 * k), round(48 * k)), "%s/%s is %s, 48 dp = %d px" % (d, f, im.size, round(48 * k)))
    for f in ("ic_launcher_foreground.png", "ic_launcher_background.png"):
        im = load(os.path.join(RES, "mipmap-" + d, f))
        ok(im.size == (round(108 * k), round(108 * k)), "%s/%s is %s, 108 dp = %d px" % (d, f, im.size, round(108 * k)))
store = load(STORE).convert("RGB")
ok(store.size == (512, 512), "the listing's icon is %s, Play wants 512 x 512" % (store.size,))
ok(os.path.getsize(STORE) < 1024 * 1024, "the listing's icon is over 1 MB (Play's limit)")

# ---------------------------------------------------------------------------- 2: it is what the generator makes from the listing's icon today
spec = importlib.util.spec_from_file_location("make_android_icons", os.path.join(ROOT, "tools", "make_android_icons.py"))
mai = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mai)
tmp = tempfile.mkdtemp(prefix="icons_")
try:
    mai.OUT = os.path.join(tmp, "res-icons")
    n = mai.make()
    ok(n == 22, "the generator says it wrote %d files, expected 22" % n)
    ok(listing(mai.OUT) == want, "the generator writes another set of files than the committed one")
    stale = [f for f in want if f.endswith(".png") and not same_pixels(load(os.path.join(mai.OUT, f)), load(os.path.join(RES, f)))]
    ok(not stale, "committed pictures differ from what tools/make_android_icons.py makes from store/play/icon-512.png now: %s (run it again)" % stale[:3])
    for f in ("mipmap-anydpi-v26/ic_launcher.xml", "mipmap-anydpi-v26/ic_launcher_round.xml"):
        ok(open(os.path.join(mai.OUT, f), encoding="utf-8").read() == open(os.path.join(RES, f), encoding="utf-8").read(), f + " differs from the generator's")
finally:
    shutil.rmtree(tmp, ignore_errors=True)

# ---------------------------------------------------------------------------- 3: one picture on every surface; not the old one
web = load(os.path.join(ROOT, "icon-512.png")).convert("RGB")
ok(same_pixels(store, web), "the listing's icon is not the web / PWA icon (icon-512.png): the picture changed in one place only")
old = load(os.path.join(ROOT, "icon-1024.png")).convert("RGB").resize((512, 512), Image.LANCZOS)
ok(mad(store, old) > 20, "the listing's icon looks like the old flame-framed icon-1024.png (mad %.1f)" % mad(store, old))

# ---------------------------------------------------------------------------- the ball: mai.BALL is the 8 ball of the listing's picture (measure it again after a new picture)
bx, by, br = mai.BALL; sp = store.load()
def dark_share(pts):
    pts = [(int(round(x)), int(round(y))) for x, y in pts if 0 <= x < 512 and 0 <= y < 512]
    return sum(1 for x, y in pts if max(sp[x, y]) < 60) / float(max(1, len(pts)))
inside = {s: dark_share([(bx + s[0] * br * f / 100.0, by + s[1] * br * f / 100.0) for f in range(75, 98)]) for s in ((-1, 0), (1, 0), (0, 1))}
outside = {s: dark_share([(bx + s[0] * br * f / 100.0, by + s[1] * br * f / 100.0) for f in range(104, 116)]) for s in ((-1, 0), (1, 0))}
ok(all(v >= 0.7 for v in inside.values()), "BALL %s is not the 8 ball: its rim inside (75 - 97 %% of the radius: left, right, down; a reflection is allowed) is not the black ball %s" % (mai.BALL, inside))
ok(all(v <= 0.3 for v in outside.values()), "BALL %s is not the 8 ball: just outside it (104 - 115 %%, left and right) is still black %s" % (mai.BALL, outside))

# ---------------------------------------------------------------------------- 4: the old icons (Android 7)
for d, k in DENS.items():
    px = round(48 * k)
    sq = load(os.path.join(RES, "mipmap-" + d, "ic_launcher.png")).convert("RGBA")
    rd = load(os.path.join(RES, "mipmap-" + d, "ic_launcher_round.png")).convert("RGBA")
    want_sq = store.resize((px, px), Image.LANCZOS)
    ok(mad(sq.convert("RGB"), want_sq) <= 0.6, "%s: ic_launcher.png is not the listing's picture (mad %.2f)" % (d, mad(sq.convert("RGB"), want_sq)))
    ok(sq.getchannel("A").getextrema() == (255, 255), "%s: ic_launcher.png has transparent pixels" % d)
    a = rd.getchannel("A")
    ok(a.getpixel((0, 0)) == 0 and a.getpixel((px - 1, px - 1)) == 0 and a.getpixel((px // 2, px // 2)) == 255, "%s: the round icon is not cut to a circle" % d)
    transparent = sum(1 for v in a.tobytes() if v < 128) / float(px * px)
    ok(abs(transparent - (1 - 3.14159265 / 4)) < 0.03, "%s: the round icon's cut-off share is %.3f, a circle cuts 0.215" % (d, transparent))
    ok(mad(rd.convert("RGB"), sq.convert("RGB"), (px // 4, px // 4, 3 * px // 4, 3 * px // 4)) <= 0.5, "%s: the round icon's picture is not the square's" % d)

# ---------------------------------------------------------------------------- 5: the adaptive icon
for d, k in DENS.items():
    px = round(108 * k)
    fg = load(os.path.join(RES, "mipmap-" + d, "ic_launcher_foreground.png"))
    bg = load(os.path.join(RES, "mipmap-" + d, "ic_launcher_background.png"))
    ok(fg.mode == "RGBA", "%s: the front layer has no alpha channel (%s)" % (d, fg.mode))
    ok(bg.mode == "RGB", "%s: the back layer is not opaque RGB (%s)" % (d, bg.mode))
    fg = fg.convert("RGBA")
    lo = int(round(18 * k)); hi = px - lo                       # the middle 72 dp
    win = (lo, lo, hi, hi)
    ok(fg.getchannel("A").crop(win).getextrema() == (255, 255), "%s: the front layer is not fully opaque in the middle 72 dp (alpha %s)" % (d, fg.getchannel("A").crop(win).getextrema()))
    comp = bg.convert("RGBA"); comp.alpha_composite(fg); comp = comp.convert("RGB")
    w = int(round(mai.AW * k)); x0 = (px - w) // 2
    ref = Image.new("RGB", (px, px), (0, 0, 0)); ref.paste(store.resize((w, w), Image.LANCZOS), (x0, x0))
    err = mad(comp, ref, win)
    ok(err <= 0.6, "%s: what a launcher shows (middle 72 dp) is not the listing's picture (mad %.2f)" % (d, err))
    # the picture is as wide as 78 dp, in the middle, and its edge fades out (only a zoom / shift animation reaches it)
    a = fg.getchannel("A")
    ok(a.getpixel((0, 0)) == 0 and a.getpixel((px - 1, px - 1)) == 0 and a.getpixel((x0 - 1, px // 2)) == 0, "%s: the front layer is not transparent outside the picture" % d)
    ok(a.getpixel((x0, px // 2)) <= 64, "%s: the picture's edge does not fade out (alpha %d)" % (d, a.getpixel((x0, px // 2))))
    ok(abs(w / k - 78) < 1.0, "%s: the picture is %.1f dp wide, not 78" % (d, w / k))
    # the 8 ball (mai.BALL, measured on the listing's picture: checked on the pixels above, at "the ball") stays inside the 66 dp circle that launchers ask for (and so inside a circle mask's 36 dp)
    bx, by, br = mai.BALL; sc = w / 512.0; c = (px - 1) / 2.0
    reach = (((x0 + bx * sc) - c) ** 2 + ((x0 + by * sc) - c) ** 2) ** 0.5 / k + br * sc / k
    ok(reach <= 33.0, "%s: the 8 ball reaches %.1f dp from the centre, the safe circle is 33 dp" % (d, reach))
    ok(br * sc / k >= 18.0, "%s: the 8 ball is only %.1f dp of radius (too small to read on a phone)" % (d, br * sc / k))
    # the back layer: the same picture, blurred, over the whole canvas
    want_bg = store.resize((px, px), Image.LANCZOS)
    ms = lambda im: ImageStat.Stat(im).mean
    ok(all(abs(x - y) <= 8 for x, y in zip(ms(bg), ms(want_bg))), "%s: the back layer's colours are not the picture's (%s vs %s)" % (d, [round(v) for v in ms(bg)], [round(v) for v in ms(want_bg)]))
    ok(mad(bg, want_bg) > 2, "%s: the back layer is not blurred (mad %.2f)" % (d, mad(bg, want_bg)))
    blurred = want_bg.filter(ImageFilter.GaussianBlur(px * mai.BLUR))
    ok(mad(bg, blurred) < 3, "%s: the back layer is not the picture blurred (mad %.2f against it)" % (d, mad(bg, blurred)))

# ---------------------------------------------------------------------------- 6: the adaptive icon's XML
texts = []
for f in ("ic_launcher.xml", "ic_launcher_round.xml"):
    p = os.path.join(RES, "mipmap-anydpi-v26", f)
    t = open(p, encoding="utf-8").read(); texts.append(t)
    root = ET.parse(p).getroot()
    kids = {c.tag: c.attrib.get(ANDROID_NS + "drawable") for c in root}
    ok(root.tag == "adaptive-icon", f + " is not an <adaptive-icon>")
    ok(kids == {"background": "@mipmap/ic_launcher_background", "foreground": "@mipmap/ic_launcher_foreground"}, "%s holds %s, not our two mipmap layers" % (f, kids))
    ok("inset" not in t and "@color" not in t and "@drawable" not in t and "monochrome" not in t, f + " has an inset / colour / drawable / monochrome (the layers are real 108 dp canvases)")
ok(texts[0] == texts[1], "ic_launcher.xml and ic_launcher_round.xml differ")

# ---------------------------------------------------------------------------- 7: the workflow and the guard
wf = open(WORKFLOW, encoding="utf-8").read()
lines = [ln.strip() for ln in wf.splitlines() if not ln.strip().startswith("#")]
code = "\n".join(lines)
ok("capacitor-assets" not in code, "the workflow still runs capacitor-assets (it leaves the template's blue X as the adaptive icon)")
i_add = code.find("npx cap add android")
i_rm = code.find("rm -rf android/app/src/main/res/mipmap-*")
i_cp = code.find("cp -r res-icons/. android/app/src/main/res/")
i_guard = code.find("python3 ../tools/check_android_icons.py res-icons android/app/src/main/res")
ok(0 <= i_add < i_rm < i_cp < i_guard, "workflow order is wrong: cap add %d, rm %d, cp %d, guard %d (must be increasing)" % (i_add, i_rm, i_cp, i_guard))
ok("drawable/ic_launcher_background.xml" in code and "drawable-v24/ic_launcher_foreground.xml" in code, "the workflow does not remove the template's drawable launcher layers")
ok("ic_launcher" in code.split("royal-billiard-8-aab")[0].split("bundleRelease")[-1], "the workflow does not list the launcher icons inside the bundle")
rd = open(os.path.join(ROOT, "android", "README.md"), encoding="utf-8").read()
ok("npx capacitor-assets" not in rd, "android/README.md still tells to run npx capacitor-assets (the build line must be the workflow's: res-icons copied + the guard)")
ok("cp -r res-icons/. android/app/src/main/res/" in rd and "check_android_icons.py" in rd, "android/README.md's build line does not copy res-icons and run the guard")
ok(not os.path.exists(os.path.join(ROOT, "android", "assets", "icon-only.png")), "android/assets/icon-only.png (the old flame art) is still in the repo")

PROJECT = '''<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:icon="@mipmap/ic_launcher" android:label="@string/app_name" android:roundIcon="@mipmap/ic_launcher_round" android:theme="@style/AppTheme">
        <activity android:name=".MainActivity" android:label="@string/title_activity_main" android:launchMode="singleTask">
        </activity>
    </application>
</manifest>
'''


def project(tmpdir):
    """a project the way the workflow leaves it: the template's own files + ours copied over"""
    main = os.path.join(tmpdir, "app", "src", "main"); res = os.path.join(main, "res")
    os.makedirs(os.path.join(res, "values"))
    open(os.path.join(main, "AndroidManifest.xml"), "w", encoding="utf-8").write(PROJECT)
    open(os.path.join(res, "values", "strings.xml"), "w", encoding="utf-8").write('<resources>\n    <string name="app_name">Royal Billiard 8</string>\n    <string name="title_activity_main">Royal Billiard 8</string>\n</resources>\n')
    open(os.path.join(res, "values", "ic_launcher_background.xml"), "w", encoding="utf-8").write('<resources><color name="ic_launcher_background">#FFFFFF</color></resources>\n')
    shutil.copytree(RES, res, dirs_exist_ok=True)
    return main, res


def guard(res):
    p = subprocess.run([sys.executable, "-I", GUARD, RES, res], capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


def mutate(name, fn, expect):
    d = tempfile.mkdtemp(prefix="proj_")
    try:
        main, res = project(d)
        fn(main, res)
        code_, out = guard(res)
        ok(code_ == 1 and expect in out, "the guard %s: exit %d, output %r (wanted exit 1 with %r)" % (name, code_, out[:200], expect))
    finally:
        shutil.rmtree(d, ignore_errors=True)


d0 = tempfile.mkdtemp(prefix="proj_")
try:
    main0, res0 = project(d0)
    c0, out0 = guard(res0)
    ok(c0 == 0 and "android icons ok" in out0, "the guard fails on a good project: %r" % out0[:200])
finally:
    shutil.rmtree(d0, ignore_errors=True)


def put(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "wb").write(data)


mutate("lets the template's front layer stay", lambda m, r: put(os.path.join(r, "mipmap-xxhdpi", "ic_launcher_foreground.png"), b"capacitor"), "not ours")
mutate("lets the template's drawable front layer stay (the blue X)", lambda m, r: put(os.path.join(r, "drawable-v24", "ic_launcher_foreground.xml"), b"<vector/>"), "launcher")
mutate("lets a drawable launcher background stay", lambda m, r: put(os.path.join(r, "drawable", "ic_launcher_background.xml"), b"<vector/>"), "launcher")
mutate("lets an extra webp launcher icon stay", lambda m, r: put(os.path.join(r, "mipmap-hdpi", "ic_launcher.webp"), b"x"), "not ours")
mutate("accepts a missing picture", lambda m, r: os.remove(os.path.join(r, "mipmap-xhdpi", "ic_launcher_round.png")), "missing")
mutate("accepts an adaptive icon with an inset", lambda m, r: put(os.path.join(r, "mipmap-anydpi-v26", "ic_launcher.xml"), b'<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><foreground><inset android:drawable="@mipmap/ic_launcher_foreground" android:inset="16.7%"/></foreground></adaptive-icon>'), "ic_launcher.xml")
mutate("accepts another app name", lambda m, r: put(os.path.join(r, "values", "strings.xml"), b'<resources><string name="app_name">My App</string><string name="title_activity_main">Royal Billiard 8</string></resources>'), "app_name")
mutate("accepts another launcher (activity) name", lambda m, r: put(os.path.join(r, "values", "strings.xml"), b'<resources><string name="app_name">Royal Billiard 8</string><string name="title_activity_main">Billiard</string></resources>'), "title_activity_main")
mutate("accepts a literal wrong label", lambda m, r: put(os.path.join(m, "AndroidManifest.xml"), PROJECT.replace("@string/title_activity_main", "Pool").encode()), "'Pool'")
mutate("accepts a manifest without any label on the activity", lambda m, r: put(os.path.join(m, "AndroidManifest.xml"), PROJECT.replace(' android:label="@string/title_activity_main"', "").encode()), "no android:label")
mutate("accepts a manifest without the round icon", lambda m, r: put(os.path.join(m, "AndroidManifest.xml"), PROJECT.replace(' android:roundIcon="@mipmap/ic_launcher_round"', "").encode()), "roundIcon")
mutate("accepts a manifest with another icon", lambda m, r: put(os.path.join(m, "AndroidManifest.xml"), PROJECT.replace('android:icon="@mipmap/ic_launcher"', 'android:icon="@drawable/splash"').encode()), "android:icon")

print("%d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)
