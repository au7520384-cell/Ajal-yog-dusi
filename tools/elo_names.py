#!/usr/bin/env python3
"""Dec 11 (12): the Elo rating gets a name that says what it is, and is shown where people play.

The owner: "Qil lekin elo nomi reytingni anglatmaydiyu reytingligini bilib turish kerakda" (do it, but the name "Elo" does not say
"rating": people must see that it is a rating). So:
  * the visible name is "Mahorat reytingi" (the skill rating) everywhere: the gold tab, the screen's title, the toast, the help
    (whose first line says it is counted like the world chess rating, Elo); the card's unit is "Reyting";
  * the rating stands next to the names: the server puts it in the match / room messages (`elo` of the billiards match: [seat 0,
    seat 1]; `elo` of every seat of a board / Ludo / Mafia / hockey room), the page shows "📈 1 462" on the billiards panel and the
    VS screen, the board games' player cards, Ludo's cards, Mafia's seats, the hockey bar and every room's seats;
  * the result window shows "📈 Mahorat reytingi 1 220 → 1 240 +20" (from the server's `elo` push);
  * the first opening of the rating screen explains it once (profile.eloIntro).
Each change is applied once: a change whose new text is there already is skipped, otherwise its old text must be there exactly once.
"""
import pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


def patch(path, pairs):
    p = ROOT / path
    s = p.read_text(encoding="utf-8")
    n0 = s
    for old, new, cnt in pairs:
        if new in s:
            continue
        c = s.count(old)
        assert c == cnt, f"{path}: expected {cnt}x, found {c}x: {old[:90]!r}"
        s = s.replace(old, new)
    if s != n0:
        p.write_text(s, encoding="utf-8")
        print("patched", path)
    else:
        print("unchanged", path)


# ---------------------------------------------------------------- server/elo.js: tag(uid, game) = the rating to show next to a name
patch("server/elo.js", [
    ("  return {GAMES, START, MIN_GAMES, PAIR_DAY, SNAP_MS, expect, kOf, get, d7, duel, ludo, sides, snap, view, mine};",
     "  // the rating shown next to a player's name in a match / room (a new player: START; a bot or no account: undefined)\n"
     "  const tag = (uid, game) => { if (!GAMES.includes(game)) return undefined; const u = user(uid); if (!u) return undefined; const e = get(u, game); return e ? Math.round(e.r) : START; };\n"
     "  return {GAMES, START, MIN_GAMES, PAIR_DAY, SNAP_MS, expect, kOf, get, d7, duel, ludo, sides, snap, view, mine, tag};", 1),
])

# ---------------------------------------------------------------- server/server.js: the ratings travel with the match / room messages
patch("server/server.js", [
    ('cup: room.cup ? {sid: room.cup.S.sid, round: room.cup.S.round, n: room.cup.S.n} : undefined});',
     'cup: room.cup ? {sid: room.cup.S.sid, round: room.cup.S.round, n: room.cup.S.n} : undefined, elo: [0, 1].map(i => ELO.tag(room.p[i] && room.p[i].uid, room.rule === "nine" ? "nine" : "eight"))});   // (elo: the skill rating of both seats, shown next to the names)', 1),
    ('id: r.state === "run" ? r.id : "", seats: [...r.uids.keys()].map(i => r.uids[i] ? {...pubProfile(r.prof[i]), uid: r.uids[i], away: r.away[i] ? 1 : 0} : null)}; }',
     'id: r.state === "run" ? r.id : "", seats: [...r.uids.keys()].map(i => r.uids[i] ? {...pubProfile(r.prof[i]), uid: r.uids[i], away: r.away[i] ? 1 : 0, elo: ELO.tag(r.uids[i], r.game)} : null)}; }   // (elo: the seat\'s skill rating in this game, shown next to the name)', 1),
])

