# The storyboard of the 66-second promo (v2: with the five new games and a trailer score): which part of which recording is shown, for how long, with which caption.  (exec'd by build_full.py)
# Everything is cut on the beat of the music (build_music2.py: 126 bpm, 4/4): a segment lasts a whole number of beats (+ the cross-fade into the next one, so the next picture starts exactly on the beat).
# rec(scene, mark, offset, seconds, speed, zoom, pre) cuts a recorded scene at a mark the recorder noted; shot(file, start, seconds, speed, zoom) at absolute seconds of the webm.
# A zoom is (from, to, anchor x, anchor y): a slow push-in.  chips: (caption key, appears, disappears[, sub caption key[, 'mid' (big, centre) | 'left' | 'top']]) - seconds inside the segment.
BPM = 126; BAR = 240.0 / BPM; BT = BAR / 4; TAIL = 3.3
V = lambda name: META[name]["file"]
Z = lambda a=1.0, b=1.06, x=0.5, y=0.5: (a, b, x, y)
TR = ("fade", 0.12); FW = ("fadewhite", 0.14)      # a near-hard cut / a white flash (the flash opens the drop and every VIP page)
SEGS = []
def S(name, beats, trans, build): SEGS.append((name, beats, trans, build))

# ---- 1. hook (bars 1-4): the rack is held for one bar (the heartbeat + riser of the music), the break lands on bar 2; title, "real physics"
BREAK_AT = 0.74    # seconds between the start of the shot (7.1 s of the "gift" recording) and the cue's strike
S("hook", 16, None, lambda d: seg("hook", [shot(V("gift"), 7.1, d, 1.0, Z(1.0, 1.07, 0.5, 0.5), pre=BAR - BREAK_AT)], chips=[("title", BAR + 0.1, BAR + 3.7, "title_sub", "low"), ("physics", BAR + 4.1, d - 0.2)]))
# ---- 2. "5 NEW GAMES" (bars 5-6, the build): five 1-2 beat flashes of the games under a big title
S("new", 8, TR, lambda d: seg("new", [shot(V("shashka"), 19.9, 2 * BT, 1.0, Z(1.0, 1.05)), shot(V("wizard"), 117.2, 2 * BT, 1.0, Z(1.0, 1.05)), shot(V("mafia"), 54.2, BT, 1.0), shot(V("hockey"), 33.3, BT, 1.0),
                                    shot(V("tennis"), 24.2, d - 6 * BT, 1.0, Z(1.0, 1.05))], chips=[("newgames", 0.12, d - 0.1, "newgames_sub", "mid")]))
