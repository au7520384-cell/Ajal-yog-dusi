# The storyboard of the 87-second promo (v4, Dec 19; the owner: "the ratings must be shown, the new things must be shown, very high-quality music"):
# only the real game, from the first frame to the last (an AI-made intro was tried and the owner declined it: no outside footage in this video).
# The title (the logo over a blurred Home screen), the game's Home with the world chat line, the break on the drop, where the games are, the five games
# (Ludo took the table tennis's place), lobby / world chat / club in the quiet part, the ratings (weekly boards + the Skill rating) on the 2nd drop,
# gifts, the shop, the VIP cues, the end card on the last hit.  (exec'd by build_full.py; v3, the 70 s video of Dec 5 with its own synthesized score, is in git history)
# The music is a Lyria track (vidIQ, Dec 19), 120 bpm, its first beat at 0.035 s of the file; the mux starts it at 6.035 s (its first 3 bars are left out), so a beat falls on every 0.5 s of the video:
#   intro 0-8 s (quiet, a riser in its last second), drop 8-34 s, a quiet part 34-54 s, the 2nd drop 54-82 s, the last hit at 82 s, a fade out to 87 s.
# rec(scene, mark, offset, seconds, speed, zoom, pre) cuts a recorded scene at a mark the recorder noted; shot(file, start, seconds, speed, zoom) at absolute seconds of the webm.
# A zoom is (from, to, anchor x, anchor y): a slow push-in.  chips: (caption key, appears, disappears[, sub caption key[, 'mid' | 'low' | 'left' | 'lmid' | 'top']]) - seconds inside the segment; keys in NEWK get a red NEW tag.
BPM = 120; BAR = 240.0 / BPM; BT = BAR / 4; TAIL = 1.3
V = lambda name: META[name]["file"]
Z = lambda a=1.0, b=1.06, x=0.5, y=0.5: (a, b, x, y)
TR = ("fade", 0.12); FW = ("fadewhite", 0.14); SOFT = ("fade", 0.3)   # a near-hard cut / a white flash (it opens both drops and every VIP page) / a soft fade
SEGS = []; HITS = []
def S(name, beats, trans, build): SEGS.append((name, beats, trans, build))
VOFF = 0.25                                         # the video of the "find" scene runs about this far behind the clock of its marks (the presses are found IN the video, see change_at)
fnd = lambda mark, off, dur, speed=1.0, zoom=None: rec("find", mark, off + VOFF, dur, speed, zoom)
import re, functools
@functools.lru_cache(None)
def change_at(scene, lo, hi, thr=0.08):             # webm second of the first big change of the picture (a window opening, a screen changing) between lo and hi (ffmpeg's scene detector)
    out = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-ss", f"{lo:.2f}", "-t", f"{hi - lo:.2f}", "-i", V(scene), "-vf", f"select='gt(scene,{thr})',showinfo", "-an", "-f", "null", "-"], capture_output=True, text=True).stderr
    ts = re.findall(r"pts_time:([0-9.]+)", out)
    if not ts: raise SystemExit(f"change_at: no picture change in {scene} between {lo:.2f} and {hi:.2f} s")
    return lo + float(ts[0])
def pressed(g):                                     # the picture change that the press on the card of game g caused
    t = META["find"]["marks"]["tap_" + g]; return change_at("find", t - 0.8, t + 1.2)
PRESS = 0.1                                         # the window opens this long after the finger lands (ripple)
TAP = lambda g: shot(V("find"), pressed(g) - (BT + PRESS), 2 * BT)   # the finger presses the card on the 2nd beat of the shot, the window of its modes opens
STRIKE = float(os.environ.get("STRIKE", "0"))       # the webm second of the cue's strike in the "gift" recording (found by build_full's strike finder when 0)

# ---- 1. intro (bars 1-4, the quiet intro of the music): the title over a blurred Home, then the real Home with the world chat's newest line
S("title", 8, None, lambda d: title_card(d, META["find"]["marks"]["home"] + VOFF - 2.0))
HOME_END = META["find"]["marks"]["home"] + VOFF - 0.1          # (the finger starts gliding to "Play Minigames" right after the "home" mark)
S("home", 7, SOFT, lambda d: seg("home", [shot(V("find"), HOME_END - d, d, 1.0, Z(1.0, 1.25, 0.0, 0.66))], chips=[("wtick", 0.35, d - 0.25, "wtick_sub", "top")]))
# ---- 2. the drop (bars 5-17): the break lands on its first beat (the hook starts one beat before it, the cue already aiming), where the games are, four games
S("hook", 9, TR, lambda d: seg("hook", [shot(V("gift"), strike() - BT, d, 1.0, Z(1.0, 1.07, 0.5, 0.5))], chips=[("physics", BT + 0.9, d - 0.2)]))
def find_seg(d):
    mk = META["find"]["marks"]; row = 4 * BT + (mk["swipe1"] - 0.4 - (mk["hover_shashka"] - 8 * BT))   # when the new row has stopped moving, in segment seconds
    tm = mk["tapMini"]; screen = change_at("find", tm - 0.5, tm + 1.8)                                    # the Minigames screen replaces Home
    return seg("find", [shot(V("find"), screen - (2 * BT + 0.3), 4 * BT), fnd("hover_shashka", -8 * BT, d - 4 * BT)],
               chips=[("find_a", 0.12, 2 * BT + 0.3, None, "low"), ("find_b", 4 * BT + 0.12, row - 0.05, None, "top"), ("newgames", row, d - 0.1, "find_b_sub", "top")])
