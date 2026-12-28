// ==== Yandex Games package only (tools/yandex_page.py) ====
// (function declarations: they replace the game's own functions of the same name; at the top level only `var`)
// ---- the SDK: ads, "the game is ready", "a match is on / off"
function yandexInit() {
  const y = window.__YX.sdk; Y8.pre = true; Y8.lastBreak = Date.now();   // (the platform's own ad was just on: ours come at least 90 s later)
  if (y) {
    Y8.sdk = {
      showAd(o) {   // "reward": the reward only in onRewarded; anything else: a full-screen ad between matches
        return new Promise(resolve => {
          let over = false; const end = st => { if (over) return; over = true; clearTimeout(guard); try { o.adBreakDone && o.adBreakDone({breakStatus: st}); } catch (e) {} resolve(); };
          const guard = setTimeout(() => end("timeout"), 85000), open = () => { try { o.beforeAd && o.beforeAd(); } catch (e) {} };
          try {
            if (o.type === "reward") { let got = false; y.adv.showRewardedVideo({callbacks: {onOpen: open, onRewarded: () => { got = true; try { o.adViewed && o.adViewed(); } catch (e) {} }, onClose: () => end(got ? "viewed" : "dismissed"), onError: () => end("error")}}); }
            else y.adv.showFullscreenAdv({callbacks: {onOpen: open, onClose: was => end(was ? "viewed" : "notReady"), onError: () => end("error"), onOffline: () => end("error")}});
          } catch (e) { end("error"); }
        });
      }, trackCustomEvent() {}
    };
    Y8.adsReady = true; Y8.user = null;
  }
  updateY8Ui();
  window.__YX.onPause = () => y8Tick();
  setInterval(yxTick, 250); setInterval(yxSideArrows, 250);
}
var yxPlay = false, yxReady = false, yxBootAt = 0;
function yxPlaying() { return y8Solo() && !y8Held && !y8AdOn && !document.hidden && !$("modal").classList.contains("on"); }
function yxTick() {
  const y = window.__YX.sdk; if (!y) return; const f = y.features || {};
  if (!yxReady && !document.getElementById("boot")) {   // the logo is gone, the menu (or the first table) takes the player's touch
    if (!yxBootAt) yxBootAt = performance.now();
    else if (performance.now() - yxBootAt > 300) { yxReady = true; try { f.LoadingAPI && f.LoadingAPI.ready(); } catch (e) {} }
  }
  if (!yxReady) return;
  const p = yxPlaying();
  if (p !== yxPlay) { yxPlay = p; try { if (f.GameplayAPI) { if (p) f.GameplayAPI.start(); else f.GameplayAPI.stop(); } } catch (e) {} }
}

// ---- a table: always the computer (its name says so: the robot), the entry fee is taken and the prize is paid
var yxPaid = false;
function findOpponent(c) { return new Promise(resolve => setTimeout(() => { yxPaid = true; resolve({opp: botPlayer(c.lvl, c.lvl + 4)}); }, 1300)); }
function loungeHTML() { return ""; }
function playCity(c, rule) {
  const nine = rule === "nine" ? "nine" : "";
  if (cityLock(c)) return toast("🔒", cityLock(c), T(c.name));
  if (!nine && !profile.tutDone && !(profile.games | 0)) return vsScreen(c, c.prize, () => { yxPaid = true; return {opp: botPlayer(c.lvl, c.lvl + 2)}; }, f => startMatch("ai", c, f.opp));   // the very first game: the guide shows there, no fee
  if (profile.coins < c.fee) return openModal({icon: "😕", title: "Tanga yetmaydi", text: TT("{0} stoli uchun {1} tanga kerak. Sovg'alar yoki mini o'yinlardan tanga yig'ing.", T(c.name), fmt(c.fee)),
    buttons: [{label: "Bepul tanga", cls: "green", fn: () => toMenu("freeScr")}, {label: "Mini o'yinlar", cls: "orange", fn: () => toMenu("mini")}, {label: "Orqaga", cls: "gray", fn: () => toMenu("cities")}]});
  profile.coins -= c.fee; save(); updateNav();
  vsScreen(c, c.prize, () => findOpponent(c), f => startMatch("ai", c, f.opp, null, 0, nine));
}
function pickMissions() {   // only what this player can do today: no city that is still locked, no tournaments before the first few games
  const ok = m => { try { return m.k === "bigwin" ? !cityLock(CITIES[3]) : /^(tour|round)$/.test(m.k) ? (profile.games | 0) >= 5 : true; } catch (e) { return m.k !== "bigwin"; } };
  return shuffle(MISSIONS.map((m, i) => i).filter(i => ok(MISSIONS[i]))).slice(0, 4).map(i => ({i, c: 0, done: false}));
}
function joinTour(c, slot) { return joinTourLocal(c, slot); }

