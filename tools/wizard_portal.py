#!/usr/bin/env python3
"""The 3D Wizard Chess on the portals (the owner, Dec 12, a Playgama screenshot of the flat board: "Shaxmatni nima qilding, Playgama'ning shaxmati shunaqa bo'lib qoldimi?").
Re-run safe: each step is skipped when it is done.   python3 tools/wizard_portal.py
1. wizard-chess/fonts/: the page's three Google fonts (Alegreya Sans, Cormorant SC, IM Fell English SC; SIL Open Font License 1.1) as local woff2 files + fonts.css
   (only the latin, latin-ext, cyrillic, cyrillic-ext subsets: the page speaks uz / en / ru). The page no longer asks fonts.googleapis.com / fonts.gstatic.com
   (Playgama requirement 1.2.5: everything inside the archive; it also works offline in the Android app).
2. wizard-chess/index.html: the platform's silence. {wc:1, t:"sound", on} from the game mutes / unmutes the hall's sound (an ad, the platform's pause,
   a hidden tab), apart from the hall's own sound key; the hall also stops its sound by itself while the page is hidden.
3. index.html: the 3D page is no longer refused on a portal (wzCheck said ON_PORTAL -> the flat board); the game tells the frame when it must be silent
   (window.__B8_MUTE: Playgama / GameMonetize, Y8.busy: a Y8 ad, document.hidden).
The portal builds (tools/build_crazy.py, tools/build_y8.py) put wizard-chess/ into their zips: wizard_files() below.
"""
import os, re, sys, urllib.request

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WZ = os.path.join(root, "wizard-chess")
FONTS = os.path.join(WZ, "fonts")
GCSS = "https://fonts.googleapis.com/css2?family=Alegreya+Sans:wght@400;500;700&family=Cormorant+SC:wght@600;700&family=IM+Fell+English+SC&display=swap"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
KEEP = ("latin", "latin-ext", "cyrillic", "cyrillic-ext")


def wizard_files():
    """{published path: bytes} of the 3D chess page, for a portal zip (ok.json, index.html, three.min.js, fonts/)."""
    out = {}
    for dp, dn, fn in os.walk(WZ):
        dn.sort()
        for f in sorted(fn):
            p = os.path.join(dp, f)
            out[os.path.relpath(p, root).replace(os.sep, "/")] = open(p, "rb").read()
    return out


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=60).read()


def fonts():
    css_p = os.path.join(FONTS, "fonts.css")
    if os.path.exists(css_p):
        print("fonts: already local"); return
    os.makedirs(FONTS, exist_ok=True)
    css = get(GCSS).decode()
    blocks = re.findall(r"/\* ([a-z-]+) \*/\s*(@font-face\s*\{[^}]*\})", css)
    outcss = ["/* The 3D chess page's fonts, served with the page (no Google Fonts request). Alegreya Sans, Cormorant SC, IM Fell English SC: SIL Open Font License 1.1 (OFL.txt). Made by tools/wizard_portal.py */"]
    n = 0
    for sub, b in blocks:
        if sub not in KEEP: continue
        fam = re.search(r"font-family: '([^']+)'", b).group(1); w = re.search(r"font-weight: (\d+)", b).group(1)
        url = re.search(r"url\((https://fonts\.gstatic\.com/[^)]+\.woff2)\)", b).group(1)
        name = "%s-%s-%s.woff2" % (re.sub(r"[^a-z]+", "", fam.lower()), w, sub)
        raw = get(url)
        assert raw[:4] == b"wOF2", (url, raw[:8])
        open(os.path.join(FONTS, name), "wb").write(raw); n += 1
        outcss.append("/* %s */\n%s" % (sub, b.replace(url, name)))
    open(css_p, "w").write("\n".join(outcss) + "\n")
    open(os.path.join(FONTS, "OFL.txt"), "w").write(
        "Alegreya Sans (Copyright 2013 The Alegreya Sans Project Authors), Cormorant SC (Copyright 2015 The Cormorant Project Authors),\n"
        "IM Fell English SC (Copyright (c) 2010, Igino Marini): licensed under the SIL Open Font License, Version 1.1.\n"
        "The license text: https://openfontlicense.org/open-font-license-official-text/\n")
    print("fonts:", n, "files ->", FONTS)


def sub1(s, old, new, label):
    if new in s: print(label + ": done already"); return s
    assert s.count(old) == 1, label + ": the anchor is not there once (" + str(s.count(old)) + ")"
    print(label + ": patched"); return s.replace(old, new)


