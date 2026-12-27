// Shared by tools/make_y8_media.js (Y8's Media tab: screenshots, gameplay video): opens the built Y8 package in Chromium and plays real shots in it.
const { chromium } = require("playwright"), path = require("path"), fs = require("fs");
const ROOT = path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
const PAGE = () => {   // (runs in the page) a player's eye: tries shots with the game's own physics on a copy of the table and picks a clean pot
  const cloneShot = (ang, power) => {
    const G = game, cd = cueDef(stickOf(G, curP())), balls = G.balls.map(b => ({ ...b, p: b.p.slice(), q: b.q.slice() })), cue = balls[0];
    const sp = G.isBreak ? Math.max(0.6, breakMS(cd, power, false) / MS_PER_U) : Math.max(0.6, power * cueMax(cd));
    cue.vx = Math.cos(ang) * sp; cue.vy = Math.sin(ang) * sp; cue.z = cue.vz = 0; applyStrike(cue, 0, 0, cueSpin(cd), 0);
    const g = { balls, pockets: G.pockets, demo: true, shot: { firstHit: null, potted: [], rails: 0 }, sinking: [], tray: [], flashes: [], sparks: [], type: G.type }; let f = 0;
    for (; f < 900; f++) { physicsFrame(g); if (!anyMoving(balls)) break; }
    return { s: g.shot, balls, f };
  };
  window.MD = {
    sim: cloneShot,
    brk(n = 40) { let best = null; for (let i = 0; i < n; i++) { const a = game.angle + (i % 9 - 4) * 0.0035, p = 1 - (i / 9 | 0) * 0.03, r = cloneShot(a, p); if (r.s.potted.includes(0) || r.s.potted.includes(8)) continue; const sc = r.s.potted.length * 100 - r.f * 0.1; if (r.s.potted.length && (!best || sc > best.sc)) best = { ang: a, power: p, sc, pot: r.s.potted, f: r.f }; } return best; },
    pot() {
      const G = game, cue = G.balls[0], grp = G.groups[G.cur], c = [], nine = G.rule === "nine";
      const on = G.balls.filter(b => !b.out && b.n !== 0), low = Math.min(...on.map(b => +b.n)), own = on.filter(b => nine ? b.n === low : grp ? groupOf(b.n) === grp : b.n !== 8), tg = own.length ? own : on.filter(b => b.n === 8);
      for (const b of tg) for (const pk of POCKETS) { const dx = pk.x - b.x, dy = pk.y - b.y, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d, gx = b.x - ux * 2 * R, gy = b.y - uy * 2 * R, cx = gx - cue.x, cy = gy - cue.y, dc = Math.hypot(cx, cy), dot = (cx * ux + cy * uy) / (dc || 1); if (dot > 0.35) c.push({ a: Math.atan2(cy, cx), k: dc + d - dot * 500 }); }
      c.sort((x, y) => x.k - y.k); let best = null;
      for (const q of c.slice(0, 9)) for (const p of [0.34, 0.5, 0.68]) for (const da of [0, 0.004, -0.004]) {
        const r = cloneShot(q.a + da, p), pt = r.s.potted; if (!pt.length || pt.includes(0) || (pt.includes(8) && own.length)) continue;
        const good = pt.filter(n => nine || !grp || groupOf(n) === grp); if (!good.length || (nine ? r.s.firstHit !== low : own.length ? grp && groupOf(r.s.firstHit) !== grp : r.s.firstHit !== 8)) continue;
        const sc = good.length * 160 + Math.min(150, leaveBest(r.balls, grp || groupOf(good[0])) * 0.8) - r.f * 0.35 + p * 60; if (!best || sc > best.sc) best = { ang: q.a + da, power: p, sc, pot: pt, f: r.f };
      }
      return best;
    },
  };
};
const BASE = "https://item-cdn.y8.com/game/";   // (the package's files are handed out under Y8's own address: only there the page is the one Y8's players see)
const MIME = { ".html": "text/html", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".wav": "audio/wav", ".mp4": "video/mp4", ".svg": "image/svg+xml", ".js": "text/javascript" };
const STUB = eval("`" + fs.readFileSync(path.join(ROOT, "tools", "test_y8_build.js"), "utf8").match(/const STUB = `([\s\S]*?)`;\n/)[1] + "`");
async function open(b, dir, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: o.h || 720 }, deviceScaleFactor: o.dsf || 1, locale: "en-US" }), p = await ctx.newPage(); p.on("pageerror", e => console.log("PAGEERROR", e.message.slice(0, 160)));
  if (o.clock) await p.clock.install();
  await p.addInitScript(pr => { try { localStorage.setItem("billiard8v2", JSON.stringify(pr)); } catch (e) {} }, { name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en", cash: 640, coins: 9e6, level: 24, xp: 300, wins: 90, avatar: 402, avs: [402], frame: 0, country: "US", adfree: true, ...(o.profile || {}) });
  await p.route(u => /\/\/cdn\.y8\.com/.test(String(u)), r => r.fulfill({ contentType: "text/javascript", body: STUB })); await p.route(u => !String(u).startsWith(BASE) && !/cdn\.y8\.com\/api/.test(String(u)) && !/^(data|blob):/.test(String(u)) && !/\/\/cdn\.y8\.com/.test(String(u)), r => r.abort());
  await p.route(u => String(u).startsWith(BASE), r => { const f = path.join(dir, decodeURIComponent(new URL(r.request().url()).pathname).replace(/^\/game\//, "").replace(/(^|\/)$/, "$1index.html")); return f.startsWith(dir) && fs.existsSync(f) ? r.fulfill({ status: 200, contentType: MIME[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: "" }); });
  await p.goto(BASE + "index.html", { waitUntil: "commit" });
  for (let i = 0; i < 400 && !(await p.evaluate(() => typeof profile !== "undefined" && !document.getElementById("boot")).catch(() => false)); i++) await sleep(100);
  await p.addStyleTag({ content: "#toasts,#toast,.toast{display:none!important}" }); await p.evaluate(PAGE); return { ctx, p };
}
module.exports = { chromium, ROOT, sleep, open, PAGE };
