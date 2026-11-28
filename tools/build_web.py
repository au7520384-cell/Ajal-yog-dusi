#!/usr/bin/env python3
"""Light static build of the game for free static hosting (Cloudflare Pages / GitHub Pages / Netlify):
index.html with every embedded picture moved to img/<hash>.<ext> (the page drops from ~35 MB to a few MB, pictures load only when the game shows them),
the game server stays on Render (CONFIG.server) and only answers API / WebSocket calls.
Usage: python3 tools/build_web.py [out_dir]   (default: ./web_site)   Optional: SQUEEZE=1 (smaller pictures, as in build_crazy.py)
The game server of this repo serves the build in ./web itself (server/server.js, same origin, pictures cached for a year, a stale build is ignored):
   SAME_ORIGIN=1 INLINE_UNDER=6000 NO_ZIP=1 python3 tools/build_web.py web      <- run it after every change of index.html, then commit web/
SAME_ORIGIN=1 keeps the API on the same host (the default build points it at CONFIG.server, for Cloudflare Pages); INLINE_UNDER=N leaves pictures smaller than N bytes inside index.html
(fewer files); NO_ZIP=1 skips the zip; UZ_HTML=1 keeps the Uzbek static text in the page's HTML (by default it is English: tools/portal_html.py). The file .src holds the hash of the index.html the build was made from (the server compares it)."""
import os, re, sys, hashlib, base64, shutil, zipfile, subprocess
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, "web_site"))
src = open(os.path.join(root, "index.html"), encoding="utf-8").read()
def sub(old, new):
    global src
    assert src.count(old) == 1, ("patch target not found exactly once", old[:80], src.count(old))
    src = src.replace(old, new)
# the page lives on another host than the API: the API / WebSocket base is always CONFIG.server
if not os.environ.get("SAME_ORIGIN"): sub('const sameOrigin = location.protocol.startsWith("http") && !ON_PORTAL;', 'const sameOrigin = false;   // static build: the game server is CONFIG.server')
# the static build tells which commit it was made from (Settings, bottom: "page abc1234"): the owner can see whether the page he runs is the new one (Cloudflare builds for a few minutes after a push and serves the old page meanwhile)
if not os.environ.get("SAME_ORIGIN"):
    ver = (os.environ.get("WORKERS_CI_COMMIT_SHA") or "")[:7]
    if not ver:
        try: ver = subprocess.run(["git", "rev-parse", "--short=7", "HEAD"], cwd=root, capture_output=True, text=True, timeout=15).stdout.strip()
        except Exception: ver = ""
    sub('const PAGE_VER = "";', 'const PAGE_VER = "%s";' % re.sub(r"[^0-9a-f]", "", ver.lower()))
SRC_HASH = hashlib.sha1(open(os.path.join(root, "index.html"), "rb").read()).hexdigest()
INLINE_UNDER = int(os.environ.get("INLINE_UNDER", "0"))
# HD pack (tools/build_hd.py): web/hd/<hash>.webp is the sharper copy of img/<hash>.<ext> (the store always lives in ./web/hd, whatever out_dir is). A picture that has one is always a file
# (never left inside the page), so the service worker can swap it.
HD_STORE = os.path.join(root, "web", "hd"); HD_SET = {f[:-5] for f in os.listdir(HD_STORE) if f.endswith(".webp")} if os.path.isdir(HD_STORE) else set()
IMGS = {}
EXT = {"webp": "webp", "png": "png", "jpeg": "jpg", "jpg": "jpg", "gif": "gif"}
def _file(m):
    mt, raw = m.group(1), base64.b64decode(m.group(2))
    hh = hashlib.sha1(raw).hexdigest()[:14]
    if len(raw) < INLINE_UNDER and hh not in HD_SET: return m.group(0)
    name = "img/" + hh + "." + EXT[mt]
    IMGS[name] = raw
    return name
