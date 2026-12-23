#!/usr/bin/env node
// The voice chat of the Y8 PACKAGE: the age question, mute / block / report for each player:  node tools/test_y8_voice.js   (Y8_SITE=<folder made by build_y8.py>; PART=1|2|3 runs one part; OUT=<folder for pictures>)
// The real server, phone-sized Chromium pages with a fake microphone (tools/y8_voice.py and server.js "VOICE SAFETY"; the server's own test is server/test_voice_safe.js).
//  1) a 1 vs 1 match and a third player who watches it: nothing is sent or heard before the answer; "No" keeps voice off and the game goes on; "Yes" switches it on; 🔊 opens the window; mute is only mine;
//     block cuts both ways and unblock brings the call back; a report blocks; after the match the player is in "Recently talked with"; the watcher mutes ONE of the two players
//  2) a lobby, a checkers room and a 2 vs 2 room: the question on 🔊, mute / block there; the bot game's 🔊 is the plain switch as before
//  3) three reports switch the voice off for a day: the player is told so; the texts of 16 languages fit; the window on a phone held upright (the turned page), a phone and a computer
const { chromium } = require("playwright"), { spawn, execFileSync } = require("child_process"), http = require("http"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), PART = +process.env.PART || 0, OUT = process.env.OUT || "", P = (+process.env.TEST_PORT || 8840) + PART;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log("ok:", m); } else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
const until = async (fn, to = 20000, step = 250) => { const t0 = Date.now(); while (Date.now() - t0 < to) { if (await fn()) return true; await sleep(step); } return false; };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".css": "text/css", ".woff2": "font/woff2" };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8y8v-")), base = `http://localhost:${P}`, errs = [];
  let site = process.env.Y8_SITE; if (!site) { site = path.join(tmp, "y8"); execFileSync("python3", [path.join(ROOT, "tools", "build_y8.py"), site], { cwd: ROOT, stdio: "ignore" }); }
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const web = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]), f = path.join(site, u === "/" ? "index.html" : u); if (!f.startsWith(site) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => web.listen(0, r)); const wport = web.address().port;
  fs.mkdirSync(path.join(tmp, "data")); const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: path.join(tmp, "data"), BROOM_GRACE_MS: "20000", BROOM_TURN_MS: "90000" }, stdio: "ignore" });
  await until(() => fetch(base + "/api/health").then(r => r.ok).catch(() => false), 60000);
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  const mk = async (name, o = {}) => {
    const ctx = await b.newContext({ viewport: o.vp || { width: 844, height: 390 }, hasTouch: !o.desk, isMobile: !o.desk, locale: "en-US", permissions: ["microphone"], serviceWorkers: "block", deviceScaleFactor: OUT ? 2 : 1 }), p = await ctx.newPage(); p._ctx = ctx; p._name = name;
    p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 200)));
    await ctx.route(x => !/^http:\/\/localhost[:/]/.test(x.href) && !/^(data|blob):/.test(x.href), r => r.abort());
    await p.addInitScript(([n, srv, lang]) => { try { localStorage.setItem("b8guest", "1"); localStorage.setItem("b8server", JSON.stringify(srv)); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 60, lang, genderAsked: true, gender: "m", coins: 5000000, country: "UZ" })); } catch (e) {}
      const g = navigator.mediaDevices && navigator.mediaDevices.getUserMedia; window.__gum = 0; if (g) navigator.mediaDevices.getUserMedia = function (c) { window.__gum++; return g.call(navigator.mediaDevices, c); }; }, [name, base, o.lang || "en"]);
    await p.goto(`http://localhost:${wport}/index.html`, { waitUntil: "commit", referer: "https://www.y8.com/" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 }); await sleep(900);
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); window.__toasts = []; window.toast = (i, t, s) => window.__toasts.push(String(t)); });
    await p.evaluate(() => Net.ensure().then(() => Net.connect())).catch(() => {}); await sleep(500); p._uid = await p.evaluate(() => Net.id || (Net.user && Net.user.id) || "").catch(() => ""); return p;
  };
  const many = names => Promise.all(names.map(n => Array.isArray(n) ? mk(...n) : mk(n)));
  const view = p => p.evaluate(() => { const o = document.getElementById("y8V"); return o && o.classList.contains("on") ? Y8V.view : ""; });
  const tap = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel);
  const key = (p, name, a) => p.evaluate(([n, k]) => { const r = [...document.querySelectorAll("#y8V .y8vr[data-uid]")].find(x => x.querySelector("b").textContent.includes(n)); const b = r && r.querySelector(`[data-v="${k}"]`); if (b) b.click(); return !!b; }, [name, a]);
  const rows = p => p.evaluate(() => [...document.querySelectorAll("#y8V .y8vr[data-uid]")].map(r => r.querySelector("b").textContent + ":" + [...r.querySelectorAll("[data-v]")].map(b => b.dataset.v).join(",")));
  const V = p => p.evaluate(() => { const s = Voice.state(); return { ...s, elMuted: Voice.y8el ? Voice.y8el() : undefined, opp: y8vOpp() }; });
  const shot = async (p, n) => { if (OUT) await p.screenshot({ path: path.join(OUT, n + ".png") }); };
  const yes = async p => { await tap(p, '#y8V [data-v="yes"]'); await sleep(200); };
  const cs = p => p.evaluate(() => Cast.state());
  const closeW = p => tap(p, '#y8V [data-v="x"]');
  // the sound elements which carry another player's voice (the lobby and the rooms also keep a few spare ones, primed with silence: they have no _uid)
  const sounds = p => p.evaluate(() => { const all = [...document.querySelectorAll("audio")].filter(a => a.srcObject), own = all.filter(a => a._uid); return (LB || BR.R || (typeof TN !== "undefined" && TN.R) ? own : all).map(a => a.muted); });
  try {
    if (!PART || PART === 1) {
      const [A, B, W] = [await mk("Alice"), await mk("Bob"), await mk("Wendy")];
      await Promise.all([A, B].map(p => p.evaluate(() => playCity(CITIES[0]))));
      await Promise.all([A, B].map(p => p.waitForFunction(() => game && game.net && !game.net.spec && !game.over && mode === "game", null, { timeout: 70000 })));
      const room = await A.evaluate(() => game.net.room), [as, bs] = [await A.evaluate(() => game.net.seat), await B.evaluate(() => game.net.seat)]; await sleep(700);
      await W.evaluate(r => joinSpectate(r), room); await until(() => W.evaluate(r => !!(game && game.net && game.net.spec && game.net.room === r), room), 15000); await sleep(800);
      // -- before the answer
      await tap(A, "#gVoice"); await sleep(500);
      ok(await view(A) === "age", "the first tap on 🎤 asks the age", await view(A)); await shot(A, "age_844");
      ok(await A.evaluate(() => window.__gum) === 0 && !(await V(A)).on, "... and the microphone is not opened before the answer", await V(A));
      await tap(A, '#y8V [data-v="no"]'); await sleep(300);
      ok(await view(A) === "no16" && !(await V(A)).on && await A.evaluate(() => window.__gum) === 0, "\"No\": the note that voice is for 16+, voice stays off"); await closeW(A);
      ok(await A.evaluate(() => !!(game && game.net && !game.over && mode === "game")), "... the match goes on");
      await tap(A, "#gVoice"); await sleep(300); ok(await view(A) === "no16" && !(await V(A)).on, "🎤 again after \"No\": only the note"); await closeW(A);
      await tap(B, "#gVoice"); await sleep(300); ok(await view(B) === "age", "Bob's first 🎤: the question"); await yes(B);
      ok(await until(async () => (await V(B)).on && (await V(B)).mic, 10000), "\"Yes\": the microphone goes on at once", await V(B)); ok(await view(B) === "", "... and the window is closed");
      await sleep(4000); ok(!(await V(A)).on && !(await sounds(A)).length, "Alice (\"No\") does not hear Bob, no call is made", await V(A));
      ok(!(await cs(W)).heard.length, "the watcher who was not asked yet hears nothing", await cs(W));
      ok(!(await A.evaluate(() => window.__toasts)).some(t => /opponent.*mic|listen/i.test(t)), "Alice gets no \"turn your voice on\" invitation", await A.evaluate(() => window.__toasts));
      // -- Alice changes the answer (the stored "no" is removed as after 90 days)
      await A.evaluate(() => { localStorage.setItem("b8_vage", JSON.stringify({ a: 0, at: Date.now() - 91 * 864e5 })); Y8V.age = null; });
      await tap(A, "#gSpk"); await sleep(300); ok(await view(A) === "age", "three months after \"No\" the question comes again (from 🔊 too)"); await yes(A);
      ok(await until(async () => (await V(A)).on && (await V(A)).pcs === "connected", 25000), "Alice says yes: she hears Bob, who was talking already", await V(A));
      ok(await until(async () => (await rows(A)).length === 1, 6000) && /Bob.*:mute,block,rep/.test((await rows(A))[0]), "the 🔊 window lists the opponent with Mute, Block, Report", await rows(A)); await sleep(300); await shot(A, "list_844");
      ok((await sounds(A)).some(m => m === false), "the sound is on", await sounds(A));
      // -- mute: mine only
      await key(A, "Bob", "mute"); await sleep(300); ok((await sounds(A)).length && (await sounds(A)).every(m => m), "Mute: Bob is silent at Alice's", await sounds(A));
      ok((await V(B)).on && (await V(B)).pcs === "connected", "... the call itself stays (Bob is not told)", await V(B));
      await key(A, "Bob", "mute"); await sleep(300); ok((await sounds(A)).some(m => !m), "Unmute: heard again", await sounds(A));
      await tap(A, '#y8V [data-v="spk"]'); await sleep(300); ok(await A.evaluate(() => MicHub.spkOff()) && (await sounds(A)).every(m => m), "the switch \"Hear the other players\" = the old 🔊 key: off"); await tap(A, '#y8V [data-v="spk"]'); await sleep(300); ok(!(await A.evaluate(() => MicHub.spkOff())) && (await sounds(A)).some(m => !m), "... and on again", await sounds(A));
      // -- the watcher
      await closeW(A); await tap(W, "#gSpk"); await sleep(300); ok(await view(W) === "age", "the watcher's 🔊: the question"); await yes(W);
      ok(await until(async () => (await cs(W)).heard.some(h => h.seat === bs && h.pcs === "connected"), 30000), "\"Yes\": the watcher hears Bob", await cs(W));
      await until(async () => (await view(W)) === "list" && (await rows(W)).length === 2, 8000); ok((await rows(W)).length === 2, "the watcher's window lists both players", await rows(W));
      await key(W, "Bob", "mute"); await sleep(400); ok((await cs(W)).heard.filter(h => h.seat === bs).every(h => h.muted), "the watcher mutes Bob", await cs(W));
      await key(W, "Bob", "mute"); await key(W, "Alice", "mute"); await sleep(400); ok((await cs(W)).heard.filter(h => h.seat === bs).every(h => !h.muted), "... muting Alice does not touch Bob", await cs(W)); await closeW(W);
      // -- block
      await tap(A, "#gSpk"); await until(async () => (await rows(A)).length === 1, 6000); await key(A, "Bob", "block");
      ok(await until(async () => (await V(A)).pcs !== "connected" && (await V(B)).pcs !== "connected", 12000), "Block: the call ends on both phones", [await V(A), await V(B)]);
      ok(await until(async () => /unblock,rep/.test((await rows(A))[0] || ""), 6000), "the row says Unblock now", await rows(A));
      await sleep(4500); ok((await V(A)).pcs !== "connected" && (await V(B)).pcs !== "connected", "... and it does not come back by itself (Bob's page keeps trying)", [await V(A), await V(B)]);
      await tap(A, '#y8V [data-v="blocked"]'); await sleep(300); ok((await rows(A)).length === 1 && await view(A) === "blocked", "the block list has Bob", await rows(A)); await shot(A, "blocked_844"); await tap(A, '#y8V [data-v="list"]'); await sleep(500);
      await key(A, "Bob", "unblock"); await sleep(600); await closeW(A);
      if (!(await V(A)).on) { await tap(A, "#gVoice"); }
      ok(await until(async () => (await V(A)).pcs === "connected", 30000), "Unblock: they can talk again", [await V(A), await V(B)]);
      // -- report
      await tap(A, "#gSpk"); await until(async () => (await rows(A)).length === 1, 6000); await key(A, "Bob", "rep"); await sleep(300); ok(await view(A) === "why" && await A.evaluate(() => document.querySelectorAll('#y8V [data-v^="w:"]').length) === 5, "Report asks why (5 reasons)"); await shot(A, "why_844");
      ok(await A.evaluate(() => { const r = [...document.querySelectorAll('#y8V [data-v^="w:"]')].map(e => e.getBoundingClientRect()); return r.every((a, i) => r.every((b, j) => i === j || a.right + 5 <= b.left || b.right + 5 <= a.left || a.bottom + 5 <= b.top || b.bottom + 5 <= a.top)); }), "... the reasons do not touch each other");
      await tap(A, '#y8V [data-v="w:insult"]'); ok(await until(async () => await view(A) === "sent", 6000), "the report is sent: a thank-you"); await shot(A, "sent_844");
      ok(await until(async () => (await V(A)).pcs !== "connected" && (await V(B)).pcs !== "connected", 12000), "... and the two do not hear each other any more", [await V(A), await V(B)]);
      await closeW(A); await A.evaluate(() => { game.over || endGame(0, "test"); }); await B.evaluate(() => { game.over || endGame(0, "test"); }); await sleep(2500);
      await W.evaluate(() => { try { toMenu("menu"); } catch (e) {} }); await sleep(800);
      await W.evaluate(() => { Y8V.mute.clear(); y8vOpen(); }); await sleep(1200); ok((await rows(W)).some(r => /Bob.*:block,rep/.test(r)), "after the match: Settings' window has Bob in \"Recently talked with\"", await rows(W)); await shot(W, "recent_844");
      ok(await W.evaluate(() => !document.querySelector('#y8V [data-v="spk"]')), "... without the sound switch (nobody can be heard in the menu)"); await closeW(W);
      await W.evaluate(() => go("settingsScr")); await sleep(900); ok(await W.evaluate(() => { const s = document.getElementById("setVoice"); if (!s) return false; s.scrollIntoView({ block: "center" }); return s.getClientRects().length > 0; }), "Settings has the row \"Voice chat\""); await sleep(200); await shot(W, "settings_844"); await tap(W, "#setVoice button"); await sleep(500); ok(await view(W) === "list", "... and it opens the window"); await closeW(W);
    }
    if (!PART || PART === 2) {
      const [C, D, E] = [await mk("Carl"), await mk("Dina"), await mk("Egor")];
      // -- the bot: the plain switch
      await C.evaluate(() => { startGame({ mode: "bot" }); }).catch(() => {}); await sleep(1500);
      const bot = await C.evaluate(() => ({ m: mode, net: !!(game && game.net), k: y8vKey() })); if (bot.m === "game") { const s0 = await C.evaluate(() => MicHub.spkOff()); await C.evaluate(() => { y8vSpk() ? 0 : document.getElementById("gSpk").onclick(); }); ok(await C.evaluate(() => MicHub.spkOff()) !== s0 && await view(C) === "", "against the bot 🔊 is the plain switch, no window"); await C.evaluate(() => { MicHub.setSpk(false); toMenu("menu"); }); } else ok(bot.k === "", "no talk in the menu: 🔊 is not the window", bot);
      // -- lobby
      await C.evaluate(() => lobbyCreate(CITIES[0].id, [])); await C.waitForFunction(() => LB && !LB.pending && LB.code, null, { timeout: 60000 }); const code = await C.evaluate(() => LB.code);
      for (const p of [D, E]) await p.evaluate(c => lobbyJoin(c), code); await until(() => C.evaluate(() => LB && LB.players.length >= 2), 20000);
      const inLb = await C.evaluate(() => LB.players.length); ok(inLb >= 2, "the lobby has the players", inLb);
      await tap(C, "#lbMic"); await sleep(300); const q = await view(C); if (q !== "age") await C.evaluate(() => LobbyVoice.start()); await sleep(200); ok(await view(C) === "age" && await C.evaluate(() => window.__gum) === 0, "the lobby's 🎤: the question first", q); await shot(C, "lobby_age"); await yes(C);
      ok(await until(() => C.evaluate(() => LobbyVoice.state().want && LobbyVoice.state().mic), 10000), "\"Yes\": Carl talks", await C.evaluate(() => LobbyVoice.state()));
      await sleep(2500); ok(!(await D.evaluate(() => LobbyVoice.state().want)), "Dina was not asked: she hears nothing", await D.evaluate(() => LobbyVoice.state()));
      await tap(D, "#lbSpk"); await sleep(300); ok(await view(D) === "age", "the lobby's 🔊: the question"); await yes(D);
      const lcon = (p, u) => p.evaluate(u => { const s = LobbyVoice.state().peers[u]; return s ? s.pc : ""; }, u);
      const cu = await D.evaluate(() => (LB.players.find(p => /Carl/.test(p.name)) || {}).uid), du = await C.evaluate(() => (LB.players.find(p => /Dina/.test(p.name)) || {}).uid);
      ok(await until(async () => await lcon(D, cu) === "connected", 25000), "\"Yes\": Dina hears Carl", await D.evaluate(() => LobbyVoice.state()));
      if (await view(D) !== "list") await D.evaluate(() => y8vOpen()); await until(async () => (await rows(D)).length >= 1, 6000); ok((await rows(D)).some(r => /Carl.*mute,block,rep/.test(r)), "the lobby's window lists the others", await rows(D)); await shot(D, "lobby_list");
      await key(D, "Carl", "mute"); await sleep(400); ok((await sounds(D)).length && (await sounds(D)).every(m => m), "mute in the lobby", await sounds(D)); await key(D, "Carl", "mute"); await sleep(300); ok((await sounds(D)).some(m => !m), "unmute", await sounds(D));
      await key(D, "Carl", "block"); ok(await until(async () => await lcon(D, cu) !== "connected" && await lcon(C, du) !== "connected", 15000), "block in the lobby: both ends are cut", [await lcon(D, cu), await lcon(C, du)]);
      await sleep(3500); ok(await lcon(D, cu) !== "connected", "... it stays cut"); await until(async () => (await rows(D)).some(r => /unblock/.test(r)), 5000); await key(D, "Carl", "unblock"); await sleep(400); await closeW(D);
      ok(await until(async () => await lcon(D, cu) === "connected", 30000), "unblock: heard again", await D.evaluate(() => LobbyVoice.state()));
      for (const p of [C, D, E]) await p.evaluate(() => { try { lbDrop(); } catch (e) {} try { toMenu("menu"); } catch (e) {} }); await sleep(1200);
      // -- a checkers room
      await C.evaluate(() => { toMenu("mini"); shRoomOpen("shashka"); }); await sleep(900); await tap(C, '#brRoom [data-a="create"]'); await until(() => C.evaluate(() => /^[A-Z2-9]{4}$/.test((document.querySelector("#brRoom .tn-codev") || {}).textContent || "")), 8000); const rc = await C.evaluate(() => document.querySelector("#brRoom .tn-codev").textContent);
      await E.evaluate(() => shRoomOpen("shashka")); await sleep(600); await E.evaluate(c => { document.querySelector("#brRoom .tn-code").value = c; document.querySelector('#brRoom [data-a="join"]').click(); }, rc); await until(() => C.evaluate(() => BR.R && BR.R.seats.filter(Boolean).length === 2), 8000);
      for (let i = 0; i < 3 && !(await C.evaluate(() => !!(BR.R && BR.R.state === "run"))); i++) { await tap(C, '#brRoom [data-a="start"]'); await sleep(1500); } ok(await C.evaluate(() => BR.R && BR.R.state === "run"), "checkers: the match starts");
      const rv = p => p.evaluate(() => RV.state()); await C.evaluate(() => { shVoiceBtn("mic"); }); ok(await until(async () => (await rv(C)).want, 8000), "Carl (answered already) talks on the checkers screen", await rv(C)); await sleep(2500);
      ok(!(await rv(E)).want && !(await sounds(E)).length, "Egor was not asked: nothing is heard", await rv(E)); await tap(E, '#shScr [data-a="spk"]'); await sleep(300); ok(await view(E) === "age", "the checkers screen's 🔊: the question"); await shot(E, "checkers_age"); await yes(E);
      ok(await until(async () => (await rv(E)).peers.some(p => p.live), 25000), "\"Yes\": Egor hears Carl", await rv(E)); await until(async () => (await rows(E)).length === 1, 6000); await shot(E, "checkers_list");
      const hit = await E.evaluate(() => { const b = document.querySelector('#y8V [data-v="mute"]').getBoundingClientRect(), e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!(e && e.closest("#y8V")); }); ok(hit, "the window is above the checkers screen");
      await key(E, "Carl", "mute"); await sleep(1300); ok((await sounds(E)).length && (await sounds(E)).every(m => m), "mute in the room (and it stays)", await sounds(E)); await key(E, "Carl", "mute"); await sleep(300);
      await key(E, "Carl", "block"); ok(await until(async () => !(await rv(E)).peers.some(p => p.live) && !(await rv(C)).peers.some(p => p.live), 15000), "block in the room: both ends are cut", [await rv(E), await rv(C)]); await until(async () => (await rows(E)).some(r => /unblock/.test(r)), 5000);
      await sleep(2500); await key(E, "Carl", "unblock"); await sleep(300); await closeW(E); ok(await until(async () => (await rv(E)).peers.some(p => p.live), 30000), "unblock: heard again", [await rv(E), await rv(C)]);
      // -- a 2 vs 2 room (the same voice module, its own kind of message)
      for (const p of [C, E]) await p.evaluate(() => { try { RV.stop(); } catch (e) {} try { shLeaveOnline(); } catch (e) {} try { brClose(); } catch (e) {} document.querySelectorAll(".sh-ov.on,#shScr.on").forEach(e => e.classList.remove("on")); toMenu("menu"); }); await sleep(1500);
      await C.evaluate(() => { toMenu("mini"); tnOpen(); }); await sleep(900); await tap(C, '#tnRoom [data-a="create"]'); await until(() => C.evaluate(() => !!(TN.R && TN.R.code)), 8000); const tc = await C.evaluate(() => TN.R && TN.R.code);
      await E.evaluate(c => { toMenu("mini"); tnOpen(c); }, tc); await sleep(900); if (!(await E.evaluate(() => !!TN.R))) await E.evaluate(c => { const i = document.querySelector("#tnRoom .tn-code"); if (i) i.value = c; const j = document.querySelector('#tnRoom [data-a="join"]'); if (j) j.click(); }, tc);
      ok(await until(() => E.evaluate(() => !!TN.R), 8000), "2 vs 2: both are in the room", tc); await C.evaluate(() => RV.start()); await sleep(600); await E.evaluate(() => RV.start("listen"));
      ok(await until(async () => (await rv(E)).peers.some(p => p.live), 25000), "2 vs 2: Egor hears Carl", await rv(E)); await E.evaluate(() => y8vOpen()); await until(async () => (await rows(E)).length === 1, 6000);
      await key(E, "Carl", "mute"); await sleep(400); ok((await sounds(E)).length && (await sounds(E)).every(m => m), "mute", await sounds(E)); await key(E, "Carl", "mute"); await key(E, "Carl", "block"); ok(await until(async () => !(await rv(E)).peers.some(p => p.live) && !(await rv(C)).peers.some(p => p.live), 15000), "block: cut", await rv(E));
      await until(async () => (await rows(E)).some(r => /unblock/.test(r)), 5000); await key(E, "Carl", "unblock"); await sleep(300); await closeW(E); ok(await until(async () => (await rv(E)).peers.some(p => p.live), 30000), "unblock: heard again", [await rv(E), await rv(C)]);
    }
    if (!PART || PART === 3) {
      const T = await mk("Tom"), R = [await mk("Rae"), await mk("Ron"), await mk("Ria")]; const uid = p => p.evaluate(() => Net.uid || (Net.me && Net.me.id) || Net.id);
      const api = (p, u, body) => p.evaluate(([u, b]) => Net.api(u, b), [u, body]);
      // three players who really talked with Tom in one lobby
      await T.evaluate(() => lobbyCreate(CITIES[0].id, [])); await T.waitForFunction(() => LB && !LB.pending && LB.code, null, { timeout: 60000 }); const code = await T.evaluate(() => LB.code); let n = 0, tu = "";
      for (const p of R) {
        await p.evaluate(c => lobbyJoin(c), code); await p.waitForFunction(() => LB && !LB.pending && LB.players.length > 1, null, { timeout: 30000 }).catch(() => {}); tu = await p.evaluate(() => (LB.players.find(x => /Tom/.test(x.name)) || {}).uid);
        if (!n) { await T.evaluate(() => { y8vAnswer(true); LobbyVoice.start(); }); } await p.evaluate(() => { y8vAnswer(true); LobbyVoice.spk(); if (!LobbyVoice.state().want) LobbyVoice.start("listen"); });
        ok(await until(() => p.evaluate(u => (LobbyVoice.state().peers[u] || {}).pc === "connected", tu), 25000), p._name + " hears Tom", await p.evaluate(() => LobbyVoice.state()));
        await p.evaluate(() => y8vOpen()); await until(async () => (await rows(p)).length >= 1, 6000); await key(p, "Tom", "rep"); await sleep(200); await tap(p, '#y8V [data-v="w:hate"]'); ok(await until(async () => await view(p) === "sent", 6000), p._name + " reports Tom"); n++;
        ok((await view(T)) === (n === 3 ? "ban" : "") || await until(async () => (await view(T)) === (n === 3 ? "ban" : ""), 6000), n < 3 ? "... Tom's voice still works" : "the third report: Tom is told that his voice chat is off", await view(T)); await closeW(p); await p.evaluate(() => { try { lbDrop(); } catch (e) {} }); await sleep(500);
      }
      await shot(T, "ban_844"); const bt = await T.evaluate(() => document.querySelector("#y8V .y8vt").textContent); ok(/\d/.test(bt) && !/\{0\}|Invalid/.test(bt), "... until when", bt); await closeW(T);
      ok(!(await T.evaluate(() => LobbyVoice.state().want)), "his microphone is off"); await T.evaluate(() => LobbyVoice.start()); await sleep(300); ok(await view(T) === "ban" && !(await T.evaluate(() => LobbyVoice.state().want)), "his 🎤: the same note, no voice"); await closeW(T); await T.evaluate(() => { try { lbDrop(); } catch (e) {} });
      // -- the window's size, 16 languages, three screens
      const sizes = async (p, tag) => {
        const bad = await p.evaluate(async () => {
          const out = [], keep = LANG, P0 = [{ uid: "a1", name: "Maximiliano Fernández", avatar: 3, frame: "", b: 0 }, { uid: "a2", name: "Bob", avatar: 5, frame: "", b: 1 }, { uid: "a3", name: "Мирзаахмедова Гульнора", avatar: 7, frame: "", b: 0 }], S = [Y8V.ps, Y8V.recent, Y8V.blocked, Y8V.at, window.y8vKey];
          const wait = ms => new Promise(r => setTimeout(r, ms));
          for (const l of Object.keys(Y8V_TXT)) {
            LANG = l; Y8V.ps = P0; Y8V.recent = [P0[0]]; Y8V.blocked = [P0[1]]; Y8V.ban = Date.now() + 864e5;
            for (const v of ["age", "no16", "list", "blocked", "why", "sent", "ban"]) {
              Y8V.at = Date.now(); y8vShow(v, P0[0]); await wait(20); const o = document.getElementById("y8V"), bx = o.querySelector(".y8vb"), W = o.clientWidth, H = o.clientHeight;
              if (bx.offsetWidth > W || bx.offsetHeight > H || bx.offsetTop < 0 || bx.offsetLeft < 0) out.push(l + "/" + v + ": box " + [bx.offsetLeft, bx.offsetTop, bx.offsetWidth, bx.offsetHeight, W, H]);
              if (bx.scrollWidth > bx.clientWidth + 1) out.push(l + "/" + v + ": wider than the box");
              for (const e of o.querySelectorAll(".btn,.y8vk span,h2")) if (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 6) out.push(l + "/" + v + ": cut: " + e.textContent.slice(0, 30) + " " + [e.scrollWidth, e.clientWidth, e.scrollHeight, e.clientHeight]);
              const vis = o.querySelector(".y8vc"); if (vis.clientHeight < Math.min(90, vis.scrollHeight)) out.push(l + "/" + v + ": the list has only " + vis.clientHeight + " px");
            }
          }
          LANG = keep; Y8V.ps = S[0]; Y8V.recent = S[1]; Y8V.blocked = S[2]; Y8V.ban = 0; y8vHide(); return out;
        });
        ok(!bad.length, `${tag}: every text of 16 languages fits in the window`, bad.slice(0, 12));
      };
      await sizes(R[0], "844x390"); const U = await mk("Uma", { vp: { width: 390, height: 844 } }), S = await mk("Sam", { vp: { width: 1280, height: 800 }, desk: true }), Z = await mk("Zed", { vp: { width: 667, height: 375 } });
      await sizes(U, "390x844 (turned page)"); await sizes(S, "1280x800"); await sizes(Z, "667x375");
      for (const [p, t] of [[U, "390"], [S, "1280"], [Z, "667"]]) for (const [l, v] of [["de", "list"], ["uz", "age"], ["ar", "list"], ["ru", "why"]]) { await p.evaluate(([l, v]) => { LANG = l; const X = (u, n, b) => ({ uid: u, name: n, avatar: 4, frame: "", b }); Y8V.ps = [X("a1", "Maximiliano Fernández", 0), X("a2", "Bob", 1)]; Y8V.recent = [X("a3", "Dina", 0)]; Y8V.at = Date.now() + 5000; y8vShow(v, Y8V.ps[0]); }, [l, v]); await sleep(150); await shot(p, `${t}_${l}_${v}`); }
      await S.evaluate(() => { LANG = "en"; y8vShow("age"); }); await S.keyboard.press("Escape"); await sleep(150); ok(await view(S) === "", "Escape closes the window"); ok(await S.evaluate(() => localStorage.getItem("b8_vage")) === null, "... without an answer: it is asked again next time");
    }
  } catch (e) { fail++; console.log("FAIL: the test stopped:", e.stack.slice(0, 700)); }
  ok(!errs.length, "no page errors", errs.slice(0, 6));
  await b.close(); srv.kill(); web.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  console.log(`test_y8_voice${PART ? " part " + PART : ""}: ${pass} ok, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
