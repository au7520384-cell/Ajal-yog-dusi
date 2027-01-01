"use strict";
/*
 * A deploy has two servers running for a minute or two: Render starts the new copy, sends the traffic to it and only then stops the old one (SIGTERM). Everything lives in memory and reaches
 * the database in batches (every 15 minutes), so what the old copy still held was written AFTER the new one had read the database: a player who had just signed up was unknown to the new copy
 * and table coins won in the last minutes were missing (Jan 1: 25 822 players before a deploy, 25 821 after it). README: "Jan 1 (2): a deploy loses nothing".
 *
 * Here: the signature the two copies know each other by, and merge(): what the old copy changed since a row was last seen goes INTO the row in memory, next to what the new copy changed itself.
 * storage.js finds those rows (pull), server.js runs it.
 */
const crypto = require("crypto");

// Both copies have the same DATABASE_URL and nobody else has it.
const sign = (secret, inst, at) => crypto.createHmac("sha256", crypto.createHash("sha256").update(String(secret)).digest()).update(`handover:${inst}:${at}`).digest("hex");
const ticket = (secret, inst, at = Date.now()) => `${inst}.${at}.${sign(secret, inst, at)}`;
function readTicket(secret, h, now = Date.now()) {   // -> the id of the copy that asks, or null
  const m = /^([0-9a-f]{16})\.(\d{13})\.([0-9a-f]{64})$/.exec(String(h || "")); if (!secret || !m || Math.abs(now - +m[2]) > 60e3) return null;
  return crypto.timingSafeEqual(Buffer.from(m[3]), Buffer.from(sign(secret, m[1], +m[2]))) ? m[1] : null;
}

// The same content gives the same text, whatever the order of the keys (jsonb gives them back in its own order).
const canon = o => JSON.stringify(o, (k, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v);
const same = (a, b) => a === b || canon(a) === canon(b);
const isObj = o => !!o && typeof o === "object" && !Array.isArray(o);

// One value that BOTH copies changed (a value only one of them changed is simply that one's).
const other = (m, t) => ["week", "day", "d", "pd"].some(k => typeof m[k] === "string" && typeof t[k] === "string" && m[k] !== t[k]);   // two records of different days / weeks are never mixed
function both(base, mine, theirs, sum, key) {   // sum: numbers are counters (players, clubs, the shared state), not amounts of one payment
  if (isObj(mine) && isObj(theirs)) { if (other(mine, theirs)) return mine; const b = isObj(base) ? base : {}, out = {...mine}; for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs), ...Object.keys(b)])) { const v = pick(b[k], mine[k], theirs[k], sum, k); if (v === undefined) delete out[k]; else out[k] = v; } return out; }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    if (mine.some(x => typeof x === "number") || theirs.some(x => typeof x === "number")) return mine;   // (numbers: the place in the list has a meaning)
    const b = new Set((Array.isArray(base) ? base : []).map(canon)), t = new Set(theirs.map(canon)), m = new Set(mine.map(canon)), ids = new Set(mine.map(x => isObj(x) && x.id).filter(Boolean));
    const out = mine.filter(x => { const c = canon(x); return !b.has(c) || t.has(c); }).concat(theirs.filter(x => { const c = canon(x); return !b.has(c) && !m.has(c) && !(isObj(x) && ids.has(x.id)); }));   // (taken away there: gone here too; added there: added here)
    return out.every(x => isObj(x) && Number.isFinite(x.at)) ? out.map((x, i) => [x, i]).sort((p, q) => p[0].at - q[0].at || p[1] - q[1]).map(p => p[0]) : out;
  }
  if (sum && Number.isFinite(mine) && Number.isFinite(theirs)) {
    if (key === "pk" || Math.max(Math.abs(mine), Math.abs(theirs)) > 1e12) return Math.max(mine, theirs);   // a time, the best rating so far
    return Math.round((mine + theirs - (Number.isFinite(base) ? base : 0)) * 1000) / 1000;   // a counter, a rating: what each side added
  }
  return mine === undefined ? theirs : mine;
}
function pick(base, mine, theirs, sum, key) { return same(base, theirs) || (base === undefined && same(mine, theirs)) ? mine : same(base, mine) ? theirs : both(base, mine, theirs, sum, key); }

