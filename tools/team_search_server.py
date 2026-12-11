#!/usr/bin/env python3
"""Dec 11 (10): server side of two owner requests.
 1) Online 2v2 searches for other players like the board-game rooms (tsearch, merge of searching rooms, auto start), a voice room (tvoice), a friend's challenge for a 2v2 room.
 2) 9-ball has its own random-opponent queue (the 9-ball venues: a tap looks for a 9-ball opponent, like 8-ball).
Run from the repo root; refuses to run twice."""
import sys, pathlib

P = pathlib.Path("server/server.js")
s = P.read_text()
if "function tMatchUp(" in s:
    sys.exit("already applied")


def rep(old, new, n=1):
    global s
    c = s.count(old)
    assert c == n, (c, old[:120])
    s = s.replace(old, new)


# ---- 2v2: message kinds, the gathering time
rep('const TEAM_T = new Set(["tcreate", "tjoin", "tmove", "tleave", "tstart", "tresume", "tend", "taim", "tshot", "tstate", "tchat", "tneed"]);',
    'const TEAM_T = new Set(["tcreate", "tjoin", "tmove", "tleave", "tstart", "tresume", "tend", "taim", "tshot", "tstate", "tchat", "tneed", "tsearch", "tvoice"]);\n'
    'const TEAM_GATHER = +process.env.TEAM_GATHER_MS || 30e3;   // a searching room with 2 - 3 people starts after this long (the bots play the free seats); 4 people start at once')

# ---- the room as the phones see it: is it searching, for how long
rep('''  return {t: "troom", code: r.code, id: r.state === "run" ? r.id : "", state: r.state, host: r.host, driver: r.driver,''',
    '''  return {t: "troom", code: r.code, id: r.state === "run" ? r.id : "", state: r.state, host: r.host, driver: r.driver, srch: 1, search: r.search && r.state === "open" ? 1 : 0, sat: r.search && r.state === "open" ? Date.now() - r.search : 0, gather: TEAM_GATHER,''')

