#!/usr/bin/env bash
# The game's files for the iPhone app (Capacitor WKWebView):  bash tools/build_ios.sh   -> ios/www/
# The same light build as the Android app (tools/build_android.sh): API = CONFIG.server, English HTML (CLAUDE.md, section 1), no card payments (Apple wants its own In-App Purchase for digital goods).
# What is different on an iPhone: the page's address is capacitor://localhost (Apple does not let an app use http/https for its own files), so
#   - the 3D chess page, refused on anything that is not http(s) (a file:// page), is allowed on capacitor: too
#   - there is no service worker, so the HD picture pack (served by sw.js) does not run yet
#   - ios/page/iphone.css and iphone.js are put in: the camera hole and the round corners of an iPhone, and one drawing fault of iOS
# IOS_TEST=1: the page of the simulator test: tools/ios_selftest.js is put in and the server is IOS_SERVER (default http://localhost:8790, the repo's own server on the same Mac). Never ship that one.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=ios/www
INLINE_UNDER=6000 NO_ZIP=1 python3 tools/build_web.py "$OUT"
rm -rf "$OUT/hd" "$OUT.hd_keep"
python3 - <<'PY'
import json, os, re, sys
sys.path.insert(0, "tools"); sys.dont_write_bytecode = True
import ios_cq
p = "ios/www/assets.json"; m = json.load(open(p)); m.pop("hd", None); open(p, "w").write(json.dumps(m, separators=(",", ":")))
f = "ios/www/index.html"; s = open(f, encoding="utf-8").read()
assert re.search(r'<html\b[^>]*\blang="en"', s[:2000]) and "window.__SEN=" in s, "the app's HTML must be English (lang=en, the Uzbek labels in window.__SEN): CLAUDE.md"
def sub(a, b):
    global s
    n = s.count(a); assert n == 1, (n, a[:80]); s = s.replace(a, b)
sub("const CARD_PAY = true,", "const CARD_PAY = false,")
sub('if (!/^https?:$/.test(location.protocol)) { WZ.ok = false; WZ.why = "file"; return; }', 'if (!/^(https?|capacitor):$/.test(location.protocol)) { WZ.ok = false; WZ.why = "file"; return; }')
s = ios_cq.fix(s)   # cqw / cqh inside a zoomed box: iOS counts the zoom twice
inj = ""
av = os.environ.get("APP_VER", "").strip()
if av: inj += "<script>window.__APP_VER=" + json.dumps(av) + ";</script>"
if os.environ.get("IOS_TEST"):
    s = s.replace("https://billiard8.onrender.com", os.environ.get("IOS_SERVER", "http://localhost:8790"))
    inj += "<script>" + open("tools/ios_selftest.js", encoding="utf-8").read().replace("</script", "<\\/script") + "</script>"
inj = "<script>" + open("ios/page/iphone.js", encoding="utf-8").read().replace("</script", "<\\/script") + "</script>" + inj
assert s.count("<head>") == 1; s = s.replace("<head>", "<head>" + inj)
h = s.index("</head>"); assert s.rfind("</style>", 0, h) > 0; s = s[:h] + "<style>" + open("ios/page/iphone.css", encoding="utf-8").read() + "</style>" + s[h:]
open(f, "w", encoding="utf-8").write(s)
print("ios/www ready", "(SIMULATOR TEST page)" if os.environ.get("IOS_TEST") else "")
PY
du -sh "$OUT"
