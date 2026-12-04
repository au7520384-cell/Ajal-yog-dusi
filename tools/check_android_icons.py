#!/usr/bin/env python3
"""The installed icon of the Android app must be the Google Play listing's icon.   python3 tools/check_android_icons.py <android/res-icons> <android/android/app/src/main/res>

The workflow (.github/workflows/android.yml, step "Capacitor + Android project") copies android/res-icons/ (made from store/play/icon-512.png by tools/make_android_icons.py) over the Capacitor template's
resources and then runs this: it exits 1, and the build stops, unless
  - every file of android/res-icons/ is in the project, byte for byte;
  - nothing else that is a launcher icon is left in it (the template's default blue "X" was what Play found on Dec 4: "Misleading Claims - App store listing mismatch"; icons in drawable* are not allowed at all);
  - the adaptive icon is the two mipmap layers, no inset (the layers are real 108 dp canvases), and the manifest uses @mipmap/ic_launcher and @mipmap/ic_launcher_round;
  - the app's name (strings.xml app_name) is the listing's: Royal Billiard 8.
Python standard library only (it runs on the GitHub runner)."""
import hashlib
import os
import re
import sys

NAME = "Royal Billiard 8"       # the name of the app in the Play listing = the launcher label
ALLOWED_EXTRA = {"values/ic_launcher_background.xml"}   # the template's colour, referenced by nothing once the adaptive icon is ours


def files(root):
    out = {}
    for d, _, fs in os.walk(root):
        for f in fs:
            p = os.path.join(d, f)
            out[os.path.relpath(p, root).replace(os.sep, "/")] = p
    return out


def sha(p):
    return hashlib.sha1(open(p, "rb").read()).hexdigest()


def main(src, res):
    bad = []
    S, R = files(src), files(res)
    if len(S) < 20: bad.append("android/res-icons holds only %d files (22 expected): run tools/make_android_icons.py" % len(S))
    for rel, p in sorted(S.items()):
        if rel not in R: bad.append("missing in the project: " + rel)
        elif sha(p) != sha(R[rel]): bad.append("not ours (another file is in its place): " + rel)
    for rel in sorted(R):
        if os.path.basename(rel).startswith("ic_launcher") and rel not in S and rel not in ALLOWED_EXTRA:
            bad.append("a launcher icon that is not ours is left in the project: " + rel)
        if re.match(r"drawable", rel) and "launcher" in rel:
            bad.append("a launcher drawable is left in the project: " + rel)
    for f in ("ic_launcher.xml", "ic_launcher_round.xml"):
        rel = "mipmap-anydpi-v26/" + f
        if rel in R:
            x = open(R[rel], encoding="utf-8").read()
            if "@mipmap/ic_launcher_background" not in x or "@mipmap/ic_launcher_foreground" not in x or "inset" in x or "@color/" in x or "@drawable/" in x:
                bad.append("the adaptive icon is not our two mipmap layers: " + rel)
    mf = os.path.join(os.path.dirname(res.rstrip("/")), "AndroidManifest.xml")
    if os.path.exists(mf):
        m = open(mf, encoding="utf-8").read()
        for a in ('android:icon="@mipmap/ic_launcher"', 'android:roundIcon="@mipmap/ic_launcher_round"'):
            if a not in m: bad.append("AndroidManifest.xml lacks " + a)
    else:
        bad.append("no AndroidManifest.xml next to the resources: " + mf)
    sx = os.path.join(res, "values", "strings.xml")
    if os.path.exists(sx):
        m = re.search(r'<string name="app_name">([^<]*)</string>', open(sx, encoding="utf-8").read())
        if not m or m.group(1) != NAME: bad.append("the app's name is %r, the listing's is %r" % (m and m.group(1), NAME))
    else:
        bad.append("no values/strings.xml")
    if bad:
        print("ANDROID ICON CHECK FAILED:\n  " + "\n  ".join(bad))
        return 1
    print("android icons ok: %d files are the listing's picture (%s), name %r" % (len(S), hashlib.sha1("".join(sorted(sha(p) for p in S.values())).encode()).hexdigest()[:10], NAME))
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(__doc__); sys.exit(2)
    sys.exit(main(sys.argv[1], sys.argv[2]))
