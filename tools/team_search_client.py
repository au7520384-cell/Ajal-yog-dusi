#!/usr/bin/env python3
"""Dec 11 (10): the page side of two owner requests (index.html).
 1) Online 2v2 room window like the shashka room: Start looks for other players (a gold "searching" seat with a clock, Cancel, "Start now", the hint that a friend can still
    join by the code), 🎤 / 🔊 keys (the RoomVoice mesh over the 2v2 room: tvoice), 👥 invite a friend (a challenge with game "team"); the voice goes on in the 2v2 match (the game's mic / speaker keys).
 2) 9-ball: the list has "Online: find an opponent" (the table chooser in search mode: a tap = a random 9-ball opponent, like the 8-ball venues, a bot after 15 s) and
    "Online: with friends" (the lobby, as before: code, world chat, invite friends); the chooser has the two tabs.
Run from the repo root; refuses to run twice."""
import sys, pathlib

P = pathlib.Path("index.html")
s = P.read_text(encoding="utf8")
if "function tnSearch(" in s:
    sys.exit("already applied")


def rep(old, new, n=1):
    global s
    c = s.count(old)
    assert c == n, (c, old[:160])
    s = s.replace(old, new)


# ================================================================ 2v2: state, the room messages
rep('const TN = {R: null, code: "", early: [], down: 0, tryAt: 0, busy: 0, err: ""};',
    'const TN = {R: null, code: "", early: [], down: 0, tryAt: 0, busy: 0, err: "", sAt: 0, sCode: ""};   // sAt: when the room began to search (the clock of the window)')

rep('''Net.on("troom", m => {
  TN.R = m; TN.code = m.code; TN.err = "";
  const G = game;''', '''Net.on("troom", m => {
  const prev = TN.R, cnt = r => (r && Array.isArray(r.seats) ? r.seats.filter(Boolean).length : 0);
  if (m.search && m.state === "open") { if (!TN.sAt || TN.sCode !== m.code) { TN.sAt = Date.now() - (m.sat | 0); TN.sCode = m.code; } } else TN.sAt = 0;
  if (prev && prev.search && prev.state === "open" && cnt(m) > cnt(prev)) { try { toast("🎯", T("O'yinchi topildi!"), ""); Snd.found(); } catch (e) {} }   // (the search brought a player - a stranger, or a friend by the code)
  TN.R = m; TN.code = m.code; TN.err = "";
  try { RV.members(); } catch (e) {}   // (the voice room follows the seats)
  const G = game;''')

rep('''  if (m.resume) {   // the server does not know this room any more (it restarted) or this seat was given up
    TN.R = null; TN.code = "";''', '''  if (m.resume) {   // the server does not know this room any more (it restarted) or this seat was given up
    TN.R = null; TN.code = ""; TN.sAt = 0; try { RV.stop(); } catch (e) {}''')

rep('''function tnLeave() {
  try { Net.send({t: "tleave"}); } catch (e) {}
  TN.R = null; TN.code = ""; tnClose();
}''', '''function tnLeave() {
  try { Net.send({t: "tleave"}); } catch (e) {}
  TN.R = null; TN.code = ""; TN.sAt = 0; try { RV.stop(); } catch (e) {} tnClose();
}''')

rep('''G.tnet.left = true; try { Net.send({t: "tleave"}); } catch (e) {} TN.R = null; TN.code = ""; }''',
    '''G.tnet.left = true; try { Net.send({t: "tleave"}); } catch (e) {} TN.R = null; TN.code = ""; TN.sAt = 0; try { RV.stop(); } catch (e) {} }''')

# ---- the window's keys
rep('''    else if (a === "sit") { Net.send({t: "tmove", seat: +b.dataset.seat}); }
    else if (a === "start") tnStartRoom();
  });''', '''    else if (a === "sit") { Net.send({t: "tmove", seat: +b.dataset.seat}); }
    else if (a === "start") tnStartRoom();
    else if (a === "search") tnSearch();
    else if (a === "unsearch") Net.send({t: "tsearch", on: 0});
    else if (a === "invite") brInviteBox(TN.code, "team");   // (👥: a friend of mine gets a challenge that opens this 2v2 room)
    else if (a === "mic" || a === "spk") shVoiceBtn(a);       // (the voice room of the 2v2 room: RoomVoice over "tvoice")
  });''')