# ---------------------------------------------------------------- index.html
CSS_OLD = ".lbtabs .tab.elotab{color:#3a2300;background:linear-gradient(#ffe27a,#f2a615 60%,#c27a00);border-color:#fff0a8;box-shadow:inset 0 1px 0 #fff9,0 2px 0 #7a4a00,0 0 10px #ffb30088;text-shadow:none}"
CSS_NEW = CSS_OLD + """
.eloTag{font-style:normal;font-weight:800;color:#ffd54a;white-space:nowrap;margin-left:.35em;font-size:.9em;text-shadow:0 1px 2px #000c;letter-spacing:0}
.eloTag::before{content:"";display:inline-block;width:.85em;height:.85em;margin-right:.15em;vertical-align:-.08em;background:var(--elo-ic) center/contain no-repeat}
.eloRes{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:.25em .5em;margin:.5em auto .1em;padding:.35em .9em;max-width:96%;border:2px solid #ffd54a;border-radius:12px;background:linear-gradient(90deg,#3d2b06,#171004);box-shadow:0 0 12px #ffb30066,inset 0 1px 0 #fff3;color:#fff;font-size:clamp(11px,3vh,16px);line-height:1.2;animation:eloPop .45s cubic-bezier(.2,1.4,.4,1) both}
.eloRes>i{font-style:normal}.eloRes>span{color:#ffe7a0;font-weight:800}.eloRes>b{font-family:var(--fh);font-weight:400;letter-spacing:.3px;white-space:nowrap}
.eloRes>em,.resList .rrow.eloRow em{font-style:normal;font-weight:900;white-space:nowrap;color:#d6def5}.eloRes>em.up,.resList .rrow.eloRow em.up{color:#5dff7c}.eloRes>em.dn,.resList .rrow.eloRow em.dn{color:#ff8a80}
.resList .rrow.eloRow .eloIc{position:absolute;left:clamp(4px,.8vh,8px);top:50%;transform:translateY(-50%);font-style:normal;font-size:calc(var(--rh) * .62);line-height:1;filter:drop-shadow(0 2px 3px #000a)}
.resList .rrow.eloRow span{white-space:nowrap}.resList .rrow.eloRow small{display:block;color:#ffe7a0}
@keyframes eloPop{from{transform:scale(.6);opacity:0}}"""

# the small chart of the badge (the same up-going line as the tab's emblem), so the badge never depends on the phone's emoji font
ELO_IC = "data:image/svg+xml," + "%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Crect x='1' y='1' width='18' height='18' rx='4' fill='%231a58c8' stroke='%23ffd54a' stroke-width='1.6'/%3E%3Cpath d='M4.5 14 L8.5 9.5 L11.5 12 L15.5 6' fill='none' stroke='%23fff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"

HELP_OLD = """  const L = [["🎯", TT("Har bir o'yinning o'z reytingi bor. Hamma {0} balldan boshlaydi.", fmt(v.start || 1200))],"""
HELP_NEW = """  const L = [["🎯", TT("Mahorat reytingi — haqiqiy kuchingiz, shaxmatdagi jahon reytingi (Elo) kabi hisoblanadi. Har bir o'yinning o'z reytingi bor, hamma {0} balldan boshlaydi.", fmt(v.start || 1200))],"""

RES_JS = r'''
// ---- Dec 11 (12): the skill rating next to the names, and in the result window (tools/elo_names.py). The server sends the ratings with the match / room ("elo": billiards [seat 0, seat 1], every room seat its own)
const eloBadge = r => typeof r === "number" && r > 0 ? `<em class="eloTag">${fmt(r)}</em>` : "";
document.documentElement.style.setProperty("--elo-ic", `url("ELO_IC_URL")`);
function eloResWhere(game) {   // the result window of this game's match, if it is on the screen now (billiards: the result screen; the others: the result window with "Play again")
  if (game === "eight" || game === "nine") { const r = $("res"); return r && r.classList.contains("on") && $("resList") ? $("resList") : null; }
  const md = $("modal"); if (!md || !md.classList.contains("on")) return null;
  const over = game === "shashka" ? SHU.on && !!SHU.fin : game === "magic" ? MCU.on && !!MCU.fin : game === "hockey" ? ARO.on && ARO.ended === ARO.room
    : game === "ludo" ? LDU.on && !!LDU.net && LDU.net.done === LDU.net.room : game === "mafia" ? MFX.on && !!MFX.v && MFX.v.phase === "over" : false;
  if (!over) return null;
  const again = T("Yana o'ynash"); return [...$("mBtns").children].some(b => b.textContent === again) ? $("mExtra") : null;
}
function eloResPaint(x) {   // "📈 Skill rating 1 220 → 1 240 +20" in the result window (once per rated match)
  const box = eloResWhere(x.game); if (!box) return false;
  const d = x.d | 0, was = (x.r | 0) - d, sg = `<em class="${d > 0 ? "up" : d < 0 ? "dn" : ""}">${d > 0 ? "+" : d < 0 ? "−" : "±"}${fmt(Math.abs(d))}</em>`;
  for (const o of box.querySelectorAll(".eloRes,.eloRow")) o.remove();
  if (box.id === "resList") { const r = document.createElement("div"); r.className = "rrow eloRow"; r.style.cssText = "--c:#ffd54a;--b1:#3d2b06;--b2:#171004;animation-delay:.25s"; r.innerHTML = `<i class="eloIc">📈</i><span><small>${esc(T("Mahorat reytingi"))}</small>${fmt(was)} → ${fmt(x.r)} ${sg}</span>`; box.appendChild(r); }
  else box.insertAdjacentHTML("beforeend", `<div class="eloRes"><i>📈</i><span>${esc(T("Mahorat reytingi"))}</span><b>${fmt(was)} → ${fmt(x.r)}</b>${sg}</div>`);
  return true;
}
function eloResShow(m) {   // the push may come before the result window opens (or after): look for the window for a while
  clearInterval(ELO_UI.resIv); const x = {game: m.game, r: m.r | 0, d: m.d | 0}, until = Date.now() + 30000;
  if (eloResPaint(x)) return;
  ELO_UI.resIv = setInterval(() => { if (Date.now() > until || eloResPaint(x)) clearInterval(ELO_UI.resIv); }, 300);
}
'''.replace("ELO_IC_URL", ELO_IC)

