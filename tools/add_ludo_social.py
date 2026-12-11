#!/usr/bin/env python3
"""Ludo: the players' big cards, the match chat and the gift center (the owner, Dec 11).

"Make our Ludo screen like the 3rd picture: our avatars are small; you can write messages;
gifts can be sent (the 5th picture); everything animated."

  - each player's card: the name with the flag, a BIG avatar, the dice box beside it (the
    dice sits in the box of the player whose turn it is), under it my coins / the player's
    state and the 🎁 key on the others' cards
  - 💬: quick phrases, emojis and a typed line; a bubble over the sender's card
  - 🎁: the gift center: 12 things to throw (a free rose ... a diamond), each with its own
    animation where it lands (a tomato splashes, a hammer bonks, a snowball freezes ...);
    paid with coins; to one player or to everybody
  - against the bots: the bots answer, sometimes throw something back, react to captures
  - online: the server relays "ldchat" / "ldgift" to the other seats (rate limited, the
    text through the swear filter, only known gifts)

Run once from the repo root: python3 tools/add_ludo_social.py
"""
import sys

PATH, SRV = "index.html", "server/server.js"
s = open(PATH, encoding="utf-8").read()
v = open(SRV, encoding="utf-8").read()
if "function ldGiftOpen" in s:
    sys.exit("already applied")


def rep(src, a, b, cnt=1):
    assert src.count(a) == cnt, (a[:120], src.count(a))
    return src.replace(a, b)


