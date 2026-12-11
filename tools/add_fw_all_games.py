#!/usr/bin/env python3
"""The Ludo win show (the owner's fireworks recording, a shell bursting on each of its bangs) for every game's win.

The owner, Dec 11: "Endi buni hammasiga ishlat mushakni billiard kuboklarida yutganda shashka shaxmat mafiya hokkey"
= "now use these fireworks for all of them: when the billiard cups are won, checkers, chess, mafia, hockey".

  - ldFwStart(alive, host): the show of tools/add_ludo_fireworks.py + tools/add_ludo_fw_rec.py is no longer tied to Ludo:
    `alive` says whether the match it celebrates is still on the screen (Ludo's own check is the default), `host` is a
    full-screen stage of its own (the cup's ceremony): the show runs on it, under its title / cup / keys.
  - ldFwDock(host): the canvas goes behind the result window (#modal, as before) or onto the stage; the show stops when
    that window closes, when the stage is gone, or when `alive` says no (Back, a new match, the screen left).
  - checkers (shFinish), the magic chess and the 3D Wizard Chess (mcFinish), the air hockey against a bot / on one phone
    (hkFinish) and online (arcOnEnd), the Mafia (mfSfx "over" + mfOver), the billiard cup won (cupCeremony): the show
    takes the place of burst() (the billiard table's confetti, which those screens hide) next to Snd.win().
  - the recording is decoded when each of those matches opens (Snd.fwWarm), as Ludo does.

Run once from the repo root:  /usr/bin/python3 tools/add_fw_all_games.py   (it stops if index.html already has it)
"""
import sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
P = ROOT / "index.html"
s = P.read_text(encoding="utf-8")
if "function ldFwStart(alive, host)" in s:
    sys.exit("index.html already has the show for every game")


def rep(old, new, n=1, within=None):
    global s
    if within:
        a = s.find(within)
        assert a >= 0, within
        b = s.find("\nfunction ", a + 10)
        part = s[a:b]
        c = part.count(old)
        assert c == n, (within, old, c)
        s = s[:a] + part.replace(old, new) + s[b:]
        return
    c = s.count(old)
    assert c == n, (old[:120], c)
    s = s.replace(old, new)


# ---------------------------------------------------------------- the show: any game, any stage
rep("""// rockets rise from the bottom and burst all over the screen, first over the board, then (ldFwDock) behind the result window, with the bangs and the crowd (Snd.fw*); tools/add_ludo_fireworks.py
const LDFW = {on: 0, n: 0, b: 0, cv: null};""",
    """// rockets rise from the bottom and burst all over the screen, first over the board, then (ldFwDock) behind the result window, with the bangs and the crowd (Snd.fw*); tools/add_ludo_fireworks.py
// (Dec 11 (6), the owner: "Endi buni hammasiga ishlat mushakni billiard kuboklarida yutganda shashka shaxmat mafiya hokkey" = "now use these fireworks for all: the billiard cups, checkers, chess, mafia, hockey":
//  ldFwStart(alive, host) is every game's win show; tools/add_fw_all_games.py)
const LDFW = {on: 0, n: 0, b: 0, cv: null};""")

rep("""function ldFwStart() {   // I won (or, on one phone, somebody did): the show begins
  ldFwStop(1);
  const cv = document.createElement("canvas"); cv.id = "ldFw"; document.body.appendChild(cv);""",
    """function ldFwStart(alive, host) {   // I won (or, on one phone, somebody did): the show begins. alive: while it says yes, the match it celebrates is still on the screen (default: this Ludo match); host: a stage of its own (the cup's ceremony)
  ldFwStop(1);
  const tok = LDU.tok; alive = alive || (() => tok === LDU.tok && LDU.on);
  const cv = document.createElement("canvas"); cv.id = "ldFw"; document.body.appendChild(cv);""")

rep("""q: q.sort((a, b) => a[0] - b[0]), t0: t, last: t, tok: LDU.tok, dock: 0, n: 0, b: 0});""",
    """q: q.sort((a, b) => a[0] - b[0]), t0: t, last: t, alive, dock: null, n: 0, b: 0});
  if (host) ldFwDock(host);""")

rep("""function ldFwDock() {   // the result window is open: the show goes on behind it (between its dark veil and the window)
  const F = LDFW, m = $("modal"); if (!F.cv || !m || !m.classList.contains("on")) return;
  m.insertBefore(F.cv, m.firstChild); F.dock = 1;
}""",
    """function ldFwDock(host) {   // the result window is open: the show goes on behind it (between its dark veil and the window); host: a stage (the cup's ceremony: over its rays, under its title, cup and keys)
  const F = LDFW, m = host || $("modal"); if (!F.cv || !m || (!host && !m.classList.contains("on"))) return;
  const at = host ? host.querySelector(".ccglow") : null;
  m.insertBefore(F.cv, at ? at.nextSibling : m.firstChild); F.dock = m;
}""")

