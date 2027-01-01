"use strict";
/*
 * Storage for the in-memory `db` object ({users, codes, purchases}).
 *  - DATABASE_URL set  → Postgres (e.g. a free Neon database). Each user / purchase is one JSONB row,
 *                        and only rows that changed since the last save are written.
 *  - otherwise         → a JSON file in DATA_DIR (local development / a server with a persistent disk).
 * The game keeps everything in memory and saves every 2 seconds, so requests stay fast.
 */
const fs = require("fs");
const path = require("path");
const H = require("./handover");

function fileStore(dir) {
  fs.mkdirSync(dir, {recursive: true});
  const file = path.join(dir, "db.json");
  let last = "";
  return {
    kind: "file",
    async load() {
      try { const db = JSON.parse(fs.readFileSync(file, "utf8")); last = JSON.stringify(db); return db; } catch (e) { return null; }
    },
    async save(db) {
      const s = JSON.stringify(db);
      if (s === last) return;
      fs.writeFileSync(file + ".tmp", s);
      fs.renameSync(file + ".tmp", file);
      last = s;
    },
    async close() {},
  };
}

function pgStore(url) {
  const {Pool} = require("pg");
  const pool = new Pool({connectionString: url, max: 4, idleTimeoutMillis: 30000, connectionTimeoutMillis: 15000});
  pool.on("error", e => console.error("postgres pool:", e.message));
  const TABLES = ["users", "purchases", "meta", "clubs", "dms", "p2p", "replays"];     // meta: small shared state (current week, last week's results); dms: direct messages between friends (one row per pair); replays: shots a player shared (a few KB each, 30 days)
  const saved = {users: new Map(), purchases: new Map(), meta: new Map(), clubs: new Map(), dms: new Map(), p2p: new Map(), replays: new Map()};   // id -> signature of the row as last written (see sig)
  // The free Neon plan counts the hours its compute runs (100 CU-hours a month) and the compute sleeps only after 5 minutes WITHOUT a query. `lastSeen` of an online
  // player moves at every request (a phone syncs every minute), so comparing the rows as they are wrote every active player every minute, kept the compute awake day
  // and night and used the whole quota in ~17 days (Nov 26: "Your account or project has exceeded the quota", every new server failed to start). So rows are compared with
  // `lastSeen` rounded down to SEEN_WRITE_MS (30 min): in memory it moves exactly as before (online status, pushes); alone it writes a row only when it crosses
  // a bucket, and any other change writes the row in full with the exact value.
  const SEEN_WRITE_MS = Math.max(1, +process.env.SEEN_WRITE_MS || 30 * 60e3);
  const sig = o => JSON.stringify(o, (k, v) => k === "lastSeen" && typeof v === "number" ? Math.floor(v / SEEN_WRITE_MS) : v);
  // A deploy (handover.js). While `win` is open this is the NEW copy and the old one may still write: pull() finds the rows somebody else wrote since our read and merges them into memory, and a row somebody
  // else wrote is not written over before that (its `updated` must be the one we know). While `gone` is a list this is the OLD copy: it also writes down which rows it deleted (the new copy still has them),
  // in the meta row "_gone", and "bye" when it stops. The meta row "_copy" names the newest copy: a copy that is still looking and sees another name there stops looking at once - what it would take over
  // would be the newer one's own work, counted twice.
  let win = null, gone = null;
  const GONE = "_gone", COPY = "_copy", MARGIN = "60 seconds", GONE_MS = 10 * 60e3;   // (the margin: a write that had begun before our read and ended after it has an older time)
  async function upsert(table, rows) {   // -> how many rows another copy of the server had written meanwhile (they are left alone)
    let refused = 0;
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200), params = [], values = [];
      if (!win) {
        chunk.forEach(([id, json], k) => { params.push(id, json); values.push(`($${2 * k + 1}, $${2 * k + 2}::jsonb)`); });
        await pool.query(`INSERT INTO ${table} (id, data) VALUES ${values.join(",")} ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated = now()`, params);
        continue;
      }
      const w = win;
      chunk.forEach(([id, json], k) => {
        const key = table + " " + id; if (!w.tried.has(key)) w.tried.set(key, new Set()); w.tried.get(key).add(H.canon(JSON.parse(json)));   // (a write whose answer got lost is still known as ours)
        params.push(id, json, w.seen.get(key) || null); values.push(`($${3 * k + 1}, $${3 * k + 2}::jsonb, coalesce($${3 * k + 3}::timestamptz, now()))`);
      });
      params.push(w.at);
      const r = await pool.query(`INSERT INTO ${table} AS t (id, data, updated) VALUES ${values.join(",")} ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated = now() WHERE t.updated = EXCLUDED.updated OR t.updated <= $${params.length}::timestamptz - interval '${MARGIN}' RETURNING id, updated::text AS u`, params);
      for (const x of r.rows) w.seen.set(table + " " + x.id, x.u);
      refused += chunk.length - r.rows.length;
    }
    return refused;
  }
  function forget(w, data, db) {   // the rows the old copy deleted, once each
    const out = [];
    for (const t of TABLES) for (const id of t === "meta" ? [] : data[t] || []) {
      const k = t + " " + id; if (w.forgot.has(k)) continue; w.forgot.add(k);
      if (db[t][id]) { out.push([t, id, db[t][id]]); delete db[t][id]; }
      if (w.tried.has(k)) saved[t].set(id, ""); else saved[t].delete(id);   // (written by us after it was deleted over there: the next save deletes it again)
      w.base[t].delete(id); w.theirs.delete(k);
    }
    return out;
  }
  let loaded = false;   // load() has read every table: until then `saved` knows rows that the caller does not have yet, and a save would delete them
  const MAX_DELETE = {users: 100, purchases: 100};   // a player deletes an account one at a time: more than this in one batch is a fault of ours, never a wish
  async function writeAll(db) {   // -> {wrote, deleted, refused}
    let wrote = 0, deleted = 0; const work = [];
    // What has changed is collected for ALL tables first, in one moment, and written after that. (Collected table by table, a purchase that arrived while the players were being written had its own row in the
    // database but not yet what the player got for it; a server stopped just then would have lost it.)
    for (const table of TABLES) {
      const changed = [];
      for (const [id, obj] of Object.entries(db[table] || {})) {
        const s = sig(obj);
        if (saved[table].get(id) !== s) changed.push([id, JSON.stringify(obj), s]);   // the row is written in full, with the exact lastSeen
      }
      work.push([table, changed, [...saved[table].keys()].filter(id => !(db[table] || {})[id])]);
    }
    for (const [table, changed, del] of work) {
      if (del.length > (MAX_DELETE[table] || Infinity)) console.error(`db: REFUSED to delete ${del.length} rows of ${table} at once`);
      else if (del.length) {
        await pool.query(`DELETE FROM ${table} WHERE id = ANY($1)`, [del]); del.forEach(id => saved[table].delete(id)); deleted += del.length;
        if (gone) { gone[table] = [...(gone[table] || []), ...del]; gone.at = Date.now(); await upsert("meta", [[GONE, JSON.stringify(gone)]]); }
      }
      if (!changed.length) continue;
      const refused = await upsert(table, changed.map(([id, json]) => [id, json]));
      if (refused) return {wrote, deleted, refused};   // (the tables after this one wait: a purchase is never in the database before what the player got for it)
      for (const [id, , s] of changed) saved[table].set(id, s);
      wrote += changed.length;
    }
    return {wrote, deleted, refused: 0};
  }
  return {
    kind: "postgres",
    onMerge: null,   // (out) => ...: called after every pull that changed something in `db`, before anything else runs
    newTc: 0,        // the table coins of a new player (handover.js counts with them)
    async load() {
      loaded = false;
      const db = {users: {}, codes: {}, purchases: {}, meta: {}, clubs: {}, dms: {}, p2p: {}, replays: {}};
      let at = null, left = null;
      for (const t of TABLES) {
        await pool.query(`CREATE TABLE IF NOT EXISTS ${t} (id text PRIMARY KEY, data jsonb NOT NULL, updated timestamptz NOT NULL DEFAULT now())`);
        if (!at) at = (await pool.query("SELECT now()::text AS t")).rows[0].t;
        saved[t].clear();   // (a second try after a failed one)
        for (const r of (await pool.query(`SELECT id, data FROM ${t}`)).rows) { if (t === "meta" && r.id === COPY) continue; if (t === "meta" && r.id === GONE) { left = r.data; continue; } db[t][r.id] = r.data; saved[t].set(r.id, sig(r.data)); }
      }
      win = {at, seen: new Map(), theirs: new Map(), forgot: new Set(), tried: new Map(left ? [["meta " + GONE, new Set([H.canon(left)])]] : []), base: Object.fromEntries(TABLES.map(t => [t, new Map(saved[t])]))};
      if (left && Date.now() - (left.at || 0) < GONE_MS) forget(win, left, db);   // (written while we were reading: those rows may have been read before they were deleted)
      win.seen.set("meta " + COPY, (await pool.query(`INSERT INTO meta (id, data) VALUES ('${COPY}', $1::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated = now() RETURNING id, updated::text AS u`, [JSON.stringify({at: Date.now()})])).rows[0].u);
      for (const [id, u] of Object.entries(db.users)) if (u.code) db.codes[u.code] = id;
      loaded = true;
      return db;
    },
    async save(db) {
      if (!loaded) throw new Error("the database has not been read yet: nothing is written");
      const t0 = Date.now(); let wrote = 0, deleted = 0;
      for (let round = 1; ; round++) {
        const r = await writeAll(db); wrote += r.wrote; deleted += r.deleted;
        if (!r.refused) break;
        if (round >= 4) throw new Error(`${r.refused} row(s) are being written by the other copy of the server`);
        await this.pull(db);
      }
      if (wrote || deleted) console.log(`db: ${wrote} row(s) written, ${deleted} deleted (${Date.now() - t0} ms)`);   // one line per batch: the log shows how often the database is really touched
    },
    // -> {rows, added: [players], changed: [players], removed: [[table, id, row]], bye, newer: another copy has started after this one}: what another copy wrote since our read (or since the last pull), merged into `db`. Never while a save is running (save() itself calls it).
    async pull(db) {
      const out = {rows: 0, added: [], changed: [], removed: [], bye: false, newer: false}; if (!win) return out;
      const w = win, start = this.newTc, got = [];
      const list = (await pool.query(TABLES.map(t => `SELECT '${t}' AS t, id, updated::text AS u FROM ${t} WHERE updated > $1::timestamptz - interval '${MARGIN}'`).join(" UNION ALL "), [w.at])).rows.filter(r => w.seen.get(r.t + " " + r.id) !== r.u);
      if (win === w && list.some(r => r.t === "meta" && r.id === COPY)) { win = null; out.newer = true; return out; }
      for (const t of TABLES) {
        const ids = list.filter(r => r.t === t).map(r => r.id);
        for (let i = 0; i < ids.length; i += 500) for (const r of (await pool.query(`SELECT id, data, updated::text AS u FROM ${t} WHERE id = ANY($1)`, [ids.slice(i, i + 500)])).rows) got.push([t, r]);
      }
      if (win !== w) return out;
      for (const [t, {id, data, u}] of got) {   // (from here on nothing waits: one moment)
        const k = t + " " + id, c = H.canon(data); w.seen.set(k, u);
        if (w.tried.has(k) && w.tried.get(k).has(c)) continue;   // our own
        if (t === "meta" && id === GONE) { w.tried.set(k, new Set([c])); if (data.bye) out.bye = true; out.removed.push(...forget(w, data, db)); continue; }
        const known = w.theirs.has(k) || w.base[t].has(id), base = w.theirs.has(k) ? w.theirs.get(k) : known ? JSON.parse(w.base[t].get(id)) : undefined, mine = db[t][id];
        if (!w.theirs.has(k) && known && w.base[t].get(id) === sig(data)) continue;   // what was read at the start
        out.rows++; w.theirs.set(k, data);   // (kept apart: what goes into memory below is a copy, or the next purchase would change this too)
        if (mine === undefined) {
          if (known) { saved[t].set(id, ""); continue; }   // deleted here meanwhile: the next save deletes it again
          db[t][id] = JSON.parse(c); if (t === "users") { H.fresh(db[t][id], start); out.added.push(id); }
        } else { const was = t === "users" ? H.canon(mine) : ""; H.merge(t, id, base, mine, JSON.parse(c), start); if (t === "users" && H.canon(mine) !== was) out.changed.push(id); }
        saved[t].set(id, H.canon(db[t][id]) === c ? sig(db[t][id]) : "");   // "": what is in the database now is not what we have, the next save writes ours
      }
      if (this.onMerge && (out.rows || out.removed.length)) this.onMerge(out);
      return out;
    },
    closeWindow() { win = null; },
    get window() { return !!win; },
    handOver(on) { if (on) { win = null; gone = gone || {at: Date.now()}; } else gone = null; },   // another copy is starting: from now on this is the old one (false: it never took over)
    async bye() { if (gone) await upsert("meta", [[GONE, JSON.stringify({...gone, at: Date.now(), bye: true})]]); },
    async close() { await pool.end(); },
  };
}

// The read at start-up can fail for a moment (Neon waking a suspended or archived branch takes a few seconds and one try waits only 15 s): try a few times.
// "exceeded the quota" never gets better by waiting: fail at once, so the deploy fails fast and the OLD instance, which holds the latest data, keeps serving.
async function loadWithRetry(store, {tries = 5, waitMs = 8000, log = console.error, sleep = ms => new Promise(r => setTimeout(r, ms))} = {}) {
  for (let i = 1; ; i++) {
    try { return await store.load(); }
    catch (e) {
      const msg = String((e && e.message) || e);
      if (/exceeded the .{0,20}quota|upgrade your plan/i.test(msg) || i >= tries) throw e;
      log(`database not ready (try ${i} of ${tries}): ${msg}`);
      await sleep(waitMs);
    }
  }
}

module.exports = function createStore({databaseUrl, dataDir}) {
  return databaseUrl ? pgStore(databaseUrl) : fileStore(dataDir);
};
module.exports.loadWithRetry = loadWithRetry;