# ------------------------------------------------------------------ CSS (into the Ludo style block)
CSS = r"""
#ldScr .ld-card{gap:4px;padding:6px 7px 6px;border-radius:18px;border:2px solid #ffffff80;box-shadow:0 8px 18px #0009,inset 0 1px 0 #fffa,inset 0 -10px 18px #0003}
#ldScr .ld-card .ld-nm{flex-direction:row;align-items:center;gap:5px;min-width:0;padding:0 2px}
#ldScr .ld-card.rt .ld-nm{flex-direction:row-reverse}
#ldScr .ld-card .ld-nm b{font:800 calc(var(--ava) * .17 + 3px)/1.15 system-ui;flex:1 1 auto;min-width:0}
#ldScr .ld-card .ld-fl{flex:none;display:flex}#ldScr .ld-card .ld-fl .flag{border-radius:3px;box-shadow:0 1px 2px #0008}
#ldScr .ld-card .ld-row{gap:7px;align-items:center}
#ldScr .ld-card .ld-av{width:var(--ava);height:var(--ava);border-radius:20%;transition:filter .3s}
#ldScr .ld-card .ld-av>.avx:not(.avp){border-radius:18%}
#ldScr .ld-card .ld-av .avx.avp{margin:0;transform:scale(.74)}#ldScr .ld-card .ld-av .avx.avp.avi{transform:scale(.7)}#ldScr .ld-card .ld-av .avx.avp.avj{margin:0;transform:scale(.5)}
#ldScr .ld-card .ld-ring{inset:-7px;border-radius:calc(var(--ava) * .18 + 7px);padding:4px;box-sizing:border-box;filter:drop-shadow(0 0 4px #fffc);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude}
#ldScr .ld-card .ld-av>.avx{box-shadow:0 4px 10px #0009}
#ldScr .ld-card .ld-ds{width:var(--dsz);height:var(--dsz);border-radius:22%;background:linear-gradient(150deg,#0000002e,#00000066);box-shadow:inset 0 2px 6px #000a,inset 0 -1px 0 #ffffff40,0 1px 0 #ffffff30;border:1px solid #ffffff38}
#ldScr .ld-card.turn .ld-ds{background:linear-gradient(150deg,#ffffff38,#0000004d);box-shadow:inset 0 2px 6px #0008,0 0 0 2px #fff9,0 0 14px #fff7}
#ldScr .ld-ds .ld-dice{width:calc(var(--dsz) * .8);height:calc(var(--dsz) * .8);padding:calc(var(--dsz) * .11);border-radius:calc(var(--dsz) * .2)}
#ldScr .ld-card .ld-ft{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:24px;padding:0 2px}
#ldScr .ld-card.rt .ld-ft{flex-direction:row-reverse}
#ldScr .ld-card .ld-st{font:700 11px/1.2 system-ui;opacity:.95;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;text-shadow:0 1px 2px #000a}
#ldScr .ld-card .ld-st .coin{width:14px;height:14px;vertical-align:-3px;margin-right:2px}
#ldScr .ld-gf{flex:none;width:30px;height:30px;border-radius:50%;border:2px solid #fff;background:radial-gradient(circle at 35% 30%,#ffe2f2,#ff5fa8 55%,#c2186b);box-shadow:0 3px 8px #0009,0 0 10px #ff6fb2aa;font:16px/1 system-ui;padding:0;cursor:pointer;animation:ldGfW 3.2s ease-in-out infinite}
#ldScr .ld-gf:active{transform:scale(.85)}
#ldScr .ld-gf.ch{background:radial-gradient(circle at 35% 30%,#e2f2ff,#3b8cff 55%,#1450b8);box-shadow:0 3px 8px #0009,0 0 10px #6fb2ffaa;animation:ldGfW 4.5s 1.5s ease-in-out infinite}
#ldScr:not(.port) .ld-side.ld-l{flex-wrap:nowrap;width:auto;left:calc((var(--bx) - 10px) / 2);transform:translate(-50%,-50%);gap:6px}
#ldScr:not(.port) .ld-side .ld-b,#ldScr:not(.port) .ld-side .sh-b{width:40px;height:40px;flex:none}
#ldScr:not(.port) .ld-info{flex-direction:row;flex-wrap:wrap;justify-content:center;column-gap:8px;row-gap:2px;padding:6px 9px}
#ldScr .ld-gf.off{display:none}
@keyframes ldGfW{0%,82%,100%{transform:rotate(0)}86%{transform:rotate(-16deg) scale(1.1)}90%{transform:rotate(14deg) scale(1.1)}94%{transform:rotate(-8deg)}}
#ldScr .ld-bub{position:absolute;top:calc(var(--ava) * .3);left:calc(var(--ava) * .72);width:max-content;max-width:min(190px,62vw);padding:7px 11px;border-radius:16px;background:#fff;color:#1d1537;font:800 13px/1.25 system-ui;box-shadow:0 6px 16px #000a;z-index:9;opacity:0;pointer-events:none;transform-origin:0 50%;white-space:normal;overflow-wrap:anywhere}
#ldScr .ld-card.rt .ld-bub{left:auto;right:calc(var(--ava) * .72);transform-origin:100% 50%}
#ldScr .ld-bub::before{content:"";position:absolute;left:-7px;top:12px;border:8px solid transparent;border-left:0;border-right-color:#fff}
#ldScr .ld-card.rt .ld-bub::before{left:auto;right:-7px;border:8px solid transparent;border-right:0;border-left-color:#fff}
#ldScr .ld-bub.em{font-size:calc(var(--ava) * .42);padding:2px 8px;line-height:1.1}
#ldScr .ld-bub.on{animation:ldBubIn .32s cubic-bezier(.2,1.6,.4,1) forwards}
#ldScr .ld-bub.off{animation:ldBubOut .3s ease-in forwards}
@keyframes ldBubIn{from{opacity:0;transform:scale(.3)}to{opacity:1;transform:scale(1)}}
@keyframes ldBubOut{from{opacity:1;transform:scale(1)}to{opacity:0;transform:scale(.6) translateY(-8px)}}
#ldScr .ld-fx{position:absolute;inset:0;pointer-events:none;z-index:6;overflow:hidden;--fs:calc(var(--ava) * .5)}
#ldScr .ld-pan{position:absolute;z-index:8;left:50%;transform:translateX(-50%);--kb:max(0px,var(--ldh,0px) - var(--pvh,0px));bottom:calc(8px + var(--kb));width:min(470px,calc(100% - 16px));max-height:calc(100% - 16px - var(--kb));overflow:auto;box-sizing:border-box;padding:10px 12px 12px;border-radius:20px;
  background:radial-gradient(120% 90% at 50% 0%,#3a2a96,#1c1458 55%,#120c3a);border:2px solid #ffd76a;box-shadow:0 0 0 1px #5a3a00,0 14px 40px #000d,inset 0 1px 0 #fff4;color:#fff;animation:ldPanIn .3s cubic-bezier(.2,1.3,.4,1) backwards}
@keyframes ldPanIn{from{opacity:0;transform:translateX(-50%) translateY(30px) scale(.94)}}
/* a keyboard is up (the in-game one or the phone's own): the Ludo screen keeps its height (--ldh, a turned page would shrink it and move the keys), the panel stands above the keys (--pvh: the page's height above them), the chat shows only its text box */
html.igk #ldScr,html.osk #ldScr{bottom:auto;height:var(--ldh,100%)}
html.igk #ldChatP .ld-qp,html.igk #ldChatP .ld-em,html.osk #ldChatP .ld-qp,html.osk #ldChatP .ld-em{display:none}
#ldScr .ld-ph{display:flex;align-items:center;gap:8px;font:800 17px/1.2 var(--fh,system-ui);color:#ffe27a;margin-bottom:8px;text-shadow:0 2px 0 #0008}
#ldScr .ld-ph .ld-cn{margin-left:auto;font:800 13px/1 system-ui;color:#fff;background:#0006;border:1px solid #ffffff40;border-radius:999px;padding:5px 9px;white-space:nowrap}
#ldScr .ld-ph .ld-cn .coin{width:15px;height:15px;vertical-align:-3px;margin-right:3px}
#ldScr .ld-px{flex:none;width:32px;height:32px;border-radius:50%;border:2px solid #ffd76a;background:linear-gradient(#ffe48a,#c98a12);color:#4a2a00;font:900 15px/1 system-ui;padding:0;cursor:pointer}
#ldScr .ld-ph .ld-cn+.ld-px{margin-left:0}
#ldScr .ld-qp{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
#ldScr .ld-qp button,#ldScr .ld-em button{border:1px solid #ffffff40;border-radius:12px;background:linear-gradient(#ffffff2a,#ffffff10);color:#fff;font:700 13px/1.2 system-ui;padding:8px 4px;cursor:pointer;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ldScr .ld-qp button:active,#ldScr .ld-em button:active{transform:scale(.94);background:#ffffff40}
#ldScr .ld-em{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;justify-content:center}
#ldScr .ld-em button{font-size:22px;padding:3px 5px;border-radius:10px;line-height:1.1}
#ldScr .ld-ty{display:flex;gap:6px;margin-top:9px}
#ldScr .ld-ty input{flex:1;min-width:0;border-radius:12px;border:1px solid #ffffff55;background:#0008;color:#fff;font:600 14px/1 system-ui;padding:9px 11px;outline:none}
#ldScr .ld-ty button{flex:none;width:44px;border-radius:12px;border:0;background:linear-gradient(#3ee07a,#13a04a);color:#fff;font:900 18px/1 system-ui;cursor:pointer}
#ldScr .ld-to{display:flex;align-items:center;gap:6px;overflow-x:auto;padding-bottom:4px;margin-bottom:6px;scrollbar-width:none}
#ldScr .ld-to>span{font:700 12px/1 system-ui;opacity:.85;flex:none}
#ldScr .ld-to button{flex:none;display:flex;align-items:center;gap:5px;border:2px solid #ffffff40;border-radius:999px;background:#0005;color:#fff;font:700 12px/1 system-ui;padding:3px 10px 3px 3px;cursor:pointer;max-width:150px}
#ldScr .ld-to button b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ldScr .ld-to button.all{padding:7px 11px}
#ldScr .ld-to button.on{border-color:#ffd76a;background:linear-gradient(#8a5cff,#4a2ab8);box-shadow:0 0 10px #ffd76a88}
#ldScr .ld-gg{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}
@media (max-aspect-ratio:1/1){#ldScr .ld-gg{grid-template-columns:repeat(4,1fr)}}
html.rot #ldScr .ld-gg{grid-template-columns:repeat(6,1fr)}
#ldScr .ld-gt{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;border:2px solid #ffffff30;border-radius:14px;background:radial-gradient(circle at 50% 30%,#ffffff2e,#ffffff08 70%);color:#fff;padding:6px 2px 5px;cursor:pointer;min-width:0;transition:transform .12s,border-color .12s}
#ldScr .ld-gt i{font-style:normal;font-size:30px;line-height:1.1;display:block;animation:ldGtB 2.4s ease-in-out infinite;animation-delay:var(--d,0s);filter:drop-shadow(0 3px 3px #0008)}
#ldScr .ld-gt b{font:700 10.5px/1.15 system-ui;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ldScr .ld-gt small{font:800 10.5px/1 system-ui;color:#ffe27a;white-space:nowrap}
#ldScr .ld-gt small .coin{width:12px;height:12px;vertical-align:-2px;margin-right:1px}
#ldScr .ld-gt small.free{color:#7dff9e}
#ldScr .ld-gt.on{border-color:#ffd76a;background:radial-gradient(circle at 50% 30%,#ffd76a55,#ff8a2a22 70%);transform:translateY(-3px);box-shadow:0 0 16px #ffd76a99}
#ldScr .ld-gt.on i{animation:ldGtOn .6s cubic-bezier(.2,1.6,.4,1)}
#ldScr .ld-gt.poor{opacity:.5}
@keyframes ldGtB{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-3px) rotate(-6deg)}}
@keyframes ldGtOn{0%{transform:scale(.6) rotate(-20deg)}100%{transform:scale(1) rotate(0)}}
#ldScr .ld-send{display:block;width:100%;margin-top:9px;border:0;border-radius:14px;padding:11px 8px;font:900 16px/1 var(--fh,system-ui);color:#4a2400;background:linear-gradient(#fff1a6,#ffc93a 45%,#e59a12);box-shadow:0 4px 0 #9a5a00,0 8px 16px #0008;cursor:pointer;position:relative;overflow:hidden}
#ldScr .ld-send .coin{width:16px;height:16px;vertical-align:-3px}
#ldScr .ld-send::after{content:"";position:absolute;top:0;bottom:0;left:-30%;width:20%;background:linear-gradient(100deg,transparent,#fff9,transparent);transform:skewX(-20deg);animation:ldpkSh 3s 1s ease-in-out infinite}
#ldScr .ld-send:active{transform:translateY(2px);box-shadow:0 2px 0 #9a5a00,0 4px 10px #0008}
#ldScr .ld-send[disabled]{filter:grayscale(.8) brightness(.8)}
.ld-fxe{position:absolute;left:0;top:0;width:0;height:0}
.ld-fxe>*{position:absolute;left:0;top:0;transform:translate(-50%,-50%);font-size:var(--fs);line-height:1;font-style:normal;white-space:nowrap}
.ld-fly{position:absolute;left:0;top:0;font-size:var(--fs);line-height:1;will-change:transform;filter:drop-shadow(0 6px 6px #0008)}
.ld-trail{position:absolute;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;background:radial-gradient(circle,#fff,#ffd76a 45%,transparent 70%);animation:ldTrail .5s ease-out forwards}
@keyframes ldTrail{to{opacity:0;transform:scale(.2)}}
.ld-pop{animation:ldPop .5s cubic-bezier(.2,1.7,.4,1) forwards}
@keyframes ldPop{0%{transform:translate(-50%,-50%) scale(1.9);opacity:.2}60%{transform:translate(-50%,-50%) scale(.85);opacity:1}100%{transform:translate(-50%,-50%) scale(1)}}
.ld-fade{animation:ldFade .45s ease-in forwards;animation-delay:var(--d,1s)}
@keyframes ldFade{to{opacity:0;transform:translate(-50%,-50%) scale(.6)}}
.ld-pt{animation:ldPt var(--t,1.2s) cubic-bezier(.15,.7,.4,1) forwards;animation-delay:var(--d,0s);opacity:0}
@keyframes ldPt{0%{opacity:1;transform:translate(-50%,-50%) scale(.4) rotate(0)}70%{opacity:1}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(var(--s,1)) rotate(var(--r,0deg))}}
.ld-up{animation:ldUp var(--t,1.6s) ease-out forwards;animation-delay:var(--d,0s);opacity:0}
@keyframes ldUp{0%{opacity:0;transform:translate(-50%,-50%) scale(.3)}15%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% - var(--h,90px))) scale(.9)}}
.ld-cf{width:8px;height:12px;border-radius:2px;animation:ldCf var(--t,1.5s) cubic-bezier(.2,.6,.4,1) forwards;animation-delay:var(--d,0s)}
@keyframes ldCf{0%{transform:translate(-50%,-50%) rotate(0)}35%{transform:translate(calc(-50% + var(--dx) * .7),calc(-50% + var(--dy))) rotate(calc(var(--r) * .5))}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy) + 120px)) rotate(var(--r))}}
.ld-splat{width:calc(var(--fs) * 2.5);height:calc(var(--fs) * 2.3);background:radial-gradient(circle at 48% 50%,var(--c2) 0 12%,var(--c) 27%,var(--c3) 42%,transparent 43.5%),radial-gradient(circle at 24% 30%,var(--c) 0 11%,transparent 12%),radial-gradient(circle at 76% 27%,var(--c) 0 12%,transparent 13%),radial-gradient(circle at 80% 70%,var(--c3) 0 12%,transparent 13%),radial-gradient(circle at 27% 74%,var(--c) 0 10%,transparent 11%),radial-gradient(circle at 52% 9%,var(--c) 0 6%,transparent 7%),radial-gradient(circle at 95% 47%,var(--c) 0 5%,transparent 6%),radial-gradient(circle at 5% 52%,var(--c) 0 6%,transparent 7%),radial-gradient(circle at 60% 94%,var(--c) 0 5%,transparent 6%),radial-gradient(circle at 12% 12%,var(--c) 0 3.5%,transparent 4.5%),radial-gradient(circle at 90% 90%,var(--c) 0 3.5%,transparent 4.5%);filter:drop-shadow(0 2px 2px #0006);opacity:.96;animation:ldSplat 2.6s ease-out forwards}
.ld-splat::before,.ld-splat::after{content:"";position:absolute;top:58%;width:16%;height:0;border-radius:0 0 50% 50%;background:var(--c);animation:ldDrip 2.2s .25s ease-in forwards}
.ld-splat::before{left:28%}.ld-splat::after{left:62%;width:12%;animation-delay:.5s}
@keyframes ldSplat{0%{transform:translate(-50%,-50%) scale(.2);opacity:1}12%{transform:translate(-50%,-50%) scale(1.15)}22%{transform:translate(-50%,-50%) scale(1)}80%{opacity:.9}100%{transform:translate(-50%,-40%) scale(1);opacity:0}}
@keyframes ldDrip{to{height:70%}}
.ld-hammer{transform-origin:85% 85%;animation:ldHam .9s cubic-bezier(.5,0,.6,1.4) forwards}
@keyframes ldHam{0%{transform:translate(-30%,-120%) rotate(-75deg);opacity:0}25%{opacity:1;transform:translate(-30%,-120%) rotate(-80deg)}55%{transform:translate(-30%,-95%) rotate(12deg)}70%{transform:translate(-30%,-100%) rotate(-6deg)}85%{opacity:1}100%{transform:translate(-30%,-105%) rotate(-10deg);opacity:0}}
.ld-word{font:900 calc(var(--fs) * .52)/1 var(--fh,system-ui)!important;color:#fff36a;-webkit-text-stroke:2px #8a1200;text-shadow:0 3px 0 #8a1200,0 0 12px #ff5a00;animation:ldWord 1.1s cubic-bezier(.2,1.6,.4,1) forwards;animation-delay:var(--d,0s);opacity:0}
@keyframes ldWord{0%{opacity:0;transform:translate(-50%,-50%) scale(.2) rotate(-12deg)}30%{opacity:1;transform:translate(-50%,-50%) scale(1.15) rotate(-8deg)}75%{opacity:1;transform:translate(-50%,-60%) scale(1) rotate(-8deg)}100%{opacity:0;transform:translate(-50%,-75%) scale(.9) rotate(-8deg)}}
.ld-orb{animation:ldOrb 1.4s linear forwards;animation-delay:var(--d,0s);font-size:calc(var(--fs) * .45)!important}
@keyframes ldOrb{0%{transform:translate(-50%,-50%) rotate(0) translateX(var(--rr)) rotate(0);opacity:1}85%{opacity:1}100%{transform:translate(-50%,-50%) rotate(540deg) translateX(var(--rr)) rotate(-540deg);opacity:0}}
.ld-slap{animation:ldSlap .8s cubic-bezier(.4,0,.2,1) forwards}
@keyframes ldSlap{0%{transform:translate(-160%,-60%) rotate(-50deg);opacity:0}20%{opacity:1}45%{transform:translate(-20%,-50%) rotate(25deg)}60%{transform:translate(30%,-50%) rotate(35deg)}100%{transform:translate(120%,-70%) rotate(70deg);opacity:0}}
.ld-frost{width:calc(var(--ava) * 1.04);height:calc(var(--ava) * 1.04);border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffffffd0,#bfeaff8c 40%,#7cc8ff66 70%,#d9f4ffcc 100%);box-shadow:0 0 0 3px #e8f8ff,0 0 18px #9fe0ff,inset 0 0 14px #fff;animation:ldFrost 2.6s ease-out forwards}
@keyframes ldFrost{0%{transform:translate(-50%,-50%) scale(.3);opacity:0}15%{transform:translate(-50%,-50%) scale(1.05);opacity:1}80%{opacity:1}100%{transform:translate(-50%,-50%) scale(1);opacity:0}}
.ld-boom{animation:ldBoom .9s ease-out forwards;font-size:calc(var(--fs) * 2.2)!important}
@keyframes ldBoom{0%{transform:translate(-50%,-50%) scale(.2);opacity:1}40%{transform:translate(-50%,-50%) scale(1.1);opacity:1}100%{transform:translate(-50%,-50%) scale(1.35);opacity:0}}
.ld-flash{width:calc(var(--ava) * 2.4);height:calc(var(--ava) * 2.4);border-radius:50%;background:radial-gradient(circle,#fff 0 20%,#ffd25acc 40%,#ff6a0055 62%,transparent 70%);animation:ldFlash .6s ease-out forwards}
@keyframes ldFlash{0%{transform:translate(-50%,-50%) scale(.2);opacity:1}100%{transform:translate(-50%,-50%) scale(1.2);opacity:0}}
.ld-smoke{width:calc(var(--ava) * .5);height:calc(var(--ava) * .5);border-radius:50%;background:radial-gradient(circle at 42% 38%,#d8d8d8b0,#8a8a8a80 45%,#55555540 62%,transparent 70%);filter:blur(2px);animation:ldSmoke var(--t,1.4s) ease-out forwards;animation-delay:var(--d,0s);opacity:0}
@keyframes ldSmoke{0%{opacity:.9;transform:translate(-50%,-50%) scale(.5)}35%{opacity:.7}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(var(--s,1.6))}}
.ld-fuse{animation:ldFuse .7s ease-in-out forwards}
@keyframes ldFuse{0%,100%{transform:translate(-50%,-50%) rotate(0) scale(1)}25%{transform:translate(-50%,-50%) rotate(-10deg) scale(1.1)}50%{transform:translate(-50%,-50%) rotate(10deg) scale(1.15)}75%{transform:translate(-50%,-50%) rotate(-8deg) scale(1.2)}}
.ld-crown{animation:ldCrown 3.2s cubic-bezier(.3,1.5,.5,1) forwards;font-size:calc(var(--fs) * 1.05)!important}
@keyframes ldCrown{0%{transform:translate(-50%,-260%) scale(.6);opacity:0}25%{transform:translate(-50%,-50%) scale(1);opacity:1}32%{transform:translate(-50%,-62%) scale(1.05)}40%{transform:translate(-50%,-50%) scale(1)}88%{opacity:1}100%{transform:translate(-50%,-50%) scale(1);opacity:0}}
.ld-ring2{width:calc(var(--ava) * 1.3);height:calc(var(--ava) * 1.3);border-radius:50%;background:conic-gradient(#ff4a4a,#ffd34a,#4aff7a,#4ad4ff,#a24aff,#ff4ad8,#ff4a4a);-webkit-mask:radial-gradient(circle,transparent 58%,#000 60%,#000 66%,transparent 68%);mask:radial-gradient(circle,transparent 58%,#000 60%,#000 66%,transparent 68%);animation:ldRing2 1.6s ease-out forwards}
@keyframes ldRing2{0%{transform:translate(-50%,-50%) scale(.2) rotate(0);opacity:1}100%{transform:translate(-50%,-50%) scale(1.5) rotate(270deg);opacity:0}}
.ld-gem{animation:ldGem 2s ease-in-out forwards}
@keyframes ldGem{0%{transform:translate(-50%,-50%) scale(1.6) rotateY(0)}30%{transform:translate(-50%,-50%) scale(1) rotateY(360deg)}85%{opacity:1;transform:translate(-50%,-50%) scale(1.05) rotateY(720deg)}100%{opacity:0;transform:translate(-50%,-70%) scale(.8) rotateY(720deg)}}
.ld-kiss{animation:ldKiss 2.2s cubic-bezier(.2,1.4,.4,1) forwards}
@keyframes ldKiss{0%{transform:translate(-50%,-50%) scale(2.6) rotate(10deg);opacity:0}25%{transform:translate(-50%,-50%) scale(1) rotate(-14deg);opacity:1}85%{opacity:1}100%{transform:translate(-50%,-50%) scale(1) rotate(-14deg);opacity:0}}
#ldScr .ld-av.shk{animation:ldShk .5s ease-in-out}
#ldScr .ld-av.sq{animation:ldSq .7s cubic-bezier(.2,1.5,.4,1)}
#ldScr .ld-av.frz{filter:saturate(.3) brightness(1.25) hue-rotate(170deg)}
#ldScr .ld-av.soot{filter:brightness(.35) sepia(.6)}
#ldScr .ld-av.glow>.avx{box-shadow:0 0 0 3px #ffd76a,0 0 22px #ffd76a}
@keyframes ldShk{0%,100%{transform:translateX(0)}15%{transform:translateX(-7px) rotate(-6deg)}30%{transform:translateX(6px) rotate(5deg)}45%{transform:translateX(-5px) rotate(-4deg)}60%{transform:translateX(4px) rotate(3deg)}75%{transform:translateX(-2px)}}
@keyframes ldSq{0%{transform:scale(1)}20%{transform:scaleX(1.25) scaleY(.62)}55%{transform:scaleX(.92) scaleY(1.08)}100%{transform:scale(1)}}"""

