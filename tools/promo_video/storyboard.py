# The storyboard of the 70-second promo (v3: the five new games, WHERE to find them, and a billiard-hall score): which part of which recording is shown, for how long, with which caption.  (exec'd by build_full.py)
# Everything is cut on the beat of the music (build_music3.py: 112 bpm, 4/4): a segment lasts a whole number of beats (+ the cross-fade into the next one, so the next picture starts exactly on the beat).
# rec(scene, mark, offset, seconds, speed, zoom, pre) cuts a recorded scene at a mark the recorder noted; shot(file, start, seconds, speed, zoom) at absolute seconds of the webm.
# A zoom is (from, to, anchor x, anchor y): a slow push-in.  chips: (caption key, appears, disappears[, sub caption key[, 'mid' (big, centre) | 'low' | 'left' | 'top']]) - seconds inside the segment.
# v3 (Dec 5, the owner: "the video does not show where the five games are"): the "find" segment shows Home -> Minigames -> a swipe down -> the new row, and every game starts with the finger pressing its card.
BPM = 112; BAR = 240.0 / BPM; BT = BAR / 4; TAIL = 3.3
V = lambda name: META[name]["file"]
Z = lambda a=1.0, b=1.06, x=0.5, y=0.5: (a, b, x, y)
TR = ("fade", 0.12); FW = ("fadewhite", 0.14)      # a near-hard cut / a white flash (the flash opens the drop and every VIP page)
SEGS = []; HITS = []                                # HITS: (segment name, seconds from its start, kind) -> the music's own accents (a clack where a finger lands, a stab where the VIP pages cut)
def S(name, beats, trans, build): SEGS.append((name, beats, trans, build))
VOFF = 0.25                                         # the video of the "find" scene runs about this far behind the clock of its marks (it drifts by +-0.3 s while the page is busy, so the presses are found IN the video, see change_at)
fnd = lambda mark, off, dur, speed=1.0, zoom=None: rec("find", mark, off + VOFF, dur, speed, zoom)
import re, functools
@functools.lru_cache(None)
def change_at(scene, lo, hi, thr=0.08):             # webm second of the first big change of the picture (a window opening, a screen changing) between lo and hi (ffmpeg's scene detector); the finger and the ripple are far below the threshold
    out = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-ss", f"{lo:.2f}", "-t", f"{hi - lo:.2f}", "-i", V(scene), "-vf", f"select='gt(scene,{thr})',showinfo", "-an", "-f", "null", "-"], capture_output=True, text=True).stderr
    ts = re.findall(r"pts_time:([0-9.]+)", out)
    if not ts: raise SystemExit(f"change_at: no picture change in {scene} between {lo:.2f} and {hi:.2f} s")
    return lo + float(ts[0])
def pressed(g):                                     # the picture change that the press on the card of game g caused (the marks of the recorder only say where to look)
    t = META["find"]["marks"]["tap_" + g]; return change_at("find", t - 0.8, t + 1.2)
PRESS = 0.1                                         # the window opens this long after the finger lands (ripple)
TAP = lambda g: shot(V("find"), pressed(g) - (BT + PRESS), 2 * BT)   # the finger presses the card on the 2nd beat of the shot, the window of its modes opens, then the game