patch("index.html", [
    (CSS_OLD, CSS_NEW, 1),
    # the gold tab's longer name fits in every language at 740 px (a little more room than the other tabs, smaller letters; measured: no tab of the row is cut off)
    ("@keyframes eloPop{from{transform:scale(.6);opacity:0}}", "@keyframes eloPop{from{transform:scale(.6);opacity:0}}\n.lbtabs .tab.elotab{flex:1.1 1 0;font-size:clamp(10px,2.45vh,14px);letter-spacing:-.2px;gap:.2em;padding-left:clamp(3px,.6vw,8px);padding-right:clamp(3px,.6vw,8px)}", 1),
    # the name
    (HELP_OLD, HELP_NEW, 1),
    ("""  openModal({icon: "", title: T("Elo reyting"), text: "", extra: `<div class="eloHelp">""", """  openModal({icon: "", title: T("Mahorat reytingi"), text: "", extra: `<div class="eloHelp">""", 1),
    ("""  $("eloTtl").textContent = T("Elo reyting");""",
     """  $("eloTtl").textContent = T("Mahorat reytingi");
  if (!profile.eloIntro) { profile.eloIntro = 1; save(); setTimeout(() => { const s = $("eloScr"); if (s && s.classList.contains("on") && !$("modal").classList.contains("on")) eloHelp(); }, 500); }   // (the first opening: what this rating is, once)""", 1),
    ("""<div class="eloBig"><b>${fmt(r)}</b><small>ELO</small></div>""", """<div class="eloBig"><b>${fmt(r)}</b><small>${esc(T("Reyting"))}</small></div>""", 1),
    ("""function eloTab() {   // the gold "📈 Elo" tab of the ratings screen""", """function eloTab() {   // the gold "📈 Skill rating" tab of the ratings screen (Dec 11 (12): "Elo" alone did not say it is a rating)""", 1),
    ("""  t.textContent = "📈 Elo";""", """  t.textContent = "📈 " + T("Mahorat reytingi");""", 1),
    ("""    toast("📈", `${T(g.n)}: ${fmt(m.r)} (${d >= 0 ? "+" : "−"}${fmt(Math.abs(d))})`, "Elo reyting");""",
     """    toast("📈", `${T(g.n)}: ${fmt(m.r)} (${d >= 0 ? "+" : "−"}${fmt(Math.abs(d))})`, "Mahorat reytingi");
    eloResShow(m);""", 1),
    ("""Net.on("wallet", m => { try { tcSet(m.tc, m.hold); } catch (e) { console.error("wallet", e); } });""",
     RES_JS.lstrip("\n") + """Net.on("wallet", m => { try { tcSet(m.tc, m.hold); } catch (e) { console.error("wallet", e); } });""", 1),
    # billiards: the HUD panel, the match's players, the VS screen
    ("""if (pl.cb) {   // club emblem next to the name""",
     """if (typeof pl.elo === "number" && pl.elo > 0) {   // the skill rating (an online match, Dec 11 (12)): gold, on the line of the country's name ("📈 1 462")
const et = "📈 " + fmt(pl.elo); ctx.save(); ctx.font = `15px ${FONT}`; const cw = cc ? Math.min(200, ctx.measureText(pl._cn || "").width) + 12 : 0;
ctx.font = `bold 15px ${FONT}`; ctx.fillStyle = "#ffd54a"; ctx.shadowColor = "#000"; ctx.shadowBlur = 3; ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(0,0,0,.65)";
const ex = side < 0 ? nx - cw : nx + cw; ctx.strokeText(et, ex, 47); ctx.fillText(et, ex, 47); ctx.restore();
}
if (pl.cb) {   // club emblem next to the name""", 1),
    ("""G.cur = net.first === net.seat ? 0 : 1;
} else if (rule === "nine" && type === "ai") {""",
     """G.cur = net.first === net.seat ? 0 : 1;
if (Array.isArray(net.elo)) { const s = net.seat | 0; G.players[0].elo = net.elo[s]; G.players[1].elo = net.elo[1 - s]; }   // (the skill ratings: on the players' panels)
} else if (rule === "nine" && type === "ai") {""", 1),
    ("""$("vsBc").innerHTML = ctryHTML(o); Snd.search(false); Snd.found();""",
     """$("vsBc").innerHTML = ctryHTML(o); Snd.search(false); Snd.found();
if (found.net && Array.isArray(found.net.elo)) { const s = found.net.seat | 0; $("vsAc").insertAdjacentHTML("beforeend", eloBadge(found.net.elo[s])); $("vsBc").insertAdjacentHTML("beforeend", eloBadge(found.net.elo[1 - s])); }""", 1),
    # the rooms' seats (board games, Mafia, Ludo; the 2v2 room has no rating: its seats carry none)
    ("""<small>${s.away ? T("aloqa uzildi") : i === mySeat ? T("Siz") : lbStar(s.level)}</small>""",
     """<small>${s.away ? T("aloqa uzildi") : i === mySeat ? T("Siz") : lbStar(s.level)}${s.away ? "" : eloBadge(s.elo)}</small>""", 4),
    # the board games' player cards
    ("""  const mk = s => { const p = m.seats[s] || {}; return {name: p.name || "Player", avatar: p.avatar | 0, frame: p.frame | 0}; };""",
     """  const mk = s => { const p = m.seats[s] || {}; return {name: p.name || "Player", avatar: p.avatar | 0, frame: p.frame | 0, elo: p.elo}; };""", 1),
    ("""<div class="sh-nm"><b>${esc(pname(p.name || "") || "")}</b>""", """<div class="sh-nm"><b>${esc(pname(p.name || "") || "")}${eloBadge(p.elo)}</b>""", 2),
    # Mafia: the seats round the table (the night's / vote's marks first)
    ("""<b>${esc(pname(s.name || "") || "")}</b><small>${badge || "&nbsp;"}</small></div>`;""",
     """<b>${esc(pname(s.name || "") || "")}</b><small>${badge || eloBadge(s.elo) || "&nbsp;"}</small></div>`;""", 1),
    # Ludo
    ("""away: s.away ? 1 : 0, uid: s.uid})); if (LDU.on) ldUI(); }""", """away: s.away ? 1 : 0, uid: s.uid, elo: typeof s.elo === "number" ? s.elo : undefined})); if (LDU.on) ldUI(); }""", 1),
    ("""h = p.cc ? `<b class="ld-pn">${esc(ldName(s))}</b><small>${sub}</small>` : sub;""",
     """h = p.cc ? `<b class="ld-pn">${esc(ldName(s))}${eloBadge(p.elo)}</b><small>${sub}</small>` : sub + eloBadge(p.elo);""", 1),
    # the push handler has a name (the UI test hands it a push of its own)
    ("""Net.on("elo", m => {   // a rated match moved my rating: the server tells me at once""",
     """function eloOnPush(m) {   // a rated match moved my rating: the server tells me at once (Net.on("elo") below)""", 1),
    ("""  } catch (e) { console.error("elo", e); }
});
// ---- Dec 11 (12)""", """  } catch (e) { console.error("elo", e); }
}
Net.on("elo", m => eloOnPush(m));
// ---- Dec 11 (12)""", 1),
    # the hockey bar
    ("""  h.querySelector(".hk-v").textContent = `${HK.names[0]} · ${HK.names[1]} — """,
     """  const he = i => { const s = HK.mode === "online" && ARO.on ? (i ? ARO.opp : ARO.mine) : null; return s && typeof s.elo === "number" ? " 📈" + fmt(s.elo) : ""; };   // (the skill ratings)
  h.querySelector(".hk-v").textContent = `${HK.names[0]}${he(0)} · ${HK.names[1]}${he(1)} — """, 1),
])

