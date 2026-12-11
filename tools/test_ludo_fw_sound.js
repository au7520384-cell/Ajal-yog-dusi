#!/usr/bin/env node
// The Ludo win show's sound: the owner's own fireworks recording (FW_REC in index.html, tools/add_ludo_fw_rec.py, tools/art/ludo_salyut.m4a): node tools/test_ludo_fw_sound.js   (~10 s)
// (Dec 11 (5): "salyutni ovozi g'alati chiqyapti ... 1 chidegini qoy" = the salute sounded strange, his recording in its place; the computed sounds of Dec 11 (3) are gone.)
// The mp3 of the page is decoded in Chromium as the phone decodes it and measured: its length, two channels, every sample a number, no clipping; the bangs found in it
// are the bangs the show bursts on (LDFW_HITS, both ways: no listed bang without a bang in the audio, no loud bang of the audio without its burst); the two plays follow each other;
// the old computed sounds are out of the page. WAV=dir also writes the decoded recording as .wav to listen to.
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), WAV = process.env.WAV || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
const s = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const m = s.match(/const FW_REC = "data:audio\/mpeg;base64,([A-Za-z0-9+\/=]+)";/), hm = s.match(/const LDFW_HITS = (\[\[.*?\]\]);/), pm = s.match(/const LDFW_PLAYS = (\[.*?\]);/);
ok(m && hm && pm, "the recording (FW_REC), its bangs (LDFW_HITS) and its two plays (LDFW_PLAYS) are in index.html");
if (!(m && hm && pm)) { ok(!/fwsGen/.test(s), "the old computed sounds are out of the page"); console.log(`pass ${pass}, fail ${fail}`); process.exit(1); }
ok(!/fwsGen|FWS_MK|fwApplause|fwLaunch|fwBoom|ldFwSnd/.test(s), "the old computed sounds (crowd, bangs, rockets) are out of the page");
ok(/fwRec\(at\) \{/.test(s) && /Snd\.fwRec\(t \+ p \* 1000\)/.test(s) && /fwWarm\(\) \{ if \(ac\) fwRecGet\(\); \}/.test(s), "the show plays it (Snd.fwRec at each play) and a Ludo match decodes it ahead (Snd.fwWarm)");
const HITS = JSON.parse(hm[1]), PLAYS = JSON.parse(pm[1]), mp3 = Buffer.from(m[1], "base64");
ok(mp3.length > 80e3 && mp3.length < 200e3 && (mp3[0] === 0x49 && mp3[1] === 0x44 && mp3[2] === 0x33 || mp3[0] === 0xff), "an mp3 of " + Math.round(mp3.length / 1024) + " KB");
(async () => {
  const br = await chromium.launch(), p = await br.newPage();
  const r = await p.evaluate(async b64 => {
    const ac = new OfflineAudioContext(2, 44100, 44100), u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), b = await ac.decodeAudioData(u8.buffer);
    const L = b.getChannelData(0), R = b.getChannelData(1), sr = b.sampleRate, hop = Math.round(sr * 0.005);
    let pk = 0, bad = 0, clip = 0; for (let i = 0; i < L.length; i++) { for (const v of [L[i], R[i]]) { if (!Number.isFinite(v)) bad++; else { pk = Math.max(pk, Math.abs(v)); if (Math.abs(v) > 0.999) clip++; } } }
    const e = []; let prev = 0; for (let i = 0; i + hop <= L.length; i += hop) { let q = 0; for (let j = i; j < i + hop; j++) { const x = (L[j] + R[j]) / 2, d = x - prev; prev = x; q += d * d; } e.push(10 * Math.log10(q / hop + 1e-18)); }
    const on = []; for (let i = 12; i < e.length; i++) { let base = Infinity; for (let j = i - 12; j < i - 1; j++) base = Math.min(base, e[j]); const rise = e[i] - base; if (rise > 10 && e[i] > -60 && (!on.length || i * 0.005 - on[on.length - 1][0] > 0.06)) on.push([i * 0.005, rise]); }
    let lr = 0, ll = 0; for (let i = 0; i < L.length; i++) { lr += L[i] * R[i]; ll += L[i] * L[i]; }
    return { dur: b.duration, ch: b.numberOfChannels, pk, bad, clip, on, corr: lr / ll, wav: null };
  }, m[1]);
  ok(Math.abs(r.dur - 7.85) < 0.08 && r.ch === 2, "it decodes: " + r.dur.toFixed(2) + " s, " + r.ch + " channels (his 7.85 s)", r);
  ok(!r.bad && r.pk > 0.8 && r.pk < 0.999 && r.clip === 0, "every sample a number, loud (peak " + r.pk.toFixed(2) + ") and not clipped", { bad: r.bad, pk: r.pk, clip: r.clip });
  const near = (t, list, w) => list.some(x => Math.abs(x - t) <= w), ons = r.on.map(o => o[0]);
  const lost = HITS.filter(([t]) => !near(t, ons, 0.03));
  ok(HITS.length >= 10 && !lost.length, HITS.length + " bursts, each on a bang of his recording (within 30 ms)", { lost, ons });
  const loud = r.on.filter(o => o[1] >= 20).map(o => o[0]), deaf = loud.filter(t => !near(t, HITS.map(h => h[0]), 0.03));
  ok(loud.length >= 5 && !deaf.length, "every loud bang of the recording (" + loud.length + ") has its burst", { deaf, loud });
  ok(HITS.every(([t, z], i) => z > 0 && z <= 1 && t > 0 && t < r.dur && (!i || t > HITS[i - 1][0])), "the bursts are in order, inside the recording, sized 0 - 1");
  ok(PLAYS.length === 2 && PLAYS[0] + HITS[0][0] >= 0.75 && PLAYS[0] < 1.5 && Math.abs(PLAYS[1] - PLAYS[0] - r.dur) < 0.1, "two plays, the second right after the first (" + PLAYS.join(", ") + " s): a rocket has time to rise before the first bang", PLAYS);
  if (WAV) {   // the decoded recording to listen to
    const b = await p.evaluate(async b64 => { const ac = new OfflineAudioContext(2, 44100, 44100), u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), d = await ac.decodeAudioData(u8.buffer); return [Array.from(d.getChannelData(0)), Array.from(d.getChannelData(1))]; }, m[1]);
    const n = b[0].length, buf = Buffer.alloc(44 + n * 4); buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(44100, 24); buf.writeUInt32LE(176400, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
    for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, b[0][i])) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, b[1][i])) * 32767), 46 + i * 4); }
    fs.mkdirSync(WAV, { recursive: true }); fs.writeFileSync(path.join(WAV, "ludo_salyut.wav"), buf);
  }
  await br.close();
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
