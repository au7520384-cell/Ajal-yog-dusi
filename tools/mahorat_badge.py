#!/usr/bin/env python3
"""The owner's "Mahorat reytingi" badge (Dec 11 (13): "Mahorat reytingi o'rni shu rasmdagini shundog'icha olib qo'y" + "Bu yangi rasm sen yozib
qo'yganni mahorat reytingiga qo'y, vizuali chiroyli" = put my picture, as it is, where the "Mahorat reytingi" you wrote is).

   python3 tools/mahorat_badge.py          (writes art/mahorat_badge.webp + art/mahorat_badge0.webp, then patches index.html)

The source art/mahorat_badge_src.png (2172 x 724, the owner's PNG) has no transparency: the badge is drawn on black. Here:
  1. the black goes: the badge's solid shape (the bright parts with the holes filled: the frame encloses the navy panel) stays opaque, everything
     outside it keeps its glow as "light on black" (alpha = the brightest channel, colour divided by it), so on the game's dark screens it looks the same;
  2. art/mahorat_badge.webp  = that picture as it is (the Uzbek words are part of the picture: the page shows it to Uzbek players);
     art/mahorat_badge0.webp = the same picture with the words painted out (the navy panel, its glow, the star line stay): the page writes the player's
     own language in the same gold letters on it (a canvas, eloBadgeURL() in index.html) for the 15 other languages.
The words are only pixels of a picture, never text of the HTML (CLAUDE.md rule 1 is about the markup).
"""
import base64, io, os, re, sys
import numpy as np
from PIL import Image
import cv2
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
SRC = os.path.join(ROOT, "art", "mahorat_badge_src.png")
OUT = os.path.join(ROOT, "art", "mahorat_badge.webp")
OUT0 = os.path.join(ROOT, "art", "mahorat_badge0.webp")
W_OUT = 720          # the badge is shown at most ~150 x 50 CSS px (the ratings tab, the rating screen's title): 720 px wide is crisp at DPR 3+


def cutout(rgb):
    v = rgb.max(axis=2).astype(np.float32)
    solid = ndi.binary_fill_holes(v > 110)
    solid = ndi.binary_opening(solid, iterations=2)
    lab, n = ndi.label(solid)
    sizes = ndi.sum(solid, lab, range(1, n + 1))
    solid = np.isin(lab, 1 + np.where(sizes > 2000)[0])           # the badge, not stray sparkles (they keep their glow alpha below)
    soft = cv2.GaussianBlur(ndi.binary_erosion(solid, iterations=1).astype(np.float32), (0, 0), 1.2)
    glow = np.clip((v - 6) / 249.0, 0, 1)
    a = np.maximum(soft, glow)
    col = np.clip(rgb.astype(np.float32) / np.maximum(a, 1e-3)[..., None], 0, 255)
    col[a < 1e-3] = 0
    return np.dstack([col, a * 255]).astype(np.uint8), solid


def text_mask(rgb, solid):
    """The words "Mahorat reytingi" with their dark outline and drop shadow: a box of the navy panel (measured on the 2172 x 724 source: the letters
    are x 600..2040, y 250..470, the shadow a little lower and to the right), without the star under the words (its top pokes up into the box)."""
    r, g, b = (rgb[..., i].astype(int) for i in range(3))
    H, W = r.shape
    box = np.zeros((H, W), bool); box[236:482, 580:2064] = True
    star = np.zeros((H, W), bool); star[440:H, 1180:1480] = True
    star &= (r - b > 60) & (r > 120)                                     # the star's gold
    lab, n = ndi.label(star)
    if n:
        sizes = ndi.sum(star, lab, range(1, n + 1)); star = lab == 1 + int(np.argmax(sizes))
    star = ndi.binary_dilation(star, iterations=8)
    return box & ~star


def push_pull(img, known):
    """Fills the unknown pixels smoothly from the known ones around them (a pyramid average: the panel is a soft navy gradient)."""
    C = img.astype(np.float32) * known[..., None]; Wt = known.astype(np.float32)
    lv = []
    while min(C.shape[:2]) > 8:
        lv.append((C, Wt)); C = cv2.pyrDown(C); Wt = cv2.pyrDown(Wt)
    R = C / np.maximum(Wt, 1e-4)[..., None]
    for C, Wt in reversed(lv):
        up = cv2.pyrUp(R, dstsize=(C.shape[1], C.shape[0]))
        a = np.clip(Wt * 1.5, 0, 1)[..., None]
        R = C / np.maximum(Wt, 1e-4)[..., None] * a + up * (1 - a)
    return R


def to_webp(rgba, w, q):
    im = Image.fromarray(rgba, "RGBA")
    h = round(im.height * w / im.width)
    im = im.resize((w, h), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, "WEBP", quality=q, method=6, alpha_quality=90)
    return buf.getvalue(), (w, h)


