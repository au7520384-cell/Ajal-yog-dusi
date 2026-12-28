"""the upright film of the Yandex Games draft («Вертикальное видео геймплея», 9:16):  python3 -I tools/make_yandex_vertical.py <frames dir> <out.mp4>
The frames are real play in the built package:  TABLE=1 DSF=2 node tools/make_yandex_play.js <package dir> <frames dir> video ru bil:dub:start pots:par:start pots:tok:start bil:lon:start
The table (1070 x 614 of the page's 1280 x 720) has almost the shape of 16:9: it is cut out whole and stood on its end, so it fills the upright picture. No black bars (requirement 5.9), no frame (8.3.3), no words, no sound."""
import os, subprocess, sys
from PIL import Image
V, OUT = sys.argv[1:3]; FPS = 30
CUT = [("bil_dub_start", 22, 110), ("pots_par_start", 0, None), ("bil_lon_start", 22, 110), ("pots_tok_start", 0, None)]   # (first and last frame of each film; None: to its end)
BOX = (97, 84, 1217, 714)   # the table and a little of the floor, 1120 x 630
names = os.listdir(V); fr = []
for n, a, b in CUT:
    last = max(int(f[len(n) + 1:-4]) for f in names if f.startswith(n + "_") and f.endswith(".jpg"))
    fr += [os.path.join(V, f"{n}_{i:04d}.jpg") for i in range(a, (last if b is None else min(b, last)) + 1)]
assert len(fr) <= 28 * FPS, f"{len(fr) / FPS:.1f} s: the console takes 28 s at most"
p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "1080x1920", "-framerate", str(FPS), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
                      "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-movflags", "+faststart", OUT], stdin=subprocess.PIPE)
for f in fr:
    im = Image.open(f).convert("RGB"); k = im.width / 1280
    im = im.crop(tuple(round(v * k) for v in BOX)).transpose(Image.ROTATE_90).resize((1080, 1920), Image.LANCZOS)   # (the left end of the table, where the cue ball starts, comes to the bottom)
    p.stdin.write(im.tobytes())
p.stdin.close(); assert p.wait() == 0; print(len(fr), "frames,", round(len(fr) / FPS, 1), "s")
