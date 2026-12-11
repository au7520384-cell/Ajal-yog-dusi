#!/usr/bin/env python3
"""The Elo rating screen of the page (Dec 11 (11)): run once from the repo root:  python3 tools/elo_client.py   (refuses to run twice)

The owner, Dec 11 (a screenshot of another app's national rating): "a rating like this, ours will look nicer; counted like the world chess rating; it is not reset to 0
like the weekly one; 8-ball, 9-ball, shashka, chess, mafia, hockey, Ludo; ours for the whole world, not only Uzbekistan".
server/elo.js counts it, GET /api/elo answers. This adds:
  - the screen #eloScr, built in JS (every label is T(): no Uzbek in the page's markup): the title with a laurel emblem, World / my country, the 7 games, a card with the scope
    (globe or flag, the counts: players / rated matches / rated players, when the table was drawn), my card (rating, place, 7 days, win %, peak, games still needed) and the table
    (# with the laurel medals, the player with flag and games, rating, 7 days, win %), the help (i)
  - a gold "📈 Elo" tab on the ratings screen, the screen in MENU_SCREENS / DEMO_COVER, go("eloScr")
  - the server's push {t: "elo"} after a rated match: a toast "8-ball: 1220 (+20)"
"""
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
p = root / "index.html"; s = p.read_text(encoding="utf8")
if "function buildElo(" in s: sys.exit("already applied")

def rep(a, b):
    global s
    n = s.count(a); assert n == 1, (n, a[:80]); s = s.replace(a, b)

