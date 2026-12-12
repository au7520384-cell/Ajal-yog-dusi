#!/usr/bin/env python3
"""Ludo (Dec 12): the dice and the lit card stay with the player who is acting until his throw / move has been shown.

The owner (Dec 12): "when my turn comes and I tap, HIS dice spins ... after his token sent mine back to the yard I cannot play
at all, my tap changes nothing, and the opponent silently throws 5, 6 times".

Why: ldPlay() put the state AFTER the events (G1) on the screen before it showed them. A throw with no move (all my tokens in
the yard, no 6) already gives the turn to the next player in G1, so the dice jumped to the opponent's card and tumbled THERE,
with his card lit: my own throws looked like his, and then he threw again - "he throws 5, 6 times, I cannot play".
The same after every move: the lit card and the dice went to the next player while the token was still hopping.

What this does (idempotent: run it again and it changes nothing):
  - ldPlay keeps the acting seat in LDU.who while it shows the events; ldUI lights that seat's card and puts the dice there
  - a throw with no move says why: "Tosh chiqarish uchun 6 kerak" (every token in the yard / home) or "Yurish yo'q"; another
    player's: "{0}: yurish yo'q"
  - an extra turn (a 6, a capture, a token home) is said: "Yana navbat!" / "{0}: yana navbat"
  - on my turn to throw, a tap on the board (on my token too) throws the dice
  - ldBan takes several classes ("bad msg"); .ld-ban.msg is a smaller line that may wrap
Run:  python3 tools/ludo_turn_fix.py   (then python3 tools/build_i18n.py, and rebuild web/)
"""
import pathlib, sys

root = pathlib.Path(__file__).resolve().parent.parent
p = root / "index.html"
s = p.read_text(encoding="utf8")
orig = s


def rep(old, new, label):
    global s
    if new in s:
        return
    n = s.count(old)
    assert n == 1, f"{label}: anchor found {n} times"
    s = s.replace(old, new)


# 1. ldPlay: the acting seat
rep("const ev = G1.ev || [], tok = LDU.tok; LDU.anim++; LDU.hl = []; LDU.disp = JSON.parse(JSON.stringify(G0.tok)); LDU.G = G1; LDU.G.tok = G1.tok; ldUI();",
    "const ev = G1.ev || [], tok = LDU.tok, who = (ev.find(e => e.k === \"roll\" || e.k === \"move\") || {s: -1}).s; LDU.anim++; LDU.who = who; LDU.hl = []; LDU.disp = JSON.parse(JSON.stringify(G0.tok)); LDU.G = G1; LDU.G.tok = G1.tok; ldUI();   // (who: the seat that throws / moves - its card stays lit and the dice stays there until the events are shown; G1's turn may already be the next player's: the owner, Dec 12, \"I tap and HIS dice spins\")",
    "ldPlay start")
rep("} finally { if (tok === LDU.tok) { LDU.ov = {}; LDU.disp = null; LDU.anim = Math.max(0, LDU.anim - 1); ldUI(); } }",
    "} finally { if (tok === LDU.tok) { LDU.ov = {}; LDU.disp = null; LDU.anim = Math.max(0, LDU.anim - 1); if (!LDU.anim) LDU.who = -1; ldUI(); } }",
    "ldPlay finally")

# 2. the no-move line
rep("""else if (e.k === "none") { if (!fast) { if (ldMine(e.s)) ldBan(T("Yurish yo'q"), "bad", 1100); await ldWait(650); } }""",
    """else if (e.k === "none") { if (!fast) { const me = ldMine(e.s), yard = G1.tok[e.s].every(q => q < 0 || q === LD_HOME); ldBan(me ? (yard ? T("Tosh chiqarish uchun 6 kerak") : T("Yurish yo'q")) : TT("{0}: yurish yo'q", ldName(e.s)), me ? "bad msg" : "msg", 1900); await ldWait(me ? 1100 : 750); } }   // (the owner, Dec 12: the turn went on "silently": say why)""",
    "none line")

# 3. the extra turn (after the events, before the finally)
rep("""      else if (e.k === "time") { ldBan(T("Vaqt tugadi!"), "bad", 1600); try { Snd.warn(); } catch (x) {} }
    }
  } finally {""",
    """      else if (e.k === "time") { ldBan(T("Vaqt tugadi!"), "bad", 1600); try { Snd.warn(); } catch (x) {} }
    }
    if (!fast && tok === LDU.tok && who >= 0 && !G1.over && G1.turn === who && G1.phase === "roll" && ev.some(e => e.k === "move")) {   // an extra turn (a 6, a capture, a token home): said, so that a player throwing again is not a surprise
      const w = 700 - (performance.now() - (LDU.banAt || 0)); if (w > 0) await ldWait(w);
      if (tok === LDU.tok) { ldBan(ldMine(who) ? T("Yana navbat!") : TT("{0}: yana navbat", ldName(who)), "msg", 1300); await ldWait(450); }
    }
  } finally {""",
    "extra turn")

# 4. ldUI: the lit card and the dice follow LDU.who while the events are shown
rep("  LDU.turnCorner = -1;\n",
    "  LDU.turnCorner = -1; const tw = LDU.anim && LDU.who >= 0 && LDU.who < G.n && !G.out[LDU.who] ? LDU.who : G.turn;   // (the seat whose card is lit and holds the dice: while a throw / move is shown, the one who made it)\n",
    "ldUI tw")
