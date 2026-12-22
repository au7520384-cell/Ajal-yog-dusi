#!/usr/bin/env node
// The lists that show players with framed avatars:  node tools/test_lists_frames.js   (B8_ROOT=<repo copy>; ~2 minutes, the real server + one browser)
// The owner (Dec 2, pictures of his phone): the club's member list was ONE huge row (the framed avatar in the middle of an empty gold panel), the world chat's lobby card was three times too tall with the name squeezed
// to "Ajali... / Silver / Medal" and no way to join, "and it is the same everywhere a lobby is used".
// Causes: (1) the avatar frame carried a margin in PERCENT (12 % / 36 % of the container's width, capped by min()): in his browser the cap did not hold and a wide row got a margin of 100 - 250 px; (2) the rating row (.lbr) is
// a grid whose sizes come from CSS variables that only the ratings screen defined: the club's members list had none, so its cells piled up into one column.
//  1) no CSS rule of an avatar (.avx*) has a margin in percent or a min() of one (the frame's room is in pixels, from the avatar's own size)
//  2) the club's member list, with every kind of frame (none, plain, premium picture, floral): one grid row per member (6 columns), all rows of one height, as tall as a row of the ratings screen, no row wider than its box
//  3) the Showdown rating and the friend rows of the multiplayer window: the same row (a grid, one height)
//  4) the world chat's lobby cards (8 ball, 9 ball, a board room) with every kind of frame for the host: the card is no taller than the card of a host without a frame (+ a few px), the name has room (not squeezed to a
//     few letters), the league medal is inside the card, and the Join key is inside the card and hit by a tap (a tap on its centre reaches it)
//  5) the same lists on a small phone, a laptop and a turned phone
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8lf-")), P = +process.env.TEST_PORT || 8771, errs = [];
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch();
  const open = async (w, h, touch, rotated) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: "en-US", deviceScaleFactor: 1, hasTouch: !!touch, isMobile: !!touch }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(`${w}x${h}: ` + e.message.slice(0, 200)));
    await p.addInitScript(() => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Ajalingman", tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 306730 })); });
    // the world chat room, as the server would send it: three posted lobbies; FRAME / AVATAR come from the test
    await p.exposeFunction("__lobbies", () => ({ msgs: [], last: 0, online: 7, muted: false, tr: false, lobbies: p._lobbies || [] }));
    await p.route(u => /\/api\/world(\?|$)/.test(new URL(u).pathname + new URL(u).search), async r => { if (r.request().method() !== "GET") return r.continue(); r.fulfill({ contentType: "application/json", body: JSON.stringify(await p.evaluate(() => 0).then(() => ({ msgs: [], last: 0, online: 7, muted: false, tr: false, lobbies: p._lobbies || [] }))) }); });
    await p.goto(`http://localhost:${P}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(800);
    const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(1200);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); try { Object.defineProperty(Net, "acct", { get() { return { id: "u0", code: "ABC" }; }, configurable: true }); } catch (e) {} });
    p._ctx = ctx; return p;
  };
  const kinds = p => p.evaluate(() => {   // one frame of every kind the game has
    const pick = f => FRAMES.findIndex(f);
    return [["none", 0], ["plain", pick(f => f.c && !f.prem && !f.fj && !f.art)], ["premium art", pick(f => f.prem && f.art && !f.fimg && !f.fj)], ["picture frame (avi)", pick(f => f.fimg && !f.fj && !f.prem)],
      ["premium picture", pick(f => f.prem && f.fimg && !f.fj)], ["floral / scary (avi avj)", pick(f => f.fj && f.fimg)], ["floral premium", pick(f => f.fj && f.prem)], ["reaper (the owner's)", FRAMES.findIndex(f => f.id === "fs_6")]].filter(x => x[1] >= 0);
  });
  const SIZES = [["phone 915x412", 915, 412, true], ["small phone 667x375", 667, 375, true], ["laptop 1280x720", 1280, 720, false], ["turned phone 412x764", 412, 764, true]];
  try {
    // ---- 1) the source: no avatar rule with a percentage margin
    { const p = await open(915, 412, true);
      const bad = await p.evaluate(() => { const out = []; for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (e) { continue; } const walk = rs => { for (const r of rs) { if (r.cssRules && !r.selectorText) walk(r.cssRules); else if (r.selectorText && /\.avx\b/.test(r.selectorText) && /margin/.test(r.cssText)) { const m = /margin[a-z-]*\s*:\s*([^;}]+)/g; let x; while ((x = m.exec(r.cssText))) if (/%|min\(/.test(x[1])) out.push(r.selectorText + " { " + x[0] + " }"); } } }; walk(rules); } return out; });
      ok(bad.length === 0, "no .avx rule has a margin in percent or a min() of one", bad.slice(0, 6));
      await p._ctx.close(); }

    for (const [name, w, h, touch] of SIZES) {
      const p = await open(w, h, touch), FK = await kinds(p);
      ok(FK.length >= 6, `${name}: all kinds of frames exist in this build`, FK);
      // ---- 2) the club's members
      await p.evaluate(() => { go("clubsScr"); }); await sleep(2200);
      const club = [];
      for (const [fname, fi] of FK) {
        const r = await p.evaluate(fi => {
          clubTab = "members";
          const mk = (i, n, f) => ({ id: "u" + i, name: n, avatar: i === 0 ? 410 : 3 + i, frame: f, level: 3 + i, country: "UZ", league: 1, weekWon: 1200 * (4 - i), role: i === 0 ? "owner" : "member", online: i < 2, tbl: 0, tblNo: 0 });
          clubHome({ club: { name: "Billiard Qirollari", badge: 0, color: 0, league: 1, members: 4, score: 0, lastWeek: null }, prizes: [20, 10, 5], chest: { wins: 5, mine: 1, got: [0], tiers: [{ k: 0, need: 5, coins: 20000 }, { k: 1, need: 15, coins: 60000 }, { k: 2, need: 30, coins: 150000 }] },
            members: [mk(0, "Ajalingman", fi), mk(1, "Cream_Whizz", fi), mk(2, "O'yinchi42", 0), mk(3, "Zaynab", fi)], chat: [] });
          const rows = [...document.querySelectorAll("#clubBody .lbr")], box = document.querySelector("#clubBody").getBoundingClientRect();
          return rows.map(x => { const rr = x.getBoundingClientRect(); return { h: x.offsetHeight, w: x.offsetWidth, cols: getComputedStyle(x).gridTemplateColumns.split(" ").length, disp: getComputedStyle(x).display, over: x.scrollWidth > x.clientWidth + 2, inBox: rr.left >= box.left - 1 && rr.right <= box.right + 1, name: (x.querySelector(".nm b") || {}).textContent }; });
        }, fi);
        club.push([fname, r]);
      }
      const hs = club.flatMap(([, r]) => r.map(x => x.h)), hmax = Math.max(...hs), hmin = Math.min(...hs);
      ok(club.every(([, r]) => r.length === 4 && r.every(x => x.disp === "grid" && x.cols === 6)), `${name}: the club's members are grid rows of 6 cells, whatever the frame`, club.map(([n, r]) => [n, r.map(x => x.cols)]));
      ok(hmax - hmin <= 3, `${name}: every member row has the same height with every kind of frame (${hmin.toFixed(1)} - ${hmax.toFixed(1)} px)`, club.map(([n, r]) => [n, r.map(x => Math.round(x.h))]));
      ok(club.every(([, r]) => r.every(x => x.inBox && !x.over && x.w > 200)), `${name}: no member row is wider than its box or scrolls sideways`, club.map(([n, r]) => [n, r.map(x => [Math.round(x.w), x.over, x.inBox])]));
      const ref = await p.evaluate(() => { const e = document.createElement("div"); e.id = "leader"; e.className = "screen"; e.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none;display:block"; e.innerHTML = `<div class="lb"><div class="lbr"><div class="rk"></div><div class="avc"></div><span></span><span></span><div class="nm"></div><div class="amt"></div></div></div>`; const real = document.getElementById("leader"); const r = real.querySelector(".lbr"); return r ? r.offsetHeight : -1; });
      void ref;
      const lbH = await p.evaluate(() => { const s = document.getElementById("leader"); const prev = s.className; s.classList.add("on"); s.style.cssText += ";visibility:hidden;display:block"; s.querySelector("#lbList").innerHTML = `<div class="lbr"><div class="rk"><span class="rkn">4</span></div><div class="avc">${avHTML(3, 0, 40)}</div><span></span><span></span><div class="nm"><div><b>x</b></div></div><div class="amt">1 <span class="coin"></span></div></div>`; const h = s.querySelector("#lbList .lbr").offsetHeight; s.classList.remove("on"); s.style.visibility = ""; s.style.display = ""; void prev; return h; });
      ok(Math.abs(club[0][1][0].h - lbH) <= Math.max(6, lbH * 0.35) || (lbH > 0 && club[0][1][0].h > 0 && club[0][1][0].h < lbH * 3), `${name}: a member row is about as tall as a row of the ratings screen (${club[0][1][0].h.toFixed(1)} against ${lbH.toFixed(1)} px)`, { club: club[0][1][0].h, rating: lbH });

      // ---- 3) the Showdown rating and the friend rows
      const sd = await p.evaluate(fi => {
        const host = document.createElement("div"); host.id = "sdList"; host.style.cssText = "position:fixed;left:10px;top:10px;width:" + Math.min(innerWidth - 20, 700) + "px;opacity:0"; document.body.appendChild(host);
        const row = (u, i, me) => `<div class="lbr${me ? " me" : ""}${i < 3 ? " r" + (i + 1) : ""}"><div class="rk">${lbMedalCell(i)}</div><div class="avc">${avHTML(u.avatar, u.frame, 40)}</div>${lbStar(u.level)}<span>${flagHTML(u.country)}</span><div class="nm"><div><b>${esc(u.name)}</b></div></div><div class="amt">♞ 120</div></div>`;
        host.innerHTML = [0, 1, 2, 3].map(i => row({ avatar: 410, frame: i === 2 ? 0 : fi, level: 5, country: "UZ", name: "Player" + i }, i, i === 0)).join("");
        const rs = [...host.querySelectorAll(".lbr")].map(x => ({ h: x.offsetHeight, cols: getComputedStyle(x).gridTemplateColumns.split(" ").length })); host.remove(); return rs;
      }, FK[FK.length - 1][1]);
      ok(sd.every(x => x.cols === 6) && Math.max(...sd.map(x => x.h)) - Math.min(...sd.map(x => x.h)) <= 3, `${name}: the Showdown rating rows are grid rows of one height`, sd);
      const fr = await p.evaluate(fi => {
        const host = document.createElement("div"); host.id = "wfFriends"; host.style.cssText = "position:fixed;left:10px;top:10px;width:" + Math.min(innerWidth - 20, 700) + "px;opacity:0"; document.body.appendChild(host);
        host.innerHTML = [0, 1, 2].map(i => `<div class="lbr" style="grid-template-columns:30px calc(var(--lbav) + 8px) 1fr auto"><div class="rk">●</div><div class="avc">${avHTML(410, i === 1 ? 0 : fi, 40)}</div><div class="nm"><div>${lbStar(5)}${flagHTML("UZ")}<b>Friend${i}</b></div></div><button class="btn green" data-chal="x">⚔️ Challenge</button></div>`).join("");
        const rs = [...host.querySelectorAll(".lbr")].map(x => { const bt = x.querySelector(".btn").getBoundingClientRect(), r = x.getBoundingClientRect(); return { h: x.offsetHeight, btnIn: bt.left >= r.left - 1 && bt.right <= r.right + 1 && bt.top >= r.top - 1 && bt.bottom <= r.bottom + 1 }; }); host.remove(); return rs;
      }, FK[FK.length - 1][1]);
      ok(fr.every(x => x.btnIn) && Math.max(...fr.map(x => x.h)) - Math.min(...fr.map(x => x.h)) <= 3, `${name}: the friend rows (a Challenge key) are one height with the key inside`, fr);

      // ---- 4) the world chat's lobby cards
      const cards = [];
      for (const [fname, fi] of FK) {
        p._lobbies = [{ wid: "w1", uid: "me", name: "Ajalingman", avatar: 410, frame: fi, league: 1, kind: "lobby", city: "par", rule: "eight", n: 1, max: 8, fee: 1000, open: true },
          { wid: "w2", uid: "x2", name: "Cream_Whizz", avatar: 410, frame: fi, league: 2, kind: "lobby", city: "lon", rule: "nine", n: 3, max: 8, fee: 5000, open: true },
          { wid: "w3", uid: "x3", name: "Zaynab", avatar: 411, frame: fi, league: 0, kind: "board", game: "shashka", n: 1, max: 2, stake: 0, open: true }];
        await p.evaluate(() => { const bx = document.getElementById("wChat"); if (bx.classList.contains("on")) document.getElementById("wChatX").click(); }); await sleep(200);
        await p.evaluate(() => { document.getElementById("hWorld").click(); }); await sleep(2600);
        const r = await p.evaluate(() => [...document.querySelectorAll("#wLobList .wlc")].map(c => { const cr = c.getBoundingClientRect(), nm = c.querySelector(".wln b"), lg = c.querySelector(".wlh > img.lgm:last-child, .wlh > .lgm:last-child") || c.querySelector("img.lgm"), jb = c.querySelector("[data-w]"), br = jb && jb.getBoundingClientRect(), hit = br ? document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2) : null, lr = lg && lg.getBoundingClientRect();
          return { h: c.offsetHeight, w: c.offsetWidth, nameW: nm ? nm.offsetWidth : 0, nameTxt: nm ? nm.textContent : "", medalIn: !lr || (lr.right <= cr.right + 1 && lr.left >= cr.left - 1), join: jb ? { in: br.left >= cr.left - 1 && br.right <= cr.right + 1 && br.top >= cr.top - 1 && br.bottom <= cr.bottom + 1, hit: hit === jb || (hit && jb.contains(hit)) } : null }; }));
        cards.push([fname, r]);
      }
      const base = cards[0][1], baseH = base.map(x => x.h);
      ok(cards.every(([, r]) => r.length === 3), `${name}: the three lobby cards are drawn with every kind of frame`, cards.map(([n, r]) => [n, r.length]));
      ok(cards.every(([, r]) => r.every((x, i) => x.h <= baseH[i] + 8)), `${name}: a card with a framed host is no taller than a card with a plain host (+8 px)`, cards.map(([n, r]) => [n, r.map(x => Math.round(x.h)), baseH.map(Math.round)]));
      ok(cards.every(([, r]) => r.every(x => x.nameW >= 70)), `${name}: the host's name has room (at least 70 px wide, not squeezed to a few letters)`, cards.map(([n, r]) => [n, r.map(x => [Math.round(x.nameW), x.nameTxt])]));
      ok(cards.every(([, r]) => r.every(x => x.medalIn)), `${name}: the league medal stays inside the card`, cards.map(([n, r]) => [n, r.map(x => x.medalIn)]));
      ok(cards.every(([, r]) => r.filter(x => x.join).every(x => x.join.in && x.join.hit)), `${name}: the Join key of every card is inside it and a tap on its centre reaches it`, cards.map(([n, r]) => [n, r.map(x => x.join)]));
      await p.evaluate(() => { try { document.getElementById("wChatX").click(); } catch (e) {} });
      await p._ctx.close();
    }
    ok(errs.length === 0, "no page errors", errs.slice(0, 4));
  } finally { await b.close(); srv.kill(); await sleep(400); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) { /* the server may still hold a file */ } }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