anchor = "@keyframes ldpkEdge{0%,100%{opacity:.35;transform:scaleX(.7)}50%{opacity:.95;transform:scaleX(1)}}`;"
s = rep(s, anchor, anchor[:-2] + CSS + "`;")

# ------------------------------------------------------------------ the cards' markup, the fx layer, the 💬 key
s = rep(s, '''${[0, 1, 2, 3].map(i => `<div class="ld-card" data-k="${i}"><div class="ld-row"><div class="ld-av"></div><div class="ld-ds"></div></div><div class="ld-nm"><b></b><small></small></div></div>`).join("")}''',
        '''${[0, 1, 2, 3].map(i => `<div class="ld-card" data-k="${i}"><div class="ld-nm"><span class="ld-fl"></span><b></b></div><div class="ld-row"><div class="ld-av"></div><div class="ld-ds"></div></div><div class="ld-ft"><small class="ld-st"></small><button class="ld-gf off" data-a="gift" aria-label="Gift">🎁</button></div><div class="ld-bub"></div></div>`).join("")}<div class="ld-fx" id="ldFx"></div>''')
# the keys: 💬 and 🎁; a tap outside an open panel only closes it
s = rep(s, '''  ov.addEventListener("pointerdown", e => {
    const b = e.target.closest("[data-a]"); if (b) { e.preventDefault(); try { Snd.click(); } catch (x) {} const a = b.dataset.a; if (a === "x") ldExitAsk(); else if (a === "snd") { try { toggleMute(); } catch (x) {} ldUI(); } else if (a === "mic" || a === "spk") shVoiceBtn(a); return; }''',
        '''  ov.addEventListener("pointerdown", e => {
    const pan = ov.querySelector(".ld-pan"); if (pan) { if (pan.contains(e.target)) return; ldPanClose(); const k = e.target.closest("[data-a]"); if (!k || k.dataset.a === "chat" || k.dataset.a === "gift") return; }   // (a panel is open: a tap outside it only closes it)
    const b = e.target.closest("[data-a]"); if (b) { e.preventDefault(); try { Snd.click(); } catch (x) {} const a = b.dataset.a; if (a === "x") ldExitAsk(); else if (a === "snd") { try { toggleMute(); } catch (x) {} ldUI(); } else if (a === "mic" || a === "spk") shVoiceBtn(a); else if (a === "chat") ldChatOpen(); else if (a === "gift") ldGiftOpen(+b.closest(".ld-card").dataset.s); return; }''')