# ---- 3. the five games, two bars each (the drop)
S("shashka", 8, FW, lambda d: seg("shashka", [shot(V("shashka"), 10.7, 2 * BT, 1.0, Z(1.0, 1.06, 0.5, 0.5)), shot(V("shashka"), 14.15, 2 * BT, 1.0), shot(V("shashka"), 18.0, d - 4 * BT, 1.0, Z(1.0, 1.05, 0.5, 0.5))], chips=[("sh", 0.15, d - 0.1, "sh_sub")]))
S("wizard", 8, TR, lambda d: seg("wizard", [shot(V("wizard"), 109.0, 2 * BT, 1.0), shot(V("wizard"), 134.0, 3 * BT, 3.0), shot(V("wizard"), 156.0, d - 5 * BT, 3.5)], chips=[("mc", 0.15, d - 0.1, "mc_sub")]))
S("mafia", 8, TR, lambda d: seg("mafia", [shot(V("mafia"), 6.8, 2 * BT, 1.0), shot(V("mafia"), 14.0, 2 * BT, 1.0), shot(V("mafia"), 48.9, 2 * BT, 1.0), shot(V("mafia"), 61.0, d - 6 * BT, 1.0)], chips=[("mf", 0.15, d - 0.1, "mf_sub")]))
S("hockey", 8, TR, lambda d: seg("hockey", [shot(V("hockey"), sc("hockey", "goalMe1") - 5 * BT, d, 1.0, Z(1.0, 1.06, 0.5, 0.5))], chips=[("hk", 0.15, d - 0.1, "hk_sub", "left")]))
S("tennis", 8, TR, lambda d: seg("tennis", [shot(V("tennis"), 22.0, d, 1.0, Z(1.0, 1.05, 0.5, 0.45))], chips=[("tt", 0.15, d - 0.1, "tt_sub", "left")]))
# ---- 4. lobby for 8 players with voice (bars 17-19, the quiet part of the music), world chat, club, gifts + the quick chat, the shop
S("lobby", 12, TR, lambda d: seg("lobby", [rec("lobby", "chooser", -0.3, 2 * BT, 1.0), rec("lobby", "created", -0.3, 5 * BT, 3.5), rec("lobby", "talk", 0.0, d - 7 * BT, 1.0, Z(1.0, 1.04, 0.62, 0.45))], chips=[("lobby", 0.15, 3.2), ("voice", 3.45, d - 0.15)]))
S("world", 8, TR, lambda d: seg("world", [rec("world", "open", 0.4, 2 * BT, 1.0, Z(1.0, 1.04)), rec("world", "open", 2.6, 2 * BT, 1.0), rec("world", "reply", -0.1, 2 * BT, 1.0), rec("world", "request", -0.2, d - 6 * BT, 1.0)], chips=[("world", 0.15, 1.8), ("world2", 2.05, d - 0.15)]))
S("club", 8, TR, lambda d: seg("club", [rec("club", "list", 0.2, 2 * BT, 1.0), rec("club", "modal", 0.1, 2 * BT, 2.5), rec("club", "emb2", 0.5, 2 * BT, 3.0), shot(V("club"), 26.0, d - 6 * BT, 2.5)], chips=[("club", 0.15, 1.8), ("club2", 2.05, d - 0.15)]))
S("gift", 8, TR, lambda d: seg("gift", [rec("gift", "panel", 0.1, 2 * BT, 1.0), rec("gift", "fly", -0.1, BT, 1.0), rec("gift", "chatOpen", 0.1, 3 * BT, 1.6), rec("gift", "win", 0.3, d - 6 * BT, 1.0, Z(1.0, 1.06, 0.5, 0.5))], chips=[("gift", 0.1, 1.4), ("chat", 1.55, 2.85)]))
S("shop", 12, TR, lambda d: seg("shop", [rec("shop", "cues", 0.05, 3 * BT, 1.0), rec("shop", "tables", 0.1, 3 * BT, 1.0), rec("shop", "avatars_a", -0.1, 2 * BT, 1.4), rec("shop", "avatars_b", -0.4, BT, 1.0), rec("shop", "frames", 0.1, d - 9 * BT, 1.0)],
                                      chips=[("cues", 0.12, 1.3), ("tbl", 1.55, 2.75), ("avs", 2.98, 4.15), ("frames", 4.4, d - 0.15)]))
# ---- 5. the VIP cue ad (bars 29-32, the second drop): the title card for one bar, four VIP pages cut on every 3rd beat (white flash), "Unlock the legend"
S("vipcard", 4, FW, lambda d: vip_card(d))
VP = [("champion", Z(1.04, 1.14, 0.3, 0.5)), ("kaboom", Z(1.12, 1.03, 0.3, 0.5)), ("aries", Z(1.03, 1.14, 0.3, 0.5)), ("wolf", Z(1.12, 1.03, 0.3, 0.5))]
for i, (nm, zm) in enumerate(VP):
    S(f"vip{i}", 3, FW, (lambda nm, zm, last: lambda d: seg(f"vip_{nm}", [rec("vip", nm, 0.25, d, 1.0, zm)], chips=[("vip_end", 0.2, d - 0.15)] if last else []))(nm, zm, i == len(VP) - 1))
# ---- 6. the end card: the last hit of the music on its first beat, then the long chord
S("end", 4, ("fade", 0.3), lambda d: endcard(d))

SECTIONS = [[0, 1, "intro"], [1, 4, "groove"], [4, 6, "build"], [6, 16, "drop"], [16, 19, "light"], [19, 25, "big"], [25, 28, "build"], [28, 32, "drop"], [32, 33, "end"]]   # bars of the music (build_music2.py)
assert sum(b for _, b, _, _ in SEGS) == 4 * SECTIONS[-1][1], (sum(b for _, b, _, _ in SEGS), SECTIONS[-1][1])
for i, (name, beats, trans, build) in enumerate(SEGS):
    nxt = SEGS[i + 1][2][1] if i + 1 < len(SEGS) else TAIL; d = beats * BT + nxt
    print(f"[{i + 1}/{len(SEGS)}] {name}: {beats} beats + {nxt:.2f} s = {d:.2f} s", flush=True)
    add(build(d), *(trans or TR))
total = render(OUT); base = OUT.rsplit(".", 1)[0]
json.dump({"total": total, "starts": starts()}, open(base + "_times.json", "w")); music_cues(base + "_cues.json", SECTIONS, BPM, TAIL); print(starts())
