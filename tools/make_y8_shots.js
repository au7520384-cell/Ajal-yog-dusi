// Raw 2560x1440 pictures of real play for Y8's Media tab (tools/y8_media_pack.py cuts them to Y8's exact sizes):  node tools/make_y8_shots.js <dir of the built Y8 package> <out dir> <scene> ...
// scenes: "bil:<table>:<cue>[:nine]" (a break, then aimed shots and pots), hockey, ludo, chess, shashka
const L = require("./y8_media_lib.js"), fs = require("fs"), path = require("path");
const [dir, out, ...SC] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true }); const b = await L.chromium.launch();
  for (const sc of SC) {
    const [kind, table, cue, nine] = sc.split(":"), bil = kind === "bil", { p, ctx } = await L.open(b, path.resolve(dir), { w: 1280, h: 720, dsf: 2, clock: bil }), E = (f, a) => p.evaluate(f, a);
    const shot = async n => { await p.screenshot({ path: path.join(out, n + ".png") }); console.log(n); };
    await L.sleep(1200);
    if (bil) {
      await p.clock.pauseAt(await E(() => Date.now() + 50)); const run = ms => p.clock.runFor(ms), id = (nine ? "nine_" : "") + table;
      await E(() => { const r = render; window.__draw = 0; render = () => { if (window.__draw) r(); }; }); let br = null;
      for (let t = 0; t < 14 && !br; t++) {
        await E(([t, c, n]) => { document.getElementById("modal").classList.remove("on"); const k = CITIES.findIndex(x => x.id === t); profile.tableSkin = k >= 0 ? "" : t; profile.cue = c; profile.cues = [c]; tableCache = null; startMatch("ai", CITIES[k >= 0 ? k : 11], null, null, 1, n ? "nine" : undefined); }, [table, cue, nine]);
        for (let i = 0; i < 60 && !(await E(() => canControl())); i++) await run(200);
        if (await E(() => canControl() && game.isBreak)) br = await E(() => MD.brk(27));
      }
      if (!br) { console.log(sc, "no break"); await ctx.close(); continue; }
      await run(3500); const draw = async v => { await E(v => { window.__draw = v; }, v); if (v) await run(200); };
      const strike = async (s, name, at) => {   // the aimed cue, then pictures at the given moments after the strike
        await draw(1); if (name === "0") await run(4500); await E(s => { game.angle = s.ang; input.power = s.power * 0.7; }, s); await run(400); await shot(`${id}_${name}_aim`);
        await E(pw => { input.power = 0; requestShot(pw); }, s.power); let t = 0; for (const ms of at) { await run(ms - t); t = ms; await shot(`${id}_${name}_${ms}`); }
        await draw(0); for (let i = 0; i < 80; i++) { await run(200); if (await E(() => !game || game.over || (!game.moving && !game.strike && (canControl() || curP().isAI)))) break; }
      };
      await strike(br, "0", [180, 330, 600]);
      for (let k = 1; k <= 3; k++) { if (!(await E(() => canControl()))) break; const s = await E(() => MD.pot()); if (!s) break; await run(1500); await strike(s, String(k), [250, 700]); }
    } else if (kind === "hockey") {
      await E(() => { hkOpen({ mode: "bot", lv: "mid", to: 7 });
        window.__hkAI = setInterval(() => { if (!HK.on) return; const pk = HK.pk, m = HK.ml[0]; let tx, tz, dx = 100 - pk.x, dz = -pk.z * 0.6; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;   // my mallet gets behind the puck and drives through it
          if (pk.x < 22) { const s = (m.x - pk.x) * dx + (m.z - pk.z) * dz, off = Math.abs((m.x - pk.x) * -dz + (m.z - pk.z) * dx); if (s < -9 && s > -40 && off < 10) { tx = pk.x + dx * 45; tz = pk.z + dz * 45; } else { tx = pk.x - dx * 19; tz = pk.z - dz * 19; } } else { tx = -62; tz = pk.z * 0.4; } m.tx = tx; m.tz = tz; }, 20); });
      await L.sleep(3000); for (let i = 0; i < 9; i++) { await L.sleep(700); await shot("hockey_" + i); }
    } else if (kind === "ludo") { await E(() => { ldGo({ mode: "bot", n: 4, gm: "classic" }); LDU.G.tok = [[8, 21, -1, 54], [3, 30, -1, -1], [14, 40, 6, -1], [25, 47, -1, -1]]; LDU.disp = null; });   // (a game already under way)
      for (let i = 0; i < 3; i++) { await L.sleep(2500); await shot("ludo_" + i); await E(() => document.getElementById("ldDice").click()); }
    } else if (kind === "shashka") { await E(() => shStartBot("easy")); await L.sleep(4000); await shot("shashka_0"); }
    else if (kind === "chess") { await E(() => wzOpen({ mode: "bot", lv: "easy", my: 1, pl: [shPlayerMe(), shBotPlayer("easy")] })); await p.waitForFunction(() => WZ.ready, null, { timeout: 90000 }); await L.sleep(12000);
      const f = () => p.frames().find(x => /wizard-chess/.test(x.url())); for (let i = 0; i < 3; i++) { await shot("chess_" + i); await L.sleep(6000); } }
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error("FAILED", e.message); process.exit(1); });
