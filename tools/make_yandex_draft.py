"""puts the chosen pictures and films of tools/make_yandex_play.js into store/yandex/:  python3 -I tools/make_yandex_draft.py <desktop dir> <mobile dir> <frames dir> [en | tr]
The draft of each language has its own pictures, for the words on the screens are the game's (Russian: store/yandex/, English and Turkish: store/yandex/en/ and tr/). The icon, the cover and the upright film hold no words but the name: one for all.
The screenshots become exactly 1920 x 1080 (a phone's page gives 1079 lines); the films are cut one after the other: gameplay.mp4, H.264, 30 a second, no sound, 28 s at most."""
import os, subprocess, sys
from PIL import Image
R = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "store", "yandex", *sys.argv[4:5]); D, M, V = sys.argv[1:4]; os.makedirs(R, exist_ok=True)
PICK = {   # chosen by eye: every run plays other games
    "ru": (["bil_dub_start_1_aim", "bil_lon_start_2_aim", "shashka_3", "hockey_2", "ludo_0"], ["bil_tok_start_2_aim", "nine_par_start_2_aim", "shashka_3", "hockey_5"]),
    "en": (["bil_dub_start_2_aim", "bil_lon_start_3_aim", "shashka_4", "hockey_6", "ludo_1"], ["bil_tok_start_2_aim", "nine_par_start_1_aim", "shashka_3", "hockey_4"]),
    "tr": (["bil_dub_start_1_aim", "bil_lon_start_1_aim", "shashka_4", "hockey_5", "ludo_1"], ["bil_tok_start_2_aim", "nine_par_start_1_aim", "shashka_4", "hockey_6"])}
LANG = (sys.argv[4:5] or ["ru"])[0]
for name, d, l in (("desktop", D, PICK[LANG][0]), ("mobile", M, PICK[LANG][1])):
    for i, f in enumerate(l, 1):
        im = Image.open(os.path.join(d, f + ".jpg")).convert("RGB"); im = im if im.size == (1920, 1080) else im.resize((1920, 1080), Image.LANCZOS)
        im.save(os.path.join(R, f"{name}_{i}.jpg"), quality=90, optimize=True)
CUT = [("bil_dub_start", 22, 110), ("pots_par_start", 8, 92 if LANG == "tr" else 164), ("nine_par_start", 8, 87), ("hockey", 56 if LANG == "en" else 48, 150), ("shashka", 0, 137), ("ludo", 0, 120)]   # (first and last frame of each film)
fr = [f for n, a, b in CUT for f in (os.path.join(V, f"{n}_{i:04d}.jpg") for i in range(a, b + 1)) if os.path.exists(f)]; assert 20 * 30 <= len(fr) <= 28 * 30, len(fr)   # (every filming is another game: a film may be shorter)
p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-", "-vf", "scale=1920:1080:in_range=pc:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-movflags", "+faststart", os.path.join(R, "gameplay.mp4")], stdin=subprocess.PIPE)
for f in fr: p.stdin.write(open(f, "rb").read())
p.stdin.close(); assert p.wait() == 0; print(len(fr), "frames,", round(len(fr) / 30, 1), "s")
