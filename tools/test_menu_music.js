#!/usr/bin/env node
// The music of the menus (module Mus of index.html):  node tools/test_menu_music.js   (B8_ROOT=<repo copy>; about 1 minute)
// The owner (Dec 23): "put this music in, take the rustling off its start, do not shorten it (8 minutes)"; "when a player comes in, it should call him to play".
//  A) the file: 7 min 54 s, no rustling at its start;  B) nothing before the first tap (a browser's rule), then it plays: real sound comes out of the game's mixer;  C) silent in a match, in the board games, in the result window,
//  while an ad runs, in the background, with a voice chat, with the sound key off - and it goes on from the same place;  D) Settings -> Musiqa, kept after a reload;  E) the built page streams a file of its own, not listed for the first-visit download; so do the Playgama and Y8 builds (made in the temp folder)
const { chromium } = require("playwright"), os = require("os"), http = require("http"), path = require("path"), fs = require("fs"), { spawn, spawnSync } = require("child_process");
const ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
(async () => {
  const src = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), b64 = (src.match(/const MENU_MUSIC = "data:audio\/mpeg;base64,([A-Za-z0-9+/=]+)"/) || [])[1], mp3 = Buffer.from(b64 || "", "base64");
  // ---- A) the file (needs ffmpeg)
  const pcm = spawnSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", "24000", "-f", "f32le", "-"], { input: mp3, maxBuffer: 1e8 }).stdout;
  if (pcm && pcm.length) {
    const x = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + (pcm.length & ~3))), sec = x.length / 24000, pk = (a, b) => { let m = 0; for (let i = a * 24000 | 0; i < b * 24000 && i < x.length; i++) m = Math.max(m, Math.abs(x[i])); return m; };
    ok(sec > 473 && sec < 475, "the music is whole: 7 min 54 s", sec); ok(pk(0, 0.8) < 0.1, "no rustling at the start (it was up to 0.7)", pk(0, 0.8)); ok(pk(1.5, 3) > 0.4, "the music itself starts within 1.5 s", pk(1.5, 3)); ok(pk(sec - 0.05, sec) < 0.02, "it ends softly", pk(sec - 0.05, sec));
  } else console.log("(no ffmpeg: the file itself is not checked)");
  const T2 = fs.mkdtempSync(path.join(os.tmpdir(), "b8mus-")), build = (s, d) => new Promise(r => spawn("python3", [path.join(ROOT, "tools", s), path.join(T2, d)], { cwd: ROOT, env: { ...process.env, INLINE_UNDER: "6000" }, stdio: "ignore" }).on("close", r));
  const builds = build("build_playgama.py", "pg").then(a => build("build_y8.py", "y8").then(b => [a, b]));   // (one after the other, beside the page)
  // ---- the built page: a small server with Range, like the real one
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, "web", "assets.json"), "utf8")), web = fs.readFileSync(path.join(ROOT, "web", "index.html"), "utf8"), f = (web.match(/const MENU_MUSIC = "(a\/[0-9a-f]+\.mp3)"/) || [])[1];
  ok(f && fs.existsSync(path.join(ROOT, "web", f)) && fs.readFileSync(path.join(ROOT, "web", f)).equals(mp3), "the built page has it as a file of its own", f); ok(!man.files.some(([n]) => n === f), "nobody waits for it on the first visit");
  let asked = 0; const WEB = path.join(ROOT, "web"), srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]), p = path.join(WEB, u === "/" ? "index.html" : u);
    if (!p.startsWith(WEB) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } if (u.endsWith(f)) asked++;
    const n = fs.statSync(p).size, m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ""), h = { "Content-Type": p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".mp3") ? "audio/mpeg" : p.endsWith(".webp") ? "image/webp" : "application/octet-stream", "Accept-Ranges": "bytes" };
    if (m) { const a = +m[1], b = m[2] ? +m[2] : n - 1; r.writeHead(206, { ...h, "Content-Range": `bytes ${a}-${b}/${n}`, "Content-Length": b - a + 1 }); return fs.createReadStream(p, { start: a, end: b }).pipe(r); }
    r.writeHead(200, { ...h, "Content-Length": n }); fs.createReadStream(p).pipe(r); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, br = await chromium.launch({ args: ["--autoplay-policy=user-gesture-required"] }), errs = [];
  const ctx = await br.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US", serviceWorkers: "block" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
  await p.addInitScript(() => { let hit = false; addEventListener("pointerdown", e => { if (e.isTrusted) hit = true; }, true); Object.defineProperty(navigator, "userActivation", { get: () => ({ hasBeenActive: hit, isActive: hit }) }); });   // (Playwright's evaluate counts as a tap for the browser: only a real one does here)
  await p.addInitScript(() => { window.__WZ_OFF = true; if (!localStorage.getItem("billiard8v2")) { localStorage.setItem("b8guest", "1"); localStorage.setItem("billiard8v2", JSON.stringify({ name: "Azizjon", tutDone: true, games: 60, lang: "uz", coins: 100000, gems: 100, level: 5 })); } });
  await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
  const load = async how => { if (how) await p.reload({ waitUntil: "commit" }); else await p.goto(`http://localhost:${port}/`, { waitUntil: "commit" }); await p.waitForFunction(() => typeof Mus !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 90000 }); await sleep(1500);
    await p.evaluate(() => { const e = document.getElementById("loginSplash"); if (e) e.remove(); window.toast = () => {}; document.getElementById("modal").classList.remove("on"); }); };
  const st = () => p.evaluate(() => Mus.state()), until = async (q, a, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(q, a)) return true; await sleep(100); } return false; };
  const plays = () => until(() => { const s = Mus.state(); return s.playing && s.gain > 0.3; }), still = ms => until(() => !Mus.state().playing, 0, ms), tap = () => p.mouse.click(3, 408);
  await load();
  // ---- B)
  let s = await st(); ok(!s.playing && !asked, "nothing plays or loads before the first tap", [s, asked]);
  await tap(); ok(await plays(), "the first tap starts it", await st()); s = await st(); ok(Math.abs(s.len - 473.8) < 1 && asked > 0, "the page plays the whole track", [s, asked]);
  const loud = () => p.evaluate(async () => { const { ac, master } = Snd.bus(), an = ac.createAnalyser(); an.fftSize = 2048; master.connect(an); const d = new Float32Array(2048); let m = 0; for (let i = 0; i < 12; i++) { await new Promise(r => setTimeout(r, 60)); an.getFloatTimeDomainData(d); for (const v of d) m = Math.max(m, Math.abs(v)); } master.disconnect(an); return m; });
  await p.evaluate(() => Mus.seek(60)); await sleep(500); let l = await loud(); ok(l > 0.03 && l < 0.6, "real sound comes out of the mixer, quietly", l);
  await p.evaluate(() => { go("shop"); }); await sleep(700); ok((await st()).playing, "it goes on in the other menus"); await p.evaluate(() => go("home"));
  // the loop
  await p.evaluate(() => Mus.seek(472.6)); ok(await until(() => { const s = Mus.state(); return s.playing && s.at < 20; }, 0, 5000), "after the end it begins again by itself", await st());
  // the browser refuses it (a phone, outside a tap): no storm of tries, the next tap starts it
  const ref = await p.evaluate(async () => { const P = HTMLMediaElement.prototype, o = P.play; let n = 0; Y8.busy = true; Mus.tick(); P.play = function () { n++; return Promise.reject(new DOMException("no", "NotAllowedError")); }; Y8.busy = false; await new Promise(r => setTimeout(r, 1500)); P.play = o; const s = Mus.state(); await new Promise(r => setTimeout(r, 700)); return { n, s, later: Mus.state().playing }; });
  ok(ref.n === 1 && !ref.s.playing && ref.s.gain < 0.05 && !ref.later, "refused by the browser: one try only, it waits for a tap", ref); await tap(); ok(await plays(), "and the tap starts it");
  // ---- C)
  for (const id of ["ldScr", "hkScr", "mfScr", "vs", "res"]) { await p.evaluate(i => { let e = document.getElementById(i); if (!e) { e = document.createElement("div"); e.id = i; e.dataset.fake = "1"; document.body.appendChild(e); } e.classList.add("on"); }, id);
    const q = await still(4000); await p.evaluate(i => { const e = document.getElementById(i); e.classList.remove("on"); if (e.dataset.fake) e.remove(); }, id); ok(q && await plays(), "silent while #" + id + " is open, back afterwards", [q, await st()]); }
  await p.evaluate(() => { Mus.seek(100); }); await sleep(300);
  await p.evaluate(() => startMatch("ai", CITIES[0], { name: "Jasur", avatar: 3, frame: 0, color: "#c33", level: 5, isAI: true, cue: profile.cue }, null, 1)); ok(await still(4000), "a match: silent", await st()); const at = (await st()).at;
  await sleep(600); await tap(); await sleep(500); ok(!(await st()).playing, "a tap in the match does not start it"); await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); toMenu(); }); ok(await plays(), "back in the menu it plays"); s = await st(); ok(s.at >= at - 0.5 && s.at < at + 6 && at > 99, "from the same place", [at, s.at]);
  await p.evaluate(() => { Y8.busy = true; }); ok(await still(900), "an ad: silent at once", await st()); await p.evaluate(() => { Y8.busy = false; }); ok(await plays(), "after the ad it is back");
  await p.evaluate(() => { window.__B8_MUTE = true; }); ok(await still(900), "the platform's mute: silent"); await p.evaluate(() => { window.__B8_MUTE = false; }); ok(await plays(), "and back");
  await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange", { bubbles: true })); }); ok(await still(300), "in the background: silent at once"); await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange", { bubbles: true })); }); ok(await plays(), "and back");
  await p.evaluate(() => { window.__rv = RV.state; RV.state = () => ({ ...window.__rv(), want: true }); }); ok(await still(4000), "a voice chat: silent"); await p.evaluate(() => { RV.state = window.__rv; }); ok(await plays(), "and back");
  const vc = await p.evaluate(() => ({ rv: typeof RV.state().want, lobby: typeof LobbyVoice.state().want, match: typeof Voice.state().on })); ok(Object.values(vc).every(x => x === "boolean"), "the three voice chats say whether they are on", vc);
  await p.evaluate(() => { window.__lv = LobbyVoice.state; LobbyVoice.state = () => ({ ...window.__lv(), want: true }); }); ok(await still(4000), "the lobby's voice chat: silent"); await p.evaluate(() => { LobbyVoice.state = window.__lv; }); ok(await plays(), "and back");
  await p.evaluate(() => toggleMute()); ok(await still(4000), "the sound key silences it"); await p.evaluate(() => toggleMute()); ok(await plays(), "and back");
  // ---- D)
  await p.evaluate(() => go("settingsScr")); const row = await p.evaluate(() => { const b = document.querySelector('#setBody [data-t="music"]'); return b && { on: b.classList.contains("on"), name: b.closest(".setrow").querySelector("b").textContent, icons: [...document.querySelectorAll("#setBody img.sri")].slice(0, 2).map(e => e.src === new URL(IMG["si" + [...document.querySelectorAll("#setBody img.sri")].indexOf(e)], location.href).href) }; });
  ok(row && row.on && row.name === "Musiqa" && row.icons.every(Boolean), "Settings has the key, on; the other rows keep their pictures", row);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await p.evaluate(() => document.querySelector('#setBody [data-t="music"]').click()); ok(await still(4000) && !(await p.evaluate(() => document.querySelector('#setBody [data-t="music"]').classList.contains("on"))), "switched off: silent");
  await load(1); await tap(); await sleep(1200); s = await st(); ok(!s.made && !s.playing, "still off after a reload, and nothing is loaded", s);
  await p.evaluate(() => { go("settingsScr"); }); await p.click('#setBody [data-t="music"]'); ok(await plays(), "switched on again: it plays");
  const words = await p.evaluate(async () => { const o = {}, was = LANG; for (const l of Object.keys(LANGS)) { LANG = l; o[l] = T("Musiqa"); } LANG = was; return o; }); ok(Object.keys(words).length === 16 && Object.entries(words).every(([l, w]) => w && (l === "uz" ? w === "Musiqa" : w !== "Musiqa")), "the word in all 16 languages", words);
  ok(!errs.length, "no page errors", errs.slice(0, 3));
  // ---- E) the portals
  const codes = await builds; for (const [n, d] of [["Playgama", "pg/playgama_site"], ["Y8", "y8"]]) { const D = path.join(T2, d), h = fs.existsSync(path.join(D, "index.html")) ? fs.readFileSync(path.join(D, "index.html"), "utf8") : "", m = (h.match(/const MENU_MUSIC = "(a\/[0-9a-f]+\.mp3)"/) || [])[1];
    ok(m && fs.existsSync(path.join(D, m)) && fs.readFileSync(path.join(D, m)).equals(mp3) && h.length < 11e6, n + ": the music is a file of its own, the page stays small", [codes, m, h.length]); }
  fs.rmSync(T2, { recursive: true, force: true });
  await br.close(); srv.close(); console.log(`menu music: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log("ERR", e); process.exit(1); });