# ------------------------------------------------------------------ the layout: big avatars, the dice box
s = rep(s, '''  else { B = Math.max(200, Math.min(W - 12, H - 250)); side = 0; }
  LDU.bx = Math.round((W - B) / 2); LDU.by = Math.round(land ? (H - B) / 2 : Math.max(118, (H - B) / 2));''',
        '''  else { B = Math.max(200, Math.min(W - 12, H - 2 * (Math.min(96, (W / 2 - 10) * 0.42) + 74))); side = 0; }   // (upright: the big cards above and below the board)
  const cw0 = land ? Math.min(side - 14, 230) : Math.min(W / 2 - 10, 230), ava = Math.round(Math.max(44, Math.min(land ? 104 : 96, cw0 * (land ? 0.5 : 0.42), land ? (B - 212) / 2 : 999)));   // (landscape: the two cards of a side leave 56 px between them for the keys / the info)   // the avatar: as big as the card allows (the owner, Dec 11: "our avatar is small")
  LDU.ava = ava; ov.style.setProperty("--ava", ava + "px"); ov.style.setProperty("--dsz", Math.round(ava * 0.74) + "px");
  if (!document.documentElement.matches(".igk,.osk")) ov.style.setProperty("--ldh", H + "px");   // (the height with no keyboard up: kept while one is, see html.igk #ldScr)
  const cardH = ava + 74;
  LDU.bx = Math.round((W - B) / 2); LDU.by = Math.round(land ? (H - B) / 2 : Math.max(cardH + 16, (H - B) / 2));''')
