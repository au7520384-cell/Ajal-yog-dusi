#!/usr/bin/env python3
"""The Yandex Games zip:  python3 tools/build_yandex.py [out_dir]  -> bilyard8-yandex.zip (index.html + img/ + a/, unpacked in out_dir)
An offline build (no game server, no other host) on the Yandex Games SDK: README, "Yandex Games". The changes of the page: tools/yandex_page.py + tools/yandex/."""
import os, re, sys, shutil, subprocess, zipfile
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(root, "tools")); import portal_html, yandex_page
out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, "yandex_site"))
env = dict(os.environ, INLINE_UNDER="6000", NO_ZIP="1"); env.pop("SAME_ORIGIN", None); env.pop("UZ_HTML", None)
tmp = out + "_light"
subprocess.check_call([sys.executable, os.path.join(root, "tools", "build_web.py"), tmp], env=env, cwd=root, stdout=subprocess.DEVNULL)
html = yandex_page.no_hosts(yandex_page.patch(yandex_page.labels_back(open(os.path.join(tmp, "index.html"), encoding="utf-8").read())))
html, moved = portal_html.english_static(html); left = portal_html.leftover(html)
if left or moved < 40 or not re.search(r'<html\b[^>]*\blang="en"', html[:2000], re.I): sys.exit(f"the Yandex page's HTML is not English: {moved} pieces moved, left over: {left[:5]}")
if os.path.isdir(out): shutil.rmtree(out)
os.makedirs(out); n = size = 0
for d in ("img", "a"):   # only the files the page names
    os.makedirs(os.path.join(out, d))
    for f in sorted(os.listdir(os.path.join(tmp, d))):
        if d + "/" + f in html: shutil.copy(os.path.join(tmp, d, f), os.path.join(out, d, f)); n += 1
        else: print("not used:", d + "/" + f, os.path.getsize(os.path.join(tmp, d, f)))
open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(html); shutil.copy(os.path.join(root, "icon.svg"), os.path.join(out, "icon.svg")); 
for f in ("cards", "splash", "bg"): shutil.copy(os.path.join(root, "tools", "yandex", f + ".webp"), os.path.join(out, "img", "yx_" + f + ".webp"))   # the package's own pictures (tools/make_yandex_cards.py, make_yandex_pics.py)
for f in sorted(os.listdir(os.path.join(root, "tools", "yandex"))):   # the pictures without the word inside them (tools/make_yandex_blank.py)
    if f.startswith("blank_"): shutil.copy(os.path.join(root, "tools", "yandex", f), os.path.join(out, "img", "yx_" + f[6:])); n += 1
shutil.rmtree(tmp)
yandex_page.check_files(out)
z = os.path.join(root, "bilyard8-yandex.zip")
with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
    for dp, dn, fn in os.walk(out):
        for f in sorted(fn): p = os.path.join(dp, f); size += os.path.getsize(p); zf.write(p, os.path.relpath(p, out))
print(f"static text moved out of the markup: {moved}; {n + 5} files, {size / 1048576:.1f} MB unpacked (the limit is 100), zip {os.path.getsize(z) / 1048576:.1f} MB -> {z}")