src = re.sub(r"data:image/(webp|png|jpeg|jpg|gif);base64,([A-Za-z0-9+/=]+)", _file, src)
# the table-rail / cue-art tables hold bare base64 WebP strings ("UklGR..."): files as well (the page turns a path or base64 into a source with W64())
def _bare(m):
    raw = base64.b64decode(m.group(1))
    hh = hashlib.sha1(raw).hexdigest()[:14]
    if len(raw) < INLINE_UNDER and hh not in HD_SET: return m.group(0)
    name = "img/" + hh + ".webp"
    IMGS[name] = raw
    return '"' + name + '"'
src = re.sub(r'"(UklGR[A-Za-z0-9+/=]{300,})"', _bare, src)
# sounds and the little video: files too (decoded / played only when needed; fetch() and <video> take a path as well as a data: address)
AUD = {}
def _media(m):
    raw = base64.b64decode(m.group(2)); name = "a/" + hashlib.sha1(raw).hexdigest()[:14] + "." + {"audio/wav": "wav", "audio/mpeg": "mp3"}.get(m.group(1), "mp4")
    AUD[name] = raw
    return name
src = re.sub(r"data:(audio/wav|audio/mpeg|video/mp4);base64,([A-Za-z0-9+/=]+)", _media, src)
# The HTML the browser (and an ad network's crawler: Y8, Nov 16, "Google judges the page from its HTML ... Uzbek isn't a supported publisher language, so AdX declines") reads is English; the Uzbek static labels
# are put back by the page itself when it starts, so players see exactly what they saw before (tools/portal_html.py). UZ_HTML=1 keeps the plain page (tools/test_portal_html.js compares the two).
sys.path.insert(0, os.path.join(root, "tools")); import portal_html
if os.environ.get("UZ_HTML") and not portal_html.plain_allowed(out): sys.exit("UZ_HTML=1 (Uzbek labels in the HTML) is for the tests only: the output folder must be in the temp folder. A page for the website, Telegram, the app or a portal is always English (CLAUDE.md).")
if not os.environ.get("UZ_HTML"):
    src, _moved = portal_html.english_static(src); _left = portal_html.leftover(src)
    if _left or _moved < 50: sys.exit(f"the page's HTML is not English: {_moved} pieces moved, left over: {_left[:5]}")
    print("static text moved out of the markup:", _moved, "(lang=en)")
KEEP = out.rstrip("/") + ".hd_keep"; HD_DIR = os.path.join(out, "hd")
if os.path.abspath(HD_STORE).startswith(out.rstrip("/") + os.sep) and os.path.isdir(HD_STORE):   # the store is inside the folder that is about to be rebuilt: set it aside
    if os.path.isdir(KEEP): shutil.rmtree(KEEP)
    shutil.move(HD_STORE, KEEP); HD_FROM = KEEP
else: HD_FROM = HD_STORE
if os.path.isdir(out): shutil.rmtree(out)
os.makedirs(os.path.join(out, "img")); os.makedirs(os.path.join(out, "a"))
open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(src)
open(os.path.join(out, ".src"), "w").write(SRC_HASH)
for n, raw in list(IMGS.items()) + list(AUD.items()): open(os.path.join(out, n), "wb").write(raw)
HASHES = {n[4:].rsplit(".", 1)[0] for n in IMGS}
if os.path.isdir(HD_FROM):
    os.makedirs(HD_DIR, exist_ok=True); stale = 0
    for f in os.listdir(HD_FROM):   # an HD copy whose picture is not in the page any more is dropped
        if f[:-5] in HASHES:
            (shutil.move if HD_FROM == KEEP else shutil.copy)(os.path.join(HD_FROM, f), os.path.join(HD_DIR, f))
        else: stale += 1
    if HD_FROM == KEEP: shutil.rmtree(KEEP)
    if stale: print("dropped", stale, "HD copies of pictures that are not in the page any more")
for f in ["sw.js", "manifest.webmanifest", "icon.svg", "favicon-48.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png"]:
    shutil.copy(os.path.join(root, f), os.path.join(out, f))