s = rep(s, '''  const cw = land ? Math.min(side - 14, 210) : Math.min(W / 2 - 10, 210);''', '''  const cw = cw0;''')
s = rep(s, '''    else { el.style.left = (left ? LDU.bx : LDU.bx + B - cw) + "px"; el.style.top = top ? LDU.by - 8 - 96 + "px" : LDU.by + B + 8 + "px"; el.style.bottom = ""; }''',
        '''    else { el.style.left = (left ? LDU.bx : LDU.bx + B - cw) + "px"; el.style.top = top ? LDU.by - 8 - cardH + "px" : LDU.by + B + 8 + "px"; el.style.bottom = ""; }''')

# ------------------------------------------------------------------ the cards' contents
s = rep(s, '''    const key = [s, p.name, p.avatar, p.frame, p.cc, G.out[s], LDU.net && LDU.net.bot ? LDU.net.bot[s] : 0, p.away].join("|");
    if (el.dataset.key !== key) {
      el.dataset.key = key; el.style.setProperty("--c", col[1]); el.style.setProperty("--cl", col[0]); el.style.setProperty("--cd", col[2]);
      el.querySelector(".ld-av").innerHTML = avHTML(p.avatar | 0, p.frame | 0, 50) + `<span class="ld-ring"></span>`;
      el.querySelector(".ld-nm b").textContent = ldName(s);
      el.querySelector(".ld-nm small").innerHTML = (p.cc ? flagHTML(p.cc, 12) + " " : "") + esc(G.out[s] ? T("Chiqib ketdi") : p.away ? T("aloqa uzildi") : (LDU.net && LDU.net.bot && LDU.net.bot[s]) || p.bot ? "🤖 " + T("Bot") : p.sub || T(col[3]));
    }''',
        '''    const key = [s, p.name, p.avatar, p.frame, p.cc, G.out[s], LDU.net && LDU.net.bot ? LDU.net.bot[s] : 0, p.away, LDU.ava, ldSoc()].join("|");
    if (el.dataset.key !== key) {
      el.dataset.key = key; el.dataset.s = s; el.style.setProperty("--c", col[1]); el.style.setProperty("--cl", col[0]); el.style.setProperty("--cd", col[2]);
      el.querySelector(".ld-av").innerHTML = avHTML(p.avatar | 0, p.frame | 0, LDU.ava || 50) + `<span class="ld-ring"></span>`;
      el.querySelector(".ld-nm b").textContent = ldName(s);
      el.querySelector(".ld-fl").innerHTML = p.cc ? flagHTML(p.cc, Math.round(Math.min(22, 10 + (LDU.ava || 50) * 0.1))) : "";
      el.querySelector(".ld-st").dataset.t = G.out[s] ? T("Chiqib ketdi") : p.away ? T("aloqa uzildi") : (LDU.net && LDU.net.bot && LDU.net.bot[s]) || p.bot ? "🤖 " + T("Bot") : p.sub || T(col[3]);
      { const gf = el.querySelector(".ld-gf"), mine = ldMine(s); gf.classList.toggle("off", !ldSoc() || !!G.out[s]); gf.classList.toggle("ch", mine); gf.dataset.a = mine ? "chat" : "gift"; gf.textContent = mine ? "💬" : "🎁"; gf.setAttribute("aria-label", mine ? "Chat" : "Gift"); }   // (my card: 💬 the chat; the others': 🎁 the gift center)
      el.querySelector(".ld-bub").className = "ld-bub";
    }
    { const st = el.querySelector(".ld-st"), mc = ldMine(s) && ldSoc() && !G.out[s] && !p.away, h = mc ? `<span class="coin"></span>${fmt(profile.coins || 0)}` : esc(st.dataset.t || ""); if (st.dataset.h !== h) { st.dataset.h = h; st.innerHTML = h; } }   // (my card: my coins - what the gifts cost)''')

# ------------------------------------------------------------------ a capture: the bots react
s = rep(s, '''if (!fast) { ldBan(ldMine(e.by) ? T("Urdingiz!") : ldMine(e.s) ? T("Toshingiz urildi!") : T("Urildi!"), ldMine(e.s) ? "bad" : "cut", 1200);''',
        '''if (!fast) { ldBotCut(e.by, e.s); ldBan(ldMine(e.by) ? T("Urdingiz!") : ldMine(e.s) ? T("Toshingiz urildi!") : T("Urildi!"), ldMine(e.s) ? "bad" : "cut", 1200);''')
# a new match: the panels and the effects of the last one go; the bots may say hello
s = rep(s, '''  ov.classList.add("on"); ldLayout(); ldLoop();
  if (o.mode !== "online") { ldBan(T(LD_MNAME[LDU.gm]) + " · " + TT("{0} o'yinchi", LDU.n), "turn", 1400); ldLater(900, ldTurn); }''',
        '''  ov.classList.add("on"); ldPanClose(); { const fx = $("ldFx"); if (fx) fx.innerHTML = ""; } ldLayout(); ldLoop();
  if (o.mode !== "online") { ldBan(T(LD_MNAME[LDU.gm]) + " · " + TT("{0} o'yinchi", LDU.n), "turn", 1400); ldLater(900, ldTurn); }
  if (o.mode === "bot" && Math.random() < 0.5) { const b = 1 + Math.floor(Math.random() * (LDU.n - 1)); ldBotSay(b, ["Salom! 👋", "Omad! 🍀", "😎"], 1600 + Math.random() * 1500); }''')
# bots with different names (two "Sofia" at one table)
s = rep(s, '''      else { const b = botPlayer(5, 40); LDU.pl.push({name: String(b.name).replace(/^🤖\\s*/, ""), avatar: b.avatar, frame: b.frame, cc: cc(), bot: true, lv: o.lv || "mid"}); }''',
        '''      else { let b, nm, k = 0; do { b = botPlayer(5, 40); nm = String(b.name).replace(/^🤖\\s*/, ""); } while (k++ < 12 && LDU.pl.some(q => q.name === nm)); LDU.pl.push({name: nm, avatar: b.avatar, frame: b.frame, cc: cc(), bot: true, lv: o.lv || "mid"}); }   // (no two bots with one name)''')

