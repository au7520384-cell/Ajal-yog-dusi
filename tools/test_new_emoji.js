// The signs of 2018 and later (the coin 🪙 ...) where the system has none: Windows 10, phones with Android 10 or older (the owner, Dec 28: an empty box in place of the coin on Y8 and Playgama).
//   node tools/test_new_emoji.js [folder of a built page, default web]      about 40 s
// 1. index.html: every such sign stands in EMO_NEW and has a picture.   2. A system without them (its box is imitated on the canvas the page asks): every one is a picture, in texts, on a city's key and on a canvas.
// 3. A system that has them all: nothing is replaced.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const root = path.resolve(__dirname, ".."), dir = path.resolve(process.argv[2] || path.join(root, "web")), sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, bad = 0; const t = (n, v, x) => { v ? ok++ : bad++; console.log((v ? "ok   " : "FAIL ") + n + (v || x === undefined ? "" : "  -> " + JSON.stringify(x).slice(0, 400))); };
const NEW = "[\\u{1FA70}-\\u{1FAFF}\\u{1F970}-\\u{1F97F}\\u{1F6D5}-\\u{1F6DF}\\u{1F7E0}-\\u{1F7FF}\\u{1F90C}-\\u{1F90F}\\u{1F93F}\\u{1F94D}-\\u{1F94F}\\u{1F96C}-\\u{1F96F}\\u{1F998}-\\u{1F9BF}\\u{1F9C1}-\\u{1F9CF}\\u{1F9E7}-\\u{1F9FF}]";
const T = { ".html": "text/html", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".css": "text/css", ".mp3": "audio/mpeg" };
(async () => {
  const src = fs.readFileSync(path.join(root, "index.html"), "utf8"), list = JSON.parse(/const EMO_NEW = (\[.*?\]);/.exec(src)[1]), pics = JSON.parse(/const EMO_IMG = (\{.*?\});/.exec(src)[1]);
  const txt = src.replace(/data:[a-z]+\/[a-z0-9+.-]+;base64,[A-Za-z0-9+/=]+/g, "").replace(/\\u\{([0-9a-fA-F]+)\}/g, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/\\u([dD][89abAB][0-9a-fA-F]{2})\\u([dD][c-fC-F][0-9a-fA-F]{2})/g, (m, a, b) => String.fromCharCode(parseInt(a, 16), parseInt(b, 16)));
  const used = new Set(txt.match(new RegExp(NEW, "gu"))); used.delete("\u{1FAFF}"); used.delete("🩺");   // the end of a range in a regular expression; the title of the Android app's own log, that no player opens
  t("every sign of 2018 and later that the game uses is in EMO_NEW (" + used.size + ")", [...used].every(e => list.includes(e)), [...used].filter(e => !list.includes(e)));
  t("each of EMO_NEW has a picture", list.every(e => /^data:image\/webp/.test(pics[e])), list.filter(e => !pics[e]));
  const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split("?")[0]), p = path.join(dir, u === "/" ? "index.html" : u); if (!p.startsWith(dir) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { "Content-Type": T[path.extname(p)] || "application/octet-stream" }); s.end(fs.readFileSync(p)); }).listen(0); await new Promise(r => srv.on("listening", r));
  const b = await chromium.launch();
  const run = async old => {
    const n = old ? "a system without them: " : "a system with them: ", c = await b.newContext({ viewport: { width: 844, height: 390 } }), p = await c.newPage(), err = []; p.on("pageerror", e => err.push(e.message));
    await p.route(u => u.hostname !== "localhost", r => r.abort());
    await p.addInitScript(([old, NEW]) => {
      localStorage.setItem("b8_assets", "x"); localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8guest", "1");
      localStorage.setItem("billiard8v2", JSON.stringify({ name: "Alex", tutDone: true, games: 60, wins: 41, genderAsked: true, gender: "m", level: 24, coins: 1500000, cash: 85, gems: 2400, lang: "ru" }));
      const P = CanvasRenderingContext2D.prototype, f = P.fillText, rx = new RegExp(NEW, "gu"); window.__boxes = [];
      if (old) P.fillText = function (s, ...a) { const x = String(s).replace(rx, "\u25A1"); if (x !== String(s)) window.__boxes.push(String(s)); return f.call(this, x, ...a); };
    }, [old, NEW]);
    await p.goto(`http://localhost:${srv.address().port}/`, { waitUntil: "commit" }); await p.waitForFunction(() => { try { return typeof go === "function" && !!document.querySelector(".screen.on"); } catch (e) { return false; } }, null, { timeout: 60000 }); await sleep(1500);
    const miss = await p.evaluate(() => EMO_MISS); t(n + (old ? "all of them are found missing" : "none is found missing"), old ? miss.length === list.length : miss.length === 0, miss);
    await p.evaluate(() => { window.__boxes.length = 0; });
    const left = {};
    for (const s of ["home", "shop", "cities", "coins", "profile", "minis", "leader", "friendsScr", "clubsScr", "missions", "pass"]) {
      const r = await p.evaluate(async ([s, NEW]) => {
        try { document.getElementById("modal").classList.remove("on"); go(s); } catch (e) { return null; } await new Promise(r => setTimeout(r, 450));
        const rx = new RegExp(NEW, "u"), out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let k;
        while ((k = w.nextNode())) { const e = k.parentElement; if (!rx.test(k.nodeValue) || /^(SCRIPT|STYLE|TEXTAREA|OPTION|NOSCRIPT)$/.test(e.tagName) || e.closest(".emo")) continue; out.push(k.nodeValue.trim().slice(0, 40)); }
        for (const e of document.querySelectorAll("*")) for (const q of ["::before", "::after"]) { const x = getComputedStyle(e, q).content; if (rx.test(x)) out.push(q + x); }
        return out;
      }, [s, NEW]);
      if (r && r.length) left[s] = [...new Set(r)];
    }
    if (old) {
      t(n + "no text and no key of 11 screens still has one", !Object.keys(left).length, left);
      const k = await p.evaluate(async () => { go("cities"); await new Promise(r => setTimeout(r, 400)); const s = getComputedStyle(document.querySelector(".city .cplay"), "::after"); return { c: s.content, bg: /^url\(/.test(s.backgroundImage), pad: parseFloat(s.paddingRight) }; });
      t(n + "the city's key has the price and the coin's picture", / · /.test(k.c) && /\d/.test(k.c) && k.bg && k.pad > 5, k);
      t(n + "a text put in later is a picture too", await p.evaluate(async () => { const d = document.createElement("div"); d.textContent = "+500 🪙 🥷"; document.body.appendChild(d); await new Promise(r => setTimeout(r, 60)); const o = d.querySelectorAll(".emo").length === 2 && d.textContent === "+500 🪙 🥷"; d.remove(); return o; }));
      const cv = await p.evaluate(() => { window.__boxes.length = 0; const c = document.createElement("canvas"); c.width = 200; c.height = 40; const g = c.getContext("2d"); g.font = "24px sans-serif"; g.fillStyle = "#fff"; g.fillText("+50 🪙", 4, 28); const d = g.getImageData(0, 0, 200, 40).data; let y = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] - d[i + 2] > 60) y++; return { y, boxes: window.__boxes.length }; });
      t(n + "on a canvas the coin is drawn in gold", cv.y > 100 && !cv.boxes, cv);
    } else {
      t(n + "no text is wrapped, the city's key keeps its own coin", await p.evaluate(() => { go("cities"); return !document.querySelector(".emo") && /🪙/.test(getComputedStyle(document.querySelector(".city .cplay"), "::after").content); }));
      t(n + "the canvas is the browser's own", await p.evaluate(() => /native code/.test(Function.prototype.toString.call(CanvasRenderingContext2D.prototype.fillText))));
    }
    t(n + "no error", !err.length, err); await c.close();
  };
  await Promise.all([run(true), run(false)]); await b.close(); srv.close(); console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