rep('''function tnInvite(code, tries = 0) {   // an invite link was opened''', '''function tnSearch() {   // Start with free seats: other players are looked for (the owner, Dec 11: "like the shashka room"); the bots go with it: the server starts with them when the gathering time is over
  const R = TN.R; if (!R || R.state !== "open") return;
  const bots = [0, 1, 2, 3].map(() => { const b = botPlayer(12, 25); return {name: b.name, avatar: b.avatar, frame: b.frame, level: b.level, country: "", cue: b.cue}; });
  Net.send({t: "tsearch", on: 1, bots});
}
const tnMmss = t => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
const tnClock = () => tnMmss(TN.sAt ? Math.max(0, Math.floor((Date.now() - TN.sAt) / 1000)) : 0);   // how long the room searches
const tnGoClock = () => { const R = TN.R, g = R && R.gather ? R.gather : 30000; return tnMmss(TN.sAt ? Math.max(0, Math.ceil((TN.sAt + g - Date.now()) / 1000)) : 0); };   // 2 - 3 people: when the match starts with the bots
setInterval(() => { if (!TN.sAt) return; for (const e of document.querySelectorAll("#tnRoom .tn-st")) e.textContent = tnClock(); for (const e of document.querySelectorAll("#tnRoom .tn-go")) e.textContent = tnGoClock(); }, 1000);
function tnInvite(code, tries = 0) {   // an invite link was opened''')

