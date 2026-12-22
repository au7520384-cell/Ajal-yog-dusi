// node server/test_chan_fail.js
// The channel's errors (the owner, Dec 6: "Botga habar kelibdi lekin kanalga 10da post tashalgan": the bot wrote "Kanalga post yuborilmadi: fetch failed. Botni kanalga administrator qiling" and the post went out ten minutes later by itself).
// The real server + a mock Telegram API (TG_API_BASE) that fails on demand. What must hold:
//   A  a network blip (the mock drops the socket of the first two requests): the post goes out within seconds, by itself, and the owner gets NO message;
//   B  a network failure that lasts: no message at first, ONE message later that names the cause (not "make the bot an administrator"), a "✅ passed" message when the post finally goes out, and /chan shows the last post;
//   C  Telegram refuses ("chat not found"): the owner is told at once and the text asks for the administrator right; "✅" when it works again;
//   D  Telegram says "too many requests" (retry_after 1): the request waits and goes out again, no message;
//   E  Telegram answers 502: no message (the slot is tried again after CHAN_AGAIN_MS), the post goes out.
// Skips itself close to midnight in Tashkent (the slot is set a few minutes into the past).
const http = require('http'); const { spawn } = require('child_process'); const fs = require('fs'); const crypto = require('crypto'); const path = require('path'); const os = require('os');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('FAIL:', m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ''); } };
const TOKEN = '123:test', ADMIN = '777', MOCK = 8396, PORT = 8397;
const local = new Date(Date.now() + 5 * 3600e3), nowMin = local.getUTCHours() * 60 + local.getUTCMinutes();
if (nowMin < 20 || nowMin > 23 * 60 + 30) { console.log('skip: too close to midnight Tashkent'); process.exit(0); }
const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

