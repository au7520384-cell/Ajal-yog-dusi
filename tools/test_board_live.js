#!/usr/bin/env node
// Watching checkers, chess, hockey, Ludo and Mafia from the Live screen, in a real page:  node tools/test_board_live.js   (B8_ROOT=<repo copy>; SHOT=dir saves pictures; ~4 min, the game server + 1 Chromium page)
// The owner (Dec 12, with a screenshot of the Live list): "shashka, chess, mafia, hockey and Ludo must be watchable from Live too".
// The players are socket clients of the real server (they play by the protocol); the watcher is the game's own page:
//  - the Live list (GET /api/live?all=1) shows the running board matches next to the 8-ball ones: the game, the players (bots marked 🤖, a group of faces for Mafia), the watchers, a Watch key; the game chips filter it
//  - Watch opens the match on its own screen: checkers (flat board), chess (the 3D hall in its frame, asked with watch=1: the hall takes no move), hockey (both mallets from the server), Ludo, Mafia (the public view: no role)
//  - the moves / snapshots / views of both seats follow; the watcher sends NOTHING (no bmove / ainp / lact / mact / chat) and his taps do nothing; no resign / draw / mic keys
//  - the pill "● Watching live · 👁 1"
//  - the end: "<name> wins!" with the reason (a resignation), only a Back key, which goes back to the Live list; a Ludo room closed in the middle: "Game over"; the end of a Mafia game shows every role
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), SHOT = process.env.SHOT || "";
const P = +process.env.TEST_PORT || 8399, base = `http://localhost:${P}`;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 800) : ""); } };
const api = async (p, body, a) => (await fetch(base + p, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { headers: a ? { Authorization: "Bearer " + a.id + ":" + a.token } : {} })).json();
function client(acct, name) {
  const c = { name, acct, msgs: [], ws: null };
  c.open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${P}/ws?id=${acct.id}&token=${acct.token}`); c.ws = ws; ws.onmessage = ev => c.msgs.push(JSON.parse(ev.data)); ws.onopen = () => res(); ws.onerror = () => rej(new Error("ws")); });
  c.send = m => c.ws.send(JSON.stringify(m));
  c.wait = async (pred, ms = 4000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.msgs.find(pred); if (m) return m; await sleep(25); } return null; };
  c.clear = () => { c.msgs.length = 0; };
  return c;
}
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8bl-")), errs = [];
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  const env = { ...process.env, PORT: String(P), DATA_DIR: tmp, BROOM_GRACE_MS: "1500", BROOM_OPEN_GRACE_MS: "3000", LUDO_SCALE: "0.15", MAFIA_SCALE: "0.05", ARC_TO_TEST: "1,2" };
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env, stdio: ["ignore", "ignore", "pipe"] });
  let srvErr = ""; srv.stderr.on("data", d => { srvErr += d; });
  await sleep(2500);
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const until = async (fn, to = 15000, step = 200) => { const t0 = Date.now(); while (Date.now() - t0 < to) { if (await fn()) return true; await sleep(step); } return false; };
  try {
    const mkc = async n => { const a = await api("/api/register", { name: n, avatar: 3, country: "UZ" }); const c = client(a, n); await c.open(); return c; };
    const A = await mkc("Ann"), B = await mkc("Bob"), C = await mkc("Cem");
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, locale: "en-US", deviceScaleFactor: SHOT ? 2 : 1 }), W = await ctx.newPage();
    W.on("pageerror", e => errs.push(e.message.slice(0, 240)));
    await W.addInitScript(() => { if (/wizard-chess/.test(location.pathname)) { window.__wcTest = true; window.__wcMaxDt = 0.5; window.__wcPR = 0.5; return; } localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Watcher", tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 5000 })); });
    await W.goto(base + "/", { waitUntil: "commit" });
    await W.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 }); await sleep(800);
    { const g = await W.$("#lsGuest"); if (g) await g.click().catch(() => {}); } await sleep(500);
    await W.evaluate(() => {
      document.getElementById("modal").classList.remove("on"); window.__toasts = []; window.toast = (i, t) => { window.__toasts.push(String(t)); };
      window.__sent = []; const s0 = Net.send; Net.send = function (m) { try { window.__sent.push(m && m.t); } catch (e) {} return s0.apply(this, arguments); };   // (what the watcher's page sends)
      Net.ensure().then(() => Net.connect());
    });
    await sleep(1200);
    const shot = n => SHOT ? W.screenshot({ path: path.join(SHOT, n + ".png") }) : 0;
    const modal = () => W.evaluate(() => document.getElementById("modal").classList.contains("on") ? { t: document.getElementById("mTitle").textContent, txt: (document.getElementById("mText") || {}).textContent || "", btns: [...document.querySelectorAll("#mBtns button")].map(x => x.textContent.trim()) } : null);
    const sentPlay = () => W.evaluate(() => window.__sent.filter(t => ["bmove", "bover", "boffer", "ainp", "lact", "mact", "ldchat", "ldgift", "bvoice", "brematch"].includes(t)));
    const Tx = k => W.evaluate(k => T(k), k);
    const BACK = await Tx("Orqaga"), LIVE = await Tx("Jonli tomosha"), GN = await W.evaluate(() => Object.fromEntries(Object.entries(GB_UI).map(([k, v]) => [k, T(v.n)])));
    // the Live list: wait for the row of this match, check it, press its Watch key
    const watchFromList = async (room, check) => {
      await W.evaluate(() => { document.getElementById("modal").classList.remove("on"); go("liveScr"); });
      let row = null;
      await until(async () => { row = await W.evaluate(r => { buildLive(); const bt = document.querySelector(`#liveBody [data-bspec="${r}"]`); if (!bt) return null; const rw = bt.closest(".lvr2"); return { text: rw.textContent, more: (rw.querySelector(".lvmore") || {}).textContent || "", chips: [...document.querySelectorAll("#liveBody .lvgames [data-lg]")].map(x => x.dataset.lg) }; }, room); return !!row; }, 15000, 1200);
      if (check) check(row);
      await W.evaluate(r => document.querySelector(`#liveBody [data-bspec="${r}"]`).click(), room);
      return row;
    };
    const eye = () => W.evaluate(() => { const e = document.getElementById("bspEye"); return e && e.style.display !== "none" ? e.textContent : ""; });
    const backTo = async () => {   // the result window's Back key: the watched screen closes, the Live list is there again
      const m = await modal(); const bt = await W.evaluate(l => { const x = [...document.querySelectorAll("#mBtns button")].find(b => b.textContent.trim() === l); if (x) x.click(); return !!x; }, BACK); await sleep(700);
      return { m, clicked: bt, st: await W.evaluate(() => ({ bsp: BSP.on, live: document.getElementById("liveScr").classList.contains("on") })) };
    };

    // ================================================================== checkers
    A.send({ t: "bcreate", game: "shashka", cue: "start" }); const r0 = await A.wait(m => m.t === "broom");
    B.send({ t: "bjoin", code: r0.code }); await A.wait(m => m.t === "broom" && m.seats[1]);
    A.send({ t: "bstart" }); const ma = await A.wait(m => m.t === "bmatch"); const room = ma.room, first = ma.first, seatC = [A, B];
    const row1 = await watchFromList(room, r => ok(r && /Ann/.test(r.text) && /Bob/.test(r.text) && r.text.includes(GN.shashka), "the Live list shows the checkers match (the game, both players) with a Watch key", r));
    ok(await until(() => W.evaluate(() => SHU.on && SHU.mode === "online" && SHU.net && SHU.net.spec && SHU.net.seat === -1 && BSP.on), 10000), "Watch opens the checkers board as a watcher");
    const v0 = await W.evaluate(() => ({ mine: shTurnMine(), msg: document.getElementById("shMsg").textContent, resign: getComputedStyle(document.querySelector('#shScr [data-a="resign"]')).display, draw: (() => { const d = document.querySelector('#shScr [data-a="draw"]'); return d ? getComputedStyle(d).display : "none"; })() }));
    ok(!v0.mine && /Ann|Bob/.test(v0.msg) && v0.resign === "none" && v0.draw === "none", "never his turn; the message names who moves; no resign / draw keys", v0);
    ok(await until(async () => /👁\s*1/.test(await eye()) && (await eye()).includes(LIVE), 5000), "the pill: ● Watching live · 👁 1", await eye());
    for (let k = 0; k < 4; k++) {
      const mv = await W.evaluate(() => shGen(SHU.G.b, SHU.G.side)[0].path), seat = k % 2 === 0 ? first : 1 - first;
      seatC[seat].send({ t: "bmove", path: mv });
      ok(await until(() => W.evaluate(n => SHU.G.moves.length === n && !SHU.busy, k + 1), 8000), `checkers: move ${k + 1} (seat ${seat}) is on the watcher's board`);
    }
    // his taps do nothing
    { const before = await W.evaluate(() => SHU.G.moves.length), mv = await W.evaluate(() => shGen(SHU.G.b, SHU.G.side)[0].path);
      for (const c of mv) { await W.evaluate(i => document.querySelector(`#shBoard .sq[data-i="${i}"]`).click(), c); await sleep(150); }
      await sleep(400); ok(await W.evaluate(n => SHU.G.moves.length === n, before) && !(await sentPlay()).length, "a watcher's taps move nothing and send nothing", await sentPlay()); }
    await shot("01_checkers");
    seatC[first].send({ t: "bover", room, winner: 1 - first, why: "resign" });
    ok(await until(async () => !!(await modal()), 8000), "the resignation reaches the watcher: the result window");
    { const loser = first === 0 ? "Ann" : "Bob", winner = first === 0 ? "Bob" : "Ann", r = await backTo();
      ok(r.m && r.m.t.includes(winner) && r.m.txt.includes(loser) && r.m.btns.length === 1 && r.m.btns[0] === BACK, "'<winner> wins!', '<loser> resigned', only a Back key", r.m);
      ok(r.clicked && !r.st.bsp && r.st.live && !(await W.evaluate(() => SHU.on)), "Back closes the board and the Live list is there", r.st); }
    void row1;

    // ================================================================== chess (the 3D hall)
    A.clear(); B.clear(); await sleep(1500);
    A.send({ t: "bcreate", game: "magic", cue: "start" }); const rg = await A.wait(m => m.t === "broom" && m.game === "magic");
    B.send({ t: "bjoin", code: rg.code }); await A.wait(m => m.t === "broom" && m.seats[1]); A.clear(); A.send({ t: "bstart" });
    const gm = await A.wait(m => m.t === "bmatch" && m.game === "magic");
    await watchFromList(gm.room, r => ok(r && r.text.includes(GN.magic), "the chess match is in the list", r));
    ok(await until(() => W.evaluate(() => MCU.on && MCU.net && MCU.net.spec && BSP.on), 10000), "Watch opens the chess match");
    const frameOf = () => W.frames().find(f => /wizard-chess\/index\.html/.test(f.url())) || null;
    const is3d = await W.evaluate(() => MCU.use3d);
    if (is3d) {
      await until(async () => !!frameOf(), 20000, 300);
      ok(/watch=1/.test(frameOf().url()) && /mode=net/.test(frameOf().url()), "the 3D hall is asked with watch=1", frameOf().url());
      ok(await until(async () => { const f = frameOf(); return f ? await f.evaluate(() => !!window.__wc && !window.__wc.cam.anim && !window.__wc.state().introRunning && /Watching/.test(document.getElementById("sideChip").textContent)).catch(() => false) : false; }, 90000, 500), "the hall opens, 'Watching live' on its chip");
      { const f = frameOf(); for (const sq of [20, 52]) { const xy = await f.evaluate(q => window.__wc.sqScreen(q, 0.3), sq); await f.evaluate(([x, y]) => window.__wc.onTap(x, y), xy); await sleep(400); }
        await sleep(600); ok((await f.evaluate(() => window.__wc.state().uci.length)) === 0 && !(await sentPlay()).length && (await W.evaluate(() => MCU.G.moves.length)) === 0, "taps on the hall (e2, e4 on White's turn) play nothing for the watcher", await f.evaluate(() => window.__wc.state().uci)); }
      ok(await W.evaluate(() => ["draw", "resign", "mic"].every(a => { const x = document.querySelector(`#wzScr [data-a="${a}"]`); return !x || getComputedStyle(x).display === "none"; })), "no draw / resign / mic keys over the hall");
      ok(await W.evaluate(() => { const x = document.querySelector('#wzScr [data-a="spk"]'); return !!x && getComputedStyle(x).display !== "none"; }), "…but the 🔊 key is there: the watcher hears the players (Dec 20)");
    } else ok(true, "(no WebGL here: the flat board)");
    for (let k = 0; k < 2; k++) {
      const mv = await W.evaluate(() => { const m = mcLegal(MCU.G.P)[0]; return mcPath(m); }), seat = k % 2 === 0 ? gm.first : 1 - gm.first;
      [A, B][seat].send({ t: "bmove", path: mv });
      ok(await until(() => W.evaluate(n => MCU.G.moves.length === n, k + 1), 8000), `chess: move ${k + 1} is on the watcher's board`);
    }
    if (is3d) ok(await until(async () => { const f = frameOf(); const [u, g] = [await f.evaluate(() => window.__wc.state().uci.join(" ")).catch(() => ""), await W.evaluate(() => MCU.G.moves.map(mcUciOfPath).join(" "))]; return u === g && u.split(" ").length === 2; }, 20000, 500), "the hall shows the same two moves", [await frameOf().evaluate(() => window.__wc.state().uci.join(" ")).catch(e => String(e)), await W.evaluate(() => MCU.G.moves.map(mcUciOfPath).join(" "))]);
    await shot("02_chess");
    ok(!(await sentPlay()).length, "the chess watcher sent nothing", await sentPlay());
    [A, B][1 - gm.first].send({ t: "bover", room: gm.room, winner: gm.first, why: "resign" });
    ok(await until(async () => !!(await modal()), 10000), "chess: the resignation reaches the watcher");
    { const r = await backTo(); ok(r.m && r.m.t.includes(gm.first === 0 ? "Ann" : "Bob") && r.m.btns.length === 1 && r.clicked && !r.st.bsp && !(await W.evaluate(() => MCU.on)), "chess: '<winner> wins!', Back closes the hall", r); }

    // ================================================================== hockey
    A.clear(); B.clear(); await sleep(1500);
    A.send({ t: "bcreate", game: "hockey", to: 2, cue: "start", tbl: "" }); const rh = await A.wait(m => m.t === "broom" && m.game === "hockey");
    B.send({ t: "bjoin", code: rh.code }); await A.wait(m => m.t === "broom" && m.seats[1]); A.send({ t: "bstart" });
    const hm = await A.wait(m => m.t === "bmatch" && m.game === "hockey");
    await watchFromList(hm.room, r => ok(r && r.text.includes(GN.hockey), "the hockey match is in the list", r));
    ok(await until(() => W.evaluate(() => HK.on && HK.mode === "online" && ARO.on && ARO.spec && ARO.my === 0 && BSP.on), 10000), "Watch opens the hockey table as a watcher");
    // the players move their mallets: the watcher's two mallets follow the server
    for (let i = 0; i < 25; i++) { A.send({ t: "ainp", x: Math.sin(i / 3) * 30, z: 60 }); B.send({ t: "ainp", x: -Math.sin(i / 3) * 30, z: -60 }); await sleep(80); }
    const hv = await W.evaluate(() => ({ names: HK.names.join("|"), q: ARO.q.length, m0: [HK.ml[0].x, HK.ml[0].z].map(v => Math.round(v)), m1: [HK.ml[1].x, HK.ml[1].z].map(v => Math.round(v)) }));
    ok(hv.names === "Ann|Bob" && hv.q > 0, "hockey: seat 0 at the near end, the snapshots arrive", hv);
    await W.evaluate(() => { const ov = document.getElementById("hkScr"), r = ov.getBoundingClientRect(); const e = new PointerEvent("pointerdown", { pointerId: 7, clientX: r.left + r.width / 2, clientY: r.top + r.height * 0.8, bubbles: true }); (ov.querySelector("canvas") || ov).dispatchEvent(e); }); await sleep(300);
    ok(await W.evaluate(() => !Object.keys(HK.ptr || {}).length) && !(await sentPlay()).length, "hockey: the finger takes no mallet, nothing is sent", await sentPlay());
    await shot("03_hockey");
    B.send({ t: "bover", room: hm.room, why: "resign" });
    ok(await until(async () => !!(await modal()), 8000), "hockey: the resignation reaches the watcher"); await sleep(600); await shot("06_hockey_end");
    { const r = await backTo(); ok(r.m && r.m.t.includes("Ann") && r.m.txt.includes("Bob") && r.m.btns.length === 1 && r.clicked && !r.st.bsp && !(await W.evaluate(() => HK.on || ARO.on)), "hockey: 'Ann wins!' · 'Bob resigned', Back closes the table", r); }

    // ================================================================== Ludo (a person and a bot)
    C.send({ t: "bcreate", game: "ludo", n: 2, mode: "quick", cue: "start" }); await C.wait(m => m.t === "broom" && m.game === "ludo");
    C.send({ t: "bstart", now: 1 }); const lm = await C.wait(m => m.t === "bmatch" && m.game === "ludo", 5000);
    await watchFromList(lm.room, r => ok(r && /🤖/.test(r.text) && r.text.includes(GN.ludo), "the Ludo match is in the list, its bot marked 🤖", r));
    ok(await until(() => W.evaluate(() => LDU.on && LDU.mode === "online" && LDU.net && LDU.net.spec && LDU.net.seat === -1 && BSP.on), 10000), "Watch opens the Ludo board as a watcher");
    const s0 = await W.evaluate(() => LDU.net.seq);
    C.send({ t: "lact", k: "roll" }); await sleep(3500);
    ok(await W.evaluate(n => LDU.net.seq > n, s0), "Ludo: the views keep coming", await W.evaluate(() => LDU.net.seq));
    ok(await W.evaluate(() => !ldSoc() && ![0, 1].some(s => ldMine(s))), "Ludo: no seat is his, no chat / gifts of his own");
    ok(await until(() => W.evaluate(L => { const s = document.querySelector("#ldScr .ld-info .ld-eye"), e = document.getElementById("bspEye"), side = document.querySelector("#ldScr .ld-side.ld-r"); if (!s || s.style.display === "none" || (e && e.style.display !== "none")) return false;
      const a = s.getBoundingClientRect(), b = side.getBoundingClientRect(); return s.textContent.includes(L) && /👁\s*1/.test(s.textContent) && a.left >= b.left - 1 && a.right <= b.right + 1; }, LIVE), 5000), "Ludo: '● Watching live · 👁 1' is in the mode box at the side (the board fills the height: no pill on its top cells)");
    C.send({ t: "ldchat", msg: "salom" });
    ok(await until(() => W.evaluate(() => [...document.querySelectorAll(".ld-bub.on")].some(x => /salom/i.test(x.textContent))), 5000), "Ludo: the player's chat bubble is shown to the watcher");
    await shot("04_ludo");
    ok(!(await sentPlay()).length, "the Ludo watcher sent nothing", await sentPlay());
    C.send({ t: "bleave" });
    ok(await until(async () => !!(await modal()), 8000), "Ludo: the only person leaves (the room closes): the watcher is told");
    { const r = await backTo(); ok(r.m && r.m.t === (await Tx("O'yin tugagan")) && r.m.btns.length === 1 && r.clicked && !r.st.bsp && !(await W.evaluate(() => LDU.on)), "Ludo: 'Game over', Back closes the board", r); }

    // ================================================================== two kinds of matches at once: the game chips filter the list
    {
      A.clear(); B.clear(); await sleep(1200);
      A.send({ t: "bcreate", game: "shashka", cue: "start" }); const q0 = await A.wait(m => m.t === "broom" && m.game === "shashka");
      B.send({ t: "bjoin", code: q0.code }); await A.wait(m => m.t === "broom" && m.seats[1]); A.clear(); A.send({ t: "bstart" }); const qa = await A.wait(m => m.t === "bmatch");
      C.clear(); C.send({ t: "bcreate", game: "ludo", n: 2, mode: "quick", cue: "start" }); await C.wait(m => m.t === "broom" && m.game === "ludo"); C.send({ t: "bstart", now: 1 }); const qb = await C.wait(m => m.t === "bmatch" && m.game === "ludo", 5000);
      await W.evaluate(() => { liveGame = ""; go("liveScr"); });
      let ch = null; await until(async () => { ch = await W.evaluate(() => { buildLive(); return [...document.querySelectorAll("#liveBody .lvgames [data-lg]")].map(x => x.dataset.lg); }); return ch.includes("shashka") && ch.includes("ludo"); }, 15000, 1200);
      ok(ch && ch.join() === ",shashka,ludo", "two kinds of matches: the game chips (all, Checkers, Ludo)", ch);
      await shot("00_live");
      await W.evaluate(() => document.querySelector('#liveBody [data-lg="ludo"]').click());
      const fl = await until(() => W.evaluate(([a, b]) => !!document.querySelector(`#liveBody [data-bspec="${b}"]`) && !document.querySelector(`#liveBody [data-bspec="${a}"]`), [qa.room, qb.room]), 12000, 400);
      ok(fl, "the Ludo chip: only the Ludo match is listed");
      await W.evaluate(() => { liveGame = ""; buildLive(); });
      A.send({ t: "bover", room: qa.room, winner: 0, why: "resign" }); C.send({ t: "bleave" }); await sleep(1500);
    }

    // ================================================================== Mafia (a person and 4 bots): the public view to the end
    C.clear(); await sleep(1500);
    C.send({ t: "bcreate", game: "mafia", cue: "start" }); await C.wait(m => m.t === "broom" && m.game === "mafia");
    C.send({ t: "bstart", now: 1 }); const mm = await C.wait(m => m.t === "bmatch" && m.game === "mafia", 5000);
    await watchFromList(mm.room, r => ok(r && r.more === "+1" && r.text.includes(GN.mafia), "the Mafia match is in the list: the first player, three faces and +1", r));
    ok(await until(() => W.evaluate(() => MFX.on && MFX.spec && MFX.v && MFX.v.you === -1 && BSP.on), 10000), "Watch opens the Mafia table with the public view");
    const mv0 = await W.evaluate(() => ({ seats: document.querySelectorAll("#mfSeats .mf-p").length, role: document.getElementById("mfRole").textContent.trim(), mic: getComputedStyle(document.querySelector('#mfScr [data-a="mic"]')).display, go: getComputedStyle(document.querySelector('#mfScr [data-a="go"]')).display }));
    ok(mv0.seats === 5 && !mv0.role && mv0.mic === "none" && mv0.go === "none", "Mafia: 5 seats, no role of his, no mic, no action key", mv0);
    await shot("05_mafia");
    const over = await until(() => W.evaluate(() => MFX.v && MFX.v.phase === "over"), 90000, 500);
    if (over) {
      ok(await until(async () => !!(await modal()), 5000), "Mafia: the end is shown to the watcher");
      const m = await modal(), roles = await W.evaluate(() => document.querySelectorAll("#modal .mf-resl > *").length);
      ok(m && m.btns.length === 1 && m.btns[0] === BACK && roles >= 5, "Mafia: who won, every role, only a Back key", { m, roles });
      const r = await backTo(); ok(r.clicked && !r.st.bsp && !(await W.evaluate(() => MFX.on)), "Mafia: Back closes the table", r.st);
    } else { ok(false, "the Mafia game did not end in 90 s"); }
    ok(!(await sentPlay()).length, "the Mafia watcher sent nothing", await sentPlay());

    // ================================================================== the PLAYER's side: the page plays, a socket client watches - the player sees only "👁 1", nothing of his screen is covered or changed
    {
      A.clear(); C.clear(); await W.evaluate(() => { document.getElementById("modal").classList.remove("on"); }); await sleep(1500);
      // checkers: the page makes the room, Cem joins with the code, Ann watches
      await W.evaluate(() => { toMenu("mini"); shPick(); }); await sleep(700); await W.evaluate(() => document.querySelector('#mExtra [data-id="online"]').click()); await sleep(600);
      await W.evaluate(() => document.querySelector('#brRoom [data-a="create"]').click());
      ok(await until(() => W.evaluate(() => /^[A-Z2-9]{4}$/.test((document.querySelector("#brRoom .tn-codev") || {}).textContent || "")), 8000), "player's side: the page makes a checkers room");
      const pc = await W.evaluate(() => document.querySelector("#brRoom .tn-codev").textContent);
      C.send({ t: "bjoin", code: pc }); await until(() => W.evaluate(() => document.querySelectorAll("#brRoom .tn-seat:not(.free)").length === 2), 8000);
      await W.evaluate(() => document.querySelector('#brRoom [data-a="start"]').click());
      ok(await until(() => W.evaluate(() => SHU.on && SHU.mode === "online" && SHU.net && !SHU.net.spec && SHU.net.seat >= 0), 10000), "player's side: the page plays checkers");
      const pr = await W.evaluate(() => SHU.net.room); A.send({ t: "bspec", room: pr });
      ok(await until(async () => { const t = await eye(); return /👁\s*1/.test(t) && !t.includes(LIVE); }, 6000), "player's side: the player sees '👁 1' (someone watches), not 'Watching live'", await eye());
      const pv = await W.evaluate(() => { const e = document.getElementById("bspEye"), r = e.getBoundingClientRect(), b = document.getElementById("shBoard").getBoundingClientRect(), keys = [...document.querySelectorAll('#shScr [data-a]')].filter(x => getComputedStyle(x).display !== "none").map(x => x.getBoundingClientRect());
        const hit = q => !(r.right <= q.left || r.left >= q.right || r.bottom <= q.top || r.top >= q.bottom); return { pe: getComputedStyle(e).pointerEvents, board: [...document.querySelectorAll("#shBoard .sq")].some(q => hit(q.getBoundingClientRect())), bb: [Math.round(b.top), Math.round(r.bottom)], keys: keys.some(hit), mine: typeof shTurnMine === "function", resign: getComputedStyle(document.querySelector('#shScr [data-a="resign"]')).display }; });
      ok(pv.pe === "none" && !pv.board && !pv.keys && pv.resign !== "none", "player's side: the pill lets every tap through, lies on neither the board nor a key; the player keeps his resign key", pv);
      await shot("07_player_checkers");
      A.send({ t: "bunspec" }); C.send({ t: "bover", room: pr, winner: 0, why: "resign" }); await sleep(1500);
      await W.evaluate(() => { document.getElementById("modal").classList.remove("on"); try { shClose(); } catch (e) {} }); await sleep(800);
      // Ludo: the page makes the room, Cem joins, Ann watches
      A.clear(); C.clear();
      await W.evaluate(() => { toMenu("mini"); ldPick(); }); await sleep(600); await W.evaluate(() => document.querySelector('#mExtra [data-id="online"]').click()); await sleep(800);
      await W.evaluate(() => document.querySelector('#ldModes [data-gm="quick"]').click()); await sleep(500); await W.evaluate(() => document.querySelector('#brRoom [data-ldn="2"]').click()); await sleep(200);
      await W.evaluate(() => document.querySelector('#brRoom [data-a="create"]').click());
      ok(await until(() => W.evaluate(() => /^[A-Z2-9]{4}$/.test((document.querySelector("#brRoom .tn-codev") || {}).textContent || "")), 8000), "player's side: the page makes a Ludo room");
      const lc = await W.evaluate(() => document.querySelector("#brRoom .tn-codev").textContent);
      C.send({ t: "bjoin", code: lc }); await until(() => W.evaluate(() => document.querySelectorAll("#brRoom .ld-rs:not(.free)").length === 2), 8000);
      await W.evaluate(() => document.querySelector('#brRoom [data-a="start"]').click());
      ok(await until(() => W.evaluate(() => LDU.on && LDU.mode === "online" && LDU.net && !LDU.net.spec && LDU.net.seat >= 0), 10000), "player's side: the page plays Ludo");
      A.send({ t: "bspec", room: await W.evaluate(() => LDU.net.room) });
      ok(await until(() => W.evaluate(L => { const s = document.querySelector("#ldScr .ld-info .ld-eye"), e = document.getElementById("bspEye"); return !!s && s.style.display !== "none" && /👁\s*1/.test(s.textContent) && !s.textContent.includes(L) && !(e && e.style.display !== "none"); }, LIVE), 6000), "player's side: Ludo shows '👁 1' in the mode box at the side, no pill over the board");
      await shot("08_player_ludo");
      A.send({ t: "bunspec" }); await sleep(1500);
      ok(await W.evaluate(() => { const s = document.querySelector("#ldScr .ld-info .ld-eye"); return !s || s.style.display === "none"; }), "player's side: the watcher leaves, the 👁 is gone");
      C.send({ t: "bleave" }); await sleep(1200); await W.evaluate(() => { document.getElementById("modal").classList.remove("on"); try { ldNetLeave(); } catch (e) {} });
    }

    ok(!errs.length, "no errors in the page", errs.slice(0, 6));
    ok(!/TypeError|ReferenceError|board spec/.test(srvErr), "no server errors", srvErr.slice(0, 600));
  } catch (e) { fail++; console.log("ERROR", e && e.stack || e); }
  finally { await b.close().catch(() => {}); srv.kill(); }
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
