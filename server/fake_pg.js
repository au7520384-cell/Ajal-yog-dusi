"use strict";
// A tiny in-memory stand-in for the `pg` module. TESTS ONLY (server/test_storage.js); nothing in the server requires this file.
//  - require("./fake_pg.js") in a test, or  node -r ./fake_pg.js server.js  with DATABASE_URL=postgres://fake/db: the real Postgres code path of storage.js runs without a database.
//  - Every statement is also appended to the file named by FAKE_PG_LOG (one line each: "INSERT users 3", "DELETE users 1", "SELECT users", "CREATE users"), so a test that spawns the server can count them.
//  - FAKE_PG_SLOW_MS: every INSERT takes that long; FAKE_PG_DOWN=<file>: while the file exists every INSERT fails (server/test_paysafe.js).
const Module = require("module"), fs = require("fs"), path = require("path");
const tables = {}, stamps = {};   // stamps: when each row was written (`updated`), microseconds as text
let last = 0; const stamp = () => String(last = Math.max(last + 1, Date.now() * 1000));
const SEED = +process.env.FAKE_PG_SEED || 0;   // so many players are in the database at the start
if (SEED) tables.users = new Map([...Array(SEED)].map((_, i) => { const id = "u" + String(i).padStart(6, "0"); return [id, {id, name: "P" + i, code: "C" + i, level: 3, games: 1}]; }));
const stats = {statements: {insert: 0, delete: 0, select: 0, create: 0}, rows: {}};
const reset = () => { stats.statements = {insert: 0, delete: 0, select: 0, create: 0}; stats.rows = {}; };
const note = line => { if (process.env.FAKE_PG_LOG) fs.appendFileSync(process.env.FAKE_PG_LOG, line + "\n"); };
class Pool {
  constructor(opt) { this.opt = opt; }
  on() {}
  async end() {}
  async query(sql, params = []) {
    let m;
    if (/^SELECT now\(\)/.test(sql)) return {rows: [{t: stamp()}]};
    if ((m = /^CREATE TABLE IF NOT EXISTS (\w+)/.exec(sql))) { tables[m[1]] = tables[m[1]] || new Map(); stamps[m[1]] = stamps[m[1]] || new Map(); stats.statements.create++; note("CREATE " + m[1]); return {rows: []}; }
    // the look of the new copy at what another one wrote (storage.js pull): the list of the rows written lately, then those rows
    if (/^SELECT '\w+' AS t, id, updated/.test(sql)) { const rows = []; for (const t of Object.keys(tables)) for (const id of tables[t].keys()) { const u = (stamps[t] && stamps[t].get(id)) || "0"; if (+u > +params[0] - 60e6) rows.push({t, id, u}); } return {rows}; }
    if ((m = /^SELECT id, data, updated::text AS u FROM (\w+)/.exec(sql))) return {rows: params[0].filter(id => tables[m[1]].has(id)).map(id => ({id, data: JSON.parse(JSON.stringify(tables[m[1]].get(id))), u: stamps[m[1]].get(id) || "0"}))};
    if ((m = /^SELECT id, data FROM (\w+)/.exec(sql))) {
      if (m[1] === "replays" && process.env.FAKE_PG_SLOW_READ_MS) await new Promise(r => setTimeout(r, +process.env.FAKE_PG_SLOW_READ_MS));   // a slow start: the last table takes long
      stats.statements.select++; note("SELECT " + m[1]); return {rows: [...tables[m[1]]].map(([id, data]) => ({id, data: JSON.parse(JSON.stringify(data))}))}; }
    if ((m = /^INSERT INTO (\w+)/.exec(sql))) {
      if (process.env.FAKE_PG_SLOW_MS) await new Promise(r => setTimeout(r, +process.env.FAKE_PG_SLOW_MS));   // a slow database
      if (process.env.FAKE_PG_DOWN && fs.existsSync(process.env.FAKE_PG_DOWN)) throw new Error("fake pg: the database does not answer");   // ...or one that is down while this file exists
      let n = 0; const T = tables[m[1]], S = stamps[m[1]] = stamps[m[1]] || new Map(), copy = /VALUES \('(\w+)'/.exec(sql); if (copy) { T.set(copy[1], JSON.parse(params[0])); S.set(copy[1], stamp()); return {rows: [{id: copy[1], u: S.get(copy[1])}]}; }
      const win = /RETURNING/.test(sql), step = win ? 3 : 2, end = params.length - (win ? 1 : 0), rows = [];
      for (let i = 0; i < end; i += step) {
        const id = params[i]; if (win && T.has(id)) { const u = S.get(id) || "0"; if (u !== params[i + 2] && +u > +params[end] - 60e6) continue; }   // (written by somebody else: left alone)
        T.set(id, JSON.parse(params[i + 1])); S.set(id, stamp()); rows.push({id, u: S.get(id)}); n++;
      }
      stats.statements.insert++; stats.rows[m[1]] = (stats.rows[m[1]] || 0) + n; note(`INSERT ${m[1]} ${n}`); return {rows};
    }
    if ((m = /^DELETE FROM (\w+)/.exec(sql))) { for (const id of params[0]) { tables[m[1]].delete(id); if (stamps[m[1]]) stamps[m[1]].delete(id); } stats.statements.delete++; note(`DELETE ${m[1]} ${params[0].length}`); return {rows: []}; }
    throw new Error("fake pg: unexpected statement: " + sql);
  }
}
const self = path.join(__dirname, "__fake_pg_module__.js");
const orig = Module._resolveFilename;
Module._resolveFilename = function (req, ...a) { return req === "pg" ? self : orig.call(this, req, ...a); };
require.cache[self] = {id: self, filename: self, loaded: true, exports: {Pool}};
module.exports = {Pool, tables, stats, reset};