// ---- leagues: from the trophies on this device (they came from the weekly table of the server)
var YX_LG = [0, 60, 180, 400, 800, 1500, 2600, 4200, 6500, 10000];
function yxLeague() { const tp = roadTP(); let l = 0; while (l < YX_LG.length - 1 && l < LEAGUE_UI.length - 1 && tp >= YX_LG[l + 1]) l++; profile.league = l; if ((profile.bestLeague | 0) < l) profile.bestLeague = l; }

// ---- 💎: no purchases. A rewarded video from a button that says so, and the list of the other ways to get them
var YX_GEMS = 15;
function yxAdOk() { return !!(Y8.sdk && Y8.adsReady); }
function yxAdLeft() { return profile.adDay === today() ? Math.max(0, 10 - (profile.adCount | 0)) : 10; }
function yxVideo(n, ic) { return `▶ ${T("Video ko'rish")}: +${n} ${ic}`; }
function openDiamondStore(short) {
  const b = [];
  if (yxAdOk() && yxAdLeft() > 0) b.push({label: yxVideo(YX_GEMS, "💎"), cls: "green", fn: () => y8Rewarded("gems", () => { profile.gems = (profile.gems || 0) + YX_GEMS; toast("💎", "+" + YX_GEMS, T("Rahmat!")); })});
  b.push({label: "Kubok yo'li", cls: "blue", fn: () => toMenu("roadScr")}, {label: "Mavsum passi", cls: "purple", fn: () => toMenu("passScr")}, {label: "Yopish", cls: "gray", fn: () => {}});
  openModal({icon: "", title: short ? "Olmos yetmaydi!" : "Olmos", text: "", glam: true, extra: `<div class="yxgem"><div class="yxgemn"><span class="gem"></span>${fmt(profile.gems || 0)}</div><p>${T("Olmosni qanday olish mumkin:")}</p><ul><li>${T("reklama videosini ko'ring")}</li><li>${T("kubok yo'lidagi sovg'alar")}</li><li>${T("mavsum passi sovg'alari")}</li></ul></div>`, buttons: b});
}
function gemShort() { openDiamondStore(true); }
function usdBtn() { return ""; }

