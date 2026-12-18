"""Makes the launcher icons from the game's hero art. usage: python3 -I make_icons.py <hero_png> <res_dir>"""
import sys, pathlib
from PIL import Image, ImageDraw

hero_path, res = sys.argv[1], pathlib.Path(sys.argv[2])
hero = Image.open(hero_path).convert('RGBA')
bg = (11, 42, 63, 255)

def foreground(size):
    # adaptive icons keep the safe zone in the middle 66%: the hero is fitted into it
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    box = int(size * 0.62)
    h = hero.copy()
    h.thumbnail((box, box), Image.LANCZOS)
    canvas.paste(h, ((size - h.width) // 2, (size - h.height) // 2 + int(size * 0.02)), h)
    return canvas

def legacy(size):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * 0.22), fill=bg)
    fg = foreground(size)
    img.alpha_composite(fg)
    return img

dens = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
for name, px in dens.items():
    out = res / f'mipmap-{name}'
    out.mkdir(parents=True, exist_ok=True)
    legacy(px).save(out / 'ic_launcher.png')
    foreground(int(px * 108 / 48)).save(out / 'ic_launcher_foreground.png')
print('icons ok')
