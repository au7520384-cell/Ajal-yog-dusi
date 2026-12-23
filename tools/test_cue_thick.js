#!/usr/bin/env node
// The thickness of the illustrated cues:  node tools/test_cue_thick.js        (about 40 s)
// (Dec 20 (2): the 10 animated cues an_* are the owner's pictures too, CUE_ART5: their picture is held to the same thickness and length.)
// The owner (Dec 17): the 29 glowing cues (nc_*) and the 13 cues of his card pictures (Fire ... Pulsar) were "too thick" next to Bronze ... Rainbow Opal (pc_*): "make them that size, the thickness
// and the length". tools/slim_cues.py squeezed their pictures; cueArtHH() stretches them like a Bronze ... Opal picture. Checks, with the page's own drawCueStick():
//  - in the shop (cueCanvas: L = 1076, wm = 3.3), on the table (L = 540, wm = 1) and on the power bar (L = 420, wm = 1.25): every new cue's body, at 10 / 30 / 50 / 70 / 90 % of its length,
//    is as thick as the median Bronze ... Opal cue there (within 12 %, 3 px), and as long (the picture spans the same length);
//  - nothing of a picture is cut by its shop canvas (cueCanvas() makes it tall enough);
//  - the shop card pictures of the 13 (PCARD_ART) keep their size, and every slimmed picture / card has its HD copy, exactly twice as big (web/hd, tools/build_hd.py).
// The owner (Dec 23): "make the cues of the VIP page as thick as the premium cues": the 82 VIP cues (VIP_ART, tools/thick_vip_cues.py) are held to the same thickness in the same three places; their length
// did not change (96 % of a Bronze ... Opal cue), nothing of them is cut in the shop, in the VIP window (vipCueShow) or in the VIP list (vipGallery), and each has its HD copy.
const { chromium } = require("playwright"), { spawn, execSync } = require("child_process"), path = require("path"), fs = require("fs");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = path.resolve(__dirname, ".."), P = 8231;
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 500) : ""); } };
(async () => {
  // the HD copies and the card sizes (Python: the pictures are in index.html as base64)
  const py = String.raw`
import sys, re, json, io, base64, hashlib, os, subprocess
from PIL import Image
root = sys.argv[1]; s = open(os.path.join(root, "index.html"), encoding="utf-8").read()
def load(src, name):
    i = src.find("\nconst " + name + " = "); j = src.find("\n", i + 1); line = src[i + 1: j]; return json.loads(re.sub(r'([{,])([A-Za-z_]\w*):"data:', r'\1"\2":"data:', line[line.index("{"): line.rindex("}") + 1]))
raw = lambda u: base64.b64decode(u.split(",", 1)[1])
out = {"hd": [], "cards": []}
for name in ("CUE_ART4", "PCARD_ART", "VIP_ART"):
    for k, v in load(s, name).items():
        b = raw(v); im = Image.open(io.BytesIO(b)); p = os.path.join(root, "web", "hd", hashlib.sha1(b).hexdigest()[:14] + ".webp")
        hd = Image.open(p).size if os.path.exists(p) else None
        out["hd"].append([name, k, im.size, hd])
old = subprocess.run(["git", "-C", root, "show", "693e4ad:index.html"], capture_output=True).stdout.decode("utf-8")
oc = load(old, "PCARD_ART")
for k, v in load(s, "PCARD_ART").items(): out["cards"].append([k, Image.open(io.BytesIO(raw(v))).size, Image.open(io.BytesIO(raw(oc[k]))).size])
print(json.dumps(out))`;
  const info = JSON.parse(execSync(`python3 -c '${py.replace(/'/g, "'\\''")}' ${ROOT}`, { maxBuffer: 1 << 26 }).toString());
  const vhd = info.hd.filter(q => q[0] === "VIP_ART"); info.hd = info.hd.filter(q => q[0] !== "VIP_ART");
  ok(vhd.length === 82 && vhd.every(([, , s, h]) => s[0] === 1160 && s[1] === vhd[0][2][1] && h && h[0] === 2 * s[0] && h[1] === 2 * s[1]), "the 82 VIP pictures: one size, each with its HD copy, exactly twice as big", vhd.filter(([, , s, h]) => !h || h[1] !== 2 * s[1]).slice(0, 5));
  ok(info.hd.length === 26 && info.hd.every(([, , s, h]) => h && h[0] === 2 * s[0] && h[1] === 2 * s[1]), "every slimmed cue (13) and card picture (13) has its HD copy, exactly twice as big", info.hd.filter(([, , s, h]) => !h || h[0] !== 2 * s[0] || h[1] !== 2 * s[1]));
  ok(info.cards.length === 13 && info.cards.every(([, a, b]) => a[0] === b[0] && a[1] === b[1]), "the 13 card pictures keep their size (the shop's layout does not move)", info.cards.filter(([, a, b]) => a[0] !== b[0] || a[1] !== b[1]));

  const srv = spawn("python3", ["-m", "http.server", String(P)], { cwd: ROOT, stdio: "ignore" }); await sleep(800);
  const b = await chromium.launch(), errs = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 915, height: 412 }, locale: "en-US" })).newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 160)));
    await p.addInitScript(() => localStorage.setItem("billiard8v2", JSON.stringify({ name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en" })));
    await p.route(u => !/localhost|127\.0\.0\.1/.test(String(u)), r => r.abort());
    await p.goto(`http://localhost:${P}/index.html`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(500);
    const r = await p.evaluate(async () => {
      const ref = CUES.filter(c => /^pc_/.test(c.id) && c.art), nc = CUES.filter(c => c.nc && c.art), c4 = CUES.filter(c => c.pcard), an = CUES.filter(c => /^an_\d$/.test(c.id) && c.art), vip = VIP_CUES.filter(c => c.art);
      await Promise.all([...ref, ...nc, ...c4, ...an, ...vip].map(c => { cueArtEl(c); return c._ae && c._ae._p; }));
      const U = [0.1, 0.3, 0.5, 0.7, 0.9], med = a => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };
      const prof = (c, L, wm) => {   // drawn as the page draws it (tip at x = 0); thickness of the opaque body at U, and where the cue starts / ends
        const H = Math.ceil(cueArtHH(c, L, wm, L * cueArtEl(c).naturalHeight / cueArtEl(c).naturalWidth)) + 8, cv = document.createElement("canvas"); cv.width = L + 20; cv.height = H;
        const g = cv.getContext("2d"); g.translate(10, H / 2); const glow = c.glow, au = c.aura; c.glow = null; c.aura = null; drawCueStick(g, L, c, wm); c.glow = glow; c.aura = au;   // (an_*: the picture alone, without its animation)
        const d = g.getImageData(0, 0, cv.width, H).data, col = x => { let n = 0; for (let y = 0; y < H; y++) if (d[(y * cv.width + x) * 4 + 3] > 128) n++; return n; };
        let x0 = -1, x1 = -1; for (let x = 0; x < cv.width; x++) if (col(x)) { if (x0 < 0) x0 = x; x1 = x; }
        const at = u => { const a = []; for (let v = u - 0.04; v <= u + 0.04; v += 0.004) a.push(col(Math.round(10 + L * (1 - v)))); return med(a); };   // the body around u (an ornament ring or orb is narrower than the window)
        return { th: U.map(at), len: x1 - x0 + 1 };   // u from the butt (x = L) to the tip (x = 0)
      };
      const out = {}, all = [], vout = {};
      for (const [where, L, wm] of [["shop", 1076, 3.3], ["table", 540, 1], ["bar", 420, 1.25]]) {
        const R = ref.map(c => prof(c, L, wm)), refTh = U.map((_, i) => med(R.map(q => q.th[i]))), refLen = med(R.map(q => q.len));
        const rat = q => q.th.map((t, i) => t / refTh[i]), Q = [...nc, ...c4, ...an].map(c => [c.id, prof(c, L, wm)]), bad = [];
        const spread = R.map(rat).flat();   // how much Bronze ... Opal themselves differ from their median
        for (const [id, q] of Q) {
          const r = rat(q), mean = (r[0] + r[1] + r[2] + r[3]) / 4;
          all.push([where, id, r.map(v => +v.toFixed(2))]);
          if (mean < 0.88 || mean > 1.15) bad.push([id, "body", +mean.toFixed(2)]);   // the body as a whole (10-70 %)
          r.forEach((v, i) => { if (v < 0.75 || v > 1.35) bad.push([id, U[i], q.th[i], refTh[i]]); });   // a ring / orb / sleeve of the owner's design may stand out a little, as it does on Bronze ... Opal
          if (Math.abs(q.len - refLen) > 0.025 * L) bad.push([id, "length", q.len, refLen]);
        }
        const setMed = U.map((_, i) => med(Q.map(([, q]) => q.th[i] / refTh[i])));   // the new cues taken together
        {   // the VIP cues: their flames and ornaments make a column wider here and there, so a cue is held to a lower limit everywhere and to its mean
          const V = vip.map(c => [c.id, prof(c, L, wm)]), vb = [];
          for (const [id, q] of V) { const r = rat(q), mean = (r[0] + r[1] + r[2] + r[3]) / 4; all.push([where, id, r.map(v => +v.toFixed(2))]); if (mean < 0.92 || mean > 1.3 || Math.min(...r.slice(0, 4)) < 0.8) vb.push([id, +mean.toFixed(2), r.map(v => +v.toFixed(2))]); if (q.len < 0.955 * L || q.len > 0.985 * L) vb.push([id, "length", q.len]); }
          vout[where] = { med: U.map((_, i) => +med(V.map(([, q]) => q.th[i] / refTh[i])).toFixed(2)), bad: vb };
        }
        out[where] = { refTh, refLen, bad, setMed: setMed.map(v => +v.toFixed(2)), spread: [+Math.min(...spread).toFixed(2), +Math.max(...spread).toFixed(2)] };
      }
      // the shop canvas is tall enough: the picture itself (drawn without its glow) leaves its first and last rows empty, and the glow is not cut hard
      const cut = [];
      for (const c of [...nc, ...c4, ...vip]) {
        const edge = cv => { const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data; let m = 0; for (let x = 0; x < cv.width; x++) m = Math.max(m, d[x * 4 + 3], d[((cv.height - 1) * cv.width + x) * 4 + 3]); return m; };
        const glow = c.glow; c.glow = null; const bare = edge(cueCanvas(c)); c.glow = glow; const lit = edge(cueCanvas(c));
        if (bare > 8 || lit > 64) cut.push([c.id, bare, lit]);
      }
      // the VIP window and the VIP list: the page's own drawing, watched
      const nat = (c, L) => L * cueArtEl(c).naturalHeight / cueArtEl(c).naturalWidth, seen = [], o0 = drawCueStick, show = VOP().find(o => o.tiers[0].cue === "vh_0") || VOP()[0];
      drawCueStick = function (g, L, c, wm = 1) { if (/^(vip_|vh_)/.test(c.id)) seen.push([c.id, g.canvas.width, g.canvas.height, L, +cueArtHH(c, L, wm, nat(c, L)).toFixed(1)]); return o0.apply(this, arguments); };
      vipOffers(show.id); await new Promise(q => setTimeout(q, 400)); const win = seen.splice(0); vipGallery(); await new Promise(q => setTimeout(q, 1500)); const gal = seen.splice(0); drawCueStick = o0; document.getElementById("modal").classList.remove("on");
      return { vout, win, gal, vn: vip.length, vcore: vip.every(c => c.artC === CUE_CORE && Math.abs(c.artR - nat(c, 1)) < 1e-6), all, n: [ref.length, nc.length, c4.length, an.length], out, cut, core: [...nc, ...c4, ...an].every(c => c.artC === CUE_CORE), oldShop: ref.map(c => cueArtHH(c, 1076, 3.3, 1076 * cueArtEl(c).naturalHeight / cueArtEl(c).naturalWidth)) };
    });
    if (process.env.DUMP) console.log(r.all.map(x => x.join(" ")).join("\n"));
    for (const [w, v] of Object.entries(r.out)) console.log(`${w}: Bronze ... Opal ${v.refTh.join("/")} px at 10/30/50/70/90 % (each of them ${v.spread.join("-")} x their median); the new cues (median) x ${v.setMed.join("/")}`);
    ok(r.n[0] === 12 && r.n[1] === 29 && r.n[2] === 13 && r.n[3] === 10, "12 reference cues, 29 glowing cues, 13 card cues, 10 animated cues (an_*, Dec 20 (2): the owner's pictures), all with their pictures", r.n);
    ok(r.core, "every slimmed cue has c.artC = CUE_CORE");
    for (const [w, v] of Object.entries(r.out)) {
      ok(v.setMed.every((m, i) => i === 4 ? m >= 0.8 && m <= 1.1 : m >= 0.92 && m <= 1.1), `${w}: the new cues, taken together, are as thick as Bronze ... Opal all along (within 10 %; they were 1.4-1.7 times thicker)`, v.setMed);
      ok(v.bad.length === 0, `${w}: every new cue's body is as thick (within 15 %) and as long (2.5 %) as Bronze ... Opal`, v.bad.slice(0, 6));
    }
    ok(r.vn === 82 && r.vcore, "82 VIP cues with their pictures, c.artC = CUE_CORE and c.artR = the picture's shape", [r.vn, r.vcore]);
    for (const [w, v] of Object.entries(r.vout)) {
      console.log(`${w}: the 82 VIP cues (median) x ${v.med.join("/")} of Bronze ... Opal`);
      ok(v.med.every((m, i) => i === 4 ? m >= 0.8 && m <= 1.15 : m >= 0.95 && m <= 1.2), `${w}: the VIP cues are as thick as the premium cues (they were 0.6 times as thick in the shop and on the power bar)`, v.med);
      ok(v.bad.length === 0, `${w}: no VIP cue stayed thin or became a club, and their length did not change`, v.bad.slice(0, 6));
    }
    ok(r.win.length > 0 && r.win.every(q => q[4] <= q[2] - 4), "the VIP window draws the whole cue (nothing cut above or below)", r.win.slice(0, 3));
    ok(r.gal.length >= 18 && r.gal.every(q => q[4] <= q[2]), "the VIP list draws the whole cues", r.gal.filter(q => q[4] > q[2]).slice(0, 3));
    ok(r.cut.length === 0, "the shop canvas cuts no picture (ornaments included), and its glow fades out", r.cut.slice(0, 4));
    ok(r.oldShop.every(h => Math.abs(h - 56.1) < 0.01), "Bronze ... Opal themselves are drawn as before (the shop's 17 * wm floor: 56.1 px)", r.oldShop);
    ok(errs.length === 0, "no page errors", errs);
  } finally { await b.close(); srv.kill(); }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})();