// ---- one more try of a mini game: one rewarded video
function noTries(k, again) {
  const b = [];
  if (yxAdOk()) b.push({label: `▶ ${T("Video ko'rish: yana 1 urinish")}`, cls: "green", fn: () => y8Rewarded("try-" + k, () => { profile[TRY_KEY[k]] = (profile[TRY_KEY[k]] | 0) + 1; toast("🎉", "+1", T(TRY_NAME[k])); setTimeout(() => again && again(), 60); })});
  b.push({label: "Yopish", cls: "gray", fn: () => {}});
  openModal({icon: "⏳", title: TRY_NAME[k], text: `${T("Keyingi bepul urinish")}: ${fmtDur(freeLeftMs(k))}`, extra: k === "wheel" ? `<div style="text-align:center">${oddsLink(k)}</div>` : "", buttons: b});
}
function buildMini() {
  const box = $("miniBody"), sub = k => freeReady(k) ? T("Bepul — 24 soatda 1 marta") : (profile[TRY_KEY[k]] | 0) ? `${T("Bepul")}: ${profile[TRY_KEY[k]]}` : `⏳ ${fmtDur(freeLeftMs(k))}`, btn = k => hasTry(k) ? T("Bepul o'ynash") : T("Yana o'ynash");
  const card = (cls, act, art, title, sb, bt, bc, badge) => `<div class="mgc ${cls}" data-act="${act}">${badge ? `<i class="dot">${badge}</i>` : ""}<div class="mgart"><img src="${IMG[art]}" alt=""></div><div class="mgtx"><b>${title}</b><small>${sb}</small></div><button class="mgbtn ${bc}">${bt}</button></div>`;
  box.innerHTML = `<div class="mggrid yx4">
${card("mg-teal", "wheel", "mg_wheel", T("Aylantirib yuting"), sub("wheel"), btn("wheel"), hasTry("wheel") ? "" : "paid", freeReady("wheel") ? 1 : "")}
${card("mg-gold", "lucky", "mg_dart", T("Omadli zarba"), sub("lucky"), btn("lucky"), hasTry("lucky") ? "" : "paid", freeReady("lucky") ? 1 : "")}
${card("mg-parch", "golden", "mg_gold", T("Oltin zarba"), `${T("Katta sovrinlar")}: 💵 10 · 🪙 75k${profile.goldShots ? ` · ${T("urinish")}: ${profile.goldShots}` : ""}`, profile.goldShots ? T("O'ynash") : `💎 ${GOLD_GEMS}`, profile.goldShots ? "" : "paid")}
${card("mg-felt", "boxes", "mg_box", T("Syurpriz qutilar"), `${T("Afsonaviy kiy bo'laklari")}${profile.sboxes ? ` · ${T("qutilar")}: ${profile.sboxes}` : ""}`, profile.sboxes ? T("Ochish") : `💎 ${BOX_GEMS}`, profile.sboxes ? "" : "paid")}
</div>`;
  box.querySelectorAll(".mgc").forEach(el => el.onclick = () => ({lucky: luckyEntry, wheel: () => hasTry("wheel") ? go("wheelScr") : noTries("wheel", () => go("wheelScr")), golden: goldenShot, boxes: openSurpriseBox})[el.dataset.act]());
}
function goldenShot() {
  if (!profile.goldShots) {
    if (mode !== "menu") toMenu("mini");
    return openModal({icon: "img:pile", title: "Oltin zarba", text: "Katta sovrinlar uchun 3 ta zarba.", extra: `<div class="reward">💵 10 · 💵 5 · 🪙 75 000 · 🪙 50 000</div>`, scene: "gold",
      buttons: [{label: `💎 ${GOLD_GEMS}`, cls: "purple", fn: () => { if ((profile.gems || 0) < GOLD_GEMS) return gemShort(); paidSpend("gems", GOLD_GEMS); profile.goldShots = 3; save(); updateNav(); goldenShot(); }}, {label: "Yopish", cls: "gray", fn: () => {}}]});
  }
  profile.goldShots--; save(); startLucky(true);
}

// ---- the row of the four table games: our own cards, the names in the player's language
function miniRow5() {
  const scr = $("mini"); if (!scr) return; let row = $("miniRow5");
  if (!row) { row = document.createElement("div"); row.id = "miniRow5"; row.className = "mr-row yxr"; scr.appendChild(row); }
  const g = [["shashka", 2.16, 23.7, "Shashka", shPick, 0], ["chess", 28.23, 23.96, "Shaxmat", mcPick, 0], ["air", 55.1, 20.16, "Aeroxokkey", hkPick, 1], ["ludo", 77.63, 20.19, "Ludo", ldPick, 1]];
  row.innerHTML = `<div class="mr-ban"><img src="img/yx_cards.webp" alt="" draggable="false">${g.map(([id, l, w, n, , up]) => `<button class="mr-pan${up ? " up" : ""}" data-g="${id}" style="--l:${l}%;--w:${w}%"><b>${esc(T(n))}</b><small>${esc(T("Botga qarshi yoki ikki kishi"))}</small></button>`).join("")}</div>`;
  row.querySelectorAll(".mr-pan").forEach((b, i) => b.onclick = () => { try { Snd.click(); } catch (e) {} g[i][4](); });
}