CSS = r"""/* ---- the Elo rating screen (Dec 11 (11), tools/elo_client.py): the ratings screen's gold and navy, two columns: the scope + my card | the table */
#eloScr{padding:60px 10px 6px;--lbrow:clamp(25px,6.6vh,44px);--lbmd:calc(var(--lbrow) * 1.12);--lbav:calc(var(--lbrow) - 6px);--lbst:calc(var(--lbrow) * .7);--lbfl:calc(var(--lbrow) * .5);--lbnm:calc(var(--lbrow) * .48);--lbsb:calc(var(--lbrow) * .34);--elocols:calc(var(--lbmd) + 6px) minmax(0,1fr) 4.4em 3.8em 3.3em}
#eloScr .head{margin-bottom:clamp(3px,1vh,8px);gap:clamp(6px,1.4vw,12px);max-width:1120px}
#eloScr .head .back{width:clamp(28px,8.2vh,46px)!important;height:clamp(28px,8.2vh,46px)!important;flex:none}
.eloTitle{display:flex;align-items:center;gap:.35em;min-width:0;font-family:var(--fh);font-style:italic;font-size:clamp(17px,5.8vh,31px);line-height:1;white-space:nowrap}
.eloTitle span{background:linear-gradient(#fff6c4,#f4bf36 55%,#b27500);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 #3a2400) drop-shadow(0 0 8px #ffb02077);padding-right:.15em;overflow:hidden;text-overflow:ellipsis}
.eloLogo{flex:none;width:1.6em;height:1.6em;margin:-.2em 0;background:var(--elo-emb) center/contain no-repeat;filter:drop-shadow(0 2px 3px #000a)}
.eloSeg{margin-left:auto;flex:none;display:flex;padding:3px;border-radius:999px;background:#0a1236;border:1.5px solid #d9a22a;box-shadow:inset 0 2px 4px #000a,0 0 10px #ffb30033}
.eloSeg button{border:0;cursor:pointer;display:flex;align-items:center;gap:.35em;font-family:var(--fh);font-size:clamp(11px,3.1vh,16px);color:#cfd9f5;background:none;padding:clamp(3px,.9vh,7px) clamp(10px,1.8vw,18px);border-radius:999px;white-space:nowrap}
.eloSeg button.on{color:#3a2300;background:linear-gradient(#ffe27a,#f2a615 60%,#c27a00);box-shadow:inset 0 1px 0 #fff9,0 1px 4px #000a}
.eloSeg button:disabled{opacity:.4}
.eloSeg .flag{height:1em!important;border-radius:2px}
.eloInfo{flex:none;width:clamp(26px,7.4vh,38px);height:clamp(26px,7.4vh,38px);border-radius:50%;border:1.5px solid #ffd96a;background:linear-gradient(#4a9bff,#1450c8 55%,#0b2f8a);color:#fff;font:italic 700 clamp(13px,3.8vh,20px)/1 Georgia,serif;cursor:pointer;box-shadow:inset 0 1px 0 #fff8,0 0 10px #3b8cff88}
#eloGames .gch em.eloCr{font-style:normal;font-size:.82em;color:#ffe27a;background:#0009;border-radius:999px;padding:.05em .45em;margin-left:.1em;text-shadow:none}
.b9{position:relative;display:inline-block;width:1em;height:1em;border-radius:50%;vertical-align:-.14em;background:radial-gradient(circle,#fff 0 31%,#0000 32%),radial-gradient(circle at 34% 28%,#ffffffb0,#0000 42%),linear-gradient(#fbfbf4 0 23%,#f5c400 23% 77%,#fbfbf4 77%);box-shadow:inset 0 -.08em .16em #0007,0 .03em .08em #000a}
.b9::after{content:"9";position:absolute;inset:0;display:grid;place-items:center;font:700 .46em/1 Arial,sans-serif;color:#151515}
.eloBody{flex:1;min-height:0;width:100%;max-width:1120px;display:grid;grid-template-columns:minmax(210px,31%) minmax(0,1fr);gap:clamp(6px,1.2vw,12px)}
.eloSide{display:flex;flex-direction:column;gap:clamp(4px,1.2vh,9px);min-height:0;min-width:0}
.eloCard{position:relative;border-radius:12px;border:2px solid #d9a22a;background:radial-gradient(ellipse at 16% 26%,#4aa0ff55,#0000 55%),linear-gradient(#143f9e,#0a2569 58%,#07194a);box-shadow:0 0 0 1px #5a3a08,inset 0 0 0 2px #0a1640,inset 0 1px 0 #fff4,0 0 16px #3b8cff44,0 4px 14px #0009;padding:clamp(5px,1.4vh,11px) clamp(8px,1.2vw,13px);box-sizing:border-box;min-width:0}
.eloCard::before,.eloCard::after{content:"";position:absolute;width:8px;height:8px;top:50%;margin-top:-4px;transform:rotate(45deg);background:linear-gradient(135deg,#fff3b8,#e9b838,#8a5a0e);box-shadow:0 0 7px #ffb300;border-radius:2px}
.eloCard::before{left:-5px}.eloCard::after{right:-5px}
.eloCard .top{display:flex;align-items:center;gap:clamp(6px,1vw,10px);min-width:0}
.eloEmb{flex:none;width:clamp(32px,10.5vh,56px);height:clamp(32px,10.5vh,56px);border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#2a5cc0,#081a4a);box-shadow:0 0 0 2px #f2c230,0 0 0 4px #5a3a08,0 0 14px #ffb30066;overflow:hidden}
.eloEmb img.wg{width:112%;height:112%;object-fit:cover}
.eloEmb .flag{height:58%!important;border-radius:3px;box-shadow:0 1px 3px #000a}
.eloHT{min-width:0;flex:1}
.eloHT small{display:block;font-size:clamp(9px,2.4vh,13px);line-height:1.2;color:#ffdf80;font-family:var(--fh);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.eloHT small .b9{font-size:1.05em}
.eloHT b{display:block;font-family:var(--fh);font-style:italic;font-weight:400;font-size:clamp(15px,5vh,27px);line-height:1.08;background:linear-gradient(#fff6c4,#f4bf36 55%,#b27500);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 #3a2400);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-right:.12em}
.eloUpd{display:block;font-size:clamp(8px,2vh,11px);color:#bcd0ff;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.eloStats,.eloChips{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(3px,.6vw,5px);margin-top:clamp(4px,1.1vh,8px)}
.eloChips{grid-template-columns:repeat(4,minmax(0,1fr))}
.eloStats>div,.eloChips>span{display:flex;flex-direction:column;align-items:center;min-width:0;padding:clamp(2px,.7vh,5px) 2px;border-radius:8px;background:#060e30b0;border:1px solid #33468c;box-shadow:inset 0 1px 0 #ffffff14}
.eloStats b,.eloChips b{font-family:var(--fh);font-weight:400;font-size:clamp(12px,3.7vh,20px);line-height:1.1;color:#fff;white-space:nowrap}
.eloStats span,.eloChips small{font-size:clamp(7px,1.8vh,10px);line-height:1.15;color:#9fb0dc;text-transform:uppercase;letter-spacing:.4px;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.eloChips b.up,.eloD.up{color:#4be36a}.eloChips b.dn,.eloD.dn{color:#ff6257}
.eloMe{border-color:var(--gold);background:radial-gradient(ellipse at 85% 20%,#ffcf3d33,#0000 50%),linear-gradient(135deg,#4a3a0c,#161f4a 52%,#0b1442)}
.eloMe .avx{width:clamp(28px,9.4vh,48px)!important;height:clamp(28px,9.4vh,48px)!important}
.eloMeN{min-width:0;flex:1}
.eloMeN b{display:flex;align-items:center;gap:.3em;font-family:var(--fh);font-weight:400;font-size:clamp(12px,3.4vh,18px);line-height:1.15;color:#fff;white-space:nowrap;overflow:hidden}
.eloMeN b>span{overflow:hidden;text-overflow:ellipsis}
.eloMeN .flag{height:.85em!important;flex:none}
.eloMeN small{display:block;font-size:clamp(8px,2.1vh,12px);color:#ffdf80;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.eloBig{flex:none;text-align:center;line-height:1}
.eloBig b{display:block;font-family:var(--fh);font-weight:400;font-size:clamp(20px,7.6vh,40px);background:linear-gradient(#fffbe0,#ffd04a 50%,#c27a00);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 #3a2400) drop-shadow(0 0 10px #ffb30066);padding:0 .06em}
.eloBig small{font-size:clamp(7px,1.9vh,11px);color:#ffdf80;letter-spacing:2px}
.eloNeed{margin-top:clamp(4px,1vh,8px)}
.eloBar{height:clamp(5px,1.4vh,8px);border-radius:99px;background:#060e30;border:1px solid #33468c;overflow:hidden}
.eloBar i{display:block;height:100%;background:linear-gradient(90deg,#f2a615,#ffe27a);box-shadow:0 0 8px #ffb300}
.eloNeed small{display:block;margin-top:2px;font-size:clamp(8px,2vh,11px);color:#ffdf80;text-align:center}
.eloTbl{display:flex;flex-direction:column;min-height:0;min-width:0}
.eloCols{display:grid;grid-template-columns:var(--elocols);gap:clamp(3px,.9vw,10px);align-items:center;padding:clamp(1px,.4vh,4px) clamp(10px,1.8vw,18px);margin-bottom:clamp(2px,.6vh,5px);font-size:clamp(8px,2vh,12px);color:#aab7dc;text-transform:uppercase;letter-spacing:1px;background:linear-gradient(90deg,#0000,#0a1440cc 10%,#0a1440cc 90%,#0000);border-top:1px solid #33468c88;border-bottom:1px solid #33468c88;white-space:nowrap}
.eloCols span{overflow:hidden;text-overflow:ellipsis}
.eloCols span:first-child{text-align:center}.eloCols span:nth-child(n+3){text-align:right}
.eloList{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:1px 2px 6px;scrollbar-width:thin}
.lbr.eloR{grid-template-columns:var(--elocols);padding:0 clamp(10px,1.8vw,18px)}
.eloR .eloP{display:flex;align-items:center;gap:clamp(4px,.8vw,8px);min-width:0}
.lbr.eloR .avc{position:relative;flex:none}
.lbr.eloR .avc .flag{position:absolute;right:-2px;bottom:-3px;height:calc(var(--lbrow) * .34)!important;border-radius:2px;box-shadow:0 0 0 1px #000b}
.eloR .nm small{display:block;color:#9fb0dc;font-size:var(--lbsb);line-height:1.15;white-space:nowrap}
.eloRt{text-align:right;font-family:var(--fh);font-size:calc(var(--lbrow) * .56);line-height:1;background:linear-gradient(#fff6c4,#f4bf36 55%,#c78a00);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 1px 0 #3a2400);padding-right:.05em}
.eloD,.eloW{text-align:right;font-family:var(--fh);font-size:calc(var(--lbrow) * .42);color:#9fb0dc;white-space:nowrap}
.eloW{color:#dfe7ff}
.eloEmpty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;padding:clamp(10px,5vh,34px) 16px;color:#cfd9f5;font-size:clamp(10px,2.6vh,14px);line-height:1.3}
.eloEmpty i{font-style:normal;font-size:clamp(30px,11vh,58px);line-height:1;filter:drop-shadow(0 0 12px #ffb300aa)}
.eloEmpty b{font-family:var(--fh);font-weight:400;font-size:clamp(13px,3.8vh,21px);color:#ffe27a}
.eloMore{text-align:center;color:#9fb0dc;line-height:1}
.eloHelp{text-align:left;font-size:15px;line-height:1.4}
.eloHelp p{display:flex;gap:.6em;margin:.45em 0}.eloHelp p>i{flex:none;font-style:normal}
.lbtabs .tab.elotab{color:#3a2300;background:linear-gradient(#ffe27a,#f2a615 60%,#c27a00);border-color:#fff0a8;box-shadow:inset 0 1px 0 #fff9,0 2px 0 #7a4a00,0 0 10px #ffb30088;text-shadow:none}
@media (max-width:640px){.eloBody{grid-template-columns:1fr;overflow:auto}.eloTbl{min-height:60vh}}
"""
rep(".lbhead:empty{display:none}\n", CSS + ".lbhead:empty{display:none}\n")

