// The Yandex Games draft's screenshots and gameplay video, all from real play in the built Yandex package:
//   node tools/make_yandex_play.js <package dir> <out dir> shots <lang> <desktop|mobile> [scene ...]      1920 x 1080 JPEG
//   node tools/make_yandex_play.js <package dir> <out dir> video <lang> <scene>                           numbered frames, 30 a second (the page's clock is moved by hand, so the film is smooth on any computer)
//   TABLE=1 DSF=2 node tools/make_yandex_play.js ... video ...   the frames of the upright film (tools/make_yandex_vertical.py): 2560 x 1440, the table without the bars and keys around it
// scenes: bil:<city>:<cue> (the film: the break alone) , pots:<city>:<cue> (the film: two pots) , nine:<city>:<cue> , shashka , chess , hockey , ludo
const { chromium, ROOT, sleep, PAGE } = require("./y8_media_lib.js"), http = require("http"), fs = require("fs"), path = require("path");
const [dir0, out, what, LANG, ...rest] = process.argv.slice(2), dir = path.resolve(dir0), MOBILE = what === "shots" && rest.shift() === "mobile", FPS = 30;
const MIME = { ".html": "text/html; charset=utf-8", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".svg": "image/svg+xml", ".js": "text/javascript", ".woff2": "font/woff2" };
const NAME = ["Alex", "🤖 Max"];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const mock = fs.readFileSync(path.join(ROOT, "tools/yandex/mock_sdk.js")), srv = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split("?")[0]), f = path.join(dir, u.replace(/\/$/, "/index.html")); if (u === "/sdk.js") { s.writeHead(200, { "Content-Type": "text/javascript" }); return s.end(mock); }
    if (!f.startsWith(dir) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(s); });
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch();
  for (const sc of rest) {
    const [kind, city, cue] = sc.split(":"), vid = what === "video", v = MOBILE ? [854, 480.375, 2.24825] : [1280, 720, +process.env.DSF || 1.5];
    const ctx = await b.newContext({ viewport: { width: v[0], height: Math.round(v[1]) }, deviceScaleFactor: v[2], hasTouch: MOBILE, locale: "en-US" }), p = await ctx.newPage(); p.on("pageerror", e => console.log("PAGEERROR", e.message.slice(0, 200)));
    await p.clock.install();
    await p.addInitScript(d => { if (!localStorage.getItem("royalbilliard8")) localStorage.setItem("royalbilliard8", JSON.stringify({ t: Date.now(), d: { billiard8v2: d } })); },
      JSON.stringify({ name: NAME[0], tutDone: true, games: 60, wins: 41, genderAsked: true, gender: "m", level: 24, xp: 300, coins: 1250000, cash: 85, gems: 2400, tp: 9000, avatar: 0, cue: cue || "start", cues: ["start", cue || "start"], lastClaim: new Date().toISOString().slice(0, 10) }));
    await p.goto(`http://localhost:${srv.address().port}/?mlang=${LANG}`, { waitUntil: "commit" }); await p.waitForFunction(() => window.__bootGone, null, { timeout: 60000 });
    await p.addStyleTag({ content: "#toasts,#toast,.toast{display:none!important}" }); await p.evaluate(PAGE); await sleep(900);
    const E = (f, a) => p.evaluate(f, a), id = sc.replace(/:/g, "_"), pic = async n => { const f = path.join(out, `${n}.jpg`); await p.screenshot({ path: f, type: "jpeg", quality: vid ? 92 : 93 }); };
    const clean = () => p.evaluate(([dt]) => {   // no words over the table (the pictures serve every language); in the film the page's own animations go by the film's clock too
      if (typeof game !== "undefined" && game && !game.__q) { for (const k of ["venue", "banner", "pill"]) Object.defineProperty(game, k, { get: () => null, set() {}, configurable: true }); game.__q = 1; }
      if (dt) for (const a of document.getAnimations()) { try { if (a.__c === undefined) { a.__c = 0; a.pause(); } a.__c += dt; const e = a.effect.getComputedTiming().endTime; if (a.__c >= e) a.finish(); else a.currentTime = a.__c; } catch (x) {} }
    }, [vid ? 1000 / FPS : 0]);
    let fr = 0; const run = ms => p.clock.runFor(ms), film = async ms => { if (!vid) return run(ms); for (let t = 0; t < ms; t += 1000 / FPS) { await run(1000 / FPS); await clean(); await pic(`${id}_${String(fr++).padStart(4, "0")}`); } }, shot = async n => { if (!vid) { await clean(); await run(20); await pic(`${id}_${n}`); } };
    await E(() => document.getElementById("modal").classList.remove("on")); await p.clock.pauseAt(await E(() => Date.now() + 1500));
    if (kind === "bil" || kind === "nine" || kind === "pots") {
      await E(() => { const r = render; window.__draw = 0; render = () => { if (window.__draw) r(); }; }); const draw = v => E(v => { window.__draw = v; }, v); let br = null;   // (the table is drawn only while a picture is taken: the rest is computed at once)
      if (process.env.TABLE) await E(() => { drawHUD = drawControls = drawTray = drawPill = drawBanner = () => {}; });
      const film0 = vid && kind === "bil";   // (the film "bil" is the break alone; the pictures, the film "pots" (two of them) and the 9-ball film start after it, from a table where a clean pot is there)
      const start = async () => { br = null; for (let t = 0; t < 14 && !br; t++) {
        await E(([k, n, name]) => { window.yxPaid = true; startMatch("ai", CITIES.find(c => c.id === k), { ...botPlayer(1, 21), name, avatar: 3, frame: 0 }, null, 1, n ? "nine" : undefined); }, [city, kind === "nine", NAME[1]]);
        for (let i = 0; i < 40 && !(await E(() => canControl())); i++) await run(200);
        if (await E(() => canControl() && game.isBreak)) br = await E(() => MD.brk(27)); } return br; };
      const rest1 = async () => { for (let i = 0; i < 80; i++) { await run(200); if (await E(() => !game || game.over || (!game.moving && !game.strike && (canControl() || curP().isAI)))) break; } return E(() => canControl() && !game.over ? MD.pot() : null); };
      let ok = false; for (let t = 0; t < 9 && !ok; t++) { if (!(await start())) break; if (film0) { ok = true; break; } await E(q => { requestShot(q); }, br.power); ok = !!(await rest1()); }
      if (!ok) { console.log(sc, "no good table"); await ctx.close(); continue; }
      if (film0) await run(3500); else await run(1500);
      const strike = async (s, name, after) => { await clean(); await draw(1);   // the cue looks for the line, is pulled back, strikes; the balls run
        const a0 = await E(() => game.angle), n = vid ? 21 : 1;
        for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); await E(a => { game.angle = a; }, a0 + Math.atan2(Math.sin(s.ang - a0), Math.cos(s.ang - a0)) * e); await film(1000 / FPS); }
        for (let i = 1; i <= (vid ? 15 : 1); i++) { await E(a => { input.power = a; }, s.power * i / (vid ? 15 : 1) * (vid ? 1 : 0.7)); await film(1000 / FPS); }
        await run(vid ? 0 : 300); await shot(name + "_aim"); await E(q => { input.power = 0; requestShot(q); }, s.power);
        if (vid && after > 0) await film(after); else if (vid) { const n0 = await E(() => game.balls.filter(b => b.out).length); let t = 0, end = 4500; while (t < end) { await film(100); t += 100; if (end === 4500 && await E(n => game.balls.filter(b => b.out).length > n, n0)) end = t + 900; } }   // (a pot: until the ball is down and a moment more)
        else for (const ms of [260, 520]) { await run(260); await shot(`${name}_${ms}`); }
        await draw(0);
        for (let i = 0; i < 80; i++) { await run(200); if (await E(() => !game || game.over || (!game.moving && !game.strike && (canControl() || curP().isAI)))) break; }
      };
      if (film0) await strike(br, "0", 2500);
      for (let k = 1; k <= (vid ? (kind === "nine" ? 1 : kind === "pots" ? 2 : 0) : 3); k++) { if (!(await E(() => canControl() && !game.over))) { console.log(sc, k, 'not my turn', await E(() => [game.cur, game.over, !!game.moving, !!game.strike, curP().isAI].join())); break; } const s = await E(() => MD.pot()); if (!s) { console.log(sc, k, 'nothing to pot'); break; } await run(1200); await strike(s, String(k), 0); }
    } else if (kind === "hockey") {
      await E(() => { hkOpen({ mode: "bot", lv: "mid", to: 7 });
        window.__ai = setInterval(() => { if (!HK.on) return; const pk = HK.pk, m = HK.ml[0]; let tx, tz, dx = 100 - pk.x, dz = -pk.z * 0.6; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;   // my mallet gets behind the puck and drives through it
          if (pk.x < 22) { const s = (m.x - pk.x) * dx + (m.z - pk.z) * dz, off = Math.abs((m.x - pk.x) * -dz + (m.z - pk.z) * dx); if (s < -9 && s > -40 && off < 10) { tx = pk.x + dx * 45; tz = pk.z + dz * 45; } else { tx = pk.x - dx * 19; tz = pk.z - dz * 19; } } else { tx = -72; tz = pk.z * 0.5; }
          m.tx = tx; m.tz = tz; }, 20); });
      await run(3600); if (vid) await film(5000); else for (let i = 0; i < 7; i++) { await run(620); await shot(i); }
    } else if (kind === "ludo") {
      await E(() => { ldGo({ mode: "bot", n: 4, gm: "classic" }); LDU.G.tok = [[8, 21, -1, 54], [3, 30, -1, -1], [14, 40, 6, -1], [25, 47, -1, -1]]; LDU.disp = null; });   // (a game already under way)
      await run(2500); for (let i = 0; i < (vid ? 1 : 3); i++) { await E(() => { const d = document.getElementById("ldDice"); d && d.click(); }); if (vid) { await film(1500); await E(() => { const t = document.querySelector(".ld-tok.can,.ld-can"); t && t.click(); }); await film(2500); } else { await run(1700); await shot(i); await run(1500); } }
    } else {
      await E(k => k === "shashka" ? shStartBot("mid") : mcStartBot("mid"), kind); await run(2500);
      for (let i = 0; i < (vid ? 3 : 5); i++) {   // my move is the bot's own choice for my side
        const ok = await E(k => { const U = k === "shashka" ? SHU : MCU; return !!U.on; }, kind); if (!ok) break;
        for (let j = 0; j < 40 && !(await E(k => { const U = k === "shashka" ? SHU : MCU; return !U.busy && (k === "shashka" ? U.G.side : U.G.P.side) === U.my; }, kind)); j++) { if (vid) await film(200); else await run(200); }
        const mv = await E(k => { const U = k === "shashka" ? SHU : MCU, m = k === "shashka" ? shBot(U.G, "hard") : mcBot(U.G, "hard"); if (!m) return null; if (k === "shashka") shMove(m, true); else mcMove(m, true); return 1; }, kind); if (mv === null) break; if (vid) await film(1500); else await run(2600); if (i > 1) await shot(i);
      }
    }
    console.log(sc, vid ? fr + " frames" : "ok"); await ctx.close();
  }
  await b.close(); srv.close();
})().catch(e => { console.error("FAILED", e.message); process.exit(1); });