# ---- the room part of the window
rep('''  const mySeat = R.seats.findIndex(s => s && s.uid === me), host = mySeat === R.host, hs = R.seats.filter(Boolean).length;
  const slot = i => { const s = R.seats[i];
    if (s) return `<div class="tn-seat${i === mySeat ? " me" : ""}${s.away ? " away" : ""}">${avHTML(s.avatar, s.frame, 44)}<div class="tn-nm"><b>${esc(pname(s.name))}${i === R.host ? " 👑" : ""}</b><small>${s.away ? T("aloqa uzildi") : i === mySeat ? T("Siz") : lbStar(s.level)}</small></div></div>`;
    return `<button class="tn-seat free" data-a="sit" data-seat="${i}"><span class="tn-plus">+</span><div class="tn-nm"><b>${T("Bo'sh o'rin")}</b><small>🤖 ${T("bot o'ynaydi")}</small></div></button>`; };
  body.innerHTML = `<div class="tn-codebar"><span>${T("Xona kodi")}</span><b class="tn-codev">${esc(R.code)}</b><button class="btn blue" data-a="copy">📋</button>${NO_SOCIAL ? "" : `<button class="btn green" data-a="share">📤 ${T("Taklif")}</button>`}${host && hs < 4 && R.state === "open" && typeof brWorldOk === "function" && brWorldOk() ? `<button class="btn orange" data-a="world">🌐 ${T("Dunyo chati")}</button>` : ""}</div>
    <div class="tn-teams"><div class="tn-team a"><h4>${T("1-jamoa")}</h4>${slot(0)}${slot(1)}</div><div class="tn-vs">VS</div><div class="tn-team b"><h4>${T("2-jamoa")}</h4>${slot(2)}${slot(3)}</div></div>
    <div class="tn-foot">${host ? `<button class="btn green" data-a="start"${hs < 2 ? " disabled" : ""}>${T("Boshlash")}</button><small>${hs < 2 ? T("Kamida 2 ta o'yinchi kerak") : T("Bo'sh o'rinlarni botlar to'ldiradi")}</small>` : `<small>${T("Xona egasi boshlashini kuting…")}</small>`}</div>`;
}''', '''  const mySeat = R.seats.findIndex(s => s && s.uid === me), host = mySeat === R.host, hs = R.seats.filter(Boolean).length, live = R.seats.filter(s => s && !s.away).length;
  const srch = !!R.srch && R.state === "open", seek = srch && !!R.search;   // (srch: the server can look for other players - an older one cannot: then Start needs 2 phones, as before)
  const slot = i => { const s = R.seats[i];
    if (s) return `<div class="tn-seat${i === mySeat ? " me" : ""}${s.away ? " away" : ""}">${avHTML(s.avatar, s.frame, 44)}<div class="tn-nm"><b>${esc(pname(s.name))}${i === R.host ? " 👑" : ""}</b><small>${s.away ? T("aloqa uzildi") : i === mySeat ? T("Siz") : lbStar(s.level)}</small></div></div>`;
    if (seek) return `<div class="tn-seat free tn-seek"><span class="tn-plus tn-spin">🔎</span><div class="tn-nm"><b>${T(mySeat >= 0 && (i >> 1) === (mySeat >> 1) ? "Sherik qidirilmoqda…" : "Raqib qidirilmoqda…")}</b><small class="tn-st">${tnClock()}</small></div></div>`;   // (my side: a partner is looked for; the other side: opponents)
    return `<button class="tn-seat free" data-a="sit" data-seat="${i}"><span class="tn-plus">+</span><div class="tn-nm"><b>${T("Bo'sh o'rin")}</b><small>🤖 ${T("bot o'ynaydi")}</small></div></button>`; };
  const foot = !host ? `<small>${T("Xona egasi boshlashini kuting…")}</small>${seek ? `<small>🔎 ${T("Raqib qidirilmoqda…")} <b class="tn-st">${tnClock()}</b></small>` : ""}`
    : !srch ? `<button class="btn green" data-a="start"${hs < 2 ? " disabled" : ""}>${T("Boshlash")}</button><small>${hs < 2 ? T("Kamida 2 ta o'yinchi kerak") : T("Bo'sh o'rinlarni botlar to'ldiradi")}</small>`
    : seek ? `<div class="tn-row"><button class="btn gray" data-a="unsearch">${T("Bekor qilish")}</button>${live >= 2 ? `<button class="btn green" data-a="start">${T("Hozir boshlash")}</button>` : ""}</div><small>🔎 ${T("Raqib qidirilmoqda…")} <b class="tn-st">${tnClock()}</b>${live >= 2 ? ` · ${TT("Boshlanishiga: {0}", `<b class="tn-go">${tnGoClock()}</b>`)}` : ""}</small>`
    : hs >= 4 ? `<button class="btn green" data-a="start">${T("Boshlash")}</button>`
    : `<button class="btn green" data-a="search">${T("Boshlash")}</button><small>${T("Bo'sh o'rinlarga o'yinchilar qidiriladi")}</small>`;   // (Start with free seats = the search; 2+ people can still start at once from the search: "Start now")
  body.innerHTML = `<div class="tn-codebar"><span>${T("Xona kodi")}</span><b class="tn-codev">${esc(R.code)}</b><button class="btn blue" data-a="copy">📋</button>${NO_SOCIAL ? "" : `<button class="btn green" data-a="share">📤 ${T("Taklif")}</button>`}${R.state === "open" && hs < 4 ? `<button class="btn blue" data-a="invite" title="${esc(T("Do'stni chaqirish"))}" aria-label="${esc(T("Do'stni chaqirish"))}">👥</button>` : ""}${host && hs < 4 && R.state === "open" && typeof brWorldOk === "function" && brWorldOk() ? `<button class="btn orange" data-a="world">🌐 ${T("Dunyo chati")}</button>` : ""}</div>
    <div class="tn-teams"><div class="tn-team a"><h4>${T("1-jamoa")}</h4>${slot(0)}${slot(1)}</div><div class="tn-vs">VS</div><div class="tn-team b"><h4>${T("2-jamoa")}</h4>${slot(2)}${slot(3)}</div></div>
    <div class="tn-hrow"><p class="tn-hint">${T(seek ? "Qidiruv paytida do'stingiz ham kod bilan qo'shila oladi" : "Do'stingiz 🔑 tugmasini bosib, shu kodni kiritadi.")}</p><span class="tn-vc"><button class="sh-b" data-a="mic"></button><button class="sh-b" data-a="spk"></button></span></div>
    <div class="tn-foot">${foot}</div>`;
  try { RV.paint(); } catch (e) {}
}''')