async function scenario(name, mode, body) {   // mode: what the mock does to the channel's requests (changed by the scenario while it runs)
  const calls = []; let dropped = 0, nth = 0;
  const mock = http.createServer((req, res) => {
    const chunks = []; req.on('data', d => chunks.push(d)); req.on('end', () => {
      const m = /\/bot[^/]+\/(\w+)/.exec(req.url), method = m && m[1], raw = Buffer.concat(chunks), ct = req.headers['content-type'] || '';
      let b = {}; if (/json/.test(ct)) { try { b = JSON.parse(raw.toString()); } catch (e) {} } else if (/multipart/.test(ct)) { const t = raw.toString('utf8'); for (const f of ['chat_id', 'caption']) { const r = new RegExp(`name="${f}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`).exec(t); if (r) b[f] = r[1]; } }
      const chan = String(b.chat_id) === '@Royalbilliard8' && ['sendMessage', 'sendPhoto', 'sendPoll'].includes(method);
      const rec = { method, chat: String(b.chat_id), text: b.text || b.caption || '', chan, res: 'ok' }; calls.push(rec);
      res.setHeader('Content-Type', 'application/json');
      if (chan) {
        nth++;
        if (mode.drop && dropped < mode.drop) { dropped++; rec.res = 'drop'; return req.socket.destroy(); }
        if (mode.fixed === 'drop') { rec.res = 'drop'; return req.socket.destroy(); }
        if (mode.fixed === 'norights') { rec.res = 'refused'; return res.end(JSON.stringify({ ok: false, error_code: 400, description: 'Bad Request: chat not found' })); }
        if (mode.first429 && nth === 1) { rec.res = '429'; return res.end(JSON.stringify({ ok: false, error_code: 429, description: 'Too Many Requests: retry after 1', parameters: { retry_after: 1 } })); }
        if (mode.first502 && nth === 1) { rec.res = '502'; res.statusCode = 502; return res.end(JSON.stringify({ ok: false, error_code: 502, description: 'Bad Gateway' })); }
      }
      if (method === 'getMe') return res.end(JSON.stringify({ ok: true, result: { username: 'Billiard8PoolBot' } }));
      res.end(JSON.stringify({ ok: true, result: { message_id: calls.length } }));
    });
  }).listen(MOCK); await sleep(200);
  const dd = path.join(os.tmpdir(), 'b8_chan_fail_' + process.pid + '_' + name); fs.rmSync(dd, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); fs.mkdirSync(dd, { recursive: true });
  const env = { ...process.env, PORT: String(PORT), DATA_DIR: dd, TELEGRAM_BOT_TOKEN: TOKEN, TG_API_BASE: 'http://localhost:' + MOCK, CHANNEL_AUTOPOST: '1', TELEGRAM_APP_LINK: 'https://t.me/Billiard8PoolBot/Play', TELEGRAM_CHANNEL_LINK: 'https://t.me/Royalbilliard8', ADMIN_TG_ID: ADMIN,
    CHAN_SLOTS: hm(nowMin - 5), CHAN_JITTER_MIN: '0', CHAN_GAP_MIN: '0', CHAN_END: '23:59', CHAN_TICK_MS: '300', CHAN_FIRST_MS: '200', CHAN_RETRY_MS: '60,120', CHAN_AGAIN_MS: '900', CHAN_ALERT_AFTER_MS: '2500' };
  const srv = spawn('node', ['server.js'], { cwd: __dirname, env, stdio: ['ignore', 'pipe', 'pipe'] }); let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
  const posts = () => calls.filter(c => c.chan && c.res === 'ok' && !(c.method === 'sendPhoto' && c.text === ''));   // (the picture card before a quiz poll has no caption: not a post of its own)
  const toAdmin = () => calls.filter(c => c.method === 'sendMessage' && c.chat === ADMIN);   // (the owner's /chan report starts with '📢 @Royalbilliard8', an error message with '📢 Kanalga post')
  const until = async (f, ms) => { for (let i = 0; i < ms / 100 && !f(); i++) await sleep(100); return f(); };
  const hook = crypto.createHash('sha256').update('b8hook:' + TOKEN).digest('hex').slice(0, 40);
  const tell = async text => { await fetch('http://localhost:' + PORT + '/api/tg/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': hook }, body: JSON.stringify({ update_id: Date.now(), message: { message_id: 1, text, chat: { id: +ADMIN, type: 'private' }, from: { id: +ADMIN, language_code: 'uz' }, entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] } }) }); await sleep(600); };
  try { await body({ calls, posts, toAdmin, until, tell, log: () => log }); } finally { srv.kill('SIGTERM'); await sleep(700); mock.close(); try { fs.rmSync(dd, { recursive: true, force: true, maxRetries: 9, retryDelay: 200 }); } catch (e) {} }
}