// ---- free gifts and today's tasks
function buildFree() {
  const box = $("freeBody"), left = Math.max(0, (profile.freeAt || 0) + FREE_EVERY - Date.now()), p = passState(), ad = yxAdOk() && yxAdLeft() > 0;
  const cashOk = ad && !(profile.adCashDay === today() && (profile.adCash | 0) >= CASH_AD_DAILY);
  const vid = (id, ic, title, n) => `<div class="card fr1"><div style="font-size:40px">${ic}</div><b>${T(title)}</b><small>+${fmt(n)} ${ic}</small><button class="btn green" id="${id}">▶ ${T("Video ko'rish")}</button></div>`;
  box.innerHTML = `<div class="freetop"><div class="card fr1"><div style="font-size:40px">🪙</div><b>${T("Bepul tanga")}</b><small>+50 🪙</small>${left ? `<button class="btn gray" disabled>⏱ ${hms(left)}</button>` : `<button class="btn green" id="frCoins">${T("Olish")}</button>`}</div>
${ad ? vid("frVid", "🪙", "Tanga", VID_COINS) + vid("frGem", "💎", "Olmos", YX_GEMS) : ""}${cashOk ? vid("frCash", "💵", "Naqd pul", 1) : ""}
<div class="card fr1"><img src="${IMG.chest}" alt="" style="height:52px;object-fit:contain"><b>${T("Sovg'alar yo'li")}</b><small>${profile.lastClaim !== today() ? T("Kunlik sovg'a tayyor!") : "⏱ " + hms(nextMidnight())}</small><button class="btn orange" data-go="rewards">${T("Ochish")}</button></div></div>
<div class="setsec">🎯 ${T("Kunlik missiyalar")}</div>
${p.ms.map((m, k) => { const d = MISSIONS[m.i]; return `<div class="mission msn2"><div class="mt"><b>${k + 1}. ${T(d.d)}</b><div class="mbar"><i style="width:${m.c / d.n * 100}%"></i></div><small class="muted">${m.c}/${d.n}</small></div>
<span class="rchip"><i class="ric">♞</i>+${d.pts}</span><span class="rchip"><span class="coin"></span>+${fmtS(d.pts * 4)}</span>${m.done ? `<div class="dmd">✅</div>` : `<button class="btn green" data-mplay="${d.k}" style="padding:6px 16px">${T("O'ynash")}</button>`}</div>`; }).join("")}`;
  const again = () => { try { if ($("freeScr").classList.contains("on")) buildFree(); } catch (e) {} };
  if ($("frCoins")) $("frCoins").onclick = () => { profile.freeAt = Date.now(); addCoins(50); Snd.coin(6); toast("🪙", "+50", T("Bepul tanga")); buildFree(); updateHomeDots(); };
  if ($("frVid")) $("frVid").onclick = () => y8Rewarded("free-coins", () => { addCoins(VID_COINS); toast("🪙", "+" + fmt(VID_COINS), T("Rahmat!")); setTimeout(again, 50); });
  if ($("frGem")) $("frGem").onclick = () => y8Rewarded("gems", () => { profile.gems = (profile.gems || 0) + YX_GEMS; toast("💎", "+" + YX_GEMS, T("Rahmat!")); setTimeout(again, 50); });
  if ($("frCash")) $("frCash").onclick = () => y8Rewarded("bank-cash", () => { profile.cash = (profile.cash || 0) + 1; toast("💵", "+1", T("Rahmat!")); setTimeout(again, 50); });
  box.querySelectorAll("[data-mplay]").forEach(b => b.onclick = () => { const k = b.dataset.mplay; k === "tour" || k === "round" ? go("tourScr") : k === "lucky" ? luckyEntry() : go("cities"); });
}