def main():
    rgb = np.asarray(Image.open(SRC).convert("RGB"))
    rgba, solid = cutout(rgb)
    tm = text_mask(rgb, solid)
    r, b = rgb[..., 0].astype(int), rgb[..., 2].astype(int)
    navy = (b >= r) & (rgb.max(axis=2) < 200) & solid                     # only the panel's own navy feeds the fill (not the frame's gold round it)
    clean = push_pull(rgb, ~tm & navy)
    # the filled area is a smooth navy: bring back the panel's faint grain so it does not look smeared
    rng = np.random.default_rng(7)
    grain = cv2.GaussianBlur(rng.normal(0, 1, tm.shape).astype(np.float32), (0, 0), 1.6) * 6
    clean[tm] += grain[tm][:, None]; clean = np.clip(clean, 0, 255).astype(np.uint8)
    rgba0 = rgba.copy(); rgba0[..., :3][tm] = clean[tm]; rgba0[..., 3][tm] = 255
    ys, xs = np.where(rgba[..., 3] > 6)
    y0, y1, x0, x1 = max(0, ys.min() - 2), min(rgb.shape[0], ys.max() + 3), max(0, xs.min() - 2), min(rgb.shape[1], xs.max() + 3)
    crop = (slice(y0, y1), slice(x0, x1))
    b1, s1 = to_webp(rgba[crop], W_OUT, 86)
    b0, s0 = to_webp(rgba0[crop], W_OUT, 86)
    open(OUT, "wb").write(b1); open(OUT0, "wb").write(b0)
    # where the words go (fractions of the cropped picture): the box the owner's words fill
    ty, tx = np.where(text_mask(rgb, solid))
    sc = (x1 - x0)
    box = dict(x=(600 - x0) / sc, y=(250 - y0) / (y1 - y0), w=(2040 - 600) / sc, h=(470 - 250) / (y1 - y0))   # the owner's letters (cap top .. descender)
    print("crop", (x0, y0, x1, y1), "->", s1, "bytes", len(b1), len(b0), "text box", {k: round(v, 4) for k, v in box.items()})
    return b1, b0, s1, box


# ---------------------------------------------------------------- index.html
CSS_AFTER = ".lbtabs .tab.elotab{flex:1.1 1 0;font-size:clamp(10px,2.45vh,14px);letter-spacing:-.2px;gap:.2em;padding-left:clamp(3px,.6vw,8px);padding-right:clamp(3px,.6vw,8px)}"
CSS = """
/* the owner's "Mahorat reytingi" badge (Dec 11 (13), tools/mahorat_badge.py): the ratings tab and the rating screen's title ARE his picture */
.lbtabs .tab.elotab.badge{background:none;border:0;box-shadow:none;padding:0;overflow:visible}
.lbtabs .tab.elotab.badge img{position:absolute;left:50%;top:50%;width:112%;height:172%;object-fit:contain;transform:translate(-50%,-50%);pointer-events:none;filter:drop-shadow(0 2px 4px #000b);transition:transform .12s}
.lbtabs .tab.elotab.badge:active img{transform:translate(-50%,-50%) scale(.95)}
.eloTitle .eloBadge{flex:none;display:block;height:clamp(34px,12vh,64px);width:auto;margin:clamp(-10px,-1.6vh,-3px) 0;filter:drop-shadow(0 2px 5px #000b)}
.eloTitle #eloTtl{display:none}"""

JS_ANCHOR = "function eloTab() {"
JS = r"""const ELO_BADGE = {box: %s, cache: {}};   // the owner's badge: where his words stand (fractions of the picture), the pictures made for other languages
function eloBadgeSrc() {   // his picture as it is for Uzbek; for the other languages the same picture (the words painted out) with the player's own words in the same gold
  if (LANG === "uz") return IMG.mahorat;
  const word = T("Mahorat reytingi"), key = LANG + "\0" + word;
  if (ELO_BADGE.cache[key]) return ELO_BADGE.cache[key];
  let im = ELO_BADGE.im;
  if (!im) { im = ELO_BADGE.im = new Image(); im.onload = () => document.querySelectorAll("img.eloBadge").forEach(i => { i.src = eloBadgeSrc(); }); im.src = IMG.mahorat0; }
  if (!im.complete || !im.naturalWidth) return IMG.mahorat0;
  try {
    const cv = document.createElement("canvas"), W = cv.width = im.naturalWidth, H = cv.height = im.naturalHeight, g = cv.getContext("2d");
    g.drawImage(im, 0, 0);
    const [fx, fy, fw, fh] = ELO_BADGE.box, bx = fx * W, by = fy * H, bw = fw * W, bh = fh * H;
    const F = n => `900 ${n}px "Arial Black","Segoe UI Black",Roboto,"Noto Sans","Helvetica Neue",Arial,sans-serif`;
    let fs = bh * 0.86; g.font = F(fs);
    const m0 = g.measureText(word), w0 = m0.width || 1, sq = Math.max(0.74, Math.min(1, bw / w0));   // a long word is squeezed a little, like the owner's narrow letters, then made smaller
    if (w0 * sq > bw) fs *= bw / (w0 * sq);
    g.font = F(fs);
    const m = g.measureText(word), asc = m.actualBoundingBoxAscent || fs * .74, dsc = m.actualBoundingBoxDescent || fs * .2, gh = asc + dsc;
    if (gh > bh) { fs *= bh / gh; g.font = F(fs); }
    const m2 = g.measureText(word), a2 = m2.actualBoundingBoxAscent || fs * .74, d2 = m2.actualBoundingBoxDescent || fs * .2;
    const y = by + (bh - (a2 + d2)) / 2 + a2;   // the letters' own top..bottom in the middle of his box
    g.save(); g.translate(bx + bw / 2, 0); g.scale(sq, 1); g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round";
    const ex = Math.max(1, fs * .07);
    for (let k = ex; k > 0; k -= 1) { g.fillStyle = "#5a2c00"; g.fillText(word, 0, y + k); }   // the 3-D side of the letters
    g.shadowColor = "rgba(0,0,0,.65)"; g.shadowBlur = fs * .14; g.shadowOffsetY = fs * .05;
    g.lineWidth = fs * .13; g.strokeStyle = "#3a1a00"; g.strokeText(word, 0, y);
    g.shadowColor = "transparent";
    const gr = g.createLinearGradient(0, y - a2, 0, y + d2 * .3);
    gr.addColorStop(0, "#fffbd2"); gr.addColorStop(.3, "#ffe766"); gr.addColorStop(.62, "#ffc21c"); gr.addColorStop(1, "#e98b00");
    g.fillStyle = gr; g.fillText(word, 0, y);
    g.restore();
    let url = cv.toDataURL("image/webp", .92); if (!/^data:image\/webp/.test(url)) url = cv.toDataURL("image/png");
    return (ELO_BADGE.cache[key] = url);
  } catch (e) { return IMG.mahorat0; }
}
"""