# ---- 1. hook (bars 1-3): the rack is held for one bar (the music: crackle, a slow chord, balls being racked, a roll), the break lands on bar 2; title, "real physics"
BREAK_AT = 0.74    # seconds between the start of the shot (7.1 s of the "gift" recording) and the cue's strike
S("hook", 12, None, lambda d: seg("hook", [shot(V("gift"), 7.1, d, 1.0, Z(1.0, 1.07, 0.5, 0.5), pre=BAR - BREAK_AT)], chips=[("title", BAR + 0.1, BAR + 2.7, "title_sub", "low"), ("physics", BAR + 2.9, d - 0.2)]))
# ---- 2. WHERE the games are (bars 4-6, the build): Home, the finger presses "Play Minigames" (beat 3), the Minigames screen appears, a swipe up, the row of the five new cards stays in view with "5 NEW GAMES", the finger lands on the first card
def find_seg(d):
    mk = META["find"]["marks"]; row = 4 * BT + (mk["swipe1"] - 0.4 - (mk["hover_shashka"] - 8 * BT))   # when the new row has stopped moving, in segment seconds (the "swipe1" mark comes ~0.4 s after the list stopped)
    tm = META["find"]["marks"]["tapMini"]; screen = change_at("find", tm - 0.5, tm + 1.8)          # the Minigames screen replaces Home
    return seg("find", [shot(V("find"), screen - (2 * BT + 0.3), 4 * BT), fnd("hover_shashka", -8 * BT, d - 4 * BT)],
               chips=[("find_a", 0.12, 2 * BT + 0.3, None, "low"), ("find_b", 4 * BT + 0.12, row - 0.05, None, "top"), ("newgames", row, d - 0.1, "find_b_sub", "top")])
S("find", 12, FW, find_seg)
HITS.append(("find", 2 * BT, "tap"))
# ---- 3. the five games, two bars each (hockey and tennis a bar and a half): the card is pressed, then the game: the card is pressed, then the game
S("shashka", 8, FW, lambda d: seg("shashka", [TAP("shashka"), shot(V("shashka"), 10.7, 2 * BT, 1.0, Z(1.0, 1.06, 0.5, 0.5)), shot(V("shashka"), 14.15, 2 * BT, 1.0), shot(V("shashka"), 18.0, d - 6 * BT, 1.0, Z(1.0, 1.05, 0.5, 0.5))], chips=[("sh", 2 * BT + 0.1, d - 0.1, "sh_sub")]))
S("wizard", 8, TR, lambda d: seg("wizard", [TAP("wizard"), shot(V("wizard"), 109.0, 2 * BT, 1.0), shot(V("wizard"), 134.0, 2 * BT, 3.0), shot(V("wizard"), 156.0, d - 6 * BT, 3.5)], chips=[("mc", 2 * BT + 0.1, d - 0.1, "mc_sub")]))
S("mafia", 8, TR, lambda d: seg("mafia", [TAP("mafia"), shot(V("mafia"), 6.8, 2 * BT, 1.0), shot(V("mafia"), 48.9, 2 * BT, 1.0), shot(V("mafia"), 61.0, d - 6 * BT, 1.0)], chips=[("mf", 2 * BT + 0.1, 4 * BT - 0.05, "mf_sub", "left"), ("mf", 4 * BT + 0.05, d - 0.1, "mf_sub")]))
S("hockey", 6, TR, lambda d: seg("hockey", [TAP("hockey"), shot(V("hockey"), sc("hockey", "goalMe1") - 3 * BT, d - 2 * BT, 1.0, Z(1.0, 1.06, 0.5, 0.5))], chips=[("hk", 2 * BT + 0.1, d - 0.1, "hk_sub", "left")]))
S("tennis", 6, TR, lambda d: seg("tennis", [TAP("tennis"), shot(V("tennis"), 22.0, d - 2 * BT, 1.0, Z(1.0, 1.05, 0.5, 0.45))], chips=[("tt", 2 * BT + 0.1, d - 0.1, "tt_sub", "left")]))
for g in ("shashka", "wizard", "mafia", "hockey", "tennis"): HITS.append((g, BT, "tap"))
# ---- 4. lobby for 8 players with voice (bars 16-18, the quiet part of the music), world chat, club, gifts + the quick chat, the shop
S("lobby", 12, TR, lambda d: seg("lobby", [rec("lobby", "chooser", -0.3, 2 * BT, 1.0), rec("lobby", "created", -0.3, 5 * BT, 3.5), rec("lobby", "talk", 0.0, d - 7 * BT, 1.0, Z(1.0, 1.04, 0.62, 0.45))], chips=[("lobby", 0.15, 3.2), ("voice", 3.45, d - 0.15)]))
S("world", 8, TR, lambda d: seg("world", [rec("world", "open", 0.4, 2 * BT, 1.0, Z(1.0, 1.04)), rec("world", "open", 2.6, 2 * BT, 1.0), rec("world", "reply", -0.1, 2 * BT, 1.0), rec("world", "request", -0.2, d - 6 * BT, 1.0)], chips=[("world", 0.15, 1.8), ("world2", 2.05, d - 0.15)]))
S("club", 8, TR, lambda d: seg("club", [rec("club", "list", 0.2, 2 * BT, 1.0), rec("club", "modal", 0.1, 2 * BT, 2.5), rec("club", "emb2", 0.5, 2 * BT, 3.0), shot(V("club"), 26.0, d - 6 * BT, 2.5)], chips=[("club", 0.15, 1.8), ("club2", 2.05, d - 0.15)]))
S("gift", 8, TR, lambda d: seg("gift", [rec("gift", "panel", 0.1, 2 * BT, 1.0), rec("gift", "fly", -0.1, BT, 1.0), rec("gift", "chatOpen", 0.1, 3 * BT, 1.6), rec("gift", "win", 0.3, d - 6 * BT, 1.0, Z(1.0, 1.06, 0.5, 0.5))], chips=[("gift", 0.1, 1.4), ("chat", 1.55, 2.85)]))
S("shop", 8, FW, lambda d: seg("shop", [rec("shop", "cues", 0.05, 2 * BT, 1.0), rec("shop", "tables", 0.1, 2 * BT, 1.0), rec("shop", "avatars_a", -0.1, 2 * BT, 1.4), rec("shop", "frames", 0.1, d - 6 * BT, 1.0)],
                                      chips=[("cues", 0.12, 1.0), ("tbl", 1.15, 2.1), ("avs", 2.2, 3.15), ("frames", 3.25, d - 0.15)]))