(async () => {
  // A: a blip
  await scenario('A', { drop: 2 }, async t => {
    ok(await t.until(() => t.posts().length >= 1, 15000), 'A: the post goes out although the first two requests were dropped', t.calls.map(c => c.res));
    await sleep(1500);
    ok(t.posts().length === 1, 'A: exactly one post', t.posts().length);
    ok(t.toAdmin().filter(c => /^📢 Kanalga post/.test(c.text)).length === 0, 'A: a blip sends the owner no message', t.toAdmin().map(c => c.text));
    ok(/trying again in/.test(t.log()), 'A: the server log says it tried again', t.log().slice(-400));
    ok(/fetch failed \(/.test(t.log()), 'A: the log names the cause behind "fetch failed"', t.log().slice(-400));
  });
  // B: a failure that lasts
  const B = { fixed: 'drop' };
  await scenario('B', B, async t => {
    await sleep(1600);
    ok(t.posts().length === 0 && t.toAdmin().filter(c => /^📢 Kanalga post/.test(c.text)).length === 0, 'B: for the first seconds the owner is not told (the network may come back)', t.toAdmin().map(c => c.text));
    ok(await t.until(() => t.toAdmin().some(c => /^📢 Kanalga post/.test(c.text)), 12000), 'B: after CHAN_ALERT_AFTER_MS the owner is told', t.toAdmin().map(c => c.text));
    const a = t.toAdmin().find(c => /^📢 Kanalga post/.test(c.text));
    ok(a && /fetch failed \(/.test(a.text) && /tarmoq xatosi/.test(a.text), 'B: the message names the cause and says it is the network', a && a.text);
    ok(a && !/administrator/.test(a.text), 'B: it does NOT ask for an administrator (the old, wrong advice)', a && a.text);
    await sleep(3500);
    ok(t.toAdmin().filter(c => /^📢 Kanalga post/.test(c.text)).length === 1, 'B: one message, not one per try', t.toAdmin().map(c => c.text.slice(0, 40)));
    await t.tell('/chan'); const rep1 = t.toAdmin().filter(c => /^📢 @Royalbilliard8/.test(c.text)).pop();
    ok(rep1 && /Oxirgi xato: fetch failed/.test(rep1.text) && /hali post chiqmagan/.test(rep1.text), '/chan shows the error with the cause and the streak', rep1 && rep1.text);
    B.fixed = '';   // the network is back
    ok(await t.until(() => t.posts().length >= 1, 12000), 'B: the post goes out when the network is back', t.calls.map(c => c.res));
    ok(await t.until(() => t.toAdmin().some(c => /^✅/.test(c.text)), 5000), 'B: the owner is told that it passed', t.toAdmin().map(c => c.text.slice(0, 40)));
    await t.tell('/chan'); const rep2 = t.toAdmin().filter(c => /^📢 @Royalbilliard8/.test(c.text)).pop();
    ok(rep2 && /Oxirgi post: \d\d-\d\d \d\d:\d\d \(Toshkent\)/.test(rep2.text) && !/Oxirgi xato/.test(rep2.text), '/chan shows the last post and no error any more', rep2 && rep2.text);
  });
  // C: Telegram refuses
  const C = { fixed: 'norights' };
  await scenario('C', C, async t => {
    ok(await t.until(() => t.toAdmin().some(c => /^📢 Kanalga post/.test(c.text)), 8000), 'C: a refusal of Telegram tells the owner at once', t.toAdmin().map(c => c.text));
    const a = t.toAdmin().find(c => /^📢 Kanalga post/.test(c.text));
    ok(a && /chat not found/.test(a.text) && /administrator qiling/.test(a.text), 'C: the text asks for the administrator right', a && a.text);
    const n = t.calls.filter(c => c.chan).length; await sleep(500);
    ok(t.calls.filter(c => c.chan).length - n <= 1, 'C: a refusal is not hammered by the quick retries', [n, t.calls.filter(c => c.chan).length]);
    C.fixed = '';
    ok(await t.until(() => t.posts().length >= 1, 8000), 'C: the post goes out when the right is there', t.calls.map(c => c.res));
    ok(await t.until(() => t.toAdmin().some(c => /^✅/.test(c.text)), 4000), 'C: the owner is told that it passed', t.toAdmin().map(c => c.text.slice(0, 40)));
  });
  // D: too many requests
  await scenario('D', { first429: true }, async t => {
    ok(await t.until(() => t.posts().length >= 1, 12000), 'D: after "too many requests" the request goes out again', t.calls.map(c => c.res));
    const first = t.calls.find(c => c.chan && c.res === '429'), ok1 = t.calls.find(c => c.chan && c.res === 'ok');
    ok(first && ok1 && t.calls.indexOf(ok1) > t.calls.indexOf(first), 'D: the 429 came first, the post after it', t.calls.map(c => c.res));
    ok(t.toAdmin().filter(c => /^📢 Kanalga post/.test(c.text)).length === 0, 'D: no message to the owner', t.toAdmin().map(c => c.text));
  });
  // E: Telegram 502
  await scenario('E', { first502: true }, async t => {
    ok(await t.until(() => t.posts().length >= 1, 12000), 'E: after a 502 the slot is tried again and the post goes out', t.calls.map(c => c.res));
    ok(t.toAdmin().filter(c => /^📢 Kanalga post/.test(c.text)).length === 0, 'E: a 502 sends the owner no message', t.toAdmin().map(c => c.text));
  });
  console.log(`channel errors: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