TAB_OLD = """  t.textContent = "📈 " + T("Mahorat reytingi");
}"""
TAB_NEW = """  if (!t.querySelector("img.eloBadge")) { t.classList.add("badge"); t.innerHTML = `<img class="eloBadge" alt="">`; }   // the owner's picture is the tab (Dec 11 (13))
  const bi = t.querySelector("img.eloBadge"), name = T("Mahorat reytingi");
  bi.src = eloBadgeSrc(); bi.alt = name; t.setAttribute("aria-label", name);
}"""
HEAD_OLD = '<div class="eloTitle"><i class="eloLogo"></i><span id="eloTtl"></span></div>'
HEAD_NEW = '<div class="eloTitle"><img class="eloBadge" id="eloTtlImg" alt=""><span id="eloTtl"></span></div>'
TTL_OLD = '  $("eloTtl").textContent = T("Mahorat reytingi");\n'
TTL_NEW = '  $("eloTtl").textContent = T("Mahorat reytingi"); $("eloTtlImg").src = eloBadgeSrc(); $("eloTtlImg").alt = T("Mahorat reytingi");   // the title is the owner\'s badge\n'


def sub_once(s, old, new, what):
    if new in s: print("  unchanged:", what); return s
    assert s.count(old) == 1, (what, s.count(old))
    print("  patched:", what); return s.replace(old, new)


def patch(b1, b0, box):
    p = os.path.join(ROOT, "index.html")
    s = open(p, encoding="utf-8").read()
    u1 = "data:image/webp;base64," + base64.b64encode(b1).decode(); u0 = "data:image/webp;base64," + base64.b64encode(b0).decode()
    line = f'IMG.mahorat = "{u1}"; IMG.mahorat0 = "{u0}";   // the owner\'s "Mahorat reytingi" badge (art/mahorat_badge.webp) and the same without its words (art/mahorat_badge0.webp)'
    old = re.search(r"^IMG\.mahorat = .*$", s, re.M)
    if old:
        if old.group(0) == line: print("  unchanged: the badge pictures")
        else: s = s[:old.start()] + line + s[old.end():]; print("  replaced: the badge pictures")
    else:
        m = re.search(r"^IMG\.tcoin = .*$", s, re.M); assert m
        s = s[:m.end()] + "\n" + line + s[m.end():]; print("  added: the badge pictures")
    s = sub_once(s, CSS_AFTER, CSS_AFTER + CSS, "CSS")
    boxs = "[" + ", ".join(f"{v:.4f}" for v in (box["x"], box["y"], box["w"], box["h"])) + "]"
    js = JS % boxs
    m = re.search(r"^const ELO_BADGE = .*?\n(?=function eloTab\(\) \{)", s, re.M | re.S)
    if m:
        if m.group(0) == js: print("  unchanged: eloBadgeSrc")
        else: s = s[:m.start()] + js + s[m.end():]; print("  replaced: eloBadgeSrc")
    else:
        assert s.count(JS_ANCHOR) == 1; s = s.replace(JS_ANCHOR, js + JS_ANCHOR); print("  added: eloBadgeSrc")
    s = sub_once(s, TAB_OLD, TAB_NEW, "the tab")
    s = sub_once(s, HEAD_OLD, HEAD_NEW, "the screen's title")
    s = sub_once(s, TTL_OLD, TTL_NEW, "the title's picture")
    open(p, "w", encoding="utf-8").write(s)


if __name__ == "__main__":
    b1, b0, size, box = main()
    if "--no-patch" not in sys.argv: patch(b1, b0, box)