S("find", 12, FW, find_seg)
S("shashka", 8, TR, lambda d: seg("shashka", [TAP("shashka"), rec("shashka", "board", 1.2, 2 * BT, 1.0, Z(1.0, 1.06, 0.5, 0.5)), rec("shashka", "tilt", 0.4, 2 * BT, 1.0), rec("shashka", "cap3", -0.7, d - 6 * BT, 1.0, Z(1.0, 1.05, 0.5, 0.5))], chips=[("sh", 2 * BT + 0.1, d - 0.1, "sh_sub")]))
S("wizard", 8, TR, lambda d: seg("wizard", [TAP("wizard"), rec("wizard", "hall", 1.0, 2 * BT, 1.0), rec("wizard", "cap3", -0.2, 2 * BT, 3.0), rec("wizard", "cap4", 0.0, d - 6 * BT, 3.0)], chips=[("mc", 2 * BT + 0.1, d - 0.1, "mc_sub")]))
S("mafia", 8, TR, lambda d: seg("mafia", [TAP("mafia"), rec("mafia", "reveal", 0.3, 2 * BT, 1.0), mafia_at("night", 1.0, 2 * BT), mafia_at("day", 0.6, d - 6 * BT)], chips=[("mf", 2 * BT + 0.1, 4 * BT - 0.05, "mf_sub", "left"), ("mf", 4 * BT + 0.05, d - 0.1, "mf_sub")]))
S("hockey", 8, TR, lambda d: seg("hockey", [TAP("hockey"), rec("hockey", "goalMe1", -3 * BT - 1.2, d - 2 * BT, 1.0, Z(1.0, 1.06, 0.5, 0.5))], chips=[("hk", 2 * BT + 0.1, d - 0.1, "hk_sub", "left")]))
# ---- 3. the quiet part (bars 18-27): Ludo (the card, its mode window, a game, the win with fireworks), the lobby for 8 players with voice, world chat, the club
LD_MOVE = next(k for k in ("m2", "m3", "m1", "board") if k in META["ludo"]["marks"])   # a move of mine (in the Dec 19 recording: a 6, a token comes out, "Extra turn!")
mafia_at = lambda phase, off, dur: rec("mafia", next(k for k in META["mafia"]["marks"] if k.startswith(phase)), off, dur, 1.0)   # the first night / day of the mafia game
S("ludo", 12, TR, lambda d: seg("ludo", [TAP("ludo"), rec("ludo", "modes", 0.1, 2 * BT, 1.0), rec("ludo", "board", 1.0, 2 * BT, 1.0), rec("ludo", LD_MOVE, -0.3, 3 * BT, 1.0, Z(1.0, 1.05, 0.5, 0.5)), rec("ludo", "win", 1.2, d - 9 * BT, 1.0, Z(1.0, 1.05, 0.5, 0.5))],
                                    chips=[("ld", 2 * BT + 0.1, 9 * BT - 0.1, "ld_sub", "lmid"), ("ld_win", 9 * BT + 0.15, d - 0.1)]))