// ---- two players on one device
function buildWithFr() {
  const box = $("wfBody"), art9 = `background-image:url(${PRO_BAN});background-size:520% auto;background-position:`, card = (cls, act, art, title, sub) => `<div class="mgc wfn ${cls}" data-act="${act}"><div class="mgart" style="${IMG[art] ? `background-image:url(${IMG[art]})` : art9 + art}"></div><div class="mgtx"><b>${T(title)}</b><small>${T(sub)}</small></div><button class="mgbtn">${T("O'ynash")}</button></div>`;
  box.innerHTML = `<div class="wfgrid">${card("wf-two", "pvp", "wfc_two", "Bitta qurilmada 2 kishi", "Navbatma-navbat o'ynang")}${card("wf-code", "nine", "72% 45%", "9-ball: ikki kishi", "1 dan 9 gacha tartib bilan")}${card("wf-key", "team", "95.5% 45%", "2v2 jamoa", "Do'st bilan juft bo'lib")}${card("wf-cap", "practice", "wfc_cap", "Mashq", "Erkin zarbalar, raqibsiz")}</div>`;
  const acts = {pvp: () => startMatch("pvp", CITIES[1]), nine: proStartNineHot, team: proPickTeam, practice: () => startMatch("practice", CITIES[0])};
  box.querySelectorAll(".mgc").forEach(el => el.onclick = () => acts[el.dataset.act]());
}

// ---- Showdown: the week's points and prizes (without the table of other players)
function showdownScreen() {
  const s = sdState(), box = $("evBody");
  box.innerHTML = `<div class="evhead"><button class="btn gray" id="evBack">‹ ${T("Tadbirlar")}</button><div class="h" style="font-size:26px;color:#ffe27a">♞ ${T("Haftalik sinov")} · ${fmt(s.pts)}</div><div class="muted">⏱ ${hms(weekEnds() - Date.now())}</div></div>
<div class="sdms">${SD_MILESTONES.map(([need, r], i) => { const [ic, q] = rewIcon2(r), got = s.got[i], ok = s.pts >= need; return `<div class="sdm${got ? " got" : ok ? " ok" : ""}"><div style="font-size:30px">${ic}</div><b>${q}</b><small>♞ ${fmt(need)}</small>${got ? "✅" : ok ? `<button class="btn green" data-sdc="${i}">${T("Olish")}</button>` : "🔒"}</div>`; }).join("")}</div>
<p class="muted" style="text-align:center;margin-top:12px">${T("Har bir g'alaba ochko beradi. Hafta oxirigacha sovg'alarni oling!")}</p>`;
  $("evBack").onclick = buildEvents;
  box.querySelectorAll("[data-sdc]").forEach(b => b.onclick = () => { const i = +b.dataset.sdc; if (s.got[i]) return; s.got[i] = 1; giveReward2(SD_MILESTONES[i][1]); Snd.coin(6); save(); showdownScreen(); });
}