rep('''html.mh460 :is(#tnRoom,#brRoom) .tn-or{margin:3px 0}`;''', '''html.mh460 :is(#tnRoom,#brRoom) .tn-or{margin:3px 0}
#tnRoom .tn-seat.tn-seek{border-color:#ffd45a;background:#2a2410}#tnRoom .tn-spin{font-size:22px;animation:brSeek 1.6s ease-in-out infinite}#tnRoom .tn-st,#tnRoom .tn-go{font-variant-numeric:tabular-nums}
#tnRoom .tn-row{display:flex;gap:10px;justify-content:center;align-items:center;flex-wrap:wrap}
#tnRoom .tn-hrow{display:flex;align-items:center;justify-content:center;gap:12px;margin:6px 0 2px}#tnRoom .tn-hrow .tn-hint{margin:0;flex:0 1 auto}#tnRoom .tn-vc{display:flex;gap:8px;flex:none}
#tnRoom .sh-b{width:46px;height:46px;border-radius:50%;border:2px solid #fff3;background:linear-gradient(#2a3d7a,#101c46);color:#fff;font-size:20px;display:flex;align-items:center;justify-content:center;padding:0;box-shadow:0 3px 0 #0008;cursor:pointer}
#tnRoom .sh-b svg{width:60%;height:60%;fill:#fff}#tnRoom .sh-b.on{border-color:#8dff9a;box-shadow:0 0 12px #8dff9a88}#tnRoom .sh-b.mute{border-color:#ff9a8a}#tnRoom .sh-b.off{opacity:.6}
html.mh460 #tnRoom .sh-b{width:40px;height:40px}html.mh460 #tnRoom .tn-hrow{margin:3px 0 0}`;''')

# ================================================================ RoomVoice: the 2v2 room is a voice room too (its seats; the signalling goes as "tvoice")
rep('''  const me = () => String(brMy()), others = () => (BR.R ? BR.R.seats.filter(s => s && String(s.uid) !== me()) : []);''',
    '''  const rvR = () => (typeof TN !== "undefined" && TN.R) || BR.R;   // the room whose seats talk: the 2v2 room (its waiting room and its match) or the board / arcade / Ludo room
  const me = () => String(brMy()), others = () => { const R = rvR(); return R ? R.seats.filter(s => s && !s.gone && String(s.uid) !== me()) : []; };''')
rep('''  const send = (k, to, d, re) => Net.send({t: "bvoice", k, to: to || undefined, d: d || undefined, re: re ? 1 : undefined});''',
    '''  const send = (k, to, d, re) => Net.send({t: typeof TN !== "undefined" && TN.R ? "tvoice" : "bvoice", k, to: to || undefined, d: d || undefined, re: re ? 1 : undefined});''')
rep('''    if (!BR.R || !m || !m.from || String(m.from) === me() || !others().some(s => String(s.uid) === String(m.from))) return;''',
    '''    if (!rvR() || !m || !m.from || String(m.from) === me() || !others().some(s => String(s.uid) === String(m.from))) return;''')
rep('''    if (starting || !BR.R) return;''', '''    if (starting || !rvR()) return;''')
rep('''      if (!BR.R) return;
      mic = s; want = true;''', '''      if (!rvR()) return;
      mic = s; want = true;''')
rep('''    for (const b of document.querySelectorAll('#brRoom [data-a="mic"],#shScr [data-a="mic"],''', '''    for (const b of document.querySelectorAll('#brRoom [data-a="mic"],#tnRoom [data-a="mic"],#shScr [data-a="mic"],''')
rep('''    for (const b of document.querySelectorAll('#brRoom [data-a="spk"],#shScr [data-a="spk"],''', '''    for (const b of document.querySelectorAll('#brRoom [data-a="spk"],#tnRoom [data-a="spk"],#shScr [data-a="spk"],''')
assert s.count('b.style.display = onl || b.closest("#brRoom") ? "" : "none";') == 2
s = s.replace('b.style.display = onl || b.closest("#brRoom") ? "" : "none";', 'b.style.display = onl || b.closest("#brRoom,#tnRoom") ? "" : "none";')
rep('''    for (const a of els) a.muted = sm() || (gate && a._uid && !gate.from(a._uid));
  }''', '''    for (const a of els) a.muted = sm() || (gate && a._uid && !gate.from(a._uid));
    try { if (tnMatch()) Voice.ui(); } catch (e) {}   // (a 2v2 match: the game's own mic / speaker keys show this voice room)
  }''')

