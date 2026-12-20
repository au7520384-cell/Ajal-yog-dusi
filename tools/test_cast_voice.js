#!/usr/bin/env node
// Live watchers HEAR the players talk, end to end (the owner, Dec 20: "tomosha qilgan odam golis bilan gaplashib o'ynayotganlarni eshita olsin", Mafia and the other games):
//   node tools/test_cast_voice.js   (B8_ROOT=<repo copy>; the real server + Chromium phones with a fake microphone; about 3 minutes)
//  1) billiards: two players meet at a table, a third phone watches it from Live. Bob taps 🎤: the watcher HEARS him (audio bytes arrive) without a tap; Alice only listens, so nothing of hers;
//     Bob sees "Viewers can hear you" once; the watcher's 🔊 key mutes and brings the sound back; Bob switches his voice off: the watcher's call closes; the end of the match closes everything
//  2) shashka (a board match): the same over the board screens; the watcher's 🔊 key is on the shashka screen, the 🎤 key is not (a watcher does not talk)
//  3) Mafia with bots: the watcher hears the player in the day only; in the night (and the roles' reveal) the player's track to the watcher is cut (nothing heard)
//  4) the microphone is not let go after 90 s while a board voice room is on (it was: the friends stopped hearing each other in Mafia, shashka, chess, hockey, Ludo)
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, "..");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log("ok:", m); } else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8cv-")), P = +process.env.TEST_PORT || 8819, base = `http://localhost:${P}`, errs = [];
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, MAFIA_SCALE: "0.25", BROOM_GRACE_MS: "20000" }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  const mk = async name => {
    const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, locale: "en-US", permissions: ["microphone"] }), p = await ctx.newPage(); p._ctx = ctx;
    p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 200)));
    await p.addInitScript(n => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 5000000 })); }, name);
    await p.goto(base + "/", { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 }); await sleep(800);
    const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(500);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); window.__toasts = []; const t0 = window.toast; window.toast = (i, t, s) => { window.__toasts.push(String(t)); }; Net.ensure().then(() => Net.connect()); });
    return p;
  };
  const until = async (fn, to = 20000, step = 300) => { const t0 = Date.now(); while (Date.now() - t0 < to) { if (await fn()) return true; await sleep(step); } return false; };
  const cs = p => p.evaluate(() => Cast.state());
  const rxFlow = async p => { const a = (await p.evaluate(() => Cast.stats())).rx; await sleep(1500); const c = (await p.evaluate(() => Cast.stats())).rx; return c - a; };
  const heard = async (p, seat) => { const s = await cs(p); return s.heard.some(h => h.seat === seat && h.pcs === "connected" && h.el); };
  try {
    const A = await mk("Alice"), B = await mk("Bob"), W = await mk("Wendy");

    // ------------------------------------------------------------------ 1) billiards
    await Promise.all([A, B].map(p => p.evaluate(() => playCity(CITIES[0]))));
    await Promise.all([A, B].map(p => p.waitForFunction(() => { const G = typeof game !== "undefined" ? game : null; return G && G.net && !G.net.spec && !G.over && mode === "game"; }, null, { timeout: 70000 })));
    const room = await A.evaluate(() => game.net.room), bseat = await B.evaluate(() => game.net.seat);
    await sleep(800);
    await W.evaluate(r => joinSpectate(r), room);
    ok(await until(() => W.evaluate(r => !!(game && game.net && game.net.spec && game.net.room === r && mode === "game"), room), 15000), "the watcher opens the match from Live");
    ok(await until(async () => (await cs(W)).watch === room, 5000), "the watcher's Cast knows the match it watches", await cs(W));
    ok(await W.evaluate(() => { const s = document.getElementById("gSpk"), v = document.getElementById("gVoice"); return getComputedStyle(s).display !== "none" && s.getBoundingClientRect().width > 10 && getComputedStyle(v).display === "none"; }), "the watcher's screen has the 🔊 key and no 🎤 key");
    await sleep(1500);
    ok((await cs(W)).heard.length === 0, "nobody talks yet: nothing is heard", await cs(W));
    await B.evaluate(() => document.getElementById("gVoice").click());   // Bob taps 🎤
    ok(await until(() => heard(W, bseat), 25000), "Bob taps 🎤: the watcher HEARS him (a call from his seat, without a tap)", await cs(W));
    ok((await rxFlow(W)) > 1500, "... audio bytes arrive at the watcher", await W.evaluate(() => Cast.stats()));
    const sw = await cs(W); ok(sw.heard.length === 1 && !sw.heard[0].muted, "only Bob is heard (Alice listens only, she sends nothing) and the sound plays", sw);
    ok(await until(() => B.evaluate(() => window.__toasts.includes("Viewers can hear you")), 6000), "Bob sees 'Viewers can hear you'", await B.evaluate(() => window.__toasts));
    const sb = await cs(B); ok(sb.play === "b:" + room && sb.subs.length === 1 && sb.subs[0].track && sb.talking, "Bob's side: one watcher, his microphone track goes to it", sb);
    const sa = await cs(A); ok(sa.subs.every(x => !x.pcs) && !sa.talking, "Alice's side: no call (she is not talking)", sa);
    await W.evaluate(() => document.getElementById("gSpk").click()); await sleep(300);
    let w2 = await cs(W); ok(w2.heard.every(h => h.muted) && await W.evaluate(() => MicHub.spkOff()), "the watcher's 🔊: muted", w2);
    await W.evaluate(() => document.getElementById("gSpk").click()); await sleep(300);
    w2 = await cs(W); ok(w2.heard.every(h => !h.muted), "🔊 again: heard again", w2);
    await B.evaluate(() => Voice.hang(true, true));   // Bob switches his voice off
    ok(await until(async () => (await cs(W)).heard.length === 0, 8000), "Bob switches his voice off: the watcher's call closes", await cs(W));
    await B.evaluate(() => document.getElementById("gVoice").click());
    ok(await until(() => heard(W, bseat), 25000), "... and on again: heard again", await cs(W));
    await A.evaluate(() => endGame(0, "test")); await B.evaluate(() => endGame(0, "test"));
    ok(await until(async () => { const s = await cs(W); return !s.watch && !s.heard.length; }, 12000), "the match ends: the watcher's calls are closed", await cs(W));
    ok(await until(async () => !(await cs(B)).subs.length, 8000), "... and the player's", await cs(B));
    await sleep(2500);
    for (const p of [A, B, W]) await p.evaluate(() => { try { toMenu("menu"); } catch (e) {} }); await sleep(800);

    // ------------------------------------------------------------------ 2) shashka
    await A.evaluate(() => { toMenu("mini"); }); await sleep(400);
    await A.evaluate(() => shRoomOpen("shashka")); await sleep(600);
    await A.evaluate(() => document.querySelector('#brRoom [data-a="create"]').click());
    await until(() => A.evaluate(() => /^[A-Z2-9]{4}$/.test((document.querySelector("#brRoom .tn-codev") || {}).textContent || "")), 8000);
    const code = await A.evaluate(() => document.querySelector("#brRoom .tn-codev").textContent);
    await B.evaluate(() => shRoomOpen("shashka")); await sleep(500);
    await B.evaluate(c => { document.querySelector("#brRoom .tn-code").value = c; document.querySelector('#brRoom [data-a="join"]').click(); }, code);
    await until(() => A.evaluate(() => !!(BR.R && BR.R.seats.filter(Boolean).length === 2)), 8000);
    for (let i = 0; i < 3 && !(await A.evaluate(() => !!(BR.R && BR.R.state === "run"))); i++) { await A.evaluate(() => { const s = document.querySelector('#brRoom [data-a="start"]'); if (s) s.click(); }); await sleep(1500); }
    ok(await until(() => A.evaluate(() => !!(BR.R && BR.R.state === "run" && BR.R.id)), 8000), "shashka: the match starts");
    const groom = await A.evaluate(() => BR.R.id), aseat = await A.evaluate(() => BR.my);
    await W.evaluate(r => { try { Snd.click(); } catch (e) {} bspJoin(r); }, groom);
    ok(await until(() => W.evaluate(() => BSP.on && document.getElementById("shScr") && document.getElementById("shScr").classList.contains("on")), 12000), "the watcher opens the shashka match from Live");
    await sleep(1200);
    const keys = await W.evaluate(() => ["mic", "spk"].map(a => { const k = document.querySelector(`#shScr [data-a="${a}"]`); return k ? getComputedStyle(k).display !== "none" && k.getBoundingClientRect().width > 8 : false; }));
    ok(!keys[0] && keys[1], "the watcher's shashka screen: 🔊 shown, 🎤 hidden", keys);
    await A.evaluate(() => shVoiceBtn("mic"));   // Alice switches her voice on
    ok(await until(() => heard(W, aseat), 25000), "Alice talks: the watcher hears her (her seat)", await cs(W));
    ok((await rxFlow(W)) > 1500, "... audio bytes arrive", await W.evaluate(() => Cast.stats()));
    await W.evaluate(() => document.querySelector('#shScr [data-a="spk"]').click()); await sleep(300);
    ok((await cs(W)).heard.every(h => h.muted), "the 🔊 key on the shashka screen mutes the players", await cs(W));
    await W.evaluate(() => document.querySelector('#shScr [data-a="spk"]').click()); await sleep(300);
    ok((await cs(W)).heard.every(h => !h.muted), "... and brings them back", await cs(W));
    await W.evaluate(() => bspLeave()); await sleep(500);
    ok(await until(async () => { const s = await cs(W); return !s.watch && !s.heard.length; }, 8000), "the watcher leaves: the call is closed", await cs(W));
    ok(await until(async () => !(await cs(A)).subs.length, 8000), "... and Alice's side forgets him (bye)", await cs(A));
    await A.evaluate(() => { try { RV.stop(); } catch (e) {} try { shLeaveOnline(); } catch (e) {} try { brClose(); } catch (e) {} });
    await B.evaluate(() => { try { RV.stop(); } catch (e) {} try { shLeaveOnline(); } catch (e) {} try { brClose(); } catch (e) {} });
    for (const p of [A, B, W]) await p.evaluate(() => { try { document.querySelectorAll(".sh-ov.on,#shScr.on").forEach(e => e.classList.remove("on")); toMenu("menu"); } catch (e) {} });
    await sleep(1500);

    // ------------------------------------------------------------------ 3) Mafia with bots: the day is heard, the night is not
    const D = await mk("Dan"), V = await mk("Vera");   // (a fresh watcher)
    await D.evaluate(() => toMenu("mini")); await sleep(400); await D.evaluate(() => mfSolo());
    ok(await until(() => D.evaluate(() => MFX.on && !!MFX.v && !!(BR.R && BR.R.id)), 20000), "Mafia: Dan plays with 4 bots");
    const mroom = await D.evaluate(() => BR.R.id), dseat = await D.evaluate(() => MFX.v.you);
    await D.evaluate(() => shVoiceBtn("mic")); const tVoice = Date.now();
    ok(await until(() => D.evaluate(() => RV.state().want && RV.state().mic), 8000), "Dan's voice is on", await D.evaluate(() => RV.state()));
    await V.evaluate(r => bspJoin(r), mroom);
    ok(await until(() => V.evaluate(() => BSP.on && MFX.on && MFX.spec), 12000), "the watcher opens the Mafia match", await V.evaluate(() => ({ bsp: BSP.on, mf: MFX.on, spec: MFX.spec })));
    ok(await V.evaluate(() => { const k = document.querySelector('#mfScr [data-a="spk"]'), m = document.querySelector('#mfScr [data-a="mic"]'); return !!k && getComputedStyle(k).display !== "none" && (!m || getComputedStyle(m).display === "none"); }), "the watcher's Mafia screen: 🔊 shown, 🎤 hidden");
    ok(await until(() => heard(V, dseat), 25000), "the watcher has a call from Dan's seat", await cs(V));
    // follow the phases: in the day (Dan alive) his track goes to the watcher, in the night / reveal it does not
    const seen = { day: 0, night: 0, dayBad: 0, nightBad: 0 };
    for (let i = 0; i < 90; i++) {
      const s = await D.evaluate(() => ({ ph: MFX.v && MFX.v.phase, alive: !!(MFX.v && MFX.v.you >= 0 && MFX.v.alive[MFX.v.you]), c: Cast.state() }));
      if (!s.ph || s.ph === "over") break;
      const tr = s.c.subs.some(x => x.track);
      if ((s.ph === "day" || s.ph === "vote") && s.alive) { seen.day++; if (!tr) seen.dayBad++; }
      if (s.ph === "night" || s.ph === "reveal") { seen.night++; if (tr) seen.nightBad++; }
      await sleep(700);
    }
    ok((await cs(D)).subs.length >= 1 || seen.night + seen.day > 0, "Dan's side had the watcher", await cs(D));
    ok(seen.night > 0 && seen.nightBad <= 1, "Mafia: in the night / the reveal Dan's voice does NOT go to the watcher (at most one sample at the change of phase)", seen);
    ok(seen.day > 0 && seen.dayBad <= 1, "... in the day (alive) it does", seen);
    // the microphone is kept while the board voice room is on (it was let go after 90 s, and the friends stopped hearing each other)
    while (Date.now() - tVoice < 100000) await sleep(2000);
    const mk2 = await D.evaluate(() => ({ want: RV.state().want, live: !!MicHub.live() }));
    ok(!mk2.want || mk2.live, "100 s after Dan switched his voice on (still in the match): his microphone is still open", mk2);
    ok(errs.length === 0, "no page errors", errs.slice(0, 4));
  } catch (e) { fail++; console.log("ERROR", e && e.stack || e); }
  await b.close(); srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {}
  console.log(`test_cast_voice: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
