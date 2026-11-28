#!/usr/bin/env node
// The table tennis sounds, the owner's recording of a real rally:  node tools/test_tt_sound.js   (B8_ROOT=<repo copy>; about 40 s, one browser, no server)
// The owner (Nov 28, with a 104 s .wav): "add the tennis sound". The recording (~250 impacts, 50 - 65 dB over the noise) was cut (make_tt.py, work folder) into REAL_TT: 4 balls on the racket (paddle) and 4 on the
// table (bounce), 85 ms each; they replace the synthesised ones once decoded (the synthesised stay as the fallback). Which impact is which: the rally comes in pairs (0.11 - 0.25 s apart) with long gaps between them:
// the first of a pair is the table (a hard board: brighter, rings longer, has the table's low body), the second the racket (rubber damps it).
//  - the constants are there, small, real 16-bit mono 44.1 kHz wav files of 85 ms
//  - a hit of the ball on the racket plays one of the FOUR recorded paddle clips, a bounce one of the four recorded table clips (not the synthesised ones, and not always the same one); the net is still the synthesised tick
//  - a harder hit is louder than a soft one
const { chromium } = require("playwright"), http = require("http"), path = require("path"), fs = require("fs");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]), f = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] }), errs = [];
  const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", hasTouch: true, isMobile: true }), p = await ctx.newPage();
  p.on("pageerror", e => errs.push(e.message.slice(0, 300)));
  await p.addInitScript(() => { const orig = AudioNode.prototype.connect; window.__taps = []; AudioNode.prototype.connect = function (d, ...r) { const x = orig.call(this, d, ...r); try { if (typeof AudioDestinationNode !== "undefined" && d instanceof AudioDestinationNode && !this.__t) { this.__t = 1; const an = this.context.createAnalyser(); an.fftSize = 2048; orig.call(this, an); window.__taps.push(an); } } catch (e) {} return x; };   // (a tap on whatever feeds the speakers, to measure the level)
    window.__WZ_OFF = true; localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 30, lang: "en", coins: 100000, genderAsked: true, country: "UZ" })); });
  await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
  await p.goto(`http://localhost:${port}/index.html`, { waitUntil: "commit" });
  await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 150000 });
  await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on"); });
  await sleep(1200);
  try {
    const c = await p.evaluate(() => { const hdr = u => { const b = atob(u.split(",")[1]), dv = new DataView(Uint8Array.from(b.slice(0, 44), ch => ch.charCodeAt(0)).buffer); return { n: b.length, riff: b.slice(0, 4), wave: b.slice(8, 12), fmt: dv.getUint16(20, true), ch: dv.getUint16(22, true), rate: dv.getUint32(24, true), bits: dv.getUint16(34, true) }; };
      return { paddle: REAL_TT.paddle.map(hdr), bounce: REAL_TT.bounce.map(hdr) }; });
    const good = h => h.riff === "RIFF" && h.wave === "WAVE" && h.fmt === 1 && h.ch === 1 && h.rate === 44100 && h.bits === 16 && h.n > 6500 && h.n < 8500;
    ok(c.paddle.length === 4 && c.bounce.length === 4 && [...c.paddle, ...c.bounce].every(good), "REAL_TT has 4 racket clips and 4 table clips: 85 ms, 16-bit mono wav files at 44.1 kHz (6.5 - 8.5 KB each)", c);

    await p.evaluate(() => { Snd.init(); }); await sleep(2500);
    const used = await p.evaluate(async () => {
      const AC = window.AudioContext || window.webkitAudioContext, out = { starts: [], state: "" }, orig = AC.prototype.createBufferSource;
      AC.prototype.createBufferSource = function () { const s = orig.apply(this, arguments), st = s.start; s.start = function () { out.starts.push({ buf: this.buffer, loop: this.loop, rate: this.playbackRate.value }); return st.apply(this, arguments); }; return s; };
      const ac = new AC(); const dec = async u => ac.decodeAudioData(await (await fetch(u)).arrayBuffer());
      const want = { paddle: await Promise.all(REAL_TT.paddle.map(dec)), bounce: await Promise.all(REAL_TT.bounce.map(dec)) };
      const same = (a, b) => { if (!a || !b || Math.abs(a.duration - b.duration) > 0.003) return false; const x = a.getChannelData(0), y = b.getChannelData(0); const n = Math.min(x.length, y.length, 1500); let d = 0; for (let i = 0; i < n; i++) d = Math.max(d, Math.abs(x[i] - y[i])); return d < 0.02; };
      const idx = (b, list) => list.findIndex(w => same(b, w));
      const res = { paddle: [], bounce: [], net: [], state: Snd.state() };
      for (let i = 0; i < 16; i++) { out.starts.length = 0; Snd.paddle(420, 0); await new Promise(r => setTimeout(r, 90)); const s = out.starts.find(x => x.buf); res.paddle.push(s ? idx(s.buf, want.paddle) : -9); }
      for (let i = 0; i < 16; i++) { out.starts.length = 0; Snd.tbounce(260, 0); await new Promise(r => setTimeout(r, 90)); const s = out.starts.find(x => x.buf); res.bounce.push(s ? idx(s.buf, want.bounce) : -9); }
      for (let i = 0; i < 4; i++) { out.starts.length = 0; Snd.netHit(0); await new Promise(r => setTimeout(r, 90)); const s = out.starts.find(x => x.buf); res.net.push(s ? (idx(s.buf, want.paddle) >= 0 || idx(s.buf, want.bounce) >= 0 ? 1 : 0) : -9); }
      res.dur = { paddle: want.paddle.map(b => +b.duration.toFixed(3)), bounce: want.bounce.map(b => +b.duration.toFixed(3)) };
      return res;
    });
    ok(used.state === "running", "the sound system is running (the test's browser allows autoplay)", used.state);
    ok(used.paddle.every(i => i >= 0 && i <= 3) && new Set(used.paddle).size >= 2, "a hit of the ball on the racket plays one of the four RECORDED racket clips (16 hits: always a recording, not always the same one)", used.paddle);
    ok(used.bounce.every(i => i >= 0 && i <= 3) && new Set(used.bounce).size >= 2, "a bounce on the table plays one of the four recorded table clips", used.bounce);
    ok(used.net.every(i => i === 0), "the net is still the synthesised tick (the recording has none)", used.net);
    ok([...used.dur.paddle, ...used.dur.bounce].every(d => d > 0.08 && d < 0.09), "the clips are 85 ms (one impact each, no rattle of a following one)", used.dur);

    // a harder hit is louder: the gain of the playing chain (the buffer source's own gain node is not reachable, so the master-bus peak is measured with an analyser tap)
    const loud = await p.evaluate(async () => {
      const taps = window.__taps; await new Promise(r => setTimeout(r, 400));
      const peak = async f => { let m = 0; const a = new Float32Array(2048); const t0 = performance.now(); f(); while (performance.now() - t0 < 120) { for (const an of taps) { an.getFloatTimeDomainData(a); for (const v of a) m = Math.max(m, Math.abs(v)); } await new Promise(r => setTimeout(r, 4)); } return m; };
      const soft = [], hard = []; for (let i = 0; i < 4; i++) { soft.push(await peak(() => Snd.paddle(80, 0))); await new Promise(r => setTimeout(r, 200)); hard.push(await peak(() => Snd.paddle(760, 0))); await new Promise(r => setTimeout(r, 200)); }
      return { soft: Math.max(...soft), hard: Math.max(...hard), taps: taps.length };
    });
    ok(loud.taps > 0 && loud.soft > 0.01 && loud.hard > loud.soft * 1.4, "a hard hit is louder than a soft one (measured at the speakers)", loud);
  } catch (e) { fail++; console.log("EXCEPTION", e && e.stack || e); }
  ok(errs.length === 0, "no page errors", errs.slice(0, 5));
  console.log(`pass ${pass}, fail ${fail}`); try { await b.close(); } catch (e) {} srv.close(); process.exit(fail ? 1 : 0);
})();