S("lobby", 12, TR, lambda d: seg("lobby", [rec("lobby", "chooser", -0.3, 2 * BT, 1.0), rec("lobby", "created", -0.3, 5 * BT, 3.5), rec("lobby", "talk", 0.0, d - 7 * BT, 1.0, Z(1.0, 1.04, 0.62, 0.45))], chips=[("lobby", 0.15, 3.2), ("voice", 3.45, d - 0.15)]))
S("world", 8, TR, lambda d: seg("world", [rec("world", "open", 0.4, 2 * BT, 1.0, Z(1.0, 1.04)), rec("world", "open", 2.6, 2 * BT, 1.0), rec("world", "reply", -0.1, 2 * BT, 1.0), rec("world", "request", -0.2, d - 6 * BT, 1.0)], chips=[("world", 0.15, 1.8), ("world2", 2.05, d - 0.15)]))
S("club", 8, TR, lambda d: seg("club", [rec("club", "list", 0.2, 2 * BT, 1.0), rec("club", "modal", 0.1, 2 * BT, 2.5), rec("club", "emb2", 0.5, 2 * BT, 3.0), shot(V("club"), sc("club", "emb2", 4.0), d - 6 * BT, 2.5)], chips=[("club", 0.15, 1.8), ("club2", 2.05, d - 0.15)]))
# ---- 4. the 2nd drop (bars 28-41): the ratings (this week's world board and its slow scroll, the boards of three table games as the finger presses their tabs, the Skill rating), gifts, the shop, the VIP cues
def ratings_seg(d):
    return seg("ratings", [rec("ratings", "world", -0.3, 3 * BT, 1.0, Z(1.0, 1.05, 0.5, 0.3)), rec("ratings", "world_end", -2.9, 6 * BT, 1.0),
                           rec("ratings", "g_shashka", -1.2, 3 * BT, 1.0), rec("ratings", "g_magic", -1.2, 3 * BT, 1.0), rec("ratings", "g_ludo", -1.2, 3 * BT, 1.0),
                           rec("ratings", "elo", -1.0, 4 * BT, 1.0), rec("ratings", "e_eight", -1.2, d - 22 * BT, 1.0)],
               chips=[("rt", 0.15, 9 * BT - 0.1, "rt_sub"), ("rt_games", 9 * BT + 0.1, 18 * BT - 0.1, "rt_games_sub"), ("elo", 18 * BT + 0.15, d - 0.15, "elo_sub")])   # (small, at the bottom: the tabs the finger presses are at the top)
S("ratings", 24, FW, ratings_seg)
S("gift", 8, TR, lambda d: seg("gift", [rec("gift", "panel", 0.1, 2 * BT, 1.0), rec("gift", "fly", -0.1, BT, 1.0), rec("gift", "chatOpen", 0.1, 3 * BT, 1.6), rec("gift", "win", 0.3, d - 6 * BT, 1.0, Z(1.0, 1.06, 0.5, 0.5))], chips=[("gift", 0.1, 1.4), ("chat", 1.55, 2.85)]))
S("shop", 8, TR, lambda d: seg("shop", [rec("shop", "cues", 0.05, 2 * BT, 1.0), rec("shop", "tables", 0.1, 2 * BT, 1.0), rec("shop", "avatars_a", -0.1, 2 * BT, 1.4), rec("shop", "frames", 0.1, d - 6 * BT, 1.0)],
                                      chips=[("cues", 0.12, 1.0), ("tbl", 1.15, 2.1), ("avs", 2.2, 3.15), ("frames", 3.25, d - 0.15)]))
S("vipcard", 4, FW, lambda d: vip_card(d))
VP = [("champion", Z(1.04, 1.14, 0.3, 0.5)), ("kaboom", Z(1.12, 1.03, 0.3, 0.5)), ("aries", Z(1.03, 1.14, 0.3, 0.5)), ("wolf", Z(1.12, 1.03, 0.3, 0.5))]
for i, (nm, zm) in enumerate(VP):
    S(f"vip{i}", 3, FW, (lambda nm, zm, last: lambda d: seg(f"vip_{nm}", [rec("vip", nm, 0.25, d, 1.0, zm)], chips=[("vip_end", 0.2, d - 0.15)] if last else []))(nm, zm, i == len(VP) - 1))
# ---- 5. the end card on the last hit of the music (82 s), then its fade
S("end", 8, SOFT, lambda d: endcard(d))

SECTIONS = [[0, 4, "intro"], [4, 17, "drop"], [17, 27, "quiet"], [27, 41, "drop2"], [41, 43, "end"]]   # bars of the Lyria track as the video plays it (from 6.035 s of the file)
assert sum(b for _, b, _, _ in SEGS) == 4 * SECTIONS[-1][1], (sum(b for _, b, _, _ in SEGS), SECTIONS[-1][1])
for i, (name, beats, trans, build) in enumerate(SEGS):
    nxt = SEGS[i + 1][2][1] if i + 1 < len(SEGS) else TAIL; d = beats * BT + nxt
    print(f"[{i + 1}/{len(SEGS)}] {name}: {beats} beats + {nxt:.2f} s = {d:.2f} s", flush=True)
    add(build(d), *(trans or TR))
total = render(OUT); base = OUT.rsplit(".", 1)[0]
st = starts(); at = {n: st[i][1] for i, (n, _, _, _) in enumerate(SEGS)}
json.dump({"total": total, "starts": st, "beats": {n: round(at[n] / BT, 2) for n in at}}, open(base + "_times.json", "w"))
music_cues(base + "_cues.json", SECTIONS, BPM, TAIL, []); print(st)
