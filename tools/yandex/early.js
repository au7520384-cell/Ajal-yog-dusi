// ==== Yandex Games package only: what the game contains, decided before the first screen is drawn (tools/yandex_page.py puts this in front of the start-up lines) ====
(function yxContent() {
  const C = window.__YXC, cut = (list, keep) => { const a = list.filter(keep); list.splice(0, list.length, ...a); };
  // cues: no countries' flags, no VIP bundles (they were sold for money), nothing about gods and magic, no cross (s34, the sphinx) (3.4.2, 3.4.5)
  cut(CUES, c => c.cat !== "country" && c.cat !== "vip" && !/^sh_/.test(c.id) && !["s34", "x8", "x11", "x16", "x17", "x18", "x19", "x23", "x27", "x28"].includes(c.id));
  for (const c of CUES) if (c.cat === "victory" && c.city >= CITIES.length) c.city = CITIES.length - 1;
  if (!CUES.some(c => c.id === profile.cue)) profile.cue = "start";
  cut(EXTRA_TABLES, t => !t.vip && !/^xh_/.test(t.id) && !C.notbl[t.id]);
  if (profile.tableSkin && !tableById(profile.tableSkin)) profile.tableSkin = "";
  // frames are kept in the list (they are named by their place in it), the VIP and the scary ones are never shown or given
  FRAMES.forEach(f => { if (f.vip || f.shopH) { f.prem = 1; f.ps = 1; f.vip = 0; f.shopH = 0; } });
  if (C.noav[profile.avatar]) { profile.avatar = randPortrait("m"); }
  { const i = GSHOP.findIndex(x => x.id === "country"); if (i >= 0) GSHOP.splice(i, 1);
    const t = {t500: " ×60 000", t2900: " ×320 000", t10000: " ×1 000 000"};
    for (const it of GSHOP) if (t[it.id]) Object.defineProperty(it, "title", {get: () => T("Tanga") + t[it.id]}); else if (/^p\d/.test(it.id)) Object.defineProperty(it, "title", {get: () => T("Grandmaster kiyi") + ": " + T("kiy bo'laklari") + " ×10"});
      else { const k = {cbox: "Kolleksiya qutisi", avatar: "Maxsus avatar"}[it.id]; if (k) Object.defineProperty(it, "title", {get: () => T(k)}); } }
  // missions, achievements and medals that needed the game server
  { const m = MISSIONS.find(x => x.k === "club"); if (m) Object.assign(m, {k: "pot", n: 20, pts: 90, d: "20 ta shar tushiring"}); }
  cut(ACH2, a => a.id !== "club" && a.id !== "vip1");
  MEDALS[3] = ["Do'stlar bilan", "Bitta qurilmada 5 ta o'yin o'ynang", p => (p.pvpGames | 0) >= 5];
  MEDALS[4] = ["Jamoa o'yini", "Bitta qurilmada 20 ta o'yin o'ynang", p => (p.pvpGames | 0) >= 20];
  MEDALS[14] = ["Xalqaro o'yin", "3 xil shaharda yuting", p => Object.values(p.cityWins || {}).filter(n => n > 0).length >= 3];
  MEDALS[27] = ["Elite", "Premium kiy oling", p => p.cues.some(id => /^(pc_|nc_)/.test(id))];
  SEASONS[9][0] = "Qizil oy";
  for (const c of CUPS) if (c.region) { c.region = null; c.who = "Hamma uchun"; }   // no countries here: every cup is open to everybody
  profile.country = ""; profile.countryManual = true; if (!profile.gender) profile.gender = "n";
})();