# ---- the search: helpers after teamAttach
rep('''function teamMessage(ws, m, u) {
  if (m.t === "tcreate") {''', '''// ---- "Start" with free seats: other players are looked for (the owner, Dec 11: "2v2 has no opponent search like the shashka room"). A searching room (r.search = when it began) takes the players of the other
// searching rooms into its free seats: the earliest room keeps its code, two people who sit on one side stay together (a pair needs a whole free side), a lone player goes to the side with fewer people (the sides
// stay even). 4 people: the match starts at once; 2 or 3: after TEAM_GATHER, the bots the host's phone sent play the free seats; alone: it searches on until the host cancels. A friend can still come by the code.
function tBotsOf(list) {   // the bots a phone sent (its own names / avatars): cleaned
  return [0, 1, 2, 3].map(i => { const b = Array.isArray(list) ? list[i] : null; if (!b || typeof b !== "object") return null;
    return {name: String(b.name || "Bot").replace(/[\\u0000-\\u001f<>]/g, "").slice(0, 16), avatar: int(b.avatar, 999), frame: int(b.frame, 999), level: Math.max(1, int(b.level, 99)), country: String(b.country || "").toUpperCase().slice(0, 2), cue: String(b.cue || "start").slice(0, 16)}; });
}
function tLaunch(r, bots) {   // the match begins: a free seat is played by its bot
  r.search = 0;
  bots = [0, 1, 2, 3].map(i => (r.uids[i] ? null : (bots && bots[i]) || {name: "Bot", avatar: crypto.randomInt(40), frame: 0, level: 10 + crypto.randomInt(10), country: "", cue: "start"}));
  r.state = "run"; r.id = crypto.randomUUID(); r.seed = crypto.randomInt(2 ** 31); r.first = crypto.randomInt(2); r.bots = bots;
  for (let i = 0; i < 4; i++) { r.away[i] = 0; if (r.uids[i] && !tLive(r, i)) { r.away[i] = Date.now(); } }
  r.driver = tElect(r); r.at = Date.now();
  for (let i = 0; i < 4; i++) if (r.away[i] && r.seats[i] !== null) { clearTimeout(r.timers[i]); r.timers[i] = setTimeout(() => { r.timers[i] = null; if (r.away[i] && trooms.get(r.code) === r) tDrop(r, i, "away"); }, TEAM_GRACE); }
  const mm = tMatchMsg(r); for (let i = 0; i < 4; i++) if (r.seats[i] && tHere(r, i)) wsSend(r.seats[i], mm);
}
function tFits(A, B) {   // where the players of room B would sit in room A: [[seat in B, seat in A]...], or null when they do not all fit (friends are never split)
  const ps = tHumans(B); if (!ps.length || ps.some(i => !tLive(B, i) || A.uids.includes(B.uids[i]))) return null;
  const taken = new Set(), plan = [];
  const freeIn = s => [2 * s, 2 * s + 1].filter(i => !A.uids[i] && !taken.has(i)), people = s => [2 * s, 2 * s + 1].filter(i => A.uids[i] || taken.has(i)).length;
  const groups = [0, 1].map(s => ps.filter(i => i >> 1 === s)).filter(g => g.length).sort((a, b) => b.length - a.length);
  for (const g of groups) {
    if (g.length === 2) { const s = [0, 1].find(x => freeIn(x).length === 2); if (s === undefined) return null; const f = freeIn(s); g.forEach((i, k) => { plan.push([i, f[k]]); taken.add(f[k]); }); }
    else { const sides = [0, 1].filter(x => freeIn(x).length).sort((a, b) => people(a) - people(b)); if (!sides.length) return null; const t = freeIn(sides[0])[0]; plan.push([g[0], t]); taken.add(t); }
  }
  return plan;
}
function tMoveSeat(B, i, A, j) {   // the player of seat i of room B sits down in seat j of room A
  const ws = B.seats[i], uid = B.uids[i], prof = B.prof[i]; clearTimeout(B.timers[i]); B.timers[i] = null;
  B.seats[i] = null; B.uids[i] = null; B.prof[i] = null; B.away[i] = 0; B.gone[i] = false;
  A.uids[j] = uid; A.prof[j] = prof; A.gone[j] = false; teamAttach(A, j, ws);
}
function tReady(r) {   // a searching room: 4 people start at once, 2 - 3 after the gathering time
  if (!r.search || r.state !== "open" || trooms.get(r.code) !== r) return;
  const live = tHumans(r).filter(i => tLive(r, i)).length;
  if (live >= 4 || (live >= 2 && Date.now() - r.search >= TEAM_GATHER)) tLaunch(r, r.wantBots);
}
function tMatchUp() {   // the searching rooms, the earliest first: each takes the players of the later ones that fit
  const all = [...trooms.values()].filter(o => o.search && o.state === "open").sort((a, b) => a.search - b.search);
  for (let k = 0; k < all.length; k++) {
    const A = all[k]; if (!A.search || A.state !== "open" || trooms.get(A.code) !== A) continue;
    let moved = false;
    for (const B of all.slice(k + 1)) {
      if (tHumans(A).length >= 4) break;
      if (!B.search || B.state !== "open" || trooms.get(B.code) !== B) continue;
      const plan = tFits(A, B); if (!plan) continue;
      for (const [i, j] of plan) tMoveSeat(B, i, A, j);
      tClose(B); moved = true;
    }
    if (moved) tBroadcast(A);
    tReady(A);
  }
}
setInterval(() => { for (const r of trooms.values()) if (r.search) return tMatchUp(); }, 3000).unref();   // (the gathering time ends, a searcher that was away a moment is back: looked at again)
function teamMessage(ws, m, u) {
  if (m.t === "tcreate") {''')

# ---- a friend who comes by the code into a searching room: 4 people start at once
rep('''    const i = free[0]; r.uids[i] = ws.uid; r.prof[i] = mkProfile(u, m.cue, m.tbl); r.gone[i] = false; teamAttach(r, i, ws);
    return tBroadcast(r);''', '''    const i = free[0]; r.uids[i] = ws.uid; r.prof[i] = mkProfile(u, m.cue, m.tbl); r.gone[i] = false; teamAttach(r, i, ws);
    tBroadcast(r); return tReady(r);''')