# ---- 5. the VIP cue ad (bars 27-30, the second drop): the title card for one bar, four VIP pages cut on every 3rd beat (white flash), "Unlock the legend"
S("vipcard", 4, FW, lambda d: vip_card(d))
VP = [("champion", Z(1.04, 1.14, 0.3, 0.5)), ("kaboom", Z(1.12, 1.03, 0.3, 0.5)), ("aries", Z(1.03, 1.14, 0.3, 0.5)), ("wolf", Z(1.12, 1.03, 0.3, 0.5))]
for i, (nm, zm) in enumerate(VP):
    S(f"vip{i}", 3, FW, (lambda nm, zm, last: lambda d: seg(f"vip_{nm}", [rec("vip", nm, 0.25, d, 1.0, zm)], chips=[("vip_end", 0.2, d - 0.15)] if last else []))(nm, zm, i == len(VP) - 1))
    HITS.append((f"vip{i}", 0.0, "cut"))
# ---- 6. the end card: the 8 ball drops in the pocket on its first beat, then the long chord
S("end", 4, ("fade", 0.3), lambda d: endcard(d))

SECTIONS = [[0, 1, "intro"], [1, 3, "groove"], [3, 6, "build"], [6, 15, "drop"], [15, 18, "light"], [18, 24, "big"], [24, 26, "build"], [26, 30, "drop"], [30, 31, "end"]]   # bars of the music (build_music3.py)
assert sum(b for _, b, _, _ in SEGS) == 4 * SECTIONS[-1][1], (sum(b for _, b, _, _ in SEGS), SECTIONS[-1][1])
for i, (name, beats, trans, build) in enumerate(SEGS):
    nxt = SEGS[i + 1][2][1] if i + 1 < len(SEGS) else TAIL; d = beats * BT + nxt
    print(f"[{i + 1}/{len(SEGS)}] {name}: {beats} beats + {nxt:.2f} s = {d:.2f} s", flush=True)
    add(build(d), *(trans or TR))
total = render(OUT); base = OUT.rsplit(".", 1)[0]
st = starts(); at = {n: st[i][1] for i, (n, _, _, _) in enumerate(SEGS)}
json.dump({"total": total, "starts": st}, open(base + "_times.json", "w"))
music_cues(base + "_cues.json", SECTIONS, BPM, TAIL, [[round(at[n] + off, 3), k] for n, off, k in HITS]); print(st)
