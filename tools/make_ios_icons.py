#!/usr/bin/env python3
"""The iPhone app's icon and launch picture, from the owner's icon art:   python3 tools/make_ios_icons.py   (needs Pillow) -> ios/res/AppIcon-1024.png, ios/res/splash.png (committed)
The same picture as the Google Play icon (tools/make_play_icon.py: the crowned 8 ball without its gold frame). Apple wants 1024 x 1024, a full square, no transparency; the phone rounds the corners itself.
The launch picture is shown "aspect fill" on a landscape screen: only its middle strip (46 % of the height on an iPhone) is seen, so the icon stays inside it.
tools/ios_project.py puts both over Capacitor's own (its default icon is the blue X that Google Play refused on Dec 4: CLAUDE.md, section 5)."""
import os
from PIL import Image, ImageDraw
import make_play_icon as P

OUT = os.path.join(P.ROOT, "ios", "res"); BG = (11, 16, 48)   # = "backgroundColor" of ios/capacitor.config.json


def make():
    os.makedirs(OUT, exist_ok=True); art = P.frameless().convert("RGB")
    art.resize((1024, 1024), Image.LANCZOS).save(os.path.join(OUT, "AppIcon-1024.png"), optimize=True)
    S, K = 2048, 620; m = Image.new("L", (K * 4, K * 4), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, K * 4 - 1, K * 4 - 1), radius=int(K * 4 * .225), fill=255)
    sp = Image.new("RGB", (S, S), BG); sp.paste(art.resize((K, K), Image.LANCZOS), ((S - K) // 2,) * 2, m.resize((K, K), Image.LANCZOS)); sp.save(os.path.join(OUT, "splash.png"), optimize=True)


if __name__ == "__main__":
    make(); print("ios/res ready")