// Players. The phone talks to the new copy from now on, so what it reports itself is the new copy's.
const MAX = new Set(["level", "won", "wins", "games", "winsSeen", "sdPts", "lastSeen", "picTry"]), WEEKLY = {sdPts: "sdWeek", weekWon: "week"};
const LOG_MAX = 40;
// Table coins are compared with the coins held by running matches included: the new copy gave the holds back when it started (tcRecover), the old one lets those matches go on until it is stopped.
// Counted this way a match that was won, lost or cut off over there comes out right here, and a stake is never there twice.
const total = (u, start) => Number.isFinite(u && u.tc) ? u.tc + Object.values(u.tcHold || {}).reduce((a, n) => a + (+n || 0), 0) : start;
function mergeUser(base, mine, theirs, start) {
  const b = base || {}, out = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs), ...Object.keys(b)])) {
    if (k === "tc" || k === "tcHold" || k === "tcOwe" || k === "save" || k === "saveAt") continue;
    const B = b[k], M = mine[k], T = theirs[k]; let v;
    if (same(B, T)) v = M; else if (same(B, M)) v = T;
    else if (WEEKLY[k] && mine[WEEKLY[k]] !== theirs[WEEKLY[k]]) v = M;   // (the other copy still counts last week's)
    else if (MAX.has(k)) v = Math.max(+M || 0, +T || 0);
    else if (k === "weekWon") v = Math.max(0, (+M || 0) + (+T || 0) - (b.week === mine.week ? +B || 0 : 0));
    else if (k === "xp") v = (mine.level | 0) >= (theirs.level | 0) ? M : T;
    else if (isObj(M) || Array.isArray(M)) v = both(B, M, T, true);
    else v = M === undefined ? T : M;
    if (v !== undefined) out[k] = v;
  }
  const sv = (mine.saveAt || 0) >= (theirs.saveAt || 0) ? mine : theirs; if (sv.save !== undefined) { out.save = sv.save; out.saveAt = sv.saveAt; }   // the cloud save: the newer one, whole
  if (out.tcLog && out.tcLog.length > LOG_MAX) out.tcLog = out.tcLog.slice(-LOG_MAX);
  const bo = b.tcOwe | 0; let owe = (mine.tcOwe | 0) + (theirs.tcOwe | 0) - bo;   // (coins of a refunded pack that are still to be taken)
  if (Number.isFinite(theirs.tc) || Number.isFinite(mine.tc)) {
    let tc = (Number.isFinite(mine.tc) ? mine.tc : start) + total(theirs, start) - total(b, start);
    if (owe < 0) tc -= owe;   // both copies took them: once is enough
    if (tc < 0 && bo > 0) owe = Math.min(bo, Math.max(0, owe) - tc);   // taken here from coins that were lost over there
    out.tc = Math.max(0, tc);
  }
  if (owe > 0) out.tcOwe = owe; else delete out.tcOweK;
  if (mine.tcHold !== undefined || theirs.tcHold !== undefined) out.tcHold = mine.tcHold || {};
  return out;
}
// mine is changed in place (matches, sockets and lists hold on to the object). start: the table coins of a new player.
const OWN = new Set(["state", "chan"]);   // meta rows of the jobs that both copies run (the week's end, the channel's posts): one copy's record as it is, never a mixture
function merge(table, id, base, mine, theirs, start) {
  if (table === "meta" && OWN.has(id) && !same(base, mine)) return mine;
  const sum = table === "clubs" || table === "meta";
  if (Array.isArray(mine)) { const v = pick(base, mine, theirs, sum); if (v !== mine && Array.isArray(v)) mine.splice(0, mine.length, ...v); return mine; }
  const out = table === "users" ? mergeUser(base, mine, theirs, start) : both(base || {}, mine, theirs, sum);
  for (const k of Object.keys(mine)) if (!(k in out)) delete mine[k];
  for (const [k, v] of Object.entries(out)) if (mine[k] !== v) mine[k] = v;
  return mine;
}
// A player only the old copy knew: the matches he is in over there end with it.
const fresh = (u, start) => { if (u.tcHold && Object.keys(u.tcHold).length) { u.tc = total(u, start); u.tcHold = {}; } return u; };

module.exports = {ticket, readTicket, canon, same, merge, fresh};
