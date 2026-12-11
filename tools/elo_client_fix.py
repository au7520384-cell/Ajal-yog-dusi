#!/usr/bin/env python3
"""Elo screen, fixes after the screenshots (Dec 11): the columns of the table's header and of its rows line up
(the widths were in em, so the small header font made narrower columns than the rows'), the header's labels fit,
a row's flag sits on the avatar's corner also when the flag picture cannot load (its emoji then), the country's emoji flag in the big circle is big,
the help's six lines fit a landscape phone without scrolling (no big icon above its title).
Each change is applied once (a change already in the page is skipped).
Run once after tools/elo_client.py: python3 tools/elo_client_fix.py"""
import pathlib, sys
P = pathlib.Path(__file__).resolve().parent.parent / "index.html"
s = P.read_text(encoding="utf-8")
R = [
    ("--elocols:calc(var(--lbmd) + 6px) minmax(0,1fr) 4.4em 3.8em 3.3em}",
     "--elocols:calc(var(--lbmd) + 6px) minmax(0,1fr) calc(var(--lbrow) * 2.55) calc(var(--lbrow) * 2.2) calc(var(--lbrow) * 1.9)}"),
    ("text-transform:uppercase;letter-spacing:1px;background:linear-gradient(90deg,#0000,#0a1440cc 10%,",
     "text-transform:uppercase;letter-spacing:.5px;background:linear-gradient(90deg,#0000,#0a1440cc 10%,"),
    (".eloCols span:first-child{text-align:center}.eloCols span:nth-child(n+3){text-align:right}\n",
     ".eloCols span:first-child{text-align:center}.eloCols span:nth-child(n+3){text-align:right}\n.eloCols span:nth-child(3){overflow:visible;justify-self:end;direction:rtl}\n"),
    (".lbr.eloR .avc .flag{position:absolute;right:-2px;bottom:-3px;height:calc(var(--lbrow) * .34)!important;border-radius:2px;box-shadow:0 0 0 1px #000b}",
     ".lbr.eloR .avc .eloFl{position:absolute;right:-3px;bottom:-4px;font-style:normal;font-size:calc(var(--lbrow) * .36);line-height:1;filter:drop-shadow(0 1px 1px #000c)}\n.lbr.eloR .avc .eloFl .flag{display:block;height:calc(var(--lbrow) * .34)!important;border-radius:2px;box-shadow:0 0 0 1px #000b}"),
    ("${avHTML(u.avatar, u.frame, 40)}${u.country ? flagHTML(u.country, 12) : \"\"}</div>",
     "${avHTML(u.avatar, u.frame, 40)}${u.country ? `<i class=\"eloFl\">${flagHTML(u.country, 12)}</i>` : \"\"}</div>"),
    (".eloEmb{flex:none;width:clamp(32px,10.5vh,56px);",
     ".eloEmb{flex:none;font-size:clamp(18px,6vh,32px);line-height:1;width:clamp(32px,10.5vh,56px);"),
    (".eloHelp{text-align:left;font-size:15px;line-height:1.4}\n.eloHelp p{display:flex;gap:.6em;margin:.45em 0}",
     ".eloHelp{text-align:left;font-size:clamp(10px,3vh,15px);line-height:1.3}\n.eloHelp p{display:flex;gap:.6em;margin:.3em 0}"),
    ('openModal({icon: "📈", title: T("Elo reyting"), text: "", extra: `<div class="eloHelp">',
     'openModal({icon: "", title: T("Elo reyting"), text: "", extra: `<div class="eloHelp">'),
]
done = 0
for a, b in R:
    if b in s:
        continue
    assert s.count(a) == 1, a
    done += 1
    s = s.replace(a, b)
P.write_text(s, encoding="utf-8")
print("ok", done, "change(s)")
