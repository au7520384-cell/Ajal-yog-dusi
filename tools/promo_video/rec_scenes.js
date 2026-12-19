// The 1-minute promo video, part 1: records the live scenes of the real game (1920x1080) against the repo server with a cast of demo players (local accounts, not real people).
//   SP=<scratch dir> REC=1 [FLAGS_DIR=<flag-icons 4x3 SVGs>] node tools/promo_video/rec_scenes.js gift find shashka wizard mafia hockey ludo ratings lobby world club shop vip   (v4; "tennis" is the old table tennis scene: the game no longer has it)      (no REC: screenshots only, saved to $SP/pv/shot_<scene>_<name>.png)
// Every scene writes $SP/pv/<scene>.webm and its marks (seconds from the start of the video) into $SP/pv/meta.json; build_full.py cuts the pieces.
const L = require('./lib'), { sleep, CAST, http, Bot, chromium } = L, fs = require('fs'), os = require('os'), path = require('path');
const SP = process.env.SP, OUT = SP + '/pv', REC = !!process.env.REC, PORT = +process.env.PORT || 8340, base = `http://localhost:${PORT}`;
fs.mkdirSync(OUT, { recursive: true });
const metaFile = OUT + '/meta.json', META = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile)) : {};
const MEDIA = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'];
const launch = wav => chromium.launch({ args: [...MEDIA, ...(wav ? ['--use-file-for-fake-audio-capture=' + wav] : [])] });
const guestProfile = c => JSON.stringify({ name: c.name, tutDone: true, games: 60, genderAsked: true, gender: 'm', lang: 'en', coins: 9000000, level: c.lv, avatar: c.av, frame: c.fr, frames: [0, c.fr], country: c.cc });
const homeReady = async (p, to = 150000) => {
  try { await p.waitForFunction(() => typeof profile !== 'undefined' && typeof Net !== 'undefined' && document.getElementById('home') && !document.getElementById('boot'), null, { timeout: to }); }
  catch (e) { console.log('BOOT STUCK:', JSON.stringify(await p.evaluate(() => (document.getElementById('boot') || {}).innerText || 'no boot el').catch(x => String(x))).slice(0, 200)); await p.screenshot({ path: OUT + '/stuck.png' }).catch(() => {}); throw e; }
  await sleep(900);
};
const clean = p => p.evaluate(() => {
  window.unlock = () => {}; window.checkAch = () => {}; document.getElementById('modal').classList.remove('on'); document.querySelectorAll('.toast').forEach(e => e.remove());
  const t = document.getElementById('toasts'); if (t && !window.__tobs) { window.__tobs = new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && !/💬|🌐|🎤|🎧/.test(n.textContent || '')) n.remove(); }); window.__tobs.observe(t, { childList: true, subtree: true }); }   // (only the lobby chat / world chat / voice pop-ups may show; medal and reward pop-ups of the demo account stay out of the picture)
});
const code6 = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random() * 32 | 0]).join('');
// a smooth scroll of the biggest scrollable box inside a screen (the shop lists): ms long
const autoScroll = (p, sel, frac, ms) => p.evaluate(([sel, frac, ms]) => new Promise(res => {
  const root = document.querySelector(sel); let best = null; for (const e of [root, ...root.querySelectorAll('*')]) if (e.scrollHeight > e.clientHeight + 40 && getComputedStyle(e).overflowY !== 'visible' && (!best || e.scrollHeight > best.scrollHeight)) best = e;
  if (!best) return res('no scroller'); const a = best.scrollTop, b = a + (best.scrollHeight - best.clientHeight) * frac, t0 = performance.now();
  const f = () => { const k = Math.min(1, (performance.now() - t0) / ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; best.scrollTop = a + (b - a) * e; if (k < 1) requestAnimationFrame(f); else res(best.id || best.className); }; requestAnimationFrame(f);
}), [sel, frac, ms]);

// the finger (lib.js, stage({tap:true})): glides to a point on an eased path, then presses (the page draws the ring and the ripple)
const fingerTo = async (p, x, y, ms = 650) => { await p.evaluate(([x, y, ms]) => window.__glide(x, y, ms), [x, y, ms]); await p.mouse.move(x, y); };
const centre = async (p, sel, fy = 0.5) => { const b = await p.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height * fy]; };
const NEWVP = { uvh: true };   // the new games' recordings: the vh units of the board screens (see lib.js, stage)
const SCENES = {
  // 8 players in one lobby, two of them really talking (a fake microphone plays speech-like sound), the others sit in through the game's own websocket
  async lobby(S) {
    const gbs = [await launch(SP + '/pv/voice_1.wav'), await launch(SP + '/pv/voice_2.wav')], pages = [];
    for (const c of [CAST[1], CAST[4]]) {   // Mia and Omar are real pages (voice); the other five are bots
      const ctx = await gbs[pages.length].newContext({ viewport: { width: 640, height: 360 }, locale: 'en-US', permissions: ['microphone'] }), p = await ctx.newPage();
      p.on('pageerror', e => console.log('GUEST', c.name, e.message.slice(0, 120)));
      await p.addInitScript(([pr, acct, av]) => { localStorage.setItem('b8_hd', 'off'); localStorage.setItem('b8_assets', av); localStorage.setItem('billiard8v2', pr); localStorage.setItem('b8acct', JSON.stringify(acct)); }, [guestProfile(c), c.acct, S.assetsV]);
      await p.goto(base + '/', { waitUntil: 'commit' }); await homeReady(p); await clean(p); pages.push({ i: CAST.indexOf(c), c, p });
    }
    const bots = []; for (const i of [0, 2, 3, 5, 6]) bots.push({ i, c: CAST[i], bot: await new Bot(base, CAST[i]).connect() });
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_lobby' : null, toasts: true, css: '.lbslot.on.talk{border-color:#3fe052!important;box-shadow:inset 0 0 14px #3fe05299,0 0 16px #3fe052cc!important}' })   // (in the game the .lbslot.on rule comes after .lbslot.talk, so the green ring of a talking player never shows: see the report; the picture shows the ring as designed)
    const mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {};
    await homeReady(p); await clean(p); await sleep(800);
    marks.start = mark();
    await p.evaluate(() => lbTablesOpen(false, '')); await sleep(2300); marks.chooser = mark(); await S.shot(p, 'lobby', 'chooser');
    const city = await p.evaluate(() => { const c = CITIES.find(x => x.id === 'veg') || CITIES[5]; lobbyCreate(c.id); return c.id; });
    await p.waitForFunction(() => LB && !LB.pending && LB.code, null, { timeout: 30000 }); const code = await p.evaluate(() => LB.code); await sleep(1400); marks.created = mark(); await S.shot(p, 'lobby', 'created');
    const order = [...bots.map(x => ({ ...x, kind: 'bot' })), ...pages.map(x => ({ ...x, kind: 'page' }))].sort((a, b) => a.i - b.i);
    const joinOne = async x => { if (x.kind === 'bot') x.bot.join(code, city); else await x.p.evaluate(c => lobbyJoin(c), code); await sleep(420); };
    for (const x of order.slice(0, 4)) await joinOne(x);
    await sleep(500); await p.evaluate(() => document.getElementById('lbWorld').click()); await sleep(1700); marks.posted = mark(); await S.shot(p, 'lobby', 'posted');   // "Post to world chat"
    for (const x of order.slice(4)) await joinOne(x);
    await p.waitForFunction(() => LB.players.length >= 8, null, { timeout: 30000 }); await sleep(900); marks.full = mark(); await S.shot(p, 'lobby', 'full');
    // voice: the two real pages tap the microphone, then the host
    for (const x of pages) { await x.p.waitForFunction(() => LB && !LB.pending, null, { timeout: 20000 }); await x.p.evaluate(() => document.getElementById('lbVoice').click()); await sleep(400); }
    await p.evaluate(() => document.getElementById('lbVoice').click()); marks.micOn = mark(); await sleep(2800); marks.talk = mark(); await S.shot(p, 'lobby', 'talk');
    console.log('voice:', JSON.stringify(await p.evaluate(() => ({ count: LobbyVoice.state().count, talking: [...document.querySelectorAll('.lbslot.talk')].length }))));
    // lines written by the others show up as pop-ups
    for (const [i, msg] of [[0, 'Salom hammaga! 👋'], [2, 'Ready for the cup 🔥'], [3, 'GG in advance 😄']]) { bots.find(x => x.i === i).bot.chat(msg); await sleep(1000); }
    await sleep(1800); marks.chat = mark(); await S.shot(p, 'lobby', 'chat'); await sleep(900); marks.end = mark();
    await S.finish(ctx, 'lobby', marks); for (const x of pages) await x.p.context().close(); for (const g of gbs) await g.close(); bots.forEach(x => x.bot.close());
  },

  // creating a club: the list of clubs, the emblem window (animated emblems), the new club with its members, the weekly chest and the club chat
  async club(S) {
    const { host } = S;
    for (const [c, name, badge] of [[CAST[0], 'Night Owls', 18], [CAST[1], 'Royal Cue', 2], [CAST[2], 'Desert Kings', 10]]) await http(base, c.acct, '/api/clubs/create', { name, badge, color: 0 });
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_club' : null }), mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {};
    await homeReady(p); await clean(p); await sleep(800); marks.start = mark();
    await p.evaluate(() => go('clubsScr')); await sleep(2500); marks.list = mark(); await S.shot(p, 'club', 'list');
    await p.click('#clubNew'); await sleep(1700); marks.modal = mark(); await S.shot(p, 'club', 'modal');
    await p.click('#cbName'); await p.keyboard.type('Royal Legends', { delay: 85 }); await sleep(500);
    await p.click('#modal [data-b="4"]'); await sleep(1300); marks.emb1 = mark(); await S.shot(p, 'club', 'emb1');
    await p.click('#modal [data-b="10"]'); await sleep(1500); marks.emb2 = mark(); await S.shot(p, 'club', 'emb2');
    await p.evaluate(() => { clubTab = 'chat'; });   // (the new club opens on its chat: the members list rows have a layout problem, see the report)
    await p.click('#mBtns .btn.green'); await sleep(2300); marks.created = mark(); await S.shot(p, 'club', 'created');
    const club = (await http(base, host.acct, '/api/clubs/mine')).club;
    for (const c of CAST.slice(3)) { await http(base, c.acct, '/api/clubs/join', { id: club.id }); await p.evaluate(() => buildClubs()); await sleep(750); }
    marks.members = mark(); await S.shot(p, 'club', 'members');
    // this week's wins, reported by the members' own devices (once each), fill the chest
    for (const c of CAST.slice(3)) await http(base, c.acct, '/api/sync', { name: c.name, wins: 3, level: c.lv });
    await http(base, host.acct, '/api/sync', { name: 'Alex', wins: 85, level: 14 }); await p.evaluate(() => buildClubs()); await sleep(2400); marks.chest = mark(); await S.shot(p, 'club', 'chest');
    for (const [c, t] of [[CAST[3], 'Welcome to Royal Legends! 👑'], [CAST[4], 'Cup tonight at 9? 🏆'], [CAST[5], 'I am in! 🎱']]) { await http(base, c.acct, '/api/clubs/chat', { text: t }); await p.evaluate(() => buildClubs()); await sleep(900); }
    await p.evaluate(() => document.getElementById('clubMsg').focus({ preventScroll: true })); await p.keyboard.type('Let\'s go, team! 🔥', { delay: 70 }); await sleep(400); await p.evaluate(() => document.getElementById('clubSend').click()); await sleep(1800); marks.chat = mark(); await S.shot(p, 'club', 'chat'); marks.end = mark();
    await S.finish(ctx, 'club', marks);
  },

  // the world chat: lines from players all over the world, stickers, lobbies looking for players, a request to join that the host accepts
  async world(S) {
    // (a framed avatar inside a wide list row gets a huge margin - see the report - so the demo players have plain avatars here; the newest lobby, on top, is the one Alex can afford)
    for (const c of CAST) await http(base, c.acct, '/api/sync', { name: c.name, frame: 0 }); await http(base, S.host.acct, '/api/sync', { name: 'Alex', frame: 0 });
    const bots = []; const hosts = [[CAST[4], 'ist'], [CAST[3], 'mad'], [CAST[2], 'tok']], codes = [];
    for (const [c, city] of hosts) { const b = await new Bot(base, c).connect(); b.autoAccept(base); const code = code6(); b.host(code, city, true); bots.push(b); codes.push([code, city]); await sleep(250); }
    for (const [i, c] of [[2, CAST[5]], [2, CAST[6]], [1, CAST[0]]]) { const b = await new Bot(base, c).connect(); b.join(codes[i][0], codes[i][1]); bots.push(b); await sleep(250); }
    await sleep(700); for (const [c] of hosts) { await http(base, c.acct, '/api/world/lobby', {}); await sleep(300); }
    const say = async (c, t, stk) => { await http(base, c.acct, '/api/world/send', stk ? { stk } : { text: t }); await sleep(420); };
    await say(CAST[1], 'Anyone up for a 1v1 in Vegas? 🎱'); await say(CAST[0], 'Salom hammaga! Turnirga qo\'shiling 🏆'); await say(CAST[2], 'GG! What a final last night 👏'); await say(CAST[3], '', '🏆');
    await say(CAST[4], 'Merhaba! Yeni kiy aldım 🔥'); await say(CAST[5], 'Looking for 2 more players — Tokyo lobby'); await say(CAST[6], 'Kim bilan o\'ynaymiz? 😎'); await say(CAST[1], '', '🦊');
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_world' : null, profile: L.hostProfile({ frame: 0, frames: [0] }) }), mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {};
    await homeReady(p); await clean(p); await sleep(900); marks.start = mark();
    await p.click('#hWorld'); await sleep(2800); marks.open = mark(); await S.shot(p, 'world', 'open');
    await p.click('#wChatIn'); await p.keyboard.type('Hi all! Who wants a cup match? 🏆', { delay: 65 }); await sleep(500); await p.keyboard.press('Enter'); await sleep(1600); marks.sent = mark(); await S.shot(p, 'world', 'sent');
    await say(CAST[2], 'Welcome Alex! 🙌'); await sleep(1500); marks.reply = mark();
    await p.click('#wChatEmo'); await sleep(900); await S.shot(p, 'world', 'stickers'); await p.click('#wChatEmoRow [data-s]'); await sleep(1700); marks.sticker = mark();
    const joined = await p.evaluate(() => { const b = document.querySelector('#wLobList [data-w]:not([disabled])'); if (!b) return false; b.click(); return true; }); console.log('join clicked:', joined);
    await sleep(900); await S.shot(p, 'world', 'request'); marks.request = mark(); await sleep(3200); marks.joined = mark(); await S.shot(p, 'world', 'joined'); marks.end = mark();
    await S.finish(ctx, 'world', marks); bots.forEach(b => b.close());
  },

  // the in-game moments: an AI match with a VIP cue - the break, a gift sent to the opponent, the quick chat, a few shots, the win
  async gift(S) {
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_gift' : null, profile: L.hostProfile({ cue: 'vip_champ', cues: ['start', 'vip_champ'], coins: 900000 }) }), mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {};
    await homeReady(p); await clean(p); await sleep(600); marks.start = mark();
    await p.evaluate(() => startMatch('ai', CITIES.find(c => c.id === 'mad'), null, null)); await p.evaluate(() => { game.cur = 0; });
    for (let i = 0; i < 80; i++) { await sleep(250); if (await p.locator('#tutSkip').count()) await p.locator('#tutSkip').click().catch(() => {}); if (await p.evaluate(() => typeof canControl === 'function' && canControl())) break; }
    await sleep(1400); marks.ready = mark(); await S.shot(p, 'gift', 'ready');
    const settle = async cap => { await sleep(500); for (let i = 0; i < cap * 4; i++) { await sleep(250); if (await p.evaluate(() => !game.moving && !game.strike)) break; } };
    await p.evaluate(() => requestShot(0.92)); marks.break = mark(); await settle(10); await S.shot(p, 'gift', 'afterbreak'); marks.afterbreak = mark();
    for (let i = 0; i < 60; i++) { if (await p.evaluate(() => typeof canControl === 'function' && canControl())) break; await sleep(300); }   // (the opponent plays if nothing fell)
    await p.evaluate(() => openGiftPanel()); await sleep(1700); marks.panel = mark(); await S.shot(p, 'gift', 'panel');
    await p.click('[data-gi="1"]'); await sleep(450); marks.fly = mark(); await S.shot(p, 'gift', 'fly'); await sleep(1900); marks.land = mark(); await S.shot(p, 'gift', 'land');
    await p.click('#gChat'); await sleep(1100); await S.shot(p, 'gift', 'chat'); marks.chatOpen = mark();
    await p.locator('#chatPanel button', { hasText: 'Great shot' }).first().click(); await sleep(1900); marks.chatSent = mark(); await S.shot(p, 'gift', 'chatsent');
    await p.evaluate(() => { const c = document.getElementById('chatPanel'); if (c) c.classList.remove('on'); });
    await p.evaluate(() => endGame(0, 'test')); await sleep(3600); marks.win = mark(); await S.shot(p, 'gift', 'win'); await sleep(1200); marks.end = mark();
    await S.finish(ctx, 'gift', marks);
  },

  // the shop: cues, tables, avatars, frames (a slow scroll of each list)
  async shop(S) {
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_shop' : null }), mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {};
    await homeReady(p); await clean(p);
    for (const [tab, ms] of [['cues', 2500], ['tables', 24000], ['avatars', 6000], ['frames', 4000]]) { await p.evaluate(t => go('shop', t), tab); await sleep(ms); }   // (a first visit of each list, off the cut: the table pictures need ~20 s to be drawn once on this machine)
    await p.evaluate(() => go('home')); await sleep(1500); marks.start = mark();
    for (const tab of ['cues', 'tables', 'avatars', 'frames']) {
      const top = () => p.evaluate(() => [document.getElementById('shop'), ...document.querySelectorAll('#shop *')].forEach(e => { if (e && e.scrollTop) e.scrollTop = 0; }));
      await p.evaluate(t => go('shop', t), tab); await top(); await sleep(900); await top(); await sleep(400); marks[tab] = mark(); await S.shot(p, 'shop', tab);
      let r;
      if (tab === 'avatars') {   // the standard avatars first, then a quick fly down to the legendary / mythic ones
        await sleep(900); marks.avatars_a = mark();
        r = await p.evaluate(() => new Promise(res => { const el = [...document.querySelectorAll('#shop *')].find(e => e.children.length === 0 && /^(legendary|mythic)$/i.test((e.textContent || '').trim())); if (!el) return res('none'); let sc = el.parentElement; while (sc && !(sc.scrollHeight > sc.clientHeight + 40 && getComputedStyle(sc).overflowY !== 'visible')) sc = sc.parentElement; if (!sc) return res('no scroller');
          const a = sc.scrollTop, b = a + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - 140, t0 = performance.now(), f = () => { const k = Math.min(1, (performance.now() - t0) / 1500), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; sc.scrollTop = a + (b - a) * e; if (k < 1) requestAnimationFrame(f); else res('jumped'); }; requestAnimationFrame(f); }));
        await sleep(500); marks.avatars_b = mark(); await autoScroll(p, '#shop', 0.05, 1500);
      } else r = await autoScroll(p, '#shop', tab === 'tables' ? 0.5 : tab === 'frames' ? 0.45 : 0.35, 2600);
      console.log('scroll', tab, r); marks[tab + '_end'] = mark(); await S.shot(p, 'shop', tab + '_end');
    }
    await S.finish(ctx, 'shop', marks);
  },

  // contact sheet of the VIP pager pages (screenshots only)
  async vipsheet(S) {
    const { ctx, p } = await S.stage({ css: '.hbuy{visibility:hidden}' }); await homeReady(p); await clean(p); await sleep(500);
    for (let k = 0; k < 26; k++) { await p.evaluate(k => { vipPage = k; vipOffers(); }, k); await sleep(1000); await S.shot(p, 'vip', 'p' + String(k).padStart(2, '0')); }
    await ctx.close();
  },

  async probe(S) {   // which fixed element draws the small "x" at the top right while a window is open (and the legal links at the bottom)?
    const { ctx, p } = await S.stage({ css: '.hbuy{visibility:hidden}' }); await homeReady(p); await clean(p); await sleep(500);
    await p.evaluate(() => { vipPage = 4; vipOffers(); }); await sleep(1200);
    console.log(JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return (cs.position === 'fixed' || cs.position === 'absolute') && ((r.left > 1840 && r.top < 70 && r.width < 90 && r.width > 4) || (r.top > 1040 && r.width > 100 && r.height < 40)); }).map(e => (e.tagName + '#' + e.id + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().left) + ',' + Math.round(e.getBoundingClientRect().top) + ' ' + (e.textContent || '').slice(0, 30))))));
    await ctx.close();
  },

  // the VIP cue ad: the pager pages of the VIP window (the price button is hidden: the picture is about the cues)
  async vip(S) {
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_vip' : null, css: '.hbuy{visibility:hidden}.mx{display:none!important}' }), mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {};
    await homeReady(p); await clean(p); await sleep(700); marks.start = mark();
    for (const [name, k] of [['champion', 1], ['kaboom', 4], ['aries', 6], ['aquarius', 16], ['wolf', 19], ['ghost', 25]]) {
      await p.evaluate(k => { vipPage = k; vipOffers(); }, k); await sleep(500); marks[name] = mark(); await sleep(2200); marks[name + '_end'] = mark(); await S.shot(p, 'vip', name);
    }
    await S.finish(ctx, 'vip', marks);
  },

  // WHERE the five games are (Dec 5, the owner: "the video does not show where these five games are"): Home -> the "Play Minigames" card -> the Minigames screen -> scroll down -> the row of the five cards -> a tap on each card.
  // marks: home, tapMini (the press), mini (the screen is there), scrolled (the row is in view), then for every game g: hover_<g> (the finger is on the card), tap_<g> (the press), after_<g> (its window is open); end
  async find(S) {
    const say = (c, t) => http(base, c.acct, '/api/world/send', { text: t }).catch(e => console.log('world', e.message));   // (v4: the home screen shows the world chat's newest line next to the globe key)
    await say(CAST[2], 'GG! What a final last night 👏'); await sleep(400); await say(CAST[1], 'Anyone up for Ludo? 🎲');
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_find' : null, tap: true, ...NEWVP }), mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {}, shot = async n => { if (!REC) await S.shot(p, 'find', n); };   // (the video starts ~0.3 s before t0: the cuts add that)
    await homeReady(p); await clean(p); await sleep(1200); await say(CAST[0], 'Salom hammaga! Turnirga qo\'shiling 🏆'); await sleep(4300); marks.home = mark(); await shot('home');
    let [x, y] = await centre(p, '#tMini'); await fingerTo(p, x, y, 900); await sleep(150); marks.tapMini = mark(); await p.mouse.down(); await sleep(110); await p.mouse.up();
    await sleep(1500); marks.mini = mark(); await shot('mini');
    // a swipe up at the right edge of the screen (no card there) while the list scrolls down to the new row
    await fingerTo(p, 1810, 900, 500); await sleep(120); marks.swipe0 = mark(); await p.mouse.down();
    const scrolled = autoScroll(p, '#mini', 1, 1300); await Promise.all([scrolled, p.evaluate(() => window.__glide(1810, 420, 1300))]); await p.mouse.move(1810, 420);
    await p.mouse.up(); marks.swipe1 = mark(); await sleep(700); await shot('scrolled');
    for (const [g, sel] of [['shashka', '#miniRow5 .mr-pan[data-g="shashka"]'], ['wizard', '#miniRow5 .mr-pan[data-g="magic"]'], ['mafia', '#miniRow5 .mr-pan[data-g="mafia"]'], ['hockey', '#miniRow5 .mr-pan[data-hk="air"]'], ['ludo', '#miniRow5 .mr-pan[data-hk="ludo"]']]) {   // (Dec 10: Ludo took the table tennis's card)
      [x, y] = await centre(p, sel, 0.45); await fingerTo(p, x, y, 520); await sleep(60); marks['hover_' + g] = mark(); await sleep(220); marks['tap_' + g] = mark(); await p.mouse.down(); await sleep(110); await p.mouse.up();
      await sleep(1000); marks['after_' + g] = mark(); await shot('after_' + g);
      await p.evaluate(() => { document.getElementById('modal').classList.remove('on'); }); await sleep(700);
    }
    marks.end = mark(); await S.finish(ctx, 'find', marks);
  },
  // ---- the games added later (Dec 5). On a 1920x1080 page the desktop menu zoom (--uiz 1.5) also zooms the vh units of the board screens (the checkers board came out 1490 px high): lib.js stage({uvh}) puts them right
  // the checkers board (Russian draughts): I play White with the engine's own best moves against the bot, the board then stands up in 3D; marks: board, tilt, cap1.. (a piece was taken), end
  async shashka(S) {
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_shashka' : null, ...NEWVP }), mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {};
    await homeReady(p); await clean(p); await sleep(600); marks.start = mark();
    await p.evaluate(() => { toMenu('mini'); }); await sleep(1200); marks.menu = mark();
    await p.evaluate(() => { const me = shPlayerMe(), bt = shBotPlayer('mid'); shOpen({ mode: 'bot', lv: 'mid', my: 1, pl: [me, bt] }); window.__cap = 0; const o = shPlay; shPlay = function (G, mv) { if (mv.caps && mv.caps.length) window.__cap++; return o.apply(this, arguments); }; });
    await sleep(1800); marks.board = mark(); let caps = 0, n = 0;
    while (mark() - marks.board < 34 && n < 40) {
      const st = await p.evaluate(() => { const G = SHU.G; return { over: !!(G && G.over), mine: !!(G && !G.over && !SHU.busy && shTurnMine()), cap: window.__cap }; });
      if (st.cap > caps) { caps = st.cap; marks['cap' + caps] = mark(); await S.shot(p, 'shashka', 'cap' + caps); }
      if (st.over) break; if (!st.mine) { await sleep(200); continue; }
      const path = await p.evaluate(() => { const mv = shBot(SHU.G, 'mid'); return mv ? mv.path : null; }); if (!path) break;
      await sleep(650); for (const c of path) { await p.evaluate(c => shTap(c), c); await sleep(520); } n++;
      if (n === 4 && !marks.tilt) { await sleep(1200); await p.evaluate(() => shTilt()); marks.tilt = mark(); await sleep(1500); await S.shot(p, 'shashka', 'tilt'); }
    }
    await sleep(800); marks.end = mark(); await S.shot(p, 'shashka', 'end'); await S.finish(ctx, 'shashka', marks);
  },
  // the Magic (3D Wizard) chess: the hall's flight, then a scripted game tapped on the board; marks: open, hall, board, m1.. (the moves), cap3 / cap4 (the captures), end
  async wizard(S) {
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_wizard' : null, ...NEWVP }), mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {};
    await homeReady(p); await clean(p); await sleep(600); marks.start = mark();
    await p.evaluate(() => { toMenu('mini'); }); await sleep(900);
    await p.evaluate(() => { const me = shPlayerMe(), bt = shBotPlayer('mid'); mcOpen({ mode: 'local', pl: [me, { name: bt.name, avatar: bt.avatar, frame: bt.frame }] }); }); marks.open = mark();
    await p.waitForFunction(() => WZ.ready, null, { timeout: 150000 }); marks.hall = mark();
    const fr = () => p.frames().find(f => /wizard-chess/.test(f.url())), fs_ = () => fr().evaluate(() => window.__wc ? window.__wc.state() : null).catch(() => null);
    const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await sleep(250); } return false; };
    await until(async () => { const f = fr(); return f && await f.evaluate(() => window.__wc ? !window.__wc.cam.anim && !window.__wc.state().introRunning : false).catch(() => false); }, 40000); await sleep(500); marks.board = mark(); await S.shot(p, 'wizard', 'board');
    const sq88 = u => (+u[1] - 1) * 16 + 'abcdefgh'.indexOf(u[0]);
    const tapPiece = async u => { const f = fr(), xy = await f.evaluate(sq => { const W = window.__wc; for (const h of [0.45, 0.65, 0.3, 0.85, 0.15, 1.0]) for (const dx of [0, -8, 8, -16, 16]) { const [x, y] = W.sqScreen(sq, h), r = W.pick(x + dx, y); if (r.piece && r.piece[2] === sq) return [x + dx, y]; } return W.sqScreen(sq, 0.45); }, sq88(u)); await f.evaluate(([x, y]) => window.__wc.onTap(x, y), xy); await sleep(900); };
    const tapCell = async u => { const f = fr(), xy = await f.evaluate(sq => { const W = window.__wc, [x0, y0] = W.sqScreen(sq, 0); for (const [dx, dy] of [[0, 0], [0, -6], [0, 6], [-8, 0], [8, 0], [0, -12], [0, 12], [-14, -6], [14, -6], [-14, 6], [14, 6], [0, -18], [0, 18]]) { const r = W.pick(x0 + dx, y0 + dy); if (r.sq === sq && (!r.piece || r.piece[2] === sq)) return [x0 + dx, y0 + dy]; } return [x0, y0]; }, sq88(u)); await f.evaluate(([x, y]) => window.__wc.onTap(x, y), xy); await sleep(400); };
    // a game for two on one phone (the page's own "2 players" mode: no engine thinking for half a minute on a software-drawn hall): a short scripted game with two captures (the spell of a capture); every move is tapped - a piece, then its cell
    const line = ['e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5a5', 'd2d4', 'c7c6'], isCap = new Set(['e4d5', 'd8d5']);
    for (let nm = 0; nm < line.length; nm++) {
      const ok = await until(async () => { const s = await fs_(); return s && !s.busy && s.uci.length === nm && !s.gameOver; }, 30000); if (!ok) { console.log('wizard: stuck before move', nm); break; }
      marks['m' + (nm + 1)] = mark(); if (isCap.has(line[nm])) marks['cap' + (nm + 1)] = mark();
      await tapPiece(line[nm].slice(0, 2)); await tapCell(line[nm].slice(2, 4)); await sleep(isCap.has(line[nm]) ? 3200 : 1800); if (isCap.has(line[nm])) await S.shot(p, 'wizard', 'cap' + (nm + 1));
    }
    await until(async () => { const s = await fs_(); return s && !s.busy && !s.aiPending; }, 15000); await sleep(1200); marks.end = mark(); await S.shot(p, 'wizard', 'end'); await S.finish(ctx, 'wizard', marks);
  },
  // Mafia against the bots: the role card, then whatever phases the server runs (night, day, vote); my picks are made at once; marks: reveal, <phase><day>, shot (a night kill / vote overlay), end
  async mafia(S) {
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_mafia' : null, ...NEWVP }), mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {};
    await homeReady(p); await clean(p); await sleep(600); marks.start = mark();
    await p.evaluate(() => { toMenu('mini'); mfSolo(); });
    await p.waitForFunction(() => MFX.on && MFX.v, null, { timeout: 40000 }); marks.reveal = mark(); await S.shot(p, 'mafia', 'reveal');
    let last = '', ov = '', acted = '', t00 = mark();
    while (mark() - t00 < +(process.env.MF_SECS || 80)) {
      const v = await p.evaluate(() => { const v = MFX.v; return v ? { ph: v.phase, day: v.day, you: v.you, role: v.role, pick: v.pick, alive: v.alive, ready: v.ready, ov: document.getElementById('mfOv').className } : null; });
      if (!v) { await sleep(300); continue; }
      const key = v.ph + v.day; if (key !== last) { last = key; marks[key] = mark(); await S.shot(p, 'mafia', key); console.log('phase', key, v.role); }
      if (v.ov !== ov) { ov = v.ov; if (/shot|red|out|card|tie|save/.test(ov)) { marks['ov_' + mark()] = mark(); } }
      if ((v.ph === 'night' || v.ph === 'vote') && v.pick === undefined && acted !== key) { acted = key; await sleep(1500); const i = await p.evaluate(() => { for (let i = 0; i < MFX.v.alive.length; i++) if (mfTarget(i)) return i; return -1; }); if (i >= 0) await p.evaluate(i => mfPick(i), i); }
      if (v.ph === 'day' && !v.ready && acted !== key) { acted = key; await sleep(4500); await p.evaluate(() => mfGo()); }
      if (v.ph === 'over') break; await sleep(300);
    }
    marks.end = mark(); await S.shot(p, 'mafia', 'end'); await S.finish(ctx, 'mafia', marks);
  },
  // air hockey against the bot: my mallet chases the puck through the game's own mallet target (what a finger sets); marks: open, play, goalMe1.. / goalBot1.. (a goal), end
  async hockey(S) {
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_hockey' : null, ...NEWVP }), mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {};
    await homeReady(p); await clean(p); await sleep(600); marks.start = mark();
    await p.evaluate(() => { toMenu('mini'); hkOpen({ mode: 'bot', lv: 'mid', to: 5 });
      window.__hkAI = setInterval(() => { if (!HK.on) return; const pk = HK.pk, m = HK.ml[0]; let tx, tz;   // my mallet: get behind the puck on the line to the far goal, then drive through it
        let dx = 100 - pk.x, dz = -pk.z * 0.6; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
        if (pk.x < 22) { const s = (m.x - pk.x) * dx + (m.z - pk.z) * dz, off = Math.abs((m.x - pk.x) * -dz + (m.z - pk.z) * dx);
          if (s < -9 && s > -40 && off < 10) { tx = pk.x + dx * 45; tz = pk.z + dz * 45; } else { tx = pk.x - dx * 19; tz = pk.z - dz * 19; } }
        else { tx = -62; tz = pk.z * 0.4; } m.tx = tx; m.tz = tz; }, 20); });
    marks.open = mark(); await sleep(2500); marks.play = mark(); let sc0 = [0, 0];
    while (mark() - marks.play < 44) {
      const sc = await p.evaluate(() => HK.sc.slice());
      for (const k of [0, 1]) if (sc[k] > sc0[k]) { sc0[k] = sc[k]; marks[(k ? 'goalBot' : 'goalMe') + sc[k]] = mark(); await S.shot(p, 'hockey', (k ? 'goalBot' : 'goalMe') + sc[k]); }
      if (await p.evaluate(() => !HK.on || HK.sc[0] >= HK.to || HK.sc[1] >= HK.to)) break; await sleep(120);
    }
    await sleep(1200); marks.end = mark(); await S.shot(p, 'hockey', 'end'); await S.finish(ctx, 'hockey', marks);
  },
  // ---- v4 (Dec 19, the owner: "the ratings must be shown, the new things must be shown"): the rating boards (filled by lib.js seedRatings) and Ludo (it took the table tennis's place on Dec 10)
  // the ratings: this week's world board (billiard), a slow scroll, the boards of three table games (their tabs pressed by the finger), then the Skill rating (Elo) of 8-ball, Magic Chess and Ludo
  // marks: world, world_end, g_<game> (its board is there), elo, e_<game>, end
  async ratings(S) {
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_ratings' : null, tap: true, profile: L.hostProfile({ eloIntro: 1 }) }), mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {};
    const press = async (sel, ms = 520) => { const [x, y] = await centre(p, sel); await fingerTo(p, x, y, ms); await sleep(80); await p.mouse.down(); await sleep(110); await p.mouse.up(); };
    await homeReady(p); await clean(p); await sleep(800); marks.start = mark();
    await p.evaluate(() => go('leader')); await p.waitForFunction(() => document.querySelectorAll('#lbList .lbr').length > 8, null, { timeout: 20000 }); await sleep(900); marks.world = mark(); await S.shot(p, 'ratings', 'world');
    await autoScroll(p, '#leader', 0.45, 2600); await sleep(500); marks.world_end = mark(); await S.shot(p, 'ratings', 'world_end'); await autoScroll(p, '#leader', -1, 600);
    for (const g of ['shashka', 'magic', 'ludo']) {
      await press(`#lbGames .gch[data-g="${g}"]`); await p.waitForFunction(() => document.querySelectorAll('#lbList .lbr').length > 8, null, { timeout: 20000 }).catch(() => {}); await sleep(900); marks['g_' + g] = mark(); await S.shot(p, 'ratings', 'g_' + g);
    }
    await press('#lbEloTab', 650); await p.waitForFunction(() => document.querySelectorAll('#eloList > *').length > 8, null, { timeout: 20000 }).catch(() => {}); await sleep(1200); marks.elo = mark(); await S.shot(p, 'ratings', 'elo');
    for (const g of ['eight', 'magic']) {   // (the Skill rating opens on the game of the weekly tab that was on: Ludo)
      await press(`#eloGames .gch[data-eg="${g}"]`); await sleep(1800); marks['e_' + g] = mark(); await S.shot(p, 'ratings', 'e_' + g);
    }
    await sleep(600); marks.end = mark(); await S.finish(ctx, 'ratings', marks);
  },
  // Ludo: the finger presses the Ludo card, the owner's mode window, then a 4-player game against the bots (my dice and moves tapped by the finger), and the win show (fireworks) at the end
  // marks: modes, board, m<n> (my n-th move), win, end
  async ludo(S) {
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_ludo' : null, tap: true, ...NEWVP }), mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {};
    await homeReady(p); await clean(p); await sleep(600); marks.start = mark();
    await p.evaluate(() => { toMenu('mini'); ldPick(); }); await sleep(1600); marks.modes = mark(); await S.shot(p, 'ludo', 'modes');
    await p.evaluate(() => { document.getElementById('modal').classList.remove('on'); ldGo({ mode: 'bot', n: 4, gm: 'classic' });
      LDU.G.tok = [[8, 21, -1, 54], [3, 30, -1, -1], [14, 40, 6, -1], [25, 47, -1, -1]]; LDU.disp = null; });   // (a game already under way: a fresh board has every token in its yard, and a 30 s clip of the bots' turns would hardly move them)
    await sleep(2600); marks.board = mark(); await S.shot(p, 'ludo', 'board');
    const tap = async (x, y) => { await fingerTo(p, x, y, 380); await sleep(60); await p.mouse.down(); await sleep(90); await p.mouse.up(); };
    const state = () => p.evaluate(() => { const G = LDU.G; if (!G) return null; const d = document.getElementById('ldDice').getBoundingClientRect();
      const tokAt = t => { const s = G.turn, [x, y] = ldXY(G, s, G.tok[s][t], t), [gx, gy] = ldRot(x, y - 0.15, LDU.rot), r = LDU.cv.getBoundingClientRect(), c = (LDU.S / LDU.dpr) / 15; return [r.left + LDU.bx + gx * c, r.top + LDU.by + gy * c]; };
      return { on: LDU.on, phase: G.phase, over: !!G.over, mine: ldMine(G.turn), busy: !!(LDU.anim || LDU.sent || LDU.rolling || LDU.pumping || LDU.q.length), hl: LDU.hl.slice(), dice: [d.left + d.width / 2, d.top + d.height / 2, d.width > 10], pos: LDU.hl.map(tokAt) }; });
    let n = 0;
    while (mark() - marks.board < +(process.env.LD_SECS || 30)) {
      const s = await state(); if (!s || !s.on || s.over) break;
      if (s.mine && !s.busy) {
        if (s.phase === 'roll' && s.dice[2]) await tap(s.dice[0], s.dice[1]);
        else if (s.phase === 'move' && s.hl.length && s.pos.length) { const [x, y] = s.pos[s.hl.length - 1]; await tap(x, y); n++; marks['m' + n] = mark(); if (n % 4 === 0) await S.shot(p, 'ludo', 'm' + n); }
      }
      await sleep(200);
    }
    await sleep(800);   // the end of a longer game: I win (the page's own end and win show, the way a real last token ends it)
    await p.evaluate(() => { const G = LDU.G; if (!G.over) { ldWin(G, 0, 'home'); } ldFinish(); }); marks.win = mark(); await sleep(1500); await S.shot(p, 'ludo', 'win'); await sleep(4500); await S.shot(p, 'ludo', 'win2'); marks.end = mark();
    console.log('ludo moves', n); await S.finish(ctx, 'ludo', marks);
  },
  // table tennis (3D) against the bot: a tap tosses the ball, a second tap strikes it; my racket then meets every ball the way the bot's does (the game's own meeting point); marks: open, serve, rally<n> (the longest rally so far), end
  async tennis(S) {
    const { ctx, p, t0 } = await S.stage({ video: REC ? OUT + '/v_tennis' : null, ...NEWVP }), mark = () => +((Date.now() - t0) / 1000).toFixed(2), marks = {};
    await homeReady(p); await clean(p); await sleep(600); marks.start = mark();
    await p.evaluate(() => { toMenu('mini'); tbtOpen({ mode: 'bot', lv: 'mid', to: 7 });
      window.__tbAI = setInterval(() => { if (!TBT.on) return; const P = TBT.p[0];
        if (TBT.st === 'rally' && TBT.last === 1 && TBT.path && TBT.pathK === 0) { const m = tbtMeet(TBT.path, 0); if (m) { P.tz = m.z; P.tlx = m.l; } } else if (TBT.st === 'rally') { P.tz = 0; P.tlx = TBT_K.pl; } }, 20); });
    marks.open = mark();
    for (let i = 0; i < 240 && !(await p.evaluate(() => !!(typeof TB3 !== 'undefined' && TB3.R && TB3.pad && TB3.pad[0] && !TBT.hold))); i++) await sleep(500);   // the 3D files (three.js + the bat + the ball) load and the scene is built: slow in software GL
    await p.evaluate(() => { window.tb3Adapt = () => {}; }); marks.ready3d = mark();   // (no automatic drop of the picture's size: the software renderer is slow by nature, a phone with a real GPU is not)
    await sleep(2500); await S.shot(p, 'tennis', 'open'); let best = 0, pts = 0, tossAt = 0;
    while (mark() - marks.open < 60) {
      const s = await p.evaluate(() => ({ st: TBT.st, tossed: !!TBT.tossed, hs: TBT.humanServe, rally: TBT.rally | 0, sc: TBT.sc.join(','), on: TBT.on }));
      if (!s.on) break;
      if (s.st === 'serve' && s.hs && !s.tossed) { await sleep(600); await p.mouse.click(640, 560); marks.serve = marks.serve || mark(); tossAt = Date.now(); }
      else if (s.st === 'serve' && s.hs && s.tossed && Date.now() - tossAt > 350 && Date.now() - tossAt < 1500) { await p.mouse.click(640, 560); tossAt = 1e15; }
      if (s.rally > best) { best = s.rally; if (best >= 3) { marks['rally' + best] = mark(); await S.shot(p, 'tennis', 'rally' + best); } }
      if (s.sc.split(',').some(v => +v >= 7)) break; await sleep(120);
    }
    await sleep(1200); marks.end = mark(); await S.shot(p, 'tennis', 'end'); console.log('tennis best rally', best); await S.finish(ctx, 'tennis', marks);
  },
};

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'b8promo-')); let srv = await L.startServer(PORT, tmp);
  try {
    await L.makeCast(base); const ASSETS_V = (await (await fetch(base + '/assets.json')).json()).v || '';
    const hr = await http(base, null, '/api/register', { name: 'Alex', avatar: 402, country: 'US' }); const host = { acct: { id: hr.id, token: hr.token } };
    await http(base, host.acct, '/api/sync', { name: 'Alex', avatar: 402, frame: 8, level: 14, country: 'US', wins: 80, games: 120 });
    await L.stopServer(srv); L.seedRatings(tmp); srv = await L.startServer(PORT, tmp);   // (v4: the rating boards are filled with demo numbers, see lib.js seedRatings)
    const b = await launch(SP + '/pv/voice_3.wav');
    const S = { b, base, host, cast: CAST,
      assetsV: ASSETS_V, stage: o => L.stage(b, base, { acct: host.acct, assetsV: ASSETS_V, ...o }).then(async r => ({ ...r, t0: Date.now() })),
      shot: async (p, scene, name) => { await p.screenshot({ path: `${OUT}/shot_${scene}_${name}.png` }); },
      finish: async (ctx, scene, marks) => {
        const pg = ctx.pages()[0], vid = pg.video(); await ctx.close(); let file = null;
        if (REC && vid) { file = `${OUT}/${scene}.webm`; await vid.saveAs(file).catch(e => console.log('save', e.message)); }
        META[scene] = { file, marks }; fs.writeFileSync(metaFile, JSON.stringify(META, null, 1)); console.log('scene', scene, JSON.stringify(marks));
      } };
    for (const name of process.argv.slice(2)) { if (!SCENES[name]) { console.log('no scene', name); continue; } console.log('--- scene', name); await SCENES[name](S); }
    await b.close();
  } catch (e) { console.log('CRASH', e); process.exitCode = 2; }
  srv.kill();
})();