JS = r"""// ---------------------------------------------------------------- the Elo rating (Dec 11 (11); the owner: "a rating like the world chess rating: it is not reset like the weekly one, the best stay on it and
// the others can pass them ... 8-ball, 9-ball, shashka, chess, mafia, hockey, Ludo ... ours for the whole world, not only Uzbekistan"). server/elo.js counts it; GET /api/elo?game=&cc= is the table
// (drawn again every 15 minutes, like the world's real ratings are published on a schedule) with the counts and my own LIVE numbers. The screen is built here: every label is T().
const ELO_G = [{k: "eight", e: "🎱", n: "8-ball"}, {k: "nine", e: '<i class="b9"></i>', n: "9-ball"}, {k: "shashka", e: "♟️", n: "Shashka"}, {k: "magic", e: "✨", n: "Sehrli shaxmat"},
  {k: "mafia", e: "🕵️", n: "Mafiya"}, {k: "hockey", e: "🏒", n: "Aeroxokkey"}, {k: "ludo", e: "\u{1F3B2}️", n: "Ludo"}];
const ELO_UI = {game: "eight", scope: "world", seq: 0, cache: {}, mine: {}};
const eloG = k => ELO_G.find(g => g.k === k) || ELO_G[0];
const eloEmbURL = () => lbUrl("elo", () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${lbGrad("g", LB_METAL[0])}<radialGradient id="o" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#58b0ff"/><stop offset=".6" stop-color="#1a58c8"/><stop offset="1" stop-color="#0a2468"/></radialGradient></defs>${lbLaurel(50, 56, 38, 7, 28, 150, "url(#g)", 0.9)}<circle cx="50" cy="56" r="26" fill="url(#o)" stroke="url(#g)" stroke-width="4"/><path d="M34 68 L44 57 L52 63 L64 48" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M57 46 L68 43 L66 54 Z" fill="#fff"/>${lbCrown(50, 12, 28, "url(#g)", "#7a4a00")}</svg>`);
function eloEnsure() {
  if ($("eloScr")) return;
  const s = document.createElement("div"); s.className = "screen"; s.id = "eloScr";
  s.innerHTML = `<div class="head"><button class="back" data-go="leader">‹</button><div class="eloTitle"><i class="eloLogo"></i><span id="eloTtl"></span></div><div class="eloSeg" id="eloSeg"></div><button class="eloInfo" id="eloInfo">i</button></div>
<div class="lbgames" id="eloGames"></div>
<div class="eloBody"><div class="eloSide"><div class="eloCard eloHero" id="eloHero"></div><div class="eloCard eloMe" id="eloMe"></div></div>
<div class="eloTbl"><div class="eloCols" id="eloCols"></div><div class="eloList" id="eloList"></div></div></div>`;
  $("leader").after(s);
  s.style.setProperty("--elo-emb", eloEmbURL());
  $("eloInfo").onclick = () => { Snd.click(); eloHelp(); };
}
function eloHelp() {
  const v = ELO_UI.cache[eloKey()] || {}, every = Math.max(1, Math.round((v.every || 9e5) / 6e4));
  const L = [["🎯", TT("Har bir o'yinning o'z reytingi bor. Hamma {0} balldan boshlaydi.", fmt(v.start || 1200))], ["⚔️", T("Haqiqiy o'yinchiga qarshi onlayn o'yinda g'alaba ball qo'shadi, mag'lubiyat ayiradi. Kuchliroq raqibni yutsangiz — ko'proq ball olasiz.")],
    ["🏆", T("Bu reyting haftalik reyting kabi har hafta nolga tushmaydi: eng kuchlilar tepada turadi, siz esa ularni quvib o'tishingiz mumkin.")], ["🔄", TT("Ballar har o'yindan keyin darhol o'zgaradi, jadval esa har {0} daqiqada yangilanadi.", every)],
    ["📋", TT("Jadvalga chiqish uchun kamida {0} ta reytingli partiya kerak.", v.min || 10)], ["🤖", TT("Botlarga qarshi o'yinlar hisoblanmaydi. Bir raqib bilan kuniga {0} tagacha o'yin hisoblanadi.", 3)]];
  openModal({icon: "📈", title: T("Elo reyting"), text: "", extra: `<div class="eloHelp">${L.map(([i, t]) => `<p><i>${i}</i><span>${esc(t)}</span></p>`).join("")}</div>`, buttons: [{label: T("Yopish"), cls: "green", fn: () => {}}]});
}
const eloKey = () => ELO_UI.game + "|" + (ELO_UI.scope === "country" ? profile.country || "" : "");
const eloSign = d => d > 0 ? `<b class="up">▲${fmt(d)}</b>` : d < 0 ? `<b class="dn">▼${fmt(-d)}</b>` : `<b>0</b>`;
function eloChips() {
  const box = $("eloGames"); if (!box) return;
  box.innerHTML = ELO_G.map(g => { const m = ELO_UI.mine[g.k]; return `<button class="gch${g.k === ELO_UI.game ? " on" : ""}" data-eg="${g.k}"><span class="ge">${g.e}</span><span>${esc(T(g.n))}</span>${m && m.n ? `<em class="eloCr">${fmt(m.r)}</em>` : ""}</button>`; }).join("");
  box.querySelectorAll(".gch").forEach(b => b.onclick = () => { if (b.dataset.eg === ELO_UI.game) return; Snd.click(); ELO_UI.game = b.dataset.eg; buildElo(); });
  const on = box.querySelector(".gch.on"); if (on) box.scrollLeft = Math.max(0, on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2);
}
function buildElo() {
  eloEnsure();
  const cc = profile.country || ""; if (ELO_UI.scope === "country" && !cc) ELO_UI.scope = "world";
  $("eloTtl").textContent = T("Elo reyting");
  $("eloSeg").innerHTML = [["world", `🌍 ${esc(T("Dunyo"))}`], ["country", `${cc ? flagHTML(cc, 14) : "🏳️"} ${esc(T("Davlat"))}`]].map(([k, l]) => `<button class="${k === ELO_UI.scope ? "on" : ""}" data-es="${k}"${k === "country" && !cc ? " disabled" : ""}>${l}</button>`).join("");
  $("eloSeg").querySelectorAll("[data-es]").forEach(b => b.onclick = () => { if (b.dataset.es === ELO_UI.scope) return; Snd.click(); ELO_UI.scope = b.dataset.es; buildElo(); });
  $("eloCols").innerHTML = `<span>#</span><span>${esc(T("O'yinchi"))}</span><span>${esc(T("Reyting"))}</span><span>${esc(T("7 kun"))}</span><span>${esc(T("G%"))}</span>`;
  eloChips();
  const key = eloKey(), had = ELO_UI.cache[key];
  if (had) eloRender(had); else { $("eloHero").innerHTML = eloHeroHTML(null); $("eloMe").innerHTML = eloMeHTML(null); $("eloList").innerHTML = `<div class="eloEmpty">${esc(T("Yuklanmoqda…"))}</div>`; }
  const seq = ++ELO_UI.seq, game = ELO_UI.game, scope = ELO_UI.scope;
  Net.sync().then(r => { if (!r) throw new Error("offline"); return Net.api(`/api/elo?game=${game}${scope === "country" ? "&cc=" + cc : ""}`); }).then(v => {
    if (!v || !Array.isArray(v.top)) throw new Error("bad");
    ELO_UI.cache[game + "|" + (scope === "country" ? cc : "")] = v; if (v.all) ELO_UI.mine = v.all;
    if (seq !== ELO_UI.seq) return;
    eloChips(); eloRender(v);
  }).catch(() => { if (seq === ELO_UI.seq && !had) $("eloList").innerHTML = `<div class="eloEmpty"><i>📡</i>${esc(T("Server bilan aloqa yo'q. Internetni tekshiring."))}</div>`; });
}
function eloHeroHTML(v) {
  const g = eloG(ELO_UI.game), cc = ELO_UI.scope === "country" ? profile.country || "" : "", st = v ? v.stats : null, every = v ? Math.max(1, Math.round(v.every / 6e4)) : 15;
  const at = v ? new Date(v.at) : null, hm = at ? `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}` : "—";
  const n = x => st ? fmt(x | 0) : "—";
  return `<div class="top"><div class="eloEmb">${cc ? flagHTML(cc, 30) : `<img class="wg" src="${IMG.wk_globe}" alt="">`}</div><div class="eloHT"><small>${g.e} ${esc(T(g.n))} · ${esc(T(cc ? "Milliy reyting" : "Butun dunyo bo'yicha"))}</small><b>${esc(cc ? countryName(cc) : T("Jahon reytingi"))}</b>
<span class="eloUpd">🔄 ${hm} · ${esc(TT("Har {0} daqiqada yangilanadi", every))}</span></div></div>
<div class="eloStats"><div><b>${n(st && st.players)}</b><span>${esc(T("O'yinchilar"))}</span></div><div><b>${n(st && st.games)}</b><span>${esc(T("Partiyalar"))}</span></div><div><b>${n(st && st.rated)}</b><span>${esc(T("Reytingli"))}</span></div></div>`;
}
function eloMeHTML(v) {
  const me = v && v.me, min = v ? v.min : 10, r = me ? me.r : (v ? v.start : 1200);
  const sub = !me ? "" : me.rank ? `${TT("{0} partiya", fmt(me.n))}` : T("Hali jadvalda emassiz");
  const chips = `<div class="eloChips"><span><small>${esc(T("O'rin"))}</small><b>${me && me.rank ? "#" + fmt(me.rank) : "—"}</b></span><span><small>${esc(T("7 kun"))}</small>${me ? eloSign(me.d7 | 0) : "<b>—</b>"}</span>
<span><small>${esc(T("G%"))}</small><b>${me && me.n ? me.wp + "%" : "—"}</b></span><span><small>${esc(T("Eng yuqori"))}</small><b>${me ? fmt(me.pk) : "—"}</b></span></div>`;
  const need = me && me.need > 0 ? `<div class="eloNeed"><div class="eloBar"><i style="width:${Math.round(100 * Math.min(1, me.n / Math.max(1, min)))}%"></i></div><small>${esc(TT("Jadvalga chiqish uchun yana {0} ta partiya", me.need))}</small></div>` : "";
  return `<div class="top">${avHTML(profile.avatar, profile.frame, 44)}<div class="eloMeN"><b><span>${esc(profile.name)}</span>${profile.country ? flagHTML(profile.country, 14) : ""}</b><small>${esc(sub)}</small></div><div class="eloBig"><b>${fmt(r)}</b><small>ELO</small></div></div>${chips}${need}`;
}
function eloRowHTML(u, me) {
  const i = (u.rank | 0) - 1, d = u.d7 | 0, dc = d > 0 ? "up" : d < 0 ? "dn" : "";
  return `<div class="lbr eloR${me ? " me" : ""}${i < 3 ? " r" + (i + 1) : ""}"><div class="rk">${lbMedalCell(i)}</div>
<div class="eloP"><div class="avc">${avHTML(u.avatar, u.frame, 40)}${u.country ? flagHTML(u.country, 12) : ""}</div><div class="nm"><div><b>${esc(u.name)}</b>${clubTag(u, 14)}</div><small>${esc(TT("{0} partiya", fmt(u.n)))}</small></div></div>
<div class="eloRt">${fmt(u.r)}</div><div class="eloD ${dc}">${d > 0 ? "▲" + fmt(d) : d < 0 ? "▼" + fmt(-d) : "0"}</div><div class="eloW">${u.wp | 0}%</div></div>`;
}
function eloRender(v) {
  $("eloHero").innerHTML = eloHeroHTML(v); $("eloMe").innerHTML = eloMeHTML(v);
  const me = v.me, myId = me && me.id;
  let html = v.top.map(u => eloRowHTML(u, u.id === myId)).join("");
  if (me && me.rank && !v.top.some(u => u.id === myId)) html += `<div class="eloMore">⋮</div>` + eloRowHTML({...me, d7: me.d7}, true);
  $("eloList").innerHTML = html || `<div class="eloEmpty"><i>🏆</i><b>${esc(T("Hali hech kim jadvalga chiqmagan"))}</b><span>${esc(TT("Jadvalga chiqish uchun kamida {0} ta reytingli partiya o'ynang. Birinchi bo'ling!", v.min))}</span></div>`;
}
function eloTab() {   // the gold "📈 Elo" tab of the ratings screen
  const tabs = document.querySelector("#leader .lbtabs"); if (!tabs) return;
  let t = $("lbEloTab");
  if (!t) { t = document.createElement("button"); t.className = "tab elotab"; t.id = "lbEloTab"; tabs.appendChild(t); t.onclick = () => { Snd.click(); ELO_UI.game = lbGame === "billiard" ? "eight" : lbGame; go("eloScr"); }; }
  t.textContent = "📈 Elo";
}
Net.on("elo", m => {   // a rated match moved my rating: the server tells me at once
  try {
    if (!m || !m.game) return;
    ELO_UI.mine[m.game] = {r: m.r, n: m.n};
    for (const k of Object.keys(ELO_UI.cache)) if (k.startsWith(m.game + "|")) { const c = ELO_UI.cache[k]; if (c.me) { c.me.r = m.r; c.me.n = m.n; c.me.need = Math.max(0, (c.min | 0) - m.n); } }
    const d = m.d | 0, g = eloG(m.game);
    toast("📈", `${T(g.n)}: ${fmt(m.r)} (${d >= 0 ? "+" : "−"}${fmt(Math.abs(d))})`, "Elo reyting");
    const scr = $("eloScr"); if (scr && scr.classList.contains("on")) buildElo();
  } catch (e) { console.error("elo", e); }
});
"""
rep('Net.on("wallet", m => {', JS + 'Net.on("wallet", m => {')

# the gold tab on the ratings screen
a = 'const clTab = document.querySelector("[data-lb=clubs]"); if (clTab) clTab.textContent = "🛡 " + T("Klub ligalari");'
rep(a, a + " try { eloTab(); } catch (e) { console.error(\"elo tab\", e); }")
# the screen: a menu screen (the top bar), the demo match behind it is paused, go() builds it
rep('"leader", "mini", "wheelScr"', '"leader", "eloScr", "mini", "wheelScr"')
rep('"rewards", "eventsScr", "leader"]);', '"rewards", "eventsScr", "leader", "eloScr"]);')
rep('showScreen(id);\nif (id === "cities") buildCities();', 'if (id === "eloScr") eloEnsure();\nshowScreen(id);\nif (id === "eloScr") buildElo();\nif (id === "cities") buildCities();')
p.write_text(s, encoding="utf8")
print("ok")