# ---- tsearch / tvoice; tstart goes through tLaunch
rep('''  if (m.t === "tstart") {
    if (r.host !== seat || r.state !== "open") return;
    const hs = tHumans(r).filter(i => tLive(r, i));
    if (hs.length < 2) return wsSend(ws, {t: "terr", why: "min"});
    const bots = [0, 1, 2, 3].map(i => {
      const b = Array.isArray(m.bots) ? m.bots[i] : null; if (r.uids[i] || !b || typeof b !== "object") return null;
      return {name: String(b.name || "Bot").replace(/[\\u0000-\\u001f<>]/g, "").slice(0, 16), avatar: int(b.avatar, 999), frame: int(b.frame, 999), level: Math.max(1, int(b.level, 99)), country: String(b.country || "").toUpperCase().slice(0, 2), cue: String(b.cue || "start").slice(0, 16)};
    });
    r.state = "run"; r.id = crypto.randomUUID(); r.seed = crypto.randomInt(2 ** 31); r.first = crypto.randomInt(2); r.bots = bots;
    for (let i = 0; i < 4; i++) { r.away[i] = 0; if (r.uids[i] && !tLive(r, i)) { r.away[i] = Date.now(); } }
    r.driver = tElect(r); r.at = Date.now();
    for (let i = 0; i < 4; i++) if (r.away[i] && r.seats[i] !== null) { clearTimeout(r.timers[i]); r.timers[i] = setTimeout(() => { r.timers[i] = null; if (r.away[i] && trooms.get(r.code) === r) tDrop(r, i, "away"); }, TEAM_GRACE); }
    const mm = tMatchMsg(r); for (let i = 0; i < 4; i++) if (r.seats[i] && tHere(r, i)) wsSend(r.seats[i], mm);
    return;
  }''', '''  if (m.t === "tstart") {
    if (r.host !== seat || r.state !== "open") return;
    const hs = tHumans(r).filter(i => tLive(r, i));
    if (hs.length < 2) return wsSend(ws, {t: "terr", why: "min"});
    return tLaunch(r, tBotsOf(m.bots));
  }
  if (m.t === "tsearch") {   // the host starts (on: 1, with the bots for the free seats) or stops (on: 0) the search for other players
    if (r.host !== seat || r.state !== "open" || !bucket(ws, "tsearch", 6, 5000)) return;
    if (!m.on) { r.search = 0; return tBroadcast(r); }
    r.wantBots = tBotsOf(m.bots);
    if (tHumans(r).filter(i => tLive(r, i)).length >= 4) return tLaunch(r, r.wantBots);
    if (!r.search) r.search = Date.now();
    tBroadcast(r); return tMatchUp();
  }
  if (m.t === "tvoice") {   // WebRTC signalling between the seats of the room (the waiting room and the match): the phones' voice module reads it as "bvoice"
    if (!bucket(ws, "tvoice", 240, 100)) return;
    const k = String(m.k || ""); if (!LVOICE_KINDS.has(k)) return;
    const d = m.d && typeof m.d === "object" && JSON.stringify(m.d).length < 16000 ? m.d : null, out = {t: "bvoice", from: ws.uid, k, d, re: m.re ? 1 : 0, team: 1};
    if (m.to) { const j = r.uids.indexOf(String(m.to).slice(0, 40)); if (j >= 0 && j !== seat && tLive(r, j)) wsSend(r.seats[j], out); }
    else for (let i = 0; i < 4; i++) if (i !== seat && tLive(r, i)) wsSend(r.seats[i], out);
    return;
  }''')

# ---- a friend's challenge can name a 2v2 room (its Telegram link opens the 2v2 room: t_CODE)
rep('''game = BG_MAX[String(b.game || "")] ? String(b.game) : "";''',
    '''game = BG_MAX[String(b.game || "")] || String(b.game || "") === "team" ? String(b.game) : "";''')
rep('''tgPush(f, "play", {name: u.name}, {start: game ? "b_" + code : code,''',
    '''tgPush(f, "play", {name: u.name}, {start: game === "team" ? "t_" + code : game ? "b_" + code : code,''')

# ---- 9-ball: its own random queue (a 9-ball venue of the 9-ball list)
rep('''function startRoom(a, b, city, T, match, cup) {   // a sits in seat 0, b in seat 1 (cup: {S, mt} when it is a match of a public cup)''',
    '''function startRoom(a, b, city, T, match, cup, rule) {   // a sits in seat 0, b in seat 1 (cup: {S, mt} when it is a match of a public cup; rule "nine": a match of the 9-ball queue)''')
rep('''rule: T && T.rule === "nine" ? "nine" : "eight"};''', '''rule: (T && T.rule === "nine") || rule === "nine" ? "nine" : "eight"};''')
rep('''      const qk = code ? "code:" + code : city;
      const q = queues.get(qk) || []; queues.set(qk, q);
      const opp = q.find(o => o.uid !== ws.uid && o.readyState === 1);
      if (!opp) { if (code && m.join) return wsSend(ws, {t: "nocode"}); q.push(ws); return wsSend(ws, {t: "queued", city, waiting: q.length}); }
      q.splice(q.indexOf(opp), 1);
      startRoom(opp, ws, city);''', '''      const nine = !code && m.rule === "nine", qk = code ? "code:" + code : city + (nine ? ":nine" : "");   // (the 9-ball venues have their own queue: a 9-ball player meets a 9-ball player)
      const q = queues.get(qk) || []; queues.set(qk, q);
      const opp = q.find(o => o.uid !== ws.uid && o.readyState === 1);
      if (!opp) { if (code && m.join) return wsSend(ws, {t: "nocode"}); q.push(ws); return wsSend(ws, {t: "queued", city, waiting: q.length, rule: nine ? "nine" : undefined}); }
      q.splice(q.indexOf(opp), 1);
      startRoom(opp, ws, city, null, null, null, nine ? "nine" : "");''')

P.write_text(s)
print("ok")
