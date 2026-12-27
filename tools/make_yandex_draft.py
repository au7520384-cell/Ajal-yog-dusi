"""puts the chosen pictures and films of tools/make_yandex_play.js into store/yandex/:  python3 -I tools/make_yandex_draft.py <desktop dir> <mobile dir> <frames dir>
The screenshots become exactly 1920 x 1080 (a phone's page gives 1079 lines); the films are cut one after the other: gameplay.mp4, H.264, 30 a second, no sound, 28 s at most."""
import os, subprocess, sys
from PIL import Image
R = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "store", "yandex"); D, M, V = sys.argv[1:4]
for name, d, l in (("desktop", D, ["bil_dub_start_1_aim", "bil_lon_start_2_aim", "shashka_3", "hockey_2", "ludo_0"]), ("mobile", M, ["bil_tok_start_2_aim", "nine_par_start_2_aim", "shashka_3", "hockey_5"])):
    for i, f in enumerate(l, 1):
        im = Image.open(os.path.join(d, f + ".jpg")).convert("RGB"); im = im if im.size == (1920, 1080) else im.resize((1920, 1080), Image.LANCZOS)
        im.save(os.path.join(R, f"{name}_{i}.jpg"), quality=90, optimize=True)
CUT = [("bil_dub_start", 22, 110), ("pots_par_start", 8, 164), ("nine_par_start", 8, 87), ("hockey", 48, 150), ("shashka", 0, 137), ("ludo", 0, 120)]   # (first and last frame of each film)
fr = [os.path.join(V, f"{n}_{i:04d}.jpg") for n, a, b in CUT for i in range(a, b + 1)]; assert len(fr) <= 28 * 30 and all(map(os.path.exists, fr))
p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-", "-vf", "scale=1920:1080:in_range=pc:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-movflags", "+faststart", os.path.join(R, "gameplay.mp4")], stdin=subprocess.PIPE)
for f in fr: p.stdin.write(open(f, "rb").read())
p.stdin.close(); assert p.wait() == 0; print(len(fr), "frames,", round(len(fr) / 30, 1), "s")