# ------------------------------------------------------------------ the module: chat, gifts, the effects, the bots, online
MOD = r"""
// ---- the match chat and the gift center (the owner, Dec 11: "you can write messages; gifts can be sent; everything animated")
const LD_GIFTS = [   // k: what it does where it lands; p: the price in coins (the rose is free)
  {id: "rose", e: "🌹", n: "Atirgul", p: 0, k: "love"}, {id: "kiss", e: "💋", n: "O'pich", p: 30, k: "kiss"}, {id: "clap", e: "👏", n: "Qarsak", p: 30, k: "clap"},
  {id: "tomato", e: "🍅", n: "Pomidor", p: 50, k: "splat", c: ["#e8261c", "#ff7a5a", "#a50d08"]}, {id: "egg", e: "🥚", n: "Tuxum", p: 50, k: "splat", c: ["#fff6dc", "#ffb300", "#f3e6c0"]},
  {id: "hammer", e: "🔨", n: "Bolg'a", p: 80, k: "bonk"}, {id: "slipper", e: "🥿", n: "Shippak", p: 80, k: "slap"}, {id: "snow", e: "❄️", n: "Qor to'pi", p: 80, k: "ice"},
  {id: "party", e: "🎉", n: "Bayram", p: 100, k: "confetti"}, {id: "bomb", e: "💣", n: "Bomba", p: 150, k: "boom"}, {id: "crown", e: "👑", n: "Toj", p: 300, k: "crown"}, {id: "gem", e: "💎", n: "Olmos", p: 500, k: "gem"}];
const LD_GIFT = Object.fromEntries(LD_GIFTS.map(g => [g.id, g]));
const LD_NICE = new Set(["rose", "kiss", "clap", "party", "crown", "gem"]);
const ldSoc = () => LDU.mode === "bot" || LDU.mode === "online";   // (one phone for 2-4 people: nobody to write to)
function ldAt(el) {   // the middle of an element in the Ludo screen's own pixels (also on a turned page: offsets, not the screen's rectangles)
  const ov = $("ldScr"); let x = el.offsetWidth / 2, y = el.offsetHeight / 2, n = el;
  while (n && n !== ov) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
  return {x, y};
}
const ldCardOf = s => { const G = LDU.G, ov = $("ldScr"); return G && ov ? ov.querySelector(`.ld-card[data-k="${ldCorner(G, s)}"]`) : null; };
function ldPanClose() { const ov = $("ldScr"); if (!ov) return; ov.querySelectorAll(".ld-pan").forEach(p => p.remove()); try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {} }
function ldPan(html) { ldPanClose(); const ov = $("ldScr"), p = document.createElement("div"); p.className = "ld-pan"; p.innerHTML = html; ov.appendChild(p); try { Snd.pop(); } catch (e) {} p.querySelectorAll(".ld-px").forEach(b => b.onclick = () => { try { Snd.click(); } catch (e) {} ldPanClose(); }); return p; }
// ---- the chat
function ldChatOpen() {
  if (!ldSoc() || !LDU.G) return;
  const p = ldPan(`<div class="ld-ph">💬 ${esc(T("Chat"))}<button class="ld-px" style="margin-left:auto">✕</button></div>
    <div class="ld-qp">${CHAT.map(c => `<button data-m="${esc(c)}">${esc(T(c))}</button>`).join("")}</div>
    <div class="ld-em">${EMOJIS.map(c => `<button data-m="${esc(c)}">${c}</button>`).join("")}</div>
    <div class="ld-ty"><input maxlength="40" autocomplete="off" enterkeyhint="send" placeholder="${esc(T("Xabar yozing…"))}"><button aria-label="Send">➤</button></div>`);
  p.id = "ldChatP";
  p.querySelectorAll("[data-m]").forEach(b => b.onclick = () => ldChatSend(b.dataset.m));
  const inp = p.querySelector("input"), go = () => { const t = inp.value.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40); if (!t) return; inp.value = ""; ldChatSend(t); };
  p.querySelector(".ld-ty button").onclick = go; inp.onkeydown = e => { if (e.key === "Enter") go(); e.stopPropagation(); };
}
function ldChatSend(msg) {
  const G = LDU.G; if (!G || !ldSoc()) return;
  if (performance.now() - (ldChatSend.last || 0) < 700) return; ldChatSend.last = performance.now();
  const me = LDU.mode === "online" ? LDU.net.seat : 0;
  ldPanClose(); ldBubble(me, msg, true);
  if (LDU.mode === "online") Net.send({t: "ldchat", msg});
  else {   // the bots answer now and then (as in the billiards)
    const bots = LDU.pl.map((p, s) => p && p.bot && !G.out[s] ? s : -1).filter(s => s > 0), rep = AI_REPLY[msg];
    if (bots.length && (rep || Math.random() < 0.35)) ldBotSay(pick(bots), rep || ["😅", "👍", "😎", "Ha-ha 😂"], 900 + Math.random() * 900);
  }
}
function ldBubble(s, msg, mine) {   // a speech bubble over a player's card
  const c = ldCardOf(s); if (!c) return; const b = c.querySelector(".ld-bub"); if (!b) return;
  const t = T(String(msg)), em = !/[\p{L}\p{N}]/u.test(t) && [...t].length <= 4;
  b.textContent = t; b.className = "ld-bub" + (em ? " em" : ""); void b.offsetWidth; b.classList.add("on");
  clearTimeout(b._t); b._t = setTimeout(() => { b.classList.remove("on"); b.classList.add("off"); }, 3200);
  try { if (STK_VOX[t] && !(LDU.pl[s] && LDU.pl[s].bot)) Snd.stk(t); else Snd.pop(); } catch (e) {}
}
// ---- the gift center
function ldGiftOpen(to) {
  const G = LDU.G; if (!G || !ldSoc() || G.over) return;
  const others = []; for (let s = 0; s < G.n; s++) if (!ldMine(s) && !G.out[s]) others.push(s);
  if (!others.length) return;
  if (!others.includes(to)) to = others[0];
  const sel = {to, g: "rose"};
  const p = ldPan(`<div class="ld-ph">🎁 ${esc(T("Sovg'alar markazi"))}<span class="ld-cn"><span class="coin"></span><span class="v">${fmt(profile.coins || 0)}</span></span><button class="ld-px">✕</button></div>
    <div class="ld-to"><span>${esc(T("Kimga"))}:</span>${others.map(s => { const q = LDU.pl[s] || {}; return `<button data-to="${s}">${avHTML(q.avatar | 0, 0, 24)}<b>${esc(ldName(s))}</b></button>`; }).join("")}${others.length > 1 ? `<button class="all" data-to="-1">👥 ${esc(T("Hammaga"))}</button>` : ""}</div>
    <div class="ld-gg">${LD_GIFTS.map((g, i) => `<button class="ld-gt" data-g="${g.id}" style="--d:${(i * 0.17).toFixed(2)}s"><i>${g.e}</i><b>${esc(T(g.n))}</b>${g.p ? `<small><span class="coin"></span>${fmt(g.p)}</small>` : `<small class="free">${esc(T("Bepul"))}</small>`}</button>`).join("")}</div>
    <button class="ld-send"></button>`);
  p.id = "ldGiftP";
  const paint = () => {
    const n = sel.to < 0 ? others.length : 1, g = LD_GIFT[sel.g], cost = g.p * n, coins = profile.coins || 0;
    p.querySelectorAll("[data-to]").forEach(b => b.classList.toggle("on", +b.dataset.to === sel.to));
    p.querySelectorAll("[data-g]").forEach(b => { b.classList.toggle("on", b.dataset.g === sel.g); b.classList.toggle("poor", LD_GIFT[b.dataset.g].p * n > coins); });
    const sb = p.querySelector(".ld-send"); sb.innerHTML = `${g.e} ${esc(T("Yuborish"))}${cost ? ` · <span class="coin"></span> ${fmt(cost)}` : ` · ${esc(T("Bepul"))}`}`; sb.disabled = cost > coins;
    p.querySelector(".ld-cn .v").textContent = fmt(coins);
  };
  p.querySelectorAll("[data-to]").forEach(b => b.onclick = () => { sel.to = +b.dataset.to; try { Snd.click(); } catch (e) {} paint(); });
  p.querySelectorAll("[data-g]").forEach(b => b.onclick = () => { sel.g = b.dataset.g; try { Snd.click(); } catch (e) {} paint(); });
  p.querySelector(".ld-send").onclick = () => { if (ldGiftSend(sel.g, sel.to)) ldPanClose(); else paint(); };
  paint();
}
function ldGiftSend(id, to) {   // pays, throws it (to one player or, to = -1, to everybody), tells the others
  const G = LDU.G, g = LD_GIFT[id]; if (!G || !g || !ldSoc() || G.over) return false;
  if (performance.now() - (ldGiftSend.last || 0) < 1100) return false;
  const me = LDU.mode === "online" ? LDU.net.seat : 0, tos = [];
  for (let s = 0; s < G.n; s++) if (s !== me && !G.out[s] && (to < 0 || s === to)) tos.push(s);
  if (!tos.length) return false;
  const cost = g.p * tos.length;
  if ((profile.coins || 0) < cost) { toast("😕", T("Tanga yetmaydi"), ""); return false; }
  ldGiftSend.last = performance.now();
  if (cost) { profile.coins -= cost; try { save(); } catch (e) {} try { Snd.coin(3); } catch (e) {} }
  tos.forEach((s, i) => setTimeout(() => ldThrow(id, me, s), i * 180));
  if (LDU.mode === "online") Net.send({t: "ldgift", to: to < 0 ? -1 : to, g: id});
  else tos.forEach(s => ldBotGot(s, id, me));
  ldUI();
  return true;
}
// ---- the throw and what happens where it lands
function ldThrow(id, from, to) {
  const g = LD_GIFT[id], ov = $("ldScr"), fx = $("ldFx"), a = ldCardOf(from), b = ldCardOf(to); if (!g || !fx || !a || !b || !LDU.on) return;
  const A = ldAt(a.querySelector(".ld-av")), B = ldAt(b.querySelector(".ld-av")), tok = LDU.tok;
  const el = document.createElement("div"); el.className = "ld-fly"; el.textContent = g.e; fx.appendChild(el);
  const nice = LD_NICE.has(id), dist = Math.hypot(B.x - A.x, B.y - A.y), hgt = Math.max(70, dist * 0.32), dur = Math.min(1000, 620 + dist * 0.6), t0 = performance.now(), spin = nice ? 0 : (B.x > A.x ? 1 : -1) * (id === "hammer" || id === "slipper" ? 900 : 540);
  let lastTr = 0;
  try { Snd.whoosh(); } catch (e) {}
  const step = now => {
    if (tok !== LDU.tok || !el.isConnected) return el.remove();
    const k = Math.min(1, (now - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    const x = A.x + (B.x - A.x) * e, y = A.y + (B.y - A.y) * e - Math.sin(Math.PI * e) * hgt, sc = 0.7 + 0.7 * Math.sin(Math.PI * e) + 0.3 * e;
    el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${nice ? Math.sin(k * 12) * 14 : spin * e}deg) scale(${sc})`;
    if (now - lastTr > 34 && k < 0.95) { lastTr = now; const tr = document.createElement("i"); tr.className = "ld-trail"; tr.style.left = x + "px"; tr.style.top = y + "px"; if (!nice) tr.style.background = "radial-gradient(circle,#fff8,#fff3 50%,transparent 70%)"; fx.appendChild(tr); setTimeout(() => tr.remove(), 520); }
    if (k < 1) requestAnimationFrame(step); else { el.remove(); ldHit(g, b, B); }
  };
  requestAnimationFrame(step);
}
function ldFxAdd(x, y, cls, html, ms, vars) {   // one piece of an effect at (x, y) of the Ludo screen, gone after ms
  const fx = $("ldFx"); if (!fx) return null;
  const w = document.createElement("div"); w.className = "ld-fxe"; w.style.left = x + "px"; w.style.top = y + "px";
  const e = document.createElement("i"); e.className = cls; if (html) e.innerHTML = html; if (vars) for (const k in vars) e.style.setProperty(k, vars[k]);
  w.appendChild(e); fx.appendChild(w); setTimeout(() => w.remove(), ms || 2000); return e;
}
function ldAvFx(card, cls, ms) { const av = card.querySelector(".ld-av"); if (!av) return; av.classList.remove(cls); void av.offsetWidth; av.classList.add(cls); clearTimeout(av["_" + cls]); av["_" + cls] = setTimeout(() => av.classList.remove(cls), ms); }
function ldHit(g, card, P) {
  const A = LDU.ava || 60, R = (a, b) => a + Math.random() * (b - a), px = v => Math.round(v) + "px", snd = f => { try { f(); } catch (e) {} };
  const burst = (n, html, rad, t, extra) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R(-0.3, 0.3), r = R(rad * 0.6, rad); ldFxAdd(P.x, P.y, "ld-pt", typeof html === "function" ? html(i) : html, t * 1000 + 200, {"--dx": px(Math.cos(a) * r), "--dy": px(Math.sin(a) * r), "--r": R(-200, 200) + "deg", "--t": t + "s", "--d": R(0, 0.12).toFixed(2) + "s", "--s": R(0.5, 1.1).toFixed(2), ...(extra || {})}); } };
  const up = (n, list, h, t) => { for (let i = 0; i < n; i++) ldFxAdd(P.x + R(-A * 0.3, A * 0.3), P.y, "ld-up", pick(list), t * 1000 + 900, {"--dx": px(R(-A * 0.5, A * 0.5)), "--h": px(h * R(0.7, 1.2)), "--t": t + "s", "--d": (i * 0.13).toFixed(2) + "s", "font-size": px(A * R(0.22, 0.36))}); };
  switch (g.k) {
    case "love": ldFxAdd(P.x, P.y, "ld-pop ld-fade", g.e, 1700, {"--d": "1.1s"}); up(8, ["❤️", "💖", "💕", "💗"], A * 1.3, 1.6); snd(() => Snd.pop()); snd(() => Snd.bell()); ldAvFx(card, "glow", 1600); break;
    case "kiss": ldFxAdd(P.x, P.y, "ld-kiss", g.e, 2300); up(5, ["💕", "❤️"], A, 1.4); snd(() => Snd.pop()); ldAvFx(card, "glow", 1800); break;
    case "clap": ldFxAdd(P.x, P.y, "ld-pop ld-fade", g.e, 1500, {"--d": "0.9s"}); for (let i = 0; i < 4; i++) setTimeout(() => { ldFxAdd(P.x + R(-A * 0.7, A * 0.7), P.y + R(-A * 0.6, A * 0.4), "ld-pop ld-fade", g.e, 1100, {"--d": "0.5s", "font-size": px(A * 0.32)}); snd(() => Snd.tick()); }, 140 + i * 150); break;
    case "splat": ldAvFx(card, "shk", 520); ldFxAdd(P.x, P.y, "ld-splat", "", 2700, {"--c": g.c[0], "--c2": g.c[1], "--c3": g.c[2]}); burst(10, "", A * 0.9, 0.7, {"width": "9px", "height": "9px", "border-radius": "50%", "background": g.c[g.id === "egg" ? 1 : 0]}); snd(() => Snd.knock()); snd(() => Snd.foul()); break;
    case "bonk": ldFxAdd(P.x, P.y, "ld-hammer", g.e, 1000); setTimeout(() => { ldAvFx(card, "sq", 750); ldFxAdd(P.x, P.y - A * 0.45, "ld-word", "BONK!", 1200); for (let i = 0; i < 3; i++) ldFxAdd(P.x, P.y - A * 0.5, "ld-orb", "💫", 1500, {"--rr": px(A * 0.42), "--d": (i * 0.12).toFixed(2) + "s"}); snd(() => Snd.knock()); }, 470); break;
    case "slap": ldFxAdd(P.x, P.y, "ld-slap", g.e, 850); setTimeout(() => { ldAvFx(card, "shk", 520); ldFxAdd(P.x + A * 0.2, P.y - A * 0.35, "ld-word", "POW!", 1200); snd(() => Snd.knock()); snd(() => Snd.whoosh()); }, 330); break;
    case "ice": ldFxAdd(P.x, P.y, "ld-frost", "", 2700); ldAvFx(card, "frz", 2400); burst(9, () => pick(["❄️", "❅", "❆"]), A * 0.95, 1.1, {"font-size": px(A * 0.24), "color": "#dff6ff"}); snd(() => Snd.bell()); break;
    case "confetti": ldFxAdd(P.x, P.y, "ld-pop ld-fade", g.e, 1500, {"--d": "0.8s"}); { const C = ["#ff4a6a", "#ffd34a", "#4ad97a", "#4ab8ff", "#b04aff", "#ff8a2a"]; for (let i = 0; i < 26; i++) ldFxAdd(P.x, P.y, "ld-cf", "", 1900, {"--dx": px(R(-A * 1.6, A * 1.6)), "--dy": px(R(-A * 1.6, -A * 0.4)), "--r": R(-720, 720) + "deg", "--t": R(1.1, 1.7).toFixed(2) + "s", "--d": R(0, 0.15).toFixed(2) + "s", "background": pick(C)}); } snd(() => Snd.pop()); snd(() => Snd.coin(3)); break;
    case "boom": ldFxAdd(P.x, P.y, "ld-fuse", g.e + `<span style="position:absolute;right:-10%;top:-22%;font-size:.5em">✨</span>`, 720); setTimeout(() => { ldFxAdd(P.x, P.y, "ld-flash", "", 700); ldFxAdd(P.x, P.y, "ld-boom", "💥", 950); ldAvFx(card, "soot", 1700); ldAvFx(card, "shk", 520); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; ldFxAdd(P.x, P.y, "ld-smoke", "", 1600, {"--dx": px(Math.cos(a) * A * 0.8), "--dy": px(Math.sin(a) * A * 0.6 - A * 0.3), "--s": "1.8", "--t": "1.3s", "--d": (i * 0.03).toFixed(2) + "s"}); } snd(() => Snd.whoosh()); snd(() => Snd.knock()); snd(() => Snd.foul()); }, 680); break;
    case "crown": ldFxAdd(P.x, P.y - A * 0.55, "ld-crown", g.e, 3300); setTimeout(() => { burst(10, "✨", A * 0.9, 1, {"font-size": px(A * 0.22)}); ldAvFx(card, "glow", 2400); snd(() => Snd.bell()); }, 700); break;
    case "gem": ldFxAdd(P.x, P.y, "ld-gem", g.e, 2100); ldFxAdd(P.x, P.y, "ld-ring2", "", 1700); burst(12, () => pick(["✨", "💠", "⭐"]), A * 1.05, 1.2, {"font-size": px(A * 0.2)}); ldAvFx(card, "glow", 2000); snd(() => Snd.bell()); snd(() => Snd.coin(5)); break;
  }
}
// ---- the bots: they answer, say something after a capture, thank for a gift or throw something back
function ldBotSay(s, list, ms) {
  if (LDU.mode !== "bot") return; const tok = LDU.tok;
  setTimeout(() => { const G = LDU.G; if (tok === LDU.tok && LDU.on && G && !G.over && !G.out[s] && LDU.pl[s] && LDU.pl[s].bot) ldBubble(s, pick(list)); }, ms || 900);
}
function ldBotGot(s, id, from) {   // a bot got a gift
  if (LDU.mode !== "bot" || !(LDU.pl[s] && LDU.pl[s].bot)) return;
  const tok = LDU.tok, wait = 1500 + Math.random() * 900;
  if (LD_NICE.has(id)) { if (Math.random() < 0.75) ldBotSay(s, ["Rahmat! 🙏", "😍", "👍", "Qoyil! 🔥"], wait); return; }
  if (Math.random() < 0.45) setTimeout(() => { const G = LDU.G; if (tok === LDU.tok && LDU.on && G && !G.over && !G.out[s] && !G.out[from]) ldThrow(pick(["tomato", "egg", "snow", id]), s, from); }, wait + 300);
  else ldBotSay(s, ["😡", "Ha-ha 😂", "Voy! 😮", "😢"], wait);
}
function ldBotCut(by, victim) {   // a capture: the bots at the table may say something (now and then)
  if (LDU.mode !== "bot") return;
  const bb = LDU.pl[by] && LDU.pl[by].bot, vb = LDU.pl[victim] && LDU.pl[victim].bot, r = Math.random();
  if (bb && r < 0.3) ldBotSay(by, ["Ha-ha 😂", "😎", "Kechirasiz 😅"], 1300);
  else if (vb && r < 0.6) { if (r < 0.4 && !(LDU.G && LDU.G.out[by])) { const tok = LDU.tok; setTimeout(() => { if (tok === LDU.tok && LDU.on && LDU.G && !LDU.G.over) ldThrow(pick(["tomato", "egg", "hammer"]), victim, by); }, 1500); } else ldBotSay(victim, ["Voy! 😮", "😡", "😢"], 1300); }
}
// ---- online: the server relays the chat and the gifts to the other seats
Net.on("ldchat", m => { if (!LDU.on || LDU.mode !== "online" || !LDU.net || String(m.room) !== LDU.net.room) return; const s = m.s | 0; if (s !== LDU.net.seat) ldBubble(s, String(m.msg || "").slice(0, 40)); });
Net.on("ldgift", m => {
  if (!LDU.on || LDU.mode !== "online" || !LDU.net || String(m.room) !== LDU.net.room || !LD_GIFT[m.g] || !LDU.G) return;
  const from = m.s | 0, to = m.to | 0; if (from === LDU.net.seat) return;
  const tos = []; for (let s = 0; s < LDU.G.n; s++) if (s !== from && !LDU.G.out[s] && (to < 0 || s === to)) tos.push(s);
  tos.forEach((s, i) => setTimeout(() => ldThrow(m.g, from, s), i * 180));
});
"""
anchor2 = "const ldPrize = (stake, n) => Math.floor(stake * n * 0.9);"
s = rep(s, anchor2, MOD.strip("\n") + "\n" + anchor2)