rep("""  const F = LDFW, m = $("modal"); if (!F.cv) return;
  if (F.tok !== LDU.tok || !LDU.on || (F.dock && !(m && m.classList.contains("on")))) return ldFwStop(1);   // a key of the window, Back, a new match, the screen left""",
    """  const F = LDFW, d = F.dock; if (!F.cv) return;
  let live = 0; try { live = F.alive(); } catch (e) {}
  if (!live || (d && !(d.isConnected && (d.id !== "modal" || d.classList.contains("on"))))) return ldFwStop(1);   // a key of the window, Back, a new match, the screen left, the stage gone""")

rep("""#modal:has(>#ldFw)>.panel{position:relative;z-index:1}""",
    """#modal:has(>#ldFw)>.panel{position:relative;z-index:1}
#cupCer>#ldFw{position:absolute;z-index:auto;background:none}   /* the cup's ceremony: over its rays, under its title, cup and keys */""")

rep("""fwWarm() { if (ac) fwRecGet(); },   // the win show's recording, decoded a little ahead (a Ludo match has begun)""",
    """fwWarm() { if (ac) fwRecGet(); },   // the win show's recording, decoded a little ahead (a match has begun: Ludo, checkers, chess, hockey, Mafia; a cup's ceremony)""")
rep("""function fwRecGet() {   // decoded once (Snd.fwWarm does it when a Ludo match starts)""",
    """function fwRecGet() {   // decoded once (Snd.fwWarm does it when a match starts)""")

# ---------------------------------------------------------------- checkers, chess (the flat board and the 3D hall both end in mcFinish)
rep("""try { if (draw) Snd.warn(); else if (mineWon) { burst(); Snd.win(); } else Snd.lose(); } catch (e) {}""",
    """try { if (draw) Snd.warn(); else if (mineWon) { Snd.win(); ldFwStart(() => tok === SHU.tok && SHU.on); } else Snd.lose(); } catch (e) {}   // (a win: the fireworks show, Dec 11 (6))""",
    within="function shFinish(")
rep("""scene: !draw && mineWon ? "room" : ""});
  }, 1100);""", """scene: !draw && mineWon ? "room" : ""}); ldFwDock();
  }, 1100);""", within="function shFinish(")
rep("""try { if (draw) Snd.warn(); else if (mineWon) { burst(); Snd.win(); } else Snd.lose(); } catch (e) {}""",
    """try { if (draw) Snd.warn(); else if (mineWon) { Snd.win(); ldFwStart(() => tok === MCU.tok && MCU.on); } else Snd.lose(); } catch (e) {}   // (a win: the fireworks show, Dec 11 (6))""",
    within="function mcFinish(")
rep("""scene: !draw && mineWon ? "room" : ""});
  }, 1300);""", """scene: !draw && mineWon ? "room" : ""}); ldFwDock();
  }, 1300);""", within="function mcFinish(")

# ---------------------------------------------------------------- air hockey: against a bot / one phone, online
rep("""try { if (mineWon) { burst(); Snd.win(); } else Snd.lose(); } catch (e) {}""",
    """try { if (mineWon) { Snd.win(); ldFwStart(() => tok === HK.tok && HK.on); } else Snd.lose(); } catch (e) {}   // (a win: the fireworks show, Dec 11 (6))""",
    within="function hkFinish(")
rep("""scene: mineWon ? "room" : ""});
  }, 900);""", """scene: mineWon ? "room" : ""}); ldFwDock();
  }, 900);""", within="function hkFinish(")
rep("""try { if (mine) { burst(); Snd.win(); } else if (!draw) Snd.lose(); } catch (e) {}""",
    """try { if (mine) { Snd.win(); const r = ARO.room; ldFwStart(() => ARO.on && ARO.room === r); } else if (!draw) Snd.lose(); } catch (e) {}   // (a win: the fireworks show, Dec 11 (6))""",
    within="function arcOnEnd(")
rep("""scene: mine ? "room" : ""});
  }, 900);""", """scene: mine ? "room" : ""}); ldFwDock();
  }, 900);""", within="function arcOnEnd(")

# ---------------------------------------------------------------- Mafia: my side won
rep("""else if (ph === "over") { const mine = v.you >= 0 && ((v.winner === "mafia") === (v.role === "mafia")); later(() => (mine ? Snd.win() : Snd.lose()), 300); }""",
    """else if (ph === "over") { const mine = v.you >= 0 && ((v.winner === "mafia") === (v.role === "mafia")), r = MFX.room; later(() => { if (mine) { Snd.win(); ldFwStart(() => MFX.on && MFX.room === r); } else Snd.lose(); }, 300); }   // (my side won: the fireworks show, Dec 11 (6))""",
    within="function mfSfx(")
rep("""{label: T("Menyu"), cls: "gray", fn: () => mfLeave()}], scene: mine ? "win" : ""});""",
    """{label: T("Menyu"), cls: "gray", fn: () => mfLeave()}], scene: mine ? "win" : ""}); ldFwDock();""",
    within="function mfOver(")

