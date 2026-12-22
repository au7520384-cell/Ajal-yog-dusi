#!/usr/bin/env node
// The microphone in an online Ludo match, end to end (the owner, Dec 11: "Mikrafoni ishlaydi aa" = "does the microphone work?"):
//   node tools/test_ludo_voice.js   (B8_ROOT=<repo copy>; the real server + Chromium phones with a fake microphone, 915 x 412; about 2 minutes)
//  1) two phones in a friendly room (the code), Start: on the Ludo screen a FINGER on 🎤 starts the voice; the other phone (speaker on) joins as a listener by itself
//     and HEARS it (audio bytes arrive); it taps 🎤 too and is heard back; the speaker key mutes its playback and brings it back; the mic key mutes / unmutes
//  2) a room of four with three phones (the fourth seat a bot): one talks, BOTH others hear it; another talks, the first hears it (every phone calls every phone)
//  3) a match against bots on one phone has no mic / speaker keys (nobody to talk to)
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, "..");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log("ok:", m); } else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8ldv-")), P = +process.env.TEST_PORT || 8817, base = `http://localhost:${P}`, errs = [];
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp, LUDO_SCALE: "0.5", BROOM_GRACE_MS: "20000" }, stdio: "ignore" }); await sleep(2500);
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  const mk = async name => {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, locale: "en-US", deviceScaleFactor: 1, permissions: ["microphone"] }), p = await ctx.newPage(); p._ctx = ctx;
    p.on("pageerror", e => errs.push(name + ": " + e.message.slice(0, 240)));
    await p.addInitScript(n => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: n, tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 50000 })); }, name);
    await p.goto(base + "/", { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 }); await sleep(800);
    const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(500);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); try { checkAch(); } catch (e) {} }); await sleep(900);
    await p.evaluate(() => { window.__toasts = []; window.toast = (i, t) => { window.__toasts.push(String(t)); }; Net.ensure().then(() => Net.connect()); });
    p._name = name; return p;
  };
  const until = async (fn, to = 15000, step = 200) => { const t0 = Date.now(); while (Date.now() - t0 < to) { if (await fn()) return true; await sleep(step); } return false; };
  // a finger on a key of the Ludo screen: what is under the point gets the pointerdown (as on a phone)
  const finger = (p, a) => p.evaluate(a => { const k = document.querySelector(`#ldScr [data-a="${a}"]`); if (!k) return "none"; const r = k.getBoundingClientRect(); if (r.width < 10) return "hidden"; const x = r.left + r.width / 2, y = r.top + r.height / 2, el = document.elementFromPoint(x, y); if (!el || !(el === k || k.contains(el))) return "covered";
    el.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 62, clientX: x, clientY: y, bubbles: true, cancelable: true })); el.dispatchEvent(new PointerEvent("pointerup", { pointerId: 62, clientX: x, clientY: y, bubbles: true, cancelable: true })); return "ok"; }, a);
  const st = p => p.evaluate(() => RV.state()), rx = p => p.evaluate(() => RV.stats()).then(s => s.rx), keys = p => p.evaluate(() => ["mic", "spk"].map(a => { const k = document.querySelector(`#ldScr [data-a="${a}"]`); return k ? { vis: getComputedStyle(k).display !== "none" && k.getBoundingClientRect().width > 10, cls: k.className, txt: k.textContent } : null; }));
  // a friendly room of n seats: the host makes it, the others type the code, Start (twice when seats are free: the bots fill them)
  const room = async (host, guests, n) => {
    await host.evaluate(() => { toMenu("mini"); ldPick(); }); await sleep(600);
    await host.evaluate(() => document.querySelector('#mExtra [data-id="online"]').click()); await sleep(800);
    await host.evaluate(() => document.querySelector('#ldModes [data-gm="quick"]').click()); await sleep(500);
    await host.evaluate(n => document.querySelector(`#brRoom [data-ldn="${n}"]`).click(), String(n)); await sleep(200);
    await host.evaluate(() => { tcPickFor = () => 0; tcGate = async () => true; document.querySelector('#brRoom [data-a="create"]').click(); });   // (a room without a stake, as the portals and older app versions make it: only there bots fill the free seats)
    await until(() => host.evaluate(() => /^[A-Z2-9]{4}$/.test((document.querySelector("#brRoom .tn-codev") || {}).textContent || "")), 8000);
    const code = await host.evaluate(() => document.querySelector("#brRoom .tn-codev").textContent);
    for (const g of guests) { await g.evaluate(() => toMenu("menu")); await sleep(400); await g.evaluate(() => document.getElementById("codeBtn").click()); await sleep(500);
      await g.evaluate(c => { document.querySelector("#brRoom .tn-code").value = c.toLowerCase(); document.querySelector('#brRoom [data-a="join"]').click(); }, code); }
    await until(async () => (await Promise.all([host, ...guests].map(p => p.evaluate(() => document.querySelectorAll("#brRoom .ld-rs:not(.free)").length)))).every(k => k === guests.length + 1), 10000);
    for (let i = 0; i < 3; i++) {
      await host.evaluate(() => { const s = document.querySelector('#brRoom [data-a="start"]'); if (s) s.click(); });
      if (await until(async () => (await Promise.all([host, ...guests].map(p => p.evaluate(() => LDU.on && LDU.mode === "online" && !!LDU.net)))).every(Boolean), 6000)) return code;
    }
    return code;
  };
  try {
    const A = await mk("Alice"), B = await mk("Bob");

    // ------------------------------------------------------------------ 1) two phones
    await room(A, [B], 2);
    ok(await until(async () => (await Promise.all([A, B].map(p => p.evaluate(() => LDU.on && LDU.mode === "online" && document.getElementById("ldScr").classList.contains("on"))))).every(Boolean), 10000), "two phones: Start opens the online Ludo screen on both");
    await sleep(800);
    { const k = await Promise.all([A, B].map(keys)); ok(k.every(x => x[0] && x[0].vis && x[1] && x[1].vis), "the Ludo screen shows 🎤 and 🔊 on both phones", k); }
    ok(!(await st(A)).want && !(await st(B)).want, "nobody talks before a tap (the microphone is not opened by itself)");
    ok(await finger(A, "mic") === "ok", "Alice's finger reaches 🎤 on the Ludo screen");
    ok(await until(async () => { const s = await st(A); return s.want && s.mic && !s.listenOnly; }, 8000), "...her voice starts (the microphone is open)", await st(A));
    ok(await until(async () => (await st(B)).want, 8000), "Bob (speaker on) joins as a listener by himself, without a tap", await st(B));
    ok(await until(async () => (await Promise.all([A, B].map(p => p.evaluate(() => RV.state().peers.some(x => x.live))))).every(Boolean), 15000), "the two phones are connected (a call)");
    ok(await until(async () => (await rx(B)) > 800, 12000), "Bob HEARS Alice: her audio arrives on his phone", await B.evaluate(() => RV.stats()));
    { const s = await st(B); ok(s.listenOnly && !s.mic, "Bob only listens (his microphone is not opened without his tap)", s); }
    ok(await finger(B, "mic") === "ok" && await until(async () => { const s = await st(B); return s.mic && !s.listenOnly; }, 8000), "Bob taps 🎤: now he talks too");
    ok(await until(async () => (await rx(A)) > 800, 12000), "Alice HEARS Bob: audio arrives both ways", await A.evaluate(() => RV.stats()));
    { const k0 = await keys(A); await finger(A, "mic"); const s = await st(A), k1 = await keys(A); ok(s.muted && k1[0].cls !== k0[0].cls, "Alice's 🎤 key mutes her (the key changes)", { s, k0, k1 });
      const t0 = (await A.evaluate(() => RV.stats())).tx; await sleep(1500); const t1 = (await A.evaluate(() => RV.stats())).tx;
      await finger(A, "mic"); const s2 = await st(A); ok(!s2.muted && s2.mic, "...and a second tap unmutes her", s2);
      const t2 = (await A.evaluate(() => RV.stats())).tx; await sleep(1500); const t3 = (await A.evaluate(() => RV.stats())).tx; ok(t3 - t2 > 300, "...her voice goes out again after the unmute", { muted: t1 - t0, on: t3 - t2 }); }
    { await finger(B, "spk"); const m = await B.evaluate(() => ({ off: MicHub.spkOff(), els: [...document.querySelectorAll("audio")].filter(a => a._uid).map(a => a.muted) })), k = await keys(B);
      ok(m.off && m.els.length && m.els.every(Boolean), "Bob's 🔊 key turns the friend's voice off (his player is muted)", { m, k });
      await finger(B, "spk"); const m2 = await B.evaluate(() => ({ off: MicHub.spkOff(), els: [...document.querySelectorAll("audio")].filter(a => a._uid).map(a => a.muted) }));
      ok(!m2.off && m2.els.length && m2.els.every(x => !x), "...a second tap brings it back", m2); }
    { const r0 = await rx(B); await sleep(2000); const r1 = await rx(B); ok(r1 - r0 > 300, "the voice keeps coming while the match goes on (2 s later still arriving)", { r0, r1 }); }
    // leave: both back to the menu, the calls are hung up
    for (const p of [A, B]) await p.evaluate(() => { try { ldClose(); } catch (e) {} try { shLeaveOnline(); } catch (e) {} });
    await sleep(1500);

    // ------------------------------------------------------------------ 2) a room of four, three phones (the fourth seat a bot)
    const C = await mk("Cora");
    for (const p of [A, B, C]) await p.evaluate(() => { try { RV.stop(); } catch (e) {} });
    await room(A, [B, C], 4);
    ok(await until(async () => (await Promise.all([A, B, C].map(p => p.evaluate(() => LDU.on && LDU.mode === "online" && !!LDU.net)))).every(Boolean), 12000), "three phones in a room of four: the Ludo screen on all three");
    { const n = await A.evaluate(() => LDU.G && LDU.G.n); ok(n === 4, "...four seats (the free one is a bot)", n); }
    await sleep(800);
    await finger(A, "mic");
    ok(await until(async () => (await Promise.all([B, C].map(st))).every(s => s.want), 8000), "Alice taps 🎤: Bob and Cora both join as listeners");
    ok(await until(async () => (await Promise.all([B, C].map(rx))).every(r => r > 800), 15000), "Bob AND Cora hear Alice", await Promise.all([B, C].map(p => p.evaluate(() => RV.stats()))));
    await finger(C, "mic");
    ok(await until(async () => { const s = await st(C); return s.mic && !s.listenOnly; }, 8000), "Cora taps 🎤: she talks too");
    { const a0 = await rx(A), b0 = await rx(B); await sleep(2500); const a1 = await rx(A), b1 = await rx(B);
      ok(a1 - a0 > 800 && b1 - b0 > 800, "Alice and Bob hear Cora (and Bob still hears Alice): every phone calls every phone", { a: a1 - a0, b: b1 - b0 }); }
    { const pe = await Promise.all([A, B, C].map(p => p.evaluate(() => RV.state().peers.filter(x => x.live).length))); ok(pe.every(n => n === 2), "each of the three phones has a live call with the two others", pe); }
    for (const p of [A, B, C]) await p.evaluate(() => { try { ldClose(); } catch (e) {} try { shLeaveOnline(); } catch (e) {} });
    await sleep(800);

    // ------------------------------------------------------------------ 3) against bots: no voice keys
    await A.evaluate(() => ldGo({ mode: "bot", n: 4, gm: "classic" })); await sleep(1200);
    { const k = await keys(A); ok(k.every(x => !x || !x.vis), "a match against bots: no 🎤 / 🔊 keys (nobody to talk to)", k); }
    await A.evaluate(() => ldClose());

    ok(!errs.length, "no page errors", errs);
  } catch (e) { fail++; console.log("FAIL: crashed", e.stack || e); }
  await b.close(); srv.kill(); console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