# ---- the game's mic / speaker keys in a 2v2 match: the 2v2 room's voice
rep('''function ui() {
const on_ = online(), show = shown();''', '''function ui() {
{ let tm = false; try { tm = tnMatch(); } catch (e) {}   // an online 2v2 match: the keys are the 2v2 room's voice room (RoomVoice), the one of its waiting room
  if (tm && typeof RV !== "undefined") { const v = RV.state(), talk = v.want && v.mic && !v.muted && !v.listenOnly, so = MicHub.spkOff(), mi = talk ? IC.mic : IC.micOff, si = so ? IC.spkOff : IC.spk;
    btn().style.display = spk().style.display = ""; btn().className = "gbtn gv " + (!v.want ? "" : talk ? "on" : "mute"); spk().className = "gbtn gv" + (so ? " off" : "");
    if (btn().dataset.i !== mi) { btn().dataset.i = mi; btn().innerHTML = mi; } if (spk().dataset.i !== si) { spk().dataset.i = si; spk().innerHTML = si; }
    btn().title = T(!v.want ? "Ovozli xona" : talk ? "Mikrofon yoqiq" : v.listenOnly ? "Faqat eshitish rejimi" : "Mikrofon o'chiq"); return; } }
const on_ = online(), show = shown();''')
rep('''btn().onclick = () => {
if (!online()) return toast("🎤",''', '''btn().onclick = () => {
{ let tm = false; try { tm = tnMatch(); } catch (e) {} if (tm) { shVoiceBtn("mic"); return ui(); } }
if (!online()) return toast("🎤",''')
rep('''spk().onclick = () => {
const off = !MicHub.spkOff(); MicHub.setSpk(off);''', '''spk().onclick = () => {
{ let tm = false; try { tm = tnMatch(); } catch (e) {} if (tm) { shVoiceBtn("spk"); return ui(); } }
const off = !MicHub.spkOff(); MicHub.setSpk(off);''')

# ---- 👥: the invite box of the board rooms names any room (the 2v2 room: game "team")
rep('''function brInviteBox() {
  const code = BR.code, game = BR.game || BR.want;''', '''function brInviteBox(code0, game0) {   // (code0 / game0: another room's - the 2v2 room's "team")
  const own = typeof code0 === "string" && !!code0, code = own ? code0 : BR.code, game = own ? game0 : BR.game || BR.want;''')
rep('''const CH_GAMES = {shashka: {name: "Shashka", icon: "⚫"}, magic: {name: "Sehrli shaxmat", icon: "♟️"}, mafia: {name: "Mafiya", icon: "🕵️"}, hockey: {name: "Aeroxokkey", icon: "🏒"}, ludo: {name: "Ludo", icon: "\\u{1F3B2}\\uFE0F"}};''',
    '''const CH_GAMES = {shashka: {name: "Shashka", icon: "⚫"}, magic: {name: "Sehrli shaxmat", icon: "♟️"}, mafia: {name: "Mafiya", icon: "🕵️"}, hockey: {name: "Aeroxokkey", icon: "🏒"}, ludo: {name: "Ludo", icon: "\\u{1F3B2}\\uFE0F"}, team: {name: "Onlayn 2v2", icon: "🤝"}};''')
rep('''function chAccept(m) { if (chGame(m)) {''', '''function chAccept(m) { if (m && m.game === "team") { try { $("modal").classList.remove("on"); } catch (e) {} return tnInvite(m.code); } if (chGame(m)) {''')

# ================================================================ 9-ball: a random opponent at a venue (like 8-ball), the lobby beside it
rep('''function findOpponent(c) {''', '''function findOpponent(c, rule) {   // (rule "nine": the 9-ball queue of this table)''')
rep('''Net.send({t: "queue", city: c.id, cue: profile.cue, tbl: profile.tableSkin || ""});''',
    '''Net.send({t: "queue", city: c.id, cue: profile.cue, tbl: profile.tableSkin || "", rule: rule === "nine" ? "nine" : undefined});''')