# The 3D Wizard Chess page (README "The 3D Wizard Chess in the game"): the Board games row opens wizard-chess/index.html in a frame and looks for wizard-chess/ok.json first. The Telegram Mini App's page does NOT come from the
# Render server: it is Cloudflare's static build of THIS folder (wrangler.jsonc: python3 tools/build_web.py web_site), so without these three files the game finds no 3D page there and shows the flat board (the owner's screenshot, Nov 24).
WZ_SRC = os.path.join(root, "wizard-chess")
if os.path.isdir(WZ_SRC):
    os.makedirs(os.path.join(out, "wizard-chess"))
    for f in sorted(os.listdir(WZ_SRC)): shutil.copy(os.path.join(WZ_SRC, f), os.path.join(out, "wizard-chess", f))
# The 3D table tennis (README "Table tennis in 3D"): three.js and the three models of tt3d/, fetched by the page when the table tennis list opens (without them it draws the flat picture). The Telegram page comes from
# Cloudflare's static build of this folder too, so they are copied here like the wizard-chess ones.
TT_SRC = os.path.join(root, "tt3d")
if os.path.isdir(TT_SRC):
    os.makedirs(os.path.join(out, "tt3d"))
    for f in sorted(os.listdir(TT_SRC)): shutil.copy(os.path.join(TT_SRC, f), os.path.join(out, "tt3d", f))
# Cloudflare Pages / Netlify header rules: the hashed pictures never change
open(os.path.join(out, "_headers"), "w").write("/img/*\n  Cache-Control: public, max-age=31536000, immutable\n/hd/*\n  Cache-Control: public, max-age=31536000, immutable\n  Access-Control-Allow-Origin: *\n/assets.json\n  Cache-Control: no-store\n  Access-Control-Allow-Origin: *\n/a/*\n  Cache-Control: public, max-age=31536000, immutable\n/tt3d/*\n  Cache-Control: public, max-age=31536000, immutable\n/index.html\n  Cache-Control: no-cache\n/\n  Cache-Control: no-cache\n/wizard-chess/ok.json\n  Cache-Control: no-store\n")
# the list of every picture / sound with its size: the page downloads them with a progress bar on the first visit (and only the new ones after an update)
import json
files = sorted((n, len(raw)) for n, raw in list(IMGS.items()) + list(AUD.items()))
hd = sorted((n, os.path.getsize(os.path.join(HD_DIR, n[4:].rsplit(".", 1)[0] + ".webp"))) for n in IMGS if os.path.exists(os.path.join(HD_DIR, n[4:].rsplit(".", 1)[0] + ".webp")))   # [base name, size of its HD copy]
man = {"v": hashlib.sha1("".join(n for n, _ in files).encode()).hexdigest()[:12], "files": files}
if hd: man["hd"] = {"v": hashlib.sha1("".join(n + str(sz) for n, sz in hd).encode()).hexdigest()[:12], "files": hd}   # [base name, size of its HD copy]: the HD copy of img/<h>.<ext> is hd/<h>.webp
open(os.path.join(out, "assets.json"), "w").write(json.dumps(man, separators=(",", ":")))
size = os.path.getsize(os.path.join(out, "index.html"))
assert size < 25 * 1024 * 1024, "index.html is over the 25 MiB per-file limit of Cloudflare Pages"
z = out.rstrip("/") + ".zip"
if not os.environ.get("NO_ZIP"):
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
        for dp, dn, fn in os.walk(out):
            for f in fn:
                p = os.path.join(dp, f); zf.write(p, os.path.relpath(p, out))
print(len(IMGS), "pictures,", sum(map(len, IMGS.values())), "bytes,", len(AUD), "sounds / videos,", sum(map(len, AUD.values())), "bytes; index.html", size, "bytes ->", out, *(["and", z, os.path.getsize(z)] if os.path.exists(z) and not os.environ.get("NO_ZIP") else []))
