#!/usr/bin/env python3
"""The VS (search) screen of a 9-ball venue shows a gold "9-BALL" badge under the venue's logo (the venue line #vsCity is hidden on that screen,
so the "9-ball · " prefix of Dec 11 was not seen). Run once from the repo root; it refuses to run twice."""
import sys
p = "index.html"; s = open(p, encoding="utf-8").read()
if ".vsLogo .lg9{" in s: sys.exit("already applied")
def rep(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:90]); s = s.replace(a, b)
rep('''.vsLogo .lg3{font-family:var(--fh);font-size:clamp(13px,3vh,20px);letter-spacing:7px;color:#ff5a4a;text-shadow:0 2px 0 #3a0a06}''',
    '''.vsLogo .lg3{font-family:var(--fh);font-size:clamp(13px,3vh,20px);letter-spacing:7px;color:#ff5a4a;text-shadow:0 2px 0 #3a0a06}
.vsLogo .lg9{margin-top:5px;font-family:var(--fh);font-size:clamp(12px,2.8vh,18px);letter-spacing:3px;color:#2a1800;background:linear-gradient(#fff0a8,#ffc83a 55%,#d98a10);border:2px solid #fff6;border-radius:10px;padding:2px 12px;box-shadow:0 2px 0 #0009,0 0 12px #ffb02066}''')
rep('''if (nine) $("vsCity").textContent = "9-ball · " + $("vsCity").textContent;''',
    '''if (nine) { $("vsCity").textContent = "9-ball · " + $("vsCity").textContent; $("vsLogo").insertAdjacentHTML("beforeend", '<span class="lg9">9-BALL</span>'); }   // (the venue line is hidden on this screen: the badge under the logo says it)''')
open(p, "w", encoding="utf-8").write(s); print("ok")