def page():
    p = os.path.join(WZ, "index.html"); s = open(p, encoding="utf-8").read()
    s = sub1(s, '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link rel="stylesheet" href="' + GCSS + '">',
             '<link rel="stylesheet" href="fonts/fonts.css"><!-- (Royal Billiard 8: the fonts are local, no Google Fonts request: tools/wizard_portal.py) -->', "page fonts")
    s = sub1(s, "  let ctx=null, master=null, verb=null, noise=null, roar=null;\n",
             "  let ctx=null, master=null, verb=null, noise=null, roar=null;\n"
             "  let extMute=false;   // (Royal Billiard 8: the game outside says the platform wants silence: an ad, its pause, a hidden page; apart from the hall's own sound key)\n"
             "  const gainOn=()=>settings.sound&&!extMute&&!document.hidden;\n"
             "  const quiet=()=>{ if(!ctx) return; master.gain.setTargetAtTime(gainOn()?.85:0,ctx.currentTime,.05); if(extMute||document.hidden){ if(ctx.state==='running') ctx.suspend().catch(()=>{}); } else if(ctx.state==='suspended') ctx.resume().catch(()=>{}); };\n"
             "  document.addEventListener('visibilitychange',quiet);\n", "page mute state")
    s = sub1(s, "    if(ctx){ if(ctx.state==='suspended') ctx.resume(); return; }",
             "    if(ctx){ if(ctx.state==='suspended'&&!extMute&&!document.hidden) ctx.resume(); return; }", "page mute init")
    s = sub1(s, "master=ctx.createGain(); master.gain.value=settings.sound?.85:0;",
             "master=ctx.createGain(); master.gain.value=gainOn()?.85:0;", "page mute gain")
    s = sub1(s, "    try{ ctx=new AC(); }catch(e){ ctx=null; return; }\n",
             "    try{ ctx=new AC(); }catch(e){ ctx=null; return; }\n    setTimeout(quiet,0);   // (a hall opened during the platform's silence starts suspended)\n", "page mute at start")
    s = sub1(s, "    setOn(on){ if(master) master.gain.setTargetAtTime(on?.85:0,ctx.currentTime,.05); },",
             "    setOn(on){ if(master) master.gain.setTargetAtTime(on&&!extMute&&!document.hidden?.85:0,ctx.currentTime,.05); },\n"
             "    ext(m){ extMute=!!m; quiet(); },", "page mute api")
    s = sub1(s, "    else if(d.t==='lock'){ inQ.length=0; clearSelectionInstant(); if(!gameOver) gameOver={over:true,type:'ended'}; }\n",
             "    else if(d.t==='lock'){ inQ.length=0; clearSelectionInstant(); if(!gameOver) gameOver={over:true,type:'ended'}; }\n"
             "    else if(d.t==='sound'){ sfx.ext(!d.on); }\n", "page mute message")
    assert "fonts.googleapis.com" not in s and "fonts.gstatic.com" not in s, "the page still asks Google Fonts"
    open(p, "w", encoding="utf-8").write(s)


def game():
    p = os.path.join(root, "index.html"); s = open(p, encoding="utf-8").read()
    s = sub1(s, '  if (ON_PORTAL) { WZ.ok = false; WZ.why = "portal"; return; }\n',
             '  // (Dec 12: a portal zip carries wizard-chess/ too: the portals get the 3D hall, tools/wizard_portal.py)\n', "game: no portal refusal")
    s = sub1(s, "function wzClose() {\n  MCU.tok++;",
             "function wzSnd() {   // the platform's silence goes into the hall too (an ad, the portal's pause, a hidden page): the frame has its own sound\n"
             "  const on = !(window.__B8_MUTE || document.hidden || (typeof Y8 !== \"undefined\" && Y8.busy));\n"
             "  if (on !== WZ.snd) { WZ.snd = on; try { wzPost({t: \"sound\", on}); } catch (e) {} }\n"
             "}\n"
             "function wzClose() {\n  clearInterval(WZ.sndT); WZ.snd = null;\n  MCU.tok++;", "game: sound to the frame")
    s = sub1(s, '  $("wzFrame").src = new URL("wizard-chess/index.html?" + q, location.href).href;\n',
             '  $("wzFrame").src = new URL("wizard-chess/index.html?" + q, location.href).href;\n'
             '  clearInterval(WZ.sndT); WZ.snd = null; WZ.sndT = setInterval(wzSnd, 250);\n', "game: sound timer")
    s = sub1(s, '  if (d.t === "ready") { WZ.ready = true; WZ.played = true; ',
             '  if (d.t === "ready") { WZ.ready = true; WZ.played = true; WZ.snd = null; wzSnd(); ', "game: sound on ready")
    open(p, "w", encoding="utf-8").write(s)


if __name__ == "__main__":
    fonts(); page(); game()
