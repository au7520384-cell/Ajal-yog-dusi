#!/usr/bin/env node
// The highest player level is 999 (the owner, Dec 18: "Oshani 999 gacha qilishmiz kerak shunki 8 Ball Pool shunaqa ekan"):  node tools/test_level_cap.js   (SHOTS=<dir> also saves screenshots, DSF=3 at a phone's pixel density)
// Checks: the page never goes past 999 (addXp stops there, the XP bar is full and says MAX, a save above 999 or a cloud save is brought down to 999);
// a 3-digit level fits inside every star it is drawn in (top bar, profile, leaderboard row, small stars in lobbies / chat, the end-of-week window), on a small and a big phone;
// the server keeps 999 at most (a sync with 5000 is stored as 999, an account already above 999 is set to 999 when the server starts).
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = path.resolve(__dirname, ".."), P = +process.env.TEST_PORT || 8671, SHOTS = process.env.SHOTS || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 500) : ""); } };
const startSrv = tmp => spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" });
const api = async (acct, p, body) => { for (let i = 0; i < 30; i++) { try { const r = await fetch(`http://localhost:${P}${p}`, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(acct ? { Authorization: `Bearer ${acct.id}:${acct.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; } catch (e) { await sleep(400); } } return { s: 0, j: {} }; };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8lv-")); let srv = startSrv(tmp), b = null; const errs = [];
  try {
    // ---- 1) the server
    const A = (await api(null, "/api/register", { name: "Topper", avatar: 1 })).j;
    let r = await api(A, "/api/sync", { name: "Topper", level: 5000 });
    ok(r.s === 200 && r.j.me && r.j.me.level === 999, "server: a sync with level 5000 is stored as 999", r.j.me && r.j.me.level);
    r = await api(A, "/api/sync", { name: "Topper", level: 120 });
    ok(r.j.me && r.j.me.level === 999, "server: a lower level afterwards does not take it down (the highest is kept)", r.j.me && r.j.me.level);
    const B = (await api(null, "/api/register", { name: "Mid", avatar: 2 })).j;
    r = await api(B, "/api/sync", { name: "Mid", level: 999 }); ok(r.j.me && r.j.me.level === 999, "server: exactly 999 is kept", r.j.me && r.j.me.level);
    r = await api(B, "/api/sync", { name: "Mid", level: 61 }); ok(r.j.me && r.j.me.level === 999, "server: 999 stays", r.j.me && r.j.me.level);
    const C = (await api(null, "/api/register", { name: "Low", avatar: 3 })).j;
    r = await api(C, "/api/sync", { name: "Low", level: 60 }); ok(r.j.me && r.j.me.level === 60, "server: an ordinary level (60) is unchanged", r.j.me && r.j.me.level);
    // an account stored above 999 before this version: set to 999 when the server starts
    srv.kill("SIGTERM"); await sleep(1500);
    const dbf = path.join(tmp, "db.json"), db = JSON.parse(fs.readFileSync(dbf, "utf8")); db.users[C.id].level = 7777; fs.writeFileSync(dbf, JSON.stringify(db));
    srv = startSrv(tmp); await sleep(2500);
    r = await api(C, "/api/sync", { name: "Low" });
    ok(r.j.me && r.j.me.level === 999, "server: an account stored with level 7777 is set to 999 when the server starts", r.j.me && r.j.me.level);

    // ---- 2) the page
    b = await chromium.launch();
    const open = async (vp, save) => {
      const ctx = await b.newContext({ viewport: vp, locale: "en-US", serviceWorkers: "block", deviceScaleFactor: +process.env.DSF || 1 }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message.slice(0, 160)));
      await p.addInitScript(o => { if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Rhicky Boy", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en", coins: 1000, country: "UZ", ...o })); }, save);
      await p.goto(`http://localhost:${P}/`, { waitUntil: "commit" });
      await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(800);
      await p.evaluate(() => { const g = document.getElementById("lsGuest"); if (g) g.click(); }); await sleep(1500);
      await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); go("home"); }); await sleep(400);
      return p;
    };
    // how much of its star a number takes (text width / star width; 0 = not found), and whether the text is cut
    const fit = (p, sel) => p.evaluate(sel => { const el = document.querySelector(sel); if (!el || !el.offsetWidth) return null; const box = el.getBoundingClientRect();
      const tn = [...el.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()); const rg = document.createRange(); rg.selectNodeContents(tn || el); const t = rg.getBoundingClientRect();
      return { text: el.textContent.trim(), w: +(t.width / box.width).toFixed(2), h: +(t.height / box.height).toFixed(2), inside: t.left >= box.left - 0.5 && t.right <= box.right + 0.5, fs: getComputedStyle(el).fontSize }; }, sel);
    const shot = async (p, name, sel) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const el = sel ? await p.$(sel) : null; await (el || p).screenshot({ path: path.join(SHOTS, name + ".png") }); };

    // a save from before the cap, above 999: brought down when the game starts
    let p = await open({ width: 740, height: 360 }, { level: 5000, xp: 10 });
    ok(await p.evaluate(() => profile.level) === 999, "page: a save with level 5000 opens as 999");
    ok(await p.evaluate(() => { applySave({ ...profile, level: 4321 }); return profile.level; }) === 999, "page: a cloud save with level 4321 is brought down to 999");
    await p.context().close();

    for (const vp of [{ width: 740, height: 360 }, { width: 1100, height: 520 }]) {
      const tag = `${vp.width}x${vp.height}`;
      p = await open(vp, { level: 998, xp: 0 });
      const st = await p.evaluate(() => { const c0 = profile.coins; addXp(1e9); return { lv: profile.level, xp: profile.xp, coins: profile.coins - c0, fx: !!document.getElementById("lvlFx") }; });
      ok(st.lv === 999 && st.xp === 0 && st.fx && st.coins === 99900, `${tag}: 998 + a huge XP = one level up, to 999 (bonus 99 900 coins, XP 0, the level-up window shown)`, st);
      await sleep(400); await shot(p, `lvfx-${tag}`);
      await p.evaluate(() => { const f = document.getElementById("lvlFx"); if (f) f.remove(); }); await sleep(200);
      const st2 = await p.evaluate(() => { const c0 = profile.coins; addXp(5e6); addXp(1); return { lv: profile.level, xp: profile.xp, coins: profile.coins - c0, fx: !!document.getElementById("lvlFx") }; });
      ok(st2.lv === 999 && st2.xp === 0 && st2.coins === 0 && !st2.fx, `${tag}: at 999 more XP does nothing (no level 1000, no bonus, no window)`, st2);
      const nav = await p.evaluate(() => ({ t: document.getElementById("navXpT").textContent, w: document.getElementById("navXp").style.width, l3: document.getElementById("navLvl").classList.contains("l3") }));
      ok(nav.t === "MAX" && nav.w === "100%" && nav.l3, `${tag}: top bar: the XP bar is full and says MAX`, nav);
      const f1 = await fit(p, "#navLvl");
      ok(f1 && f1.text === "999" && f1.inside && f1.w <= 0.9, `${tag}: top bar: 999 fits in the small star`, f1);
      await shot(p, `nav-${tag}`, ".pc-star");
      // profile
      await p.evaluate(() => { go("profileScr"); }); await sleep(700);
      const f2 = await fit(p, "#profileScr .lvs");
      ok(f2 && f2.text === "999" && f2.inside && f2.w <= 0.9, `${tag}: profile: 999 fits in its star`, f2);
      ok(await p.evaluate(() => /MAX/.test(document.getElementById("profileScr").innerText)), `${tag}: profile: the level bar says MAX`);
      await p.evaluate(() => { document.querySelectorAll("#toasts > *").forEach(t => t.remove()); const e = document.querySelector("#profileScr .lvs"); if (e) e.scrollIntoView({ block: "center" }); }); await sleep(300); await shot(p, `profile-${tag}`, "#profileScr .pbar2:has(.lvs)");
      // the leaderboard row (the real CSS of .lbr), as Rhicky Boy's row in the owner's screenshot
      await p.evaluate(() => { go("leader"); }); await sleep(2500);
      await p.evaluate(() => { const rowH = (lv, nm) => `<div class="lbr"><div class="rk">${lv === 999 ? 4 : 5}</div><div class="avc">${avHTML(1, 0, 40)}</div>${lbStar(lv)}<span>${flagHTML("UZ")}</span><div class="nm"><div><b>${nm}</b></div></div><div class="amt">1</div></div>`;
        document.getElementById("lbList").insertAdjacentHTML("afterbegin", rowH(999, "Rhicky Boy") + rowH(60, "Ann")); }); await sleep(300);
      const f3 = await fit(p, "#lbList .lbr .lvstar.l3");
      ok(f3 && f3.text === "999" && f3.inside && f3.w <= 0.85, `${tag}: leaderboard row: 999 fits in the star`, f3);
      const f3b = await fit(p, "#lbList .lbr:nth-child(2) .lvstar");
      ok(f3b && f3b.text === "60" && !/l3/.test(await p.evaluate(() => document.querySelector("#lbList .lbr:nth-child(2) .lvstar").className)), `${tag}: a 2-digit level keeps its old size`, f3b);
      ok(await p.evaluate(() => lbStar(4000).includes(">999<")), `${tag}: another player's level above 999 (from their device) is drawn as 999`);
      await shot(p, `leader-${tag}`, "#lbList");
      // the star colours (the owner, Dec 18: "yana rang qo'shsak"): 1-199 as before, then a new one every 100 levels, 999 shimmers
      const col = await p.evaluate(() => { const T = [1, 10, 20, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900], bg = h => (h.match(/background:([^;"]*)/) || [])[1], wk = h => (h.match(/background-image:url\(([^)]*)\)/) || [])[1];
        return { lb: new Set(T.map(l => bg(lbStar(l)))).size, wk: new Set(T.map(l => wk(wkStar(l)))).size, n: T.length,
          old: [[5, "#e0a060"], [15, "#a45cff"], [30, "#3b8cff"], [60, "#3fe052"], [150, "#e0352b"]].every(([l, c]) => lbStar(l).includes(`,${c} 60%`)),
          same: bg(lbStar(200)) === bg(lbStar(299)) && bg(lbStar(900)) === bg(lbStar(998)) && bg(lbStar(300)) !== bg(lbStar(299)),
          shine: lbStar(999).includes("lv999") && wkStar(999).includes("lv999") && !lbStar(998).includes("lv999"),
          anim: (() => { const d = document.createElement("div"); d.innerHTML = lbStar(999); document.body.appendChild(d); const a = getComputedStyle(d.firstChild).animationName; d.remove(); return a; })() }; });
      ok(col.lb === col.n && col.wk === col.n, `${tag}: 13 different star colours, 1-9 to 900+ (leaderboard star and end-of-week star); 999 is 900's rainbow, shimmering`, col);
      ok(col.old, `${tag}: the colours of 1-199 are unchanged`, col);
      ok(col.same, `${tag}: one colour per hundred (200 = 299, 900 = 998, 299 != 300)`, col);
      ok(col.shine && col.anim === "lvhue", `${tag}: 999 shimmers (its colours turn slowly), 998 does not`, col);
      await p.evaluate(() => { const T = [1, 10, 20, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 999], d = document.createElement("div"); d.id = "lvCols";
        d.style.cssText = "position:fixed;left:8px;top:8px;right:8px;z-index:99999;background:#14204a;border:2px solid #3a4f9a;border-radius:10px;padding:8px;display:grid;grid-template-columns:repeat(7,1fr);gap:6px;font:600 11px sans-serif;color:#cfe0ff;text-align:center";
        d.innerHTML = T.map(l => `<div><div class="lbr" style="display:flex;justify-content:center;background:none;border:0;box-shadow:none;padding:0;min-height:0">${lbStar(l)}</div>${wkStar(l)}<div>${l === 999 ? "999" : l === 1 ? "1-9" : l + "+"}</div></div>`).join("");
        document.body.appendChild(d); d.querySelectorAll(".wkstar").forEach(e => Object.assign(e.style, { width: "44px", height: "42px", display: "inline-grid", placeItems: "center", fontWeight: 900, fontSize: e.dataset.l3 ? "12px" : "16px", color: "#fff", backgroundPosition: "center", backgroundSize: "contain", backgroundRepeat: "no-repeat" })); }); await sleep(300);
      const park = (t, h) => p.evaluate(([t, h]) => document.getAnimations().forEach(a => { if (a.animationName === "lvglint" || a.animationName === "lvglint2") { a.pause(); a.currentTime = t; } if (a.animationName === "lvhue") { a.pause(); a.currentTime = h; } }), [t, h]);
      // from level 100 (LV_ANIM) a shine runs across the star (the owner: "Nechidan keyin animatsiyali qilaylik"); 99 and below stay still. The label star's shine is "lvglint2" (a transform: lighter, Dec 31), the week star's "lvglint"
      const an = await p.evaluate(() => { const st = [...document.querySelectorAll("#lvCols .lvstar")], wk = [...document.querySelectorAll("#lvCols .wkstar")], a = e => getComputedStyle(e, "::after").animationName;
        return { lb: st.map(a), wk: wk.map(a), cls99: lbStar(99).includes("lvsh"), cls100: lbStar(100).includes("lvsh") && wkStar(100).includes("lvsh"), n: document.getAnimations().filter(x => x.animationName === "lvglint").length }; });
      ok(an.lb.slice(0, 4).every(x => x === "none") && an.lb.slice(4).every(x => x === "lvglint2") && an.wk.slice(0, 4).every(x => x === "none") && an.wk.slice(4).every(x => x === "lvglint") && !an.cls99 && an.cls100,
        `${tag}: the stars of 100 and up shine (an animation), 1-99 do not`, an);
      await park(0, 0); await sleep(100); await shot(p, `colours-${tag}`, "#lvCols");
      await park(1870, 0); await sleep(100); await shot(p, `colours-shine-${tag}`, "#lvCols");
      await p.evaluate(() => document.getElementById("lvCols").remove());
      // a small star elsewhere (lobby seat / chat line / friends): the plain .lvstar
      await p.evaluate(() => { const d = document.createElement("div"); d.id = "lvT"; d.style.cssText = "position:fixed;left:10px;top:10px;z-index:99999;background:#123;padding:6px"; d.innerHTML = `<small>${lbStar(999)}</small> <small>${lbStar(42)}</small>`; document.body.appendChild(d); });
      const f4 = await fit(p, "#lvT .lvstar.l3");
      ok(f4 && f4.inside && f4.w <= 0.85, `${tag}: a small star (lobby, chat, friends): 999 fits`, f4);
      await shot(p, `small-${tag}`, "#lvT");
      await p.evaluate(() => { document.getElementById("lvT").remove(); go("home"); }); await sleep(400);
      // the end-of-week window (the world's best three with their levels)
      await p.evaluate(() => openWeeklyResults({ me: { rank: 4, won: 12000, league: 2 }, prizes: [1500, 750, 400], lastWeek: { week: "2026-W50", top: [
        { name: "Rhicky Boy", avatar: 1, frame: 0, country: "UZ", level: 999, won: 50000 }, { name: "Ann", avatar: 2, frame: 0, country: "TR", level: 140, won: 40000 }, { name: "Bob", avatar: 3, frame: 0, country: "RU", level: 7, won: 30000 }] } })); await sleep(900);
      const f5 = await fit(p, ".wkstar[data-l3]");
      ok(f5 && f5.text && f5.inside && f5.w <= 0.85, `${tag}: end-of-week window: a 3-digit level fits in its star`, f5);
      ok(await p.evaluate(() => [...document.querySelectorAll(".wkstar")].some(e => e.textContent === "999")), `${tag}: end-of-week window shows 999`);
      await shot(p, `weekly-${tag}`);
      await p.context().close();
    }
    ok(errs.length === 0, "no page errors", errs);
  } finally { if (b) await b.close(); srv.kill("SIGTERM"); await sleep(500); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {} }
  console.log(`pass ${pass}, fail ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