rep('''function playCity(c) {
if (cityLock(c)) return toast("🔒", cityLock(c), c.name);''', '''function playCity(c, rule) {   // rule "nine": a 9-ball match at this table (the 9-ball venues: a random 9-ball opponent; nobody in 15 s: a bot, free)
const nine = rule === "nine" ? "nine" : "";
if (cityLock(c)) return toast("🔒", cityLock(c), c.name);''')
rep('''vsScreen(c, c.prize, () => findOpponent(c), f => startMatch("ai", c, f.opp, f.net));
}''', '''vsScreen(c, c.prize, () => findOpponent(c, nine), f => startMatch("ai", c, f.opp, f.net, 0, nine));
if (nine) $("vsCity").textContent = "9-ball · " + $("vsCity").textContent;
}''')
rep('''function startMatch(type, city, opp, net, adDone) {
if (!adDone && !net && (type === "ai" || type === "tour" || type === "pvp") && y8StartAdOk()) { if (window.__msPending) return; window.__msPending = 1; Y8.lastBreak = Date.now(); y8Ad("next", "match-start").then(() => { window.__msPending = 0; startMatch(type, city, opp, net, 1); }); return; }''',
    '''function startMatch(type, city, opp, net, adDone, rule) {   // (rule "nine": a 9-ball match of a venue against a bot - an online one says it in net.rule)
if (!adDone && !net && (type === "ai" || type === "tour" || type === "pvp") && y8StartAdOk()) { if (window.__msPending) return; window.__msPending = 1; Y8.lastBreak = Date.now(); y8Ad("next", "match-start").then(() => { window.__msPending = 0; startMatch(type, city, opp, net, 1, rule); }); return; }''')
rep('''G.cur = net.first === net.seat ? 0 : 1;
}''', '''G.cur = net.first === net.seat ? 0 : 1;
} else if (rule === "nine" && type === "ai") { G.rule = "nine"; G.balls = rack9(); G.angle = Math.atan2(G.balls[1].y - G.balls[0].y, G.balls[1].x - G.balls[0].x); }''')
rep('''...(goNext ? [{label: `${T("Keyingi stol")}: ${T(nxt.name)}`, cls: "green", fn: () => playCity(nxt)}] : []),
{label: T("Yana o'ynash"), cls: goNext ? "blue" : "green", fn: () => playCity(G.city)},''', '''...(goNext ? [{label: `${T("Keyingi stol")}: ${T(nxt.name)}`, cls: "green", fn: () => playCity(nxt, G.rule)}] : []),
{label: T("Yana o'ynash"), cls: goNext ? "blue" : "green", fn: () => playCity(G.city, G.rule)},''')

# ---- the 9-ball list: two online rows
rep('''{id: "online", n: 3, avs: [{a: profile.avatar, c: "#78e6ff"}, ...proAvPick(2, [profile.avatar]).map((a, i) => ({a, c: i ? "#ffb86b" : "#78e6ff"}))], name: "🌐 " + T("Online: do'stlar bilan"), sub: T("Har kim o'z telefonida"), right: "›"}], id => { if (id === "bot") proPickLevel("nine"); else if (id === "online") lbTablesOpen(false, "pro", "nine"); else proStartNineHot(); });''',
    '''{id: "search", n: 3, avs: [{a: profile.avatar, c: "#78e6ff"}, {a: proAvPick(1, [profile.avatar])[0], c: "#ffb86b"}], name: "🎯 " + T("Online: raqib qidirish"), sub: T("Tasodifiy 9-ball raqibi"), right: "›"},
    {id: "online", n: 4, avs: [{a: profile.avatar, c: "#78e6ff"}, ...proAvPick(2, [profile.avatar]).map((a, i) => ({a, c: i ? "#ffb86b" : "#78e6ff"}))], name: "🌐 " + T("Online: do'stlar bilan"), sub: T("Lobbi: kod, dunyo chati, do'stlarni chaqirish"), right: "›"}], id => { if (id === "bot") proPickLevel("nine"); else if (id === "search") lbTablesOpen(false, "pro", "nine", "search"); else if (id === "online") lbTablesOpen(false, "pro", "nine"); else proStartNineHot(); });   // (search: a venue = a random 9-ball opponent, like 8-ball - the owner, Dec 11; online: a 9-ball LOBBY, the same room as the 8-ball lobby: a code, the world chat, friends, up to 8 players, a knockout)''')

rep('''function lbTablesOpen(pub, from, rule) { LBX = {pub: !!pub, from: from || "", rule: rule === "nine" ? "nine" : ""}; LB = null; lbShow(); }''',
    '''function lbTablesOpen(pub, from, rule, how) { LBX = {pub: !!pub, from: from || "", rule: rule === "nine" ? "nine" : "", mode: rule === "nine" && how === "search" ? "search" : ""}; LB = null; lbShow(); }   // (mode "search": the 9-ball chooser's tab "find an opponent" - a table = a random 9-ball opponent)''')

