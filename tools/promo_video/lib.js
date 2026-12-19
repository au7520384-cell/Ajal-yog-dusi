// Shared pieces of the 1-minute promo video recorder (rec_scenes.js): the real repo server, a cast of demo players (accounts on a LOCAL server,
// not real people), websocket bots that sit in a lobby, and the profile the recorded page starts with.
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), WS = require(path.join(ROOT, 'server', 'node_modules', 'ws'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// the 7 demo players: avatar = 400 + n (the premium avatars), fr = frame index, lv = level
const CAST = [
  { name: 'Dilshod', av: 400, fr: 6, lv: 31, cc: 'UZ' }, { name: 'Mia', av: 412, fr: 7, lv: 24, cc: 'US' }, { name: 'Kenji', av: 409, fr: 5, lv: 27, cc: 'JP' },
  { name: 'Sofia', av: 414, fr: 3, lv: 19, cc: 'ES' }, { name: 'Omar', av: 425, fr: 4, lv: 22, cc: 'TR' }, { name: 'Lena', av: 403, fr: 2, lv: 16, cc: 'DE' }, { name: 'Jasur', av: 413, fr: 1, lv: 12, cc: 'UZ' },
];

async function startServer(port, dataDir) {
  const srv = spawn('node', [path.join(ROOT, 'server', 'server.js')], { env: { ...process.env, PORT: String(port), DATA_DIR: dataDir }, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://localhost:${port}/api/health`)).ok) break; } catch (e) {} await sleep(200); }
  return srv;
}
const http = async (base, acct, p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(acct ? { Authorization: `Bearer ${acct.id}:${acct.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(p + ' ' + (j.error || r.status)); e.status = r.status; throw e; } return j;
};
async function makeCast(base) {   // registers the demo players (the server lets one address register 10 accounts a minute: 7 here + the recorded page's own)
  for (const c of CAST) {
    const r = await http(base, null, '/api/register', { name: c.name, avatar: c.av, country: c.cc });
    c.acct = { id: r.id, token: r.token };
    await http(base, c.acct, '/api/sync', { name: c.name, avatar: c.av, frame: c.fr, level: c.lv, country: c.cc, wins: 0, games: 40 + c.lv });
  }
  return CAST;
}

// a player that only sits in the lobby (no page): the websocket the game uses
class Bot {
  constructor(base, c) { this.c = c; this.url = base.replace(/^http/, 'ws') + `/ws?id=${encodeURIComponent(c.acct.id)}&token=${encodeURIComponent(c.acct.token)}`; this.msgs = []; }
  async connect() { this.ws = new WS(this.url); this.ws.on('message', d => { try { this.msgs.push(JSON.parse(String(d))); } catch (e) {} }); await new Promise((res, rej) => { this.ws.on('open', res); this.ws.on('error', rej); }); return this; }
  send(o) { this.ws.send(JSON.stringify(o)); }
  host(code, city, pub) { this.send({ t: 'queue', city, code, lobby: true, cue: 'start', tbl: '', pub: !!pub }); }
  join(code, city) { this.send({ t: 'queue', city, code, join: true, lobby: true, cue: 'start', tbl: '' }); }
  chat(msg) { this.send({ t: 'lchat', msg }); }
  // a lobby host who says yes to every "I want in" request of the world chat
  autoAccept(base, ms = 1200) { this.ws.on('message', d => { try { const m = JSON.parse(String(d)); if (m.t === 'wreq') setTimeout(() => http(base, this.c.acct, '/api/world/answer', { rid: m.rid, ok: true }).catch(() => {}), ms); } catch (e) {} }); }
  close() { try { this.ws.close(); } catch (e) {} }
}

// what the recorded page starts with: a level-14 player with coins, three city rings (clubs open at level 6 + 3 rings), a premium avatar and frame, a few animated club emblems
const hostProfile = (extra = {}) => JSON.stringify({
  name: 'Alex', tutDone: true, games: 120, genderAsked: true, gender: 'm', lang: 'en', coins: 380000, cash: 640, level: 14, wins: 80, xp: 400, avatar: 402, frame: 8, frames: [0, 8, 6, 7], avs: [402],
  rings: { lon: 1, syd: 1, lis: 1 }, emb: [4, 10, 13], stk: ['bil', 'fun', 'ani'], cue: 'start', cues: ['start'], ...extra,
});
const stage = async (b, base, opts = {}) => {   // a recorded 1920x1080 page of the real game, signed in with its own account (opts.uvh: see below)
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'en-US', permissions: ['microphone'], ...(opts.video ? { recordVideo: { dir: opts.video, size: { width: 1920, height: 1080 } } } : {}) });
  if (process.env.FLAGS_DIR) await ctx.route('https://flagcdn.com/**', r => {   // the flags come from flagcdn.com, which the recording machine may not reach: FLAGS_DIR = the 4x3 SVGs of the npm package flag-icons (MIT), else the page writes the emoji (letters in headless Chromium)
    const cc = (r.request().url().match(/\/([a-z]{2})\.png/) || [])[1], f = cc && path.join(process.env.FLAGS_DIR, cc + '.svg');
    return f && fs.existsSync(f) ? r.fulfill({ status: 200, contentType: 'image/svg+xml', body: fs.readFileSync(f) }) : r.abort();
  });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 160)));
  await p.addInitScript(() => { window.__TB3_FORCE = true; });   // (table tennis: the game draws its real 3D bats only on a real GPU; this sandbox has software GL, which the page refuses by the renderer's name: the owner's bat, not the flat flag disc, must be in the video)
  await p.addInitScript(() => { if (/wizard-chess/.test(location.pathname)) window.__wcTest = true; });   // (the 3D chess hall hands its test hooks over: the recorder plays the moves through them)
  if (opts.uvh) await p.addInitScript(() => {   // the board screens on a big monitor: the desktop menu zoom (--uiz 1.5 at 1920x1080) also multiplies the vh units inside the zoomed boxes (the checkers board came out 1490 px high, cropped): the vh units are put to the page's real 1% in px, as they already are on a phone (resize() does it only for uiz < 1)
    setInterval(() => { const ds = document.documentElement.style, u = parseFloat(ds.getPropertyValue('--uiz')) || 1; if (u !== 1) { ds.setProperty('--u-vh', (innerHeight / u / 100).toFixed(4) + 'px'); ds.setProperty('--u-vw', (innerWidth / u / 100).toFixed(4) + 'px'); } }, 100);
  });
  if (opts.tap) await p.addInitScript(() => {   // a finger on the picture (the video must show WHERE to tap): a soft ring that follows the pointer, shrinks while it is pressed, and a ripple where a tap lands (window.__fx = its last position)
    let fing = null, mk = () => {
      if (fing || !document.documentElement) return;
      const st = document.createElement('style'); st.textContent = '#__fing{position:fixed;left:0;top:0;width:76px;height:76px;margin:-38px 0 0 -38px;border-radius:50%;pointer-events:none;z-index:2147483647;background:radial-gradient(circle,#ffffffe6 0,#ffffffa6 50%,#ffffff55 100%);border:5px solid #ffd24d;box-shadow:0 0 0 3px #000c,0 6px 22px #000d,0 0 30px #ffd24dcc;opacity:0;transition:scale .09s,opacity .2s}#__fing.dn{scale:.72}@keyframes __rip{from{transform:scale(.35);opacity:.95}to{transform:scale(2.6);opacity:0}}.__rip{position:fixed;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;border:6px solid #ffe27a;box-shadow:0 0 24px #ffd24d;pointer-events:none;z-index:2147483646;animation:__rip .55s ease-out forwards}';
      document.documentElement.appendChild(st); fing = document.createElement('div'); fing.id = '__fing'; document.documentElement.appendChild(fing);
    };
    const mv = e => { mk(); if (!fing) return; window.__fx = [e.clientX, e.clientY]; fing.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; fing.style.opacity = '1'; };
    // window.__glide(x, y, ms): the ring glides (compositor animation, eased) to a point - the CDP mouse moves of a software-GL page take ~0.2 s each, far too slow and jerky for a visible finger
    window.__glide = (x, y, ms) => new Promise(res => {
      mk(); const from = window.__fx || [960, 1010]; fing.style.opacity = '1';
      const an = fing.animate([{ transform: `translate(${from[0]}px,${from[1]}px)` }, { transform: `translate(${x}px,${y}px)` }], { duration: ms, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'forwards' });
      an.onfinish = () => { fing.style.transform = `translate(${x}px,${y}px)`; window.__fx = [x, y]; an.cancel(); res(); };
    });
    addEventListener('pointermove', mv, true); addEventListener('mousemove', mv, true);
    addEventListener('pointerdown', e => { mv(e); if (fing) fing.classList.add('dn'); const r = document.createElement('div'); r.className = '__rip'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.documentElement.appendChild(r); setTimeout(() => r.remove(), 700); }, true);
    addEventListener('pointerup', () => { if (fing) fing.classList.remove('dn'); }, true);
  });
  await p.addInitScript(([hp, acct, av]) => {
    localStorage.setItem('b8_hd', 'off');
    const d = new Date(), t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!localStorage.getItem('billiard8v2')) localStorage.setItem('billiard8v2', JSON.stringify({ ...JSON.parse(hp), lastClaim: t }));
    if (acct) localStorage.setItem('b8acct', JSON.stringify(acct));
    if (av) localStorage.setItem('b8_assets', av);   // the version of assets.json: the "downloading game resources" screen is skipped (the pictures load on demand from the local server)
  }, [opts.profile || hostProfile(), opts.acct || null, opts.assetsV || '']);
  await p.goto(base + '/', { waitUntil: 'commit' });
  await p.addStyleTag({ content: '#loginSplash,#boot,#hLegal' + (opts.toasts ? '' : ',#toasts') + '{display:none!important}' + (opts.css || '') }).catch(() => {});
  return { ctx, p };
};
// the rating boards of the video (v4, Dec 19, the owner: "the ratings must be shown"): a local server has no matches, so its boards are empty. With the server STOPPED, its db.json gets
// 13 more DEMO players (local accounts, invented names, not real people) and, for the cast, these extras and Alex: this week's billiard winnings (the weekly world board), this week's
// counted wins of the five table games (their weekly boards) and a Skill rating (Elo) in every game with enough games to stand on its table. Alex stands 6th, so his own row shows.
const EXTRA = [['Rustam', 401, 3, 999, 'UZ'], ['Carlos', 404, 5, 845, 'BR'], ['Aruzhan', 405, 2, 527, 'KZ'], ['Ivan', 406, 7, 312, 'RU'], ['Chloe', 407, 4, 238, 'FR'], ['Arjun', 408, 6, 176, 'IN'],
  ['Min-jun', 410, 1, 143, 'KR'], ['Emma', 411, 8, 121, 'GB'], ['Ahmed', 415, 3, 97, 'EG'], ['Aziza', 416, 5, 88, 'UZ'], ['Lucas', 417, 2, 64, 'AR'], ['Yuki', 418, 6, 52, 'JP'], ['Bekzod', 419, 4, 41, 'UZ']];
function seedRatings(dir) {
  const file = path.join(dir, 'db.json'), db = JSON.parse(fs.readFileSync(file, 'utf8')), week = db.meta.state.week, now = Date.now(), day = Math.floor(now / 864e5);
  const tpl = Object.values(db.users)[0], hex = n => [...Array(n)].map(() => '0123456789abcdef'[Math.random() * 16 | 0]).join('');
  for (const [name, avatar, frame, level, country] of EXTRA) {
    const id = hex(16), code = 'D' + hex(6).toUpperCase();
    db.users[id] = { ...JSON.parse(JSON.stringify(tpl)), id, token: hex(48), code, name, avatar, frame, level, country, games: 200 + level, created: now - 864e5 * 40, lastSeen: now - 6e4 };
    db.codes[code] = id;
  }
  // the order of the boards: the strongest first; Alex 6th on the billiard board
  const byName = n => Object.values(db.users).find(u => u.name === n);
  const ORDER = ['Rustam', 'Carlos', 'Dilshod', 'Mia', 'Kenji', 'Alex', 'Aruzhan', 'Ivan', 'Sofia', 'Omar', 'Chloe', 'Arjun', 'Lena', 'Min-jun', 'Emma', 'Jasur', 'Ahmed', 'Aziza', 'Lucas', 'Yuki', 'Bekzod'];
  const GW = ['shashka', 'magic', 'mafia', 'hockey', 'ludo'], ELO = ['eight', 'nine', 'shashka', 'magic', 'mafia', 'hockey', 'ludo'], meta = db.meta.elo = { g: {}, c: {} };
  const rot = (a, k) => a.slice(k).concat(a.slice(0, k));   // every game has other leaders
  ORDER.forEach((n, i) => { const u = byName(n); if (!u) return; u.week = week; u.weekWon = Math.round((2480000 * Math.pow(0.84, i)) / 500) * 500; });
  GW.forEach((g, gi) => rot(ORDER, gi * 3).forEach((n, i) => {
    const u = byName(n); if (!u) return; const x = u.gw && u.gw.week === week ? u.gw : (u.gw = { week, w: {}, at: {}, vs: {} });
    x.w[g] = Math.max(1, Math.round(46 * Math.pow(0.83, i))); x.at[g] = now - 36e5 * (i + 1);
  }));
  ELO.forEach((g, gi) => rot(ORDER, gi * 2).forEach((n, i) => {
    const u = byName(n); if (!u) return; const r = Math.round(2340 - i * 52 - (i * 37 % 23)), nG = 24 + ((i * 53 + gi * 17) % 160), w = Math.round(nG * (0.74 - i * 0.012)), d = g === 'magic' || g === 'shashka' ? Math.round(nG * 0.06) : 0;
    (u.elo = u.elo || {})[g] = { r, n: nG, w, l: nG - w - d, d, pk: r + 25 + (i % 4) * 11, at: now - 36e5 * (i + 2), h: [[day - 3, r - (18 + (i * 7) % 40) * (i % 5 === 3 ? -1 : 1)]] };
    meta.g[g] = (meta.g[g] | 0) + nG; const c = meta.c[g] = meta.c[g] || {}; c[u.country] = (c[u.country] | 0) + nG;
  }));
  fs.writeFileSync(file, JSON.stringify(db));
}
const stopServer = srv => new Promise(r => { if (srv.exitCode !== null) return r(); srv.on('exit', r); srv.kill('SIGTERM'); });   // (SIGTERM: the server saves its data first)
module.exports = { ROOT, sleep, CAST, startServer, stopServer, seedRatings, http, makeCast, Bot, hostProfile, stage, chromium };