// ---- settings and profile: the rows that belong to the game server, accounts and purchases are taken out of what the game draws
function buildSettings() {
  buildSettings0();
  const body = $("setBody"), row = sel => { const e = body.querySelector(sel); return e && e.closest(".setrow"); }, rm = e => { if (e) e.remove(); };
  for (const s of ['[data-t="music"]', '[data-s="cheer"]', '[data-s="allowFriend"]', '[data-t="showOnline"]', '[data-t="notifyFr"]', "#setAdPrivRow", "#setLogin", "#setSwitch", "#setKey", "#setRecover", "#setPay", "#setLab", "#setChan", '[data-t="chanName"]']) rm(row(s));
  body.querySelectorAll(".chanonly").forEach(rm);
  body.querySelectorAll(".setrow").forEach(r => { if (!r.querySelector("button,select,input")) rm(r); });
  const secs = [...body.children].filter(e => e.classList.contains("setsec")); secs.forEach(s => { const n = s.nextElementSibling; if (!n || n.classList.contains("setsec")) rm(s); });
  const del = $("setDelete"); if (del) { del.textContent = "🗑 " + T("O'yin saqlanishini o'chirish: tugma"); del.closest(".setrow").querySelector("b").textContent = T("O'yin saqlanishini o'chirish"); del.onclick = () => openModal({icon: "⚠️", title: "O'yin saqlanishini o'chirish", text: "Hamma tanga, kiylar va yutuqlar o'chadi. Buni qaytarib bo'lmaydi.", buttons: [{label: "O'chirish", cls: "red", fn: () => window.__b8Wipe()}, {label: "Bekor qilish", cls: "gray", fn: () => {}}]}); }
  body.querySelectorAll(".setsec").forEach(e => { if (/☁/.test(e.textContent)) e.textContent = "💾 " + T("Saqlash"); });
  const ic = ["🖼️", "⚡"]; body.querySelectorAll("span.sri:empty").forEach((e, i) => { e.classList.add("yxri"); e.textContent = ic[i % 2]; });   // (these rows had an empty place for the picture)
  if (del) del.closest(".setrow").insertAdjacentHTML("afterbegin", '<span class="sri yxri">💾</span>');
  const last = body.lastElementChild; if (last && last.classList.contains("muted")) last.textContent = "Royal Billiard 8";
}
function buildProfile() {
  yxLeague(); buildProfile0();
  const b = $("profBody"), rm = e => { if (e) e.remove(); };
  rm($("pCopy") && $("pCopy").closest(".pline")); rm($("pCountry") && $("pCountry").closest(".pline")); b.querySelectorAll(".pline").forEach(e => { if (/🛡/.test(e.textContent)) rm(e); });
  rm($("pVip")); rm($("pGifts")); const ch = new Set([T("Olingan olqishlar"), T("Yuborilgan olqishlar")]); b.querySelectorAll(".pst").forEach(e => { if (e.firstChild && ch.has(e.firstChild.textContent)) rm(e); });
}
// ---- 1.6.2, 2.2: a computer's mouse: the lists that go sideways (the cities, the road of prizes, the season pass) could be moved only with a finger. Now also with the wheel, by dragging, and with an arrow at each end
var yxMouse = matchMedia("(hover:hover) and (pointer:fine)"), yxSideEl = null, yxArr = null;
function yxSideOf(el, dy) {   // the sideways list under the mouse; null when something there still moves up / down by itself
  for (let e = el; e && e.nodeType === 1 && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e);
    if (dy && /auto|scroll/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1 && (dy < 0 ? e.scrollTop > 0 : e.scrollTop + e.clientHeight < e.scrollHeight - 1)) return null;
    if (/auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 6) return e; }
  return null;
}
function yxSideArrows() {
  const scr = !$("modal").classList.contains("on") && document.querySelector(".screen.on:not(#modal)"), e = yxMouse.matches && scr && scr.querySelector("#cityList,.carousel,#rdTrack,.passwrap");
  if (!yxArr) { yxArr = [-1, 1].map(d => { const b = document.createElement("button"); b.className = "yxarr"; b.textContent = d < 0 ? "‹" : "›"; b.onclick = () => { if (yxSideEl) { Snd.click(); yxSideEl.scrollBy({left: d * yxSideEl.clientWidth * 0.8, behavior: "smooth"}); } }; document.body.appendChild(b); return b; }); }
  yxSideEl = e && e.clientWidth && e.scrollWidth > e.clientWidth + 6 ? e : null;
  const r = yxSideEl && yxSideEl.getBoundingClientRect(), at = yxSideEl && [yxSideEl.scrollLeft > 4, yxSideEl.scrollLeft + yxSideEl.clientWidth < yxSideEl.scrollWidth - 4];
  yxArr.forEach((b, i) => { const on = !!(at && at[i]); b.classList.toggle("on", on); if (on) { b.style.top = Math.round(r.top + r.height / 2 - 24) + "px"; b.style.left = Math.round(i ? Math.min(innerWidth - 42, r.right - 17) : Math.max(2, r.left - (yxSideEl.classList.contains("passwrap") ? 2 : 23))) + "px"; } });
}
addEventListener("wheel", e => { if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; const q = yxSideOf(e.target, e.deltaY); if (!q) return; q.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1); }, {passive: true});
(() => { let q = null, x0 = 0, s0 = 0, moved = false;
  addEventListener("mousedown", e => { moved = false; q = e.button === 0 && yxMouse.matches && !(e.target.closest && e.target.closest("input,select,textarea,canvas")) ? yxSideOf(e.target, 0) : null; if (q) { x0 = e.clientX; s0 = q.scrollLeft; } }, true);
  addEventListener("mousemove", e => { if (!q) return; if (!(e.buttons & 1)) { q = null; return; } if (Math.abs(e.clientX - x0) > 6) moved = true; if (moved) q.scrollLeft = s0 - (e.clientX - x0); }, true);
  addEventListener("mouseup", () => { q = null; if (moved) setTimeout(() => { moved = false; }, 60); }, true);
  addEventListener("click", e => { if (moved) { moved = false; e.preventDefault(); e.stopPropagation(); } }, true); })();   // (the end of a drag is not a press on a card)