# ---------------------------------------------------------------- the translations
XT = ROOT / "tools/xt.txt"
lines = [
    "Mahorat reytingi‖Skill rating|Рейтинг мастерства|Beceri puanı|Ranking de habilidad|Ranking de habilidade|تصنيف المهارة|Peringkat keahlian|कौशल रेटिंग|Classement de niveau|Spielstärke|실력 레이팅|実力レーティング|实力评分|เรตติ้งฝีมือ|Xếp hạng kỹ năng",
    "Mahorat reytingi — haqiqiy kuchingiz, shaxmatdagi jahon reytingi (Elo) kabi hisoblanadi. Har bir o'yinning o'z reytingi bor, hamma {0} balldan boshlaydi."
    "‖The skill rating is your real strength, counted like the world chess rating (Elo). Every game has its own rating; everyone starts at {0} points."
    "|Рейтинг мастерства — ваша настоящая сила, он считается как мировой шахматный рейтинг (Эло). У каждой игры свой рейтинг; все начинают с {0} очков."
    "|Beceri puanı gerçek gücündür, dünya satranç reytingi (Elo) gibi hesaplanır. Her oyunun kendi puanı var; herkes {0} puanla başlar."
    "|El ranking de habilidad es tu fuerza real, calculado como el ranking mundial de ajedrez (Elo). Cada juego tiene su propio ranking; todos empiezan con {0} puntos."
    "|O ranking de habilidade é a sua força real, calculado como o ranking mundial de xadrez (Elo). Cada jogo tem seu próprio ranking; todos começam com {0} pontos."
    "|تصنيف المهارة هو قوتك الحقيقية، ويُحسب مثل التصنيف العالمي للشطرنج (إيلو). لكل لعبة تصنيفها الخاص؛ ويبدأ الجميع بـ {0} نقطة."
    "|Peringkat keahlian adalah kekuatanmu yang sebenarnya, dihitung seperti peringkat catur dunia (Elo). Setiap game punya peringkat sendiri; semua mulai dari {0} poin."
    "|कौशल रेटिंग आपकी असली ताकत है, जिसे विश्व शतरंज रेटिंग (Elo) की तरह गिना जाता है। हर खेल की अपनी रेटिंग है; सभी {0} अंकों से शुरू करते हैं।"
    "|Le classement de niveau est votre vraie force, calculé comme le classement mondial des échecs (Elo). Chaque jeu a son propre classement ; tout le monde commence à {0} points."
    "|Die Spielstärke ist deine wahre Stärke und wird wie die Schach-Weltrangliste (Elo) berechnet. Jedes Spiel hat seine eigene Wertung; alle starten mit {0} Punkten."
    "|실력 레이팅은 당신의 진짜 실력이며, 세계 체스 레이팅(Elo) 방식으로 계산됩니다. 게임마다 레이팅이 따로 있고, 모두 {0}점에서 시작합니다."
    "|実力レーティングはあなたの本当の強さで、チェスの世界レーティング(Elo)と同じ方法で計算されます。ゲームごとにレーティングがあり、全員{0}ポイントから始まります。"
    "|实力评分是你的真实水平，按国际象棋世界等级分（Elo）的方法计算。每个游戏都有自己的评分；所有人都从 {0} 分开始。"
    "|เรตติ้งฝีมือคือความเก่งที่แท้จริงของคุณ คำนวณแบบเรตติ้งหมากรุกโลก (Elo) แต่ละเกมมีเรตติ้งของตัวเอง ทุกคนเริ่มที่ {0} คะแนน"
    "|Xếp hạng kỹ năng là sức mạnh thật của bạn, được tính như bảng xếp hạng cờ vua thế giới (Elo). Mỗi trò chơi có xếp hạng riêng; mọi người bắt đầu từ {0} điểm.",
]
xt = XT.read_text(encoding="utf-8")
have = {l.split("‖", 1)[0] for l in xt.splitlines() if "‖" in l}
add = [l for l in lines if l.split("‖", 1)[0] not in have]
for l in add:
    assert len(l.split("‖", 1)[1].split("|")) == 15, l[:60]
if add:
    XT.write_text(xt.rstrip("\n") + "\n" + "\n".join(add) + "\n", encoding="utf-8")
    print("xt.txt: +%d lines" % len(add))
else:
    print("xt.txt unchanged")
