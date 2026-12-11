#!/usr/bin/env node
// The Ludo win show's sounds (fwsGen in index.html, tools/add_ludo_fireworks.py): node tools/test_ludo_fw_sound.js   (a few seconds; WAV=dir also writes them as .wav to listen to)
// They are pure maths, so they are built here as the phone builds them, at 44.1 and 48 kHz, and measured: every sample a number, the peak where it was set,
// the applause a steady crowd for ~6 s that then dies away, a bang loud at once and fading over 2 s, the glitter's bang with more high crackle after it, a rocket that rises in pitch.
const fs = require("fs"), path = require("path"), ROOT = process.env.B8_ROOT || path.resolve(__dirname, ".."), WAV = process.env.WAV || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
const s = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), a = s.indexOf("const fwsGen = (() => {"), b = s.indexOf("\n})();", a) + 6;
ok(a > 0 && b > a, "fwsGen is in index.html");
const fwsGen = new Function(s.slice(a, b) + "\nreturn fwsGen;")();
const rms = (ch, SR, t0, t1) => { let e = 0, n = 0; for (const c of ch) for (let i = Math.round(t0 * SR); i < Math.min(c.length, t1 * SR); i++) { e += c[i] * c[i]; n++; } return 10 * Math.log10(e / Math.max(1, n) + 1e-12); };
const hf = (ch, SR, t0, t1) => { const c = ch[0]; let e = 0, d = 0; for (let i = Math.round(t0 * SR) + 1; i < Math.min(c.length, t1 * SR); i++) { e += (c[i] - c[i - 1]) ** 2; d += c[i] * c[i]; } return e / (d || 1); };   // a rough brightness: the energy of the slope against the energy
const zc = (ch, SR, t0, t1) => { const c = ch[0]; let n = 0; for (let i = Math.round(t0 * SR) + 1; i < Math.min(c.length, t1 * SR); i++) if ((c[i - 1] < 0) !== (c[i] < 0)) n++; return n / (t1 - t0); };
function wav(name, [L, R], SR) {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4); }
  fs.writeFileSync(path.join(WAV, name + ".wav"), buf);
}
if (WAV) fs.mkdirSync(WAV, { recursive: true });
for (const SR of [44100, 48000]) {
  const t0 = Date.now(), S = { applause: fwsGen.applause(SR), boom0: fwsGen.boom(SR, 0), boom1: fwsGen.boom(SR, 1), boom2: fwsGen.boom(SR, 2), launch0: fwsGen.launch(SR, 0), launch1: fwsGen.launch(SR, 1) }, ms = Date.now() - t0;
  ok(ms < 3000, SR + " Hz: all six built in " + ms + " ms");
  for (const [k, ch] of Object.entries(S)) {
    let bad = 0, pk = 0; for (const c of ch) for (const v of c) { if (!Number.isFinite(v)) bad++; else pk = Math.max(pk, Math.abs(v)); }
    ok(ch.length === 2 && ch[0].length === ch[1].length && !bad && pk > 0.7 && pk <= 0.951, `${SR} Hz ${k}: two channels, every sample a number, the peak ${pk.toFixed(3)}`, { bad, pk });
    if (WAV && SR === 48000) wav(k, ch, SR);
  }
  const A = S.applause, env = []; for (let t = 0; t < 7.3; t += 0.5) env.push(Math.round(rms(A, SR, t, t + 0.5)));
  ok(A[0].length / SR > 7 && env.slice(1, 11).every(v => v > -32) && rms(A, SR, 7, 7.4) < rms(A, SR, 2, 3) - 25, SR + " Hz applause: a steady crowd for 5 s, then it dies away", env);
  const L = A[0], R = A[1]; let d = 0, e = 0; for (let i = 0; i < L.length; i++) { d += (L[i] - R[i]) ** 2; e += L[i] * L[i]; }
  ok(d / e > 0.3, SR + " Hz applause: wide (the people stand left and right)", d / e);
  for (const k of ["boom0", "boom1", "boom2"]) { const B = S[k], a0 = rms(B, SR, 0, 0.1), a1 = rms(B, SR, 0.5, 0.7), a2 = rms(B, SR, B[0].length / SR - 0.3, B[0].length / SR);
    ok(a0 > -16 && a1 < a0 - 6 && a2 < a0 - 25, `${SR} Hz ${k}: a bang at once, then it rolls away`, { a0, a1, a2 }); }
  ok(hf(S.boom1, SR, 0.5, 1.5) > 2 * hf(S.boom0, SR, 0.5, 1.5), SR + " Hz: the glitter's bang crackles (much brighter after the bang)", [hf(S.boom1, SR, 0.5, 1.5), hf(S.boom0, SR, 0.5, 1.5)]);
  ok(rms(S.boom2, SR, 0.4, 1) < rms(S.boom0, SR, 0.4, 1) - 6, SR + " Hz: the small bang dies sooner");
  ok(zc(S.launch1, SR, 0.85, 1.05) > zc(S.launch1, SR, 0.1, 0.3) * 1.4, SR + " Hz: the whistling rocket rises in pitch", [zc(S.launch1, SR, 0.1, 0.3), zc(S.launch1, SR, 0.85, 1.05)]);
}
console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
