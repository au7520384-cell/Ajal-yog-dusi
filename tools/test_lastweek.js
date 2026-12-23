#!/usr/bin/env node
// The small ranking windows ("Last week", the daily shot's best) and the Gambit shop's special avatar:   node tools/test_lastweek.js   (PAGE=<index.html>; SHOT=<dir> saves pictures; about 40 s, no server)
// The owner (Dec 23, two pictures of his phone): "in the ranking the one who took the first place last week fell behind the second" and "the avatar I marked with an arrow looks strange".
// Causes: (1) the rows of these windows held a bare avatar of 36 px in a row 23 px high; one with a frame also keeps room around it, so the row's contents hung below it and the next row covered them;
//         (2) the marked avatar was number 99, the "Special avatar" of the Gambit shop (1000 tokens): a crude face drawn by code, while its card shows a crown on a cushion.
//  1) with EVERY frame of the game: all rows have one height, medal / avatar / name / number stand in the middle of their row and inside it, the painted frame stays inside the row (+ 2 px), the flag does not touch the name
//  2) the same on a small phone, a laptop and a turned phone
//  3) avatar 99 is the picture of its card everywhere (the page's <img>, the canvas of the match), square and not the drawn face; buying the item gives it
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const F = path.resolve(process.env.PAGE || path.join(__dirname, "..", "index.html")), SHOT = process.env.SHOT || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const srv = http.createServer((q, r) => { if (q.url.split("?")[0] === "/") { r.setHeader("content-type", "text/html"); fs.createReadStream(F).pipe(r); } else { r.statusCode = 404; r.end(); } });
srv.listen(0, async () => {
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const b = await chromium.launch(), errs = [], base = "http://localhost:" + srv.address().port;
  const run = async (tag, w, h, dsf, touch) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, isMobile: touch, hasTouch: touch, serviceWorkers: "block" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(tag + ": " + e.message.slice(0, 200)));
    await p.addInitScript(() => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Me", avatar: 303, tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "uz", coins: 1000, cues: ["start"], cue: "start", country: "UZ", countryManual: true, level: 18 })); });
    await p.route(u => !/localhost/.test(String(u)), r => r.abort());
    await p.goto(base + "/", { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 });
    const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await p.waitForTimeout(700);
    await p.evaluate(() => {
      vipShownSession = true; const st = document.createElement("style"); st.textContent = "#toasts,.toast{display:none!important}"; document.head.appendChild(st);
      window.__n = FRAMES.length; const names = ["Rhicky Boy", "LeoB", "mikey08", "Maria", "Ben", "Dzenan Bega", "WWWWWWWWWWWWWWWW"], cc = ["PH", "SI", "MX", "ID", "BA"], old = Net.api;
      const U = FRAMES.map((f, i) => ({ id: "u" + i, name: names[i % 7], avatar: i % 7 === 5 ? 99 : 300 + i % 76, frame: i, country: cc[i % 5], won: 4500 - i * 30, d: 3 + i, level: 1 + i }));
      Net.api = (u, x) => /lastweek/.test(u) ? Promise.resolve({ me: { rank: 1, won: 4500, move: 0, league: 3 }, lastWeek: { week: "2026-12-14", top: U, countries: {} } }) : /dshot\/top/.test(u) ? Promise.resolve({ day: "2026-12-23", total: 128, top: U, me: { n: 1, d: 5, rank: 3 } }) : old.call(Net, u, x);
      window.__painted = async src => { const im = new Image(); im.src = src; await im.decode(); const N = 96, c = document.createElement("canvas"); c.width = c.height = N; const x = c.getContext("2d"); x.drawImage(im, 0, 0, N, N); const d = x.getImageData(0, 0, N, N).data; let a = N, z = -1; for (let i = 3; i < d.length; i += 4) if (d[i] > 90) { const r = (i >> 2) / N | 0; if (r < a) a = r; if (r > z) z = r; } return [a / N, (z + 1) / N]; };
    });
    for (const [win, open] of [["last week", "showLastWeek"], ["daily shot", "dailyShotTop"]]) {
      await p.evaluate(o => { document.getElementById("modal").classList.remove("on"); (0, eval)(o)(); }, open); await p.waitForTimeout(500);
      const r = await p.evaluate(async () => {
        const rot = matchMedia("(orientation:portrait)").matches && document.querySelector("#modal .panel").offsetWidth > 0 && (() => { const x = document.querySelector("#mExtra .lbr").getBoundingClientRect(); return x.height > x.width; })();
        const ax = e => { const r = e.getBoundingClientRect(); return rot ? { a: innerWidth - r.right, n: r.width, l: r.top, r: r.bottom } : { a: r.top, n: r.height, l: r.left, r: r.right }; }, out = { rot, rows: [] };
        const txt = e => { const g = document.createRange(); g.selectNodeContents(e); return ax(g); };
        for (const el of document.querySelectorAll("#mExtra .lbr")) { const R = ax(el), mid = R.a + R.n / 2, av = el.querySelector(".avx"), fr = el.querySelector(".avfr"), off = {};
          for (const [k, e] of [["medal", el.querySelector(".rk")], ["avatar", av], ["name", el.querySelector(".nm")], ["number", el.querySelector(".h")]]) { const q = k === "avatar" ? ax(e) : txt(e); off[k] = [+(q.a + q.n / 2 - mid).toFixed(1), +(q.n - R.n).toFixed(1)]; }
          let over = 0; if (fr) { const q = ax(fr), [a, z] = await __painted(fr.src); over = Math.max(R.a - (q.a + a * q.n), q.a + z * q.n - R.a - R.n); }
          const flag = el.querySelector(".flag"), nm = el.querySelector(".nm b"), fb = flag ? ax(flag).r : (() => { const g = document.createRange(); g.selectNode(nm.previousSibling); return ax(g).r; })();
          const num = ax(el.querySelector(".h")); out.rows.push({ h: +R.n.toFixed(1), off, over: +over.toFixed(1), gap: +(ax(nm).l - fb).toFixed(1), room: +(num.l - ax(nm).r).toFixed(1), right: +(R.r - num.r).toFixed(1) }); }
        return out; });
      const t = `${tag} / ${win}`, bad = f => r.rows.map((x, i) => [i, x]).filter(([, x]) => f(x)).slice(0, 4);
      ok(r.rows.length === await p.evaluate(() => __n), `${t}: one row for every frame of the game (${r.rows.length})`);
      ok(new Set(r.rows.map(x => x.h)).size === 1 || Math.max(...r.rows.map(x => x.h)) - Math.min(...r.rows.map(x => x.h)) < 0.3, `${t}: all rows have one height`, [...new Set(r.rows.map(x => x.h))].slice(0, 6));
      ok(!bad(x => Object.values(x.off).some(([d]) => Math.abs(d) > 2)).length, `${t}: medal, avatar, name and number stand in the middle of their row`, bad(x => Object.values(x.off).some(([d]) => Math.abs(d) > 2)));
      ok(!bad(x => Object.values(x.off).some(([, d]) => d > 0)).length, `${t}: none of them is higher than its row`, bad(x => Object.values(x.off).some(([, d]) => d > 0)));
      ok(!bad(x => x.over > 2).length, `${t}: the painted part of every frame stays in its row (+ 2 px; the most: ${Math.max(...r.rows.map(x => x.over))})`, bad(x => x.over > 2).map(([i, x]) => [i, x.over]));
      ok(!bad(x => x.gap < 2).length, `${t}: the flag does not touch the name`, bad(x => x.gap < 2).map(([i, x]) => [i, x.gap]));
      ok(!bad(x => x.room < 0 || x.right < 0).length, `${t}: the longest name does not run into the number, the number is inside the row`, bad(x => x.room < 0 || x.right < 0));
      if (SHOT) await p.screenshot({ path: path.join(SHOT, `${tag.split(" ")[0]}-${open}.png`) });
    }
    if (tag.startsWith("phone")) {   // 3) the special avatar
      const a = await p.evaluate(async () => {
        const load = async s => { const im = new Image(); im.src = s; await im.decode(); return im; }, sig = d => { const c = document.createElement("canvas"); c.width = c.height = 24; const x = c.getContext("2d"); x.drawImage(d, 0, 0, 24, 24); return [...x.getImageData(0, 0, 24, 24).data]; }, diff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
        const im = await load(avatarURL(99)), card = await load(GS_ART.avatar), c = document.createElement("canvas"); c.width = c.height = 108; c.getContext("2d").drawImage(card, -46, 0);   /* (the crown on the card: the square 46..154 x 0..108 of 200 x 133) */
        const cv = avatarCanvas(99); await new Promise(r => setTimeout(r, 300)); const tmp = document.createElement("div"); tmp.innerHTML = avHTML(99, 104, 40);
        profile.tokens = 5000; profile.avs = []; profile.avatar = 303; profile.gbought = {}; const ev = document.createElement("div"); if (!document.getElementById("evBody")) { ev.id = "evBody"; document.body.appendChild(ev); } gambitShop(); document.querySelector('[data-gi="avatar"]').click();
        return { sq: im.naturalWidth === im.naturalHeight, w: im.naturalWidth, card: diff(sig(im), sig(c)), canvas: diff(sig(cv), sig(im)), inRow: tmp.querySelector("img").src === avatarURL(99), wrap: avatarURL(199) === avatarURL(99), other: avatarURL(98) !== avatarURL(99), got: profile.avatar, avs: profile.avs, tokens: profile.tokens }; });
      ok(a.sq && a.w >= 256 && a.card < 25, "avatar 99 is the crown of its card, not a drawn face (that one differs by 63)", a);
      ok(a.canvas < 12 && a.inRow && a.wrap && a.other, "the match's canvas and the lists draw the same picture; the other avatars are untouched", a);
      ok(a.got === 99 && a.avs.includes(99) && a.tokens === 4000, "the Gambit shop's \"Special avatar\" costs 1000 tokens and gives avatar 99", a);
    }
    await ctx.close();
  };
  try { const J = [["phone 911x411", 911, 411, 2.6, true], ["small 667x375", 667, 375, 2, true], ["laptop 1280x720", 1280, 720, 1, false], ["turned 412x764", 412, 764, 2, true]]; for (let i = 0; i < 4; i += 2) await Promise.all(J.slice(i, i + 2).map(j => run(...j))); }
  catch (e) { fail++; console.log("CRASH", e.message.slice(0, 600)); }
  ok(!errs.length, "no script errors", errs.slice(0, 4));
  console.log(`test_lastweek: ${pass} passed, ${fail} failed`); await b.close(); srv.close(); process.exit(fail ? 1 : 0);
});
