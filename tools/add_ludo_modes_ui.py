#!/usr/bin/env python3
"""Ludo: the window that asks for the mode, drawn like the owner's picture (Dec 11).

The owner's mockup (tools/art/ludo_modes_mockup.png) is cut into pictures by
tools/add_ludo_modes_art.py (IMG.ldpk_* + LDPK_GEO). This script puts the window
itself into index.html: its CSS (into the Ludo style block) and ldAskMode(),
which now builds the #ldModes overlay: the gold "Ludo" emblem with the live
subtitle on its ribbon, the six colored rows (the art's number + icon + arrow,
the mode's name and help in the player's language), the gold "Yopish" key, the
round gold X and the gold corner blades, laid out from LDPK_GEO for any screen.

Run once from the repo root: python3 tools/add_ludo_modes_ui.py
"""
import sys

PATH = "index.html"
s = open(PATH, encoding="utf-8").read()
if "function ldModesLayout" in s:
    sys.exit("already applied")

CSS = r"""
#ldModes{position:fixed;inset:0;z-index:45;display:none;overflow:hidden;font-family:var(--fh,system-ui);color:#fff;-webkit-user-select:none;user-select:none}
#ldModes.on{display:block}
#ldModes .ldpk-bd{position:absolute;inset:0;background:radial-gradient(ellipse 75% 70% at 50% 45%,#0b1236b8,#000000e0);animation:ldpkFade .25s ease-out backwards}
#ldModes .ldpk-box{position:absolute;inset:0;pointer-events:none;transform-origin:50% 50%;animation:ldpkPop .45s cubic-bezier(.2,1.35,.4,1) backwards}
#ldModes .ldpk-box>*{position:absolute;pointer-events:auto}
#ldModes .ldpk-frame{box-sizing:border-box;border-style:solid;border-color:transparent;
  background:radial-gradient(110% 80% at 50% 0%,#1f3f96 0%,#122660 30%,#0b1638 62%,#070d24 100%) padding-box,
  linear-gradient(165deg,#fff4b8 0%,#e4a832 14%,#7c4b0c 28%,#ffdc74 46%,#a96d14 62%,#ffe7a0 80%,#8a5510 100%) border-box;
  box-shadow:0 0 0 1px #3a2205,0 0 22px 3px #ffb7405c,0 14px 44px #000d,inset 0 0 0 1px #000a,inset 0 18px 46px #3f7cff3a,inset 0 -24px 40px #ffb3400f}
#ldModes .ldpk-frame::before{content:"";position:absolute;left:8%;right:8%;top:-2px;height:3px;border-radius:3px;background:linear-gradient(90deg,transparent,#fff7cf,transparent);opacity:.8;animation:ldpkEdge 3.6s ease-in-out infinite}
#ldModes .ldpk-c{pointer-events:none!important;filter:drop-shadow(0 2px 4px #000a)}
#ldModes .ldpk-c.tr{transform:scaleX(-1)}
#ldModes .ldpk-hdr{animation:ldpkDrop .62s .06s cubic-bezier(.2,1.5,.45,1) backwards}
#ldModes .ldpk-hdr>img{position:absolute;left:0;top:0;width:100%;height:100%;filter:drop-shadow(0 6px 10px #000b)}
#ldModes .ldpk-rib{position:absolute;display:flex;align-items:center;justify-content:center;white-space:nowrap;overflow:hidden;color:#ffe9ad;font-weight:700;letter-spacing:.2px;text-shadow:0 1px 0 #000,0 0 9px #ffbf4078}
#ldModes .ldpk-sp{position:absolute;width:var(--s);height:var(--s);margin:calc(var(--s) / -2) 0 0 calc(var(--s) / -2);pointer-events:none;
  background:radial-gradient(circle,#fff 0 16%,#fff6c8 30%,#ffd45a 52%,transparent 72%);
  clip-path:polygon(50% 0,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0 50%,42% 42%);animation:ldpkTw 2.1s ease-in-out infinite;animation-delay:var(--d,0s)}
#ldModes .ldpk-row{cursor:pointer;overflow:hidden;transition:transform .12s,filter .12s;animation:ldpkIn .5s cubic-bezier(.2,1.25,.4,1) backwards}
#ldModes .ldpk-row.l{--dx:-70px}
#ldModes .ldpk-row.r{--dx:70px}
#ldModes .ldpk-row:active{transform:scale(.965);filter:brightness(1.2)}
@media (hover:hover){#ldModes .ldpk-row:hover{filter:brightness(1.12) saturate(1.08)}}
#ldModes .ldpk-bi{position:absolute;inset:0;box-sizing:border-box;border-style:solid;border-color:transparent}
#ldModes .ldpk-row::after{content:"";position:absolute;top:0;bottom:0;left:-30%;width:22%;pointer-events:none;
  background:linear-gradient(100deg,transparent,#ffffff2e 40%,#ffffff60 50%,#ffffff2e 60%,transparent);
  transform:skewX(-18deg);animation:ldpkGl 6s ease-in-out infinite;animation-delay:var(--gd,1s)}
#ldModes .ldpk-tx{position:absolute;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;min-width:0}
#ldModes .ldpk-tx b{display:block;font-weight:700;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 2px 2px #000a,0 0 1px #000}
#ldModes .ldpk-tx small{display:block;line-height:1.17;color:#f2f6ff;text-shadow:0 1px 2px #000b;overflow:hidden}
#ldModes .ldpk-x{padding:0;border:0;background:none;cursor:pointer;border-radius:50%;transition:transform .12s;animation:ldpkPopX .55s .22s cubic-bezier(.2,1.6,.4,1) backwards}
#ldModes .ldpk-x>img{display:block;width:100%;height:100%;filter:drop-shadow(0 3px 5px #000b)}
#ldModes .ldpk-x:active{transform:scale(.88)}
#ldModes .ldpk-btn{padding:0;border:0;background:none;cursor:pointer;transition:transform .12s,filter .12s;animation:ldpkUp .55s .3s cubic-bezier(.2,1.3,.4,1) backwards}
#ldModes .ldpk-btn>img{position:absolute;left:0;top:0;width:100%;height:100%;filter:drop-shadow(0 4px 8px #000b)}
#ldModes .ldpk-btn:active{transform:scale(.95);filter:brightness(1.1)}
#ldModes .ldpk-pl{position:absolute;overflow:hidden;display:flex;align-items:center;justify-content:center;white-space:nowrap;color:#5a2b00;font-family:var(--fh,system-ui);font-weight:700;text-shadow:0 1px 0 #fff2b0b0}
#ldModes .ldpk-pl::after{content:"";position:absolute;top:0;bottom:0;left:-40%;width:28%;pointer-events:none;background:linear-gradient(100deg,transparent,#ffffffa0 50%,transparent);transform:skewX(-20deg);animation:ldpkSh 3.4s 1s ease-in-out infinite}
@keyframes ldpkFade{from{opacity:0}}
@keyframes ldpkPop{from{opacity:0;transform:scale(.84)}}
@keyframes ldpkDrop{0%{opacity:0;transform:translateY(-38%) scale(.78)}55%{opacity:1}}
@keyframes ldpkIn{from{opacity:0;transform:translateX(var(--dx,0)) scale(.94)}}
@keyframes ldpkUp{from{opacity:0;transform:translateY(45%) scale(.88)}}
@keyframes ldpkPopX{from{opacity:0;transform:scale(.3) rotate(-120deg)}}
@keyframes ldpkTw{0%,100%{opacity:0;transform:scale(.15) rotate(0)}45%{opacity:1;transform:scale(1) rotate(40deg)}70%{opacity:.85;transform:scale(.7) rotate(60deg)}}
@keyframes ldpkGl{0%,72%{transform:skewX(-18deg) translateX(0)}100%{transform:skewX(-18deg) translateX(720%)}}
@keyframes ldpkSh{0%,60%{transform:skewX(-20deg) translateX(0)}100%{transform:skewX(-20deg) translateX(620%)}}
@keyframes ldpkEdge{0%,100%{opacity:.35;transform:scaleX(.7)}50%{opacity:.95;transform:scaleX(1)}}"""