rep('''const cards = CITIES.map(c => { const lock = cityLock(c), poor = profile.coins < c.fee;
return `<div class="lbt${lock || poor ? " lock" : ""}" data-city="${c.id}" style="--f0:${c.felt[0]};--f1:${c.felt[1]};--fg:${c.felt[0]}88"><div class="lbart"${IMG["lc_" + c.id] ? ` style="background-image:url(${IMG["lc_" + c.id]})"` : ""}></div>${lbName(c)}
<div class="lbtp">${TT("Sovrin: {0} gacha", nf(lbUpTo(c)))} 🪙</div>''', '''const nineS = LBX.rule === "nine" && LBX.mode === "search";   // the 9-ball chooser has two tabs: a random opponent (a table = a 1v1 match, like the 8-ball venues) / a lobby with friends
const cards = CITIES.map(c => { const lock = cityLock(c), poor = profile.coins < c.fee;
return `<div class="lbt${lock || poor ? " lock" : ""}" data-city="${c.id}" style="--f0:${c.felt[0]};--f1:${c.felt[1]};--fg:${c.felt[0]}88"><div class="lbart"${IMG["lc_" + c.id] ? ` style="background-image:url(${IMG["lc_" + c.id]})"` : ""}></div>${lbName(c)}
<div class="lbtp">${nineS ? `${T("Yutuq")}: ${nf(c.prize)}` : TT("Sovrin: {0} gacha", nf(lbUpTo(c)))} 🪙</div>''')
rep('''body.innerHTML = `<div class="lbtbls">${cards}</div><div class="lbfoot"><div class="lbnote">${T("Kirish to'lovi faqat turnir boshlanganda to'lanadi")}</div>
<label class="lbauto"><input type="checkbox" id="lbAuto" checked> ${T("Hamma do'stlarni avtomatik chaqirish")}</label>
<label class="lbauto"><input type="checkbox" id="lbPub"${LBX.pub ? " checked" : ""}> ${T("Ochiq lobbi (hamma ko'radi)")}</label></div>`;
body.querySelectorAll(".lbt").forEach(el => el.onclick = () => { if (!el.classList.contains("lock")) lobbyCreate(el.dataset.city); });''', '''const tabs = LBX.rule === "nine" ? `<div class="lbmode"><button data-lbm="search"${nineS ? ' class="on"' : ""}>🎯 ${T("Raqib qidirish")}</button><button data-lbm=""${nineS ? "" : ' class="on"'}>👥 ${T("Do'stlar bilan lobbi")}</button></div>` : "";
body.innerHTML = `${tabs}<div class="lbtbls">${cards}</div><div class="lbfoot">${nineS ? `<div class="lbnote">🎯 ${T("Stolni tanlang — tasodifiy 9-ball raqibi qidiriladi")}</div>` : `<div class="lbnote">${T("Kirish to'lovi faqat turnir boshlanganda to'lanadi")}</div>
<label class="lbauto"><input type="checkbox" id="lbAuto" checked> ${T("Hamma do'stlarni avtomatik chaqirish")}</label>
<label class="lbauto"><input type="checkbox" id="lbPub"${LBX.pub ? " checked" : ""}> ${T("Ochiq lobbi (hamma ko'radi)")}</label>`}</div>`;
body.querySelectorAll("[data-lbm]").forEach(b => b.onclick = () => { try { Snd.click(); } catch (e) {} LBX.mode = b.dataset.lbm; lbRender(); });
body.querySelectorAll(".lbt").forEach(el => el.onclick = () => { if (el.classList.contains("lock")) return; if (!nineS) return lobbyCreate(el.dataset.city); const c = CITIES.find(x => x.id === el.dataset.city); if (c) playCity(c, "nine"); });''')

# the tabs' look (the gold of the lobby screen)
rep('''.lbtbls{display:flex;gap:12px;overflow-x:auto;padding:4px 2px 10px}''', '''.lbtbls{display:flex;gap:12px;overflow-x:auto;padding:4px 2px 10px}
.lbmode{display:flex;gap:8px;justify-content:center;margin:0 0 6px}.lbmode button{flex:1 1 0;max-width:280px;padding:7px 10px;border-radius:12px;border:2px solid #ffffff33;background:#0008;color:#cfe0ff;font:800 15px/1.15 system-ui;cursor:pointer}
.lbmode button.on{border-color:#ffd45a;color:#ffe27a;background:linear-gradient(#4a3a0c,#1e1806);box-shadow:0 0 12px #ffb02055}.mh520 .lbmode{margin:0 0 3px}.mh520 .lbmode button{padding:4px 8px;font-size:13px}''')

P.write_text(s, encoding="utf8")
print("ok")