# ---------------------------------------------------------------- the billiard cup won: the ceremony's stage, then the result window
rep("""try { Snd.whoosh(); } catch (e) {}
T0(() => { try { Snd.levelUp(); vib([30, 40, 60]); } catch (e) {} conf(70); }, 1100);
T0(() => { try { Snd.win(); } catch (e) {} burst(); }, 1500);""",
    """try { Snd.whoosh(); Snd.fwWarm(); } catch (e) {}
T0(() => { try { Snd.levelUp(); vib([30, 40, 60]); } catch (e) {} conf(70); }, 1100);
T0(() => { try { Snd.win(); } catch (e) {} try { ldFwStart(() => 1, el); } catch (e) {} }, 1500);   // (the fireworks show on the stage, behind the cup; Dec 11 (6))""",
    within="function cupCeremony(")
# (found by the test of this show: on a phone held flat - 915 x 412, 740 x 360 - the stage was laid out for the zoomed boxes' units (fixUnits: its vh are
#  the px of a page about 35 % taller) but was not zoomed itself: the title was cut at the top and the "Continue" key was below the screen, no way on.
#  The stage is zoomed like levelUpFx's overlay; its confetti take the page's own units.)
rep("""const el = document.createElement("div"); el.id = "cupCer"; el.style.setProperty("--a1", c.ac[0]); el.style.setProperty("--a2", c.ac[1]);""",
    """const el = document.createElement("div"); el.id = "cupCer"; el.style.setProperty("--a1", c.ac[0]); el.style.setProperty("--a2", c.ac[1]);
const ds = document.documentElement.style, upx = (k, d) => { const v = ds.getPropertyValue(k); return /px/.test(v) ? parseFloat(v) : d; }, VW = upx("--u-vw", innerWidth / 100), VH = upx("--u-vh", innerHeight / 100);
if (/px/.test(ds.getPropertyValue("--u-vh"))) el.style.zoom = ds.getPropertyValue("--uiz") || 1;   // phones / a turned page: zoomed like the other boxes (levelUpFx); without it a phone held flat lost the title and the "Continue" key off the screen""",
    within="function cupCeremony(")
rep("""p.className = "ccf"; p.style.cssText = `left:${Math.random() * 100}vw;width:${sz}px;height:${sz * 1.6}px;background:${cols[i % cols.length]}`;""",
    """p.className = "ccf"; p.style.cssText = `left:${(Math.random() * 100 * VW).toFixed(1)}px;width:${sz}px;height:${sz * 1.6}px;background:${cols[i % cols.length]}`;""",
    within="function cupCeremony(")
rep("""p.animate([{transform: "translate(0,-12vh) rotate(0deg)", opacity: 1}, {transform: `translate(${(Math.random() - 0.5) * 200}px,112vh) rotate(${Math.random() * 900 - 450}deg)`, opacity: 1}]""",
    """p.animate([{transform: `translate(0,${(-12 * VH).toFixed(1)}px) rotate(0deg)`, opacity: 1}, {transform: `translate(${(Math.random() - 0.5) * 200}px,${(112 * VH).toFixed(1)}px) rotate(${Math.random() * 900 - 450}deg)`, opacity: 1}]""",
    within="function cupCeremony(")
rep("""setTimeout(() => { el.remove(); then && then(); }, 260); };""",
    """setTimeout(() => { el.remove(); try { then && then(); } finally { ldFwDock(); } }, 260); };   // (the show goes on behind the result window)""",
    within="function cupCeremony(")

# ---------------------------------------------------------------- the recording decoded when a match opens
rep("""  const ov = shEnsure(); SHU.tok++; SHU.on = true;""", """  try { Snd.fwWarm(); } catch (e) {}
  const ov = shEnsure(); SHU.tok++; SHU.on = true;""", within="function shOpen(")
rep("""  const ov = mcEnsure(); MCU.tok++; MCU.on = true;""", """  try { Snd.fwWarm(); } catch (e) {}
  const ov = mcEnsure(); MCU.tok++; MCU.on = true;""", within="function mcOpen(")
rep("""  const ov = wzEnsure(); MCU.tok++; MCU.on = true;""", """  try { Snd.fwWarm(); } catch (e) {}
  const ov = wzEnsure(); MCU.tok++; MCU.on = true;""", within="function wzOpen(")
rep("""  const ov = hkEnsure(); HK.tok++; HK.on = true;""", """  try { Snd.fwWarm(); } catch (e) {}
  const ov = hkEnsure(); HK.tok++; HK.on = true;""", within="function hkOpen(")
rep("""  MFX.on = true; BR.mf = true; mfEnsure().classList.add("on");""", """  try { Snd.fwWarm(); } catch (e) {}
  MFX.on = true; BR.mf = true; mfEnsure().classList.add("on");""", within="function mfOpen(")

P.write_text(s, encoding="utf-8")
print("ok: the win show is in checkers, chess, hockey (bot / online), Mafia and the billiard cup's ceremony")