rep('el.classList.toggle("turn", s === G.turn && !G.over)', 'el.classList.toggle("turn", s === tw && !G.over)', "ldUI turn class")
rep("if (s === G.turn && !G.over) LDU.turnCorner = k;", "if (s === tw && !G.over) LDU.turnCorner = k;", "ldUI turn corner")

# 5. ldBan: several classes; the time of the last line
rep("void b.offsetWidth; b.classList.add(\"on\"); if (cls) b.classList.add(cls); clearTimeout(LDU.banT);",
    "void b.offsetWidth; b.classList.add(\"on\"); if (cls) b.classList.add(...String(cls).split(\" \").filter(Boolean)); LDU.banAt = performance.now(); clearTimeout(LDU.banT);",
    "ldBan classes")

# 6. a tap on the board on my turn to throw: the dice
rep("""function ldTapBoard(e) {
  const G = LDU.G; if (!G || G.over || G.phase !== "move" ||""",
    """function ldTapBoard(e) {
  if (LDU.G && !LDU.G.over && LDU.G.phase === "roll") return ldTapDice();   // (my turn to throw: a tap on the board - on my token too - throws; the owner, Dec 12, tapped his token and "nothing changed")
  const G = LDU.G; if (!G || G.over || G.phase !== "move" ||""",
    "board tap")

# 7. the style of the smaller line
rep(".ld-ban.turn{color:#fff;font-size:clamp(20px,5vh,38px)}",
    ".ld-ban.turn{color:#fff;font-size:clamp(20px,5vh,38px)}.ld-ban.msg{font-size:clamp(17px,4.6vh,32px);white-space:normal;width:max-content;max-width:min(76vw,540px);line-height:1.15;color:#fff;background:linear-gradient(#2a1a58f0,#140c30f0);border:2px solid #ffd76a;border-radius:14px;padding:.35em .85em .4em;text-shadow:0 2px 0 #000;box-shadow:0 6px 20px #000a}.ld-ban.msg.bad{color:#ffe0e0;border-color:#ff7f7f}.ld-ban.msg.on{animation-duration:1.9s}",
    "css msg")

if s != orig:
    assert "\0" not in s
    p.write_text(s, encoding="utf8")
    print("index.html patched")
else:
    print("unchanged")

# the translations (uz key ‖ en|ru|tr|es|pt|ar|id|hi|fr|de|ko|ja|zh|th|vi)
XT = [
    "Tosh chiqarish uchun 6 kerak‖You need a 6 to bring a token out|Нужна 6, чтобы вывести фишку|Taş çıkarmak için 6 gerekir|Necesitas un 6 para sacar una ficha|Necessita de um 6 para tirar uma peça|تحتاج إلى 6 لإخراج قطعة|Butuh angka 6 untuk mengeluarkan bidak|गोटी निकालने के लिए 6 चाहिए|Il faut un 6 pour sortir un pion|Du brauchst eine 6, um eine Figur herauszubringen|말을 꺼내려면 6이 필요해요|コマを出すには6が必要です|需要掷出6才能出棋|ต้องได้ 6 จึงจะออกหมากได้|Cần 6 để đưa quân ra",
    "{0}: yurish yo'q‖{0}: no move|{0}: нет хода|{0}: hamle yok|{0}: sin movimiento|{0}: sem jogada|{0}: لا توجد حركة|{0}: tidak ada langkah|{0}: कोई चाल नहीं|{0} : aucun coup|{0}: kein Zug|{0}: 움직일 수 없음|{0}: 動かせません|{0}：无棋可走|{0}: เดินไม่ได้|{0}: không có nước đi",
    "Yana navbat!‖Extra turn!|Ещё ход!|Bir hamle daha!|¡Turno extra!|Jogada extra!|دور إضافي!|Giliran tambahan!|एक और बारी!|Tour bonus !|Extrazug!|한 번 더!|もう一回！|再来一次！|ได้ทอยอีกครั้ง!|Thêm lượt!",
    "{0}: yana navbat‖{0}: extra turn|{0}: ещё ход|{0}: bir hamle daha|{0}: turno extra|{0}: jogada extra|{0}: دور إضافي|{0}: giliran tambahan|{0}: एक और बारी|{0} : tour bonus|{0}: Extrazug|{0}: 한 번 더|{0}: もう一回|{0}：再来一次|{0}: ได้ทอยอีกครั้ง|{0}: thêm lượt",
]
xp = root / "tools" / "xt.txt"
xt = xp.read_text(encoding="utf8")
keys = {ln.split("‖")[0] for ln in xt.strip("\n").split("\n")}
add = [ln for ln in XT if ln.split("‖")[0] not in keys]
for ln in XT:
    assert len(ln.split("‖")[1].split("|")) == 15, ln
if add:
    xp.write_text(xt.rstrip("\n") + "\n" + "\n".join(add) + "\n", encoding="utf8")
    print("xt.txt: +%d lines (run python3 tools/build_i18n.py)" % len(add))
else:
    print("xt.txt unchanged")