// ---- how to play (2.2): from the home screen, for a mouse and for a finger
function yxGuide() {   // the steps of the first match's guide (TUT_STEPS), all on one page
  const pc = matchMedia("(hover:hover) and (pointer:fine)").matches, ic = {ball: "🎯", power: "💪", spin: "🌀", fine: "🔍", pockets: "🎱"};
  openModal({icon: "", title: "Qanday o'ynaladi", text: "", glam: true, extra: `<div class="yxgl">${tutSteps().map(st => `<div class="card yxg"><span>${ic[st.at]}</span><div><b>${T(st.t)}</b><small>${T(pc ? st.pc : st.ph)}</small></div></div>`).join("")}</div>`,
    buttons: [{label: "Mashq", cls: "green", fn: () => startMatch("practice", CITIES[0])}, {label: "Darslar", cls: "blue", fn: () => setTimeout(proPickLesson, 60)}, {label: "Yopish", cls: "gray", fn: () => {}}]});
}

// ---- chess: plain chess pieces (the flat board had the pieces of the "magic" set)
Object.assign(MC_LAYERS, {
  1: [["p", "M15.5 36 C16.5 30 20 28 20.3 22.5 H24.7 C25 28 28.5 30 29.5 36 Z", "m"], ["p", "M16.5 22.6 Q22.5 19.6 28.5 22.6 Q22.5 25.6 16.5 22.6 Z", "m"], ["c", [22.5, 15.2, 5.9], "m"]],
  2: [["p", "M12.5 36 C12.5 29.5 17 26.5 20.5 22.5 C17.5 22.5 14.8 24 13 22.4 C11.2 20.8 12 18.4 13.5 16.2 L17.4 10.6 L18 5.4 L21.9 9 C28.4 9.6 33.6 15 33 36 Z", "m"], ["p", "M26.6 11.6 C30.6 16 31.2 26 30.2 33.5", "l"], ["c", [19.6, 14.2, 1.15], "d"], ["c", [14.5, 19.8, 0.75], "d"]],
  3: [["p", "M16 36 C17 30.5 19.5 29 19.8 25.5 H25.2 C25.5 29 28 30.5 29 36 Z", "m"], ["p", "M22.5 7.8 C28.6 12 30.2 17.4 27.6 23.4 H17.4 C14.8 17.4 16.4 12 22.5 7.8 Z", "m"], ["p", "M15.2 25 Q22.5 21.8 29.8 25 Q22.5 28.2 15.2 25 Z", "m"], ["p", "M25 11.8 L21.6 17.6", "l"], ["c", [22.5, 6, 2], "a"]]
});