anchor = ".sh-card.g-ludo b{color:#f0e6ff}`;"
assert s.count(anchor) == 1
s = s.replace(anchor, ".sh-card.g-ludo b{color:#f0e6ff}" + CSS + "`;")

OLD_START = "function ldAskMode(o) {   // the three modes as the rows of the games' lists"
i = s.find(OLD_START)
assert i > 0 and s.count(OLD_START) == 1
j = s.find("\nfunction ldArt()", i)
assert j > i
old = s[i:j]
assert old.count("\n}") == 1, old

NEW = r"""const LDPK_COL = ["#2b7bff", "#9a3cff", "#19c27a", "#ffa21a", "#ff3030", "#6a4cff"];   // the glow of each row (the colors of the owner's picture)
let LDPK = null;   // the open mode window: {o}
function ldModesClose() { const el = $("ldModes"); if (el) { el.classList.remove("on"); el.innerHTML = ""; } LDPK = null; }
function ldAskMode(o) {   // the six modes, in the owner's window (Dec 11): the gold "Ludo" emblem, a colored row per mode (its name and what is different), the gold "Yopish" key
  let el = $("ldModes");
  if (!el) {
    el = document.createElement("div"); el.id = "ldModes"; document.body.appendChild(el);
    addEventListener("resize", () => { if (LDPK) setTimeout(ldModesLayout, 80); });
    addEventListener("keydown", e => { if (LDPK && e.key === "Escape") { e.preventDefault(); ldModesClose(); } });
  }
  const sub = (o.mode === "local" ? T("Bitta telefonda") : T("Botga qarshi")) + " · " + TT("{0} o'yinchi", o.n);
  const rows = LD_MODES.map((m, i) => `<div class="ldpk-row ${i % 2 ? "r" : "l"}" data-gm="${m}" style="--g:${LDPK_COL[i]};animation-delay:${(0.14 + i * 0.06).toFixed(2)}s;--gd:${(1.4 + i * 0.75).toFixed(2)}s"><i class="ldpk-bi"></i><div class="ldpk-tx"><b>${esc(T(LD_MNAME[m]))}</b><small>${esc(T(LD_MHELP[m]))}</small></div></div>`).join("");
  const sp = [[0.43, 0.2, 0], [0.63, 0.17, 0.7], [0.5, 0.03, 1.3], [0.17, 0.33, 0.4], [0.84, 0.34, 1.0], [0.31, 0.12, 1.7]].map(([x, y, d]) => `<i class="ldpk-sp" style="left:${x * 100}%;top:${y * 100}%;--d:${d}s"></i>`).join("");
  el.innerHTML = `<div class="ldpk-bd"></div><div class="ldpk-box"><div class="ldpk-frame"></div>${rows}`
    + ["tl", "tr", "bl", "br"].map(c => `<img class="ldpk-c ${c}" src="${IMG[c === "tr" ? "ldpk_ctl" : "ldpk_c" + c]}" alt="">`).join("")
    + `<div class="ldpk-hdr"><img src="${IMG.ldpk_hdr}" alt=""><div class="ldpk-rib"><span>${esc(sub)}</span></div>${sp}</div>`
    + `<button class="ldpk-x" aria-label="${esc(T("Yopish"))}"><img src="${IMG.ldpk_x}" alt=""></button>`
    + `<button class="ldpk-btn"><img src="${IMG.ldpk_btn}" alt=""><span class="ldpk-pl"><span>${esc(T("Yopish"))}</span></span></button></div>`;
  const shut = () => { try { Snd.click(); } catch (e) {} ldModesClose(); };
  el.querySelector(".ldpk-bd").onclick = ldModesClose;
  el.querySelector(".ldpk-x").onclick = shut; el.querySelector(".ldpk-btn").onclick = shut;
  el.querySelectorAll("[data-gm]").forEach(r => r.onclick = () => { try { Snd.click(); } catch (e) {} ldModesClose(); toMenuQuiet(); ldStartAd({...o, gm: r.dataset.gm}); });
  LDPK = {o}; toMenuQuiet(); el.classList.add("on");
  ldModesLayout();
  try { Snd.pop(); } catch (e) {}
}
function ldModesLayout() {   // the window from LDPK_GEO (the picture's own measures), as big as the screen allows; a low screen gets a smaller emblem and key
  const el = $("ldModes"); if (!el || !LDPK) return;
  const G = LDPK_GEO, aw = el.clientWidth, ah = el.clientHeight; if (!(aw > 50 && ah > 50)) return;
  const two = aw >= ah * 1.15, nR = two ? 3 : 6, low = ah < 560;
  const kH = ah < 420 ? 0.58 : low ? 0.66 : 1, kB = ah < 420 ? 0.66 : low ? 0.74 : 1, gap = ah < 420 ? 10 : low ? 12 : 18;
  const coef = 283 * kH + 42 + nR * 127 + (nR - 1) * gap + 125 * kB;
  const r = Math.min(ah * 0.97 / coef, aw * 0.97 / (two ? 1376 : 790), 1.3);
  const fw = Math.min(aw * 0.96 - 56 * r, (two ? 1320 : 694) * r * 1.12), H = coef * r;
  const px = v => v.toFixed(1) + "px", put = (n, x, y, w, h) => { n.style.left = px(x); n.style.top = px(y); n.style.width = px(w); n.style.height = px(h); };
  const y0 = (ah - H) / 2, fy = y0 + 193 * kH * r, fx = (aw - fw) / 2, rowsTop = fy + 90 * kH * r + 22 * r, rowH = 127 * r;
  const colW = two ? (fw - 100 * r) / 2 : fw - 84 * r, fh = rowsTop + nR * rowH + (nR - 1) * gap * r + 20 * r + 89 * kB * r - fy;
  const fr = el.querySelector(".ldpk-frame"); put(fr, fx, fy, fw, fh);
  fr.style.borderWidth = px(Math.max(3, 9 * r)); fr.style.borderRadius = px(46 * r);
  el.querySelectorAll(".ldpk-row").forEach((row, i) => {
    const g = G.rows[i], col = two ? i % 2 : 0, ri = two ? i >> 1 : i, lw = g.l * rowH / g.h, rw = g.r * rowH / g.h;
    put(row, fx + 42 * r + col * (colW + 16 * r), rowsTop + ri * (rowH + gap * r), colW, rowH);
    row.style.borderRadius = px(rowH * 0.45);
    row.style.boxShadow = `0 0 ${px(rowH * 0.16)} ${row.style.getPropertyValue("--g")}88, 0 ${px(rowH * 0.05)} ${px(rowH * 0.1)} #000a`;
    const bi = row.firstChild;
    bi.style.borderWidth = `0 ${px(rw)} 0 ${px(lw)}`;
    bi.style.borderImage = `url("${IMG["ldpk_r" + (i + 1)]}") 0 ${g.r} 0 ${g.l} fill / 0 ${px(rw)} 0 ${px(lw)} stretch`;
    const tx = row.lastChild, b = tx.firstChild, sm = tx.lastChild;
    tx.style.left = px(lw + rowH * 0.02); tx.style.right = px(rw + rowH * 0.03);
    let tf = rowH * (low ? 0.24 : 0.235), df = rowH * (low ? 0.165 : 0.15);
    b.style.fontSize = px(tf); sm.style.fontSize = px(df); sm.style.marginTop = px(rowH * 0.025); sm.style.maxHeight = "none";
    for (let k = 0; k < 12 && b.scrollWidth > b.clientWidth + 1 && tf > rowH * 0.15; k++) b.style.fontSize = px(tf *= 0.93);
    const room = rowH * 0.92 - b.offsetHeight - rowH * 0.025;
    for (let k = 0; k < 14 && sm.scrollHeight > room + 1 && df > rowH * 0.095; k++) sm.style.fontSize = px(df *= 0.94);
    sm.style.maxHeight = px(Math.max(0, room));
  });
  const hw = 740 * kH * r, hh = 297 * kH * r, hdr = el.querySelector(".ldpk-hdr"); put(hdr, fx + fw / 2 - hw / 2, y0, hw, hh);
  const rb = G.hdr.rib, rib = hdr.querySelector(".ldpk-rib"), q = kH * r;
  put(rib, rb[0] * q + 18 * q, rb[1] * q, (rb[2] - rb[0] - 36) * q, (rb[3] - rb[1]) * q);
  let rf = Math.max((rb[3] - rb[1]) * q * (low ? 0.72 : 0.64), Math.min(11, (rb[3] - rb[1]) * q * 0.9)); rib.style.fontSize = px(rf);
  for (let k = 0; k < 12 && rib.firstChild.offsetWidth > rib.clientWidth - 2 && rf > 7; k++) rib.style.fontSize = px(rf *= 0.92);
  hdr.style.setProperty("--s", px(hw * 0.05));
  const xs = G.x.s * r * (low ? 0.86 : 1); put(el.querySelector(".ldpk-x"), fx + fw + G.x.cx * r - xs / 2, fy + G.x.cy * r - xs / 2, xs, xs);
  const C = G.c, cs = low ? 0.8 : 1, cn = n => el.querySelector(".ldpk-c." + n);
  put(cn("tl"), fx + C.tl[0] * r * cs, fy + C.tl[1] * r * cs, C.tl[2] * r * cs, C.tl[3] * r * cs);
  put(cn("tr"), fx + fw - (C.tl[0] + C.tl[2]) * r * cs, fy + C.tl[1] * r * cs, C.tl[2] * r * cs, C.tl[3] * r * cs);
  put(cn("bl"), fx + C.bl[0] * r * cs, fy + fh + C.bl[1] * r * cs, C.bl[2] * r * cs, C.bl[3] * r * cs);
  put(cn("br"), fx + fw + C.br[0] * r * cs, fy + fh + C.br[1] * r * cs, C.br[2] * r * cs, C.br[3] * r * cs);
  const kb = kB * r, bw = G.btn.w * kb, bh = G.btn.h * kb, btn = el.querySelector(".ldpk-btn"), P = G.btn.pill;
  put(btn, fx + fw / 2 - bw / 2, fy + fh - 94 * kb, bw, bh);
  const pl = btn.querySelector(".ldpk-pl"); put(pl, P[0] * kb, P[1] * kb, (P[2] - P[0]) * kb, (P[3] - P[1]) * kb);
  pl.style.borderRadius = px((P[3] - P[1]) * kb / 2);
  let bf = (P[3] - P[1]) * kb * 0.44; pl.style.fontSize = px(bf);
  for (let k = 0; k < 12 && pl.firstChild.offsetWidth > pl.clientWidth * 0.86 && bf > 8; k++) pl.style.fontSize = px(bf *= 0.92);   // (the span: the shine's pseudo-element widens the key's own scrollWidth)
}
"""
s = s[:i] + NEW.rstrip("\n") + s[j:]

# Android Back / browser back closes the window (as it closes a pop-up)
BK = "const modal = $(\"modal\");\nif (modal && modal.classList.contains(\"on\")) { modal.classList.remove(\"on\"); guard(); return; }"
assert s.count(BK) == 1
s = s.replace(BK, "if (typeof LDPK !== \"undefined\" && LDPK) { ldModesClose(); guard(); return; }   // the Ludo mode window\n" + BK)

open(PATH, "w", encoding="utf-8").write(s)
print("ok")
