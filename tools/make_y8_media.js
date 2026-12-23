// The gameplay video for Y8's Media tab: one take of a real match, from the first second (no menus, logos or cuts), 1920x1080.
//   node tools/make_y8_media.js <dir of the built Y8 package> <out.mp4> [table] [cue] [fps]      (about 3 minutes; TABLE = a city or a table skin)
// The page's clock is stepped by hand, one picture per step, so the film is smooth however slow the computer is: every frame is the game's own picture.
const L = require("./y8_media_lib.js"), fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const [dir, out, table = "dub", cue = "an_0", FPS = "60"] = process.argv.slice(2), fps = +FPS, dt = 1000 / fps, SECS = +(process.env.SECS || 21);
const [W, H] = (process.env.SIZE || "1280x720").split("x").map(Number), DSF = +(process.env.DSF || 1.5);   // SIZE=960x720 DSF=1: Y8's optional 4:3 clip (its own crop of the 16:9 film cuts the pockets off)
(async () => {
  const b = await L.chromium.launch(), { p, ctx } = await L.open(b, path.resolve(dir), { w: W, h: H, dsf: DSF, clock: true }), E = (f, a) => p.evaluate(f, a);
  const tmp = out.replace(/\.mp4$/, "_frames"); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  await L.sleep(1500); await p.clock.pauseAt(await E(() => Date.now() + 50)); const run = ms => p.clock.runFor(ms);
  await E(() => { const r = render; window.__draw = 0; render = () => { if (window.__draw) r(); }; });   // (nothing is drawn while nothing is filmed)
  let br = null, tries = 0;
  for (; tries < 12 && !br; tries++) {   // a rack whose break pots a ball: the player keeps the table
    await E(([t, c]) => { document.getElementById("modal").classList.remove("on"); const k = CITIES.findIndex(x => x.id === t); profile.tableSkin = k >= 0 ? "" : t; profile.cue = c; profile.cues = [c]; tableCache = null; startMatch("ai", CITIES[k >= 0 ? k : 5], null, null, 1); }, [table, cue]);
    for (let i = 0; i < 60 && !(await E(() => canControl())); i++) await run(200);
    if (!(await E(() => canControl() && !game.balls[0].out && game.isBreak))) continue;   // (the bot breaks)
    br = await E(() => MD.brk());
  }
  if (!br) throw new Error("no break that pots a ball"); console.log("break", tries, JSON.stringify(br)); await E(() => { window.__draw = 1; }); await run(5000);   // (the city's title and the first hints are over: the film starts with the play)
  await E(() => { const d = document.documentElement.style; d.cursor = "none"; });
  const cdp = await ctx.newCDPSession(p); let n = 0, wr = [];
  const snap = async () => { const r = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 95 }), f = path.join(tmp, String(n++).padStart(5, "0") + ".jpg"); wr.push(fs.promises.writeFile(f, Buffer.from(r.data, "base64"))); };
  let acc = 0; const step = async () => { acc += dt; const ms = Math.round(acc); acc -= ms; await run(ms); await snap(); };
  const ease = k => k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);
  const play = async s => {   // turn the cue, a short look, pull, strike, watch
    const a0 = await E(() => game.angle), d = Math.atan2(Math.sin(s.ang - a0), Math.cos(s.ang - a0)), N = Math.round(fps * Math.min(1, 0.35 + Math.abs(d) * 0.35));
    for (let i = 1; i <= N; i++) { await E(a => { game.angle = a; }, a0 + d * ease(i / N)); await step(); }
    for (let i = 0; i < fps * 0.12; i++) await step();
    const M = Math.round(fps * 0.5); for (let i = 1; i <= M; i++) { await E(v => { input.power = v; }, s.power * ease(i / M)); await step(); }
    await E(pw => { input.power = 0; requestShot(pw); }, s.power);
    for (let i = 0; i < fps * 10; i++) { await step(); if (i > fps * 0.5 && await E(() => canControl() || (!game.moving && !game.strike && curP().isAI))) break; }
  };
  const t0 = Date.now(); await play({ ang: br.ang, power: br.power }); const log = [];
  while (n < SECS * fps) { const st = await E(() => ({ c: canControl(), hand: !!game.ballInHand, over: !!game.over })); if (st.over) break; if (!st.c) { await step(); continue; }
    const s = await E(() => MD.pot()); if (!s) { console.log("no pot from here"); break; } log.push(s.pot.join("+") + "@" + (n / fps).toFixed(1)); await play(s); }
  for (let i = 0; i < fps * 0.4; i++) await step();
  await Promise.all(wr); console.log("frames", n, "seconds", (n / fps).toFixed(1), "shots", log.join(" "), "took", Math.round((Date.now() - t0) / 1000), "s"); await b.close();
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", path.join(tmp, "%05d.jpg"), "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], { encoding: "utf8" });
  if (r.status) throw new Error(r.stderr); console.log(out, (fs.statSync(out).size / 1e6).toFixed(1), "MB");
})().catch(e => { console.error("FAILED", e.message); process.exit(1); });