s = rep(s, 'if (typeof LDPK !== "undefined" && LDPK) { ldModesClose(); guard(); return; }   // the Ludo mode window',
        'if (typeof LDPK !== "undefined" && LDPK) { ldModesClose(); guard(); return; }   // the Ludo mode window\nif (typeof ldPanClose === "function" && document.querySelector("#ldScr .ld-pan")) { ldPanClose(); guard(); return; }   // the Ludo chat / gift center')
open(PATH, "w", encoding="utf-8").write(s)

# ------------------------------------------------------------------ the server: relay "ldchat" / "ldgift" in a running Ludo match
v = rep(v, '''const BG_T = new Set(["bcreate", "bjoin", "bleave", "bstart", "bsearch", "bmove", "bover", "boffer", "brematch", "bresume", "bvoice", "mact", "ainp", "lact"]);''',
        '''const BG_T = new Set(["bcreate", "bjoin", "bleave", "bstart", "bsearch", "bmove", "bover", "boffer", "brematch", "bresume", "bvoice", "mact", "ainp", "lact", "ldchat", "ldgift"]);
const LD_GIFT_IDS = new Set(["rose", "kiss", "clap", "tomato", "egg", "hammer", "slipper", "snow", "party", "bomb", "crown", "gem"]);   // the Ludo gift center's things (the page pays for them with its coins)''')
v = rep(v, '''  if (m.t === "lact") return r.game === "ludo" ? ldAct(r, seat, m) : undefined;
  if (r.game === "ludo") return;''',
        '''  if (m.t === "lact") return r.game === "ludo" ? ldAct(r, seat, m) : undefined;
  if (m.t === "ldchat" || m.t === "ldgift") {   // a Ludo match's chat line / a thrown gift: to the other seats (the bots have no phone)
    if (r.game !== "ludo") return;
    if (m.t === "ldchat") {
      if (!bucket(ws, "ldchat", 6, 1500)) return;
      const msg = cleanChat(String(m.msg || "").replace(/[\\u0000-\\u001f<>]/g, "").trim().slice(0, 40)); if (!msg) return;
      return bToAll(r, {t: "ldchat", room: r.id, s: seat, msg}, seat);
    }
    if (!bucket(ws, "ldgift", 5, 2000)) return;
    const g = String(m.g || ""), to = Number.isInteger(m.to) ? m.to : -2; if (!LD_GIFT_IDS.has(g) || to < -1 || to >= r.max || to === seat) return;
    return bToAll(r, {t: "ldgift", room: r.id, s: seat, to, g}, seat);
  }
  if (r.game === "ludo") return;''')
open(SRV, "w", encoding="utf-8").write(v)
print("ok")
