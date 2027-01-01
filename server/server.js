"use strict";
/*
 * Royal Billiard 8 — backend
 *  - guest accounts (id + secret token), profile sync
 *  - unique player ID / invite code, referral bonuses, friends (requests with accept / decline), direct messages between friends, daily gifts
 *  - Telegram bot messages (friend requests, chat, play invitations) for Mini App players who are away from the game (see tgPush)
 *  - global leaderboard
 *  - online 1v1 matchmaking over WebSocket (shots are relayed between the two players)
 *  - real-money purchases through Stripe Checkout (enabled when STRIPE_SECRET_KEY is set)
 *
 * Storage: Postgres when DATABASE_URL is set (e.g. a free Neon database), otherwise a JSON file.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const {WebSocketServer} = require("ws");
const createStore = require("./storage");
const HO = require("./handover");   // a deploy: the old and the new copy of this server run side by side for a minute
const PLAY = require("./play");   // Google Play Billing: checks the Android app's purchase tokens with the Google Play Developer API (see play.js)

const PORT = +process.env.PORT || 8080;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const APP_URL = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/$/, "");
const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || "";
const ADMIN_KEY = process.env.ADMIN_KEY || "";
const STRIPE_WHSEC = process.env.STRIPE_WEBHOOK_SECRET || "";
// Paddle (merchant of record: takes the card payment, handles tax, pays the seller out). Sandbox keys are used only when no live key is set, or when PADDLE_ENV=sandbox.
const PADDLE_SANDBOX = process.env.PADDLE_ENV === "sandbox" || (!process.env.PADDLE_API_KEY && !!process.env.PADDLE_API_KEY_SANDBOX);
const PADDLE_KEY = (PADDLE_SANDBOX ? process.env.PADDLE_API_KEY_SANDBOX : process.env.PADDLE_API_KEY) || "";
const PADDLE_WHSEC = (PADDLE_SANDBOX ? process.env.PADDLE_WEBHOOK_SECRET_SANDBOX : process.env.PADDLE_WEBHOOK_SECRET) || "";
const PADDLE_TOKEN = (PADDLE_SANDBOX ? process.env.PADDLE_CLIENT_TOKEN_SANDBOX : process.env.PADDLE_CLIENT_TOKEN) || "";
const PADDLE_API = PADDLE_SANDBOX ? "https://sandbox-api.paddle.com" : "https://api.paddle.com";
const PAYMENTS = !!(PADDLE_KEY && PADDLE_TOKEN) || !!STRIPE_KEY;
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "", FB_APP_ID = process.env.FACEBOOK_APP_ID || "", FB_APP_SECRET = process.env.FACEBOOK_APP_SECRET || "";
const GOOGLE_INFO_URL = process.env.GOOGLE_TOKENINFO_URL || "https://oauth2.googleapis.com/tokeninfo", FB_GRAPH_URL = (process.env.FB_GRAPH_URL || "https://graph.facebook.com").replace(/\/$/, "");   // (the tests point these at fake servers)
const envKey = name => {   // a secret key from the environment; when the whole URL it sits in (...?key=KEY&userid=[userId]) was pasted instead of the key alone, its key= part is used
  const v = (process.env[name] || "").trim();
  if (/^https?:\/\//i.test(v)) { try { const k = new URL(v).searchParams.get("key"); if (k) { console.log(`${name} holds a whole URL: using its key= part (put only the key there)`); return k; } } catch (e) {} }
  return v;
};
const AD_KEY = envKey("ADSGRAM_REWARD_KEY"), adCred = new Map();   // Adsgram server-to-server reward ping: Telegram id -> {n, t} credits the player may claim once each (the page cannot fake a watched ad)
const TG_CHANNEL = /^https:\/\/t\.me\/[A-Za-z0-9_]{4,}$/.test((process.env.TELEGRAM_CHANNEL_LINK || "").trim()) ? process.env.TELEGRAM_CHANNEL_LINK.trim() : "https://t.me/Royalbilliard8";   // the game's public channel: a second button under the bot's welcome message
const CHAN_BTN = {uz: "📢 Rasmiy kanal", ru: "📢 Канал", en: "📢 Channel", tr: "📢 Kanal", es: "📢 Canal", pt: "📢 Canal", fr: "📢 Chaîne", de: "📢 Kanal", id: "📢 Kanal", ar: "📢 القناة", hi: "📢 चैनल", ko: "📢 채널", ja: "📢 チャンネル", zh: "📢 频道"};
const TG_BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || "").trim(), TG_APP_LINK = process.env.TELEGRAM_APP_LINK || "";   // Telegram Mini App: the bot token verifies the players, the public app link (https://t.me/<bot>/<app>) is used for lobby invites
const STARS_PER_USD = +process.env.STARS_PER_USD || 55;   // Telegram Stars: what 1 USD of the game's card price costs in Stars (the same number goes to the page, so both show and charge the same)
const TG_HOOK_SECRET = crypto.createHash("sha256").update("b8hook:" + TG_BOT_TOKEN).digest("hex").slice(0, 40);   // Telegram sends it back in X-Telegram-Bot-Api-Secret-Token: only Telegram can post to /api/tg/webhook
const starsFor = sku => Math.max(1, Math.round(sku.usd * STARS_PER_USD));
// Telegram Payments with a card provider (GlobalPay, ...): OFF until TG_PAY_TOKEN (the provider token BotFather shows under Payments) is set in Render. Meant for the provider's TEST token first (no real money).
const TG_PAY_TOKEN = process.env.TG_PAY_TOKEN || "", TG_PAY_CUR = (process.env.TG_PAY_CURRENCY || "UZS").toUpperCase(), PAY_PER_USD = +process.env.TG_PAY_PER_USD || 12700;
const payFor = sku => Math.round(sku.usd * PAY_PER_USD / 100) * 100 * 100;   // Telegram wants the smallest unit (tiyin for UZS): the price rounded to whole 100 so'm, times 100
// Card-to-card payments (no payment provider): the player sends the exact amount to P2P_CARD (one card or several). "auto": the owner's phone forwards the bank SMS to POST /api/p2p/notify (needs P2P_NOTIFY_KEY) and the order is matched by its unique amount;
// "atm": the player pays at an ATM / in the bank app and sends the receipt photo, it goes to ADMIN_TG_ID (a Telegram user id) with Confirm / Reject buttons. Both are OFF until P2P_CARD (and the key / admin id) are set in Render.
const P2P_HOLDER = (process.env.P2P_HOLDER || "").slice(0, 40), P2P_KEY = envKey("P2P_NOTIFY_KEY"), ADMIN_TG = String(process.env.ADMIN_TG_ID || "").replace(/\D/g, "");
const cardKind = n => { const d = n.replace(/\s/g, ""); return /^8600/.test(d) ? "Uzcard" : /^9860/.test(d) ? "Humo" : /^4/.test(d) ? "Visa" : /^(5[1-5]|2[2-7])/.test(d) ? "Mastercard" : ""; };
// P2P_CARD: one card, or several separated by comma / semicolon / new line ("9860 1606 4515 2044, 4111 1111 1111 1111"); "number|holder" gives a card its own holder name (else P2P_HOLDER); "number|holder|uz", "|world" or "|all" says who sees it:
// by default Uzbekistan players (and players with no country) see Humo / Uzcard, players of every other country see Visa / Mastercard. A "world" card works with the receipt (ATM) flow only: money from abroad never arrives as one exact so'm amount.
const P2P_CARDS = (process.env.P2P_CARD || "").split(/[,;\n]/).map(x => { const [n, h, au] = x.split("|"); const number = String(n || "").replace(/[^\d ]/g, "").replace(/\s+/g, " ").trim(), label = cardKind(number), a = String(au || "").trim().toLowerCase(); return {number, holder: String(h || P2P_HOLDER).trim().slice(0, 40), label, aud: /^(uz|world|all)$/.test(a) ? a : label === "Visa" || label === "Mastercard" ? "world" : "uz"}; }).filter(c => c.number.replace(/\s/g, "").length >= 13 && c.number.replace(/\s/g, "").length <= 19).slice(0, 4);
const P2P_ADMIN = !!(TG_BOT_TOKEN && ADMIN_TG);
const p2pUz = u => { const c = String(u && u.country || "").toUpperCase(); return c ? c === "UZ" : (!u || !u.lang || u.lang === "uz" || u.lang === "ru"); };   // Uzbekistan; a country we do not know counts as Uzbekistan only for an Uzbek / Russian interface (the same rule as isUzPlayer in the page)
const p2pCards = (uz, mode) => P2P_CARDS.filter(c => c.aud === "all" || c.aud === (uz ? "uz" : "world")).filter(c => mode === "atm" || c.aud !== "world");
const p2pModes = uz => ({auto: !!(P2P_KEY && p2pCards(uz, "auto").length), atm: !!(P2P_ADMIN && p2pCards(uz, "atm").length)});
const P2P_ASK_GAP = process.env.P2P_ASK_GAP_MS !== undefined ? +process.env.P2P_ASK_GAP_MS : 3000;   // ms between two admin messages for one order (a double tap); 0 in tests
const p2pBase = sku => Math.max(1000, Math.round(sku.usd * PAY_PER_USD / 100) * 100);   // so'm, rounded to whole 100
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const ROOT = path.join(__dirname, "..");
const BUILD = (process.env.RENDER_GIT_COMMIT || "").slice(0, 7) || "local";   // the deployed commit (Render sets it); shown in /api/health and in the game's Settings so anyone can see which version is running
const zlib = require("zlib"), GZ = new Map();   // path -> {etag, buf}: the compressed copy of a static file (made in the background the first time, served from memory afterwards)
function gzipFor(p, etag) {
  const c = GZ.get(p);
  if (c && c.etag === etag) return c.buf || null;
  if (!c || c.etag !== etag) { GZ.set(p, {etag, buf: null}); fs.readFile(p, (e, data) => { if (e) return GZ.delete(p); zlib.gzip(data, {level: 6}, (e2, buf) => { if (!e2 && GZ.get(p) && GZ.get(p).etag === etag) GZ.set(p, {etag, buf}); }); }); }
  return null;   // not ready yet: this request gets the plain file
}
const STATIC = {"/": "index.html", "/index.html": "index.html", "/manifest.webmanifest": "manifest.webmanifest", "/icon.svg": "icon.svg", "/icon-192.png": "icon-192.png", "/icon-512.png": "icon-512.png", "/icon-1024.png": "icon-1024.png", "/apple-touch-icon.png": "apple-touch-icon.png", "/favicon-48.png": "favicon-48.png", "/sw.js": "sw.js", "/assets.json": "assets.json", "/wizard-chess/": "wizard-chess/index.html", "/wizard-chess/index.html": "wizard-chess/index.html", "/wizard-chess/three.min.js": "wizard-chess/three.min.js", "/wizard-chess/ok.json": "wizard-chess/ok.json"};   // (the 3D Wizard Chess: the Board games row opens it in a frame)
for (const f of (() => { try { return fs.readdirSync(path.join(__dirname, "..", "wizard-chess", "fonts")); } catch (e) { return []; } })()) if (/^[\w.-]+\.(woff2|css|txt)$/.test(f)) STATIC["/wizard-chess/fonts/" + f] = "wizard-chess/fonts/" + f;   // (its fonts, served with it: no Google Fonts request; tools/wizard_portal.py)
const MIME = {".html": "text/html; charset=utf-8", ".webmanifest": "application/manifest+json", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".js": "text/javascript", ".webp": "image/webp", ".jpg": "image/jpeg", ".gif": "image/gif", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".mp4": "video/mp4", ".glb": "model/gltf-binary", ".woff2": "font/woff2", ".css": "text/css; charset=utf-8", ".txt": "text/plain; charset=utf-8"};
// The light build (./web, made by tools/build_web.py): a 4 MB page and the pictures / sounds as files. A visitor downloads the page, the pictures only when a screen shows them, and keeps them
// (their names are hashes, so a file never changes: cached for a year); after an update only the changed page is downloaded again. A build older than index.html is ignored (the single-file page is served).
const WEB = path.join(ROOT, "web"), WEBFILE = /^\/(img|a|hd)\/[A-Za-z0-9._-]+$/;
let WEB_OK = false, WEB_ETAG = "";
try {
  const h = crypto.createHash("sha1").update(fs.readFileSync(path.join(ROOT, "index.html"))).digest("hex");
  WEB_OK = fs.readFileSync(path.join(WEB, ".src"), "utf8").trim() === h && fs.existsSync(path.join(WEB, "index.html"));
  if (WEB_OK) WEB_ETAG = `W/"${crypto.createHash("sha1").update(fs.readFileSync(path.join(WEB, "index.html"))).digest("hex").slice(0, 16)}"`;
} catch (e) {}
console.log(WEB_OK ? "web build: serving ./web (light page, cached pictures)" : "web build: missing or stale, serving the single-file page");
if (!WEB_OK) console.error("WARNING: ./web is missing or older than index.html: the site serves the single-file page, whose HTML still has the Uzbek labels. Rebuild: SAME_ORIGIN=1 INLINE_UNDER=6000 NO_ZIP=1 python3 tools/build_web.py web");
function sendFile(req, res, p, head) {   // a file with Range support (the little video needs it)
  const st = fs.statSync(p), r = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ""));
  if (r && (r[1] || r[2])) {
    const a = r[1] === "" ? Math.max(0, st.size - +r[2]) : +r[1], b = r[1] === "" || r[2] === "" ? st.size - 1 : Math.min(+r[2], st.size - 1);
    if (a > b || a >= st.size) { res.writeHead(416, {"Content-Range": `bytes */${st.size}`}); return res.end(); }
    res.writeHead(206, {...head, "Content-Range": `bytes ${a}-${b}/${st.size}`, "Content-Length": b - a + 1, "Accept-Ranges": "bytes"});
    return fs.createReadStream(p, {start: a, end: b}).pipe(res);
  }
  res.writeHead(200, {...head, "Content-Length": st.size, "Accept-Ranges": "bytes"});
  fs.createReadStream(p).pipe(res);
}


// ---------------------------------------------------------------- legal pages (required by Google / Facebook sign-in and by the stores)
const CONTACT_EMAIL = process.env.CONTACT_EMAIL || "";
function legalPage(res, which) {
  const contact = CONTACT_EMAIL ? `<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>` : "the developer through the game (Settings)";
  const css = `body{font:16px/1.55 system-ui,sans-serif;max-width:760px;margin:0 auto;padding:18px;color:#1b2236;background:#fff}h1{font-size:26px}h2{font-size:19px;margin-top:26px}a{color:#1553b3}.u{color:#555;font-size:14px}`;
  const privacy = `<h1>Privacy Policy — Royal Billiard 8</h1><p class="u">Last updated: December 2026</p>
<p>Royal Billiard 8 ("the game") is an online pool game. This page explains what information the game uses and why. By playing you agree to it.</p>
<h2>What we collect</h2><ul>
<li><b>Account:</b> a random player ID and secret token created on your device. If you sign in with Google, Facebook or Telegram, we receive the provider's user ID, your first name and, for Google and Telegram, the link to your profile picture. The picture is shown to other players as your avatar only if you choose it (Avatars: My photo); you can go back to any game avatar, or remove the photo, at any time. We never receive your password.</li>
<li><b>Profile and progress:</b> the name and avatar you choose, country, level, coins, items, friends, club, match results and leaderboard scores.</li>
<li><b>Messages:</b> chat phrases and messages you send during matches or while spectating are relayed to the other people in that match. We do not keep a permanent chat history; the most recent spectator messages stay in memory only while the match is live.</li>
<li><b>Voice chat:</b> audio goes directly between players (WebRTC). If a direct connection is not possible it is relayed through a third-party TURN relay service. We do not record or store audio. The microphone is off until you switch it on, and you can switch it, or all incoming voices, off at any time. In the Y8 version voice chat is for players aged 16 and over (the game asks once and keeps the answer only on your device), and you can mute, block or report a single player: press the speaker button. We store whom you blocked, until you unblock them or delete your account, and for 90 days who reported whom, when and for what reason, to stop abuse; players whom several others report lose voice chat for a time.</li>
<li><b>Payments:</b> if purchases are enabled they are processed by our payment provider (Stripe or Paddle). We never see or store your card number; we only keep a record of what you bought.</li>
<li><b>On your device:</b> the game stores settings and a copy of your progress in your browser's local storage.</li></ul>
<h2>How we use it</h2><p>To run the game: log you in, save progress, show leaderboards, friends, clubs and live matches, match you with opponents, deliver purchases, and prevent cheating and abuse.</p>
<h2>What other players see</h2><p>Your name, avatar (your Google / Telegram profile picture, if you chose it), country, level and club are visible to other players, in leaderboards and in the live-matches list. You can limit who can add you as a friend and whether your online status is shown in Settings.</p>
<h2>Services we use</h2><p>Hosting (Render), database (Neon), payments (Stripe), voice relay (Cloudflare, Metered), and sign-in (Google, Facebook, Telegram). They process data only to provide their service to us. Hosting providers may keep standard technical server logs. We do not sell your data.</p>
<h2>Ads</h2><p>The Android app (and the Telegram / portal versions, through their own ad networks) shows short video ads (optional "watch a video for a reward" buttons, now and then a short ad between games, and an ad when the app is opened), served by Google AdMob and its partner network Unity Ads. To show and measure ads, Google, Unity and Google's other ad partners process your device's advertising ID, IP address, approximate location and basic device and ad-interaction data under their own privacy policies. Where the law asks for it, the app first shows a consent screen. Where such a choice is required (Europe, some US states), you can change it at any time in the Android app: Settings → Ad privacy choices. You can reset or turn off personalised ads in your phone's settings (Google → Ads). Paid items such as "Ad-Free Forever" (where sold) switch the ads off.</p>
<h2>Keeping and deleting data</h2><p>We keep your account while it is in use. To ask for your data to be deleted, contact ${contact}; we will delete your account and progress.</p>
<h2>Children</h2><p>The game is not directed to children under 13 and we do not knowingly collect their data.</p>
<h2>Changes</h2><p>We may update this page; the date above shows the latest version.</p>
<h2>Contact</h2><p>${contact}</p>
<hr><p class="u"><b>Maxfiylik siyosati (qisqacha, o'zbekcha):</b> o'yin sizning ismingiz, avatar, davlat, daraja va o'yin natijalaringizni saqlaydi; Google/Facebook/Telegram orqali kirsangiz foydalanuvchi ID, ismingiz va (Google, Telegram) profil rasmingiz havolasini oladi, parolni emas; rasm faqat o'zingiz tanlasangiz avatar sifatida ko'rinadi va uni istagan paytda o'chirish mumkin. Karta ma'lumotlari bizda saqlanmaydi (Stripe orqali). Ovozli chat yozib olinmaydi. Ma'lumotlarni o'chirish uchun biz bilan bog'laning. Ma'lumotlaringiz sotilmaydi.</p>`;
  const terms = `<h1>Terms of Service — Royal Billiard 8</h1><p class="u">Last updated: October 2026</p>
<p>By playing Royal Billiard 8 you agree to these terms.</p>
<h2>Fair play</h2><p>Do not cheat, use bots or exploits, harass other players or post offensive names, avatars or messages. We may mute, suspend or delete accounts that break these rules.</p>
<h2>Virtual items</h2><p>Coins, diamonds, cues, tables, gifts and other items are virtual, have no real-world monetary value and cannot be exchanged for money. Refunds are described in the <a href="/refund">Refund Policy</a>. Winnings and rewards in the game are virtual items only; nothing in the game can be cashed out.</p>
<h2>Your account</h2><p>You are responsible for keeping your account key safe. We may change or remove features, prices and rewards.</p>
<h2>No warranty</h2><p>The game is provided "as is" without warranties. To the extent allowed by law we are not liable for losses caused by using the game or by downtime.</p>
<h2>Privacy and contact</h2><p>See the <a href="/privacy">Privacy Policy</a> and the <a href="/refund">Refund Policy</a>. Contact: ${contact}.</p>
<hr><p class="u"><b>Shartlar (qisqacha):</b> aldamang, boshqalarni haqorat qilmang. O'yindagi tanga va buyumlar haqiqiy pul qiymatiga ega emas. O'yin "borligicha" taqdim etiladi.</p>`;
  const refund = `<h1>Refund Policy — Royal Billiard 8</h1><p class="u">Last updated: January 2027</p>
<p>Royal Billiard 8 sells digital items (coins, diamonds, cues, avatars, frames, tables and similar). They are delivered to your account immediately after payment.</p>
<h2>Refunds</h2><ul>
<li>If you were charged but the item did not arrive, or you were charged twice, contact us and we will deliver the item or refund the payment.</li>
<li>You may ask for a refund within 14 days of the purchase if the purchased item has not been used or spent. Items that have already been used or spent are not refundable, except where the law of your country says otherwise.</li>
<li>Refunds go back to the original payment method through our payment provider. It can take several business days to appear.</li>
<li>When a payment is refunded, what it gave (diamonds, table coins, the ad-free pass, VIP points) is taken back. If it has already been spent, the missing part is taken from your next purchase.</li></ul>
<h2>How to ask</h2><p>Write to ${contact} with your player ID (Settings), the date of the purchase and what you bought.</p>
<h2>Virtual items</h2><p>Virtual items have no real-world monetary value and cannot be exchanged for money. See the <a href="/terms">Terms of Service</a>.</p>`;
  const del = `<h1>Delete your data — Royal Billiard 8</h1><p class="u">Last updated: October 2026</p>
<p>You can ask us to delete your Royal Billiard 8 account and everything linked to it (player ID, profile, progress, friends, club membership, leaderboard entries and the Google / Facebook sign-in link).</p>
<h2>Delete it yourself, in the game</h2><p>Open the game &rarr; <b>Settings</b> &rarr; <b>Delete my account</b> &rarr; confirm. The account and everything linked to it is deleted at once.</p>
<h2>Or ask us</h2><ol><li>Write to ${contact} from any address.</li><li>Include your <b>player ID</b> (Settings in the game) or the name you play under, and say "delete my data".</li><li>We delete the account within 30 days and confirm by reply.</li></ol>
<h2>Facebook / Google</h2><p>You can also remove the game from your Facebook (Settings &rarr; Business Integrations) or Google (Security &rarr; Third-party access) account at any time; after that, ask us to delete the game account using the steps above.</p>
<h2>What we keep</h2><p>Purchase records may be kept for the time the law requires (tax and accounting); they are not linked to your profile after deletion. Paddle, our payment provider, keeps its own payment records under its own policy.</p>`;
  const body = which === "/terms" ? terms : which === "/refund" ? refund : which === "/data-deletion" ? del : privacy;
  res.writeHead(200, {"Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=3600"});
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${which === "/terms" ? "Terms of Service" : which === "/refund" ? "Refund Policy" : which === "/data-deletion" ? "Delete your data" : "Privacy Policy"} — Royal Billiard 8</title><style>${css}</style></head><body>${body}<p class="u"><a href="/">← Royal Billiard 8</a></p></body></html>`);
}

// ---------------------------------------------------------------- catalog (server is the source of truth for prices)
const SKUS = {
  coins_20k:   {coins: 20000,   vip: 130,   usd: 1.99,  name: "20 000 Coins"},
  coins_52k:   {coins: 52000,   vip: 364,   usd: 4.99,  name: "52 000 Coins"},
  coins_112k:  {coins: 112000,  vip: 832,   usd: 9.99,  name: "112 000 Coins"},
  coins_256k:  {coins: 256000,  vip: 1920,  usd: 19.99, name: "256 000 Coins"},
  coins_800k:  {coins: 800000,  vip: 5590,  usd: 49.99, name: "800 000 Coins"},
  coins_2m:    {coins: 2000000, vip: 13000, usd: 99.99, name: "2 000 000 Coins"},
  // 💵 cash: premium money ($1 = 20 cash), hard to earn for free (a few at a time), also sold in packs
  cash_15:     {cash: 20,       vip: 130,   usd: 1.99,  name: "20 Cash"},
  cash_50:     {cash: 50,       vip: 364,   usd: 4.99,  name: "50 Cash"},
  cash_110:    {cash: 110,      vip: 832,   usd: 9.99,  name: "110 Cash"},
  cash_256:    {cash: 250,      vip: 1920,  usd: 19.99, name: "250 Cash"},
  cash_800:    {cash: 800,      vip: 5590,  usd: 49.99, name: "800 Cash"},
  cash_2000:   {cash: 2000,     vip: 13000, usd: 99.99, name: "2 000 Cash"},
  // 💎 diamonds: premium money for premium / horror / country cues, premium tables and avatars, 50 per $1, flat prices (FLAT_USD: no card surcharge), no bonus. They are never given for free - a purchase is the only way to get them.
  gems_100:    {gems: 100,      vip: 130,   usd: 1.99,  name: "100 Diamonds"},
  gems_250:    {gems: 250,      vip: 364,   usd: 4.99,  name: "250 Diamonds"},
  gems_500:    {gems: 500,      vip: 832,   usd: 9.99,  name: "500 Diamonds"},
  gems_1000:   {gems: 1000,     vip: 1924,  usd: 19.99, name: "1 000 Diamonds"},
  gems_2500:   {gems: 2500,     vip: 5590,  usd: 49.99, name: "2 500 Diamonds"},
  gems_5000:   {gems: 5000,     vip: 13000, usd: 99.99, name: "5 000 Diamonds"},
  // 🎲 table coins: the stake coin of the board games (shashka, Magic Chess, Mafia). Virtual: never paid out, never sent to another player. $1 = 2000, flat prices; a player can buy at most $5 (10 000 coins) in 24 hours (tcBuyLeft)
  tc_2k:       {tc: 2000,       vip: 65,    usd: 1,     name: "2 000 Table Coins"},
  tc_4k:       {tc: 4000,       vip: 130,   usd: 2,     name: "4 000 Table Coins"},
  tc_10k:      {tc: 10000,      vip: 325,   usd: 5,     name: "10 000 Table Coins"},
  elite_30:    {items: {elite: 30}, vip: 650, usd: 9.99, name: "Go Elite (30 days)"},
  adfree:      {items: {adfree: 1}, vip: 325, usd: 4.99, play: 5.99, name: "Ad-Free Forever", once: true},   // play: its price in Play Console (what a Google Play purchase of it is booked at)
  loop_gold_1: {items: {goldShots: 6}, vip: 324, usd: 4.99, name: "Next-Level Loop gold 1"},
  loop_gold_2: {items: {goldShots: 10}, vip: 649, usd: 9.99, name: "Next-Level Loop gold 2"},
  loop_gold_3: {items: {goldShots: 15}, vip: 974, usd: 14.99, name: "Next-Level Loop gold 3"},
  loop_scr_1: {items: {scratchTries: 5}, vip: 324, usd: 4.99, name: "Next-Level Loop scr 1"},
  loop_scr_2: {items: {scratchTries: 12}, vip: 649, usd: 9.99, name: "Next-Level Loop scr 2"},
  loop_scr_3: {items: {scratchTries: 20}, vip: 974, usd: 14.99, name: "Next-Level Loop scr 3"},
  loop_cash_1: {cash: 100, vip: 324, usd: 4.99, name: "Next-Level Loop cash 1"},
  loop_cash_2: {cash: 240, vip: 649, usd: 9.99, name: "Next-Level Loop cash 2"},
  loop_cash_3: {cash: 360, vip: 974, usd: 14.99, name: "Next-Level Loop cash 3"},
  loop_coin_1: {coins: 60000, vip: 324, usd: 4.99, name: "Next-Level Loop coin 1"},
  loop_coin_2: {coins: 140000, vip: 649, usd: 9.99, name: "Next-Level Loop coin 2"},
  loop_coin_3: {coins: 300000, vip: 974, usd: 14.99, name: "Next-Level Loop coin 3"},
  loop_box_1: {items: {rbox: 4}, vip: 324, usd: 4.99, name: "Next-Level Loop box 1"},
  loop_box_2: {items: {rbox: 8}, vip: 649, usd: 9.99, name: "Next-Level Loop box 2"},
  loop_box_3: {items: {rbox: 20}, vip: 974, usd: 14.99, name: "Next-Level Loop box 3"},
  starter:     {cash: 50, coins: 100000, gems: 70, vip: 200, usd: 2.99, name: "Starter Pack", once: true},
  try_lucky:   {items: {luckyTries: 1},   vip: 60,  usd: 0.99, name: "Lucky Shot +1"},
  try_wheel:   {items: {wheelTries: 1},   vip: 60,  usd: 0.99, name: "Spin & Win +1"},
  try_scratch: {items: {scratchTries: 1}, vip: 60,  usd: 0.99, name: "Scratch & Win +1"},
  golden_3:    {items: {goldShots: 3},    vip: 130, usd: 1.99, name: "Golden Shot x3"},
  sbox_1:      {items: {sboxes: 1},       vip: 130, usd: 1.99, name: "Surprise Box"},
  sbox_5:      {items: {sboxes: 5},       vip: 260, usd: 3.99, name: "Surprise Box x5"},
  // VIP bundles: exclusive cues that are never sold in the cue shop
  sport_1:     {coins: 27000,  cash: 15,   vip: 332,  items: {cues: ["vip_under"], sboxes: 2},    usd: 3.99,  name: "Sports Madness: Underdog"},
  sport_2:     {coins: 52000,  cash: 20,   vip: 582,  items: {cues: ["vip_champ"], sboxes: 2},    usd: 6.99,  name: "Sports Madness: Champion"},
  sport_3:     {coins: 138000,  cash: 110,  vip: 2708, items: {cues: ["vip_mvp"], sboxes: 4},      usd: 24.99, name: "Sports Madness: M.V.P."},
  atom_1:      {coins: 25000,  cash: 25,  vip: 400,  items: {cues: ["vip_geiger"], goldShots: 4},  usd: 4.99,  name: "Atomic Blast: Geiger"},
  atom_2:      {coins: 50000,  cash: 50,  vip: 832,  items: {cues: ["vip_kaboom"], goldShots: 9},  usd: 9.99,  name: "Atomic Blast: Kaboom"},
  atom_3:      {coins: 200000, cash: 200, vip: 5000, items: {cues: ["vip_nemesis"], goldShots: 36}, usd: 39.99, name: "Atomic Blast: Nuclear Nemesis"},
  zod_0:      {coins: 62000,  cash: 185, vip: 2708, items: {cues: ["vip_z0"], avs: [200], sboxes: 5}, usd: 24.99, name: "Zodiac: Aries"},
  zod_1:      {coins: 62000,  cash: 185, vip: 2708, items: {cues: ["vip_z1"], avs: [201], sboxes: 5}, usd: 24.99, name: "Zodiac: Taurus"},
  zod_2:      {coins: 62000,  cash: 185, vip: 2708, items: {cues: ["vip_z2"], avs: [202], sboxes: 5}, usd: 24.99, name: "Zodiac: Gemini"},
  zod_3:      {coins: 62000,  cash: 185, vip: 2708, items: {cues: ["vip_z3"], avs: [203], sboxes: 5}, usd: 24.99, name: "Zodiac: Cancer"},
  zod_4:      {coins: 62000,  cash: 185, vip: 2708, items: {cues: ["vip_z4"], avs: [204], sboxes: 5}, usd: 24.99, name: "Zodiac: Leo"},
  zod_5:      {coins: 62000,  cash: 185, vip: 2708, items: {cues: ["vip_z5"], avs: [205], sboxes: 5}, usd: 24.99, name: "Zodiac: Virgo"},
  zod_6:      {coins: 62000,  cash: 185, vip: 2708, items: {cues: ["vip_z6"], avs: [206], sboxes: 5}, usd: 24.99, name: "Zodiac: Libra"},
  zod_7:      {coins: 62000,  cash: 185, vip: 2708, items: {cues: ["vip_z7"], avs: [207], sboxes: 5}, usd: 24.99, name: "Zodiac: Scorpio"},
  zod_8:      {coins: 62000,  cash: 185, vip: 2708, items: {cues: ["vip_z8"], avs: [208], sboxes: 5}, usd: 24.99, name: "Zodiac: Sagittarius"},
  zod_9:      {coins: 62000,  cash: 185, vip: 2708, items: {cues: ["vip_z9"], avs: [209], sboxes: 5}, usd: 24.99, name: "Zodiac: Capricorn"},
  zod_10:     {coins: 62000,  cash: 185, vip: 2708, items: {cues: ["vip_z10"], avs: [210], sboxes: 5}, usd: 24.99, name: "Zodiac: Aquarius"},
  zod_11:     {coins: 62000,  cash: 185, vip: 2708, items: {cues: ["vip_z11"], avs: [211], sboxes: 5}, usd: 24.99, name: "Zodiac: Pisces"},
};
// Orders for the OLD gem packs (gems_290 ...) made before the diamond change can still be paid: they are delivered as 💎 diamonds at their old dollar value (an old gem $0.005 = 0.25 💎);
// they are not in the shop any more (legacy) and nobody can start a new one. (💵 cash packs are sold again: see the list above.)
for (const [k, v] of Object.entries({
  gems_290: {gems: 290, vip: 130, usd: 1.99}, gems_780: {gems: 780, vip: 364, usd: 4.99}, gems_1650: {gems: 1650, vip: 832, usd: 9.99}, gems_3500: {gems: 3500, vip: 1924, usd: 19.99}, gems_9200: {gems: 9200, vip: 5590, usd: 49.99}, gems_20000: {gems: 20000, vip: 13000, usd: 99.99},
})) SKUS[k] = {...v, legacy: true, name: "Earlier order " + k};
const TABLE_NAMES = {"l_brz": "Bronze", "l_slv": "Silver", "l_gld": "Gold", "l_rgd": "Rose Gold", "l_plt": "Platinum", "l_sap": "Sapphire", "l_emr": "Emerald", "l_rby": "Ruby", "l_ame": "Amethyst", "l_dia": "Brilliant", "l_bdi": "Black Diamond", "l_opl": "Rainbow Opal", "e_sak": "Sakura Garden", "e_ros": "Rose", "e_lol": "Tulip", "e_lot": "Lotus", "e_pax": "Cotton (Rishtan)", "e_orx": "Orchid", "e_kun": "Sunflower", "e_atl": "Atlas Silk", "e_smq": "Samarkand", "e_mal": "Malachite", "e_laz": "Lapis Lazuli", "e_prl": "Pearl", "e_muz": "Ice Crystal", "e_drg": "Dragon Scale", "e_olv": "Fire", "e_kos": "Cosmos", "e_qah": "Amber", "e_tov": "Peacock"};
// Premium table frames (real-money option; the same tables can also be bought in-game with 💎 diamonds)
// VIP horror collection (sold only in the VIP window, rotated weekly in the client): 64 cues, 24 of them with a matching table, every one with a scary avatar frame
const HOR_NAMES = ["Vampire", "Zombie", "Skeleton", "Ghost", "Witch", "Werewolf", "Mummy", "Frankenstein", "Black Cat", "Graveyard", "Devil", "Raven", "Blood Moon", "Devil's Eye", "Wild Spirit", "Skull", "Scream", "Dark Forest", "Queen of Darkness", "Nightmare", "Gargoyle", "Storm Ghost", "Night Hunter", "Curse", "Ashes", "Venom", "Executioner", "Necromancer", "Serpent", "Spider", "Beast", "Fog",
  "Dracula", "Coffin", "Ghoul", "Pumpkin King", "Banshee", "Candle Spirit", "Black Knight", "Head Hunter", "Zombie Hand", "Bloodthirst", "Rotten", "Bone King", "Shadow Hunter", "Witch Cauldron", "Genie", "Alvasti", "Poison Potion", "Wolf King", "Bat King", "Witch Hat", "Angel of Death", "Blood Fangs", "Mountain Ghost", "Ship Ghost", "Deep Horror", "Lantern Spirit", "Black Bonfire", "Executioner Axe", "Mystery Mask", "The Noose", "Weeping Spirit", "Last Nightmare"];
const HOR_USD = [9.99, 12.99, 14.99, 19.99, 24.99, 29.99, 39.99, 49.99], HOR_TABLES = {has: () => true};
HOR_NAMES.forEach((nm, i) => { const usd = HOR_USD[i % 8], items = {cues: ["vh_" + i], pframes: ["vf_" + i], goldShots: 2 + (i % 4), sboxes: 1 + (i % 3)}; if (HOR_TABLES.has(i)) items.tables = ["vt_" + i];
  SKUS["hor_" + i] = {coins: Math.round(usd * 2000), cash: Math.round(usd * 2), vip: Math.round(usd * 66), items, usd, name: "VIP Horror: " + nm}; });
// the 18 sport / atom / zodiac VIP cues also come with their own table (vs_N) and avatar frame (vz_N)
["sport_1", "sport_2", "sport_3", "atom_1", "atom_2", "atom_3", ...Array.from({length: 12}, (_, i) => "zod_" + i)].forEach((k, n) => { const it = SKUS[k].items; it.tables = ["vs_" + n]; it.pframes = ["vz_" + n]; if (!it.goldShots) it.goldShots = 3 + (n % 4); });
const TABLE_SKUS = {l_brz: 4.99, l_slv: 6.99, l_gld: 9.99, l_rgd: 11.99, l_plt: 14.99, l_sap: 17.99, l_emr: 19.99, l_rby: 21.99, l_ame: 22.99, l_dia: 34.99, l_bdi: 39.99, l_opl: 49.99, e_sak: 2.99, e_ros: 3.49, e_lol: 3.79, e_lot: 3.99, e_pax: 4.19, e_orx: 4.49, e_kun: 2.99, e_atl: 4.79, e_smq: 4.99, e_mal: 5.49, e_laz: 5.79, e_prl: 5.99, e_muz: 5.99, e_drg: 6.49, e_olv: 6.49, e_kos: 6.99, e_qah: 6.99, e_tov: 7.49};
for (const [id, usd] of Object.entries(TABLE_SKUS)) SKUS["tbl_" + id] = {items: {tables: [id]}, vip: Math.round(usd * 65), usd, name: "Table: " + TABLE_NAMES[id]};
// Limited editions: only EDITION_CAP[id] copies of these tables will ever exist; every owner gets a serial number.
const EDITION_CAP = {l_brz: 5000, l_slv: 4000, l_gld: 3000, l_rgd: 2500, l_plt: 2000, l_sap: 1500, l_emr: 1500, l_rby: 1200, l_ame: 1200, l_dia: 1000, l_bdi: 500, l_opl: 300,
  pc_brz: 5000, pc_slv: 4000, pc_gld: 3000, pc_rgd: 2500, pc_plt: 2000, pc_sap: 1500, pc_emr: 1500, pc_rby: 1200, pc_ame: 1200, pc_dia: 1000, pc_bdi: 500, pc_opl: 300,
  pf_brz: 5000, pf_slv: 4000, pf_gld: 3000, pf_rgd: 2500, pf_plt: 2000, pf_sap: 1500, pf_emr: 1500, pf_rby: 1200, pf_ame: 1200, pf_dia: 1000, pf_bdi: 500, pf_opl: 300};
const FRAME_USD = {pf_brz: 2.49, pf_slv: 3.49, pf_gld: 4.99, pf_rgd: 5.99, pf_plt: 6.99, pf_sap: 8.49, pf_emr: 9.49, pf_rby: 10.49, pf_ame: 11.49, pf_dia: 15.99, pf_bdi: 18.99, pf_opl: 22.99};
for (const i of [4, 10, 19, 29, 33, 37, 47, 49]) SKUS["emb_" + i] = {items: {emblems: [i]}, vip: Math.round(1.99 * 65), usd: 1.99, name: "Legendary club emblem " + (i + 1)};   // CLUB_TIER 2 emblems
for (const [id, usd] of Object.entries(FRAME_USD)) SKUS["frame_" + id] = {items: {pframes: [id]}, vip: Math.round(usd * 65), usd, name: "Premium frame " + id.slice(3)};
// Premium cues (real-money option; also sold in-game for 💎 diamonds)
const CUE_USD = {pc_brz: 3.99, pc_slv: 5.99, pc_gld: 8.99, pc_rgd: 10.99, pc_plt: 12.99, pc_sap: 15.99, pc_emr: 17.99, pc_rby: 19.99, pc_ame: 21.99, pc_dia: 29.99, pc_bdi: 36.99, pc_opl: 44.99};
for (const [id, usd] of Object.entries(CUE_USD)) SKUS["cue_" + id] = {items: {cues: [id]}, vip: Math.round(usd * 65), usd, name: "Premium cue " + id.slice(3)};
// Card prices of everything sold in the game for 💎 diamonds (cues, avatars, frames, tables). Generated from the game's own catalog by
// `node tools/build_prices.js` (server/prices.json): the client's price is never trusted, Stripe is charged exactly this. It replaces the
// hand-written CUE_USD above, so cue power / price changes made in index.html only need the script to be re-run.
let ITEM_PRICES = {};
try { ITEM_PRICES = JSON.parse(fs.readFileSync(path.join(__dirname, "prices.json"), "utf8")); } catch (e) { console.warn("server/prices.json missing: run `node tools/build_prices.js`"); }
// /app-ads.txt: server/app-ads.txt (our AdMob line, then Unity Ads' list); the AdMob line alone if the file is missing. APP_ADS_TXT on Render replaces both.
let APP_ADS = "google.com, pub-5392719663952138, DIRECT, f08c47fec0942fa0";
try { APP_ADS = fs.readFileSync(path.join(__dirname, "app-ads.txt"), "utf8").trim() || APP_ADS; } catch (e) { console.warn("server/app-ads.txt missing: only the AdMob line is served"); }
for (const [sku, usd] of Object.entries(ITEM_PRICES)) {
  const m = sku.match(/^(cue|av|frame|tbl|stk)_(.+)$/); if (!m || !(usd >= 0.5)) continue;   // Stripe's minimum charge is $0.50
  const [, kind, id] = m, items = kind === "cue" ? {cues: [id]} : kind === "av" ? {avs: [+id]} : kind === "frame" ? {pframes: [id]} : kind === "stk" ? {stk: [id]} : {tables: [id]};
  SKUS[sku] = {items, vip: Math.round(usd * 65), usd, name: ({cue: "Cue ", av: "Avatar ", frame: "Frame ", tbl: "Table ", stk: "Sticker pack "})[kind] + id};
}
// What the card is charged: nothing below $1.99 (the payment provider keeps ~5% + $0.50 of every payment), everything else moves up $0.50 so the
// order of the prices stays. The game shows the same number (cardUsd in index.html).
const cardUsd = u => u < 1.99 ? 1.99 : Math.round((u + 0.5) * 100) / 100;
// These are charged exactly as listed (extra try $0.99, Golden Shot x3 and a Surprise Box $1.99) — the game shows the same numbers.
const FLAT_USD = new Set(["tc_2k", "tc_4k", "tc_10k", "try_lucky", "try_wheel", "try_scratch", "golden_3", "sbox_1", "gems_100", "gems_250", "gems_500", "gems_1000", "gems_2500", "gems_5000"]);
for (const k of Object.keys(SKUS)) if (SKUS[k].usd && !FLAT_USD.has(k)) SKUS[k].usd = cardUsd(SKUS[k].usd);
function claimEdition(u, id) {
  const cap = EDITION_CAP[id]; if (!cap) return {serial: 0};
  u.editions = u.editions || {};
  if (u.editions[id]) return {serial: u.editions[id], cap};
  const ed = db.meta.editions = db.meta.editions || {}, sold = ed[id] | 0;
  if (sold >= cap) return {error: "sold_out", cap};
  ed[id] = sold + 1; u.editions[id] = sold + 1; markDirty();
  return {serial: sold + 1, cap};
}
const editionsLeft = () => Object.fromEntries(Object.entries(EDITION_CAP).map(([id, cap]) => [id, {cap, sold: (db.meta.editions || {})[id] | 0}]));
const REFERRAL = {invitee: {cash: 3, coins: 5000}, inviter: {cash: 5, coins: 15000}};   // 💵 cash + coins (💎 is never free)
const GIFT = {coins: 500};
const CITY_PRIZE = {mad: 2000, bue: 50000, mex: 320000, sin: 1400000, ams: 6000000, kul: 14000000, ath: 40000000, cas: 90000000, lon: 100, syd: 200, lis: 1000, tok: 5000, veg: 20000, jak: 100000, tor: 200000, cai: 500000, dub: 1000000,
  sha: 2000000, par: 5000000, rom: 8000000, bkk: 10000000, seo: 20000000, mum: 30000000, ber: 50000000, ist: 70000000, osa: 110000000,
  tas: 130000000, rio: 150000000, nyc: 175000000, mos: 200000000};

// ---------------------------------------------------------------- storage
const store = createStore({databaseUrl: process.env.DATABASE_URL, dataDir: DATA_DIR});
let db = {users: {}, codes: {}, purchases: {}, meta: {}, clubs: {}, dms: {}, p2p: {}, replays: {}};
let ready = false;   // the database has been read into `db`. Before that `db` is EMPTY, and writing it down deletes every row that the read has already seen (Jan 1, 2027: that is how the players' table was emptied)
let dirty = false, saving = null, rev = 0, savedRev = 0;   // rev: the number of the newest change, savedRev: the newest change that is in the database for certain
// How often a change reaches the database. The free Neon plan counts the hours its compute runs (100 CU-hours a month) and the compute sleeps only after 5 minutes
// WITHOUT a query: saving 2 s after every change kept it awake day and night, the quota ran out on Nov 26 and no new server could start ("exceeded the quota").
// So with Postgres the changes go in batches, at most one batch per SAVE_EVERY_MS (default 15 min: the compute sleeps in between); money (fulfill, Google Play refunds)
// and a shutdown (SIGTERM: a deploy, Render's spin-down) are saved at once (flush(true)). SAVE_EVERY_MS=2000 is the old behaviour (a paid database); a file store keeps 2 s.
const SAVE_EVERY_MS = process.env.SAVE_EVERY_MS !== undefined && process.env.SAVE_EVERY_MS !== "" ? Math.max(0, +process.env.SAVE_EVERY_MS || 0) : (store.kind === "postgres" ? 15 * 60e3 : 0);
let lastSave = 0, lastSaveOk = null, lastSaveErr = "", lastSaveAt = 0;
const markDirty = () => { dirty = true; rev++; };
function flush(force) {   // force: now, whatever SAVE_EVERY_MS says
  if (!ready || !dirty || saving) return saving || Promise.resolve();
  if (!force && SAVE_EVERY_MS && Date.now() - lastSave < (handed() ? Math.min(1500, SAVE_EVERY_MS) : SAVE_EVERY_MS)) return Promise.resolve();
  dirty = false; lastSave = Date.now(); const upTo = rev;
  saving = store.save(db)
    .then(() => { savedRev = Math.max(savedRev, upTo); lastSaveOk = true; lastSaveErr = ""; lastSaveAt = Date.now(); })
    .catch(e => { dirty = true; lastSaveOk = false; lastSaveErr = String((e && e.message) || e).slice(0, 160); lastSave = Date.now() - Math.max(0, SAVE_EVERY_MS - 60e3); console.error("save failed:", e.message); })   // tried again in about a minute (the next 2 s tick with the old setting)
    .finally(() => { saving = null; });
  return saving;
}
// Money: writes everything down NOW and says whether what was changed before this call is in the database. (Until Jan 1 fulfill() asked "is nothing waiting to be saved?" instead: any other player's change
// during the save made it answer "not saved", the app got an error for a purchase that WAS saved, and Google refunds a purchase nobody confirms.) A save that fails is tried once more.
async function saveNow() {
  const want = rev;
  for (let i = 0, bad = 0; i < 6 && savedRev < want; i++) {
    await (saving || flush(true));   // (a save that began before the change does not count, so the next one is waited for too)
    if (savedRev >= want) break;
    if (lastSaveOk === false) { if (++bad > 1) break; await new Promise(r => setTimeout(r, 400)); }
  }
  return savedRev >= want;
}
setInterval(() => flush(), 2000);
let stopping = false;
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, async () => {
  if (stopping) return; stopping = true;
  if (!ready) process.exit(0);   // stopped while the database was still being read: there is nothing of our own to write
  dirty = true;
  while (saving) await saving;
  for (let i = 0; i < 4 && dirty; i++) { await flush(true); while (saving) await saving; if (lastSaveOk === false && i) break; }   // (what changed during the save is saved too: matches go on until the last moment)
  if (store.bye) await store.bye().catch(e => console.error("handover:", e.message));
  await store.close().catch(() => {});
  process.exit(0);
});

// ---------------------------------------------------------------- a deploy: two copies of this server for a minute (server/handover.js)
// The NEW copy, before it takes anybody in, asks the old one (through the public address, which still leads to the old one) to write everything down now; from then on the old one writes every 2 seconds. The new
// copy looks for a few minutes at what the old one still wrote and takes it over (store.pull). A phone whose account is not here YET is told "try again" (503), never "unknown" (401): at a 401 the game throws
// its account away and makes a new one.
const INST = crypto.randomBytes(8).toString("hex"), BORN = Date.now(), HAND_MS = +process.env.HANDOVER_MS || 6 * 60e3, HAND_PULL_MS = +process.env.HANDOVER_PULL_MS || 3000;
const HAND_URL = (process.env.HANDOVER_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/$/, ""), HAND = {asked: "", looks: 0, err: "", rows: 0, added: 0, removed: 0, bye: false};   // (HAND: shown in /api/health)
let handedTill = 0;   // this is the OLD copy until then: another one has started (if that one never takes over, this one goes on as before)
const handed = () => Date.now() < handedTill;
setInterval(() => { if (handedTill && !handed()) { handedTill = 0; if (store.handOver) store.handOver(false); } }, 2000).unref();
let emptyStart = false;   // the database had (almost) no player when this copy started (a wrong or an emptied database): an unknown account is then "try again" for as long as this copy runs, or every phone would throw its account away
const notYet = id => (!!store.window || emptyStart) && !!id && !db.users[id];   // an account the old copy may know
function pullOnce() {   // -> what the old copy had written since the last look (null: nothing could be read, or nobody looks any more)
  if (!store.window) return Promise.resolve(null);
  if (saving) return saving.then(pullOnce);   // (a save and a look never run at the same time)
  let out = null;
  saving = store.pull(db).then(o => { out = o; HAND.looks++; if (o.newer) beOld(); }).catch(e => { HAND.err = String((e && e.message) || e).slice(0, 160); console.error("handover:", e.message); }).finally(() => { saving = null; });
  return saving.then(() => out);
}
store.onMerge = out => {
  HAND.rows += out.rows; HAND.added += out.added.length; HAND.removed += out.removed.length;
  for (const id of [...out.added, ...out.changed]) { const u = db.users[id]; if (!u) continue; if (u.code) db.codes[u.code] = id; if (u.pid) pidIndex.set(u.pid, id); tcPush(u); }
  for (const [t, id, x] of out.removed) if (t === "users") {   // the player deleted the account over there
    if (x.code) delete db.codes[x.code]; if (x.pid) { pidIndex.delete(x.pid); picDrop(x.pid); }
    const w = clients.get(id); if (w) { clients.delete(id); try { w.close(4002, "deleted"); } catch (e) {} }
  }
  lbCache.clear(); markDirty();
  console.log(`handover: ${out.rows} row(s) of the old copy taken over (${out.added.length} new players, ${out.changed.length} changed, ${out.removed.length} deleted)`);
};
function beOld() { handedTill = Date.now() + 3 * HAND_MS; store.handOver(true); markDirty(); }
async function handover(req, res) {   // POST /api/handover, asked by the new copy
  const who = HO.readTicket(process.env.DATABASE_URL, req.headers["x-handover"]); if (!who) return send(res, 403, {error: "forbidden"});
  if (who === INST || store.kind !== "postgres" || stopping) return send(res, 200, {ok: false});
  res.writeHead(200, {"Content-Type": "application/json", "Cache-Control": "no-store"}); res.write(" ");   // ("somebody is here", before the saving)
  await pullOnce(); while (saving) await saving;   // (two deploys in a row: first what the copy before this one wrote)
  beOld();
  const ok = await saveNow(); console.log(`handover: a new copy of the server is starting, everything ${ok ? "is" : "could NOT be"} saved`);
  res.end(JSON.stringify({ok, players: Object.keys(db.users).length}));
}
async function askHandover() {   // the new copy asks. Nothing here may stop the start: no old copy, an old version (404), no answer = as if nobody was there
  if (store.kind !== "postgres" || !/^https?:/.test(HAND_URL)) return null;
  try {
    const r = await fetch(HAND_URL + "/api/handover", {method: "POST", headers: {"x-handover": HO.ticket(process.env.DATABASE_URL, INST)}, signal: AbortSignal.timeout(20e3)});
    return {body: r.ok ? r.json().catch(() => null) : null};
  } catch (e) { return null; }
}
async function takeOver(asked) {   // after the database was read, before anybody is let in
  if (!store.window) return;
  const wait = ms => new Promise(r => setTimeout(() => r(null), ms));
  const r = await Promise.race([asked, wait(Math.max(50, 4000 - (Date.now() - BORN)))]);   // (on a cold start nobody answers: the host holds the question until this copy itself is up)
  const j = r && await Promise.race([r.body, wait(10e3)]);
  HAND.asked = j && j.ok ? "saved" : r ? "no" : "nobody";
  await pullOnce();
}
async function watchOld() {   // after the start
  const t0 = Date.now();
  while (store.window && Date.now() - t0 < (HAND.asked === "saved" ? 3 * HAND_MS : HAND_MS)) {   // (an old copy that answered says good-bye when it is stopped: usually after a minute)
    await new Promise(r => setTimeout(r, HAND_PULL_MS * (HAND.asked !== "saved" ? 2 : Date.now() - t0 < HAND_MS / 2 ? 1 : 5)));
    const o = await pullOnce(); if (o && (o.rows || o.removed.length)) await flush(true);
    if (o && o.bye) { HAND.bye = true; break; }   // the old copy has written its last
  }
  while (saving) await saving;
  if (store.window) store.closeWindow();
}

const today = () => new Date().toISOString().slice(0, 10);
const cleanName = s => String(s || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 16) || "Player";
const int = (v, max = 1e15) => Math.max(0, Math.min(max, Math.floor(+v || 0)));
const LV_MAX = 999;   // the highest player level (the owner, Dec 18), the same as LV_MAX in index.html
function newCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (;;) {
    let c = ""; for (let i = 0; i < 7; i++) c += A[crypto.randomInt(A.length)];
    if (!db.codes[c]) return c;
  }
}
const ONLINE_MS = 150e3;   // a player counts as online while the game page keeps talking to the server (the menu syncs every minute) or a socket is open
function publicUser(u) {
  return {id: u.id, code: u.code, name: u.name, avatar: u.avatar, frame: u.frame || 0, level: u.level, won: u.won, wins: u.wins, games: u.games,
    country: u.country || "", league: u.league || 0, tbl: u.tbl || "", tblNo: u.tbl && u.editions ? u.editions[u.tbl] || 0 : 0, weekWon: u.week === curWeek() ? u.weekWon || 0 : 0,
    club: u.club && db.clubs[u.club] ? db.clubs[u.club].name : "", cb: u.club && db.clubs[u.club] ? [db.clubs[u.club].badge | 0, db.clubs[u.club].color | 0] : null,
    online: (clients.has(u.id) || Date.now() - (u.lastSeen || 0) < ONLINE_MS) && !(u.prefs && u.prefs.showOnline === false), lastSeen: u.lastSeen};
}
const cleanCountry = c => /^[A-Za-z]{2}$/.test(String(c || "")) ? String(c).toUpperCase() : "";

// ---------------------------------------------------------------- weekly leaderboards & leagues
// Weeks start Monday 00:00 UTC. Every player earns "weekly winnings"; at the end of the week the world top 3 get coins,
// and inside each league the top 20% move up, the bottom 20% move down.
const LEAGUES = ["bronze", "silver", "gold", "platinum", "lightning", "billiard", "diamond", "comet", "legend", "nine"];
const WEEK_PRIZES = [1500, 750, 400];      // world top 3 (cash)
const COUNTRY_PRIZES = [400, 200, 100];    // top 3 inside each country (cash)
const LEAGUE_PRIZE_1ST = [10000, 15000, 25000, 40000, 60000, 90000, 130000, 190000, 270000, 400000];   // My League: top 3 of every league win COINS: 1st / 70% / 40%, rising with the league
const LEAGUE_SPLIT = [1, 0.7, 0.4];
const LEAGUE_INSTANT = t => 250000 * (t + 1);   // weekly winnings that promote you at once (Silver = 500k) and pay the league's top prize
function instantPromote(u) {
  const w = curWeek(), t = u.league || 0;
  if (t >= LEAGUES.length - 1 || u.instantWeek === w || (u.weekWon || 0) < LEAGUE_INSTANT(t)) return;
  u.instantWeek = w; u.league = t + 1;
  grant(u, {coins: LEAGUE_PRIZE_1ST[t], kind: "league", from: "\u2191 " + LEAGUES[t + 1]});
}
function weekStart(t = Date.now()) {
  const d = new Date(t), day = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day);
}
const curWeek = () => new Date(weekStart()).toISOString().slice(0, 10);
const weekEndsAt = () => weekStart() + 7 * 864e5;
function addWeekly(u, amount) {
  rollWeek();   // (the old week is closed first: a match that ends in the first minute of a new week must not wipe the result of the week that just ended)
  const w = curWeek();
  if (u.week !== w) { u.week = w; u.weekWon = 0; }
  u.weekWon = (u.weekWon || 0) + Math.max(0, amount);
  instantPromote(u);
  lbCache.clear(); markDirty();
}
function rollWeek() {
  if (!ready || handed()) return;   // (the new copy does it)
  db.meta = db.meta || {};
  const state = db.meta.state = db.meta.state || {week: curWeek()};
  if (state.week === curWeek()) return;
  const prev = state.week, all = Object.values(db.users);
  const played = all.filter(u => u.week === prev && u.weekWon > 0).sort((a, b) => b.weekWon - a.weekWon);
  played.forEach((u, i) => {
    u.lastWeek = {week: prev, won: u.weekWon, rank: i + 1, league: u.league || 0, move: 0};
    if (i < WEEK_PRIZES.length) grant(u, {cash: WEEK_PRIZES[i], coins: 0, kind: "weekly", from: `#${i + 1}`});
  });
  const byCountry = {};   // country top 3: cash as well, on top of any world prize
  played.forEach(u => { const cc = u.country || ""; if (cc) (byCountry[cc] = byCountry[cc] || []).push(u); });
  const countries = {};
  for (const [cc, list] of Object.entries(byCountry)) {
    list.slice(0, COUNTRY_PRIZES.length).forEach((u, i) => grant(u, {cash: COUNTRY_PRIZES[i], coins: 0, kind: "country", from: `#${i + 1} ${cc}`}));
    countries[cc] = list.slice(0, 3).map(u => ({name: u.name, avatar: u.avatar, frame: u.frame || 0, country: cc, level: u.level, won: u.weekWon}));
  }
  for (let t = 0; t < LEAGUES.length; t++) {
    const tier = played.filter(u => u.lastWeek.league === t && u.instantWeek !== prev), n = tier.length;   // those already promoted instantly this week keep their new league   // league at the start of the week: move at most one step
    tier.slice(0, LEAGUE_SPLIT.length).forEach((u, i) => grant(u, {coins: Math.round(LEAGUE_PRIZE_1ST[t] * LEAGUE_SPLIT[i] / 100) * 100, kind: "league", from: `#${i + 1}`}));
    const up = t < LEAGUES.length - 1 ? Math.max(1, Math.ceil(n * 0.2)) : 0;
    const down = t > 0 && n >= 5 ? Math.floor(n * 0.2) : 0;
    tier.forEach((u, i) => {
      if (i < up) { u.league = t + 1; u.lastWeek.move = 1; }
      else if (i >= n - down) { u.league = t - 1; u.lastWeek.move = -1; }
    });
  }
  // clubs: members of the three best clubs of the week get cash
  const clubRank = Object.values(db.clubs).map(c => ({c, score: c.members.reduce((a, id) => a + (db.users[id] && db.users[id].week === prev ? db.users[id].weekWon || 0 : 0), 0)}))
    .filter(x => x.score > 0).sort((a, b) => b.score - a.score);
  clubRank.slice(0, CLUB_PRIZES.length).forEach((x, i) => x.c.members.forEach(id => db.users[id] && grant(db.users[id], {cash: CLUB_PRIZES[i], coins: 0, kind: "club", from: x.c.name})));
  clubRank.forEach((x, i) => { x.c.lastWeek = {rank: i + 1, score: x.score}; x.c.league = Math.min(6, Math.floor(Math.log10(x.score + 1) / 1.4)); });
  state.lastWeek = {week: prev, countries, top: played.slice(0, 20).map(u => ({name: u.name, avatar: u.avatar, frame: u.frame || 0, country: u.country || "", level: u.level, won: u.weekWon}))};
  try { gwRoll(prev); } catch (e) { console.error("game boards:", e.message); }
  state.week = curWeek();
  lbCache.clear(); markDirty();
  try { chanQueueWeek(prev, played); } catch (e) { console.error("chan week:", e.message); }
  console.log(`week ${prev} closed: ${played.length} players ranked`);
}
setInterval(rollWeek, 60000);
function grant(u, g) { (u.grants = u.grants || []).push({...g, at: Date.now()}); markDirty(); }
// A refunded purchase is taken back only by a page that knows how; it says so when it syncs (rf). No rf = the app up to 1.7.5: 💎 and "adfree" only (it would drop the rest and say "−0 💎"); 1 = the 💵 too; 2 = the VIP points too.
// Returns [what this page gets now, what waits here until the player's app is updated].
function refundSplit(g, rf) {
  if (g.kind !== "refund") return [g, null];
  const now = {...g}, wait = {};
  if (g.takeCash && rf < 1) { wait.takeCash = g.takeCash; delete now.takeCash; }
  if (g.takeVip && rf < 2) { wait.takeVip = g.takeVip; delete now.takeVip; }
  if (!wait.takeCash && !wait.takeVip) return [g, null];
  return [now.take || now.takeCash || now.unad ? now : null, {kind: "refund", take: 0, ...wait, from: g.from, at: g.at}];
}
// ---------------------------------------------------------------- the weekly boards of the other games
// The owner (Dec 2): "shashka / chess / mafia / air hockey / table tennis each get their own rating, a 7-day contest like the billiard one, prizes 1st 150, 2nd 100, 3rd 50 (cash), announced after the 7 days".
// (Dec 10: the table tennis was taken out of the game, Ludo took its place: its board counts a Ludo win the server played, see ldCount.)
// A board counts WINS against real people that the SERVER itself saw: an arcade match is played by the server, so is a Mafia match, so is a Ludo match; a shashka / chess match is replayed move by move on the server's own copy of the rules
// (or a resignation after enough moves). A win by leaving, by the clock, a draw, or a win over a bot counts nothing, and the same two accounts can give each other at most GW_PAIR_CAP wins a week (no trading wins).
const GW_GAMES = ["shashka", "magic", "mafia", "hockey", "ludo"], GW_PRIZES = [150, 100, 50], GW_PAIR_CAP = 3, GW_MIN_MOVES = 16, GW_MAFIA_MIN = 3;
const gwCache = new Map();   // game -> {w, at, list}
const gwWins = (u, game, week = curWeek()) => u && u.gw && u.gw.week === week ? u.gw.w[game] | 0 : 0;
function gwCount(u, game, vsUid) {   // one counted win for `u` (vsUid: the loser of a 1-on-1 match, for the pair limit)
  if (!u || !GW_GAMES.includes(game)) return false;
  rollWeek();   // (the old week is closed first: its board must not be wiped by the first win of the new one)
  const w = curWeek(); let g = u.gw;
  if (!g || g.week !== w) g = u.gw = {week: w, w: {}, at: {}, vs: {}};
  if (vsUid) { const k = game + ":" + vsUid; if ((g.vs[k] | 0) >= GW_PAIR_CAP) return false; g.vs[k] = (g.vs[k] | 0) + 1; }
  g.w[game] = (g.w[game] | 0) + 1; g.at[game] = Date.now();
  gwCache.delete(game); markDirty(); return true;
}
function gwList(game, week = curWeek()) {   // everybody with at least one counted win in that week, the best first (the earlier win breaks a tie)
  return Object.values(db.users).filter(u => gwWins(u, game, week) > 0).sort((a, b) => gwWins(b, game, week) - gwWins(a, game, week) || (a.gw.at[game] | 0) - (b.gw.at[game] | 0));
}
function gwRoll(prev) {   // the week is over: the top 3 of every game's board get TABLE COINS (the games' own currency, u.tc: the owner's golden coin); the top ten and every player's own place are kept for "O'tgan hafta"
  const st = db.meta.state, last = {week: prev, games: {}};
  for (const game of GW_GAMES) {
    const list = gwList(game, prev);
    list.forEach((u, i) => {
      if (!u.gLast || u.gLast.week !== prev) u.gLast = {week: prev, g: {}};
      u.gLast.g[game] = {rank: i + 1, won: gwWins(u, game, prev), prize: i < GW_PRIZES.length ? GW_PRIZES[i] : 0};
      if (i < GW_PRIZES.length) {   // (the coins go straight to the wallet - the push moves the balance on an open phone; the grant only tells the player: `tc` is not added again on the phone)
        tcAdd(u, GW_PRIZES[i], "gweekly", `#${i + 1} ${game}`);
        grant(u, {cash: 0, coins: 0, tc: GW_PRIZES[i], kind: "gweekly", from: `#${i + 1} ${game}`});
      }
    });
    last.games[game] = list.slice(0, 10).map(u => ({name: u.name, avatar: u.avatar, frame: u.frame || 0, country: u.country || "", level: u.level, won: gwWins(u, game, prev)}));
    gwCache.delete(game);
  }
  st.gLast = last;
}
function gwWin(r, w) {   // seat `w` of a 1-on-1 room has won a match the server vouches for
  const uw = r.uids[w], ul = r.uids[1 - w];
  if (!uw || !ul || uw === ul || String(uw).startsWith("bot:") || String(ul).startsWith("bot:") || r.gwDone === r.id) return;
  r.gwDone = r.id; gwCount(db.users[uw], r.game, ul);
}
function gwBoard(r, winner, why) {   // a 1-on-1 match is decided by the server (bSettle): an arcade score, or a board match on the server's own rules
  if (r.max !== 2 || (winner !== 0 && winner !== 1) || !GW_GAMES.includes(r.game) || r.game === "mafia") return;
  const natural = r.arc ? why === "score" && !!r.arc.over : r.g ? !!r.g.over || (why === "resign" && r.moves.length >= GW_MIN_MOVES) : false;
  if (natural) gwWin(r, winner);
}
function gwOver(r, seat, why) {   // a phone says a board match without a stake is over: it counts only when the server's shadow copy of the rules agrees, or the phone resigns after enough moves (the winner is the OTHER seat then)
  if (r.max !== 2 || !r.sg || r.sgBad || r.stake) return;
  let w = -1;
  if (r.sg.over) { const o = r.sg.over; w = o.winner === 0 ? -1 : o.winner > 0 ? r.first : 1 - r.first; }
  else if (String(why) === "resign" && r.moves.length >= GW_MIN_MOVES) w = 1 - seat;
  if (w === 0 || w === 1) gwWin(r, w);
}
function gwShadow(r, path) {   // the server's shadow copy of a board match without a stake: every move the phones relay is played on it; one illegal move and the match no longer counts for the board
  if (!r.sg || r.sgBad) return;
  try {
    const magic = r.game === "magic", mv = magic ? BR_RULES.mcFind(r.sg, path) : BR_RULES.shFind(r.sg, path);
    if (!mv) { r.sgBad = true; return; }
    if (magic) BR_RULES.mcPlay(r.sg, mv); else BR_RULES.shPlay(r.sg, mv);
  } catch (e) { r.sgBad = true; }
}
const ELO_BOARD = new Set(["shashka", "magic", "hockey"]);
function eloBoard(r, winner, natural) {   // Elo: a 1-on-1 board / arcade match the server vouches for (winner: a seat, -1 a draw). natural: ended by the rules / the score; a resignation, the clock, a draw by agreement or leaving counts after the first moves (8 moves, 2 goals)
  if (r.max !== 2 || !ELO_BOARD.has(r.game) || !r.id || r.eloDone === r.id || (winner !== 0 && winner !== 1 && winner !== -1)) return;
  const played = r.arc ? r.arc.points() : r.moves.length;
  if (!natural && played < (r.arc ? 2 : 8)) return;
  r.eloDone = r.id; ELO.duel(r.game, r.uids[0], r.uids[1], winner === 0 ? 1 : winner === 1 ? 0 : 0.5);
}
function eloOver(r, seat, why) {   // Elo: a phone says a board match without a stake is over: the server's shadow copy of the rules decides it (a win or a draw), or the phone resigns
  if (r.max !== 2 || r.stake || r.arc) return;
  if (r.sg && !r.sgBad && r.sg.over) { const o = r.sg.over; return eloBoard(r, o.winner === 0 ? -1 : o.winner > 0 ? r.first : 1 - r.first, true); }
  if (String(why) === "resign") eloBoard(r, 1 - seat, false);
}
function eloMafia(r) {   // Elo: a Mafia match with at least GW_MAFIA_MIN real players: the winning side against the losing one (who left: no win, a loss stays a loss)
  const mf = r.mf; if (!mf || mf.eloDone || !mf.g.over) return; mf.eloDone = true;
  if (!mf.hum || mf.hum.length < GW_MAFIA_MIN) return;
  const g = mf.g, win = g.over.winner, A = [], B = [];
  for (const x of mf.hum) ((g.role[x.i] === "mafia") === (win === "mafia") ? A : B).push(x.uid);
  ELO.sides("mafia", A, B, mf.gone);
}
function eloLudo(r) {   // Elo: a Ludo match won by a real player against at least one other real player (after the first turns; a player who left loses)
  const L = r.ld; if (!L || L.eloDone || !L.g.over) return; L.eloDone = true;
  const g = L.g, x = L.part.find(p => p.i === g.over.winner);
  if (!x || L.part.length < 2 || L.left.has(x.uid) || (g.no | 0) < 8) return;
  ELO.ludo(x.uid, L.part.filter(p => p !== x).map(p => p.uid));
}
function mfCount(r) {   // a Mafia match is decided: every real player who stayed to the end and was on the winning side gets a win (at least GW_MAFIA_MIN real players: nobody climbs the board against bots alone)
  const mf = r.mf; if (!mf || mf.counted || !mf.g.over) return; mf.counted = true;
  const g = mf.g, win = g.over.winner;
  if (!mf.hum || mf.hum.length < GW_MAFIA_MIN) return;
  for (const x of mf.hum) if (!mf.gone.has(x.uid) && (g.role[x.i] === "mafia") === (win === "mafia")) gwCount(db.users[x.uid], "mafia", "");
}
const QUIZ_COINS = 300, QUIZ_BONUS_CASH = 1, QUIZ_SET = 5, QUIZ_DAY_CAP = 10;   // a right answer = 300 coins, all five of the day right = +1 cash, at most 10 paid answers a day
const quizState = (u, day) => {
  const q = u.qz = u.qz || {done: {}, set: {day: "", ids: [], bonus: false}, paid: 0, pd: ""};
  if (q.pd !== day) { q.pd = day; q.paid = 0; }
  return q;
};
let _quizIds = null;
function quizOrder(day) {   // all quiz ids in an order that only depends on the day (a small seeded shuffle)
  if (!_quizIds) _quizIds = (CHAN_BANK.byCat.quiz || []).map(x => x.id).filter(id => /^Q\d+$/.test(id)).sort()   // only the quizzes of channel_bank.json (checked facts);
  let h = 2166136261; for (const ch of day) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const a = _quizIds.slice(); for (let i = a.length - 1; i > 0; i--) { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
let _quizI18n = null;
const quizI18n = () => _quizI18n || (_quizI18n = readJson("quiz_i18n.json", {}));   // built by tools/build_quiz_i18n.py: the quizzes in the game's other languages {lang: {Q001: {q, o, x}}}
function quizView(id, qz, lang) {   // what the page may see: the question and the options (in the player's language when there is a translation); the right answer and the explanation only after this player has answered it
  const it = CHAN_BANK.byId[id], q = it.quiz, d = qz.done[id], t = (quizI18n()[String(lang || "").slice(0, 2)] || {})[id];
  return {id, q: {uz: q.uz, en: q.en}, o: q.options, ...(t ? {t: {q: t.q, o: t.o}} : {}), done: d ? {c: d.c, ok: d.ok, correct: q.correct | 0, x: {uz: q.explanation.uz, en: q.explanation.en}, ...(t && t.x ? {tx: t.x} : {})} : null};
}
const CLUB_MAX = 50, CLUB_LEVEL = 6, CLUB_PRIZES = [20, 10, 5];   // cash
function clubScore(c) { const w = curWeek(); return c.members.reduce((a, id) => a + (db.users[id] && db.users[id].week === w ? db.users[id].weekWon || 0 : 0), 0); }
function clubInfo(c) { return {id: c.id, name: c.name, badge: c.badge || 0, color: c.color || 0, members: c.members.length, score: clubScore(c), league: c.league || 0}; }
// ---- the club chest ("Klub sandig'i", retention): the wins of the club's members this week fill a shared chest with three steps; every member who won at least once that week takes each reached step once (coins only, a server grant).
// A step needs max(min, per x members) wins, so a club of 3 and a club of 30 both have a goal they can reach. A member adds at most CHEST_CAP wins a week, and at most CHEST_SYNC per sync (the win counts come from the page: nothing here can replay a match; a forged number only fills a chest of coins).
const CHEST_TIERS = [{k: 1, per: 1, min: 5, coins: 20000}, {k: 2, per: 3, min: 15, coins: 60000}, {k: 3, per: 6, min: 30, coins: 150000}], CHEST_CAP = 40, CHEST_SYNC = 20;
function addChestWins(u, n) {
  const w = curWeek(); if (!u.cw || u.cw.week !== w) u.cw = {week: w, n: 0, got: []};
  const before = u.cw.n; u.cw.n = Math.min(CHEST_CAP, u.cw.n + Math.max(0, n)); if (u.cw.n !== before) markDirty();
}
function clubChest(c, u) {
  const w = curWeek(), n = c.members.length, mine = u && u.cw && u.cw.week === w ? u.cw : null;
  const wins = c.members.reduce((a, id) => { const x = db.users[id]; return a + (x && x.cw && x.cw.week === w ? x.cw.n : 0); }, 0);
  return {week: w, wins, mine: mine ? mine.n : 0, got: mine ? (mine.got || []).slice() : [], members: n, tiers: CHEST_TIERS.map(t => ({k: t.k, need: Math.max(t.min, t.per * n), coins: t.coins}))};
}
const chestOf = u => (u.club && db.clubs[u.club] ? clubChest(db.clubs[u.club], u) : null);
function clubSay(c, u, text) {
  (c.chat = c.chat || []).push(u ? {from: u.id, name: u.name, avatar: u.avatar, text, at: Date.now()} : {sys: true, text, at: Date.now()});
  if (c.chat.length > 80) c.chat.splice(0, c.chat.length - 80);
}

// ---------------------------------------------------------------- http helpers
function send(res, code, obj) {
  res.writeHead(code, {"Content-Type": "application/json", "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Allow-Methods": "GET, POST, OPTIONS"});
  res.end(JSON.stringify(obj));
}
function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", c => { size += c.length; if (size > limit) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
async function jsonBody(req) { const b = await readBody(req); try { return JSON.parse(b.toString("utf8") || "{}"); } catch (e) { return {}; } }
const STRIPE_LOCALES = new Set(["en", "ru", "tr", "es", "pt", "fr", "de", "id", "ko", "ja", "zh"]);   // game languages Stripe Checkout also has
// optional per-language copies of an announcement ({en: {title, text, btn}, ru: {...}, ...}) so the Inbox can show it fully in the player's language
const NEWS_LANGS = ["en", "ru", "tr", "es", "pt", "ar", "id", "hi", "fr", "de", "ko", "ja", "zh"];
function cleanNewsI18n(src) {
  const out = {};
  if (src && typeof src === "object") for (const l of NEWS_LANGS) {
    const v = src[l]; if (!v || typeof v !== "object") continue;
    const title = String(v.title || "").slice(0, 80), text = String(v.text || "").slice(0, 600), btn = String(v.btn || "").slice(0, 24);
    if (title || text || btn) out[l] = {title, text, btn};
  }
  return Object.keys(out).length ? out : undefined;
}
// ---------------------------------------------------------------- sign-in with Google / Facebook (tokens are always verified on the server)
// ---------------------------------------------------------------- profile photos (the owner, Nov 27: "a player must be able to put his own picture: Google sign-in shows the Google photo, Telegram sign-in the Telegram photo")
// A photo is an AVATAR whose number is >= 1000: u.avatar = u.pid, a random number only the server hands out. Every place that already carries an avatar number (seats, lists, chat, rankings) carries the photo too, and the
// phone loads it from GET /api/photo/<pid>. The server fetches the picture ITSELF - from the provider's CDN, or through the Bot API for Telegram - and caches it, so the players' phones never talk to the provider's CDN.
// Safety: only an address that came inside a VERIFIED sign-in (Google's ID token, Telegram's signed initData) and sits on a short list of provider hosts is ever fetched (an arbitrary address would let a player find out the
// other players' IP addresses or make the server call any host); a redirect is followed only to another host of the list; the answer must be a raster picture (sniffed, never SVG: it would run scripts if opened on its own).
const PIC_HOSTS = new RegExp(process.env.B8_PIC_HOSTS || "^https://(t\\.me/i/userpic/|lh[0-9]\\.googleusercontent\\.com/|[a-z0-9-]+\\.cdn-telegram\\.org/)");   // (B8_PIC_HOSTS: the tests only)
const cleanPic = x => { x = String(x || "").slice(0, 600); return /^https?:\/\/[A-Za-z0-9._~:/?#@!$&()*+,;=%-]+$/.test(x) && PIC_HOSTS.test(x) ? x : ""; };   // (PIC_HOSTS itself says https: an http address passes only in the tests)
const PID_MIN = 1000, pidIndex = new Map(); let pidBuilt = false;   // pid -> user id (built from the database the first time it is asked)
function pidUser(pid) {
  if (!pidBuilt) { pidBuilt = true; for (const x of Object.values(db.users)) if (x.pid) pidIndex.set(x.pid, x.id); }
  const id = pidIndex.get(pid); return id && db.users[id] && db.users[id].pid === pid ? db.users[id] : null;
}
function newPid() { pidUser(0); for (;;) { const p = PID_MIN + crypto.randomInt(0x7ffffc00); if (!pidIndex.has(p)) return p; } }   // random, so the photos cannot be collected by counting up; always below 2^31 (the phones read it with |0)
const hasPic = u => !!(u && u.pid && (u.pic || u.picTg));
const picInfo = u => hasPic(u) ? {id: u.pid, src: u.picSrc || ""} : null;   // what the phone is told: "you have a photo, its number is ..."
function givePid(u) { if (!u.pid) { u.pid = newPid(); pidIndex.set(u.pid, u.id); } }
function notePic(a, v, provider) {   // a verified sign-in carried a photo address: the account keeps it (a changed photo = the cached picture is forgotten)
  if (!a || !v || !v.pic) return;
  if (v.pic !== a.pic) { a.pic = v.pic; a.picSrc = provider; if (a.pid) picDrop(a.pid); }
  givePid(a); markDirty();
}
function sniffImg(b) {   // the picture's real kind from its first bytes (what the provider says is not trusted)
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  if (b.length > 12 && b.toString("latin1", 0, 3) === "GIF") return "image/gif";
  return "";
}
const PIC_MAX = 160 * 1024;   // a 320 px profile picture is 15 - 60 KB
async function readCapped(r) {   // the body of a response, at most PIC_MAX bytes
  const len = +r.headers.get("content-length") || 0; if (len > PIC_MAX) return null;
  const chunks = []; let n = 0; const rd = r.body && r.body.getReader ? r.body.getReader() : null;
  if (!rd) { const b = Buffer.from(await r.arrayBuffer()); return b.length <= PIC_MAX ? b : null; }
  for (;;) { const {done, value} = await rd.read(); if (done) break; n += value.length; if (n > PIC_MAX) { try { await rd.cancel(); } catch (e) {} return null; } chunks.push(Buffer.from(value)); }
  return Buffer.concat(chunks);
}
async function fetchPic(url) {   // -> {buf, type} | null: a provider address, at most 3 redirects (each one on the list too), 6 s, 400 KB, a raster picture
  for (let hop = 0; hop < 4; hop++) {
    if (!cleanPic(url)) return null;
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 6000);
    try {
      const r = await fetch(url, {redirect: "manual", signal: ac.signal, headers: {"User-Agent": "RoyalBilliard8/1"}});
      if (r.status >= 300 && r.status < 400) { const loc = r.headers.get("location"); if (!loc) return null; url = new URL(loc, url).href; continue; }
      if (!r.ok) return null;
      const buf = await readCapped(r), type = buf ? sniffImg(buf) : ""; return type ? {buf, type} : null;
    } catch (e) { return null; } finally { clearTimeout(to); }
  }
  return null;
}
const withTimeout = (pr, ms) => Promise.race([pr, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms).unref())]);
async function tgProfilePhoto(tgId) {   // the file_id of the player's Telegram profile picture (about 320 px) from the Bot API, "" when he has none or hides it
  try {
    const r = await withTimeout(tgApi("getUserProfilePhotos", {user_id: +tgId, limit: 1}), 6000), sz = r && r.photos && r.photos[0];
    if (!sz || !sz.length) return "";
    return String((sz.find(x => x.width >= 160) || sz[sz.length - 1]).file_id || "").slice(0, 300);
  } catch (e) { return ""; }
}
async function tgFilePic(fid) {   // the bytes of a Bot API file: the bot's token is in the address, so this stays on the server
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 8000);
  try {
    const f = await withTimeout(tgApi("getFile", {file_id: fid}), 6000); if (!f || !f.file_path) return null;
    const r = await fetch(`${process.env.TG_API_BASE || "https://api.telegram.org"}/file/bot${TG_BOT_TOKEN}/${f.file_path}`, {signal: ac.signal});
    if (!r.ok) return null; const buf = await readCapped(r), type = buf ? sniffImg(buf) : ""; return type ? {buf, type} : null;
  } catch (e) { return null; } finally { clearTimeout(to); }
}
const picCache = new Map(), picBusy = new Map(), PIC_TTL = 6 * 3600e3, PIC_BAD_TTL = 5 * 60e3, PIC_CACHE_MAX = 400, PIC_BYTES_MAX = 24e6; let picBytes = 0;   // pid -> {buf, type, etag, at} (buf null = could not be fetched, not tried again for 5 minutes); at most 400 pictures and 24 MB
function picDrop(pid) { const o = picCache.get(pid); if (o && o.buf) picBytes -= o.buf.length; picCache.delete(pid); }
function picPut(pid, e) { picDrop(pid); const n = e.buf ? e.buf.length : 0; while (picCache.size && (picCache.size >= PIC_CACHE_MAX || picBytes + n > PIC_BYTES_MAX)) picDrop(picCache.keys().next().value); picCache.set(pid, e); picBytes += n; }
async function photoOf(u) {   // the picture of an account: from the cache, else fetched (the provider's address first, then the Bot API)
  const c = picCache.get(u.pid), now = Date.now();
  if (c && now - c.at < (c.buf ? PIC_TTL : PIC_BAD_TTL)) return c.buf ? c : null;
  if (picBusy.has(u.pid)) return picBusy.get(u.pid);
  const job = (async () => {
    let got = u.pic ? await fetchPic(u.pic) : null;
    if (!got && u.picTg && TG_BOT_TOKEN) got = await tgFilePic(u.picTg);
    const e = got ? {buf: got.buf, type: got.type, etag: '"' + crypto.createHash("sha1").update(got.buf).digest("hex").slice(0, 16) + '"', at: Date.now()} : {buf: null, at: Date.now()};
    picPut(u.pid, e); return e.buf ? e : null;
  })().finally(() => picBusy.delete(u.pid));
  picBusy.set(u.pid, job); return job;
}
function ensureTgPic(u) {   // a player who signed in with Telegram (long ago, or now without a photo address): ask the Bot API for his picture in the background, at most every 6 hours
  if (!TG_BOT_TOKEN || !u || !u.auth || !u.auth.telegram || (u.pid && (u.pic || u.picTg)) || Date.now() - (u.picTry || 0) < 6 * 3600e3) return;
  u.picTry = Date.now();
  tgProfilePhoto(u.auth.telegram).then(fid => { if (!fid || !db.users[u.id]) return; u.picTg = fid; if (!u.picSrc) u.picSrc = "telegram"; givePid(u); markDirty(); }).catch(() => {});
}
async function photoPage(req, res, url) {   // GET /api/photo/<pid>: no sign-in (an <img> cannot send one); the number is random, the answer is cached by the phone for 6 hours
  const head = {"Access-Control-Allow-Origin": "*", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Cross-Origin-Resource-Policy": "cross-origin"};
  if (limited(req, "photo", 900)) { res.writeHead(429, {...head, "Content-Type": "application/json"}); return res.end('{"error":"slow down"}'); }
  const pid = +url.pathname.slice("/api/photo/".length), u = Number.isInteger(pid) && pid >= PID_MIN ? pidUser(pid) : null, got = hasPic(u) ? await photoOf(u) : null;
  if (!got) { res.writeHead(404, {...head, "Content-Type": "application/json", "Cache-Control": "public, max-age=300"}); return res.end('{"error":"no photo"}'); }
  const h = {...head, "Content-Type": got.type, "Cache-Control": "public, max-age=21600", ETag: got.etag, "Content-Length": got.buf.length};
  if (req.headers["if-none-match"] === got.etag) { res.writeHead(304, h); return res.end(); }
  res.writeHead(200, h); res.end(got.buf);
}

async function verifyProvider(provider, token) {
  token = String(token || "").slice(0, 4096);
  if (!token) return null;
  try {
    if (provider === "google") {
      if (!GOOGLE_CLIENT_ID) return null;
      const r = await fetch(GOOGLE_INFO_URL + "?id_token=" + encodeURIComponent(token)), j = await r.json();
      if (!r.ok || j.aud !== GOOGLE_CLIENT_ID || !/^(https:\/\/)?accounts\.google\.com$/.test(j.iss || "") || (+j.exp || 0) * 1000 < Date.now() || !j.sub) return null;
      return {sub: String(j.sub), name: j.given_name || j.name || "", nonce: String(j.nonce || ""), pic: cleanPic(String(j.picture || "").replace(/=s\d+(-c)?$/, "=s192-c"))};
    }
    if (provider === "telegram") {   // Mini App: token = Telegram.WebApp.initData, signed by the bot token (https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app)
      if (!TG_BOT_TOKEN) return null;
      const sp = new URLSearchParams(token), hash = sp.get("hash") || ""; sp.delete("hash");
      const check = [...sp.entries()].map(([k, v]) => k + "=" + v).sort().join("\n");
      const secret = crypto.createHmac("sha256", "WebAppData").update(TG_BOT_TOKEN).digest(), want = crypto.createHmac("sha256", secret).update(check).digest("hex");
      if (hash.length !== want.length || !crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(want))) return null;
      if (Date.now() / 1000 - (+sp.get("auth_date") || 0) > 86400) return null;   // a day-old launch is stale
      const u = JSON.parse(sp.get("user") || "{}"); if (!u.id) return null;
      return {sub: String(u.id), name: u.first_name || u.username || "", wp: !!u.allows_write_to_pm, lang: String(u.language_code || ""), pic: cleanPic(u.photo_url)};
    }
    if (provider === "facebook") {
      if (!FB_APP_ID || !FB_APP_SECRET) return null;
      const d = await (await fetch(`${FB_GRAPH_URL}/debug_token?input_token=${encodeURIComponent(token)}&access_token=${FB_APP_ID}|${FB_APP_SECRET}`)).json();
      if (!d.data || !d.data.is_valid || String(d.data.app_id) !== FB_APP_ID || !d.data.user_id) return null;
      let name = ""; try { name = (await (await fetch(FB_GRAPH_URL + "/me?fields=first_name&access_token=" + encodeURIComponent(token))).json()).first_name || ""; } catch (e) {}
      return {sub: String(d.data.user_id), name};
    }
  } catch (e) { console.error("auth verify failed:", e.message); }
  return null;
}

// ---------------------------------------------------------------- sign-in in the phone's own browser (the Android app)
// Google and Facebook refuse to sign players in inside an app's embedded WebView (and their pop-up windows never reach the app), so the app opens a Chrome tab:
//   app: POST /api/auth/begin {provider, s: <state>, c: <sha256 of a secret v the app keeps>} (the server remembers the request - so nothing depends on which arrives first, the app's polling or the browser's page load, even when the server has to wake up),
//        then opens GET /auth/<google|facebook>/start?s=<state> in a Chrome tab  ->  302 to Google (id_token) / Facebook (token) with redirect_uri = <server>/auth/done
//   /auth/done (a small page): reads the token from the URL fragment, POST /api/auth/stash {s, provider, token} (verified here at once), then sends the player back to the app (royalbilliard8://auth)
//   app: polls POST /api/auth/claim {s, v}: the token is handed over ONCE, and only to whoever knows v (the deep link carries nothing). The app then logs in with it like the web page does (/api/auth/login).
const authPend = new Map();   // state -> {c: challenge, t: created, provider, token, denied}
const AUTH_STATE_RE = /^[A-Za-z0-9_-]{20,64}$/, AUTH_CH_RE = /^[A-Za-z0-9_-]{43}$/, AUTH_BASE = (process.env.RENDER_EXTERNAL_URL || APP_URL).replace(/\/$/, "");   // AUTH_BASE + "/auth/done" is the redirect address to register at Google and at Facebook
function authPendGc() { const now = Date.now(); for (const [k, p] of authPend) if (now - p.t > 10 * 60000) authPend.delete(k); }
setInterval(authPendGc, 60000).unref();
function authStart(req, res, url) {
  const provider = url.pathname.split("/")[2], s = url.searchParams.get("s") || "", p = AUTH_STATE_RE.test(s) && authPend.get(s);
  const bad = (code, msg) => { res.writeHead(code, {"Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store"}); res.end(msg); };
  if (limited(req, "authstart", 30)) return bad(429, "slow down");
  if (!p || p.provider !== provider) return bad(400, "This sign-in request has expired. Go back to the game and try again.");
  const ru = encodeURIComponent(AUTH_BASE + "/auth/done");
  const loc = provider === "google"
    ? `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(GOOGLE_CLIENT_ID)}&redirect_uri=${ru}&response_type=id_token&scope=${encodeURIComponent("openid profile")}&nonce=${s}&state=${s}&prompt=select_account`
    : `https://www.facebook.com/v19.0/dialog/oauth?client_id=${encodeURIComponent(FB_APP_ID)}&redirect_uri=${ru}&response_type=token&scope=public_profile&state=${s}`;
  res.writeHead(302, {Location: loc, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer"}); res.end();
}
const AUTH_DONE_PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Royal Billiard 8</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#06122e;color:#fff;font:18px/1.4 system-ui,sans-serif;text-align:center}main{max-width:420px;padding:24px}#i{font-size:58px}h1{font-size:26px;margin:.2em 0;color:#ffe27a}a.b{display:inline-block;margin-top:18px;padding:14px 26px;border-radius:14px;background:linear-gradient(#ffc83e,#ee8200);color:#fff;font-weight:800;text-decoration:none}</style></head>
<body><main><div id="i">⏳</div><h1 id="h">Royal Billiard 8</h1><p id="p"></p><a class="b" id="a" href="royalbilliard8://auth" hidden></a></main>
<script>
(function () {
  var L = (navigator.language || "en").slice(0, 2), D = {
    uz: ["Tayyor!", "Kirish tugadi. O'yinga qayting.", "O'yinga qaytish", "Kirish bekor qilindi.", "Xatolik. O'yinga qaytib, qaytadan urinib ko'ring."],
    ru: ["Готово!", "Вход выполнен. Вернитесь в игру.", "Вернуться в игру", "Вход отменён.", "Ошибка. Вернитесь в игру и попробуйте ещё раз."],
    en: ["Done!", "You are signed in. Go back to the game.", "Back to the game", "Sign-in cancelled.", "Something went wrong. Go back to the game and try again."]
  }, T = D[L] || D.en, $ = function (id) { return document.getElementById(id); };
  var q = new URLSearchParams((location.hash || "").slice(1) + "&" + (location.search || "").slice(1)), s = q.get("state") || "", tok = q.get("id_token") || q.get("access_token") || "", err = q.get("error") || "";
  try { history.replaceState(null, "", location.pathname); } catch (e) {}   // the token does not stay in the browser's history
  function show(icon, h, p, back) { $("i").textContent = icon; $("h").textContent = h; $("p").textContent = p || ""; if (back) { $("a").textContent = T[2]; $("a").hidden = false; setTimeout(function () { location.href = "royalbilliard8://auth"; }, 700); } }
  if (!s || (!tok && !err)) return show("⚠️", "Royal Billiard 8", T[4], false);
  fetch("/api/auth/stash", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({s: s, provider: q.get("id_token") ? "google" : "facebook", token: tok, error: err})})
    .then(function (r) { if (!r.ok) throw 0; show(err ? "✖" : "✅", err ? T[3] : T[0], err ? "" : T[1], true); })
    .catch(function () { show("⚠️", "Royal Billiard 8", T[4], true); });
})();
</script></body></html>`;

function auth(req) {
  const h = req.headers.authorization || "";
  const m = /^Bearer ([\w-]+):([\w-]+)$/.exec(h);
  if (!m) return null;
  const u = db.users[m[1]];
  if (!u || m[2].length !== u.token.length || !crypto.timingSafeEqual(Buffer.from(u.token), Buffer.from(m[2]))) return null;
  u.lastSeen = Date.now();
  return u;
}
// tiny per-IP rate limiter
const buckets = new Map();
function limited(req, key, perMin) {
  const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  const k = key + ip, now = Date.now(), b = buckets.get(k) || {n: 0, t: now};
  if (now - b.t > 60000) { b.n = 0; b.t = now; }
  b.n++; buckets.set(k, b);
  return b.n > perMin;
}
setInterval(() => buckets.clear(), 10 * 60000);

// ---------------------------------------------------------------- leaderboard cache (per scope, 20 s)
const lbCache = new Map();
const recoverTries = new Map();
function board(key, filter) {
  const c = lbCache.get(key);
  if (c && Date.now() - c.at < 20000) return c.list;
  const w = curWeek();
  const wk = u => u.week === w ? u.weekWon || 0 : 0;
  const list = Object.values(db.users).filter(filter).sort((a, b) => wk(b) - wk(a) || b.won - a.won || b.level - a.level);
  lbCache.set(key, {at: Date.now(), list});
  return list;
}
function geoCountry(req) {   // set by some hosts / CDNs (Cloudflare, Vercel…); Render doesn't, so the client also sends it
  return cleanCountry(req.headers["cf-ipcountry"] || req.headers["x-vercel-ip-country"] || req.headers["x-country-code"]);
}

// ---------------------------------------------------------------- friend requests + direct messages between friends
// A friendship needs the other player's yes: a request waits in the other player's frIn (and in the sender's frOut) until it is accepted
// (both become friends, the sender is told once) or refused (nothing is said; the same player cannot ask again for a week).
const FRIENDS_MAX = 500, FR_IN_MAX = 100, FR_OUT_MAX = 60, FR_PER_DAY = 40, FR_COOLDOWN = 7 * 864e5, DM_KEEP = 80, DM_LEN = 200, DM_TTL = 60 * 864e5;
const dmKey = (a, b) => a < b ? a + "_" + b : b + "_" + a;
const isFriend = (a, b) => a.friends.includes(b.id) && b.friends.includes(a.id);
function dropReq(a, b) {   // forget any request between the two players (both ways)
  for (const [x, y] of [[a, b], [b, a]]) { x.frIn = (x.frIn || []).filter(r => r.id !== y.id); x.frOut = (x.frOut || []).filter(id => id !== y.id); }
}
function makeFriends(a, b) {
  if (!a.friends.includes(b.id)) a.friends.push(b.id);
  if (!b.friends.includes(a.id)) b.friends.push(a.id);
  dropReq(a, b); markDirty();
}
function tellAccepted(to, who) {   // the player who asked hears (once, on the next sync / poll) that the request was accepted
  to.frAcc = (to.frAcc || []).filter(x => x.id !== who.id).concat({id: who.id, name: who.name, at: Date.now()}).slice(-20); markDirty();
  wsSend(clients.get(to.id), {t: "frok", from: who.name, fromId: who.id});
  tgPush(to, "fracc", {name: who.name}, {start: "fr", key: "fracc:" + who.id, gap: 864e5});
}
function friendRequest(u, f) {   // u asks f to be friends
  if (!f) return [404, {error: "code_not_found"}];
  if (f.id === u.id) return [400, {error: "own_code"}];
  if (isFriend(u, f)) return {ok: true, already: true, friend: publicUser(f)};
  if (f.prefs && f.prefs.allowFriend === false) return [403, {error: "friends_closed"}];
  if (u.friends.length >= FRIENDS_MAX) return [400, {error: "friends_full"}];
  if ((u.frIn || []).some(r => r.id === f.id)) {   // they have already asked me: asking back is a yes
    if (f.friends.length >= FRIENDS_MAX) return [400, {error: "friends_full"}];
    makeFriends(u, f); tellAccepted(f, u);
    return {ok: true, accepted: true, friend: publicUser(f)};
  }
  if ((f.frIn || []).some(r => r.id === u.id)) return {ok: true, pending: true, again: true, friend: publicUser(f)};
  const rej = f.frRej && f.frRej[u.id];
  if (rej && Date.now() - rej < FR_COOLDOWN) return {ok: true, pending: true, friend: publicUser(f)};   // they refused lately: nothing reaches them, nothing is said
  const d = today(); if (!u.frDay || u.frDay.d !== d) u.frDay = {d, n: 0};
  if (u.frDay.n >= FR_PER_DAY) return [429, {error: "too_many_requests"}];
  u.frDay.n++;
  f.frIn = (f.frIn || []).concat({id: u.id, at: Date.now()}).slice(-FR_IN_MAX);
  u.frOut = (u.frOut || []).filter(id => id !== f.id).concat(f.id).slice(-FR_OUT_MAX);
  markDirty();
  wsSend(clients.get(f.id), {t: "frreq", from: u.name, fromId: u.id});
  tgPush(f, "frreq", {name: u.name}, {start: "fr", key: "frreq:" + u.id, gap: 864e5});
  return {ok: true, pending: true, friend: publicUser(f)};
}
function dmUnread(u, f) {   // messages from f that u has not seen yet
  const arr = db.dms[dmKey(u.id, f.id)]; if (!arr || !arr.length) return 0;
  const seen = (u.dmSeen || {})[f.id] || 0; let n = 0;
  for (let i = arr.length - 1; i >= 0 && arr[i].at > seen; i--) if (arr[i].f === f.id) n++;
  return n;
}
function notifyInfo(u) {   // what the page polls for: requests waiting, accepted requests (consumed), unread messages, fresh play invitations
  const acc = u.frAcc || []; if (acc.length) { u.frAcc = []; markDirty(); }
  const dmBy = {}, dmFrom = []; let dm = 0;
  for (const id of u.friends) {
    const f = db.users[id]; if (!f) continue;
    const n = dmUnread(u, f); if (!n) continue;
    const arr = db.dms[dmKey(u.id, id)] || []; dmBy[id] = n; dm += n; dmFrom.push({id, name: f.name, n, at: arr.length ? arr[arr.length - 1].at : 0});
  }
  dmFrom.sort((a, b) => b.at - a.at);
  const now = Date.now();
  return {
    frIn: (u.frIn || []).slice(-20).map(r => { const x = db.users[r.id]; return x ? {id: x.id, name: x.name, avatar: x.avatar, frame: x.frame || 0, level: x.level, country: x.country || "", at: r.at} : null; }).filter(Boolean),
    frAcc: acc, dm, dmBy, dmFrom: dmFrom.slice(0, 10),
    ch: (u.inbox || []).filter(m => m.kind === "challenge" && now - (m.at || 0) < 10 * 60e3).map(m => ({from: m.from, code: m.code, city: m.city, ...(m.game ? {game: m.game} : {}), at: m.at})),   // (game: an invitation to the room of a board / arcade game)
  };
}
function pruneDms() {   // threads nobody has written in for two months go away
  const now = Date.now();
  for (const [k, arr] of Object.entries(db.dms || {})) if (!arr.length || now - arr[arr.length - 1].at > DM_TTL) { delete db.dms[k]; markDirty(); }
}
setInterval(pruneDms, 6 * 3600e3);

// ---------------------------------------------------------------- shared shots (the replay window's "Share", Nov 23): a player shares a shot: the ball positions of the replay (a few KB, 60 frames a second at most 10 s,
// Int16 in 1/16 px, deflated by the phone) are kept for 30 days and the Telegram / web link opens them in the game of whoever gets it. At most REPLAY_MAX are kept (the oldest go first).
const REPLAY_TTL = 30 * 86400e3, REPLAY_MAX = 400, REPLAY_PER_HOUR = 30, REPLAY_PER_DAY = 120, replayLog = new Map();   // replayLog: user id -> the times of his last uploads (memory only)
const REPLAY_ID = /^[A-Za-z0-9]{6,12}$/;
function pruneReplays() {
  const all = db.replays = db.replays || {}, now = Date.now();
  for (const id of Object.keys(all)) if (now - all[id].at > REPLAY_TTL) { delete all[id]; markDirty(); }
  const ids = Object.keys(all);
  if (ids.length > REPLAY_MAX) { ids.sort((a, b) => all[a].at - all[b].at).slice(0, ids.length - REPLAY_MAX).forEach(id => delete all[id]); markDirty(); }
}
setInterval(pruneReplays, 6 * 3600e3);
const replayNewId = () => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; let s = ""; for (const x of crypto.randomBytes(10)) s += A[x % A.length]; return s; };
const replayStr = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, "").slice(0, n);

// ---------------------------------------------------------------- messages from the Telegram bot (friend requests, answers, chat messages, play invitations)
// A player who signed in through the Mini App has their Telegram id in auth.telegram (it is also their chat id with the bot). The bot may write to them once they
// allowed it (Telegram's own pop-up in the app, or /start in the bot chat). A message goes out only while the player is away from the game (the page keeps lastSeen
// fresh), at most PUSH_DAY a day, one per sender per few minutes, and never after the player turned them off (Settings, or /stop in the bot chat).
// The bot never relays what a player typed (chat text stays in the game); it only names the sender. PUSH_IDLE_MS / PUSH_DAY can be overridden by environment variables (only the tests do).
const PUSH_IDLE_MS = +process.env.PUSH_IDLE_MS || 90e3, PUSH_DAY = +process.env.PUSH_DAY || 15, PUSH_BLOCK_MS = 3 * 864e5;
const PUSH_LANGS = {   // kind -> [message, button]; {n} = the sender's name
  uz: {frreq: ["👥 <b>{n}</b> sizni do'stlikka taklif qildi!", "Ko'rish"], fracc: ["✅ <b>{n}</b> do'stlik taklifingizni qabul qildi!", "Do'stlar"], dm: ["💬 <b>{n}</b> sizga xabar yubordi!", "Javob yozish"], play: ["⚔️ <b>{n}</b> sizni o'yinga chaqirdi!", "Qo'shilish"],
    start: ["🎱 <b>Royal Billiard 8</b> ga xush kelibsiz!\nDo'stlik so'rovlari, xabarlar va o'yin takliflari haqida shu yerda xabar beraman. O'chirish: /stop", "O'ynash"], stop: ["🔕 Bildirishnomalar o'chirildi. Qayta yoqish uchun /start ni yuboring.", ""]},
  en: {frreq: ["👥 <b>{n}</b> sent you a friend request!", "View"], fracc: ["✅ <b>{n}</b> accepted your friend request!", "Friends"], dm: ["💬 <b>{n}</b> sent you a message!", "Reply"], play: ["⚔️ <b>{n}</b> invited you to play!", "Join"],
    start: ["🎱 Welcome to <b>Royal Billiard 8</b>!\nI'll let you know here about friend requests, messages and game invitations. Turn off: /stop", "Play"], stop: ["🔕 Notifications are off. Send /start to turn them back on.", ""]},
  ru: {frreq: ["👥 <b>{n}</b> хочет подружиться с вами!", "Открыть"], fracc: ["✅ <b>{n}</b> принял(а) ваш запрос в друзья!", "Друзья"], dm: ["💬 <b>{n}</b> прислал(а) вам сообщение!", "Ответить"], play: ["⚔️ <b>{n}</b> зовёт вас сыграть!", "Присоединиться"],
    start: ["🎱 Добро пожаловать в <b>Royal Billiard 8</b>!\nЯ буду сообщать здесь о запросах в друзья, сообщениях и приглашениях в игру. Отключить: /stop", "Играть"], stop: ["🔕 Уведомления отключены. Чтобы включить снова, отправьте /start.", ""]},
  tr: {frreq: ["👥 <b>{n}</b> sana arkadaşlık isteği gönderdi!", "Görüntüle"], fracc: ["✅ <b>{n}</b> arkadaşlık isteğini kabul etti!", "Arkadaşlar"], dm: ["💬 <b>{n}</b> sana mesaj gönderdi!", "Yanıtla"], play: ["⚔️ <b>{n}</b> seni oyuna davet etti!", "Katıl"],
    start: ["🎱 <b>Royal Billiard 8</b>'e hoş geldin!\nArkadaşlık istekleri, mesajlar ve oyun davetleri için burada haber vereceğim. Kapatmak için: /stop", "Oyna"], stop: ["🔕 Bildirimler kapatıldı. Tekrar açmak için /start gönder.", ""]},
  es: {frreq: ["👥 ¡<b>{n}</b> te envió una solicitud de amistad!", "Ver"], fracc: ["✅ ¡<b>{n}</b> aceptó tu solicitud de amistad!", "Amigos"], dm: ["💬 ¡<b>{n}</b> te envió un mensaje!", "Responder"], play: ["⚔️ ¡<b>{n}</b> te invitó a jugar!", "Unirse"],
    start: ["🎱 ¡Bienvenido a <b>Royal Billiard 8</b>!\nTe avisaré aquí de solicitudes de amistad, mensajes e invitaciones a jugar. Desactivar: /stop", "Jugar"], stop: ["🔕 Notificaciones desactivadas. Envía /start para volver a activarlas.", ""]},
  pt: {frreq: ["👥 <b>{n}</b> enviou um pedido de amizade!", "Ver"], fracc: ["✅ <b>{n}</b> aceitou seu pedido de amizade!", "Amigos"], dm: ["💬 <b>{n}</b> enviou uma mensagem para você!", "Responder"], play: ["⚔️ <b>{n}</b> convidou você para jogar!", "Entrar"],
    start: ["🎱 Bem-vindo ao <b>Royal Billiard 8</b>!\nAviso você aqui sobre pedidos de amizade, mensagens e convites para jogar. Desativar: /stop", "Jogar"], stop: ["🔕 Notificações desativadas. Envie /start para ativá-las novamente.", ""]},
  fr: {frreq: ["👥 <b>{n}</b> t'a envoyé une demande d'ami !", "Voir"], fracc: ["✅ <b>{n}</b> a accepté ta demande d'ami !", "Amis"], dm: ["💬 <b>{n}</b> t'a envoyé un message !", "Répondre"], play: ["⚔️ <b>{n}</b> t'invite à jouer !", "Rejoindre"],
    start: ["🎱 Bienvenue dans <b>Royal Billiard 8</b> !\nJe te préviens ici des demandes d'ami, messages et invitations à jouer. Désactiver : /stop", "Jouer"], stop: ["🔕 Notifications désactivées. Envoie /start pour les réactiver.", ""]},
  de: {frreq: ["👥 <b>{n}</b> hat dir eine Freundschaftsanfrage geschickt!", "Ansehen"], fracc: ["✅ <b>{n}</b> hat deine Freundschaftsanfrage angenommen!", "Freunde"], dm: ["💬 <b>{n}</b> hat dir eine Nachricht geschickt!", "Antworten"], play: ["⚔️ <b>{n}</b> lädt dich zum Spielen ein!", "Beitreten"],
    start: ["🎱 Willkommen bei <b>Royal Billiard 8</b>!\nHier sage ich dir Bescheid bei Freundschaftsanfragen, Nachrichten und Spieleinladungen. Ausschalten: /stop", "Spielen"], stop: ["🔕 Benachrichtigungen ausgeschaltet. Sende /start, um sie wieder einzuschalten.", ""]},
  id: {frreq: ["👥 <b>{n}</b> mengirim permintaan pertemanan!", "Lihat"], fracc: ["✅ <b>{n}</b> menerima permintaan pertemananmu!", "Teman"], dm: ["💬 <b>{n}</b> mengirim pesan untukmu!", "Balas"], play: ["⚔️ <b>{n}</b> mengajakmu bermain!", "Gabung"],
    start: ["🎱 Selamat datang di <b>Royal Billiard 8</b>!\nAku akan memberi tahu di sini tentang permintaan pertemanan, pesan, dan ajakan bermain. Matikan: /stop", "Main"], stop: ["🔕 Notifikasi dimatikan. Kirim /start untuk menyalakannya lagi.", ""]},
  ar: {frreq: ["👥 أرسل لك <b>{n}</b> طلب صداقة!", "عرض"], fracc: ["✅ قبل <b>{n}</b> طلب صداقتك!", "الأصدقاء"], dm: ["💬 أرسل لك <b>{n}</b> رسالة!", "رد"], play: ["⚔️ دعاك <b>{n}</b> للعب!", "انضمام"],
    start: ["🎱 أهلاً بك في <b>Royal Billiard 8</b>!\nسأخبرك هنا بطلبات الصداقة والرسائل ودعوات اللعب. للإيقاف: /stop", "العب"], stop: ["🔕 تم إيقاف الإشعارات. أرسل /start لتشغيلها مجددًا.", ""]},
  hi: {frreq: ["👥 <b>{n}</b> ने आपको दोस्ती का अनुरोध भेजा!", "देखें"], fracc: ["✅ <b>{n}</b> ने आपका दोस्ती का अनुरोध स्वीकार किया!", "दोस्त"], dm: ["💬 <b>{n}</b> ने आपको संदेश भेजा!", "जवाब दें"], play: ["⚔️ <b>{n}</b> ने आपको खेलने बुलाया!", "जुड़ें"],
    start: ["🎱 <b>Royal Billiard 8</b> में आपका स्वागत है!\nदोस्ती के अनुरोध, संदेश और खेल के निमंत्रण की जानकारी मैं यहीं दूँगा। बंद करने के लिए: /stop", "खेलें"], stop: ["🔕 सूचनाएँ बंद हो गईं। फिर चालू करने के लिए /start भेजें।", ""]},
  ko: {frreq: ["👥 <b>{n}</b>님이 친구 요청을 보냈어요!", "보기"], fracc: ["✅ <b>{n}</b>님이 친구 요청을 수락했어요!", "친구"], dm: ["💬 <b>{n}</b>님이 메시지를 보냈어요!", "답장"], play: ["⚔️ <b>{n}</b>님이 게임에 초대했어요!", "참여"],
    start: ["🎱 <b>Royal Billiard 8</b>에 오신 것을 환영합니다!\n친구 요청, 메시지, 게임 초대를 여기서 알려드릴게요. 끄기: /stop", "플레이"], stop: ["🔕 알림이 꺼졌어요. 다시 켜려면 /start 를 보내세요.", ""]},
  ja: {frreq: ["👥 <b>{n}</b>さんからフレンドリクエストが届きました!", "見る"], fracc: ["✅ <b>{n}</b>さんがフレンドリクエストを承認しました!", "フレンド"], dm: ["💬 <b>{n}</b>さんからメッセージが届きました!", "返信"], play: ["⚔️ <b>{n}</b>さんが対戦に招待しました!", "参加"],
    start: ["🎱 <b>Royal Billiard 8</b> へようこそ!\nフレンドリクエスト、メッセージ、対戦の招待をここでお知らせします。オフにする: /stop", "プレイ"], stop: ["🔕 通知をオフにしました。もう一度オンにするには /start を送ってください。", ""]},
  zh: {frreq: ["👥 <b>{n}</b> 向你发送了好友请求!", "查看"], fracc: ["✅ <b>{n}</b> 通过了你的好友请求!", "好友"], dm: ["💬 <b>{n}</b> 给你发来了一条消息!", "回复"], play: ["⚔️ <b>{n}</b> 邀请你来一局!", "加入"],
    start: ["🎱 欢迎来到 <b>Royal Billiard 8</b>!\n好友请求、消息和游戏邀请我会在这里通知你。关闭通知:/stop", "开始游戏"], stop: ["🔕 通知已关闭。发送 /start 可重新开启。", ""]},
};
const PUSH_ALIAS = {uk: "ru", be: "ru", kk: "ru", ky: "ru", tg: "ru", az: "tr"};   // Telegram language codes close to one of ours
function pushLang(u, hint) {   // the language the player plays in (the page tells us), else their Telegram language, else English
  for (const c of [u && u.lang, u && u.tg && u.tg.lang, hint]) { const l = String(c || "").slice(0, 2).toLowerCase(); if (PUSH_LANGS[l]) return l; if (PUSH_ALIAS[l]) return PUSH_ALIAS[l]; }
  return "en";
}
const pushGap = new Map(), pushDay = new Map();   // "player|key" -> time of the last message; player -> {day, count}
setInterval(() => { const cut = Date.now() - 864e5, d = today(); for (const [k, t] of pushGap) if (t < cut) pushGap.delete(k); for (const [k, v] of pushDay) if (v.d !== d) pushDay.delete(k); }, 3600e3);
const hesc = s => String(s).replace(/[&<>]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;"}[c]));
const userByTg = id => Object.values(db.users).find(x => x.auth && x.auth.telegram === String(id));
function tgPush(to, kind, vars, o = {}) {   // o: {start: what the button opens (default: the Friends screen), key + gap: one message per key per gap ms, force: skip the "away" and gap checks}
  if (!TG_BOT_TOKEN || !to || !to.auth || !to.auth.telegram) return false;
  if ((to.prefs && to.prefs.notifyTg === false) || (to.tg && to.tg.off)) return false;
  const now = Date.now(), gk = to.id + "|" + (o.key || kind);
  if (to.tg && to.tg.no && now - to.tg.no < PUSH_BLOCK_MS) return false;   // Telegram refused the bot lately (blocked, or never allowed)
  if (!o.force) {
    if (clients.has(to.id) || now - (to.lastSeen || 0) < PUSH_IDLE_MS) return false;   // in the game right now: the game shows its own pop-ups
    if (o.gap && now - (pushGap.get(gk) || 0) < o.gap) return false;
  }
  const d = today(); let c = pushDay.get(to.id); if (!c || c.d !== d) pushDay.set(to.id, c = {d, n: 0});
  if (c.n >= PUSH_DAY) return false;
  c.n++; pushGap.set(gk, now);
  const [tpl, btn] = PUSH_LANGS[pushLang(to)][kind];
  const nm = hesc(String(vars.name || "").replace(/[@#$\/\\.:+<>&]/g, " ").replace(/\s+/g, " ").trim().slice(0, 24) || "?");   // nothing a player typed may turn into a link, a mention, a command or a phone number in the bot's message (and chat text itself is never sent)
  const body = {chat_id: to.auth.telegram, text: tpl.replace("{n}", () => nm), parse_mode: "HTML", disable_web_page_preview: true};
  if (btn && /^https:\/\/t\.me\//.test(TG_APP_LINK)) {
    const sp = o.start === undefined ? "fr" : o.start;
    body.reply_markup = {inline_keyboard: [[{text: btn, url: TG_APP_LINK + (sp ? (TG_APP_LINK.includes("?") ? "&" : "?") + "startapp=" + sp : "")}]]};
    if (kind === "start") body.reply_markup.inline_keyboard.push([{text: CHAN_BTN[pushLang(to)] || CHAN_BTN.en, url: TG_CHANNEL}]);
  }
  tgApi("sendMessage", body).catch(e => {
    if (/blocked|can't initiate|chat not found|deactivated|forbidden/i.test(e.message)) { to.tg = {...(to.tg || {}), no: Date.now()}; markDirty(); }
    else console.error("tg push:", e.message);
  });
  return true;
}
const SRC_RE = /^c_[A-Za-z0-9_-]{1,24}$/;
function srcStart(name, tgId) {   // the ad link led to the bot (t.me/<bot>?start=c_NAME): count each Telegram id once per source
  db.meta = db.meta || {}; const all = db.meta.src = db.meta.src || {}, r = all[name] = all[name] || {opens: 0, fresh: 0, first: Date.now()}, id = String(tgId);
  r.st = r.st || {}; r.last = Date.now();
  if (!r.st[id] && Object.keys(r.st).length < 5000) { r.st[id] = 1; r.starts = (r.starts | 0) + 1; }
  markDirty();
}
function srcStats() { return Object.entries((db.meta || {}).src || {}).map(([n, r]) => ({src: n, botStarts: r.starts | 0, newPlayers: r.fresh, opens: r.opens, last: new Date(r.last).toISOString()})).sort((a, b) => b.newPlayers - a.newPlayers || b.botStarts - a.botStarts); }
// ---------------------------------------------------------------- the game's public channel: 3+ posts a day from the bank (channel_bank.json + the older channel_posts.json)
// Opt-in: CHANNEL_AUTOPOST=1 on the server, and the bot must be an administrator of the channel with the right to post messages. The bot's own token does the posting; nothing else is needed.
// When and what goes out is decided by chan_plan.js (slots in Tashkent time, kinds of posts, no repeats until a whole list has gone out); this part keeps the state (db.meta.chan) and talks to Telegram.
// Settings (all optional): CHAN_SLOTS="10:00,14:00,20:30" or CHAN_PER_DAY=3 (1-6), CHAN_JITTER_MIN=15, CHAN_GAP_MIN=45, CHAN_END=22:45, CHAN_MAX_DAY, CHAN_SILENT=1 (only the first post of a day makes a sound).
const plan = require("./chan_plan");
const CHAN_ID = "@" + TG_CHANNEL.split("/").pop(), CHAN_ON = /^(1|true|yes)$/i.test(process.env.CHANNEL_AUTOPOST || "");
const readJson = (f, dflt) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), "utf8")); } catch (e) { console.error(f + ":", e.message); return dflt; } };
const CHAN_POSTS = readJson("channel_posts.json", []);   // the first list (it used to go out one by one): part of the bank now, ids L00...
const CHAN_OPT = plan.options(process.env);
const chanHas = f => fs.existsSync(path.join(__dirname, "channel", path.basename(f)));
const chanPic = (img, id) => { if (img && /^b_/.test(path.basename(img))) return null; const b = img ? "b_" + path.basename(img) : "b_a_" + id + ".jpg"; return chanHas(b) ? b : null; };   // the banner of a post (tools/build_channel_banners.js): b_<picture>.jpg, or b_a_<id>.jpg
const CHAN_BANK = plan.makeBank(readJson("channel_bank.json", []), CHAN_POSTS, {hasImg: chanHas, pic: chanPic});
if (CHAN_BANK.problems.length) console.error("channel bank:", CHAN_BANK.problems.length, "problems:", CHAN_BANK.problems.slice(0, 12).join(" | "));
const chanNow = () => Date.now() + (+process.env.CHAN_TIME_SHIFT_MS || 0);   // the shift is for tests only
const chanState = () => { db.meta = db.meta || {}; return db.meta.chan = db.meta.chan || {i: 0, next: 0, last: 0, err: "", errAt: 0}; };
const chanLink = cat => /^https:\/\/t\.me\//.test(TG_APP_LINK) ? TG_APP_LINK.split("?")[0] + "?startapp=c_ch_" + cat : "";   // every kind of post has its own ad name: /src shows which kind brings players
// Errors of the channel (the owner, Dec 6: "Botga habar kelibdi lekin kanalga 10da post tashalgan" = the bot told him "Kanalga post yuborilmadi: fetch failed. Botni kanalga administrator qiling" while the post went out ten minutes later by itself).
// The old text asked for an administrator for ANY error; "fetch failed" is the NETWORK (DNS, a reset or closed socket, a timeout: the first request after a cold start of a sleeping free instance often fails), not a missing right.
// Now: a request that failed on the network is tried again at once (CHAN_RETRY_MS: 3 s, 10 s, 30 s, 60 s) - only what never reached Telegram (or what Telegram refused with "too many requests"); a request that timed out may have been delivered, so it is
// left to the slot's own retry (CHAN_AGAIN_MS, 10 minutes). The owner is told about a network failure only when it lasts CHAN_ALERT_AFTER_MS (30 minutes), about a refusal of Telegram at once (with the administrator advice only when it is about rights),
// and he is told when it passed. The text of an error now carries the reason ("fetch failed (UND_ERR_SOCKET: other side closed)"). All three can be shortened by environment variables (only the tests do).
const CHAN_RETRY = String(process.env.CHAN_RETRY_MS || "3000,10000,30000,60000").split(",").map(Number).filter(x => x >= 0), CHAN_AGAIN_MS = +process.env.CHAN_AGAIN_MS || 10 * 60e3;
const CHAN_ALERT_AFTER_MS = process.env.CHAN_ALERT_AFTER_MS !== undefined && process.env.CHAN_ALERT_AFTER_MS !== "" ? +process.env.CHAN_ALERT_AFTER_MS : 30 * 60e3;
const SAFE_NET = /^(EAI_AGAIN|ENOTFOUND|ECONNREFUSED|ECONNRESET|ENETUNREACH|EHOSTUNREACH|EPIPE|UND_ERR_CONNECT_TIMEOUT|UND_ERR_SOCKET)$/;   // the request did not reach Telegram (or its socket was already closed)
let chanLadder = CHAN_RETRY;
const netCode = e => { const c = e && e.cause; return !c ? "" : String(c.code || (Array.isArray(c.errors) && c.errors[0] && c.errors[0].code) || ""); };
function errText(e) {   // "fetch failed" alone says nothing: add what undici knew
  const m = String((e && e.message) || e), c = e && e.cause; if (!c) return m;
  const code = netCode(e), cm = String(c.message || (Array.isArray(c.errors) && c.errors[0] && c.errors[0].message) || "");
  return `${m} (${[code, cm && cm !== code ? cm : ""].filter(Boolean).join(": ") || "no detail"})`;
}
function chanErrKind(e) {   // "net": the server could not reach Telegram (or Telegram was busy): it passes by itself; "rights": Telegram says the bot may not post there; "other"
  const m = String((e && e.message) || e), code = netCode(e);
  if (e && (e.name === "TimeoutError" || e.name === "AbortError")) return "net";
  if (m === "fetch failed" || /^(EAI_AGAIN|ENOTFOUND|ECONNREFUSED|ECONNRESET|ENETUNREACH|EHOSTUNREACH|EPIPE|ETIMEDOUT|UND_ERR_[A-Z_]+)$/.test(code)) return "net";
  if (e && (e.tgCode === 429 || e.tgCode >= 500)) return "net";
  if ((e && (e.tgCode === 401 || e.tgCode === 403)) || /chat not found|not enough rights|have no rights|not a member|was kicked|write_forbidden|admin_required|peer_id_invalid|forbidden|unauthorized/i.test(m)) return "rights";
  return "other";
}
const chanSafeRetry = e => !!e && (e.tgCode === 429 ? +e.retryAfter <= 60 : e.message === "fetch failed" && SAFE_NET.test(netCode(e)));
async function chanRetry(fn) {   // one request of the channel; the waits come from chanLadder (the owner's /chan now waits for the answer: a short one)
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) {
      if (i >= chanLadder.length || !chanSafeRetry(e)) throw e;
      const wait = e.tgCode === 429 ? Math.max(chanLadder[i], (+e.retryAfter + 0.5) * 1000) : chanLadder[i];
      console.error(`chan: ${errText(e)}: trying again in ${Math.round(wait / 100) / 10} s`); await new Promise(r => setTimeout(r, wait));
    }
  }
}
const chanTg = (method, body) => chanRetry(() => tgApi(method, body, 25e3));
async function chanPhoto(chat, file, caption, markup, quiet) {   // sendPhoto with the picture uploaded from disk (multipart); tgPhoto below is the receipt one
  const bytes = fs.readFileSync(file);
  return chanRetry(async () => {
    const fd = new FormData(); fd.append("chat_id", chat); fd.append("caption", caption); fd.append("parse_mode", "HTML"); fd.append("disable_notification", quiet ? "true" : "false");
    if (markup) fd.append("reply_markup", JSON.stringify(markup));
    fd.append("photo", new Blob([bytes], {type: "image/jpeg"}), path.basename(file));
    const r = await fetch(`${process.env.TG_API_BASE || "https://api.telegram.org"}/bot${TG_BOT_TOKEN}/sendPhoto`, {method: "POST", body: fd, signal: AbortSignal.timeout(60e3)});
    const j = await r.json().catch(() => ({}));
    if (!j.ok) { const e = new Error(`sendPhoto: ${j.description || r.status}`); e.tgCode = j.error_code || r.status; e.retryAfter = j.parameters && j.parameters.retry_after; throw e; }
    return j.result;
  });
}
async function chanPoll(f, common, kb) {   // a poll or a quiz poll (the right answer and a short explanation show after the vote)
  const body = {...common, question: f.question, options: f.options, is_anonymous: true};
  if (f.kind === "quiz") Object.assign(body, {type: "quiz", correct_option_id: f.correct, explanation: f.explanation});
  const c = chanState();
  if (kb && c.pollKb !== false) { try { return await chanTg("sendPoll", {...body, reply_markup: kb}); } catch (e) { if (!/markup|button|keyboard/i.test(e.message)) throw e; c.pollKb = false; markDirty(); } }   // a poll that refuses the Play button is sent without it from now on
  return chanTg("sendPoll", body);
}
async function chanSendItem(it, cat, quiet) {   // it: a post of the bank, or {html: {uz, en}} (the data posts, already escaped)
  const qz = it.quiz && it.id && /^Q[0-9]+$/.test(it.id) && /^https:\/\/t\.me\//.test(TG_APP_LINK);   // a quiz post: the button opens the SAME question in the game, a right answer there pays coins (the channel cannot tell who voted)
  const link = qz ? TG_APP_LINK.split("?")[0] + "?startapp=q_" + it.id : chanLink(cat), kb = link ? {inline_keyboard: [[{text: qz ? "🎁 Sovg'ani olish · Get your gift" : "🎮 O'ynash · Play", url: link}]]} : undefined, common = {chat_id: CHAN_ID, disable_notification: !!quiet};
  if (it.html) return chanTg("sendMessage", {...common, text: `${it.html.uz}\n\n${it.html.en}${link ? `\n\n▶ <a href="${plan.esc(link)}">O'ynash · Play</a>` : ""}`, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: kb});
  const f0 = plan.format(it, {link});
  if (f0.kind === "quiz" && qz) {   // a picture card with the question and the options first, the quiz poll right under it (a poll cannot carry a picture); no card file or Telegram refusing it: the poll alone
    const card = path.join(__dirname, "channel", `qc_${it.id}.jpg`);
    if (fs.existsSync(card)) { try { const m = await chanPhoto(CHAN_ID, card, "", undefined, quiet); return await chanPoll(f0, {...common, reply_parameters: {message_id: m.message_id, allow_sending_without_reply: true}}, kb); } catch (e) { console.error("chan: quiz card:", e.message); } }
  }
  if (f0.kind === "poll" || f0.kind === "quiz") return chanPoll(f0, common, kb);
  const go = f => f.kind === "photo" ? chanPhoto(CHAN_ID, path.join(__dirname, "channel", path.basename(f.img)), f.html, kb, quiet) : chanTg("sendMessage", {...common, text: f.html, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: kb});
  try { return await go(f0); }
  catch (e) { if (!/parse|entit|tag/i.test(e.message)) throw e; console.error("chan: Telegram refused the quote blocks, posting this one plain:", e.message); return go(plan.format(it, {link, plain: true})); }   // quote blocks are the new look; the old plain one is the fallback
}
let chanBusy = false;
function chanFail(c, e) {   // a post failed: the reason is written down, the owner is told only when it is worth it (see the note above chanPhoto), the slot is tried again after CHAN_AGAIN_MS
  const kind = chanErrKind(e), t = Date.now(), fresh = !c.failAt || t - (+c.failLast || 0) > 3 * 3600e3;   // (failures more than 3 hours apart are two streaks: the day's cut-off ends one)
  c.err = errText(e).slice(0, 200); if (fresh) { c.failAt = t; c.failN = 0; c.alerted = 0; }
  c.failN = (c.failN | 0) + 1; c.failLast = t; markDirty();
  const quiet = kind === "net" && t - c.failAt < CHAN_ALERT_AFTER_MS;   // the network failed for a moment: the next try usually passes, nobody needs a message for that
  if (!quiet && ADMIN_TG && t - (+c.errAt || 0) > 6 * 3600e3) {
    const mins = Math.round((t - c.failAt) / 60e3), again = Math.max(1, Math.round(CHAN_AGAIN_MS / 60e3));
    const why = kind === "rights" ? "\nBotni kanalga administrator qiling (Post messages huquqi bilan)."
      : kind === "net" ? `\nBu tarmoq xatosi: server Telegram'ga ulana olmayapti (bot huquqi bilan bog'liq emas). ${mins} daqiqadan beri; server har ${again} daqiqada qayta urinadi.`
      : `\nServer ${again} daqiqadan keyin qayta urinadi.`;
    tgApi("sendMessage", {chat_id: ADMIN_TG, text: "📢 Kanalga post yuborilmadi: " + c.err + why}, 25e3).then(() => { c.errAt = Date.now(); c.alerted = 1; markDirty(); }).catch(() => {});   // (a message that did not arrive is tried again at the next failure)
  }
  return c.err;
}
function chanOk(c) {   // a post went out: the streak of failures is over; an owner who was told about it is told that it passed
  if (c.alerted && ADMIN_TG) tgApi("sendMessage", {chat_id: ADMIN_TG, text: "✅ Kanalga post chiqdi: oldingi xato o'tib ketdi."}, 25e3).catch(() => {});
  c.failAt = c.failN = c.failLast = c.alerted = 0;
}
const chanSave = () => { markDirty(); return Promise.resolve(saving).catch(() => {}).then(() => flush(true)).catch(() => {}); };   // the post is out: write it down at once (the free database saves in batches of 15 minutes), so that a restart which did not reach the save cannot send the day's posts again
// Posts made from real game data (the weekly top, player-count milestones). They wait in db.meta.chan.ev, go out before the next ready-made post, and are dropped when they get old.
// A player's name appears only when they switched "name in the channel" on (prefs.chanName); everybody else is "a player". No prize amounts are ever posted.
const CHAN_NAMES = !/^(0|false|no)$/i.test(process.env.CHAN_NAMES || "1"), CHAN_EV_MAX_AGE = 3 * 864e5, CHAN_MILES = [50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
const chanQueue = ev => { const c = chanState(); c.ev = (c.ev || []).filter(x => Date.now() - x.at < CHAN_EV_MAX_AGE).slice(-9); c.ev.push({...ev, at: Date.now()}); markDirty(); };
function chanQueueWeek(week, played) {   // played: this week's ranked players, best first
  if (!CHAN_ON || !TG_BOT_TOKEN || played.length < 3) return;   // too few players to make a top
  const medal = ["🥇", "🥈", "🥉"], who = (u, lc) => u.prefs && u.prefs.chanName === true && CHAN_NAMES ? `<b>${hesc(cleanName(u.name))}</b> · ${lc === "uz" ? "daraja" : "Lv"} ${u.level | 0}` : lc === "uz" ? "bir o'yinchi" : "a player";
  const top = played.slice(0, 3), n = played.length;
  const uz = `🏆 Hafta natijalari\nBu hafta ${n} o'yinchi reytingda bahslashdi.\n\n${top.map((u, i) => medal[i] + " " + who(u, "uz")).join("\n")}\n\nTabriklaymiz! Yangi hafta boshlandi: reytingga chiqing.\n💡 Ismingiz shu yerda chiqishini xohlasangiz: Sozlamalar → «Kanalda ismimni ko'rsatish».`;
  const en = `🏆 Weekly results\n${n} players competed in the ranking this week.\n\n${top.map((u, i) => medal[i] + " " + who(u, "en")).join("\n")}\n\nCongratulations! A new week has started: climb the ranking.\n💡 Want your name to show up here? Settings → "Show my name in the channel".`;
  chanQueue({kind: "week", week, html: {uz, en}});
}
function chanMilestone() {   // the number of players who have played at least one game passed 50, 100, 250 ...
  if (!CHAN_ON || !TG_BOT_TOKEN) return;
  const c = chanState(), n = Object.values(db.users).filter(u => u.games > 0).length, hit = CHAN_MILES.filter(m => n >= m).pop() || 0;
  if (c.mile === undefined) { c.mile = hit; markDirty(); return; }   // first run: take the current state as it is, announce only what comes next
  if (hit <= c.mile) return;
  c.mile = hit; markDirty();
  chanQueue({kind: "mile", html: {
    uz: `🎉 ${hit} dan ortiq o'yinchi!\nRoyal Billiard 8 da ${hit} dan ortiq kishi o'ynadi. Har bir o'yinchiga rahmat!`,
    en: `🎉 ${hit}+ players!\nMore than ${hit} people have played Royal Billiard 8. Thank you, everyone!`}});
}
async function chanPostSlot(slot, day, now, kind, manual) {   // sends what this slot needs: "ok", "busy" or the error text (tried again in 10 minutes); kind: the owner asks for a kind; manual: the owner's /chan now waits for the answer (a short ladder of retries)
  const c = chanState(); if (chanBusy) return "busy";
  chanBusy = true; chanLadder = manual ? CHAN_RETRY.slice(0, 2) : CHAN_RETRY;
  try {
    plan.migrate(CHAN_BANK, c);
    const n = CHAN_OPT.slots.length, quiet = CHAN_OPT.silent && (c.today | 0) > 0;   // only the first post of the day makes a sound
    c.ev = (c.ev || []).filter(x => now - x.at < CHAN_EV_MAX_AGE);
    if (!kind && slot === n - 1 && c.ev.length) { await chanSendItem({html: c.ev[0].html}, "data", quiet); c.ev.shift(); }   // news made from real data (weekly top, player milestones) take the evening slot
    else {
      const pk = kind ? plan.pickKind(CHAN_BANK, c, kind, day, slot, n, Math.random) : plan.pick(CHAN_BANK, c, day, slot, n, Math.random);
      if (!pk) return "the bank has nothing to post";
      await chanSendItem(pk.item, pk.cat, quiet); plan.commit(c, pk.item, day);
    }
    c.done = c.done || []; if (!c.done.includes(slot)) c.done.push(slot);
    c.today = (c.today | 0) + 1; c.total = (c.total | 0) + 1; c.last = now; c.err = ""; c.retryAt = 0; chanOk(c); chanSave();
    return "ok";
  } catch (e) { c.retryAt = chanNow() + CHAN_AGAIN_MS; return chanFail(c, e); }
  finally { chanBusy = false; }
}
function chanTick() {
  if (!ready || !CHAN_ON || !TG_BOT_TOKEN || handed()) return;
  chanMilestone();
  const c = chanState(), now = chanNow(); if (chanBusy || now < (c.retryAt || 0)) return;
  const d = plan.due(c, now, CHAN_OPT); if (!d) return;
  chanPostSlot(d.slot, d.day, now).then(r => { if (r !== "ok" && r !== "busy") console.error("chan:", r); }).catch(e => console.error("chan:", e.message));
}
setInterval(chanTick, +process.env.CHAN_TICK_MS || 5 * 60e3); setTimeout(chanTick, +process.env.CHAN_FIRST_MS || 20e3);
function chanReport() {   // the owner's /chan: today, the bank, the next days
  const c = chanState(), now = chanNow(), day = plan.localDay(now), n = CHAN_OPT.slots.length, today = c.day === day.key ? c.today | 0 : 0, st = plan.stats(CHAN_BANK, c);
  const hm = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const lines = [`📢 ${CHAN_ID}${CHAN_ON ? "" : " — avtomatik joylash O'CHIQ (Render'da CHANNEL_AUTOPOST=1 qo'ying)"}`,
    `Bugun: ${today} post (reja: ${n}) · jami: ${c.total | 0} · soatlar (Toshkent): ${CHAN_OPT.slots.map(hm).join(" ")}`];
  if ((c.ev || []).length) lines.push(`Natija postlari kutyapti: ${c.ev.length}`);
  lines.push("Bank (shu aylanishda yuborilgan/jami): " + Object.entries(st).map(([k, v]) => `${k} ${v.used}/${v.size}`).join(" · "), "Keyingi kunlar:", ...plan.outlook(CHAN_OPT, now, 3));
  if (CHAN_BANK.problems.length) lines.push(`⚠️ Bankda ${CHAN_BANK.problems.length} ta muammo bor (server logiga qarang)`);
  if (c.last) { const lt = new Date(+c.last + 5 * 3600e3).toISOString(); lines.push(`Oxirgi post: ${lt.slice(5, 10)} ${lt.slice(11, 16)} (Toshkent)`); }
  if (c.err) lines.push("Oxirgi xato: " + c.err + (c.failAt ? ` (${c.failN | 0} marta, ${Math.round((Date.now() - c.failAt) / 60e3)} daqiqadan beri; hali post chiqmagan)` : ""));
  return lines.join("\n");
}
async function botCommand(cmd, m, arg) {   // /start, /stop and /id typed in the bot chat (the owner also: /src, /chan, /orders, /stars)
  if (cmd === "/src") {   // the owner only: new players per ad link
    if (!ADMIN_TG || String(m.from.id) !== ADMIN_TG) return;
    const rows = srcStats();
    return tgApi("sendMessage", {chat_id: m.chat.id, text: rows.length ? "📊 Reklama havolalari:\n" + rows.map(r => `${r.src}: ${r.botStarts} bot Start, ${r.newPlayers} yangi o'yinchi, ${r.opens} kirish`).join("\n") : "Hali hech kim reklama havolasi orqali kirmagan."});
  }
  if (cmd === "/chan") {   // the owner only: the channel's plan; "/chan now" posts the next slot at once ("/chan now quiz": a chosen kind: feat quiz shop tip poll story)
    if (!ADMIN_TG || String(m.from.id) !== ADMIN_TG) return;
    let note = ""; const parts = String(arg || "").trim().split(/\s+/);
    if (parts[0].toLowerCase() === "now") {
      const c = chanState(), now = chanNow(), day = plan.localDay(now), n = CHAN_OPT.slots.length;
      if (c.day !== day.key) { c.day = day.key; c.done = []; c.today = 0; }
      let slot = 0; while (slot < n - 1 && (c.done || []).includes(slot)) slot++;   // the first slot of today that has not gone out (the last one when all have)
      const r = await chanPostSlot(slot, day, now, plan.CATS.includes(parts[1]) && parts[1] !== "dated" ? parts[1] : "", true);
      note = r === "ok" ? "✅ Post yuborildi.\n" : "❌ " + r + "\n";
    }
    return tgApi("sendMessage", {chat_id: m.chat.id, text: note + chanReport()});
  }
  if (cmd === "/orders") {   // the owner only: the open card payments, each with Confirm / Reject (a payment whose SMS never came is confirmed here)
    if (!ADMIN_TG || String(m.from.id) !== ADMIN_TG) return;
    p2pSweep(); const now = Date.now();
    const list = Object.values(db.p2p).filter(o => o.st === "pending" || (o.st === "exp" && o.mode === "auto" && now - o.exp < P2P_LATE)).sort((a, b) => b.at - a.at).slice(0, 10);
    if (!list.length) return tgApi("sendMessage", {chat_id: m.chat.id, text: "Ochiq to'lov yo'q."});
    for (const o of list) await tgApi("sendMessage", {chat_id: m.chat.id, text: `🧾 #${o.id} ${o.st === "exp" ? "(muddati tugagan)" : ""}\n👤 ${String((db.users[o.u] || {}).name || "").slice(0, 30)}\n🛒 ${SKUS[o.sku] ? SKUS[o.sku].name : o.sku}\n💵 ${o.amt} so'm (${o.mode})\n⏱ ${Math.round((now - o.at) / 60000)} daqiqa oldin`, reply_markup: {inline_keyboard: [[{text: "✅ Tasdiqlash", callback_data: "p2p:ok:" + o.id}, {text: "❌ Rad etish", callback_data: "p2p:no:" + o.id}]]}}).catch(() => {});
    return;
  }
  if (cmd === "/stars") {   // the owner only: the bot's Telegram Stars balance + the last Stars movements (a payout to Fragment is asked for in the bot's own profile, not here)
    if (!ADMIN_TG || String(m.from.id) !== ADMIN_TG) return;
    const out = [], cut = (e, n) => String(e && e.message || e).slice(0, n);
    try { const b = await tgApi("getMyStarBalance"); out.push(`⭐ Bot balansi: ${(b && +b.amount) | 0} Stars`); } catch (e) { out.push("⭐ Balansni olib bo'lmadi: " + cut(e, 100)); }
    try {
      const t = await tgApi("getStarTransactions", {offset: 0, limit: 10}), rows = ((t && t.transactions) || []).slice(0, 10).map(x => {
        const src = x.source || {}, rcv = x.receiver || {}, who = src.type === "user" && src.user ? String(src.user.first_name || "").slice(0, 20) + (src.user.username ? " @" + src.user.username : "") : rcv.type === "fragment" ? "Fragment (yechib olish)" : String((x.receiver ? rcv : src).type || "").slice(0, 20);
        return `${new Date((+x.date || 0) * 1000).toISOString().slice(0, 16).replace("T", " ")}  ${x.receiver ? "−" : "+"}${Math.abs(x.amount | 0)} ⭐  ${who}`;
      });
      out.push(rows.length ? "🧾 Oxirgi harakatlar (UTC):\n" + rows.join("\n") : "Hali Stars to'lovi yo'q.");
    } catch (e) { out.push("🧾 Harakatlar ro'yxatini olib bo'lmadi: " + cut(e, 100)); }
    return tgApi("sendMessage", {chat_id: m.chat.id, text: out.join("\n\n")});
  }
  if (cmd === "/id") return tgApi("sendMessage", {chat_id: m.chat.id, text: "Telegram ID: " + m.from.id});   // the number for ADMIN_TG_ID
  const u = userByTg(m.from.id), lc = pushLang(u, m.from.language_code), L = PUSH_LANGS[lc];
  if (cmd === "/stop") {
    if (u) { u.tg = {...(u.tg || {}), off: true}; markDirty(); }
    return tgApi("sendMessage", {chat_id: m.chat.id, text: L.stop[0]});
  }
  if (u) { u.tg = {...(u.tg || {}), off: false, wp: true, no: 0}; markDirty(); }   // the player talked to the bot, so it may write back; they want the messages
  const src = SRC_RE.test(arg || "") ? arg : "";   // t.me/<bot>?start=c_NAME (an ad that sends people to the bot first): counted here, and the Play button carries the same name into the game
  if (src) srcStart(src.slice(2), m.from.id);
  const body = {chat_id: m.chat.id, text: L.start[0], parse_mode: "HTML"};
  if (/^https:\/\/t\.me\//.test(TG_APP_LINK)) body.reply_markup = {inline_keyboard: [[{text: L.start[1], url: TG_APP_LINK + (src ? (TG_APP_LINK.includes("?") ? "&" : "?") + "startapp=" + src : "")}], [{text: CHAN_BTN[lc] || CHAN_BTN.en, url: TG_CHANNEL}]]};
  return tgApi("sendMessage", body);
}

// ---------------------------------------------------------------- routes
// ---------------------------------------------------------------- the daily shot ("Kunlik zarba")
// Retention: the same lucky-shot layout for every player each (Tashkent) day, DSHOT_TRIES attempts, ranked by how close the gold ball came to the target (smaller = better; DSHOT_MISS = the gold ball was not touched).
// The page plays the shot itself (the whole game is client-side), so a score is what the page reports - like every other score of the game; the server keeps the attempts honest (3 a day) and the board.
// db.meta.dshot = { "2026-11-14": { <userId>: {n: attempts used, d: best distance, at: when the best came} }, ... } - the last DSHOT_KEEP days only.
const DSHOT_TRIES = 3, DSHOT_MISS = 9999, DSHOT_KEEP = 4;
const dshotDay = (now = Date.now()) => plan.localDay(now).key;
const dshotSeed = day => { let h = 2166136261; for (const c of "dshot:" + day) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h % 999983 + 1; };   // 1..999983: small enough for the page's seeded generator
function dshotBook(day, create) {
  db.meta = db.meta || {}; const all = db.meta.dshot = db.meta.dshot || {};
  if (create && !all[day]) { all[day] = {}; const ks = Object.keys(all).sort(); while (ks.length > DSHOT_KEEP) delete all[ks.shift()]; markDirty(); }
  return all[day] || {};
}
function dshotRows(book) { return Object.entries(book).map(([id, r]) => ({id, n: r.n | 0, d: r.d, at: r.at | 0})).filter(r => r.n > 0).sort((a, b) => a.d - b.d || a.at - b.at); }
const dshotRank = (rows, uid) => { const i = rows.findIndex(r => r.id === uid); return i < 0 ? null : i + 1; };

// The Android app's AdMob ad units (Royal Billiard 8, publisher pub-5392719663952138, made by the owner on Dec 18). They are not secret (every copy of the app carries them); the ADMOB_* env vars on Render can replace them, ADMOB_OFF=1 switches the app's ads off without a new build.
const ADMOB_DEF = {rewarded: "ca-app-pub-5392719663952138/2751264649", interstitial: "ca-app-pub-5392719663952138/9598231254", appOpen: "ca-app-pub-5392719663952138/6974414833",
  banner: "ca-app-pub-5392719663952138/1175658205"};   // (the home screen's banner, Dec 20: "Home banner", the Banner ad unit the owner made on Dec 22; ADMOB_BANNER_ID on Render replaces it)
// The app versions up to 1.7.5 have an ad plugin that CLOSES THE APP when Google has no ad ready (RbAdsPlugin.ready() loaded an ad outside the main thread, Dec 21): they ask /api/auth/config without ?app=2 and get no ad units
// (no ads there, and no crash); the fixed app asks with ?app=2. ADMOB_OLD=1 on Render gives the ad units to the old versions again.
function admobCfg() {
  if (process.env.ADMOB_OFF === "1") return null;
  const e = process.env, rewarded = e.ADMOB_REWARDED_ID || ADMOB_DEF.rewarded;
  return rewarded ? {rewarded, interstitial: e.ADMOB_INTERSTITIAL_ID || ADMOB_DEF.interstitial, appOpen: e.ADMOB_APP_OPEN_ID || ADMOB_DEF.appOpen, banner: e.ADMOB_BANNER_ID || ADMOB_DEF.banner} : null;
}
// ---------------------------------------------------------------- Cloudflare's TURN relay (voice chat; 1 000 GB a month free)
// TURN_KEY_ID + TURN_KEY_API_TOKEN (Render -> Environment; never in the repo): the server asks Cloudflare for a login that ends by itself after 48 hours (the most Cloudflare allows) and gives that to the phones, so the
// key never leaves the server. One login serves everybody and is changed every 6 hours: the phones do not wait for Cloudflare, and a call that has just begun has at least 40 hours. When Cloudflare does not answer, the last login is
// used while it is good for 6 more hours, then /api/ice falls back to the relay of TURN_URLS.
const CFT = {id: (process.env.TURN_KEY_ID || "").trim(), key: (process.env.TURN_KEY_API_TOKEN || "").trim(), base: process.env.TURN_API_BASE || "https://rtc.live.cloudflare.com", ttl: 48 * 3600, fresh: +process.env.TURN_FRESH_MS || 6 * 3600e3, srv: null, at: 0, bad: 0, err: "", job: null};
function cfTurnAsk() {   // asks Cloudflare for a new login (one question at a time)
  return CFT.job = CFT.job || (async () => {
    try {
      const r = await fetch(`${CFT.base}/v1/turn/keys/${encodeURIComponent(CFT.id)}/credentials/generate-ice-servers`, {method: "POST", headers: {Authorization: "Bearer " + CFT.key, "Content-Type": "application/json"}, body: JSON.stringify({ttl: CFT.ttl}), signal: AbortSignal.timeout(4000)});
      if (!r.ok) throw new Error("HTTP " + r.status);
      const t = [].concat((await r.json()).iceServers || []).find(x => x && x.username && x.credential && [].concat(x.urls).some(v => /^turns?:/.test(v)));
      if (!t) throw new Error("no TURN server in the answer");
      CFT.srv = {urls: [].concat(t.urls).filter(v => /^turns?:/.test(v) && !/:53(\?|$)/.test(v)), username: t.username, credential: t.credential}; CFT.at = Date.now(); CFT.bad = 0; CFT.err = "";   // (port 53: browsers refuse it and wait for nothing)
    } catch (e) { CFT.bad = Date.now(); const m = String(e.message || e).slice(0, 80); if (m !== CFT.err) console.error("cloudflare turn: " + m + (/ 40[134]$/.test(m) ? " (check TURN_KEY_ID and TURN_KEY_API_TOKEN)" : "")); CFT.err = m; }
    finally { CFT.job = null; }
  })();
}
async function cfTurn() {
  if (!CFT.id || !CFT.key) return null;
  const age = Date.now() - CFT.at, good = CFT.srv && age < (CFT.ttl - 6 * 3600) * 1000;
  if ((!CFT.srv || age > CFT.fresh) && Date.now() - CFT.bad > 60e3) { const j = cfTurnAsk(); if (!good) await j; }   // (after a failure: not asked again for a minute)
  return CFT.srv && Date.now() - CFT.at < (CFT.ttl - 6 * 3600) * 1000 ? CFT.srv : null;
}
if (CFT.id && CFT.key) cfTurnAsk();
const routes = {
  "GET /api/health": () => ({ok: true, players: Object.keys(db.users).length, online: clients.size, payments: PAYMENTS, build: BUILD, web: WEB_OK, node: process.version, memMB: Math.round(process.memoryUsage().rss / 1048576), stakes: BR_RULES.ok, db: {kind: store.kind, everyMs: SAVE_EVERY_MS, pending: dirty, lastOk: lastSaveOk, ageSec: lastSaveAt ? Math.round((Date.now() - lastSaveAt) / 1000) : null, err: lastSaveErr}, hand: {...HAND, open: !!store.window, old: handed()}, turn: !!process.env.TURN_URLS, turnCf: CFT.id && CFT.key ? (CFT.srv ? "ok" : CFT.err || "asking") : "off", tg: !!TG_BOT_TOKEN, stars: !!TG_BOT_TOKEN, tgBot: TG_ME.user, tgErr: TG_ME.err,
    play: {on: PLAY.configured(), refundChecks: ((db.meta || {}).playvoid || {}).runs | 0, refunded: ((db.meta || {}).playvoid || {}).taken | 0, lastCheck: ((db.meta || {}).playvoid || {}).at || 0, err: ((db.meta || {}).playvoid || {}).err || ""},
    p2p: {cards: P2P_CARDS.length, auto: p2pModes(true).auto, atm: p2pModes(true).atm, key: !!P2P_KEY, admin: P2P_ADMIN, smsCount: ((db.meta || {}).p2pn || {}).n | 0, lastSms: ((db.meta || {}).p2pn || {}).last || 0, open: Object.values(db.p2p || {}).filter(o => o.st === "pending").length}}),
  // ICE servers for voice chat: public STUN always, plus a TURN relay (needed for some mobile networks): Cloudflare's when it is set up and answers, else the one of TURN_URLS.
  // ?all=1: a phone whose call could not connect asks for both.
  async "GET /api/ice"(req) {
    const iceServers = [{urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"]}], cf = await cfTurn();
    if (cf) iceServers.push(cf);
    if (process.env.TURN_URLS && (!cf || new URL(req.url, "http://x").searchParams.get("all") === "1")) iceServers.push({urls: process.env.TURN_URLS.split(",").map(x => x.trim()), username: process.env.TURN_USER || "", credential: process.env.TURN_PASS || ""});
    return {iceServers};
  },
  "GET /api/skus": () => ({skus: Object.fromEntries(Object.entries(SKUS).filter(([, s]) => !s.legacy)), payments: PAYMENTS, referral: REFERRAL}),
  // game announcements shown in the in-game Inbox (public read; posting needs the ADMIN_KEY env var)
  "GET /api/news": () => {
    db.meta = db.meta || {};
    if (!Array.isArray(db.meta.news)) {   // first run: a few welcome announcements so the in-game Inbox is never empty
      const t = Date.now();
      db.meta.news = [
        {id: "w3", title: "Yangi stollar", text: "Barcha 30 shahar va do'kondagi stollar yangi, hashamatli ramka bilan. Har bir shaharning o'z rangi va naqshi bor!", btn: "Shaharlar", go: "cities", art: null, at: t - 3e3, until: 0},
        {id: "w2", title: "Jahon Kubogi", text: "60 o'yinchi, 6 raund. G'olib kubok va katta sovrin oladi. Qatnashing!", btn: "Turnirlar", go: "tourScr", art: 1, at: t - 2e3, until: 0},
        {id: "w1", title: "Xush kelibsiz!", text: "Royal Billiard 8 ga xush kelibsiz! Har kuni bepul sovg'alar, g'ildirak va qutilar sizni kutmoqda. Yangiliklar shu yerga keladi.", btn: "Sovg'alar", go: "rewards", art: 0, at: t - 1e3, until: 0}];
      markDirty();
    }
    const now = Date.now(); return {news: db.meta.news.filter(n => !n.until || n.until > now).slice(-30).reverse()};
  },
  "GET /admin/news": () => [200, {__html: `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Royal Billiard 8 yangiliklar</title><style>body{font:16px system-ui;background:#0b1226;color:#e8eef7;max-width:560px;margin:20px auto;padding:0 14px}input,textarea,select,button{width:100%;box-sizing:border-box;margin:6px 0;padding:12px;border-radius:10px;border:1px solid #3b4a74;background:#141d38;color:#fff;font:inherit}button{background:#1f9d4a;border:0;font-weight:700}small{opacity:.7}</style><h2>Yangi e'lon qo'yish</h2><input id=k type=password placeholder="Admin kalit (ADMIN_KEY)"><input id=t placeholder="Sarlavha"><textarea id=x rows=4 placeholder="Matn"></textarea><input id=b placeholder="Tugma nomi (masalan: Hozir)"><input id=et placeholder="English: sarlavha (ixtiyoriy, boshqa tillar uchun ham shu chiqadi)"><textarea id=ex rows=3 placeholder="English: matn (ixtiyoriy)"></textarea><input id=eb placeholder="English: tugma nomi (ixtiyoriy)"><select id=g><option value="">Tugma yo'q</option><option value=eventsScr>Tadbirlar</option><option value=tourScr>Turnirlar</option><option value=cities>Shaharlar</option><option value=rewards>Sovg'alar</option><option value=clubsScr>Klublar</option><option value=shop>Do'kon</option><option value=mini>Mini o'yinlar</option></select><input id=u placeholder="Yoki havola (https://...)"><select id=a><option value="">Rasm: oddiy</option><option value=0>Showdown</option><option value=1>Jahon kubogi</option><option value=2>Qirib yuting</option><option value=3>Klublar</option><option value=4>Halloween</option></select><input id=d type=number placeholder="Necha kun ko'rinsin (bo'sh = doim)"><button onclick=go()>E'lon qilish</button><p id=m></p><script>async function go(){const r=await fetch('/api/news/post',{method:'POST',headers:{'x-admin-key':k.value,'content-type':'application/json'},body:JSON.stringify({title:t.value,text:x.value,btn:b.value,go:g.value,url:u.value,art:a.value===''?null:+a.value,days:+d.value||0,i18n:(et.value||ex.value||eb.value)?{en:{title:et.value,text:ex.value,btn:eb.value}}:undefined})});m.textContent=r.ok?"Tayyor! O'yinchilarda 5 daqiqa ichida chiqadi.":"Xato: "+r.status}</script>`}],
  async "POST /api/news/post"(req) {   // curl -X POST $SERVER/api/news/post -H "x-admin-key: $ADMIN_KEY" -d '{"title":"..","text":"..","go":"eventsScr","btn":"..","days":7,"i18n":{"en":{"title":"..","text":"..","btn":"Go now"}}}'
    if (!ADMIN_KEY || req.headers["x-admin-key"] !== ADMIN_KEY) return [403, {error: "forbidden"}];
    const b = await jsonBody(req), clip = (v, n) => String(v || "").slice(0, n);
    if (!clip(b.title, 80) || !clip(b.text, 600)) return [400, {error: "title_text_required"}];
    db.meta = db.meta || {}; const list = db.meta.news = db.meta.news || [];
    const item = {id: "n" + Date.now().toString(36), title: clip(b.title, 80), text: clip(b.text, 600), btn: clip(b.btn, 24), go: /^[a-zA-Z0-9]{1,24}$/.test(b.go || "") ? b.go : "", url: /^https:\/\//.test(b.url || "") ? clip(b.url, 300) : "", art: /^[0-9]$/.test(String(b.art)) ? +b.art : null, i18n: cleanNewsI18n(b.i18n), at: Date.now(), until: b.days > 0 ? Date.now() + Math.min(365, +b.days) * 864e5 : 0};
    list.push(item); if (list.length > 60) list.splice(0, list.length - 60); markDirty(); return {ok: true, item};
  },
  async "POST /api/news/delete"(req) {
    if (!ADMIN_KEY || req.headers["x-admin-key"] !== ADMIN_KEY) return [403, {error: "forbidden"}];
    const b = await jsonBody(req); db.meta = db.meta || {}; db.meta.news = (db.meta.news || []).filter(n => n.id !== b.id); markDirty(); return {ok: true};
  },
  "GET /api/editions": () => editionsLeft(),
  async "POST /api/editions/claim"(req, u) {
    if (limited(req, "ed", 30)) return [429, {error: "slow_down"}];
    const b = await jsonBody(req), id = String(b.id || "");
    if (!EDITION_CAP[id]) return [400, {error: "not_limited"}];
    const r = claimEdition(u, id);
    return r.error ? [409, {error: r.error, ...editionsLeft()[id]}] : {id, serial: r.serial, cap: r.cap};
  },
  // real matches in progress, for the Live screen (optionally filtered by the players' country)
  "GET /api/live": (req, u) => {
    const cc = (new URL(req.url, "http://x").searchParams.get("country") || "").toUpperCase().slice(0, 2);
    const list = [];
    for (const r of rooms.values()) {
      if (r.over || !r.p[0] || !r.p[1]) continue;
      const p = r.p.map(s => ({name: s.profile.name, avatar: s.profile.avatar, frame: s.profile.frame, country: s.profile.country, level: s.profile.level}));
      if (cc && !p.some(x => (x.country || "").toUpperCase() === cc)) continue;
      list.push({room: r.id, city: r.city, started: r.startedAt, specs: r.specs.size, p, friend: !!(u && r.p.some(s => s.uid !== u.id && (u.friends || []).includes(s.uid)))});
    }
    const all = new URL(req.url, "http://x").searchParams.get("all") === "1", fr = new Set(u && u.friends || []), countries = {};   // all=1 (a page that can watch them): the board / arcade matches too
    if (all) for (const r of brooms.values()) {
      if (r.state !== "run" || !r.id || !(r.mf || r.ld || r.arc || r.game === "shashka" || r.game === "magic")) continue;
      const ix = [...r.uids.keys()].filter(i => r.uids[i]); if (ix.length < 2) continue;
      const p = ix.map(i => { const pr = r.prof[i] || {}, bot = String(r.uids[i]).startsWith("bot:"); return {name: String(pr.name || "Player").slice(0, 16), avatar: pr.avatar | 0, frame: pr.frame | 0, country: String(pr.country || "").slice(0, 3), level: pr.level | 0, bot: bot ? 1 : undefined}; });
      for (const x of p) if (!x.bot) { const c = (x.country || "").toUpperCase(); if (c) countries[c] = (countries[c] || 0) + 1; }
      if (cc && !p.some(x => !x.bot && (x.country || "").toUpperCase() === cc)) continue;
      list.push({game: r.game, room: r.id, started: r.at, specs: r.bspecs ? r.bspecs.size : 0, p, stake: r.stake | 0, mode: r.mode || undefined, friend: !!(u && ix.some(i => r.uids[i] !== u.id && fr.has(r.uids[i])))});
    }
    list.sort((a, b) => b.specs - a.specs || a.started - b.started);
    for (const r of rooms.values()) if (!r.over) for (const s of r.p) { const c = (s.profile.country || "").toUpperCase(); if (c) countries[c] = (countries[c] || 0) + 1; }
    return {live: list.slice(0, 50), total: list.length, countries};
  },
  "GET /api/lobbies": () => {   // the open (public) lobbies: who hosts, how many seats are taken, how many are in the voice room
    const now = Date.now(), out = [];
    for (const L of lobbies.values()) {
      if (!L.pub) continue;
      const ps = L.players.filter(p => seatKept(p, now)); if (!ps.length) continue;
      const h = (L.host && L.host.profile) || {};
      out.push({code: L.code, city: L.city, fee: L.fee, n: ps.length, max: L.max, state: L.state, rule: L.rule === "nine" ? "nine" : undefined,
        host: {uid: L.host.uid, name: cleanChat(String(h.name || "Player").slice(0, 16)), avatar: h.avatar | 0, frame: h.frame | 0, country: String(h.country || "").slice(0, 3), level: h.level | 0},
        voice: ps.filter(p => p.lvOn && p.readyState === 1).length});
    }
    out.sort((a, b) => (a.state === "open") !== (b.state === "open") ? (a.state === "open" ? -1 : 1) : ((a.n >= a.max) - (b.n >= b.max)) || b.n - a.n);
    return {lobbies: out.slice(0, 40)};
  },
  "GET /api/online": () => {
    const byCity = {}; for (const [city, q] of queues) byCity[city] = q.length;
    return {total: clients.size, playing: rooms.size * 2, byCity};
  },

  "GET /api/auth/config"(req) { const app2 = /[?&]app=2(&|$)/.test(String(req && req.url || "")); return {google: GOOGLE_CLIENT_ID, facebook: process.env.FACEBOOK_BUTTON === "1" ? FB_APP_ID : "", telegram: !!TG_BOT_TOKEN, tgLink: TG_APP_LINK, adsgram: process.env.ADSGRAM_BLOCK_ID || "", adsgramInt: process.env.ADSGRAM_INT_ID || "", adsgramVerify: !!AD_KEY, admob: app2 || process.env.ADMOB_OLD === "1" ? admobCfg() : null, starsPerUsd: STARS_PER_USD, tgPay: !!TG_PAY_TOKEN && !!TG_BOT_TOKEN, payCur: TG_PAY_CUR, payPerUsd: PAY_PER_USD, p2p: (m => m[0].auto || m[0].atm || m[1].auto || m[1].atm ? {uz: m[0], world: m[1]} : null)([p2pModes(true), p2pModes(false)])}; },   // Adsgram block ids and the AdMob ad unit ids (the Android app; the AdMob APP id sits in the app's manifest) are public (they sit in the page / the app); set in Render so nothing needs a redeploy
  // body: {provider: "google"|"facebook", token}. A known provider id returns that account; otherwise the provider is linked to the signed-in account (or a new one is made).
  // Adsgram calls this when a player finished a rewarded video: GET /api/adsgram/reward?key=<ADSGRAM_REWARD_KEY>&userid=<Telegram id>
  // ---- billiard quizzes with a gift: the daily set of 5 and the question a channel post links to. The server knows the right answers (the page never gets them before the player answers), pays each question
  // once per player (coins arrive as a server grant: the game adds them by itself the next time it syncs) and stops at QUIZ_DAY_CAP paid answers a day.
  async "POST /api/quiz/day"(req, u) {
    const b = await jsonBody(req), day = plan.localDay(Date.now()).key, qz = quizState(u, day);
    if (qz.set.day !== day) {   // today's five: the same order for everybody on a given day, but questions this player has already answered (for instance from a channel post) are left out
      const ids = quizOrder(day).filter(id => !qz.done[id]).slice(0, QUIZ_SET), all = quizOrder(day);
      for (const id of all) { if (ids.length >= QUIZ_SET) break; if (!ids.includes(id)) ids.push(id); }
      qz.set = {day, ids, bonus: false}; markDirty();
    }
    return {day, coins: QUIZ_COINS, bonusCash: QUIZ_BONUS_CASH, bonus: !!qz.set.bonus, items: qz.set.ids.map(id => quizView(id, qz, b.lang))};
  },
  async "POST /api/quiz/one"(req, u) {   // the question a channel post sends to (startapp=q_<id>)
    const b = await jsonBody(req), id = String(b.id || ""), it = CHAN_BANK.byId[id];
    if (!it || !it.quiz || !/^Q\d+$/.test(id)) return [404, {error: "no_quiz"}];
    return {coins: QUIZ_COINS, item: quizView(id, quizState(u, plan.localDay(Date.now()).key), b.lang)};
  },
  async "POST /api/quiz/answer"(req, u) {
    if (limited(req, "quizans", 60)) return [429, {error: "slow down"}];
    const b = await jsonBody(req), id = String(b.id || ""), it = CHAN_BANK.byId[id];
    if (!it || !it.quiz || !/^Q\d+$/.test(id)) return [404, {error: "no_quiz"}];
    const day = plan.localDay(Date.now()).key, qz = quizState(u, day), q = it.quiz, c = Math.floor(+b.c);
    if (qz.done[id]) return {again: true, coins: 0, ...quizView(id, qz, b.lang)};   // answered before: shown again, nothing more is paid
    if (!(c >= 0 && c < q.options.length)) return [400, {error: "bad_choice"}];
    const ok = c === (q.correct | 0); qz.done[id] = {c, ok, d: day};
    let coins = 0, cash = 0;
    if (ok && (qz.paid | 0) < QUIZ_DAY_CAP) { coins = QUIZ_COINS; qz.paid = (qz.paid | 0) + 1; grant(u, {coins, cash: 0, kind: "quiz", from: id}); }
    if (qz.set.day === day && !qz.set.bonus && qz.set.ids.every(x => qz.done[x] && qz.done[x].ok)) { qz.set.bonus = true; cash = QUIZ_BONUS_CASH; grant(u, {coins: 0, cash, kind: "quiz", from: "5/5"}); }
    markDirty(); return {again: false, coins, cash, ...quizView(id, qz, b.lang)};
  },
  async "POST /api/dshot/day"(req, u) {   // today's shot: the day, the seed the page builds the layout from, and what this player has done so far
    const day = dshotDay(), book = dshotBook(day), me = book[u.id] || null, rows = dshotRows(book);
    return {day, seed: dshotSeed(day), tries: DSHOT_TRIES, mine: me && me.n ? {n: me.n | 0, d: me.d} : null, rank: me && me.n ? dshotRank(rows, u.id) : null, total: rows.length};
  },
  async "POST /api/dshot/submit"(req, u) {   // one attempt: the distance (px) of the gold ball from the target, or a miss
    if (limited(req, "dshot", 30)) return [429, {error: "slow down"}];
    const b = await jsonBody(req), day = dshotDay();
    if (String(b.day) !== day) return [409, {error: "old_day", day}];
    let d = Math.round(+b.d); if (!b.hit || !(d >= 0)) d = DSHOT_MISS; d = Math.min(d, DSHOT_MISS);
    const book = dshotBook(day, true), e = book[u.id] || (book[u.id] = {n: 0, d: DSHOT_MISS + 1, at: 0});
    if ((e.n | 0) >= DSHOT_TRIES) return [409, {error: "no_tries", day}];
    e.n = (e.n | 0) + 1; if (d < e.d) { e.d = d; e.at = Date.now(); }
    markDirty(); const rows = dshotRows(book);
    return {day, n: e.n, d: e.d, tries: DSHOT_TRIES, rank: dshotRank(rows, u.id), total: rows.length};
  },
  async "POST /api/dshot/top"(req, u) {   // today's best (20) and this player's place
    const day = dshotDay(), book = dshotBook(day), rows = dshotRows(book), by = id => db.users[id];
    const row = (r, i) => { const x = by(r.id); return x ? {...publicUser(x), rank: i + 1, d: r.d, n: r.n} : null; };
    const me = book[u.id] && book[u.id].n ? {rank: dshotRank(rows, u.id), d: book[u.id].d, n: book[u.id].n} : null;
    return {day, tries: DSHOT_TRIES, top: rows.slice(0, 20).map(row).filter(Boolean), me, total: rows.length};
  },
  async "POST /api/replay"(req, u) {   // the replay window's "Share": keep the shot, answer with its id (the link is made by the page)
    if (limited(req, "replay", 20)) return [429, {error: "slow_down"}];
    let b; try { b = JSON.parse((await readBody(req, 110 * 1024)).toString("utf8") || "{}"); } catch (e) { return [400, {error: "bad_body"}]; }
    const nums = Array.isArray(b && b.nums) ? b.nums : [], nb = nums.length, n = b.n | 0;
    if (!b || b.v !== 1 || nb < 2 || nb > 20 || b.nb !== nb || nums.some(x => !Number.isInteger(x) || x < 0 || x > 15) || n < 2 || n > 620 || typeof b.f !== "string" || b.f.length > 90000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b.f)) return [400, {error: "bad_replay"}];
    const want = n * nb * 4, raw = Buffer.from(b.f, "base64"); let data = raw;
    if (b.z === 1) { try { data = zlib.inflateRawSync(raw, {maxOutputLength: want + 16}); } catch (e) { return [400, {error: "bad_replay"}]; } }
    if (data.length !== want) return [400, {error: "bad_replay"}];   // exactly n frames of nb balls (x, y: Int16) - it cannot be used to keep other data
    const now = Date.now(), log = (replayLog.get(u.id) || []).filter(t => now - t < 86400e3);
    if (log.length >= REPLAY_PER_DAY || log.filter(t => now - t < 3600e3).length >= REPLAY_PER_HOUR) { replayLog.set(u.id, log); return [429, {error: "too_many"}]; }
    log.push(now); replayLog.set(u.id, log);
    const all = db.replays = db.replays || {}; let id = replayNewId(); while (all[id]) id = replayNewId();
    const rc = b.rec && typeof b.rec === "object" ? b.rec : {};
    all[id] = {id, u: u.id, at: now, name: replayStr(u.name, 16), av: u.avatar | 0, fr: u.frame | 0, cc: replayStr(u.country, 2), v: 1, z: b.z === 1 ? 1 : 0, nb, n, nums: nums.slice(), city: replayStr(b.city, 24), tbl: replayStr(b.tbl, 24), f: b.f,
      kind: ["best", "worst", "trick"].includes(b.kind) ? b.kind : "", wk: replayStr(b.wk, 60), why: replayStr(b.why, 120),
      rec: {n: int(rc.n, 15), combo: int(rc.combo, 15), bank: int(rc.bank, 15), brk: !!rc.brk, won: !!rc.won, lost: !!rc.lost, cueP: !!rc.cueP, foul: !!rc.foul}};
    pruneReplays(); markDirty();
    return {id};
  },
  "GET /api/replay"(req, u) {   // the shot behind a shared link
    const id = String(new URL(req.url, "http://x").searchParams.get("id") || ""), r = REPLAY_ID.test(id) && (db.replays || {})[id];
    if (!r || Date.now() - r.at > REPLAY_TTL) return [404, {error: "gone"}];
    return {replay: {v: r.v, z: r.z, nb: r.nb, n: r.n, nums: r.nums, city: r.city, tbl: r.tbl, f: r.f, kind: r.kind, wk: r.wk, why: r.why, rec: r.rec}, by: {name: r.name, avatar: r.av, frame: r.fr, country: r.cc}, at: r.at};
  },
  "POST /api/src"(req, u) {   // the page reports the ad link it was opened from (startapp=c_NAME): opens, and new players (account made in the last 6 h, counted once)
    return jsonBody(req).then(b => {
      const n = String(b.src || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24); if (!n) return [400, {error: "bad_src"}];
      db.meta = db.meta || {}; const all = db.meta.src = db.meta.src || {}, r = all[n] = all[n] || {opens: 0, fresh: 0, first: Date.now()};
      r.opens++; r.last = Date.now();
      if (!u.src && Date.now() - u.created < 6 * 3600e3) { u.src = n; r.fresh++; }
      markDirty(); return {ok: true};
    });
  },
  "GET /api/src/stats"(req) {   // /api/src/stats?key=ADMIN_KEY (or the x-admin-key header)
    const k = req.headers["x-admin-key"] || new URL(req.url, "http://x").searchParams.get("key") || "";
    if (!ADMIN_KEY || !safeEq(String(k), ADMIN_KEY)) return [403, {error: "forbidden"}];
    return {sources: srcStats()};
  },
  async "POST /api/adstat"(req) {   // the Y8 page tells what the ad network answered to an ad break (viewed / notReady / frequencyCapped / ...): only counted per day, no account needed
    if (limited(req, "adstat", 120)) return [429, {error: "slow down"}];
    const b = await jsonBody(req), W = x => String(x == null ? "" : x).replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 24);
    const plat = W(b.p), type = W(b.t), status = W(b.s) || "none", name = W(b.n);
    if (!plat || !type) return [400, {error: "bad"}];
    db.meta = db.meta || {}; const all = db.meta.ads = db.meta.ads || {}, day = new Date().toISOString().slice(0, 10), d = all[day] = all[day] || {};
    const k = `${plat} | ${type} | ${name || "-"} | ${status}`, r = d[k] = d[k] || {n: 0, viewed: 0, ms: 0};
    if (Object.keys(d).length < 200) { r.n++; r.viewed += b.v ? 1 : 0; r.ms += Math.min(99999, Math.max(0, b.ms | 0)); }
    const days = Object.keys(all).sort(); while (days.length > 30) delete all[days.shift()];
    markDirty(); return {ok: true};
  },
  "GET /api/adstat"(req) {   // /api/adstat?key=ADMIN_KEY (or the x-admin-key header): per day, per ad break, what the ad network answered
    const k = req.headers["x-admin-key"] || new URL(req.url, "http://x").searchParams.get("key") || "";
    if (!ADMIN_KEY || !safeEq(String(k), ADMIN_KEY)) return [403, {error: "forbidden"}];
    return {days: ((db.meta || {}).ads) || {}};
  },
  "GET /admin/ads": () => [200, {__html: `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Reklama hisobi</title><style>body{font:15px system-ui;background:#0b1226;color:#e8eef7;max-width:760px;margin:16px auto;padding:0 12px}input,button{box-sizing:border-box;margin:6px 0;padding:11px;border-radius:10px;border:1px solid #3b4a74;background:#141d38;color:#fff;font:inherit}button{background:#1f9d4a;border:0;font-weight:700}table{border-collapse:collapse;width:100%;margin:6px 0 16px}td,th{border-bottom:1px solid #26335a;padding:5px 6px;text-align:left}small{opacity:.7}</style><h2>Y8 reklama hisobi</h2><small>Har bir reklama chaqirig'iga reklama tarmog'i nima javob bergani. <b>viewed</b> = reklama ko'rsatildi, <b>notReady / noAdPreloaded / frequencyCapped / timeout</b> = tarmoq reklama bermadi.</small><br><input id=k type=password placeholder="Admin kalit (ADMIN_KEY)"> <button onclick=go()>Ko'rsatish</button><div id=o></div><script>async function go(){const r=await fetch('/api/adstat',{headers:{'x-admin-key':k.value}});if(!r.ok){o.textContent='Xato: '+r.status;return}const j=(await r.json()).days,days=Object.keys(j).sort().reverse();let h='';for(const d of days){h+='<h3>'+d+'</h3><table><tr><th>chaqiriq</th><th>soni</th><th>ko\'rildi</th><th>o\'rtacha ms</th></tr>';for(const [n,v] of Object.entries(j[d]).sort((a,b)=>b[1].n-a[1].n))h+='<tr><td>'+n.replace(/[<>&]/g,'')+'</td><td>'+v.n+'</td><td>'+v.viewed+'</td><td>'+Math.round(v.ms/Math.max(1,v.n))+'</td></tr>';h+='</table>'}o.innerHTML=h||'Hali ma\'lumot yo\'q.'}</script>`}],
  "GET /api/adsgram/reward"(req) {
    if (limited(req, "adsgram", 600)) return [429, {error: "slow down"}];
    const q = new URL(req.url, "http://x").searchParams, key = String(q.get("key") || ""), tg = String(q.get("userid") || q.get("userId") || "").slice(0, 20);
    if (!AD_KEY || key.length !== AD_KEY.length || !crypto.timingSafeEqual(Buffer.from(key), Buffer.from(AD_KEY))) { console.log(`adsgram reward: refused, the key in the Reward URL does not match ADSGRAM_REWARD_KEY${AD_KEY ? "" : " (not set)"} (userid="${tg}"; the URL key has ${key.length} characters, ADSGRAM_REWARD_KEY has ${AD_KEY.length}${AD_KEY && key.toLowerCase() === AD_KEY.toLowerCase() ? "; they differ only by upper / lower case" : ""}${/\s/.test(key) ? "; the URL key contains a space (a + in the URL?)" : ""})`); return [403, {error: "forbidden"}]; }
    const acct = Object.values(db.users).find(x => x.auth && x.auth.telegram === tg);
    if (!acct) { console.log(`adsgram reward: no account is linked to the Telegram id "${tg}" (an empty id means the Reward URL lacks &userid=[userId])`); return [404, {error: "no user"}]; }
    const c = adCred.get(acct.id) || {n: 0, t: 0}; c.n = Math.min(5, c.n + 1); c.t = Date.now(); adCred.set(acct.id, c);
    console.log(`adsgram reward: credited Telegram id ${tg}`);
    return {ok: true};
  },
  "POST /api/ad/claim"(req, u) {   // the page asks for the reward after the video: one credit is used per claim
    const c = adCred.get(u.id);
    if (!c || c.n < 1 || Date.now() - c.t > 10 * 60e3) return {ok: false};
    c.n--; console.log(`adsgram claim: reward given to ${u.id}`); return {ok: true};
  },
  "GET /auth/done": () => [200, {__html: AUTH_DONE_PAGE}],
  async "POST /api/auth/begin"(req) {   // the app announces a browser sign-in before it opens the tab
    if (limited(req, "authbegin", 30)) return [429, {error: "slow down"}];
    const b = await jsonBody(req), s = String(b.s || ""), c = String(b.c || ""), provider = b.provider === "facebook" ? "facebook" : b.provider === "google" ? "google" : "";
    if (!provider || !AUTH_STATE_RE.test(s) || !AUTH_CH_RE.test(c)) return [400, {error: "bad_request"}];
    if (provider === "google" ? !GOOGLE_CLIENT_ID : !FB_APP_ID) return [404, {error: "not_set_up"}];
    if (authPend.size > 5000) authPendGc();
    if (authPend.size > 5000) return [503, {error: "busy"}];
    if (authPend.has(s)) return [409, {error: "exists"}];
    authPend.set(s, {c, t: Date.now(), provider, token: "", denied: false}); return {ok: true};
  },
  async "POST /api/auth/stash"(req) {   // the page the browser sign-in ends on hands the token over (see "sign-in in the phone's own browser")
    if (limited(req, "authstash", 40)) return [429, {error: "slow down"}];
    const b = await jsonBody(req), s = String(b.s || ""), p = AUTH_STATE_RE.test(s) && authPend.get(s);
    if (!p || p.token || p.denied) return [404, {error: "unknown"}];
    if (b.error) { p.denied = true; return {ok: true}; }   // the player pressed Cancel at Google / Facebook
    const provider = b.provider === "facebook" ? "facebook" : "google";
    if (provider !== p.provider) return [400, {error: "bad_provider"}];
    const v = await verifyProvider(provider, b.token);
    if (!v || (provider === "google" && v.nonce !== s)) return [401, {error: "bad_token"}];   // a Google token must have been asked for by THIS sign-in (nonce = state)
    p.token = String(b.token).slice(0, 4096); return {ok: true};
  },
  async "POST /api/auth/claim"(req) {
    if (limited(req, "authclaim", 240)) return [429, {error: "slow down"}];
    const b = await jsonBody(req), s = String(b.s || ""), p = AUTH_STATE_RE.test(s) && authPend.get(s);
    if (!p) return {error: "unknown"};
    const v = String(b.v || ""), want = Buffer.from(p.c), got = Buffer.from(crypto.createHash("sha256").update(v).digest("base64url"));
    if (v.length < 20 || v.length > 128 || want.length !== got.length || !crypto.timingSafeEqual(want, got)) return [403, {error: "bad_verifier"}];
    if (p.denied) { authPend.delete(s); return {error: "denied"}; }
    if (!p.token) return {wait: true};
    authPend.delete(s); return {provider: p.provider, token: p.token};   // handed over once
  },
  async "POST /api/auth/login"(req) {
    if (limited(req, "authlogin", 20)) return [429, {error: "slow down"}];
    const b = await jsonBody(req), provider = b.provider === "facebook" ? "facebook" : b.provider === "google" ? "google" : b.provider === "telegram" ? "telegram" : "";
    if (!provider) return [400, {error: "bad_provider"}];
    const v = await verifyProvider(provider, b.token);
    if (!v) return [401, {error: "bad_token"}];
    const noteTg = a => { if (provider === "telegram" && a) { a.tg = {...(a.tg || {}), wp: !!v.wp || !!(a.tg && a.tg.wp), lang: v.lang || (a.tg && a.tg.lang) || "", ...(v.wp ? {no: 0} : {})}; markDirty(); } };   // allows_write_to_pm: the bot may message this player
    const cur = auth(req), found = Object.values(db.users).find(x => x.auth && x.auth[provider] === v.sub), sw = b.mode === "switch";   // "switch": this Google / Facebook is its OWN account, never linked to the signed-in one
    if (found && sw && cur && found.id === cur.id) {
      if (!b.detach) return {sameAcct: true};   // already linked to this account: the client asks before it is detached and a separate account is made
      delete cur.auth[provider]; markDirty();
    } else if (found) { noteTg(found); notePic(found, v, provider); if (provider === "telegram") ensureTgPic(found); return {existing: found.id !== (cur && cur.id), id: found.id, token: found.token, code: found.code, save: found.save || null, savedAt: found.saveAt || 0, name: found.name, provName: cleanName(v.name), pic: picInfo(found)}; }
    if (cur && !sw) { cur.auth = {...(cur.auth || {}), [provider]: v.sub}; if (v.name && /^(O'yinchi\d{4}|Player|Siz)$/.test(cur.name || "")) cur.name = cleanName(v.name);   // a game-given default name becomes the real one
      noteTg(cur); notePic(cur, v, provider); if (provider === "telegram") ensureTgPic(cur); markDirty(); return {existing: false, linked: true, id: cur.id, token: cur.token, code: cur.code, save: null, savedAt: 0, name: cur.name, provName: cleanName(v.name), pic: picInfo(cur)}; }
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16), token = crypto.randomBytes(24).toString("hex"), code = newCode();
    const u = {id, token, code, name: cleanName(v.name || b.name), avatar: int(b.avatar, 999), frame: 0, level: 1, xp: 0, won: 0, wins: 0, games: 0,
      friends: [], referredBy: null, referrals: [], grants: [], inbox: [], gifted: {}, created: Date.now(), lastSeen: Date.now(),
      country: geoCountry(req) || cleanCountry(b.country), league: 0, week: curWeek(), weekWon: 0, auth: {[provider]: v.sub}};
    db.users[id] = u; db.codes[code] = id; noteTg(u); notePic(u, v, provider); if (provider === "telegram") ensureTgPic(u); markDirty();
    return {existing: false, created: true, id, token, code, save: null, savedAt: 0, name: u.name, provName: u.name, pic: picInfo(u)};
  },
  async "POST /api/register"(req) {
    if (limited(req, "reg", 10)) return [429, {error: "slow down"}];
    const b = await jsonBody(req);
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16), token = crypto.randomBytes(24).toString("hex");
    const code = newCode();
    const u = {id, token, code, name: cleanName(b.name), avatar: int(b.avatar, 999), frame: 0, level: 1, xp: 0, won: 0, wins: 0, games: 0,
      friends: [], referredBy: null, referrals: [], grants: [], inbox: [], gifted: {}, created: Date.now(), lastSeen: Date.now(),
      country: geoCountry(req) || cleanCountry(b.country), league: 0, week: curWeek(), weekWon: 0};
    db.users[id] = u; db.codes[code] = id; markDirty();
    return {id, token, code};
  },

  // Delete my account (Google Play requires it inside the app): everything linked to the player goes - the profile and its sign-in links, friends / requests / messages, club seat, invite links;
  // purchase and payment-order records stay for the accounting but lose the link to the player.
  async "POST /api/account/delete"(req, u) {
    const b = await jsonBody(req); if (b.confirm !== "DELETE") return [400, {error: "confirm"}];
    for (const x of Object.values(db.users)) {
      if (x.id === u.id) continue;
      if ((x.friends || []).includes(u.id)) x.friends = x.friends.filter(id => id !== u.id);
      if (x.frIn) x.frIn = x.frIn.filter(r => r.id !== u.id);
      if (x.frOut) x.frOut = x.frOut.filter(id => id !== u.id);
      if (x.gifted) delete x.gifted[u.id];
      if (x.vb) x.vb = x.vb.filter(id => id !== u.id);
      if (x.referrals) x.referrals = x.referrals.filter(id => id !== u.id);
      if (x.referredBy === u.id) x.referredBy = null;
    }
    for (const k of Object.keys(db.dms || {})) if (k.split("_").includes(u.id)) delete db.dms[k];
    for (let i = WORLD.length - 1; i >= 0; i--) if (WORLD[i].uid === u.id) WORLD.splice(i, 1);   // the world chat: his lines, his lobby posts and the reports about / by him go too
    for (const [k, w] of worldPosts) if (w.uid === u.id) worldPosts.delete(k);
    if (db.meta.wreports) db.meta.wreports = db.meta.wreports.filter(x => x.uid !== u.id && x.by !== u.id);
    if (db.meta.vreports) db.meta.vreports = db.meta.vreports.filter(x => x.uid !== u.id && x.by !== u.id);
    const c = u.club && db.clubs[u.club];
    if (c) { c.members = c.members.filter(id => id !== u.id); if (!c.members.length) delete db.clubs[c.id]; else if (c.owner === u.id) c.owner = c.members[0]; }
    for (const pu of Object.values(db.purchases || {})) if (pu.user === u.id) pu.user = null;
    for (const o of Object.values(db.p2p || {})) if (o.u === u.id) o.u = null;
    for (const [id, r] of Object.entries(db.replays || {})) if (r.u === u.id) delete db.replays[id];   // the shots he shared
    if (u.pid) { pidIndex.delete(u.pid); picDrop(u.pid); }
    delete db.codes[u.code]; delete db.users[u.id]; markDirty();
    const w = clients.get(u.id); if (w) { clients.delete(u.id); try { w.close(4002, "deleted"); } catch (e) {} }
    return {ok: true};
  },

  async "POST /api/sync"(req, u) {
    const b = await jsonBody(req);
    rollWeek();   // the week that just ended is closed (ranked, prizes granted) BEFORE this player's fields are moved to the new week; the 60-second timer alone leaves a minute after Monday 00:00 UTC in which a sync wiped last week's result
    if (b.name) u.name = cleanName(b.name);
    if (b.avatar !== undefined) { const av = int(b.avatar, 0x7fffffff); if (av < PID_MIN) u.avatar = Math.min(av, 999); else if (hasPic(u) && av === u.pid) u.avatar = av; }   // a number from 1000 up is a photo: only the player's own (a made-up one is ignored)
    ensureTgPic(u);
    if (b.frame !== undefined) u.frame = int(b.frame, 999);   // (was 99: the game has 128 frames, so every frame from #100 on - the scary, VIP and newest ones - was stored as #99 and the other players saw a wrong, oversized frame: the owner's arrow, Nov 16)
    if (cleanCountry(b.country)) u.country = cleanCountry(b.country);
    else if (!u.country) u.country = geoCountry(req);
    // weekly winnings come ONLY from verified online matches (finish()); device-reported totals never count (they include AI games and can be forged)
    if (b.wins !== undefined) { const w = int(b.wins); if (u.winsSeen === undefined) u.winsSeen = w; else if (w > u.winsSeen) { addChestWins(u, Math.min(CHEST_SYNC, w - u.winsSeen)); u.winsSeen = w; } }   // the club chest counts the wins the page reports, once each (first sync: nothing back-dated)
    for (const k of ["level", "won", "wins", "games"]) if (b[k] !== undefined) u[k] = Math.max(u[k] || 0, int(b[k]));
    if ((u.level | 0) > LV_MAX) u.level = LV_MAX;
    if (b.xp !== undefined) u.xp = int(b.xp);
    if (b.tbl !== undefined) u.tbl = /^[a-z]_[a-z]{3}$/.test(String(b.tbl)) ? String(b.tbl) : "";   // equipped exclusive table (badge)
    // Showdown event points (weekly): the device reports this week's total, the server keeps the highest value
    if (b.sd && b.sd.week === curWeek()) { if (u.sdWeek !== curWeek()) { u.sdWeek = curWeek(); u.sdPts = 0; } u.sdPts = Math.max(u.sdPts || 0, int(b.sd.pts, 1e7)); lbCache.clear(); }
    if (/^[a-z]{2}$/.test(String(b.lang || ""))) u.lang = String(b.lang);   // the language of the bot's messages
    if (b.prefs && typeof b.prefs === "object") u.prefs = {allowFriend: b.prefs.allowFriend !== false, showOnline: b.prefs.showOnline !== false, notifyTg: b.prefs.notifyTg !== false, chanName: b.prefs.chanName === true};   // chanName: off unless the player switched it on (their name may appear in the public channel)
    if (u.week !== curWeek()) { u.week = curWeek(); u.weekWon = 0; }
    const hold = [], grants = []; for (const g of u.grants || []) { const [now, later] = refundSplit(g, b.rf | 0); if (now) grants.push(now); if (later) hold.push(later); } u.grants = hold;
    markDirty();
    return {me: publicUser(u), tc: tcOf(u), chest: chestOf(u), grants, inbox: u.inbox || [], referredBy: u.referredBy, referrals: u.referrals.length, lastWeek: u.lastWeek || null, gLast: u.gLast || null, bought: u.bought || {}, cheer: u.cheer || {got: {}, sent: 0}, notify: notifyInfo(u), tgOff: !!(u.tg && u.tg.off), pic: picInfo(u)};
  },

  // my photo is no longer used in the game: the picture, its address and its number are forgotten (the avatar goes back to a game one)
  async "POST /api/photo/off"(req, u) {
    if (u.pid) { pidIndex.delete(u.pid); picDrop(u.pid); if (u.avatar === u.pid) u.avatar = 0; }
    delete u.pid; delete u.pic; delete u.picTg; delete u.picSrc; u.picTry = Date.now() + 30 * 864e5; markDirty();   // (picTry: the Bot API is not asked for it again for a month)
    return {ok: true};
  },

  async "POST /api/referral"(req, u) {
    const b = await jsonBody(req), code = String(b.code || "").toUpperCase().trim();
    const inviterId = db.codes[code];
    if (!inviterId) return [404, {error: "code_not_found"}];
    if (inviterId === u.id) return [400, {error: "own_code"}];
    if (u.referredBy) return [400, {error: "already_used"}];
    if (Date.now() - u.created > 7 * 864e5) return [400, {error: "too_late"}];
    const inv = db.users[inviterId];
    u.referredBy = inviterId; inv.referrals.push(u.id);
    grant(u, {...REFERRAL.invitee, kind: "referral", from: inv.name});
    grant(inv, {...REFERRAL.inviter, kind: "invited", from: u.name});
    makeFriends(u, inv);
    return {ok: true, reward: REFERRAL.invitee};
  },

  // a friend code only asks: the other player has to accept (see friendRequest)
  // the player allowed the bot to message them (Telegram's pop-up, or the Settings switch turned on): messages are on again, and the bot says hello so they know it works
  async "POST /api/tg/allow"(req, u) {
    if (!u.auth || !u.auth.telegram) return [400, {error: "no_telegram"}];
    u.tg = {...(u.tg || {}), wp: true, no: 0, off: false}; markDirty();
    tgPush(u, "start", {}, {force: true, start: ""});
    return {ok: true};
  },
  async "POST /api/friends/add"(req, u) {
    const b = await jsonBody(req), fid = db.codes[String(b.code || "").toUpperCase().trim()];
    return friendRequest(u, fid && db.users[fid]);
  },
  async "POST /api/friends/request"(req, u) {
    const b = await jsonBody(req), fid = b.id ? String(b.id) : db.codes[String(b.code || "").toUpperCase().trim()];
    return friendRequest(u, fid && db.users[fid]);
  },
  // the link in a share message (t.me/<bot>/<app>?startapp=f_CODE): a new player gets the invite bonus (and the two are friends at once), anybody else sends a friend request
  async "POST /api/friends/invite"(req, u) {
    const b = await jsonBody(req), code = String(b.code || "").toUpperCase().trim(), fid = db.codes[code], f = fid && db.users[fid];
    if (!f) return [404, {error: "code_not_found"}];
    if (f.id === u.id) return [400, {error: "own_code"}];
    if (isFriend(u, f)) return {ok: true, mode: "friends", friend: publicUser(f)};
    if (!u.referredBy && Date.now() - u.created <= 7 * 864e5 && !(u.referrals || []).includes(f.id)) {
      u.referredBy = f.id; f.referrals.push(u.id);
      grant(u, {...REFERRAL.invitee, kind: "referral", from: f.name});
      grant(f, {...REFERRAL.inviter, kind: "invited", from: u.name});
      makeFriends(u, f);
      return {ok: true, mode: "referral", reward: REFERRAL.invitee, friend: publicUser(f)};
    }
    const r = friendRequest(u, f);
    return Array.isArray(r) ? r : {...r, mode: r.accepted ? "friends" : "request"};
  },
  async "POST /api/friends/respond"(req, u) {
    const b = await jsonBody(req), id = String(b.id || ""), f = db.users[id];
    if (!(u.frIn || []).some(r => r.id === id) || !f) { u.frIn = (u.frIn || []).filter(r => r.id !== id); markDirty(); return [404, {error: "no_request"}]; }
    if (b.accept) {
      if (u.friends.length >= FRIENDS_MAX || f.friends.length >= FRIENDS_MAX) return [400, {error: "friends_full"}];
      makeFriends(u, f); tellAccepted(f, u);
      return {ok: true, accepted: true, friend: publicUser(f)};
    }
    dropReq(u, f);
    u.frRej = u.frRej || {}; u.frRej[id] = Date.now();
    for (const [k, t] of Object.entries(u.frRej)) if (Date.now() - t > FR_COOLDOWN) delete u.frRej[k];
    markDirty();
    return {ok: true, rejected: true};
  },
  async "POST /api/friends/remove"(req, u) {
    const f = db.users[String((await jsonBody(req)).id || "")];
    if (!f) return [404, {error: "not_found"}];
    u.friends = u.friends.filter(x => x !== f.id); f.friends = f.friends.filter(x => x !== u.id);
    dropReq(u, f); delete db.dms[dmKey(u.id, f.id)]; markDirty();
    return {ok: true};
  },
  "GET /api/notify"(req, u) { return notifyInfo(u); },
  // ---------------- direct messages between friends (kept 80 per pair, 60 days; the same swear filter as the game chat)
  "GET /api/dm"(req, u) {
    const q = new URL(req.url, "http://x").searchParams, f = db.users[q.get("with") || ""];
    if (!f || !isFriend(u, f)) return [403, {error: "not_friends"}];
    const arr = db.dms[dmKey(u.id, f.id)] || [], last = arr.length ? arr[arr.length - 1].at : 0;
    u.dmSeen = u.dmSeen || {};
    if ((u.dmSeen[f.id] || 0) < last) { u.dmSeen[f.id] = last; markDirty(); }
    return {friend: publicUser(f), msgs: arr.slice(-60).map(m => ({me: m.f === u.id, t: m.t, at: m.at}))};
  },
  async "POST /api/dm/send"(req, u) {
    const b = await jsonBody(req), f = db.users[String(b.to || "")];
    if (!f || !isFriend(u, f)) return [403, {error: "not_friends"}];
    const text = cleanChat(String(b.text || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, DM_LEN));
    if (!text) return [400, {error: "empty"}];
    const now = Date.now();
    if (now - (u.lastDm || 0) < 700) return [429, {error: "slow"}];
    if (!u.dmWin || now - u.dmWin.t > 60e3) u.dmWin = {t: now, n: 0};
    if (++u.dmWin.n > 25) return [429, {error: "slow"}];
    u.lastDm = now;
    const key = dmKey(u.id, f.id), arr = db.dms[key] = db.dms[key] || [];
    arr.push({f: u.id, t: text, at: now}); if (arr.length > DM_KEEP) arr.splice(0, arr.length - DM_KEEP);
    u.dmSeen = u.dmSeen || {}; u.dmSeen[f.id] = now;   // writing to a friend means the thread has been read up to here
    markDirty();
    wsSend(clients.get(f.id), {t: "dm", from: u.id, name: u.name, text});
    tgPush(f, "dm", {name: u.name}, {start: "m_" + u.id, key: "dm:" + u.id, gap: 5 * 60e3});
    return {ok: true, msg: {me: true, t: text, at: now}};
  },
  // ---------------- cloud save: the whole game progress, so a player keeps it on a new phone or browser
  async "POST /api/save"(req, u) {
    const raw = (await readBody(req, 256 * 1024)).toString("utf8");
    let b; try { b = JSON.parse(raw); } catch (e) { return [400, {error: "bad_json"}]; }
    if (!b.save || typeof b.save !== "object") return [400, {error: "no_save"}];
    const at = int(b.save.savedAt);
    if (u.save && at < (u.saveAt || 0)) return {ok: false, newer: true, savedAt: u.saveAt};   // never overwrite a newer save
    u.save = b.save; u.saveAt = at || Date.now(); markDirty();
    return {ok: true, savedAt: u.saveAt};
  },
  "GET /api/save"(req, u) { return {save: u.save || null, savedAt: u.saveAt || 0}; },
  // a recovery key lets the player sign in to the same account on another device (ID code + key)
  async "POST /api/recovery/key"(req, u) {
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let k = ""; for (let i = 0; i < 10; i++) k += A[crypto.randomInt(A.length)];
    u.rkey = crypto.createHash("sha256").update(u.id + ":" + k).digest("hex"); markDirty();
    return {key: k.slice(0, 5) + "-" + k.slice(5)};
  },
  async "POST /api/recover"(req) {
    const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    const t = recoverTries.get(ip) || {n: 0, at: Date.now()};
    if (Date.now() - t.at > 3600e3) { t.n = 0; t.at = Date.now(); }
    if (++t.n > 10) { recoverTries.set(ip, t); return [429, {error: "too_many"}]; }
    recoverTries.set(ip, t);
    const b = await jsonBody(req), id = db.codes[String(b.code || "").toUpperCase().trim()], u = id && db.users[id];
    const key = String(b.key || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!u || !u.rkey || crypto.createHash("sha256").update(u.id + ":" + key).digest("hex") !== u.rkey) return [403, {error: "bad_key"}];
    return {id: u.id, token: u.token, code: u.code, save: u.save || null, savedAt: u.saveAt || 0};
  },
  "GET /api/friends/suggested"(req, u) {
    const now = Date.now();
    const list = Object.values(db.users).filter(x => x.id !== u.id && !u.friends.includes(x.id) && !(x.prefs && x.prefs.allowFriend === false) && !(x.frRej && x.frRej[u.id] && now - x.frRej[u.id] < FR_COOLDOWN))
      .sort((a, b) => (clients.has(b.id) - clients.has(a.id)) || (b.lastSeen || 0) - (a.lastSeen || 0) || ((b.country === u.country) - (a.country === u.country)))
      .slice(0, 20).map(x => ({...publicUser(x), ago: x.lastSeen ? now - x.lastSeen : null, sent: (u.frOut || []).includes(x.id), inc: (u.frIn || []).some(r => r.id === x.id)}));
    return {players: list};
  },
  "GET /api/friends"(req, u) {
    const d = today();
    return {
      friends: u.friends.map(id => db.users[id]).filter(Boolean).map(f => ({...publicUser(f), canGift: (u.gifted || {})[f.id] !== d, unread: dmUnread(u, f)})),
      incoming: (u.frIn || []).map(r => { const x = db.users[r.id]; return x ? {...publicUser(x), at: r.at} : null; }).filter(Boolean),
      outgoing: (u.frOut || []).map(id => db.users[id]).filter(Boolean).map(publicUser),
    };
  },
  async "POST /api/gift"(req, u) {
    const b = await jsonBody(req), d = today(), ids = [].concat(b.to || []).slice(0, 100);
    let sent = 0;
    u.gifted = u.gifted || {};
    for (const id of ids) {
      if (!u.friends.includes(id) || u.gifted[id] === d || !db.users[id]) continue;
      u.gifted[id] = d; grant(db.users[id], {...GIFT, kind: "gift", from: u.name}); sent++;
    }
    return {sent};
  },
  async "POST /api/champion"(req, u) {   // tell friends and club mates that this player just won a championship cup
    const b = await jsonBody(req), cup = ["c1", "c2", "c3", "c4"].includes(b.cup) || /^cc_[a-z]{2,4}$/.test(String(b.cup)) ? b.cup : null;   // c1-c4 continental cups, cc_<city> city cups
    if (!cup) return [400, {error: "bad_cup"}];
    const now = Date.now(); if (u.champAt && now - u.champAt < 60e3) return {sent: 0};
    u.champAt = now;
    const ids = new Set(u.friends || []); if (u.club && db.clubs[u.club]) for (const id of db.clubs[u.club].members) ids.add(id);
    ids.delete(u.id); let sent = 0;
    for (const id of ids) if (db.users[id]) { grant(db.users[id], {coins: 0, kind: "champ", from: u.name, cup}); sent++; }
    return {sent};
  },
  async "POST /api/gift/request"(req, u) {
    const b = await jsonBody(req), ids = [].concat(b.to || []).slice(0, 100);
    let sent = 0;
    for (const id of ids) {
      const f = db.users[id];
      if (!f || !u.friends.includes(id)) continue;
      f.inbox = (f.inbox || []).filter(m => !(m.kind === "request" && m.fromId === u.id)).slice(-50);
      f.inbox.push({kind: "request", fromId: u.id, from: u.name, at: Date.now()}); sent++;
    }
    markDirty();
    return {sent};
  },
  async "POST /api/inbox/clear"(req, u) { const b = await jsonBody(req); u.inbox = b.kind ? (u.inbox || []).filter(m => m.kind !== b.kind) : []; markDirty(); return {ok: true}; },
  // challenge a friend: the friend gets an inbox message (and a live ping when online) with a private lobby code
  async "POST /api/challenge"(req, u) {
    const b = await jsonBody(req), f = db.users[String(b.to || "")];
    if (!f) return [404, {error: "not_found"}];
    const code = String(b.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8), city = String(b.city || "lon").slice(0, 8), game = BG_MAX[String(b.game || "")] || String(b.game || "") === "team" ? String(b.game) : "";   // (game: the room of a board / arcade game - the room window's "Challenge a friend"; none: a billiards lobby)
    if (code.length < 4) return [400, {error: "bad_code"}];
    f.inbox = (f.inbox || []).filter(m => !(m.kind === "challenge" && m.fromId === u.id)).slice(-50);
    f.inbox.push({kind: "challenge", fromId: u.id, from: u.name, avatar: u.avatar, code, city, ...(game ? {game} : {}), at: Date.now()});
    wsSend(clients.get(f.id), {t: "challenge", from: u.name, code, city, ...(game ? {game} : {})});
    if (isFriend(u, f)) tgPush(f, "play", {name: u.name}, {start: game === "team" ? "t_" + code : game ? "b_" + code : code, key: "play:" + u.id, gap: 10 * 60e3});
    markDirty();
    return {ok: true};
  },

  // ?scope=world | country | friends | league   — ranked by this week's winnings
  // ---------------- clubs: unlocked at level 6, up to 50 members, ranked by the members' weekly winnings
  "GET /api/clubs"(req, u) {
    const q = new URL(req.url, "http://x").searchParams.get("q") || "";
    let list = Object.values(db.clubs);
    if (q) list = list.filter(c => c.name.toLowerCase().includes(q.toLowerCase().slice(0, 20)));
    return {clubs: list.map(clubInfo).sort((a, b) => b.score - a.score || b.members - a.members).slice(0, 60), mine: u.club || null, max: CLUB_MAX, minLevel: CLUB_LEVEL};
  },
  "GET /api/clubs/mine"(req, u) {
    const c = db.clubs[u.club]; if (!c) return {club: null};
    const members = c.members.map(id => db.users[id]).filter(Boolean).map(m => ({...publicUser(m), role: m.id === c.owner ? "owner" : "member", cwins: m.cw && m.cw.week === curWeek() ? m.cw.n : 0}))
      .sort((a, b) => b.weekWon - a.weekWon);
    return {club: {...clubInfo(c), desc: c.desc || "", owner: c.owner, lastWeek: c.lastWeek || null}, members, chat: (c.chat || []).slice(-50), prizes: CLUB_PRIZES, chest: clubChest(c, u)};
  },
  async "POST /api/clubs/create"(req, u) {
    const b = await jsonBody(req);
    if ((u.level || 1) < CLUB_LEVEL) return [403, {error: "level"}];
    if (u.club && db.clubs[u.club]) return [400, {error: "in_club"}];
    const name = String(b.name || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 20);
    if (name.length < 3) return [400, {error: "name"}];
    if (Object.values(db.clubs).some(c => c.name.toLowerCase() === name.toLowerCase())) return [400, {error: "name_taken"}];
    const id = "k" + crypto.randomBytes(6).toString("hex");
    db.clubs[id] = {id, name, badge: int(b.badge, 49), color: int(b.color, 7), desc: String(b.desc || "").replace(/[<>]/g, "").slice(0, 80), owner: u.id, members: [u.id], created: Date.now(), chat: [], league: 0};
    u.club = id; markDirty();
    return {ok: true, club: clubInfo(db.clubs[id])};
  },
  async "POST /api/clubs/join"(req, u) {
    const b = await jsonBody(req), c = db.clubs[String(b.id || "")];
    if (!c) return [404, {error: "not_found"}];
    if ((u.level || 1) < CLUB_LEVEL) return [403, {error: "level"}];
    if (u.club && db.clubs[u.club]) return [400, {error: "in_club"}];
    if (c.members.length >= CLUB_MAX) return [400, {error: "full"}];
    c.members.push(u.id); u.club = c.id; clubSay(c, null, "join:" + u.name); markDirty();
    return {ok: true};
  },
  async "POST /api/clubs/leave"(req, u) {
    const c = db.clubs[u.club]; u.club = null;
    if (c) {
      c.members = c.members.filter(id => id !== u.id);
      if (!c.members.length) delete db.clubs[c.id];
      else { if (c.owner === u.id) c.owner = c.members[0]; clubSay(c, null, "leave:" + u.name); }
    }
    markDirty();
    return {ok: true};
  },
  async "POST /api/clubs/chest"(req, u) {   // take a reached step of the club chest (once a week per step; only a member who won this week)
    if (limited(req, "chest", 30)) return [429, {error: "slow down"}];
    const c = db.clubs[u.club]; if (!c) return [400, {error: "no_club"}];
    const b = await jsonBody(req), k = Math.floor(+b.tier), t = CHEST_TIERS.find(x => x.k === k); if (!t) return [400, {error: "bad_tier"}];
    const ch = clubChest(c, u), need = ch.tiers.find(x => x.k === k).need;
    if (ch.wins < need) return [409, {error: "not_yet"}];
    if (ch.mine < 1) return [409, {error: "no_wins"}];
    if (ch.got.includes(k)) return [409, {error: "taken"}];
    u.cw.got = [...(u.cw.got || []), k];
    grant(u, {coins: t.coins, cash: 0, kind: "clubchest", from: c.name}); markDirty();
    return {ok: true, coins: t.coins, chest: clubChest(c, u)};
  },
  async "POST /api/clubs/chat"(req, u) {
    const b = await jsonBody(req), c = db.clubs[u.club];
    if (!c) return [400, {error: "no_club"}];
    const text = String(b.text || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 140);
    if (!text) return [400, {error: "empty"}];
    if (Date.now() - (u.lastChat || 0) < 1500) return [429, {error: "slow"}];
    u.lastChat = Date.now(); clubSay(c, u, text); markDirty();
    return {ok: true, chat: c.chat.slice(-50)};
  },
  "GET /api/leaderboard"(req, u) {
    const scope = new URL(req.url, "http://x").searchParams.get("scope") || "world";
    const lg = u.league || 0, cc = u.country || "";
    if (scope === "showdown") {
      const w = curWeek(), pts = x => x.sdWeek === w ? x.sdPts || 0 : 0;
      const c = lbCache.get("sd"); let list;
      if (c && Date.now() - c.at < 20000) list = c.list;
      else { list = Object.values(db.users).filter(x => pts(x) > 0 || x.id === u.id).sort((a, b) => pts(b) - pts(a)); lbCache.set("sd", {at: Date.now(), list}); }
      if (!list.includes(u)) list = [...list, u];
      const rank = list.indexOf(u);
      const row = x => ({...publicUser(x), sd: pts(x)});
      return {scope, week: w, endsAt: weekEndsAt(), top: list.slice(0, 100).map(row), me: {...row(u), rank: rank + 1}, total: list.length};
    }
    if (scope === "clubs") {
      const list = Object.values(db.clubs).map(clubInfo).sort((x, y) => y.score - x.score || y.members - x.members), mi = list.findIndex(c => c.id === u.club);
      return {scope, week: curWeek(), endsAt: weekEndsAt(), prizes: CLUB_PRIZES, clubs: list.slice(0, 100), mine: mi < 0 ? null : {...list[mi], rank: mi + 1}, total: list.length};
    }
    const all = scope === "country" ? board("c:" + cc, x => (x.country || "") === cc)
      : scope === "league" ? board("l:" + lg, x => (x.league || 0) === lg)
      : scope === "friends" ? Object.values(db.users).filter(x => x.id === u.id || u.friends.includes(x.id))
          .sort((a, b) => publicUser(b).weekWon - publicUser(a).weekWon || b.won - a.won)
      : board("world", () => true);
    const rank = all.findIndex(x => x.id === u.id);
    const n = all.length;
    return {scope, week: curWeek(), endsAt: weekEndsAt(), prizes: scope === "country" ? COUNTRY_PRIZES : WEEK_PRIZES, leagues: LEAGUES, country: cc, league: lg,
      promote: scope === "league" && lg < LEAGUES.length - 1 ? Math.max(1, Math.ceil(n * 0.2)) : 0,
      demote: scope === "league" && lg > 0 && n >= 5 ? Math.floor(n * 0.2) : 0,
      instant: LEAGUE_INSTANT(lg), lgPrize: LEAGUE_PRIZE_1ST[Math.min(lg, LEAGUE_PRIZE_1ST.length - 1)],
      top: all.slice(0, 100).map(publicUser), me: {...publicUser(u), rank: rank < 0 ? null : rank + 1}, total: n};
  },
  "GET /api/elo"(req, u) {   // the Elo table of one game (?game= eight / nine / shashka / magic / mafia / hockey / ludo) for the world or one country (?cc=UZ): drawn every 15 minutes; this player's own numbers are live
    const q = new URL(req.url, "http://x").searchParams, v = ELO.view(String(q.get("game") || ""), String(q.get("cc") || "").toUpperCase(), u);
    return v || [400, {error: "bad_game"}];
  },
  "GET /api/gboard"(req, u) {   // the weekly board of one of the other games
    const game = new URL(req.url, "http://x").searchParams.get("game") || "";
    if (!GW_GAMES.includes(game)) return [400, {error: "bad_game"}];
    const w = curWeek(), c = gwCache.get(game); let list;
    if (c && c.w === w && Date.now() - c.at < 15000) list = c.list; else { list = gwList(game, w); gwCache.set(game, {w, at: Date.now(), list}); }
    const row = x => ({...publicUser(x), gw: gwWins(x, game, w)}), rank = list.indexOf(u);
    return {game, week: w, endsAt: weekEndsAt(), prizes: GW_PRIZES, top: list.slice(0, 100).map(row), me: {...row(u), rank: rank < 0 ? null : rank + 1}, total: list.length};
  },
  "GET /api/gboard/lastweek"(req, u) {   // "O'tgan hafta" of one game (?game=): the top ten of the week that ended, and this player's own place and prize; without ?game= all five games at once (the window with the five tabs)
    const game = new URL(req.url, "http://x").searchParams.get("game") || "";
    if (game && !GW_GAMES.includes(game)) return [400, {error: "bad_game"}];
    const s = (db.meta && db.meta.state) || {}, gl = s.gLast, mine = gl && u.gLast && u.gLast.week === gl.week ? u.gLast.g || {} : {};
    if (!game) return {prizes: GW_PRIZES, week: gl && gl.week || null, games: Object.fromEntries(GW_GAMES.map(k => [k, ((gl && gl.games) || {})[k] || []])), me: mine};
    return {game, prizes: GW_PRIZES, lastWeek: gl && gl.week ? {week: gl.week, top: (gl.games || {})[game] || []} : null, me: mine[game] || null};
  },
  "GET /api/leaderboard/lastweek"(req, u) {
    const s = (db.meta && db.meta.state) || {};
    const lw = s.lastWeek ? {...s.lastWeek, countries: undefined} : null;
    return {lastWeek: lw, me: u.lastWeek || null, prizes: WEEK_PRIZES, countryPrizes: COUNTRY_PRIZES, countryTop: ((s.lastWeek && s.lastWeek.countries) || {})[u.country || ""] || []};
  },

  // Telegram Stars: the page asks for an invoice link, opens it with Telegram.WebApp.openInvoice, Telegram calls the webhook (pre_checkout_query, then successful_payment) and the purchase is handed over through fulfill() like any other payment.
  async "POST /api/stars/invoice"(req, u) {
    if (!TG_BOT_TOKEN) return [503, {error: "payments_not_configured"}];
    const b = await jsonBody(req), sku = SKUS[b.sku];
    if (!sku || !sku.usd) return [400, {error: "bad_sku"}];
    const bad = starsRefuse(u, b.sku); if (bad) return [bad === "sold_out" ? 409 : 400, {error: bad}];
    const stars = starsFor(sku); if (stars > 10000) return [400, {error: "too_expensive"}];
    try {
      const link = await tgApi("createInvoiceLink", {title: `Royal Billiard 8 — ${sku.name}`.slice(0, 32), description: `Royal Billiard 8 — ${sku.name}`.slice(0, 255), payload: `${u.id}:${b.sku}`, currency: "XTR", prices: [{label: sku.name.slice(0, 32), amount: stars}]});
      return {link, stars};
    } catch (e) { console.error("stars invoice:", e.message); return [502, {error: "stars_error", detail: String(e.message).slice(0, 120)}]; }   // Telegram's own reason goes to the page (shown in the toast) so a failing invoice can be diagnosed from a phone
  },

  // Google Play Billing (the Android app, see play.js): the app buys a 💎 pack with Google Play and sends the purchase token here. The server asks Google whether it is a real, paid purchase of that pack,
  // hands the 💎 over ONCE through fulfill() (the same grant as a card payment) and consumes the purchase so the pack can be bought again. The packs are the six gems_* SKUs: the Play Console product ids are the same.
  "GET /api/play/status"(req, u) {   // before the Google window opens the app asks: can this server verify a purchase at all? (no - nobody should be charged) and which account tag to give Google
    return {configured: PLAY.configured(), acct: PLAY.accountTag(u.id), skus: playSkus(), tc: tcBuyLeft(u)};   // (tc: how many table coins this player may still buy today - the app says so before Google charges)
  },
  async "POST /api/play/verify"(req, u) {
    if (!PLAY.configured()) return [503, {error: "play_not_configured"}];
    const b = await jsonBody(req), skuId = String(b.sku || ""), token = String(b.token || "");
    if (!playSkus().includes(skuId) || !/^[A-Za-z0-9._-]{16,2000}$/.test(token)) return [400, {error: "bad_request"}];
    if (limited(req, "playv", 60)) return [429, {error: "slow_down"}];
    const sku = SKUS[skuId], payId = "gp_" + crypto.createHash("sha256").update(token).digest("hex").slice(0, 40);   // one purchase token = one payment id: the same token can never pay twice
    let rec = db.purchases[payId], again = !!rec && !payUnsaved.has(payId);
    if (rec && rec.user !== u.id) return [403, {error: "other_account"}];   // already delivered to another player
    if (!rec) {
      let g; try { g = await PLAY.lookup(skuId, token); } catch (e) { console.error("play lookup:", e.message); return [502, {error: "play_down", detail: String(e.message).slice(0, 120)}]; }
      if (!g.ok) { if (g.error !== "bad_token") console.error(`play lookup: ${g.error} ${g.status} ${g.detail}`); return [g.error === "bad_token" ? 400 : 502, {error: g.error, detail: g.detail}]; }
      if (g.state === "pending") return [202, {pending: true}];   // paid with a slow method (cash at a shop ...): Google has not got the money yet, the app asks again later
      if (g.state !== "purchased") return [402, {error: "canceled"}];
      if (g.account && g.account !== PLAY.accountTag(u.id)) return [403, {error: "other_account"}];   // the purchase was made for another player's account
      if (db.purchases[payId] && db.purchases[payId].user !== u.id) return [403, {error: "other_account"}];   // someone else's request for this token finished while we were asking Google
      again = !!db.purchases[payId];   // (or this player's own second request)
      if (!await fulfill(payId, u.id, skuId, Math.round((sku.play || sku.usd) * 100))) return [500, {error: "save_failed"}];   // the app asks again
      rec = db.purchases[payId];
      if (rec) { rec.gp = g.orderId; if (g.consumed) rec.fin = "consumed"; else if (g.acked && PLAY_KEEP.has(skuId)) rec.fin = "acked"; markDirty(); }
      if (!again) console.log(`google play: ${u.id} bought ${skuId} (${g.orderId}${g.test ? ", test purchase" : ""})`);
    } else if (!await paySaved(payId)) return [500, {error: "save_failed"}];   // (delivered, but the database did not answer then and does not now: Google is not told "done" for something a restart could lose)
    const keep = PLAY_KEEP.has(skuId);   // "adfree": acknowledged only (the player keeps it); a 💎 / 💵 pack: consumed (else at least acknowledged)
    if (keep && rec && rec.void) return [402, {error: "refunded"}];   // Google refunded it: it is not this player's any more
    if (rec && rec.fin !== "consumed" && !(keep && rec.fin === "acked")) { const f = await PLAY.finish(skuId, token, keep); if (f) { rec.fin = f; markDirty(); } }   // a purchase that stays unconsumed blocks the next purchase of the pack, an unacknowledged one is refunded after 3 days
    return {ok: true, sku: skuId, gems: sku.gems, again, fin: (rec && rec.fin) || "", ...(rec && rec.owe ? {owe: rec.owe} : {})};   // (owe: table coins of this pack that paid off a refunded one)
  },

  // Telegram Payments with a card provider: same shape as the Stars invoice, paid in TG_PAY_CUR through the provider token
  async "POST /api/tgpay/invoice"(req, u) {
    if (!TG_BOT_TOKEN || !TG_PAY_TOKEN) return [503, {error: "payments_not_configured"}];
    if (!p2pUz(u)) return [403, {error: "not_available"}];   // the card provider charges so'm: only for Uzbekistan
    const b = await jsonBody(req), sku = SKUS[b.sku];
    if (!sku || !sku.usd) return [400, {error: "bad_sku"}];
    const bad = starsRefuse(u, b.sku); if (bad) return [bad === "sold_out" ? 409 : 400, {error: bad}];
    try {
      const link = await tgApi("createInvoiceLink", {title: `Royal Billiard 8 — ${sku.name}`.slice(0, 32), description: `Royal Billiard 8 — ${sku.name}`.slice(0, 255), payload: `${u.id}:${b.sku}`, provider_token: TG_PAY_TOKEN, currency: TG_PAY_CUR, prices: [{label: sku.name.slice(0, 32), amount: payFor(sku)}]});
      return {link, amount: payFor(sku) / 100, currency: TG_PAY_CUR};
    } catch (e) { console.error("tgpay invoice:", e.message); return [502, {error: "pay_error", detail: String(e.message).slice(0, 120)}]; }
  },

  // ---- card-to-card payments (see P2P_* above)
  async "POST /api/p2p/order"(req, u) {
    const b = await jsonBody(req), sku = SKUS[b.sku], mode = b.mode === "atm" ? "atm" : "auto", uz = p2pUz(u);
    if (!p2pModes(uz)[mode]) return [503, {error: "not_configured"}];
    if (!sku || !sku.usd) return [400, {error: "bad_sku"}];
    const bad = starsRefuse(u, b.sku); if (bad) return [bad === "sold_out" ? 409 : 400, {error: bad}];
    if (limited(req, "p2p", 20)) return [429, {error: "slow_down"}];
    const now = Date.now(); p2pSweep(now);
    const mine = Object.values(db.p2p).filter(o => o.u === u.id && o.st === "pending");
    const same = mine.find(o => o.sku === b.sku && o.mode === mode); if (same) return p2pView(same);   // the same item again: the same amount, not a second order
    if (mine.length >= 3) return [429, {error: "too_many_open"}];
    const base = p2pBase(sku); let amt = base;
    if (mode === "auto") {   // a unique, not round amount: it is how the incoming transfer is recognised
      const used = new Set(Object.values(db.p2p).filter(o => o.mode === "auto" && (o.st === "pending" || (o.st === "exp" && now - o.exp < P2P_LATE))).map(o => o.amt)), span = used.size < 40 ? 99 : 999; let found = false;
      for (let i = 0; i < 80 && !found; i++) { const a = base + 1 + crypto.randomInt(0, span); if (a % 10 && !used.has(a)) { amt = a; found = true; } }
      if (!found) return [503, {error: "busy"}];
    }
    const o = {id: crypto.randomBytes(4).toString("hex"), u: u.id, sku: b.sku, amt, base, mode, f: uz ? 0 : 1, at: now, exp: now + (mode === "auto" ? (+process.env.P2P_TTL_MS || 30 * 60e3) : 3 * 864e5), st: "pending", rc: 0};
    db.p2p[o.id] = o; markDirty();
    return p2pView(o);
  },
  async "POST /api/p2p/status"(req, u) {
    const b = await jsonBody(req), o = db.p2p[String(b.id || "")];
    if (!o || o.u !== u.id) return [404, {error: "not_found"}];
    p2pSweep(); return {st: o.st, rej: o.rej | 0, rejAt: o.rejAt | 0};   // rej: how many times the admin said "not confirmed" (the order stays open: a real payment may still come)
  },
  // "I paid - check": the SMS list is searched again; if the money is not seen yet the admin gets a Telegram message with Confirm / Reject for this order (so a paid order never waits for nobody)
  async "POST /api/p2p/check"(req, u) {
    if (limited(req, "p2pck", 30)) return [429, {error: "slow_down"}];
    const b = await jsonBody(req), now = Date.now(); p2pSweep(now);
    const list = Object.values(db.p2p).filter(o => o.u === u.id && (b.id ? o.id === String(b.id) : true) && (o.st === "pending" || (o.st === "exp" && o.mode === "auto" && now - o.exp < P2P_LATE)));
    const paid = [], asked = []; let waiting = 0;
    for (const o of list) {
      if (o.mode === "auto" && p2pSeen(o)) { if (o.st === "exp") { o.st = "pending"; o.late = true; } if (await p2pDecide(o.id, true, "check") === "paid") { paid.push(o.id); continue; } }
      waiting++;
      if (P2P_ADMIN && (!o.askAt || now - o.askAt >= P2P_ASK_GAP)) {   // EVERY press of "I paid - check" reaches the admin (only a double tap within a couple of seconds is one message)
        o.askAt = now; o.chk = (o.chk | 0) + 1; markDirty();
        tgApi("sendMessage", {chat_id: ADMIN_TG, text: `💳 To'ladim deyapti #${o.id}${o.chk > 1 ? " — " + o.chk + "-marta bosdi" : ""}\n👤 ${String(u.name || "").slice(0, 30)} (${u.id.slice(0, 6)})\n🛒 ${SKUS[o.sku] ? SKUS[o.sku].name : o.sku}\n💵 ${o.f ? "$" + SKUS[o.sku].usd + " (" + o.amt + " so'm)" : o.amt + " so'm"}\n⏱ ${Math.round((now - o.at) / 60000)} daqiqa oldin${o.rej ? "\n❌ Oldin " + o.rej + " marta rad etilgan" : ""}\nBank SMS hali kelmagan. Pul kartaga tushgan bo'lsa tasdiqlang:`, reply_markup: {inline_keyboard: [[{text: "✅ Tasdiqlash", callback_data: "p2p:ok:" + o.id}, {text: "❌ Rad etish", callback_data: "p2p:no:" + o.id}]]}}).catch(e => console.error("p2p ask admin:", e.message));
        asked.push(o.id);
      }
    }
    const L = db.meta.p2pn || {};
    return {paid, waiting, asked: asked.length, st: b.id && list[0] ? list[0].st : undefined, orders: list.length, sms: !!L.n, rej: b.id && list[0] ? list[0].rej | 0 : undefined};
  },
  async "POST /api/p2p/receipt"(req, u) {   // the ATM receipt photo goes to the admin's Telegram chat with Confirm / Reject buttons
    if (!P2P_ADMIN || !P2P_CARDS.length) return [503, {error: "not_configured"}];
    if (limited(req, "p2prc", 10)) return [429, {error: "slow_down"}];
    let b; try { b = JSON.parse((await readBody(req, 4 * 1024 * 1024)).toString("utf8") || "{}"); } catch (e) { return [400, {error: "bad_body"}]; }
    const o = db.p2p[String(b.id || "")];
    if (!o || o.u !== u.id || o.mode !== "atm") return [404, {error: "not_found"}];
    if (o.st !== "pending") return [409, {error: o.st}];
    if (o.rc >= 3) return [429, {error: "too_many_receipts"}];
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.image || ""));
    if (!m) return [400, {error: "bad_image"}];
    const buf = Buffer.from(m[2], "base64"); if (buf.length < 800 || buf.length > 3e6) return [400, {error: "bad_image"}];
    try {
      await tgPhoto(ADMIN_TG, buf, m[1], `🧾 Chek #${o.id}\n👤 ${String(u.name || "").slice(0, 30)} (${u.id.slice(0, 6)})\n🛒 ${SKUS[o.sku].name}\n💵 ${o.f ? "$" + SKUS[o.sku].usd + " (" + o.amt + " so'm)" : o.amt + " so'm"}${o.f ? "\n🌍 " + String(u.country || "?") : ""}`, {inline_keyboard: [[{text: "✅ Tasdiqlash", callback_data: "p2p:ok:" + o.id}, {text: "❌ Rad etish", callback_data: "p2p:no:" + o.id}]]});
    } catch (e) { console.error("p2p receipt:", e.message); return [502, {error: "receipt_error", detail: String(e.message).slice(0, 120)}]; }
    o.rc++; markDirty(); return {ok: true};
  },
  async "POST /api/p2p/notify"(req) {   // the owner's phone forwards the bank SMS here:  POST /api/p2p/notify?key=...  {"text": "<the SMS>"}  (or the key in the x-notify-key header)
    if (!P2P_KEY || !P2P_CARDS.length) return [503, {error: "not_configured"}];
    if (limited(req, "p2pn", 120)) return [429, {error: "slow_down"}];
    const raw = (await readBody(req, 64 * 1024)).toString("utf8"); let b = {}; try { b = JSON.parse(raw || "{}"); } catch (e) { b = {text: raw}; } if (!b || typeof b !== "object") b = {text: raw};   // a plain-text body (the SMS itself, even if it is only digits) works too
    const key = req.headers["x-notify-key"] || new URL(req.url, "http://x").searchParams.get("key") || b.key || "";
    if (!safeEq(key, P2P_KEY)) return [403, {error: "forbidden"}];
    const strs = []; (function walk(v, d) { if (typeof v === "string") strs.push(v); else if (v && typeof v === "object" && d < 5) for (const k of Object.keys(v)) if (k !== "key") walk(v[k], d + 1); })(b, 0);   // the SMS text wherever the forwarder app puts it: {"text"}, {"message"}, {"payload": {"message"}}, {"data": {"content"}} ...
    const nums = new Set(p2pAmounts(strs.join(" ")));
    if (b.amount != null && isFinite(+b.amount)) nums.add(Math.round(+b.amount));
    p2pNote(nums);   // what arrived is written down (amounts and time only, never the text): a player who presses "Check" later is matched against it, /api/health shows that SMS do arrive
    p2pSweep(); const paid = [];
    for (const o of Object.values(db.p2p)) if (o.mode === "auto" && nums.has(o.amt) && (o.st === "pending" || (o.st === "exp" && Date.now() - o.exp < P2P_LATE))) {   // (a transfer that arrives after the 30 minutes is still the player's money: it is accepted for 24 h)
      if (o.st === "exp") { o.st = "pending"; o.late = true; }
      if (await p2pDecide(o.id, true, "sms") === "paid") paid.push(o.id);
    }
    return {ok: true, matched: paid.length};
  },
  "GET /api/p2p/pending"(req) {   // open orders for the admin (to confirm one by hand):  curl $SERVER/api/p2p/pending -H "x-admin-key: $ADMIN_KEY"
    if (!ADMIN_KEY || !safeEq(req.headers["x-admin-key"] || "", ADMIN_KEY)) return [403, {error: "forbidden"}];
    p2pSweep();
    return {orders: Object.values(db.p2p).filter(o => o.st === "pending").sort((a, b) => b.at - a.at).map(o => ({id: o.id, mode: o.mode, amount: o.amt, sku: o.sku, player: (db.users[o.u] || {}).name || "", minutesAgo: Math.round((Date.now() - o.at) / 60000), receipts: o.rc}))};
  },
  async "POST /api/p2p/confirm"(req) {   // the same as the Confirm / Reject buttons, by hand:  curl -X POST $SERVER/api/p2p/confirm -H "x-admin-key: $ADMIN_KEY" -d '{"id":"abcd1234","ok":true}'
    if (!ADMIN_KEY || !safeEq(req.headers["x-admin-key"] || "", ADMIN_KEY)) return [403, {error: "forbidden"}];
    const b = await jsonBody(req); return {st: await p2pDecide(String(b.id || ""), b.ok !== false, "admin")};
  },

  async "POST /api/checkout"(req, u) {
    const b = await jsonBody(req), sku = SKUS[b.sku];
    if (!sku || sku.legacy) return [400, {error: "bad_sku"}];
    if (sku.once && (u.bought || {})[b.sku]) return [400, {error: "already_bought"}];
    if (sku.tc && sku.tc > tcBuyLeft(u)) return [400, {error: "tc_limit"}];
    const tid = sku.items && ((sku.items.tables || sku.items.cues || sku.items.pframes || [])[0]);
    if (tid && EDITION_CAP[tid] && !(u.editions || {})[tid] && ((db.meta.editions || {})[tid] | 0) >= EDITION_CAP[tid]) return [409, {error: "sold_out"}];
    if (PADDLE_KEY && PADDLE_TOKEN) {
      let r, s;
      try {
        r = await fetch(`${PADDLE_API}/transactions`, {
          method: "POST", headers: {Authorization: `Bearer ${PADDLE_KEY}`, "Content-Type": "application/json"},
          body: JSON.stringify({
            items: [{quantity: 1, price: {
              description: `Royal Billiard 8 - ${sku.name}`, name: sku.name.slice(0, 100), tax_mode: "account_setting",
              unit_price: {amount: String(Math.round(sku.usd * 100)), currency_code: "USD"},
              product: {name: `Royal Billiard 8 - ${sku.name}`.slice(0, 200), tax_category: "standard"},
            }}],
            custom_data: {userId: u.id, sku: b.sku},
          }),
        });
        s = await r.json();
      } catch (e) { console.error("paddle unreachable:", e.message); return [502, {error: "paddle_error", detail: "unreachable"}]; }
      if (!r.ok || !s.data || !s.data.id) { console.error("paddle", r.status, JSON.stringify(s.error || s)); return [502, {error: "paddle_error", detail: String(r.status) + " " + String((s.error && (s.error.code || s.error.detail)) || "").slice(0, 120)}]; }
      return {url: `${APP_URL}/pay?_ptxn=${encodeURIComponent(s.data.id)}`};
    }
    if (!STRIPE_KEY) return [503, {error: "payments_not_configured"}];
    const form = new URLSearchParams({
      mode: "payment", success_url: `${APP_URL}/?paid=1`, cancel_url: `${APP_URL}/?paid=0`,
      locale: STRIPE_LOCALES.has(b.lang) ? b.lang : "auto",   // Stripe's own page follows the language chosen in the game (it has no Arabic / Hindi / Uzbek: those stay on the browser's language)
      client_reference_id: u.id, "metadata[userId]": u.id, "metadata[sku]": b.sku,
      "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd",
      "line_items[0][price_data][unit_amount]": String(Math.round(sku.usd * 100)),
      "line_items[0][price_data][product_data][name]": `Royal Billiard 8 — ${sku.name}`,
    });
    let r, s;
    try {
      r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST", headers: {Authorization: `Bearer ${STRIPE_KEY}`, "Content-Type": "application/x-www-form-urlencoded"}, body: form,
      });
      s = await r.json();
    } catch (e) { console.error("stripe unreachable:", e.message); return [502, {error: "stripe_error"}]; }
    if (!r.ok) { console.error("stripe", s.error ? s.error.message : s); return [502, {error: "stripe_error"}]; }
    return {url: s.url};
  },
};

const TG_ME = {user: "", err: ""};   // what Telegram says about the bot token (shown in /api/health): an old / wrong token makes every invoice, message and sign-in check fail with "Unauthorized"
async function tgCheck() {
  if (!TG_BOT_TOKEN) return;
  try { const me = await tgApi("getMe"); TG_ME.user = me && me.username || ""; TG_ME.err = ""; } catch (e) { TG_ME.user = ""; TG_ME.err = String(e.message).slice(0, 80); console.error("Telegram bot token check failed:", e.message); }
}
async function tgApi(method, body, ms) {   // ms (optional): give up after that long (the channel's posts; the others wait as long as the network does)
  const r = await fetch(`${process.env.TG_API_BASE || "https://api.telegram.org"}/bot${TG_BOT_TOKEN}/${method}`, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body || {}), ...(ms ? {signal: AbortSignal.timeout(ms)} : {})});
  const j = await r.json().catch(() => ({}));
  if (!j.ok) { const e = new Error(`${method}: ${j.description || r.status}`); e.tgCode = j.error_code || r.status; e.retryAfter = j.parameters && j.parameters.retry_after; throw e; }   // (tgCode / retryAfter: the channel tells "Telegram refused" from "the network failed")
  return j.result;
}
const PLAY_KEEP = new Set(["adfree"]);   // Google Play one-time products the player keeps for good (acknowledged, never consumed): "Ad-Free Forever" (the owner, Dec 17: pay once, no more ads for that player)
const playSkus = () => Object.keys(SKUS).filter(k => (/^(gems|cash)_\d+$/.test(k) && (SKUS[k].gems || SKUS[k].cash) && !SKUS[k].coins && !SKUS[k].legacy) || PLAY_KEEP.has(k) || SKUS[k].tc);   // what Google Play sells: the six 💎 packs, the six 💵 packs, "adfree" and the three table coin packs (tc_2k, tc_4k, tc_10k; the owner, Dec 22) - not the old orders, not the coin packs
// Google Play refunds: Google lists the purchases it refunded / charged back (purchases.voidedpurchases). The 💎 / 💵 of such a purchase we delivered are taken back ONCE: a "refund" grant (the app subtracts them, never below 0)
// and the admin is told in the bot chat. State in db.meta.playvoid: t = the newest voiding time handled, runs / taken / at / err for /api/health. Runs every PLAY_VOID_MS (30 min) and once shortly after the start.
const PLAY_VOID_WHY = ["boshqa", "pushaymon", "olinmadi", "nosoz", "tasodifiy xarid", "firibgarlik", "firibgarlik", "chargeback", "o'z vaqtida tasdiqlanmagan"];
let playVoidBusy = false, playVoidErrAt = 0;
async function playVoidSweep() {
  if (playVoidBusy || !PLAY.configured() || handed()) return;
  playVoidBusy = true;
  try {
    const st = (db.meta.playvoid = db.meta.playvoid || {t: 0, runs: 0, taken: 0, at: 0, err: ""});
    const from = Math.max(Date.now() - 29 * 864e5, (st.t || 0) - 3600e3);   // an hour of overlap; Google keeps 30 days
    let page = "", newest = st.t || 0, n = 0;
    for (let i = 0; i < 20; i++) {
      const r = await PLAY.voided(from, page);
      if (!r.ok) {
        st.err = `${r.status} ${r.detail}`.slice(0, 120); st.at = Date.now(); markDirty();
        if (Date.now() - playVoidErrAt > 6 * 3600e3) { playVoidErrAt = Date.now(); console.error("play refunds: " + st.err + " (the service account may need the permission to view financial data / orders in Play Console)"); }   // (said at most every 6 hours)
        return;
      }
      for (const it of r.items) {
        newest = Math.max(newest, it.at);
        const rec = it.token && db.purchases["gp_" + crypto.createHash("sha256").update(it.token).digest("hex").slice(0, 40)];
        if (!rec || rec.void) continue;   // not one of ours, or already handled
        const u = db.users[rec.user], sku = SKUS[rec.sku];
        rec.void = {at: Date.now(), g: it.at, src: it.source, why: it.reason};
        const vip = sku && sku.vip ? {takeVip: sku.vip} : {}, vipT = sku && sku.vip ? `, ${sku.vip} VIP ochko` : "";   // the VIP points of the purchase go back with it, whatever it was (the owner, Dec 22)
        n++;
        if (u && sku && PLAY_KEEP.has(rec.sku)) {   // "Ad-Free Forever" refunded: the ads come back for that player (and he may buy it again)
          grant(u, {kind: "refund", take: 0, unad: 1, ...vip, from: sku.name});
          if (u.bought && u.bought[rec.sku]) { u.bought = {...u.bought, [rec.sku]: Math.max(0, (u.bought[rec.sku] | 0) - 1)}; }
          st.taken = (st.taken | 0) + 1;
          console.log(`google play: refund of ${rec.sku} (${it.orderId}) from ${u.id}: ad-free${vipT} taken back, reason ${PLAY_VOID_WHY[it.reason] || it.reason}`);
          if (ADMIN_TG && TG_BOT_TOKEN) tgApi("sendMessage", {chat_id: ADMIN_TG, text: `↩️ Google Play pulni qaytardi\n👤 ${String(u.name || "").slice(0, 30)}\n🛒 ${sku.name} (reklama yana chiqadi${vipT})\n📝 ${PLAY_VOID_WHY[it.reason] || it.reason}\n🧾 ${it.orderId}`}).catch(() => {});
        } else if (u && sku && sku.tc) {   // table coins refunded: what is left of them is taken back (never below 0; they live here, not in the phone's save), the rest is owed (tcRefund)
          const {back, owe} = tcRefund(u, sku.tc), oweT = owe ? `, ${owe} tasi ishlatilgan ekan: keyingi xariddan ushlanadi` : "";
          if (sku.vip) grant(u, {kind: "refund", take: 0, ...vip, from: sku.name, tcBack: back, ...(owe ? {tcOwe: owe} : {})});   // (tcBack / tcOwe: only what the player is told; the coins are here)
          st.taken = (st.taken | 0) + 1;
          console.log(`google play: refund of ${rec.sku} (${it.orderId}) from ${u.id}: ${back} table coins${vipT} taken back${owe ? `, ${owe} owed` : ""}, reason ${PLAY_VOID_WHY[it.reason] || it.reason}`);
          if (ADMIN_TG && TG_BOT_TOKEN) tgApi("sendMessage", {chat_id: ADMIN_TG, text: `↩️ Google Play pulni qaytardi\n👤 ${String(u.name || "").slice(0, 30)}\n🛒 ${sku.name} (${back} stol tangasi${vipT} olindi${oweT})\n📝 ${PLAY_VOID_WHY[it.reason] || it.reason}\n🧾 ${it.orderId}`}).catch(() => {});
        } else if (u && sku) {
          const what = [sku.gems && sku.gems + " 💎", sku.cash && sku.cash + " 💵"].filter(Boolean).join(" ");
          grant(u, {kind: "refund", take: sku.gems || 0, ...(sku.cash ? {takeCash: sku.cash} : {}), ...vip, from: sku.name});   // (take / takeCash / takeVip, not gems / cash / vip: nothing but fulfill() may hand them out; what the player's app does not know yet waits, see refundSplit)
          st.taken = (st.taken | 0) + 1;
          console.log(`google play: refund of ${rec.sku} (${it.orderId}) from ${u.id}: ${what}${vipT} taken back, reason ${PLAY_VOID_WHY[it.reason] || it.reason}`);
          if (ADMIN_TG && TG_BOT_TOKEN) tgApi("sendMessage", {chat_id: ADMIN_TG, text: `↩️ Google Play pulni qaytardi\n👤 ${String(u.name || "").slice(0, 30)}\n🛒 ${sku.name} (${what}${vipT} hisobdan olinadi)\n📝 ${PLAY_VOID_WHY[it.reason] || it.reason}\n🧾 ${it.orderId}`}).catch(() => {});
        }
      }
      page = r.next; if (!page) break;
    }
    st.t = newest; st.runs = (st.runs | 0) + 1; st.at = Date.now(); st.err = "";
    markDirty(); if (n) await saveNow();
  } catch (e) { console.error("play refunds:", e.message); }
  finally { playVoidBusy = false; }
}
function starsRefuse(u, skuId) {   // the same checks as the card checkout; returns an error code or ""
  const sku = SKUS[skuId]; if (!u || !sku || sku.legacy) return "bad_sku";
  if (sku.once && (u.bought || {})[skuId]) return "already_bought";
  if (sku.tc && sku.tc > tcBuyLeft(u)) return "tc_limit";   // (at most $5 of table coins in 24 hours)
  const tid = sku.items && ((sku.items.tables || sku.items.cues || sku.items.pframes || [])[0]);
  if (tid && EDITION_CAP[tid] && !(u.editions || {})[tid] && ((db.meta.editions || {})[tid] | 0) >= EDITION_CAP[tid]) return "sold_out";
  return "";
}
const P2P_LATE = 24 * 3600e3;   // a transfer that arrives up to 24 h after the order expired is still accepted
function p2pNote(nums) {   // writes down an incoming SMS: only the amounts in it and the time
  const L = db.meta.p2pn = db.meta.p2pn || {n: 0, last: 0, buf: []}, now = Date.now();
  L.n = (L.n | 0) + 1; L.last = now;
  L.buf.push({at: now, a: [...nums].filter(x => x >= 1000 && x < 1e10).slice(0, 12)});
  L.buf = L.buf.filter(x => now - x.at < 3 * 864e5).slice(-300); markDirty();
}
function p2pSeen(o) {   // an SMS with this order's exact amount arrived after the order was made
  const L = db.meta.p2pn; return !!(L && L.buf.some(x => x.at >= o.at - 60e3 && x.a.includes(o.amt)));
}
function p2pView(o) {
  const cards = p2pCards(!o.f, o.mode);
  return {id: o.id, amount: o.amt, base: o.base, foreign: !!o.f, usd: o.f ? SKUS[o.sku].usd : undefined, cards, card: (cards[0] || {}).number, holder: (cards[0] || {}).holder, mode: o.mode, exp: o.exp, rej: o.rej | 0};
}
function p2pSweep(now = Date.now()) {
  for (const [id, o] of Object.entries(db.p2p || {})) {
    if (o.st === "pending" && o.exp < now) { o.st = "exp"; markDirty(); }
    else if (o.st !== "pending" && now - o.at > 14 * 864e5) { delete db.p2p[id]; markDirty(); }
  }
}
function p2pAmounts(text) {   // every amount in an SMS: "+12 803.00 UZS", "12,803 so'm", "12803" ...
  const out = [];
  for (const t of String(text || "").match(/\d[\d \u00a0,.]*\d|\d/g) || []) {
    const m = /^(\d+(?:[.,]\d{3})*)(?:[.,](\d{1,2}))?$/.exec(t.replace(/[ \u00a0]/g, "")); if (m) out.push(+m[1].replace(/[.,]/g, ""));
  }
  return out;
}
async function p2pDecide(id, yes, by) {   // "paid" | "no" | "rejected" | "exp" | "none" | "error": the state after the decision
  const o = db.p2p[id]; if (!o) return "none";
  // the admin's "Reject" on a card-transfer (SMS) order only means "not confirmed THIS time": the player is told so, the order stays open (a liar pressing "I paid" is refused, and when he really pays later the SMS or the next press still finds the order)
  if (!yes && by === "admin" && o.mode === "auto" && (o.st === "pending" || o.st === "exp")) { o.rej = (o.rej | 0) + 1; o.rejAt = Date.now(); markDirty(); return "rejected"; }
  if (o.st === "exp" && yes && by === "admin") { o.st = "pending"; o.late = true; }   // the admin saw the money: an expired order is paid too
  if (o.st !== "pending") return o.st;
  o.by = by;
  if (!yes) { o.st = "no"; markDirty(); return "no"; }
  o.st = "paid"; o.paid = Date.now(); markDirty();
  if (!await fulfill("p2p_" + o.id, o.u, o.sku, o.amt)) { o.st = "pending"; return "error"; }
  console.log(`p2p: ${o.u} bought ${o.sku} for ${o.amt} so'm (${o.mode}, ${by})`);
  return "paid";
}
async function tgPhoto(chatId, buf, mime, caption, markup) {   // sendPhoto with a file (multipart)
  const fd = new FormData(); fd.append("chat_id", String(chatId)); fd.append("caption", caption); fd.append("reply_markup", JSON.stringify(markup));
  fd.append("photo", new Blob([buf], {type: "image/" + mime}), "receipt." + (mime === "jpeg" ? "jpg" : mime));
  const r = await fetch(`${process.env.TG_API_BASE || "https://api.telegram.org"}/bot${TG_BOT_TOKEN}/sendPhoto`, {method: "POST", body: fd});
  const j = await r.json().catch(() => ({})); if (!j.ok) throw new Error(`sendPhoto: ${j.description || r.status}`);
  return j.result;
}
async function tgWebhook(req, res) {
  if (!TG_BOT_TOKEN || String(req.headers["x-telegram-bot-api-secret-token"] || "") !== TG_HOOK_SECRET) return send(res, 403, {error: "forbidden"});
  let up; try { up = JSON.parse((await readBody(req, 256 * 1024)).toString("utf8") || "{}"); } catch (e) { return send(res, 400, {error: "bad_json"}); }
  const parse = p => { const i = String(p || "").indexOf(":"); return i < 0 ? [null, null] : [String(p).slice(0, i), String(p).slice(i + 1)]; };
  try {
    const q = up.pre_checkout_query;
    if (q) {   // Telegram waits ~10 s for this answer: say yes only to a payload / amount this server issued
      const [uid, skuId] = parse(q.invoice_payload), u = db.users[uid], sku = SKUS[skuId];
      const want = !sku ? -1 : q.currency === "XTR" ? starsFor(sku) : TG_PAY_TOKEN && q.currency === TG_PAY_CUR ? payFor(sku) : -1;
      const why = !u || !sku ? "bad_sku" : q.total_amount !== want ? "bad_amount" : starsRefuse(u, skuId);
      await tgApi("answerPreCheckoutQuery", why ? {pre_checkout_query_id: q.id, ok: false, error_message: why === "sold_out" ? "Sold out" : "This item is no longer available"} : {pre_checkout_query_id: q.id, ok: true});
    }
    const sp = up.message && up.message.successful_payment;
    if (sp && (sp.currency === "XTR" || TG_PAY_TOKEN && sp.currency === TG_PAY_CUR)) {
      const [uid, skuId] = parse(sp.invoice_payload), sku = SKUS[skuId];
      if (db.users[uid] && sku && sp.total_amount === (sp.currency === "XTR" ? starsFor(sku) : payFor(sku))) {
        if (!await fulfill("tg_" + sp.telegram_payment_charge_id, uid, skuId, sp.total_amount)) return send(res, 500, {error: "save failed"});   // Telegram retries
        console.log(`telegram payment: ${uid} bought ${skuId} for ${sp.total_amount} ${sp.currency}`);
      } else console.error("telegram payment does not match", sp.invoice_payload, sp.total_amount, sp.currency);
    }
    const cq = up.callback_query;   // the admin's Confirm / Reject under a receipt photo
    if (cq && typeof cq.data === "string" && /^p2p:(ok|no):[0-9a-f]+$/.test(cq.data)) {
      const [, act, oid] = cq.data.split(":");
      if (!ADMIN_TG || String(cq.from && cq.from.id) !== ADMIN_TG) await tgApi("answerCallbackQuery", {callback_query_id: cq.id, text: "No access"});
      else {
        const r = await p2pDecide(oid, act === "ok", "admin");
        const txt = act === "ok" ? (r === "paid" ? "✅ Tasdiqlandi" : r === "no" ? "Allaqachon rad etilgan" : r === "exp" ? "Muddati tugagan" : r === "none" ? "Topilmadi" : "Xato, qayta bosing") : ((r === "no" || r === "rejected") ? (r === "rejected" ? "❌ Rad etildi — o'yinchiga «tasdiqlanmadi» deyiladi" : "❌ Rad etildi") : r === "paid" ? "Allaqachon tasdiqlangan" : r === "none" ? "Topilmadi" : "Muddati tugagan");
        await tgApi("answerCallbackQuery", {callback_query_id: cq.id, text: txt});
        if (r !== "error" && cq.message) await tgApi("editMessageReplyMarkup", {chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: {inline_keyboard: [[{text: txt, callback_data: "p2p:done"}]]}}).catch(() => {});
      }
    }
    const m = up.message;
    if (m && typeof m.text === "string" && m.from && m.chat && m.chat.type === "private") {
      const cmd = m.text.trim().split(/[\s@]/)[0].toLowerCase(), arg = m.text.trim().split(/\s+/)[1] || "";
      if (cmd === "/start" || cmd === "/stop" || cmd === "/id" || cmd === "/src" || cmd === "/chan" || cmd === "/orders" || cmd === "/stars") await botCommand(cmd, m, arg);
    }
    const mc = up.my_chat_member;   // the player blocked or unblocked the bot
    if (mc && mc.chat && mc.chat.type === "private" && mc.from && mc.new_chat_member) {
      const u = userByTg(mc.from.id), st = mc.new_chat_member.status;
      if (u) { u.tg = {...(u.tg || {})}; if (st === "kicked" || st === "left") u.tg.no = Date.now() + 365 * 864e5; else if (st === "member") { u.tg.no = 0; u.tg.wp = true; } markDirty(); }
    }
  } catch (e) { console.error("tg webhook:", e.message); }
  send(res, 200, {ok: true});
}
// A confirmed payment (from any provider): hand the purchase to the player once. Returns false when it could not be saved (the provider will retry).
const payUnsaved = new Set();   // purchases handed over in memory whose save has failed so far: asked again, they are saved first (only then may the provider be told "done")
async function paySaved(payId) { if (!payUnsaved.has(payId)) return true; markDirty(); if (!await saveNow()) return false; payUnsaved.delete(payId); return true; }
async function fulfill(payId, userId, skuId, amount) {
  if (store.window) await pullOnce();   // (a deploy: was it handed over by the old copy a moment ago?)
  const u = db.users[userId], sku = SKUS[skuId];
  if (!u || !sku) return true;
  if (db.purchases[payId]) return paySaved(payId);   // handed over already: once is enough
  payUnsaved.add(payId);
  db.purchases[payId] = {user: u.id, sku: skuId, at: Date.now(), amount};
  let items = sku.items || null, refund = 0;
  const dia = sku.legacy ? Math.round((sku.cash || 0) * 2.5 + (sku.gems || 0) * 0.25) : (sku.gems || 0), cash = sku.legacy ? 0 : (sku.cash || 0);   // 💎 of this order (an old gem order: old gems x 0.25) and its 💵 cash
  const tid = items && ((items.tables || items.cues || items.pframes || [])[0]);
  if (tid && EDITION_CAP[tid]) {               // the serial is handed out when the payment arrives
    const r = claimEdition(u, tid);
    if (r.error) { items = null; refund = Math.max(5, Math.round((sku.usd || 0) * 50 / 5) * 5); }   // sold out between checkout and payment: the same value in 💎 instead
    else items = {...items, serials: {[tid]: r.serial}};
  }
  grant(u, {coins: sku.coins || 0, cash, gems: dia + refund, dm: 1, vip: sku.vip || 0, items, kind: "purchase", from: sku.name});   // dm:1 = the gems are today's 💎 diamonds (the game scales an older grant)
  u.bought = {...(u.bought || {}), [skuId]: (u.bought && u.bought[skuId] || 0) + 1};
  if (sku.tc) { (u.tcBuy = u.tcBuy || []).push({at: Date.now(), c: sku.tc}); tcAdd(u, sku.tc, "buy"); const paid = tcRepay(u, sku.tc); if (paid) db.purchases[payId].owe = paid; }   // table coins live on the server (the stake of a match is held here), not in the grants the phone applies
  return paySaved(payId);   // money: write it down before telling the provider we got it (at once, not with the next batch)
}

async function stripeWebhook(req, res) {
  const raw = await readBody(req, 512 * 1024);
  const sig = String(req.headers["stripe-signature"] || "");
  const parts = Object.fromEntries(sig.split(",").map(p => p.split("=")));
  const expected = crypto.createHmac("sha256", STRIPE_WHSEC).update(`${parts.t}.${raw}`).digest("hex");
  const ok = STRIPE_WHSEC && parts.v1 && parts.v1.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(parts.v1), Buffer.from(expected)) && Math.abs(Date.now() / 1000 - +parts.t) < 300;
  if (!ok) return send(res, 400, {error: "bad signature"});
  const ev = JSON.parse(raw.toString("utf8"));
  if (ev.type === "checkout.session.completed" && ev.data.object.payment_status === "paid") {
    const s = ev.data.object;
    if (!await fulfill(s.id, s.metadata && s.metadata.userId, s.metadata && s.metadata.sku, s.amount_total)) return send(res, 500, {error: "save failed"});   // Stripe retries the webhook
  }
  send(res, 200, {received: true});
}

// Paddle signs "<ts>:<raw body>" with the notification secret (header "Paddle-Signature: ts=...;h1=...")
async function paddleWebhook(req, res) {
  const raw = await readBody(req, 512 * 1024);
  const parts = Object.fromEntries(String(req.headers["paddle-signature"] || "").split(";").map(p => p.split("=")));
  const expected = crypto.createHmac("sha256", PADDLE_WHSEC).update(`${parts.ts}:${raw.toString("utf8")}`).digest("hex");
  const ok = PADDLE_WHSEC && parts.h1 && parts.h1.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(parts.h1), Buffer.from(expected)) && Math.abs(Date.now() / 1000 - +parts.ts) < 300;
  if (!ok) return send(res, 400, {error: "bad signature"});
  const ev = JSON.parse(raw.toString("utf8"));
  if (ev.event_type === "transaction.completed") {
    const d = ev.data || {}, cd = d.custom_data || {};
    if (!await fulfill(d.id, cd.userId, cd.sku, d.details && d.details.totals && +d.details.totals.total)) return send(res, 500, {error: "save failed"});   // Paddle retries
  }
  send(res, 200, {received: true});
}

// Page Paddle's checkout opens from: /pay?_ptxn=<transaction id> (Paddle.js reads _ptxn by itself)
function payPage(res) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Royal Billiard 8 - Payment</title>
<style>html,body{margin:0;height:100%;background:#0b1220;color:#cfd8e6;font:16px system-ui,sans-serif}p{text-align:center;padding-top:40vh}</style></head><body><p>Loading secure payment…</p>
<script src="https://cdn.paddle.com/paddle/v2/paddle.js"></script>
<script>
${PADDLE_SANDBOX ? 'Paddle.Environment.set("sandbox");' : ""}
Paddle.Initialize({token: ${JSON.stringify(PADDLE_TOKEN)}, checkout: {settings: {displayMode: "overlay", theme: "dark", successUrl: ${JSON.stringify(APP_URL + "/?paid=1")}}},
  eventCallback: function (e) { if (e.name === "checkout.closed") location.replace(${JSON.stringify(APP_URL + "/?paid=0")}); }});
</script></body></html>`;
  res.writeHead(200, {"Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store"});
  res.end(html);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    if (req.method === "OPTIONS") return send(res, 204, {});
    if (req.method === "POST" && url.pathname === "/api/handover") return await handover(req, res);
    if (req.method === "POST" && url.pathname === "/api/tg/webhook") return tgWebhook(req, res);
    if (req.method === "POST" && url.pathname === "/api/stripe/webhook") return stripeWebhook(req, res);
    if (req.method === "POST" && url.pathname === "/api/paddle/webhook") return paddleWebhook(req, res);
    if (req.method === "GET" && url.pathname.startsWith("/api/photo/")) return photoPage(req, res, url);
    // app-ads.txt: AdMob and Unity check it at the root of the developer website named on the Play listing (public by design).
    if (req.method === "GET" && url.pathname === "/app-ads.txt") {
      res.writeHead(200, {"Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600"});
      return res.end((process.env.APP_ADS_TXT || APP_ADS) + "\n");
    }
    if (req.method === "GET" && url.pathname === "/pay" && PADDLE_TOKEN) return payPage(res);
    if (req.method === "GET" && (url.pathname === "/auth/google/start" || url.pathname === "/auth/facebook/start")) return authStart(req, res, url);
    if (req.method === "GET" && (url.pathname === "/privacy" || url.pathname === "/terms" || url.pathname === "/refund" || url.pathname === "/data-deletion")) return legalPage(res, url.pathname);
    const key = `${req.method} ${url.pathname}`, fn = routes[key];
    if (fn) {
      let u = null;
      if (!["GET /api/health", "GET /api/skus", "GET /api/online", "GET /api/editions", "GET /api/news", "GET /admin/news", "POST /api/news/post", "POST /api/news/delete", "POST /api/register", "POST /api/recover", "GET /api/auth/config", "POST /api/auth/login", "GET /auth/done", "POST /api/auth/begin", "POST /api/auth/stash", "POST /api/auth/claim", "GET /api/adsgram/reward", "GET /api/src/stats", "POST /api/adstat", "GET /api/adstat", "GET /admin/ads", "GET /admin/world", "GET /api/world/admin", "GET /api/tc/admin", "POST /api/world/mute", "POST /api/voice/ban", "POST /api/p2p/notify", "POST /api/p2p/confirm", "GET /api/p2p/pending"].includes(key)) {
        u = auth(req); if (!u) return notYet((/^Bearer ([\w-]+):/.exec(req.headers.authorization || "") || [])[1]) ? send(res, 503, {error: "starting"}) : send(res, 401, {error: "unauthorized"});
      }
      const out = await fn(req, u);
      if (Array.isArray(out) && out[1] && out[1].__html) { res.writeHead(out[0], {"Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store"}); return res.end(out[1].__html); }
      return Array.isArray(out) ? send(res, out[0], out[1]) : send(res, 200, out);
    }
    if (WEB_OK && req.method === "GET" && WEBFILE.test(url.pathname)) {   // a picture / sound of the light build: its name is its hash, it never changes
      const p = path.join(WEB, url.pathname), tag = `"${path.basename(p)}"`;
      if (fs.existsSync(p)) {
        const head = {"Content-Type": MIME[path.extname(p)] || "application/octet-stream", "Cache-Control": "public, max-age=31536000, immutable", ETag: tag};
        if (req.headers["if-none-match"] === tag) { res.writeHead(304, head); return res.end(); }
        return sendFile(req, res, p, head);
      }
    }
    const file = STATIC[url.pathname];
    if (req.method === "GET" && file) {
      if (file === "assets.json") {   // the list of the light build's pictures (the page's preloader): small, never cached
        const ap = path.join(WEB, file);
        if (WEB_OK && fs.existsSync(ap)) { const b = fs.readFileSync(ap); res.writeHead(200, {"Content-Type": MIME[".json"], "Cache-Control": "no-store", "Content-Length": b.length}); return res.end(b); }
        return send(res, 404, {error: "not found"});
      }
      const light = WEB_OK && file === "index.html", p = path.join(light ? WEB : ROOT, file);
      if (fs.existsSync(p)) {
        // the game page: a version tag (repeat visits cost a 304) and gzip when the browser accepts it (saves bandwidth on a free host); the light build is a 4 MB page instead of 40 MB
        const st = fs.statSync(p), etag = light ? WEB_ETAG : `W/"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`, type = MIME[path.extname(p)] || "application/octet-stream";
        const head = {"Content-Type": type, "Cache-Control": "no-cache", ETag: etag, Vary: "Accept-Encoding"};
        if (req.headers["if-none-match"] === etag) { res.writeHead(304, head); return res.end(); }
        const gz = /\bgzip\b/.test(String(req.headers["accept-encoding"] || "")) && st.size > 2000 ? gzipFor(p, etag) : null;
        if (gz) { res.writeHead(200, {...head, "Content-Encoding": "gzip", "Content-Length": gz.length}); return res.end(gz); }
        res.writeHead(200, {...head, "Content-Length": st.size});
        return fs.createReadStream(p).pipe(res);
      }
    }
    send(res, 404, {error: "not found"});
  } catch (e) {
    console.error(e);
    send(res, 500, {error: "server error"});
  }
});

// ---------------------------------------------------------------- realtime: matchmaking + rooms
const wss = new WebSocketServer({server, path: "/ws", maxPayload: 32 * 1024});
const clients = new Map();          // userId -> ws
const queues = new Map();           // cityId -> [ws]
const rooms = new Map();            // roomId -> room
// swear filter for typed chat (English / Russian / Uzbek); bad words become ****
const BAD_RE = /(f+u+c+k+|sh[i1]+t|b[i1]tch|a+ssh[o0]le|d[i1]ck|cunt|n[i1]gg|wh[o0]re|slut|bastard|х[уy]+[йяеёию]|п[и1]зд|бл[яa]+[дт]|[еe]б[аaуyлн]|[еe]бать|сук[аи]|муд[аа]к|гандон|п[и1]д[оа]р|\bsik\b|\bsikay|qo.?t[oa]q|jalab|onangni|ammangni|nomussiz|\bkot\b|\bharom[iy]\b)/gi;
const cleanChat = s => String(s || "").replace(BAD_RE, m => "*".repeat(m.length));
const RELAY = new Set(["aim", "shot", "state", "chat", "place", "spin", "rtc", "hi"]);   // "hi": "this match is on my screen now" (the opponent stops showing "waiting for the opponent")
const LVOICE_KINDS = new Set(["hello", "bye", "offer", "answer", "ice", "mute"]);   // lobby voice room signalling (see "lvoice" below)
const specList = room => [...room.specs].slice(0, 40).map(s => { const d = db.users[s.uid] || {}; return {name: String(d.name || "Player").slice(0, 16), avatar: d.avatar | 0, frame: d.frame | 0, country: d.country || "", level: d.level | 0}; });
const specCount = room => { const msg = {t: "specs", n: room.specs.size, list: specList(room)}; for (const p of room.p) wsSend(p, msg); for (const sp of room.specs) wsSend(sp, msg); };   // everyone in the room sees how many people are watching
const SPEC_FWD = new Set(["aim", "shot", "state", "place", "spin"]);   // what spectators get (no voice signalling, no chat)
function bucket(ws, key, max, perMs) {   // small token bucket per socket
  const now = Date.now(), b = ws.bk || (ws.bk = {}), x = b[key] || (b[key] = {n: max, t: now});
  x.n = Math.min(max, x.n + (now - x.t) / perMs); x.t = now;
  if (x.n < 1) return false; x.n -= 1; return true;
}

function wsSend(ws, obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
// ---------------------------------------------------------------- friend lobbies + knockout tournaments (2-8 players)
const lobbies = new Map();   // code -> {code, host, city, fee, players: [ws], max: 8, state: "open" | "running", T}
const pubProfile = p => { const {code, ...r} = p || {}; return r; };
const pubP = (ws, L) => ({...pubProfile(ws.profile), uid: ws.uid, host: !!L && L.host === ws, away: ws.readyState !== 1});
const LOBBY_GRACE = 3 * 60e3;   // a phone that goes to the background (share sheet, another app) drops its socket: its seat and the lobby wait this long for it to come back
const seatKept = (p, now) => p.readyState === 1 || (p.away && (now || Date.now()) - p.away < LOBBY_GRACE);
function sweepLobby(code) {   // drop the players who stayed away too long; an empty lobby goes away
  const L = lobbies.get(code); if (!L) return;
  clearTimeout(L.gc); L.gc = null;
  const kept = L.players.filter(p => seatKept(p));
  if (L.T) for (const p of L.players) if (!kept.includes(p)) L.T.gone.add(p.uid);   // stayed away too long in a running tournament: he forfeits his next match
  L.players = kept;
  if (!L.players.length) { lobbies.delete(code); return; }
  if (!L.players.includes(L.host)) L.host = L.players.find(p => p.readyState === 1) || L.players[0];
  lobbyBroadcast(L);
  if (L.players.some(p => p.readyState !== 1)) L.gc = setTimeout(() => sweepLobby(code), 30e3);
}
function lobbyState(L) { return {t: "lobbystate", code: L.code, city: L.city, fee: L.fee, max: L.max, state: L.state, pub: !!L.pub, kick: 1, host: L.host.uid, players: L.players.map(p => pubP(p, L)), rule: L.rule === "nine" ? "nine" : undefined}; }   // (rule: "nine" = a 9-ball lobby, the matches of its bracket are 9-ball matches)
function lobbyBroadcast(L) { const m = lobbyState(L); for (const p of L.players) wsSend(p, m); }
function leaveLobby(ws, dropped) {   // dropped: the socket just died (not a deliberate leave): while the lobby is open the seat is kept for a while
  const code = ws.lobby; if (!code) return; ws.lobby = null; ws.lvOn = false;
  const L = lobbies.get(code); if (!L) return;
  if (dropped && L.players.includes(ws) && (L.T ? !L.T.gone.has(ws.uid) : L.state === "open")) {   // (a running tournament keeps the seat too: the phone usually comes back within seconds)
    ws.away = Date.now(); lobbyBroadcast(L);
    if (!L.gc) L.gc = setTimeout(() => sweepLobby(code), LOBBY_GRACE + 1000);
    return;
  }
  const i = L.players.indexOf(ws); if (i >= 0) L.players.splice(i, 1);
  if (L.T) L.T.gone.add(ws.uid);                                   // left during a tournament: he forfeits his next match
  L.players = L.players.filter(p => seatKept(p));
  if (!L.players.length) { lobbies.delete(code); return; }
  if (L.host === ws) L.host = L.players[0];                        // the host left: the next player takes over
  lobbyBroadcast(L);
}
function seatTakeOver(old, ws) {   // a phone on a slow network opened TWO connections within seconds; the server closes the first ("replaced") and everything the second one sent was ignored, because the seat belonged to the first:
  // the match stood still for both players until the seat was given up. The second connection takes over whatever the first one had: a queue, a lobby, a live match, a board room, a 2v2 room.
  ws.pref = old.pref; ws.profile = ws.profile || old.profile; ws.lvOn = old.lvOn;
  for (const q of queues.values()) { const i = q.indexOf(old); if (i >= 0) q[i] = ws; }
  const L = old.lobby && lobbies.get(old.lobby); if (L && L.players.includes(old)) swapSocket(L, old, ws); else adoptRoom(old, ws);
  if (old.broom) { const r = brooms.get(old.broom), i = r ? r.seats.indexOf(old) : -1; if (i >= 0) bAttach(r, i, ws); }
  if (old.troom) { const r = trooms.get(old.troom), i = r ? r.seats.indexOf(old) : -1; if (i >= 0) teamAttach(r, i, ws); }
}
function leaveQueue(ws) { leaveLobby(ws); for (const q of queues.values()) { const i = q.indexOf(ws); if (i >= 0) q.splice(i, 1); } }
const TWIN_MS = 8000;   // two connections of one player within this time come from the same page (see seatTakeOver)
const MATCH_GRACE = +process.env.MATCH_GRACE_MS || 30e3;   // a phone whose connection drops in a match (network change, the app in the background) has this long to come back before it forfeits
const recentEnd = new Map();   // room id -> {winner, reason, at}: a phone that comes back after its match was decided is told how it ended
const matchMsg = (room, seat) => ({t: "match", room: room.id, seat, first: room.first, seed: room.seed, city: room.city, opp: room.p[1 - seat].profile, tour: room.tour ? {round: room.tour.round, rounds: room.tour.rounds} : undefined, rule: room.rule === "nine" ? "nine" : undefined, cup: room.cup ? {sid: room.cup.S.sid, round: room.cup.S.round, n: room.cup.S.n} : undefined, elo: [0, 1].map(i => ELO.tag(room.p[i] && room.p[i].uid, room.rule === "nine" ? "nine" : "eight"))});   // (elo: the skill rating of both seats, shown next to the names)
function dropSeat(room, seat) {   // the phone of this seat lost its connection: the match waits for it
  if (room.over || room.away[seat]) return;
  room.away[seat] = Date.now();
  wsSend(room.p[1 - seat], {t: "oppAway", room: room.id, grace: MATCH_GRACE});
  for (const sp of room.specs) wsSend(sp, {t: "specAway", room: room.id, seat});   // the watchers are told too: a player whose cue stands still is not "frozen", his connection dropped
  room.timers[seat] = setTimeout(() => { room.timers[seat] = null; if (!room.over && room.away[seat]) finish(room, 1 - seat, "left"); }, MATCH_GRACE);
}
function adoptRoom(old, ws) {   // the same player on a new socket takes over the live match of the old one
  const room = old.room; if (!room || room.over) return;
  const seat = room.p.indexOf(old); if (seat < 0) return;
  room.p[seat] = ws; ws.room = room; ws.seat = seat; old.room = null;
  clearTimeout(room.timers[seat]); room.timers[seat] = null;
  if (room.away[seat]) { room.away[seat] = 0; wsSend(room.p[1 - seat], {t: "oppBack", room: room.id}); for (const sp of room.specs) wsSend(sp, {t: "specBack", room: room.id, seat}); }
}
function swapSocket(L, old, ws) {   // ... and his seat in the lobby / the bracket
  const sw = a => { const i = a.indexOf(old); if (i >= 0) a[i] = ws; };
  sw(L.players); if (L.host === old) L.host = ws;
  if (L.T) { sw(L.T.players); sw(L.T.entries); for (const x of L.T.matches) { if (x.a === old) x.a = ws; if (x.b === old) x.b = ws; if (x.w === old) x.w = ws; } }
  ws.lobby = L.code; old.lobby = null; old.away = 0; ws.away = 0; ws.profile = ws.profile || old.profile;
  adoptRoom(old, ws);
}
const mkProfile = (u, cue, tbl) => ({name: u.name, avatar: u.avatar, frame: u.frame || 0, country: u.country || "", level: u.level, cue: String(cue || "start").slice(0, 16), tbl: String(tbl || "").slice(0, 8), tblNo: (u.editions || {})[String(tbl || "")] || 0, code: u.code, club: u.club && db.clubs[u.club] ? db.clubs[u.club].name : "", cb: u.club && db.clubs[u.club] ? [db.clubs[u.club].badge | 0, db.clubs[u.club].color | 0] : null});
function startRoom(a, b, city, T, match, cup, rule) {   // a sits in seat 0, b in seat 1 (cup: {S, mt} when it is a match of a public cup; rule "nine": a match of the 9-ball queue)
  for (const s of [a, b]) if (s && s.pref && db.users[s.uid]) s.profile = mkProfile(db.users[s.uid], s.pref.cue, s.pref.tbl);   // the cue / table / avatar the player has NOW (he may have changed them while sitting in the lobby)
  const first = crypto.randomInt(2);
  const room = {id: crypto.randomUUID(), city, p: [a, b], seed: crypto.randomInt(2 ** 31), over: false, reports: {}, specs: new Set(), startedAt: Date.now(), first, last: null, tour: T || null, tourMatch: match || null, cup: cup || null,
    rx: [0, 0], sn: [0, 0], log: [[], []], away: [0, 0], timers: [null, null], rule: (T && T.rule === "nine") || rule === "nine" ? "nine" : "eight"};   // rule: the game of a lobby match (9-ball or 8-ball). rx: shot / state / result / resign messages taken from each seat; sn + log: the shots and positions relayed from each seat (numbered, so a phone that was away gets the ones it missed)
  rooms.set(room.id, room);
  for (const s of [a, b]) if (s && s.spec) { const r = s.spec; r.specs.delete(s); s.spec = null; specCount(r); }
  for (const s of [a, b]) if (s) bUnspec(s);   // (bUnspec also ends a watcher's listening: see castDrop)   // a player who was watching another match of the lobby now plays his own
  room.p.forEach((s, seat) => { s.room = room; s.seat = seat; });
  room.p.forEach((s, seat) => wsSend(s, matchMsg(room, seat)));
  room.p.forEach((s, seat) => { if (s.readyState !== 1) dropSeat(room, seat); });   // (a player of the bracket whose phone is just reconnecting gets his match when he is back)
  return room;
}
const FEE_OF = city => Math.max(1, Math.floor((CITY_PRIZE[city] || 100) / 2));   // a table's entry fee (its prize is twice the fee)
function tourPrizes(n, pool) {   // fixed when the tournament starts: place -> coins (1st, 2nd, semi-final losers share "3"); 2 players: winner takes it all
  if (n <= 2) return {1: pool, 2: 0, 3: 0};
  const sf = n === 3 ? 1 : 2, W = 55 + 25 + 10 * sf;
  return {1: Math.floor(pool * 55 / W), 2: Math.floor(pool * 25 / W), 3: Math.floor(pool * 10 / W)};
}
function startTournament(L, ps) {
  L.state = "running";
  const n = ps.length; let size = 2; while (size < n) size *= 2;
  const order = [...ps]; for (let i = order.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  const slots = new Array(size).fill(null);                        // byes land on different players: the first half takes the even slots, the rest the odd ones
  order.forEach((p, k) => { slots[k < size / 2 ? 2 * k : 2 * (k - size / 2) + 1] = p; });
  const pool = Math.floor(L.fee * n * 0.9);
  L.T = {code: L.code, city: L.city, fee: L.fee, rule: L.rule === "nine" ? "nine" : "eight", n, size, rounds: Math.log2(size), round: 0, entries: slots, matches: [], gone: new Set(), pool, prizes: tourPrizes(n, pool), results: {}, startedAt: Date.now(), players: order};
  const info = {t: "tourstart", n, fee: L.fee, pool, rounds: L.T.rounds, prizes: L.T.prizes, city: L.city};
  for (const p of order) wsSend(p, info);
  lobbyBroadcast(L);
  runRound(L);
}
const tourPlayer = (p, T) => p ? {uid: p.uid, name: (p.profile || {}).name, avatar: (p.profile || {}).avatar, frame: (p.profile || {}).frame || 0, level: (p.profile || {}).level} : null;
function tourBroadcast(L) {
  const T = L.T; if (!T) return;
  const m = tourStateMsg(T);
  for (const p of new Set([...T.players, ...L.players])) wsSend(p, m);   // the members who are not in the bracket (they came in while it runs) follow it too: they watch the live matches
}
function tourStateMsg(T) {   // room: lets the lobby show a "watch" button for a live match; ids: who plays in this tournament (a member who is not in it sees "watch" instead of "waiting for the next round")
  return {t: "tourstate", round: T.round, rounds: T.rounds, n: T.n, prizes: T.prizes, pool: T.pool, fee: T.fee, ids: T.players.map(p => p.uid),
    matches: T.matches.map(x => ({a: tourPlayer(x.a), b: tourPlayer(x.b), w: x.w ? x.w.uid : null, live: !!x.room && !x.done, room: x.room && !x.done ? x.room.id : undefined})), results: T.results};
}
function lobbyWelcome(L, ws) {   // a member took a seat (or took it back): what was written in the lobby chat so far, and the bracket of a running tournament
  if (L.chat && L.chat.length) wsSend(ws, {t: "lchatlog", code: L.code, log: L.chat});
  if (L.T) wsSend(ws, tourStateMsg(L.T));
}
function eliminate(L, ws, round) {
  const T = L.T; if (!ws || T.results[ws.uid]) return;
  const place = round === T.rounds - 1 ? 2 : round === T.rounds - 2 ? 3 : 5;
  const prize = T.prizes[place] || 0;
  T.results[ws.uid] = {place, prize};
  wsSend(ws, {t: "tourresult", place, prize, n: T.n});
  const u = db.users[ws.uid]; if (u && prize && ws.readyState === 1) { u.won += prize; addWeekly(u, prize); markDirty(); }
}
function runRound(L) {
  const T = L.T, alive = p => p && !T.gone.has(p.uid) && (p.readyState === 1 || (p.away && Date.now() - p.away < MATCH_GRACE));
  T.matches = [];
  for (let i = 0; i < T.entries.length; i += 2) {
    const a = T.entries[i], b = T.entries[i + 1], m = {a, b, w: null, room: null, done: false};
    T.matches.push(m);
    if (a && b && alive(a) && alive(b)) { m.room = startRoom(a, b, T.city, T, m); continue; }
    const w = alive(a) ? a : alive(b) ? b : null;                 // a bye, or the opponent has left: the other one walks through
    m.w = w; m.done = true;
    for (const x of [a, b]) if (x && x !== w) eliminate(L, x, T.round);
  }
  tourBroadcast(L); roundDone(L);
}
function roundDone(L) {
  const T = L.T; if (!T || T.matches.some(m => !m.done)) return;
  const winners = T.matches.map(m => m.w).filter(Boolean);
  if (winners.length <= 1 || T.round >= T.rounds - 1) return finishTournament(L, winners[0] || null);
  T.entries = winners; T.round++; runRound(L);
}
function tourMatchEnd(room, winnerSeat) {
  const T = room.tour, m = room.tourMatch, L = T && lobbies.get(T.code); if (!L || L.T !== T || !m || m.done) return;
  m.w = room.p[winnerSeat]; m.done = true;
  eliminate(L, room.p[1 - winnerSeat], T.round);
  tourBroadcast(L); roundDone(L);
}
function finishTournament(L, champ) {
  const T = L.T; L.T = null; L.state = "open";
  if (champ) {
    const prize = T.prizes[1] || 0; T.results[champ.uid] = {place: 1, prize};
    wsSend(champ, {t: "tourresult", place: 1, prize, n: T.n});
    const u = db.users[champ.uid]; if (u && champ.readyState === 1) { u.tours = (u.tours | 0) + 1; if (prize) { u.won += prize; addWeekly(u, prize); } markDirty(); }
  }
  const standings = T.players.map(p => ({uid: p.uid, name: (p.profile || {}).name, ...(T.results[p.uid] || {place: 5, prize: 0})})).sort((x, y) => x.place - y.place);
  for (const p of new Set([...T.players, ...L.players])) wsSend(p, {t: "tourdone", standings});
  for (const p of L.players) p.room = p.room || null;
  lobbyBroadcast(L);                                               // everybody stays in the lobby: play again with the same friends
}
setInterval(() => {   // a tournament match nobody finishes does not block the bracket forever
  for (const room of [...rooms.values()]) if ((room.tour || room.cup) && !room.over && Date.now() - room.startedAt > 45 * 60000) finish(room, crypto.randomInt(2), "timeout");
  for (const [id, r] of recentEnd) if (Date.now() - r.at > 10 * 60000) recentEnd.delete(id);
}, 60000);
function finish(room, winnerSeat, reason) {
  if (room.over) return;
  room.over = true;
  for (const t of room.timers) clearTimeout(t);
  recentEnd.set(room.id, {winner: winnerSeat, reason, at: Date.now()});
  const [a, b] = room.p, w = room.p[winnerSeat], l = room.p[1 - winnerSeat];
  const wu = w && db.users[w.uid], lu = l && db.users[l.uid];
  if (wu) { wu.wins++; wu.games++; if (!room.tour && !room.cup) { wu.won += CITY_PRIZE[room.city] || 0; addWeekly(wu, CITY_PRIZE[room.city] || 0); } }
  if (lu) lu.games++;
  try { if (w && l && w.uid && l.uid && reason !== "timeout" && !room.eloNo && (room.sn[0] | 0) + (room.sn[1] | 0) >= (reason === "normal" ? 1 : 4)) ELO.duel(room.rule === "nine" ? "nine" : "eight", w.uid, l.uid, 1); } catch (e) { console.error("elo:", e.message); }   // (Elo: a match with at least one shot; a resignation / leaving counts after the first shots; a cup's lottery and two phones that disagree do not)
  markDirty();
  for (const s of [a, b]) { wsSend(s, {t: "end", winner: winnerSeat, reason}); if (s) s.room = null; }
  for (const sp of room.specs) { wsSend(sp, {t: "specEnd", winner: winnerSeat, reason}); sp.spec = null; }
  room.specs.clear(); castEnd(room);
  rooms.delete(room.id);
  if (room.tour) tourMatchEnd(room, winnerSeat);
  if (room.cup) cupMatchEnd(room, winnerSeat);
}


// ---------------------------------------------------------------- public cups (the owner, Nov 18: "press a cup and you play bots 100%: wait 3 minutes, see who joins, PLAY is locked until the time ends, then everybody goes in; the World Cup waits 5")
// A cup is a waiting room first: every player who presses the same cup within the wait joins one SESSION (3 minutes; a 64-player cup 5), the list of who joined is pushed to everybody in it. When the time is up the knockout starts:
// the places of the bracket are the real players that came and "bots" for the rest (the phones draw the bots from the session's seed). Two real players meet in a real online match (a room, like a lobby tournament's), a real player
// against a bot plays it on his phone and reports the result (the computer takes the match when he does not play it in time), two bots are decided by chance. The prize is paid by the phone of the winner, as before.
const cups = new Map();        // sid -> session
const cupOfUid = new Map();    // uid -> sid: a player is in one cup at a time
const CUP_WAIT_MS = +process.env.CUP_WAIT_MS || 180e3, CUP_WAIT_BIG_MS = +process.env.CUP_WAIT_BIG_MS || 300e3;   // the waiting room: 3 minutes, a 64-player cup 5
const CUP_LOCAL_MS = +process.env.CUP_LOCAL_MS || 20 * 60e3;   // a match against a computer player is played on the phone: the player has this long for it, then the computer takes it
const CUP_AWAY_MS = +process.env.CUP_AWAY_MS || 3 * 60e3;      // a phone that is gone this long leaves the cup (its entry fee stays paid)
const CUP_KEEP_MS = 10 * 60e3;
const cupRoundsOf = n => Math.ceil(Math.log2(n));
function cupShuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function cupRound0(n, ids) {   // the first round: n places on a bracket of 2^k places; the byes (empty seats) are spread evenly over the whole bracket, so both halves hold the same number of players
  const size = 2 ** cupRoundsOf(n), byes = size - n, M = size / 2, byeAt = new Set(), rest = ids.slice(), round = [];
  for (let k = 0; k < byes; k++) byeAt.add(Math.floor((k + 0.5) * M / byes));
  for (let i = 0; i < M; i++) {
    if (byeAt.has(i)) { const a = rest.pop(); round.push([a, null, a]); }
    else { const a = rest.pop(), b = rest.pop(); round.push([a, b, null]); }
  }
  return round;
}
function cupMakeRound(ids) { const m = []; for (let i = 0; i < ids.length; i += 2) m.push([ids[i], ids[i + 1] === undefined ? null : ids[i + 1], null]); return m; }
const cupEach = (S, fn) => { for (const uid of S.players) { const w = clients.get(uid); if (w && w.readyState === 1) fn(w, uid); } };
const cupPubOf = (S, uid) => ({uid, ...(S.pub[uid] || {})});
const cupStateMsg = S => ({t: "cupstate", sid: S.sid, cup: S.cup, n: S.n, city: S.city, state: S.state, endsAt: S.endsAt, now: Date.now(), players: S.players.map(uid => cupPubOf(S, uid))});
function cupBracketMsg(S, full) {
  return {t: "cupbracket", sid: S.sid, cup: S.cup, n: S.n, city: S.city, state: S.state, round: S.round, rounds: S.rounds, seed: S.seed, roundEnds: S.roundEnds || 0, now: Date.now(),
    slots: full ? S.slots.map(s => s.uid ? cupPubOf(S, s.uid) : null) : undefined};
}
function cupNew(cup, n, city) {
  const S = {sid: crypto.randomUUID(), cup, n, city, state: "gather", createdAt: Date.now(), endsAt: 0, players: [], pub: {}, away: {}, gone: new Set(), slots: null, rounds: null, round: 0, mt: [], seed: 0, roundEnds: 0, timer: null};
  S.endsAt = S.createdAt + (n >= 64 ? CUP_WAIT_BIG_MS : CUP_WAIT_MS);
  S.timer = setTimeout(() => { try { cupStart(S); } catch (e) { console.error("cup:", e && e.stack || e); } }, S.endsAt - Date.now());
  cups.set(S.sid, S); return S;
}
function cupSendFull(S, ws) {   // the whole picture for one phone (it joined, or it came back)
  wsSend(ws, cupStateMsg(S));
  if (S.state === "run" || S.state === "done") {
    wsSend(ws, cupBracketMsg(S, true));
    const rm = ws.room; if (rm && !rm.over && rm.cup && rm.cup.S === S) { wsSend(ws, matchMsg(rm, ws.seat)); for (const o of rm.log[1 - ws.seat]) wsSend(ws, o); }
  }
}
function cupMessage(ws, m) {
  const u = db.users[ws.uid]; if (!u) return;
  if (m.t === "cupstatus") {
    const S = cups.get(cupOfUid.get(ws.uid)); if (!S) return wsSend(ws, {t: "cupnone"});
    delete S.away[ws.uid]; return cupSendFull(S, ws);
  }
  if (m.t === "cupjoin") {
    if (!bucket(ws, "cupjoin", 6, 10000)) return;
    const have = cups.get(cupOfUid.get(ws.uid));
    if (have && have.state !== "done") { delete have.away[ws.uid]; return cupSendFull(have, ws); }   // already in a cup (pressed twice, or came back): the same picture
    if (ws.room && !ws.room.over) return wsSend(ws, {t: "cuperr", why: "busy"});
    const cup = String(m.cup || "").replace(/[^A-Za-z0-9_]/g, "").slice(0, 16); if (!cup) return;
    const n = Math.max(4, Math.min(64, Math.floor(+m.n || 32))), city = String(m.city || "lon").replace(/[^a-z0-9]/gi, "").slice(0, 8) || "lon";
    leaveQueue(ws); bUnspec(ws); if (ws.spec) { ws.spec.specs.delete(ws); ws.spec = null; }   // one place at a time: a lobby, the queue, a match being watched
    ws.pref = {cue: m.cue, tbl: m.tbl}; ws.profile = mkProfile(u, m.cue, m.tbl);
    let S = [...cups.values()].find(x => x.cup === cup && x.state === "gather" && Date.now() < x.endsAt && x.players.length < x.n);
    if (!S) S = cupNew(cup, n, city);
    S.players.push(ws.uid); S.pub[ws.uid] = pubProfile(ws.profile); cupOfUid.set(ws.uid, S.sid);
    return cupEach(S, w => wsSend(w, cupStateMsg(S)));
  }
  const S = cups.get(cupOfUid.get(ws.uid)); if (!S || (m.sid && String(m.sid) !== S.sid)) return;
  if (m.t === "cupleave") return cupLeave(S, ws.uid, true);
  if (m.t === "cupres" && S.state === "run") {   // the result of the match against a computer player, played on the phone
    if ((m.round | 0) !== S.round) return;
    const mt = S.mt.find(x => x.kind === "rb" && x.uid === ws.uid && x.w === undefined); if (!mt) return;
    const me = S.slots[mt.a].uid === ws.uid ? mt.a : mt.b, bot = me === mt.a ? mt.b : mt.a;
    mt.w = m.win ? me : bot; cupCheckRound(S);
  }
}
function cupLeave(S, uid, ack) {
  if (S.state === "gather") {
    S.players = S.players.filter(x => x !== uid); delete S.pub[uid]; delete S.away[uid]; cupOfUid.delete(uid);
    if (ack) wsSend(clients.get(uid), {t: "cupleft", sid: S.sid});
    if (!S.players.length) { clearTimeout(S.timer); cups.delete(S.sid); return; }
    return cupEach(S, w => wsSend(w, cupStateMsg(S)));
  }
  if (S.state !== "run" || S.gone.has(uid)) return;
  S.gone.add(uid); cupOfUid.delete(uid);   // left the knockout: he forfeits what he has not played
  if (ack) wsSend(clients.get(uid), {t: "cupleft", sid: S.sid});
  for (const mt of S.mt) {
    if (mt.w !== undefined) continue;
    if (mt.kind === "rb" && mt.uid === uid) mt.w = S.slots[mt.a].uid === uid ? mt.b : mt.a;
    else if (mt.kind === "rr" && mt.room && !mt.room.over) { const seat = mt.room.p.findIndex(p => p && p.uid === uid); if (seat >= 0) finish(mt.room, 1 - seat, "left"); }
    else if (mt.kind === "rr" && !mt.room) mt.w = S.slots[mt.a].uid === uid ? mt.b : mt.a;
  }
  cupCheckRound(S);
}
function cupDrop(ws) {   // the socket of a player died: the cup waits for his phone a while
  const S = cups.get(cupOfUid.get(ws.uid)); if (!S || S.state === "done" || clients.get(ws.uid) !== ws && clients.get(ws.uid)) return;
  S.away[ws.uid] = Date.now();
  setTimeout(() => { const t = S.away[ws.uid]; const c = clients.get(ws.uid); if (t && Date.now() - t >= CUP_AWAY_MS && !(c && c.readyState === 1) && S.state !== "done") cupLeave(S, ws.uid, false); }, CUP_AWAY_MS + 500);
}
function cupStart(S) {
  S.timer = null; if (S.state !== "gather") return;
  const now = Date.now();
  for (const uid of S.players.slice()) { const c = clients.get(uid), t = S.away[uid]; if (!(c && c.readyState === 1) && (!t || now - t >= CUP_AWAY_MS)) cupLeave(S, uid, false); }   // (a phone that has been gone all the wait is not in the bracket)
  if (!cups.has(S.sid) || S.state !== "gather") return;
  const real = S.players.slice(); if (!real.length) { cups.delete(S.sid); return; }
  S.state = "run"; S.seed = crypto.randomInt(2 ** 31);
  S.slots = real.map(uid => ({uid})).concat(Array.from({length: S.n - real.length}, () => ({bot: true})));
  S.rounds = [cupRound0(S.n, cupShuffle(S.slots.map((_, i) => i)))]; S.round = 0;
  console.log(`cup ${S.cup}: ${real.length} real player(s) of ${S.n} (the rest are bots)`);
  cupRunRound(S);
}
function cupRunRound(S) {
  const R = S.rounds[S.round];
  S.mt = R.map(([a, b, w]) => ({a, b, w: w === null || w === undefined ? undefined : w, kind: "", uid: "", room: null}));
  const rooms2 = [];
  for (const mt of S.mt) {
    if (mt.w !== undefined) continue;
    if (mt.b === null) { mt.w = mt.a; continue; }
    const ua = S.slots[mt.a].uid, ub = S.slots[mt.b].uid;
    if (!ua && !ub) { mt.w = crypto.randomInt(2) ? mt.a : mt.b; continue; }   // two bots
    if (ua && ub) {   // two real players: an online match
      mt.kind = "rr";
      const ga = S.gone.has(ua), gb = S.gone.has(ub);
      if (ga || gb) { mt.w = ga && gb ? (crypto.randomInt(2) ? mt.a : mt.b) : ga ? mt.b : mt.a; continue; }
      rooms2.push(mt); continue;
    }
    mt.kind = "rb"; mt.uid = ua || ub;   // a real player against a bot: played on his phone
    if (S.gone.has(mt.uid)) mt.w = ua ? mt.b : mt.a;
  }
  S.roundEnds = Date.now() + CUP_LOCAL_MS; clearTimeout(S.timer);
  S.timer = setTimeout(() => { try { cupSweepRound(S, S.round); } catch (e) { console.error("cup:", e && e.stack || e); } }, CUP_LOCAL_MS + 500);
  const R2 = S.rounds[S.round]; S.mt.forEach((mt, i) => { R2[i][2] = mt.w === undefined ? null : mt.w; });
  cupEach(S, w => wsSend(w, cupBracketMsg(S, S.round === 0)));   // the bracket first, then the matches
  for (const mt of rooms2) {
    const wa = clients.get(S.slots[mt.a].uid), wb = clients.get(S.slots[mt.b].uid);
    if (!wa || !wb || wa.room && !wa.room.over || wb.room && !wb.room.over) {   // a phone that is not here (or busy): it forfeits the match
      mt.w = !wa && !wb ? (crypto.randomInt(2) ? mt.a : mt.b) : !wa || wa.room && !wa.room.over ? mt.b : mt.a; continue;
    }
    mt.room = startRoom(wa, wb, S.city, null, null, {S, mt});
  }
  cupCheckRound(S);
}
function cupSweepRound(S, round) {   // the time for the matches played on the phones is over: the computer takes what was not played
  if (S.state !== "run" || S.round !== round) return;
  for (const mt of S.mt) if (mt.w === undefined && mt.kind === "rb") mt.w = S.slots[mt.a].uid === mt.uid ? mt.b : mt.a;
  cupCheckRound(S);
}
function cupMatchEnd(room, winnerSeat) {
  const c = room.cup; if (!c || c.S.state !== "run" || c.mt.w !== undefined) return;
  const wu = room.p[winnerSeat] && room.p[winnerSeat].uid;
  c.mt.w = c.S.slots[c.mt.a].uid === wu ? c.mt.a : c.mt.b;
  cupCheckRound(c.S);
}
function cupCheckRound(S) {
  if (S.state !== "run") return;
  const R = S.rounds[S.round]; S.mt.forEach((mt, i) => { R[i][2] = mt.w === undefined ? null : mt.w; });
  if (S.mt.some(mt => mt.w === undefined)) return cupEach(S, w => wsSend(w, cupBracketMsg(S, false)));   // somebody decided: everybody sees the bracket move
  const next = S.mt.map(mt => mt.w);
  if (next.length === 1) return cupFinish(S, next[0]);
  S.rounds.push(cupMakeRound(next)); S.round++; cupRunRound(S);
}
function cupFinish(S, champ) {
  S.state = "done"; clearTimeout(S.timer); S.timer = null; S.champion = champ;
  cupEach(S, w => wsSend(w, {t: "cupend", sid: S.sid, champion: champ, rounds: S.rounds}));
  for (const uid of S.players) if (cupOfUid.get(uid) === S.sid) cupOfUid.delete(uid);
  setTimeout(() => cups.delete(S.sid), CUP_KEEP_MS);
}

// ---------------------------------------------------------------- online 2v2 (team rooms)
// The owner (Nov 23): "Online 2v2 ni boshla". Two to four phones, two sides of two seats: seats 0 + 1 are side 0, seats 2 + 3 are side 1 (side = seat >> 1). A room has a 4-letter code (typed or sent as a link), the host
// starts it; a seat nobody sits in is played by a bot, and the phone of the LOWEST human seat that is still here (the "driver") plays all the bots' shots. The server knows nothing about billiards: every phone simulates the
// same table from the same seed, the shooter sends the numbers of his shot (tshot) and the table afterwards (tstate), and this hub only seats people, relays to the other seats and keeps the room alive while a phone is away.
const trooms = new Map();   // code -> {code, id, state: "open" | "run", host, driver, seats: [ws|null x4], uids: [uid|null x4], prof: [profile|null x4], away: [ms x4], gone: [bool x4], timers: [x4], bots, seed, first, city, at}
const TCODE_CH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const TEAM_GRACE = +process.env.TEAM_GRACE_MS || 25e3;          // a phone that drops in a running match has this long to come back, then a bot plays its seat
const TEAM_OPEN_GRACE = +process.env.TEAM_OPEN_GRACE_MS || 3 * 60e3;   // ... and in the waiting room (the share sheet / another app drops the socket) this long
const TEAM_T = new Set(["tcreate", "tjoin", "tmove", "tleave", "tstart", "tresume", "tend", "taim", "tshot", "tstate", "tchat", "tneed", "tsearch", "tvoice", "tkick"]);
const TEAM_GATHER = +process.env.TEAM_GATHER_MS || 30e3;   // a searching room with 2 - 3 people starts after this long (the bots play the free seats); 4 people start at once
const TEAM_RELAY = new Set(["taim", "tshot", "tstate", "tchat", "tneed", "tend"]);
const tcode = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
const codeTaken = c => brooms.has(c) || trooms.has(c) || lobbies.has(c);   // (one namespace: a code names ONE room, whatever kind it is - the page's single "enter a code" box asks which)
const tHere = (r, i) => !!r.uids[i] && !r.gone[i];                        // a human seat that has not been given up
const tLive = (r, i) => tHere(r, i) && !r.away[i] && r.seats[i] && r.seats[i].readyState === 1;
const tHumans = r => [0, 1, 2, 3].filter(i => tHere(r, i));
function tElect(r) {   // the driver: the lowest human seat that is connected (when none is, the first one that is merely not given up: it plays the bots when it comes back)
  const live = [0, 1, 2, 3].filter(i => tLive(r, i)); if (live.length) return live[0];
  const here = tHumans(r); return here.length ? here[0] : 0;
}
function tPub(r) {
  return {t: "troom", code: r.code, id: r.state === "run" ? r.id : "", state: r.state, host: r.host, driver: r.driver, srch: 1, kick: 1, search: r.search && r.state === "open" ? 1 : 0, sat: r.search && r.state === "open" ? Date.now() - r.search : 0, gather: TEAM_GATHER,
    seats: [0, 1, 2, 3].map(i => r.uids[i] && !r.gone[i] ? {...pubProfile(r.prof[i]), uid: r.uids[i], away: r.away[i] ? 1 : 0} : (r.uids[i] ? {...pubProfile(r.prof[i]), uid: r.uids[i], gone: 1} : null))};
}
function tBroadcast(r) { const m = tPub(r); for (let i = 0; i < 4; i++) if (r.seats[i] && r.uids[i] && !r.gone[i]) wsSend(r.seats[i], m); }
function tMatchMsg(r) { return {t: "tmatch", room: r.id, code: r.code, seed: r.seed, first: r.first, city: r.city, bots: r.bots, driver: r.driver, seats: tPub(r).seats}; }
function tClose(r) { for (const x of r.timers) clearTimeout(x); trooms.delete(r.code); for (const w of r.seats) if (w && w.troom === r.code) w.troom = null; }
function tDrop(r, i, why) {   // the seat is given up: in the waiting room it is empty again, in a running match a bot plays it from now on
  const w = r.seats[i]; clearTimeout(r.timers[i]); r.timers[i] = null;
  if (w && w.troom === r.code) w.troom = null;
  if (r.state === "open") { r.seats[i] = null; r.uids[i] = null; r.prof[i] = null; r.away[i] = 0; r.gone[i] = false; }
  else { r.gone[i] = true; r.away[i] = 0; r.seats[i] = null; }
  if (!tHumans(r).length) return tClose(r);
  if (r.host === i || !tHere(r, r.host)) r.host = tHumans(r)[0];
  if (r.state === "run" && (r.driver === i || !tHere(r, r.driver))) r.driver = tElect(r);
  tBroadcast(r);
}
function teamDrop(ws) {   // the socket of this phone is gone (a deliberate leave goes through teamLeave)
  const r = ws.troom && trooms.get(ws.troom); if (!r) return;
  const i = r.seats.indexOf(ws); if (i < 0) { ws.troom = null; return; }
  ws.troom = null;
  if (!tHere(r, i) || r.away[i]) return;
  r.away[i] = Date.now(); r.seats[i] = ws;
  if (r.state === "run" && r.driver === i) { const d = tElect(r); if (d !== i && tLive(r, d)) r.driver = d; }
  tBroadcast(r);
  clearTimeout(r.timers[i]); r.timers[i] = setTimeout(() => { r.timers[i] = null; if (r.away[i] && trooms.get(r.code) === r) tDrop(r, i, "away"); }, r.state === "run" ? TEAM_GRACE : TEAM_OPEN_GRACE);
}
function teamLeave(ws) {
  const r = ws.troom && trooms.get(ws.troom); ws.troom = null; if (!r) return;
  const i = r.uids.indexOf(ws.uid); if (i < 0) return;
  tDrop(r, i, "left");
}
function teamAttach(r, i, ws) {   // a seat's (new) socket: the same player comes back
  const old = r.seats[i]; if (old && old !== ws && old.troom === r.code) old.troom = null;
  r.seats[i] = ws; ws.troom = r.code; clearTimeout(r.timers[i]); r.timers[i] = null; r.away[i] = 0;
}
// ---- "Start" with free seats: other players are looked for (the owner, Dec 11: "2v2 has no opponent search like the shashka room"). A searching room (r.search = when it began) takes the players of the other
// searching rooms into its free seats: the earliest room keeps its code, two people who sit on one side stay together (a pair needs a whole free side), a lone player goes to the side with fewer people (the sides
// stay even). 4 people: the match starts at once; 2 or 3: after TEAM_GATHER, the bots the host's phone sent play the free seats; alone: it searches on until the host cancels. A friend can still come by the code.
function tBotsOf(list) {   // the bots a phone sent (its own names / avatars): cleaned
  return [0, 1, 2, 3].map(i => { const b = Array.isArray(list) ? list[i] : null; if (!b || typeof b !== "object") return null;
    return {name: String(b.name || "Bot").replace(/[\u0000-\u001f<>]/g, "").slice(0, 16), avatar: int(b.avatar, 999), frame: int(b.frame, 999), level: Math.max(1, int(b.level, 99)), country: String(b.country || "").toUpperCase().slice(0, 2), cue: String(b.cue || "start").slice(0, 16)}; });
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
  const ps = tHumans(B); if (!ps.length || ps.some(i => !tLive(B, i) || A.uids.includes(B.uids[i]) || (A.kicked && A.kicked.has(B.uids[i]))) || (B.kicked && A.uids.some(x => B.kicked.has(x)))) return null;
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
  if (m.t === "tcreate") {
    if (!bucket(ws, "tcreate", 5, 20000) || (ws.room && !ws.room.over)) return wsSend(ws, {t: "terr", why: "busy"});
    leaveQueue(ws); if (ws.troom) teamLeave(ws);
    let code = ""; for (let k = 0; k < 40 && (!code || codeTaken(code)); k++) code = Array.from({length: 4}, () => TCODE_CH[crypto.randomInt(TCODE_CH.length)]).join("");
    if (codeTaken(code)) return wsSend(ws, {t: "terr", why: "busy"});
    const r = {code, id: "", state: "open", host: 0, driver: 0, seats: [ws, null, null, null], uids: [ws.uid, null, null, null], prof: [mkProfile(u, m.cue, m.tbl), null, null, null], away: [0, 0, 0, 0], gone: [false, false, false, false], timers: [null, null, null, null], bots: null, seed: 0, first: 0, city: String(m.city || "lon").slice(0, 8), at: Date.now()};
    trooms.set(code, r); ws.troom = code; ws.pref = {cue: m.cue, tbl: m.tbl};
    return tBroadcast(r);
  }
  if (m.t === "tjoin") {
    if (!bucket(ws, "tjoin", 8, 10000) || (ws.room && !ws.room.over)) return wsSend(ws, {t: "terr", why: "busy"});
    const r = trooms.get(tcode(m.code)); if (!r) return wsSend(ws, {t: "terr", why: "none"});
    const mine = r.uids.indexOf(ws.uid);
    if (mine >= 0 && !r.gone[mine]) { teamAttach(r, mine, ws); if (r.state === "run") wsSend(ws, tMatchMsg(r)); return tBroadcast(r); }   // (already seated: the phone reconnected in two ways at once)
    if (r.kicked && r.kicked.has(ws.uid)) return wsSend(ws, {t: "terr", why: "kicked"});
    if (r.state === "run") return wsSend(ws, {t: "terr", why: "started"});
    leaveQueue(ws); if (ws.troom) teamLeave(ws);
    const free = [1, 2, 3, 0].filter(i => !r.uids[i] || r.gone[i]);
    if (!free.length) return wsSend(ws, {t: "terr", why: "full"});
    const i = free[0]; r.uids[i] = ws.uid; r.prof[i] = mkProfile(u, m.cue, m.tbl); r.gone[i] = false; teamAttach(r, i, ws);
    tBroadcast(r); return tReady(r);
  }
  let r = ws.troom && trooms.get(ws.troom);
  if (!r && m.t !== "tresume") {   // (a connection without a seat whose player has one: it sits down first, as in the board rooms)
    for (const o of trooms.values()) { const i = o.uids.indexOf(ws.uid); if (i >= 0 && !o.gone[i]) { r = o; teamAttach(o, i, ws); if (o.state === "run" && !tLive(o, o.driver)) o.driver = tElect(o); if (m.t !== "tleave") tBroadcast(o); break; } }
  }
  if (m.t === "tresume") {   // the phone lost its connection (or came back from the background): it takes its seat again
    if (!bucket(ws, "tresume", 8, 10000)) return;
    const rr = r || (m.code ? trooms.get(tcode(m.code)) : [...trooms.values()].find(x => x.uids.includes(ws.uid)));
    const i = rr ? rr.uids.indexOf(ws.uid) : -1;
    if (!rr || i < 0 || rr.gone[i]) return wsSend(ws, {t: "terr", why: "none", resume: 1});
    teamAttach(rr, i, ws);
    if (rr.state === "run") wsSend(ws, tMatchMsg(rr));
    if (rr.state === "run" && !tLive(rr, rr.driver)) rr.driver = tElect(rr);
    return tBroadcast(rr);
  }
  if (!r) return;
  const seat = r.seats.indexOf(ws); if (seat < 0 || !tHere(r, seat)) return;
  if (m.t === "tleave") return teamLeave(ws);
  if (m.t === "tkick") {   // the host puts a player out of the waiting room (see "bkick")
    const j = Number.isInteger(m.seat) ? m.seat : -1; if (r.host !== seat || r.state !== "open" || j === seat || j < 0 || j > 3 || !r.uids[j] || !bucket(ws, "tkick", 8, 3000)) return;
    if (m.uid && String(m.uid) !== String(r.uids[j])) return;
    (r.kicked = r.kicked || new Set()).add(r.uids[j]); const w = r.seats[j]; if (w && w.troom === r.code) { w.troom = null; wsSend(w, {t: "terr", why: "kicked", resume: 1}); }
    return tDrop(r, j, "kicked");
  }
  if (m.t === "tmove") {
    if (r.state !== "open" || !bucket(ws, "tmove", 6, 5000)) return;
    const to = int(m.seat, 3); if (to === seat || (r.uids[to] && !r.gone[to])) return;
    r.uids[to] = r.uids[seat]; r.prof[to] = r.prof[seat]; r.seats[to] = ws; r.gone[to] = false; r.away[to] = 0;
    r.uids[seat] = null; r.prof[seat] = null; r.seats[seat] = null;
    if (r.host === seat) r.host = to;
    return tBroadcast(r);
  }
  if (m.t === "tstart") {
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
    if (m.to) { const j = r.uids.indexOf(String(m.to).slice(0, 40)); if (j >= 0 && j !== seat && tLive(r, j) && vPass(ws, r.seats[j], k)) wsSend(r.seats[j], out); }
    else for (let i = 0; i < 4; i++) if (i !== seat && tLive(r, i) && vPass(ws, r.seats[i], k)) wsSend(r.seats[i], out);
    return;
  }
  if (r.state !== "run" || !TEAM_RELAY.has(m.t)) return;
  if (m.t === "taim") { if (!bucket(ws, "taim", 30, 1000)) return; }
  else if (m.t === "tchat") {
    if (!bucket(ws, "tchat", 6, 1500)) return;
    m = {...m, msg: cleanChat(String(m.msg || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40))}; if (!m.msg) return;
  } else if (m.t === "tneed") { if (!bucket(ws, "tneed", 6, 5000)) return; }
  else if (m.t === "tend") {   // a phone says the match is over: the room goes back to the waiting room (the same people can play again); a second report of the same match is only relayed
    if (m.room && String(m.room) !== r.id) return;   // (a report of an older match)
    const id = r.id; r.state = "open"; r.id = ""; m = {...m, room: id};
    for (let i = 0; i < 4; i++) if (r.uids[i] && r.gone[i]) { r.uids[i] = null; r.prof[i] = null; r.gone[i] = false; r.seats[i] = null; }   // (a seat a bot played goes back to the free ones)
  }
  const out = {...m, from: seat, room: m.t === "tend" ? m.room : r.id};
  for (let i = 0; i < 4; i++) if (i !== seat && r.seats[i] && tHere(r, i)) wsSend(r.seats[i], out);
  if (m.t === "tend") tBroadcast(r);
}
setInterval(() => { const now = Date.now(); for (const r of [...trooms.values()]) if (now - r.at > 6 * 3600e3 || !r.seats.some((w, i) => w && r.uids[i] && !r.gone[i] && w.readyState === 1) && now - r.at > 5 * 60e3) tClose(r); }, 60e3).unref();

// ---------------------------------------------------------------- TABLE COINS (the stake of the board games)
// The owner (Nov 24): shashka / Magic Chess / Mafia are played for a separate coin, the "stol tangasi": a new player has 12; more come from a rewarded video (1 coin each) or a purchase ($1 = 2000, at most $5 a day).
// A stake is at least 3 coins, at most 100 000. A 1-on-1 match: both put the stake in, the winner gets 90% of the pool (3 + 3 -> 5: +2 net; the loser loses 3), a draw gives both their stake back.
// Mafia: a citizen puts in the stake, a mafioso 3 times as much; the winning team shares 90% of the pool.
// SAFEGUARDS (the owner was told: real-money gambling is illegal in Uzbekistan and against the rules of Telegram, Google Play and the card providers): these coins are VIRTUAL. There is no way to turn them into money
// or goods, and no way to send them to another player (no gift, no transfer, no market): they only move through the result of a match, and the house keeps 10% of every pool.
// The coins live on the SERVER (`u.tc`); a stake is HELD (`u.tcHold[matchId]`) when the match starts and settled when it ends; a server restart ends every room, so the holds that are left are given back at boot (tcRecover).
const TC_START = 12, TC_FEE = 0.10, TC_MAXBET = 100000;
const TC_TIERS = [3, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
const TC_AD_GAP = +process.env.TC_AD_GAP_MS || 25e3, TC_AD_DAY = +process.env.TC_AD_DAY || 40, TC_BUY_DAY = 10000;
const BR_RULES = require("./boardrules.js").load();
const tcStakeOk = (game, s) => TC_TIERS.includes(s) && (game !== "mafia" || s * 3 <= TC_MAXBET) && (game === "mafia" || game === "hockey" || BR_RULES.ok);   // (shashka / chess / Ludo stakes need the rules the server judges with (Ludo: it plays them itself); the air hockey is judged by the server's own game)
const tcPrize = (pool) => Math.floor(pool * (1 - TC_FEE));
function tcOf(u) { if (!Number.isFinite(u.tc)) { u.tc = TC_START; u.tcLog = [{at: Date.now(), d: TC_START, k: "start", g: ""}]; markDirty(); } return u.tc; }
const tcHeld = u => Object.values(u.tcHold || {}).reduce((a, x) => a + x, 0);
function tcNote(u, d, k, g) { const L = u.tcLog = u.tcLog || []; L.push({at: Date.now(), d, k, g: g || ""}); if (L.length > 40) L.splice(0, L.length - 40); }
function tcPush(u) { const w = clients.get(u.id); if (w && w.readyState === 1) wsSend(w, {t: "wallet", tc: tcOf(u), hold: tcHeld(u)}); }
function tcAdd(u, n, k, g) { u.tc = tcOf(u) + n; tcNote(u, n, k, g); markDirty(); tcPush(u); return u.tc; }
function tcHold(u, key, n) { if (!u || !(n > 0) || tcOf(u) < n) return false; u.tc -= n; (u.tcHold = u.tcHold || {})[key] = n; markDirty(); tcPush(u); return true; }
function tcSettle(u, key, payout, k, g) {   // the hold of a match is over: `payout` goes to the balance; the history says the net result
  const h = u && u.tcHold && u.tcHold[key]; if (!h) return 0;
  delete u.tcHold[key]; u.tc = tcOf(u) + payout; if (payout - h) tcNote(u, payout - h, k, g); tcOweHold(u, key, payout, true); markDirty(); tcPush(u); return h;
}
function tcGiveBack(u, key, n) { const h = u && u.tcHold && u.tcHold[key]; if (!h || n <= 0 || n > h) return; u.tcHold[key] = h - n; u.tc = tcOf(u) + n; tcOweHold(u, key, n); markDirty(); tcPush(u); }   // (a part of a hold goes back at once: the citizens of Mafia hold 3 stakes until the roles are dealt)
// A refunded pack of table coins (the owner, Dec 27: what was refunded must not stay with the player). What is left of it is taken back at once. The rest is OWED (u.tcOwe): coins that were in a match at that moment
// (u.tcOweK: its holds) are taken when they come back from it, and what is still missing (played away) comes off the next pack bought. Coins won, given or earned by videos later are the player's own.
function tcRefund(u, n) {
  const back = Math.min(tcOf(u), n), owe = n - back; if (back > 0) tcAdd(u, -back, "back");
  if (owe > 0) { u.tcOwe = (u.tcOwe | 0) + owe; const held = Object.keys(u.tcHold || {}); if (held.length) u.tcOweK = [...new Set([...(u.tcOweK || []), ...held])]; markDirty(); }
  return {back, owe};
}
function tcRepay(u, got) {   // `got` coins have just come in: as many as are owed go
  const n = Math.min(u.tcOwe | 0, got, Math.max(0, tcOf(u))); if (!(n > 0)) return 0;
  u.tcOwe -= n; if (!u.tcOwe) { delete u.tcOwe; delete u.tcOweK; } tcAdd(u, -n, "back"); return n;
}
function tcOweHold(u, key, got, over) {
  if (!u.tcOweK || !u.tcOweK.includes(key)) return;
  if (over) { u.tcOweK = u.tcOweK.filter(x => x !== key); if (!u.tcOweK.length) delete u.tcOweK; }
  tcRepay(u, got);
}
function tcRecover() { let n = 0; for (const u of Object.values(db.users)) if (u.tcHold && Object.keys(u.tcHold).length) { for (const [key, h] of Object.entries(u.tcHold)) { u.tc = tcOf(u) + h; n += h; tcOweHold(u, key, h, true); } u.tcHold = {}; markDirty(); } if (n) console.log(`table coins: ${n} coins held by matches that the restart ended were given back`); }
function tcBuyLeft(u) { const now = Date.now(); u.tcBuy = (u.tcBuy || []).filter(x => now - x.at < 864e5); return Math.max(0, TC_BUY_DAY - u.tcBuy.reduce((a, x) => a + x.c, 0)); }
const tcDay = () => new Date().toISOString().slice(0, 10);
function tcAdState(u) { const a = u.tcAd && u.tcAd.d === tcDay() ? u.tcAd : {d: tcDay(), n: 0, at: (u.tcAd || {}).at || 0}; return a; }
Object.assign(routes, {
  "GET /api/tc"(req, u) {
    const a = tcAdState(u), now = Date.now();
    return {tc: tcOf(u), hold: tcHeld(u), owe: u.tcOwe | 0, log: (u.tcLog || []).slice(-20), tiers: TC_TIERS, fee: TC_FEE, min: TC_TIERS[0], max: TC_MAXBET, ads: {left: Math.max(0, TC_AD_DAY - a.n), day: TC_AD_DAY, wait: Math.max(0, TC_AD_GAP - (now - a.at))}, buy: {left: tcBuyLeft(u), day: TC_BUY_DAY, skus: ["tc_2k", "tc_4k", "tc_10k"].map(id => ({id, tc: SKUS[id].tc, usd: SKUS[id].usd}))}, stakes: BR_RULES.ok};
  },
  "GET /api/tc/admin"(req) {   // ?key=ADMIN_KEY (or x-admin-key): the table coins in circulation, and who wins / loses most (a pair of accounts that pass coins by losing on purpose shows here)
    const k = req.headers["x-admin-key"] || new URL(req.url, "http://x").searchParams.get("key") || "";
    if (!ADMIN_KEY || !safeEq(String(k), ADMIN_KEY)) return [403, {error: "forbidden"}];
    const us = Object.values(db.users).filter(x => Number.isFinite(x.tc)), net = x => (x.tcLog || []).filter(l => l.k === "win" || l.k === "lose").reduce((a, l) => a + l.d, 0);
    const row = x => ({id: x.id.slice(0, 8), name: String(x.name || "").slice(0, 20), tc: x.tc, hold: tcHeld(x), net: net(x)});
    return {players: us.length, coins: us.reduce((a, x) => a + x.tc, 0), held: us.reduce((a, x) => a + tcHeld(x), 0), rooms: [...brooms.values()].filter(r => r.stake).length,
      top: [...us].sort((a, b) => b.tc - a.tc).slice(0, 10).map(row), winners: [...us].sort((a, b) => net(b) - net(a)).slice(0, 10).map(row), losers: [...us].sort((a, b) => net(a) - net(b)).slice(0, 10).map(row)};
  },
  "POST /api/tc/ad"(req, u) {   // the page asks for the coin of a rewarded video it has just shown (1 coin; at most one per TC_AD_GAP, TC_AD_DAY a day: the server cannot see the video, it only limits what a modified page could take)
    if (limited(req, "tcad", 40)) return [429, {error: "slow down"}];
    const a = tcAdState(u), now = Date.now();
    if (a.n >= TC_AD_DAY) return [429, {error: "cap", tc: tcOf(u)}];
    if (now - a.at < TC_AD_GAP) return [429, {error: "wait", wait: TC_AD_GAP - (now - a.at), tc: tcOf(u)}];
    a.n++; a.at = now; u.tcAd = a; tcAdd(u, 1, "ad");
    return {ok: true, tc: u.tc, left: TC_AD_DAY - a.n};
  },
});

// ---------------------------------------------------------------- board game rooms (shashka now; chess and mafia use the same room: code, seats, voice)
// The owner (Nov 23): shashka, chess, mafia with voice. A room has a game, a 4-letter code, `max` seats (2 for the board games, up to 8 for mafia), a host who starts it. For the two-seat games the server also keeps the MOVE LIST of the
// match (a phone that was away gets it back whole: `bsync`) and lets only the seat whose turn it is move; it does not know the rules (the phones check every move they receive). Voice: `bvoice` is relayed between the seats
// (WebRTC signalling only, the audio never touches the server). Same away / gone idea as the 2v2 rooms: a phone that drops keeps its seat for a while (open room: 3 min, match: BROOM_GRACE_MS, then it forfeits).
const brooms = new Map();   // code -> {code, game, max, id, state: "open" | "run", host, seats, uids, prof, away, timers, first, turn, moves, rem, at}
const MAFIA = require("./mafia.js"), MF_SCALE = +process.env.MAFIA_SCALE || 1;   // MAFIA_SCALE: the phases of Mafia last this share of their time (the tests run it at 0.04)
const ARC = require("./arcade.js");
const ELO = require("./elo.js").create({getDb: () => db, markDirty, push: (uid, m) => { const w = clients.get(uid); if (w && w.readyState === 1) wsSend(w, m); },   // the Elo rating of the online games (server/elo.js): a rated match tells both phones their new rating ({t: "elo"})
  row: u => { const p = publicUser(u); return {id: p.id, name: p.name, avatar: p.avatar, frame: p.frame, level: p.level, country: p.country, club: p.club, cb: p.cb}; }});   // online air hockey: the server plays the match (see server/arcade.js)
const BG_MAX = {shashka: 2, magic: 2, mafia: 8, hockey: 2, ludo: 4};   // (ludo: 2 or 4 seats, the host chooses: bcreate)
const arcRooms = new Set();   // the rooms whose match is being played right now
const BROOM_GRACE = +process.env.BROOM_GRACE_MS || 30e3, BROOM_OPEN_GRACE = +process.env.BROOM_OPEN_GRACE_MS || 3 * 60e3;
const BG_T = new Set(["bcreate", "bjoin", "bleave", "bstart", "bsearch", "bmove", "bover", "boffer", "brematch", "bresume", "bvoice", "mact", "ainp", "lact", "ldchat", "ldgift", "bspec", "bunspec", "bchk", "bhid", "bclaim", "bkick"]);
const LD_GIFT_IDS = new Set(["rose", "kiss", "clap", "tomato", "egg", "hammer", "slipper", "snow", "party", "bomb", "crown", "gem"]);   // the Ludo gift center's things (the page pays for them with its coins)
const bHere = (r, i) => !!r.uids[i], bLive = (r, i) => bHere(r, i) && !r.away[i] && r.seats[i] && r.seats[i].readyState === 1;
const bPresent = r => [...r.uids.keys()].filter(i => bHere(r, i));
function bPub(r) { return {t: "broom", code: r.code, game: r.game, max: r.max, state: r.state, host: r.host, stake: r.stake | 0, to: r.to | 0, mode: r.mode || undefined, srch: 1, kick: 1, search: r.search && r.state === "open" ? 1 : 0, sat: r.search && r.state === "open" ? Date.now() - r.search : 0, id: r.state === "run" ? r.id : "", seats: [...r.uids.keys()].map(i => r.uids[i] ? {...pubProfile(r.prof[i]), uid: r.uids[i], away: r.away[i] ? 1 : 0, hid: !r.away[i] && r.hid && r.hid[i] ? 1 : undefined, elo: ELO.tag(r.uids[i], r.game)} : null)}; }   // (hid: that phone's game is in the background (a call, another app): connected, but nobody is looking. elo: the seat's skill rating in this game, shown next to the name)
function bBroadcast(r) { const m = bPub(r); for (let i = 0; i < r.max; i++) if (bLive(r, i)) wsSend(r.seats[i], m); if (r.state === "run" && r.bspecs && r.bspecs.size) bSpecTo(r, {t: "bsroom", room: r.id, seats: bSpecSeats(r, m.seats)}); }   // (the watchers of the match: who sits where, who is away)
function bToAll(r, m, except) { for (let i = 0; i < r.max; i++) if (i !== except && bLive(r, i)) wsSend(r.seats[i], m); }
// ---- WATCHING a board game from the Live screen (the owner, Dec 12: "shashka, chess, mafia, hockey and Ludo must be watchable from Live too"): a watcher (`bspec` with the match's id, never the room's code -
// the code would let a stranger into a friend's room) gets the match (`bspec`: the seats, who moves first) and its state (the move list / the Ludo state / the hockey snapshot / the PUBLIC Mafia view, the roles only at the end),
// then everything the players get that is not private: the moves, the snapshots, the views, the Ludo chat and gifts, the seats (who is away), and `bend` when the match is over (the watcher is let go then).
const BSPEC_MAX = 200;
function bSpecTo(r, m) { if (r.bspecs && r.bspecs.size) for (const w of r.bspecs) wsSend(w, m); }
const bSpecSeats = (r, seats) => seats.map((s, i) => s ? {name: s.name, avatar: s.avatar, frame: s.frame, country: s.country, level: s.level, club: s.club, cb: s.cb, elo: s.elo, away: s.away, bot: String(r.uids[i] || "").startsWith("bot:") ? 1 : 0} : null);   // (no uid, no code)
function bSpecCount(r) { if (r.state !== "run") return; const m = {t: "bspecs", room: r.id, n: r.bspecs ? r.bspecs.size : 0}; bToAll(r, m); bSpecTo(r, m); }   // (the players and the watchers see how many are watching)
function bUnspec(ws) { castDrop(ws); const r = ws.bspec; if (!r) return; ws.bspec = null; if (r.bspecs && r.bspecs.delete(ws)) bSpecCount(r); }
function bSpecEnd(r, m) { castEnd(r); if (!r.bspecs || !r.bspecs.size) return; const all = [...r.bspecs]; r.bspecs.clear(); for (const w of all) { if (w.bspec === r) w.bspec = null; wsSend(w, m); } }
function bSpecState(r) { return r.game === "mafia" && r.mf ? mfViewMsg(r, -1) : r.ld ? ldMsg(r) : r.arc ? arcFull(r) : {t: "bsync", room: r.id, moves: r.moves}; }
function bSpecJoin(ws, m) {
  if (!bucket(ws, "bspec", 8, 10000)) return;
  if (ws.room && ws.room.over) ws.room = null;
  const mine = ws.broom && brooms.get(ws.broom);
  if (ws.room || (mine && mine.state === "run" && mine.uids.includes(ws.uid))) return wsSend(ws, {t: "nobspec", why: "busy"});   // (a player of a running match cannot watch another one)
  const id = String(m.room || "").slice(0, 40), r = id && [...brooms.values()].find(x => x.id === id && x.state === "run");
  if (!r || !(r.mf || r.ld || r.arc || r.game === "shashka" || r.game === "magic")) return wsSend(ws, {t: "nobspec"});
  if (r.uids.includes(ws.uid)) return wsSend(ws, {t: "nobspec", why: "mine"});
  if (ws.bspec !== r) { if (!r.bspecs || r.bspecs.size < BSPEC_MAX) { bUnspec(ws); if (ws.spec) { const o = ws.spec; o.specs.delete(ws); ws.spec = null; specCount(o); } } else return wsSend(ws, {t: "nobspec", why: "full"}); }
  if (mine && mine.state !== "run") boardLeave(ws);   // (a waiting room of mine is given up: one place at a time)
  (r.bspecs = r.bspecs || new Set()).add(ws); ws.bspec = r;
  const mm = bMatchMsg(r); delete mm.code;
  wsSend(ws, {...mm, t: "bspec", seats: bSpecSeats(r, mm.seats), max: r.max, specs: r.bspecs.size}); wsSend(ws, bSpecState(r));
  bSpecCount(r);
}
// ---- LIVE WATCHERS HEAR THE PLAYERS TALK (the owner, Dec 20: "tomosha qilgan odam golis bilan gaplashib o'ynayotganlarni eshita olsin", in Mafia and in the other games).
// A watcher of a billiards match (`ws.spec`) or of a board match (`ws.bspec`) says `cast hello`; each player's page then sends it its mic one way (WebRTC, peer to peer, like the players' own voice):
// the server only passes the signalling on. A watcher has an id of its own ("L..."), never the uid; a player is its seat. At most CAST_MAX listeners per match (each one is an upload from every player's phone).
// What a player sends is the page's call: only while its own mic is on, and in Mafia only the day talk (the night talk of the mafia and the dead's words never reach a watcher).
const CAST_K = new Set(["hello", "bye", "offer", "answer", "ice", "who"]), CAST_MAX = +process.env.CAST_MAX || 8;
let castSeq = 0;
function castWatch(ws) {   // the match this socket watches: its players' sockets by seat (null: not here)
  const a = ws.spec; if (a && !a.over && a.specs.has(ws)) return {x: a, id: a.id, ps: a.p.map(p => p && p.readyState === 1 && p.room === a ? p : null)};
  const r = ws.bspec; if (r && r.state === "run" && r.bspecs && r.bspecs.has(ws)) return {x: r, id: r.id, ps: r.seats.map((w, i) => bLive(r, i) && !String(r.uids[i] || "").startsWith("bot:") ? w : null)};
  return null;
}
function castPlay(ws) {   // the match this socket plays: its seat
  const a = ws.room; if (a && !a.over && a.p[ws.seat] === ws) return {x: a, id: a.id, seat: ws.seat};
  const r = ws.broom && brooms.get(ws.broom); if (r && r.state === "run") { const i = r.seats.indexOf(ws); if (i >= 0 && bLive(r, i)) return {x: r, id: r.id, seat: i}; }
  return null;
}
function castDrop(ws) {   // this watcher stops listening (it left the match, watches another one, or is gone): the players close their line to it
  const c = ws.cast; if (!c) return; ws.cast = null;
  const x = c.x, L = x.casts; if (!L || L.get(ws.cid) !== ws) return; L.delete(ws.cid);
  const out = {t: "cast", k: "bye", from: ws.cid, room: x.id}, ps = x.p || x.seats || [];
  for (const p of ps) if (p && p.readyState === 1) wsSend(p, out);
}
function castEnd(x) { const L = x.casts; if (!L) return; x.casts = null; for (const w of L.values()) if (w.cast && w.cast.x === x) w.cast = null; }   // (the match is over: its players and watchers are told by "end" / "bend")
function castMessage(ws, m) {
  if (!bucket(ws, "cast", 240, 100)) return;
  const k = String(m.k || ""); if (!CAST_K.has(k)) return;
  const d = m.d && typeof m.d === "object" && JSON.stringify(m.d).length < 16000 ? m.d : null;
  const me = castPlay(ws);
  if (me) {   // a player: "who" = which watchers listen (asked when its page comes back or starts the match); offer / ice / bye go to one watcher
    const L = me.x.casts; if (!L || !L.size) return;
    if (k === "who") { for (const [cid, w] of L) if (w.readyState === 1 && vPass(w, ws, k)) wsSend(ws, {t: "cast", k: "hello", from: cid, room: me.id, re: 1}); return; }
    if (k !== "offer" && k !== "ice" && k !== "bye") return;
    const w = L.get(String(m.to || "").slice(0, 16)); if (w && vPass(ws, w, k, 1)) wsSend(w, {t: "cast", k, from: me.seat, room: me.id, d});
    return;
  }
  const c = castWatch(ws); if (!c) return;
  if (k === "hello") {
    if (ws.cast && ws.cast.x !== c.x) castDrop(ws);
    const L = c.x.casts = c.x.casts || new Map();
    if (!ws.cast) { if (L.size >= CAST_MAX) return wsSend(ws, {t: "cast", k: "full", room: c.id}); ws.cid = ws.cid || "L" + (++castSeq).toString(36); L.set(ws.cid, ws); ws.cast = {x: c.x}; }
    const out = {t: "cast", k: "hello", from: ws.cid, room: c.id};
    for (const p of c.ps) if (p && vPass(ws, p, k)) wsSend(p, out);
    return;
  }
  if (!ws.cast || ws.cast.x !== c.x) return;
  if (k === "bye") return castDrop(ws);
  if (k !== "answer" && k !== "ice") return;
  const p = c.ps[int(m.to, 15)]; if (p && vPass(ws, p, k, 2)) wsSend(p, {t: "cast", k, from: ws.cid, room: c.id, d});
}
// ---- VOICE SAFETY (Dec 24, the owner's "qil"; Y8 asked before it allows the microphone: can one player be muted, blocked, reported?). The sound goes phone to phone, but every call is set up through this server:
// what is not passed on is not heard. So a block works both ways, on every platform, and an old page cannot go round it.
//  - block: `u.vb` = the players whose voice I never want (at most VBLOCK_MAX); no voice signal passes between the two in any room (match, lobby, board room, 2v2, watching), a running call gets a "bye"
//  - report: kept for VREP_KEEP; it also blocks. VREP_N different players within VREP_MS, who really had a voice call with that player (VMET: an offer / answer went between them), switch his voice off for VBAN_MS (`u.vban`)
//  - muting one player is the page's own business (tools/y8_voice.py): nothing is sent. The page of the Y8 package has the window for all of it.
const VBLOCK_MAX = 300, VREP_N = 3, VREP_MS = 24 * 3600e3, VBAN_MS = +process.env.VBAN_MS || 24 * 3600e3, VREP_KEEP = 90 * 864e5, VMET_MS = 3 * 3600e3, VREP_WHY = new Set(["insult", "sexual", "hate", "personal", "other"]);
const VMET = new Map();   // "a b" -> when a last had a call in which b can be heard
const vBanned = u => !!u && +u.vban > Date.now();
const vBlocks = (a, b) => !!(a && Array.isArray(a.vb) && a.vb.includes(b));
function vMet(a, b) { const k = a + " " + b, now = Date.now(); VMET.delete(k); VMET.set(k, now); if (VMET.size > 4000) for (const [x, t] of VMET) { if (now - t < VMET_MS && VMET.size <= 20000) break; VMET.delete(x); } }
function vPass(ws, to, k, way = 0) {   // may this voice signal go from one socket to the other? (way: 0 both can talk · 1 only `ws` talks, `to` listens · 2 the other way round: a watcher never talks, so nobody has "met" him)
  if (!to || !to.uid || !ws.uid) return false;
  if (k === "bye") return true;
  const a = db.users[ws.uid], b = db.users[to.uid];
  if (vBanned(a)) { if (k !== "ice" && Date.now() - (ws.vbanAt || 0) > 60e3) { ws.vbanAt = Date.now(); wsSend(ws, {t: "vban", until: a.vban}); } return false; }
  if (vBanned(b) || vBlocks(a, to.uid) || vBlocks(b, ws.uid)) return false;
  if (k === "offer" || k === "answer") { if (way !== 1) vMet(ws.uid, to.uid); if (way !== 2) vMet(to.uid, ws.uid); }
  return true;
}
function vRooms(ws) {   // everybody whose voice this socket may hear now: uid -> {ws, vs (the opponent of a 1 vs 1 match) / seat (a player I watch), bye: the message that ends the call between us at the OTHER side, mine: at mine}
  const out = new Map(), add = (uid, w, x) => { if (uid && uid !== ws.uid && db.users[uid]) out.set(uid, {...(out.get(uid) || {byes: []}), ...x, w: w || null, byes: [...((out.get(uid) || {}).byes || []), ...(x.byes || [])]}); };
  const R = ws.room; if (R && !R.over && R.p[ws.seat] === ws) { const o = R.p[1 - ws.seat]; if (o) add(o.uid, o, {vs: 1, byes: [[o, {t: "rtc", k: "bye", d: null, from: ws.seat, room: R.id}], [ws, {t: "rtc", k: "bye", d: null, from: 1 - ws.seat, room: R.id}]]}); }
  const mesh = (w, t, x) => add(w.uid, w, {byes: [[w, {t, from: ws.uid, k: "bye", d: null, re: 0, ...x}], [ws, {t, from: w.uid, k: "bye", d: null, re: 0, ...x}]]});
  const L = ws.lobby && lobbies.get(ws.lobby); if (L && L.players.includes(ws)) for (const w of L.players) if (w !== ws) mesh(w, "lvoice");
  const T = ws.troom && trooms.get(ws.troom); if (T && T.seats.includes(ws)) for (let i = 0; i < 4; i++) if (tHere(T, i) && T.seats[i] && T.seats[i] !== ws) mesh(T.seats[i], "bvoice", {team: 1});
  const B = ws.broom && brooms.get(ws.broom); if (B && B.seats.includes(ws)) for (const i of bPresent(B)) if (B.seats[i] && B.seats[i] !== ws && !String(B.uids[i] || "").startsWith("bot:")) mesh(B.seats[i], "bvoice");
  const c = castWatch(ws); if (c) c.ps.forEach((w, i) => { if (w) add(w.uid, w, {seat: i, byes: ws.cast ? [[w, {t: "cast", k: "bye", from: ws.cid, room: c.id}], [ws, {t: "cast", k: "bye", from: i, room: c.id}]] : []}); });
  const me = castPlay(ws), subs = me && me.x.casts; if (subs) for (const [cid, w] of subs) if (w && w.uid && w.uid !== ws.uid) { const r = {w, byes: [[ws, {t: "cast", k: "bye", from: cid, room: me.id}], [w, {t: "cast", k: "bye", from: me.seat, room: me.id}]]}; const o = out.get(w.uid); if (o) o.byes.push(...r.byes); else out.set(w.uid, {...r, hid: 1}); }   // (hid: a listener; it does not talk, so it is not in the player's list)
  return out;
}
function vCut(ws, uid) {   // the calls between this socket and that player end now (uid: everybody's when it is not given)
  if (!ws || ws.readyState !== 1) return;
  for (const [id, x] of vRooms(ws)) if (!uid || id === uid) for (const [w, m] of x.byes) wsSend(w, m);
}
const vCard = (u, id) => { const x = db.users[id]; return {uid: id, name: x.name, avatar: x.avatar | 0, frame: x.frame | 0, country: x.country || "", b: vBlocks(u, id) ? 1 : 0}; };
function vSetBlock(u, id, on) {
  u.vb = (Array.isArray(u.vb) ? u.vb : []).filter(x => x !== id && db.users[x]); if (on) u.vb.push(id); if (u.vb.length > VBLOCK_MAX) u.vb.splice(0, u.vb.length - VBLOCK_MAX); if (!u.vb.length) delete u.vb;
  markDirty(); if (on) vCut(clients.get(u.id), id);
}
Object.assign(routes, {
  "GET /api/voice/room"(req, u) {   // the players whose voice I may hear now (the page of a 1 vs 1 match does not know the opponent's id), the ones I talked with in the last hours (a report after the match) and my block list
    const ws = clients.get(u.id), ps = [], recent = [], me = u.id + " ";
    if (ws && ws.readyState === 1) for (const [id, x] of vRooms(ws)) if (!x.hid) ps.push({...vCard(u, id), vs: x.vs, seat: x.seat});
    for (const [k, t] of VMET) if (k.startsWith(me) && Date.now() - t < VMET_MS) { const id = k.slice(me.length); if (db.users[id] && !vBlocks(u, id) && !ps.some(p => p.uid === id)) recent.push(vCard(u, id)); }
    return {ps, recent: recent.reverse().slice(0, 8), blocked: (u.vb || []).filter(id => db.users[id]).map(id => vCard(u, id)).reverse(), ban: vBanned(u) ? u.vban : 0};
  },
  async "POST /api/voice/block"(req, u) {   // {uid, on}
    const b = await jsonBody(req), id = String(b.uid || "").slice(0, 40);
    if (id === u.id || (b.on && !db.users[id])) return [404, {error: "none"}];
    if (!ubucket(u.id, "vblock", 20, 3000)) return [429, {error: "slow"}];
    vSetBlock(u, id, !!b.on); return {ok: true};
  },
  async "POST /api/voice/report"(req, u) {   // {uid, why}: kept for the owner's page, blocks the player for me; see VREP_N above
    const b = await jsonBody(req), id = String(b.uid || "").slice(0, 40), t = db.users[id], why = VREP_WHY.has(b.why) ? b.why : "other", now = Date.now();
    if (!t || id === u.id) return [404, {error: "none"}];
    if (!ubucket(u.id, "vrep", 6, 20e3)) return [429, {error: "slow"}];
    const rs = db.meta.vreports = (db.meta.vreports || []).filter(x => now - x.at < VREP_KEEP);
    const met = now - (VMET.get(u.id + " " + id) || 0) < VMET_MS ? 1 : 0;   // (only somebody who had a call with him counts: a stranger cannot switch a voice off)
    if (!rs.some(x => x.uid === id && x.by === u.id && now - x.at < VREP_MS && x.met >= met)) { rs.push({at: now, uid: id, name: t.name, why, by: u.id, met}); if (rs.length > 500) rs.shift(); }
    vSetBlock(u, id, true);
    const who = new Set(rs.filter(x => x.uid === id && x.met && now - x.at < VREP_MS && x.at > (+t.vban || 0)).map(x => x.by));   // (after a ban the count starts again)
    if (who.size >= VREP_N && !vBanned(t)) vBan(t, VBAN_MS, `${who.size} reports`);
    return {ok: true};
  },
  async "POST /api/voice/ban"(req) {   // the owner's page: {key, uid, mins}: mins 0 = the voice is allowed again
    const b = await jsonBody(req), k = req.headers["x-admin-key"] || b.key || "";
    if (!ADMIN_KEY || !safeEq(String(k), ADMIN_KEY)) return [403, {error: "forbidden"}];
    const t = db.users[String(b.uid || "")]; if (!t) return [404, {error: "none"}];
    const mins = int(b.mins, 60 * 24 * 365); if (mins) vBan(t, mins * 60e3, "the owner"); else { t.vban = Date.now(); markDirty(); }
    return {ok: true};
  },
});
function vBan(t, ms, why) {
  t.vban = Date.now() + ms; markDirty(); console.log(`voice: ${t.id} off for ${Math.round(ms / 60e3)} minutes (${why})`);
  const w = clients.get(t.id); if (w && w.readyState === 1) { vCut(w); w.vbanAt = Date.now(); wsSend(w, {t: "vban", until: t.vban}); }
}
const bMatchMsg = r => ({t: "bmatch", room: r.id, code: r.code, game: r.game, ack: 1, first: r.first, stake: r.stake | 0, to: r.to | 0, mode: r.mode || undefined, tl: r.tdl ? Math.max(0, r.tdl - Date.now()) : 0, tlm: r.stake && r.max === 2 ? BROOM_TURN : 0, seats: bPub(r).seats});
function bGiveBack(r) { if (!r.stake || !r.id) return; for (const uid of new Set([...r.uids, ...Object.keys(r.held || {})])) { const u = uid && db.users[uid]; if (u && u.tcHold && u.tcHold[r.id]) tcSettle(u, r.id, u.tcHold[r.id], "refund", r.game); } }   // (a match that is gone for any reason other than its result: nobody loses a coin)
function bClose(r) { if (r.state === "run") bSpecEnd(r, {t: "bend", room: r.id, winner: -1, why: "closed"}); for (const x of r.timers) clearTimeout(x); clearTimeout(r.tt); clearTimeout(r.stm); r.search = 0; if (r.mf) mfStop(r); ldStop(r); if (r.ld) clearTimeout(r.ld.clock); arcStop(r); if (r.state === "run") bGiveBack(r); brooms.delete(r.code); for (const w of r.seats) if (w && w.broom === r.code) w.broom = null; }
const bEnds = new Map();   // match id -> {m: its "bend", uids, at}: a phone that was cut off when its match was decided is told how it ended (bchk / bresume); before this its board simply stood still for ever
function bEndKeep(id, em, uids) { bEnds.set(id, {m: em, uids: uids.slice(), at: Date.now()}); while (bEnds.size > 500) bEnds.delete(bEnds.keys().next().value); }
function bEnd(r, winner, why, extra) {   // the match is over (a phone reported it, or a player left / timed out): the room is a waiting room again
  if (r.state !== "run") return;
  const id = r.id; clearTimeout(r.tt); r.tt = null; r.tdl = 0; arcStop(r); r.state = "open"; r.id = ""; r.rem = {}; r.hid = null; r.lastFirst = r.first; r.g = null; r.sg = null; r.drawBy = -1;
  const em = {t: "bend", room: id, winner, why: String(why || "").slice(0, 12), ...(extra || {})}; bToAll(r, em); bSpecEnd(r, em);
  bEndKeep(id, em, r.uids);
  bBroadcast(r);
}
function bSettle(r, winner, why) {   // a 1-on-1 match is decided (winner: a seat, -1 a draw): with a stake the coins move now, then the room is told
  if (r.state !== "run") return;
  try { gwBoard(r, winner, why); } catch (e) { console.error("game board:", e.message); }
  try { eloBoard(r, winner, r.arc ? why === "score" && !!r.arc.over : r.g ? !!r.g.over : false); } catch (e) { console.error("elo:", e.message); }
  if (!r.stake) return bEnd(r, winner, why);
  const S = r.stake, id = r.id, seats = [0, 1], held = seats.map(i => { const u = r.uids[i] && db.users[r.uids[i]]; return u && u.tcHold && u.tcHold[id] ? u : null; });
  const natural = why === "mate" || why === "stuck" || why === "score", played = r.arc ? r.arc.points() : r.moves.length;
  const void_ = winner >= 0 && played < (r.arc ? 2 : 4) && !natural;   // a match that ends by a resignation / leaving / the clock in its first moves (arcade: before the second goal / point) moves no coins (a stake cannot be handed over by resigning at once)
  const pay = {};
  for (const i of seats) {
    const u = held[i]; if (!u) { pay[i] = 0; continue; }
    if (winner < 0 || void_) { tcSettle(u, id, S, "draw", r.game); pay[i] = 0; }
    else if (i === winner) { const prize = tcPrize(2 * S); tcSettle(u, id, prize, "win", r.game); pay[i] = prize - S; }
    else { tcSettle(u, id, 0, "lose", r.game); pay[i] = -S; }
  }
  bEnd(r, winner, why, {stake: S, pay, void: void_ ? 1 : 0});
}
const BROOM_TURN = +process.env.BROOM_TURN_MS || 120e3;
function bTurnClock(r) {   // a stake match has a clock: the seat that does not move in time loses (a stalling loser cannot keep the coins locked)
  clearTimeout(r.tt); r.tt = null; r.tdl = 0; if (!r.stake || r.state !== "run" || r.max !== 2 || ARC.ARC_GAMES.has(r.game)) return;
  const tok = r.id, seat = r.turn; r.tdl = Date.now() + BROOM_TURN;   // (a friendly match has no clock: see "bclaim")
  r.tt = setTimeout(() => { if (r.id === tok && r.state === "run" && r.turn === seat && brooms.get(r.code) === r) bSettle(r, 1 - seat, "time"); }, BROOM_TURN);
}
function bDrop(r, i, why) {   // the seat is given up
  const w = r.seats[i]; clearTimeout(r.timers[i]); r.timers[i] = null; if (w && w.broom === r.code) w.broom = null;
  const was = r.state === "run";
  if (r.game === "mafia" && was && r.mf) { r.seats[i] = null; r.away[i] = 0; return mfToBot(r, i); }   // (a bot plays the seat from now on)
  if (r.game === "ludo" && was && r.ld) { r.seats[i] = null; r.away[i] = 0; return ldLeave(r, i, why); }   // (friendly: a bot plays the seat on; stake: the seat is out)
  const stakeLeft = was && r.max === 2 && r.stake && bPresent(r).length === 2;   // (a stake match: the one who stays gets the pool, settled before the seat is emptied)
  if (stakeLeft) { r.seats[i] = null; bSettle(r, 1 - i, why === "away" ? "away" : "left"); }
  else if (was && r.max === 2 && r.uids[1 - i]) { try { eloBoard(r, 1 - i, false); } catch (e) { console.error("elo:", e.message); } }   // (Elo: leaving a match without a stake loses it, after the first moves)   // (the leaver's socket is let go first: the result and the room are told to the one who stays, not to a phone that has already left - its wallet is pushed on its own)
  r.seats[i] = null; r.uids[i] = null; r.prof[i] = null; r.away[i] = 0;
  if (!bPresent(r).length) return bClose(r);
  if (r.host === i) r.host = bPresent(r)[0];
  if (stakeLeft) bBroadcast(r); else if (was && r.max === 2) bEnd(r, bPresent(r)[0], "left"); else bBroadcast(r);
}
function boardDrop(ws) {
  const r = ws.broom && brooms.get(ws.broom); if (!r) return;
  const i = r.seats.indexOf(ws); ws.broom = null; if (i < 0 || !bHere(r, i) || r.away[i]) return;
  r.away[i] = Date.now(); bBroadcast(r);
  clearTimeout(r.timers[i]); r.timers[i] = setTimeout(() => { r.timers[i] = null; if (r.away[i] && brooms.get(r.code) === r) bDrop(r, i, "away"); }, r.state === "run" ? BROOM_GRACE : BROOM_OPEN_GRACE);
}
function bAttach(r, i, ws) { const old = r.seats[i]; if (old && old !== ws && old.broom === r.code) old.broom = null; r.seats[i] = ws; ws.broom = r.code; clearTimeout(r.timers[i]); r.timers[i] = null; r.away[i] = 0; if (r.hid) r.hid[i] = 0; }
const bStateMsg = (r, i) => r.game === "mafia" ? mfViewMsg(r, i) : r.ld ? ldMsg(r) : r.arc ? arcFull(r) : {t: "bsync", room: r.id, moves: r.moves};   // the running match as seat i sees it
// ---- A MATCH MUST NOT STAND STILL (the owner, Dec 21: "when it is the other's turn it sometimes freezes, or his move comes only after mine"). What went wrong and what is done now:
// (1) a move sent into a dead connection was lost and nobody knew: every move has its number (`n`) and is answered (`bmok`), the phone sends it again until it is; (2) a phone with a slow network opened TWO connections, the server
// closed the first one ("replaced") and the second had no seat: whatever it sent was ignored - the new connection now takes over everything the old one had (seatTakeOver), and a board message from a connection without a seat
// takes the player's seat first; (3) a match decided while a phone was cut off left its board standing: the phone asks every few seconds (`bchk`: "I have n moves of match X") and gets the missing moves, or the result, or "gone".
function bSeatOf(uid, run) { for (const r of brooms.values()) if ((!run || r.state === "run") && r.uids.includes(uid)) return r; return null; }
function bSitDown(r, i, ws) { bUnspec(ws); bAttach(r, i, ws); if (r.search) setTimeout(() => bMatchUp(r), 0); }
function bOnlyRoom(ws, keep) { for (const o of [...brooms.values()]) if (o !== keep) { const i = o.uids.indexOf(ws.uid); if (i >= 0) bDrop(o, i, "left"); } }   // (a player who takes a seat in one room gives up the seats he still has in others: a friend is not left waiting for him there)
function bCheck(ws, m) {   // the phone's question in a running match, every few seconds: is it still on, do I have every move?
  if (!bucket(ws, "bchk", 8, 1200)) return;
  const id = String(m.room || "").slice(0, 40); if (!id) return;
  let r = null; for (const x of brooms.values()) if (x.id === id && x.state === "run") { r = x; break; }
  const i = r ? r.uids.indexOf(ws.uid) : -1;
  if (i < 0) { const e = bEnds.get(id); return wsSend(ws, e && e.uids.includes(ws.uid) ? {...e.m, late: 1} : {t: "bgone", room: id}); }
  if (r.seats[i] !== ws || r.away[i]) { bSitDown(r, i, ws); wsSend(ws, bStateMsg(r, i)); return bBroadcast(r); }   // (this connection had no seat: now it has)
  if (Number.isInteger(m.n) && (r.game === "shashka" || r.game === "magic") && m.n !== r.moves.length) return wsSend(ws, bStateMsg(r, i));
  wsSend(ws, {t: "bok", room: id, n: r.moves.length});
}
function bHoldStakes(r, id, need) {   // every human in the room puts `need(i)` coins on hold; -1 when all could, else the seat that could not (nothing stays held then)
  const done = [];
  for (const i of [...r.uids.keys()].filter(j => r.uids[j] && !String(r.uids[j]).startsWith("bot:"))) {
    const u = db.users[r.uids[i]], n = need(i);
    if (!u || !tcHold(u, id, n)) { for (const d of done) tcSettle(db.users[r.uids[d]], id, need(d), "refund", r.game); return i; }
    done.push(i); (r.held = r.held || {})[r.uids[i]] = n;
  }
  return -1;
}
// ---- the arcade game (air hockey) in a room: the server plays the match (server/arcade.js), the phones send their finger (`ainp`) and draw the state (`ast`)
function arcStart(r) { arcStop(r); r.arc = ARC.create(r.game, r.first, r.to || ARC.ARC_DEF[r.game]); arcRooms.add(r); }
function arcStop(r) { if (r.arc) { r.arc = null; } arcRooms.delete(r); }
function arcSend(r, snap) { const m = {t: "ast", room: r.id, ...snap}; for (let i = 0; i < r.max; i++) if (bLive(r, i)) wsSend(r.seats[i], m); bSpecTo(r, m); }
const arcFull = r => ({t: "ast", room: r.id, ...ARC.full(r.arc)});
function arcTick() {
  const now = Date.now();
  for (const r of [...arcRooms]) {
    const a = r.arc; if (!a || r.state !== "run" || brooms.get(r.code) !== r) { arcRooms.delete(r); continue; }
    if (r.away.some(x => x)) { a.last = now; a.paused = true; continue; }   // (a seat is away: the match waits for it, it is not played in its absence)
    a.paused = false; ARC.advance(a, now, snap => arcSend(r, snap));
    if (a.over) bSettle(r, a.over.winner, "score");
  }
}
setInterval(arcTick, 16).unref();
function bStartMatch(r) {
  const id = crypto.randomUUID();
  if (r.stake) {
    const bad = bHoldStakes(r, id, () => r.stake);
    if (bad >= 0) { r.rem = {}; bToAll(r, {t: "berr", why: "coins", seat: bad, need: r.stake}); return false; }
    if (!ARC.ARC_GAMES.has(r.game)) { r.g = r.game === "magic" ? BR_RULES.mcNew() : BR_RULES.shNew(); r.drawBy = -1; }
  }
  r.sg = null; r.sgBad = false;
  if (!r.stake && r.max === 2 && BR_RULES.ok && (r.game === "shashka" || r.game === "magic")) { try { r.sg = r.game === "magic" ? BR_RULES.mcNew() : BR_RULES.shNew(); } catch (e) { r.sg = null; } }
  r.state = "run"; r.id = id; r.moves = []; r.rem = {}; r.at = Date.now(); bStopSearch(r);
  r.first = r.lastFirst === undefined ? crypto.randomInt(r.max) : (r.lastFirst + 1) % r.max;   // (the colours swap in a rematch)
  r.turn = r.first; r.mvAt = Date.now(); bTurnClock(r);
  if (ARC.ARC_GAMES.has(r.game)) arcStart(r);
  const m = bMatchMsg(r); for (let i = 0; i < r.max; i++) if (bLive(r, i)) wsSend(r.seats[i], m);
  bBroadcast(r); return true;
}
// ---- MAFIA in a board game room (server/mafia.js has the rules; the roles never leave the server except to the seat they belong to)
// The room has up to 8 seats; a match takes the people in it (the host starts), tops them up with bots to 5, and plays the phases on timers. `mview` is the seat's own view (role, partners, findings, the dead...).
const MF_NAMES = ["Ali", "Madina", "Jasur", "Dilnoza", "Bobur", "Kamola", "Sardor", "Nigora", "Rustam", "Zarina", "Aziz", "Malika", "Temur", "Laylo", "Farrux", "Sevara"];
const mfHumans = r => [...r.uids.keys()].filter(i => r.uids[i] && !(r.mf && r.mf.g.bot[i]));
function mfBotProfile(i) { return {name: MF_NAMES[crypto.randomInt(MF_NAMES.length)], avatar: crypto.randomInt(12), frame: 0, country: "", level: 3 + crypto.randomInt(30), cue: "start", tbl: "", tblNo: 0, code: "", club: "", cb: null}; }
function mfViewMsg(r, i) { return {t: "mview", room: r.id, v: MAFIA.view(r.mf.g, i, Date.now()), now: Date.now(), stake: r.stake | 0, st: r.mf.st ? r.mf.st[i] | 0 : 0, pay: r.mf.pay || null}; }   // (now: the server's clock, so a phone can count the phase down on its own)
function mfSendAll(r) { for (let i = 0; i < r.max; i++) if (bLive(r, i)) wsSend(r.seats[i], mfViewMsg(r, i)); if (r.bspecs && r.bspecs.size) bSpecTo(r, mfViewMsg(r, -1)); }   // (a watcher: the public view, no role)
function mfStop(r) { if (!r.mf) return; clearTimeout(r.mf.timer); for (const x of r.mf.bots) clearTimeout(x); r.mf.bots = []; }
const MF_STAKE_MIN = 5;   // a stake match of Mafia has no bots: 5 to 8 real players
function mfStart(r) {
  const hs = [...r.uids.keys()].filter(i => r.uids[i]); if (!hs.length) return;
  if (r.stake) {   // (every player must be able to pay the 3 stakes of a mafioso: the roles are not dealt yet)
    if (hs.length < MF_STAKE_MIN) return bToAll(r, {t: "berr", why: "min", need: MF_STAKE_MIN});
    const poor = hs.find(i => !db.users[r.uids[i]] || tcOf(db.users[r.uids[i]]) < 3 * r.stake);
    if (poor !== undefined) return bToAll(r, {t: "berr", why: "coins", seat: poor, need: 3 * r.stake});
  }
  const n = Math.max(r.stake ? 0 : 5, hs.length), host = r.uids[r.host];
  const seats = [], uids = [], prof = [], away = [], timers = [];
  for (const i of hs) { seats.push(r.seats[i]); uids.push(r.uids[i]); prof.push(r.prof[i]); away.push(r.away[i]); timers.push(r.timers[i]); }   // (the people first, in the order they sat)
  const bots = []; for (let i = hs.length; i < n; i++) { seats.push(null); uids.push("bot:" + i); prof.push(mfBotProfile(i)); away.push(0); timers.push(null); bots.push(i); }
  while (seats.length < r.max) { seats.push(null); uids.push(null); prof.push(null); away.push(0); timers.push(null); }
  r.seats = seats; r.uids = uids; r.prof = prof; r.away = away; r.timers = timers; r.host = uids.indexOf(host);
  const sc = k => Math.max(40, Math.round(MAFIA.TIMES[k] * MF_SCALE)), mn = k => Math.max(20, Math.round(MAFIA.MIN[k] * MF_SCALE));
  const g = MAFIA.create(n, Array.from({length: n}, (_, i) => bots.includes(i)), {times: {reveal: sc("reveal"), night: sc("night"), day: sc("day"), vote: sc("vote")}, min: {night: mn("night"), day: mn("day"), vote: mn("vote")}});
  bStopSearch(r); r.mf = {g, timer: null, bots: [], planned: "", hum: Array.from({length: hs.length}, (_, i) => ({i, uid: r.uids[i]})), gone: new Set()}; r.state = "run"; r.id = crypto.randomUUID(); r.at = Date.now();
  if (r.stake) {   // the roles are dealt: a mafioso puts in 3 stakes, anybody else one; the pool is shared by the winning team at the end
    r.mf.st = []; r.mf.left = new Set(); r.mf.pay = null; r.mf.settled = false;
    for (let i = 0; i < n; i++) r.mf.st[i] = g.role[i] === "mafia" ? 3 * r.stake : r.stake;
    r.mf.part = Array.from({length: hs.length}, (_, i) => ({i, uid: r.uids[i]}));   // (the people are seats 0.. now)
    const bad = bHoldStakes(r, r.id, i => r.mf.st[i]);
    if (bad >= 0) { r.mf = null; r.state = "open"; r.id = ""; return bToAll(r, {t: "berr", why: "coins", seat: bad, need: 3 * r.stake}); }
  }
  MAFIA.start(g, Date.now()); r.max = Math.max(r.max, 8);
  const m = bMatchMsg(r); for (let i = 0; i < r.max; i++) if (bLive(r, i)) wsSend(r.seats[i], m);
  bBroadcast(r); mfPush(r);
}
function mfPlan(r) {   // the bots decide: each at its own moment of the night / the vote
  const g = r.mf.g, key = g.phase + ":" + g.day; if (r.mf.planned === key) return; r.mf.planned = key;
  for (const x of r.mf.bots) clearTimeout(x); r.mf.bots = [];
  if (g.phase !== "night" && g.phase !== "vote") return;
  const span = Math.max(60, (g.until - Date.now()) * 0.7), tok = r.id;
  for (let i = 0; i < g.n; i++) if (g.bot[i] && g.alive[i]) r.mf.bots.push(setTimeout(() => {
    if (r.id !== tok || !r.mf || r.mf.g !== g || g.over) return; const a = MAFIA.bot(g, i); if (a && MAFIA.act(g, i, a, Date.now())) mfPush(r);
  }, 40 + Math.floor(Math.random() * span)));
}
function mfSettle(r) {   // the game is over: the winning team (the players who stayed) shares 90% of the pool; nobody on the winning side stayed: those who stayed get their stake back
  const mf = r.mf; if (!mf || !r.stake || mf.settled) return; mf.settled = true;
  const g = mf.g, win = g.over.winner, id = r.id, pay = {}, pool = mf.part.reduce((a, x) => a + (mf.st[x.i] | 0), 0);
  const winners = mf.part.filter(x => !mf.left.has(x.uid) && ((g.role[x.i] === "mafia") === (win === "mafia"))), stayed = mf.part.filter(x => !mf.left.has(x.uid));
  for (const x of mf.part) {
    const u = db.users[x.uid], st = mf.st[x.i] | 0; let got = 0;
    if (winners.length) { if (winners.includes(x)) got = Math.floor(tcPrize(pool) / winners.length); }
    else if (stayed.includes(x)) got = st;
    if (u) tcSettle(u, id, got, got > st ? "win" : got === st ? "refund" : "lose", "mafia");
    pay[x.i] = got - st;
  }
  mf.pay = pay;
}
function mfPush(r) {   // something changed: everybody gets its view, the next timer is set, the bots plan
  const g = r.mf.g; if (g.over) { mfSettle(r); try { mfCount(r); } catch (e) { console.error("mafia board:", e.message); } try { eloMafia(r); } catch (e) { console.error("elo:", e.message); } } mfSendAll(r);
  clearTimeout(r.mf.timer); if (g.over) { r.mf.timer = setTimeout(() => mfEnd(r), 400); return; }
  r.mf.timer = setTimeout(() => { MAFIA.tick(g, Date.now()); mfPush(r); }, Math.max(20, g.until - Date.now()) + 5);
  mfPlan(r);
}
function mfEnd(r) {   // the match is over (the last view with every role has been sent): the room is a waiting room again, without the bots
  if (!r.mf || r.state !== "run") return; mfStop(r); const g = r.mf.g; r.mf = null;
  bSpecEnd(r, {t: "bend", room: r.id, winner: -1, why: "over", team: g.over ? String(g.over.winner || "") : ""});
  for (let i = 0; i < r.max; i++) if (r.uids[i] && g.bot[i] && String(r.uids[i]).startsWith("bot:")) { r.uids[i] = null; r.prof[i] = null; r.seats[i] = null; r.away[i] = 0; }
  r.state = "open"; r.id = ""; r.at = Date.now(); bBroadcast(r);
}
function mfToBot(r, i) {   // a human gave up his seat in a running match: a bot plays it (the match goes on); with no human left the room is closed
  const g = r.mf.g; if (r.mf.left && r.uids[i]) r.mf.left.add(r.uids[i]); if (r.mf.gone && r.uids[i]) r.mf.gone.add(r.uids[i]); r.uids[i] = "bot:" + i; r.prof[i] = mfBotProfile(i); g.bot[i] = true; if (g.phase === "day" && g.alive[i]) g.ready[i] = true;
  if (!mfHumans(r).length) return bClose(r);
  if (r.host === i) r.host = mfHumans(r)[0];
  r.mf.planned = ""; bBroadcast(r); mfPush(r);
}
function mfAct(r, seat, m) {
  if (!r.mf || r.mf.g.over || !bucket(r.seats[seat], "mact", 12, 3000)) return;
  const to = m.to === undefined || m.to === null ? -1 : m.to | 0;
  if (MAFIA.act(r.mf.g, seat, {k: String(m.k || ""), to}, Date.now())) mfPush(r);
}
// ---- LUDO in a board game room (the owner, Dec 10: Ludo in place of the table tennis, 2 or 4 players, an online search like the other games, entry / win coins). The rules are the block LD_CORE of index.html
// (cut into server/boardcores.js): the SERVER throws the dice (crypto) and plays every move on its own copy; a phone only asks (`lact`: roll / move a token) and draws the state it is sent (`lview`, after every step).
// A room has 2 or 4 seats (the host chooses, and the mode: classic / quick / kill / hunt / wall / blitz; blitz: the server keeps the match's clock, LD_BLITZ s, and ends it by the points, ldTimeUp). Start with free seats: other players are looked for (searching rooms of the same seats, mode and stake become one, the earliest keeps
// its code); full, the match starts at once; a friendly room that is not full after LD_GATHER is topped up with bots (Start again / "now": at once). A stake room never has bots: it starts with the real players it has (2+).
// A turn has LD_TURN: the seat that lets it run out is played for (the bot's move); three in a row and a friendly seat is played by a bot until its player acts again, a stake seat is out (its stake stays in the pool).
// Leaving: a friendly seat is taken by a bot, a stake seat is out. The winner of a stake match gets 90% of the pool (every player's entry); a match that ends by leaving in its first moves moves no coins.
const LD_SCALE = +process.env.LUDO_SCALE || 1;
const LD_TURN = Math.max(300, Math.round(15e3 * LD_SCALE)), LD_GATHER = Math.max(300, Math.round(20e3 * LD_SCALE)), LD_STEP = Math.max(20, Math.round(1e3 * LD_SCALE));
const LD_MODES = ["classic", "quick", "kill", "hunt", "wall", "blitz"], LD_WINS = ["home", "hunt", "points"], LD_CC = ["UZ", "KZ", "TR", "IN", "PK", "ID", "BR", "EG", "RU", "AZ", "TJ", "KG", "BD", "NG", "SA", "MA"];
const ldOk = () => !!(BR_RULES.ok && BR_RULES.ldNew);
const ldIsBot = uid => String(uid || "").startsWith("bot:");
const ldHumans = r => [...r.uids.keys()].filter(i => r.uids[i] && !ldIsBot(r.uids[i]));
function ldBotProfile() { return {...mfBotProfile(0), country: LD_CC[crypto.randomInt(LD_CC.length)]}; }
function ldAnim(ev) {   // how long the phones show these events (the next timer waits for it): the dice, every step of a token, a capture, a token home
  let ms = 0;
  for (const e of ev || []) ms += e.k === "roll" ? 620 : e.k === "move" ? (e.path.length * 160 + (e.from < 0 ? 120 : 0)) : e.k === "cut" ? 560 : e.k === "home" ? 220 : e.k === "six3" ? 720 : e.k === "none" ? 680 : 0;
  return Math.round(ms * Math.min(1, LD_SCALE * 4));
}
const ldMsg = r => { const L = r.ld; return {t: "lview", room: r.id, seq: L.seq, g: L.g, now: Date.now(), until: L.until, tl: LD_TURN, bot: L.bot, stake: r.stake | 0, pay: L.pay || null, part: L.part.length, end: L.end || 0}; };
function ldSend(r) { const m = ldMsg(r); for (let i = 0; i < r.max; i++) if (bLive(r, i)) wsSend(r.seats[i], m); bSpecTo(r, m); }
function ldStop(r) { if (r.ld) { clearTimeout(r.ld.timer); r.ld.timer = null; } }
const ldBlitzMs = () => Math.max(1000, Math.round((BR_RULES.LD_BLITZ || 300) * 1e3 * LD_SCALE));
function ldClock(r, L) {   // the blitz clock ran out: the most points win (the match ends at once, even in the middle of a turn)
  if (r.ld !== L || r.state !== "run" || brooms.get(r.code) !== r || L.g.over) return;
  if (BR_RULES.ldTimeUp(L.g)) ldPush(r);
}
function ldStart(r) {
  if (r.state !== "open" || !ldOk()) return;
  const hs = ldHumans(r); if (!hs.length) return;
  if (r.stake) {   // (real players only: at least 2, each able to pay the entry)
    if (hs.length < 2) return bToAll(r, {t: "berr", why: "min", need: 2});
    const poor = hs.find(i => !bCanPay(r, r.uids[i])); if (poor !== undefined) return bToAll(r, {t: "berr", why: "coins", seat: poor, need: r.stake});
  }
  const n = r.stake ? hs.length : r.max, host = r.uids[r.host], seats = [], uids = [], prof = [], away = [], timers = [];
  for (const i of hs) { clearTimeout(r.timers[i]); seats.push(r.seats[i]); uids.push(r.uids[i]); prof.push(r.prof[i]); away.push(r.away[i]); timers.push(null); }   // (the people first, in the order they sat; an away timer is set again below for the new seat)
  for (const i of r.uids.keys()) if (r.uids[i] && !hs.includes(i)) { clearTimeout(r.timers[i]); if (r.seats[i] && r.seats[i].broom === r.code) r.seats[i].broom = null; }   // (a seat that is not in the match - an old bot - is let go)
  for (let i = hs.length; i < n; i++) { seats.push(null); uids.push("bot:" + i); prof.push(ldBotProfile()); away.push(0); timers.push(null); }
  while (seats.length < r.max) { seats.push(null); uids.push(null); prof.push(null); away.push(0); timers.push(null); }
  r.seats = seats; r.uids = uids; r.prof = prof; r.away = away; r.timers = timers; r.host = Math.max(0, uids.indexOf(host));
  for (let i = 0; i < hs.length; i++) if (r.away[i]) { const k = i; r.timers[k] = setTimeout(() => { r.timers[k] = null; if (r.away[k] && brooms.get(r.code) === r) bDrop(r, k, "away"); }, BROOM_GRACE); }
  const g = BR_RULES.ldNew(n === 2 ? [0, 2] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3], r.mode); g.turn = crypto.randomInt(n);
  bStopSearch(r); r.state = "run"; r.id = crypto.randomUUID(); r.at = Date.now(); r.moves = []; r.rem = {};
  r.ld = {g, seq: 0, timer: null, until: 0, miss: Array(n).fill(0), bot: uids.slice(0, n).map(ldIsBot), lv: uids.slice(0, n).map(() => ["mid", "mid", "hard", "easy"][crypto.randomInt(4)]), part: hs.map((_, i) => ({i, uid: uids[i]})), left: new Set(), pay: null, settled: false, counted: false, void: false};
  if (r.stake) {
    const bad = bHoldStakes(r, r.id, () => r.stake);
    if (bad >= 0) { r.ld = null; r.state = "open"; r.id = ""; bBroadcast(r); return bToAll(r, {t: "berr", why: "coins", seat: bad, need: r.stake}); }
  }
  if (g.mode === "blitz") { const L = r.ld; L.end = Date.now() + 900 + ldBlitzMs(); L.clock = setTimeout(() => ldClock(r, L), L.end - Date.now()); }
  const m = bMatchMsg(r); for (let i = 0; i < r.max; i++) if (bLive(r, i)) wsSend(r.seats[i], m);
  bBroadcast(r); g.ev = []; ldPush(r, 900);
}
function ldPush(r, wait) {   // something changed (or the match began): everybody gets the state, then the next step is planned (a bot's, a single possible move, the clock of a person)
  const L = r.ld; if (!L) return; const g = L.g, tok = r.id; L.seq++; ldStop(r);
  const anim = (wait | 0) + ldAnim(g.ev), seq = L.seq, later = (ms, fn) => { L.timer = setTimeout(() => { if (r.ld === L && r.id === tok && L.seq === seq && r.state === "run" && brooms.get(r.code) === r) fn(); }, ms); };
  if (g.over) { ldSettle(r); try { ldCount(r); } catch (e) { console.error("ludo board:", e.message); } try { eloLudo(r); } catch (e) { console.error("elo:", e.message); } L.until = 0; ldSend(r); return later(anim + 700, () => ldEnd(r)); }
  const s = g.turn;
  if (L.bot[s]) { L.until = 0; ldSend(r); return later(anim + Math.round((400 + crypto.randomInt(450)) * Math.min(1, LD_SCALE * 4)), () => ldPlayFor(r, s)); }
  if (g.phase === "move") { const ch = BR_RULES.ldChoices(g); if (ch.length === 1) { L.until = 0; ldSend(r); return later(anim + Math.round(380 * Math.min(1, LD_SCALE * 4)), () => { if (BR_RULES.ldMove(g, ch[0])) ldPush(r); }); } }
  L.until = Date.now() + anim + LD_TURN; ldSend(r);
  later(anim + LD_TURN, () => ldTimeout(r, s));
}
function ldPlayFor(r, s) {   // a bot (or the clock) plays seat s: the dice, or the bot's choice of token
  const L = r.ld, g = L.g; if (g.over || g.turn !== s) return;
  if (g.phase === "roll") BR_RULES.ldRoll(g, crypto.randomInt(1, 7));
  else { let t = BR_RULES.ldBot(g, L.lv[s] || "mid"); if (!(t >= 0) || !BR_RULES.ldMove(g, t)) { t = BR_RULES.ldLegal(g)[0]; if (t === undefined || !BR_RULES.ldMove(g, t)) { g.dice = 0; g.phase = "roll"; } } }
  ldPush(r);
}
function ldTimeout(r, s) {   // a person let the turn run out: it is played for him; the third time in a row a friendly seat is handed to a bot (until he acts again), a stake seat is out
  const L = r.ld; if (!L || L.g.over || L.g.turn !== s) return;
  L.miss[s] = (L.miss[s] | 0) + 1;
  if (L.miss[s] >= 3) { if (r.stake) return ldOutSeat(r, s, "time"); L.bot[s] = true; }
  ldPlayFor(r, s);
}
function ldOutSeat(r, s, why) { const L = r.ld; if (!L || L.g.over || L.g.out[s]) return; if (r.uids[s] && !ldIsBot(r.uids[s])) L.left.add(r.uids[s]); BR_RULES.ldOut(L.g, s, why); ldPush(r); }
function ldLeave(r, i, why) {   // a person gave up his seat in a running match (bDrop): friendly - a bot plays it on; stake - the seat is out (its stake stays in the pool)
  const L = r.ld, uid = r.uids[i]; if (uid && !ldIsBot(uid)) L.left.add(uid);
  r.uids[i] = "bot:" + i;   // (the seat keeps its place in the list: the seats of the match are the seats of the room)
  if (r.stake) { if (!L.g.out[i] && !L.g.over) BR_RULES.ldOut(L.g, i, why === "away" ? "away" : "left"); else L.g.ev = []; }
  else { r.prof[i] = ldBotProfile(); L.bot[i] = true; L.g.ev = []; }
  if (!ldHumans(r).length) return bClose(r);
  if (r.host === i) r.host = ldHumans(r)[0];
  bBroadcast(r); ldPush(r);
}
function ldAct(r, seat, m) {   // a person's tap: the dice, or a token
  const L = r.ld; if (!L || L.g.over || !bucket(r.seats[seat], "lact", 20, 250)) return;
  const g = L.g; if (g.turn !== seat || g.out[seat] || ldIsBot(r.uids[seat])) return;
  const k = String(m.k || "");
  if (k === "roll") { if (g.phase !== "roll" || !BR_RULES.ldRoll(g, crypto.randomInt(1, 7))) return; }
  else if (k === "move") { if (g.phase !== "move" || !BR_RULES.ldMove(g, Number.isInteger(m.i) ? m.i : -1)) return; }   // (i: the token; the field t is the message's kind)
  else return;
  L.miss[seat] = 0; L.bot[seat] = false;   // (a seat that a bot was playing after three missed turns is his again)
  ldPush(r);
}
function ldSettle(r) {   // the match is over: the winner gets 90% of the pool; ended by leaving in its first moves: every entry comes back
  const L = r.ld; if (!L || !r.stake || L.settled) return; L.settled = true;
  const g = L.g, w = g.over.winner, S = r.stake, id = r.id, pool = S * L.part.length, void_ = !LD_WINS.includes(g.over.why) && g.no < 8, pay = {};   // (won by the play - home, a capture in the hunt, the blitz points - is never void)
  for (const x of L.part) {
    const u = db.users[x.uid], got = void_ ? S : x.i === w ? tcPrize(pool) : 0;
    if (u) tcSettle(u, id, got, void_ ? "draw" : got > 0 ? "win" : "lose", "ludo");
    pay[x.i] = got - S;
  }
  L.pay = pay; L.void = void_;
}
function ldCount(r) {   // the weekly board: a win by the play (the tokens home, the hunt's capture, the blitz points), against at least one other real player who was there at the start (not by the others leaving)
  const L = r.ld; if (!L || L.counted || !L.g.over) return; L.counted = true;
  const g = L.g, x = L.part.find(p => p.i === g.over.winner);
  if (!x || !LD_WINS.includes(g.over.why) || L.part.length < 2 || L.left.has(x.uid) || g.no < GW_MIN_MOVES) return;
  const others = L.part.filter(p => p !== x).map(p => p.uid);
  gwCount(db.users[x.uid], "ludo", others.length === 1 ? others[0] : "");
}
function ldEnd(r) {   // the last state has been shown: the result, and the room is a waiting room again (without the bots, without the seats of the players who left)
  const L = r.ld; if (!L || r.state !== "run") return; ldStop(r); clearTimeout(L.clock);
  const g = L.g, id = r.id; r.ld = null;
  for (let i = 0; i < r.max; i++) if (r.uids[i] && ldIsBot(r.uids[i])) { r.uids[i] = null; r.prof[i] = null; r.seats[i] = null; r.away[i] = 0; }
  r.state = "open"; r.id = ""; r.at = Date.now();
  const em = {t: "bend", room: id, winner: g.over.winner, why: String(g.over.why || "").slice(0, 12), ...(L.pay ? {stake: r.stake, pay: L.pay, void: L.void ? 1 : 0} : {})}; bToAll(r, em); bSpecEnd(r, em); bEndKeep(id, em, r.uids);
  if (!bPresent(r).length) return bClose(r);
  if (!bHere(r, r.host)) r.host = bPresent(r)[0];
  bBroadcast(r);
}
function ldMatchUp(r) {   // the searching Ludo rooms of the same seats, mode and stake become one (the earliest); full: it starts
  const all = [...brooms.values()].filter(o => o.game === "ludo" && o.search && o.state === "open" && o.max === r.max && o.mode === r.mode && (o.stake | 0) === (r.stake | 0)).sort((a, b) => a.search - b.search);
  const A = all[0] || r;
  for (const B of all.slice(1)) {
    const ps = bPresent(B).filter(i => bLive(B, i) && !A.uids.includes(B.uids[i]) && bCanPay(A, B.uids[i])); if (!ps.length || bPresent(A).length + ps.length > A.max) continue;
    for (const i of ps) bMoveSeat(B, i, A);
  }
  if (all.length > 1) bBroadcast(A);
  const live = bPresent(A).filter(i => bLive(A, i)).length;
  if (live >= A.max || (A.stake && live >= 2 && Date.now() - A.search >= LD_GATHER)) ldStart(A);
}
// ---- "Start" with nobody else in the room: a RANDOM OPPONENT is looked for (the owner, Dec 10: "like the 1v1 game: pressing Start looks for an opponent; when another player presses Start too, the two play each other").
// A room that searches (r.search = when it began) is matched with another searching room of the same game and the same stake (one with the same match length first): the later searcher moves into the earlier
// one's room (its code stays) and the match starts at once. A friend can still join by the code meanwhile (that ends the search: the host starts as usual). Mafia: rooms whose host pressed Start alone
// gather into one for MF_GATHER (the earliest room keeps its code); 5 people start it at once, at the end of the time the bots fill the rest (a stake room, which needs 5 real players, searches on until it has them).
const MF_GATHER = Math.max(300, Math.round(15e3 * MF_SCALE));
function bStopSearch(r) { r.search = 0; clearTimeout(r.stm); r.stm = null; }
function bCanPay(r, uid) { const u = uid && db.users[uid]; return !r.stake || (!!u && tcOf(u) >= (r.game === "mafia" ? 3 * r.stake : r.stake)); }
function bMoveSeat(B, i, A) {   // the player of seat i of room B moves into a free seat of room A (B closes when it is empty)
  const j = A.uids.findIndex(x => !x), ws = B.seats[i]; if (j < 0 || !ws || (A.kicked && A.kicked.has(B.uids[i])) || (B.kicked && A.uids.some(x => B.kicked.has(x)))) return false;   // (a player the host has removed does not come back through the search)
  const uid = B.uids[i], prof = B.prof[i]; clearTimeout(B.timers[i]); B.timers[i] = null; B.seats[i] = null; B.uids[i] = null; B.prof[i] = null; B.away[i] = 0;
  A.uids[j] = uid; A.prof[j] = prof; bAttach(A, j, ws);
  if (!bPresent(B).length) bClose(B); else { if (B.host === i) B.host = bPresent(B)[0]; bBroadcast(B); }
  return true;
}
function bSearch(r) {
  if (r.state !== "open") return;
  if (!r.search) r.search = Date.now();
  if (r.game === "mafia" && !r.stake && !r.stm) { const t0 = r.search; r.stm = setTimeout(() => { r.stm = null; if (brooms.get(r.code) === r && r.state === "open" && r.search === t0) mfStart(r); }, MF_GATHER); }
  if (r.game === "ludo" && !r.stm) { const t0 = r.search; r.stm = setTimeout(() => { r.stm = null; if (brooms.get(r.code) !== r || r.state !== "open" || r.search !== t0) return; if (!r.stake) return ldStart(r); bMatchUp(r); }, LD_GATHER); }   // (friendly: the bots fill the free seats; a stake room starts with 2+ real players, or searches on)
  bBroadcast(r); bMatchUp(r);
}
function bMatchUp(r) {
  if (!r.search || r.state !== "open" || brooms.get(r.code) !== r) return;
  const mine = bPresent(r);
  if (r.game === "ludo") return ldMatchUp(r);
  if (r.game === "mafia") {   // every searching mafia room of this stake becomes one: the earliest
    const all = [...brooms.values()].filter(o => o.game === "mafia" && o.search && o.state === "open" && (o.stake | 0) === (r.stake | 0)).sort((a, b) => a.search - b.search);
    if (all.length < 2) return;
    const A = all[0];
    for (const B of all.slice(1)) {
      const ps = bPresent(B).filter(i => bLive(B, i) && !A.uids.includes(B.uids[i])); if (!ps.length || bPresent(A).length + ps.length > A.max) continue;
      for (const i of ps) bMoveSeat(B, i, A);
    }
    bBroadcast(A);
    if (bPresent(A).filter(i => bLive(A, i)).length >= MF_STAKE_MIN) mfStart(A);
    return;
  }
  if (r.max !== 2 || mine.length !== 1 || !bLive(r, mine[0])) return;
  let best = null;
  for (const o of brooms.values()) {
    if (o === r || !o.search || o.state !== "open" || o.game !== r.game || o.max !== 2 || (o.stake | 0) !== (r.stake | 0)) continue;
    const oi = bPresent(o); if (oi.length !== 1 || !bLive(o, oi[0]) || o.uids[oi[0]] === r.uids[mine[0]] || !bCanPay(r, o.uids[oi[0]])) continue;
    const same = (o.to | 0) === (r.to | 0), bs = best && (best.to | 0) === (r.to | 0);
    if (!best || (same && !bs) || (same === bs && o.search < best.search)) best = o;
  }
  if (!best) return;
  const [A, B] = best.search <= r.search ? [best, r] : [r, best];
  if (bMoveSeat(B, bPresent(B)[0], A)) { bStopSearch(A); bStartMatch(A); }   // (a stake one of them cannot pay after all: both stay in the room, told why)
}
setInterval(() => { for (const r of [...brooms.values()]) if (r.search) bMatchUp(r); }, 3000).unref();   // (a searcher that was away a moment, a room that could not pay then: looked at again)
function boardMessage(ws, m, u) {
  if (m.t === "bspec") return bSpecJoin(ws, m);
  if (m.t === "bunspec") return bUnspec(ws);
  if (m.t === "bchk") return bCheck(ws, m);
  if (m.t === "bcreate") {
    const game = String(m.game || ""), max = game === "ludo" ? (m.n === 2 ? 2 : 4) : BG_MAX[game]; if (!max) return;
    if (game === "ludo" && !ldOk()) return wsSend(ws, {t: "berr", why: "busy"});   // (the rules could not be loaded: no Ludo room)
    if (!bucket(ws, "bcreate", 5, 20000) || (ws.room && !ws.room.over)) return wsSend(ws, {t: "berr", why: "busy"});
    const stake = Number.isInteger(m.stake) && m.stake > 0 ? m.stake : 0;   // (0: a friendly room, no coins)
    const to = ARC.ARC_GAMES.has(game) ? ARC.lengthOf(game, m.to) : 0;   // (an arcade match: first to this many goals / points)
    if (stake && !tcStakeOk(game, stake)) return wsSend(ws, {t: "berr", why: "stake"});
    if (stake && tcOf(u) < (game === "mafia" ? 3 * stake : stake)) return wsSend(ws, {t: "berr", why: "coins", need: game === "mafia" ? 3 * stake : stake});
    leaveQueue(ws); bUnspec(ws); if (ws.broom) boardLeave(ws); bOnlyRoom(ws, null);
    let code = ""; for (let k = 0; k < 40 && (!code || codeTaken(code)); k++) code = Array.from({length: 4}, () => TCODE_CH[crypto.randomInt(TCODE_CH.length)]).join("");
    if (codeTaken(code)) return wsSend(ws, {t: "berr", why: "busy"});
    const n = [...Array(max).keys()], r = {code, game, max, id: "", state: "open", host: 0, seats: n.map(i => i ? null : ws), uids: n.map(i => i ? null : ws.uid), prof: n.map(i => i ? null : mkProfile(u, m.cue, m.tbl)), away: n.map(() => 0), timers: n.map(() => null), first: 0, turn: 0, moves: [], rem: {}, at: Date.now(), stake, to, held: {}, g: null, drawBy: -1};
    if (game === "ludo") r.mode = LD_MODES.includes(m.mode) ? m.mode : "classic";
    brooms.set(code, r); ws.broom = code; return bBroadcast(r);
  }
  if (m.t === "bjoin") {
    if (!bucket(ws, "bjoin", 8, 10000) || (ws.room && !ws.room.over)) return wsSend(ws, {t: "berr", why: "busy"});
    const r = brooms.get(tcode(m.code)); if (!r) return wsSend(ws, {t: "berr", why: "none"});
    const mine = r.uids.indexOf(ws.uid);
    if (mine >= 0) { bUnspec(ws); bAttach(r, mine, ws); if (r.state === "run") { wsSend(ws, bMatchMsg(r)); wsSend(ws, bStateMsg(r, mine)); } return bBroadcast(r); }
    if (r.kicked && r.kicked.has(ws.uid)) return wsSend(ws, {t: "berr", why: "kicked"});   // (the host has removed this player: not into this room again)
    if (r.state === "run") return wsSend(ws, {t: "berr", why: "started"});
    if (r.stake && tcOf(u) < (r.game === "mafia" ? 3 * r.stake : r.stake)) return wsSend(ws, {t: "berr", why: "coins", need: r.game === "mafia" ? 3 * r.stake : r.stake});
    leaveQueue(ws); bUnspec(ws); if (ws.broom) boardLeave(ws); bOnlyRoom(ws, r);
    const i = r.uids.findIndex(x => !x); if (i < 0) return wsSend(ws, {t: "berr", why: "full"});
    r.uids[i] = ws.uid; r.prof[i] = mkProfile(u, m.cue, m.tbl); bAttach(r, i, ws); if (r.search && r.max === 2) bStopSearch(r);   // (a friend came by the code: the search ends, the host starts)
    if (r.search && r.game === "mafia" && bPresent(r).filter(j => bLive(r, j)).length >= MF_STAKE_MIN) return mfStart(r);
    if (r.search && r.game === "ludo" && bPresent(r).filter(j => bLive(r, j)).length >= r.max) return ldStart(r);   // (a friend filled the last seat while the room searched)
    return bBroadcast(r);
  }
  let r = ws.broom && brooms.get(ws.broom);
  if (!r && m.t !== "bresume") {   // a connection without a seat, but its player has one (the phone reconnected without asking for it): it sits down first, and learns what it has missed
    const o = bSeatOf(ws.uid, true) || bSeatOf(ws.uid);
    if (o) { r = o; const i = o.uids.indexOf(ws.uid); bSitDown(o, i, ws); if (o.state === "run" && m.t !== "bleave" && m.t !== "bmove" && m.t !== "bover") wsSend(ws, bStateMsg(o, i)); if (m.t !== "bleave") bBroadcast(o); }
  }
  if (m.t === "bresume") {   // the phone lost its connection (or came back from the background): it takes its seat again, and gets the match and every move so far
    if (!bucket(ws, "bresume", 8, 10000)) return;
    const rr = m.run ? bSeatOf(ws.uid, true) : r || (m.code ? brooms.get(tcode(m.code)) : bSeatOf(ws.uid));   // (run: a game that has just been opened asks for its RUNNING match only - the app was closed in the middle of it)
    const i = rr ? rr.uids.indexOf(ws.uid) : -1, was = m.room ? bEnds.get(String(m.room).slice(0, 40)) : null;
    if (was && was.uids.includes(ws.uid) && !(rr && rr.id === m.room)) wsSend(ws, {...was.m, late: 1});   // (its match was decided while it was away: the result first)
    if (!rr || i < 0) return m.run ? undefined : wsSend(ws, {t: "berr", why: "none", resume: 1});
    bSitDown(rr, i, ws);
    if (rr.state === "run") { wsSend(ws, bMatchMsg(rr)); wsSend(ws, bStateMsg(rr, i)); }
    return bBroadcast(rr);
  }
  if (!r) return;
  const seat = r.seats.indexOf(ws); if (seat < 0 || !bHere(r, seat)) return;
  if (m.t === "bleave") return boardLeave(ws);
  if (m.t === "bhid") {   // this phone's game went to the background / is back: the other seats see "waiting for him" instead of a board that seems frozen
    if (!bucket(ws, "bhid", 6, 4000)) return; const on = m.on ? Date.now() : 0; r.hid = r.hid || r.uids.map(() => 0);
    if (!!r.hid[seat] === !!on) return; r.hid[seat] = on; return bBroadcast(r);
  }
  if (m.t === "bkick") {   // the host does not want this player in his room (the owner, Dec 21: "the one who made the lobby sees who came in, and can put him out"): only before the match; he cannot come back into this room
    const j = Number.isInteger(m.seat) ? m.seat : r.uids.indexOf(String(m.uid || "-").slice(0, 40)); if (r.host !== seat || r.state !== "open" || j === seat || j < 0 || j >= r.max || !r.uids[j] || !bucket(ws, "bkick", 8, 3000)) return;
    if (m.uid && String(m.uid) !== String(r.uids[j])) return;   // (somebody else sits there meanwhile)
    (r.kicked = r.kicked || new Set()).add(r.uids[j]); const w = r.seats[j]; if (w && w.broom === r.code) { w.broom = null; wsSend(w, {t: "berr", why: "kicked", resume: 1}); }   // (resume: 1: an older game closes the room's window at that)
    return bDrop(r, j, "kicked");
  }
  if (m.t === "bsearch") {   // the host stops (on: 0) or starts the search for a random opponent
    if (r.host !== seat || r.state !== "open" || !bucket(ws, "bsearch", 6, 5000)) return;
    if (!m.on) { bStopSearch(r); return bBroadcast(r); }
    if (!bCanPay(r, ws.uid)) return wsSend(ws, {t: "berr", why: "coins", need: r.game === "mafia" ? 3 * r.stake : r.stake});
    return bSearch(r);
  }
  if (m.t === "bstart") {
    if (r.host !== seat || r.state !== "open") return;
    if (r.game === "ludo") {   // full: at once; free seats: other players are looked for; Start again while searching, or `now`: at once (friendly: the bots fill the free seats; stake: the real players there, at least 2)
      const live = bPresent(r).filter(i => bLive(r, i)).length;
      if (live >= r.max) return ldStart(r);
      if (!r.search && !m.now) { if (!bCanPay(r, ws.uid)) return wsSend(ws, {t: "berr", why: "coins", need: r.stake}); return bSearch(r); }
      if (r.stake && live < 2) return wsSend(ws, {t: "berr", why: "min", need: 2});
      return ldStart(r);
    }
    if (r.game === "mafia") { if (bPresent(r).length === 1 && !r.search && !m.now) { if (!bCanPay(r, ws.uid)) return wsSend(ws, {t: "berr", why: "coins", need: 3 * r.stake}); return bSearch(r); } return mfStart(r); }   // (alone: other players are looked for first; Start again while searching, or `now` (the menu's 'against the bots'): at once, with the bots)
    if (r.max === 2 && bPresent(r).length === 1) { if (!bCanPay(r, ws.uid)) return wsSend(ws, {t: "berr", why: "coins", need: r.stake}); return bSearch(r); }   // (alone: a random opponent is looked for)
    if (bPresent(r).filter(i => bLive(r, i)).length < Math.min(2, r.max) || bPresent(r).length < (r.max === 2 ? 2 : 1)) return wsSend(ws, {t: "berr", why: "min"});
    return bStartMatch(r);
  }
  if (m.t === "bvoice") {   // WebRTC signalling between the seats of the room
    if (!bucket(ws, "bvoice", 240, 100)) return;
    const k = String(m.k || ""); if (!LVOICE_KINDS.has(k)) return;
    const d = m.d && typeof m.d === "object" && JSON.stringify(m.d).length < 16000 ? m.d : null, out = {t: "bvoice", from: ws.uid, k, d, re: m.re ? 1 : 0};
    if (m.to) { const j = r.uids.indexOf(String(m.to).slice(0, 40)); if (j >= 0 && j !== seat && bLive(r, j) && vPass(ws, r.seats[j], k)) wsSend(r.seats[j], out); } else for (let i = 0; i < r.max; i++) if (i !== seat && bLive(r, i) && vPass(ws, r.seats[i], k)) wsSend(r.seats[i], out);
    return;
  }
  if (m.t === "brematch") {   // both seats want another match: it starts at once (the colours swap)
    if (r.state !== "open" || r.max !== 2 || r.game === "ludo" || !bucket(ws, "brematch", 4, 5000)) return;
    r.rem[seat] = true; bToAll(r, {t: "boffer", k: "rematch", from: seat}, seat);
    if (bPresent(r).length === 2 && bPresent(r).every(i => r.rem[i] && bLive(r, i))) bStartMatch(r);
    return;
  }
  if (r.state !== "run") return;
  if (m.t === "mact") return r.game === "mafia" ? mfAct(r, seat, m) : undefined;
  if (m.t === "lact") return r.game === "ludo" ? ldAct(r, seat, m) : undefined;
  if (m.t === "ldchat" || m.t === "ldgift") {   // a Ludo match's chat line / a thrown gift: to the other seats (the bots have no phone)
    if (r.game !== "ludo") return;
    if (m.t === "ldchat") {
      if (!bucket(ws, "ldchat", 6, 1500)) return;
      const msg = cleanChat(String(m.msg || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40)); if (!msg) return;
      { const cm = {t: "ldchat", room: r.id, s: seat, msg}; bToAll(r, cm, seat); return bSpecTo(r, cm); }
    }
    if (!bucket(ws, "ldgift", 5, 2000)) return;
    const g = String(m.g || ""), to = Number.isInteger(m.to) ? m.to : -2; if (!LD_GIFT_IDS.has(g) || to < -1 || to >= r.max || to === seat) return;
    { const gm = {t: "ldgift", room: r.id, s: seat, to, g}; bToAll(r, gm, seat); return bSpecTo(r, gm); }
  }
  if (r.game === "ludo") return;   // (a Ludo match has no moves to relay, no draw offers: the server plays it)
  if (m.t === "ainp") {   // an arcade match: where the finger wants the mallet / the racket (the server moves it, with the same speed limit as the phone)
    if (!r.arc || !bucket(ws, "ainp", 90, 12)) return; r.arc.input(seat, m); return;   // (a phone sends at most one every 33 ms = 30 a second: the limit is 90 at once, then one more every 12 ms = 83 a second. It was "100, 1000" = ONE a second after the first 100: a finger that moved for 4 seconds used the 100 up and every later message - the racket, the toss, the strike - was thrown away)
  }
  if (r.game === "mafia") return;
  if (r.arc) {   // an arcade match has no moves and no draw offers; the only thing a phone may say is that it gives up
    if (m.t === "bover" && String(m.why) === "resign" && (!m.room || String(m.room) === r.id)) return bSettle(r, 1 - seat, "resign");
    return;
  }
  if (m.t === "bclaim") {   // a friendly match has no clock: when the other seat has not moved for BROOM_TURN (2 minutes), the one who waits may take the win (his choice: nothing happens by itself; a stake match has its clock)
    if (r.stake || r.max !== 2 || seat === r.turn || Date.now() - (r.mvAt || r.at) < BROOM_TURN * 0.98) return;
    return bSettle(r, seat, "time");
  }
  if (m.t === "bmove") {
    if (!Array.isArray(m.path) || m.path.length < 2 || m.path.length > 16 || m.path.some(x => !Number.isInteger(x) || x < 0 || x > 63) || r.moves.length >= 600) return;
    if (m.room && String(m.room) !== r.id) return bCheck(ws, {room: m.room});   // (a move of an earlier match)
    const n = Number.isInteger(m.n) ? m.n : 0, ok = k => wsSend(ws, {t: "bmok", room: r.id, n: k});
    if (n > 0 && n <= r.moves.length && r.moves[n - 1].join() === m.path.join()) return ok(n);   // (sent again, but it had arrived: the answer was lost)
    if (seat !== r.turn || (n && n !== r.moves.length + 1)) { if (bucket(ws, "bout", 6, 1500)) wsSend(ws, {t: "bsync", room: r.id, moves: r.moves}); return; }   // (not his turn: his phone does not have the same game - it gets the real one)
    if (r.stake && r.g) {   // a stake match: the SERVER plays every move on its own copy of the rules; an illegal one is refused (the phone gets the real list back), and the end is the rules' end
      const magic = r.game === "magic", mv = magic ? BR_RULES.mcFind(r.g, m.path) : BR_RULES.shFind(r.g, m.path);
      if (!mv) return wsSend(ws, {t: "bsync", room: r.id, moves: r.moves});
      if (magic) BR_RULES.mcPlay(r.g, mv); else BR_RULES.shPlay(r.g, mv);
    }
    r.moves.push(m.path.slice()); r.turn = (r.turn + 1) % r.max; r.drawBy = -1; r.mvAt = Date.now(); gwShadow(r, m.path); if (n) ok(n);
    { const mv = {t: "bmove", path: m.path.slice(), from: seat, n: r.moves.length, room: r.id, tl: r.stake ? BROOM_TURN : 0}; bToAll(r, mv, seat); bSpecTo(r, mv); }
    if (r.stake && r.g) {
      if (r.g.over) { const o = r.g.over; return bSettle(r, o.winner === 0 ? -1 : o.winner > 0 ? r.first : 1 - r.first, o.why); }
      bTurnClock(r);
    }
    return;
  }
  if (m.t === "boffer") {   // a draw offer / answer: relayed (in a stake match the server remembers who offered: only an answer "yes" to the OTHER seat's offer is a draw)
    const k = String(m.k || ""); if (!["draw", "yes", "no"].includes(k) || !bucket(ws, "boffer", 6, 5000)) return;
    if (r.stake) {
      if (k === "draw") r.drawBy = seat;
      else if (k === "yes") { if (r.drawBy < 0 || r.drawBy === seat) return; return bSettle(r, -1, "agreed"); }
      else r.drawBy = -1;
    }
    return bToAll(r, {t: "boffer", k, from: seat, room: r.id}, seat);
  }
  if (m.t === "bover") {   // a phone says the match is over (by the rules, a resignation, an agreed draw): the first report counts
    if (m.room && String(m.room) !== r.id) return;
    if (r.stake) { if (String(m.why) === "resign") return bSettle(r, 1 - seat, "resign"); return; }   // (a stake match: only a resignation is taken from a phone - and only against its own sender)
    const w = Number.isInteger(m.winner) && m.winner >= 0 && m.winner < r.max ? m.winner : -1;
    try { gwOver(r, seat, m.why); } catch (e) { console.error("game board:", e.message); }
    try { eloOver(r, seat, m.why); } catch (e) { console.error("elo:", e.message); }
    return bEnd(r, w, m.why);
  }
}
function jcodeOne(raw) {   // what does this one code name? (broom: a board / arcade room, troom: a 2v2 room, lobby: an 8-ball lobby)
  const code = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8), out = {t: "jcode", code, kind: "none"};
  if (code.length < 3) return out;
  const br = brooms.get(code); if (br) return {...out, kind: "broom", game: br.game, state: br.state, stake: br.stake | 0, full: !br.uids.some(x => !x)};
  const tr = trooms.get(code); if (tr) return {...out, kind: "troom", state: tr.state};
  const L = lobbies.get(code); if (L && L.players.some(p => seatKept(p))) return {...out, kind: "lobby", state: L.state, full: L.players.length >= L.max, rule: L.rule === "nine" ? "nine" : undefined};
  return out;
}
function jcodeInfo(m) {   // the page's one "enter a code" box: `codes` are the words of what the player typed or pasted (a whole share message works): the first that names a room wins
  const list = (Array.isArray(m.codes) ? m.codes : [m.code]).slice(0, 8); let first = null;
  for (const c of list) { const o = jcodeOne(c); if (!first) first = o; if (o.kind !== "none") return o; }
  return first || jcodeOne("");
}
function boardLeave(ws) {
  const r = ws.broom && brooms.get(ws.broom); ws.broom = null; if (!r) return;
  const i = r.uids.indexOf(ws.uid); if (i < 0) return;
  bDrop(r, i, "left");
}
setInterval(() => { const now = Date.now(); for (const r of [...brooms.values()]) if (now - r.at > 6 * 3600e3 || (!r.seats.some((w, i) => w && r.uids[i] && w.readyState === 1) && now - r.at > 5 * 60e3)) bClose(r); }, 60e3).unref();

wss.on("connection", (ws, req) => {
  const url = new URL(req.url, "http://x"), u = db.users[url.searchParams.get("id")];
  if (!u || url.searchParams.get("token") !== u.token) return notYet(url.searchParams.get("id")) ? ws.close(1013, "starting") : ws.close(4001, "unauthorized");
  const old = clients.get(u.id);
  ws.uid = u.id; ws.alive = true; ws.room = null; ws.born = Date.now();
  if (old && old !== ws) { if (ws.born - old.born < TWIN_MS) try { seatTakeOver(old, ws); } catch (e) { console.error("take over:", e && e.stack || e); } old.close(4000, "replaced"); }   // (only a twin of the last seconds: a page opened anew, or another device, does not know the match - its old seat waits its grace and is asked for with bresume / resume)
  clients.set(u.id, ws);
  ws.on("pong", () => { ws.alive = true; });
  ws.on("message", data => {
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    if (m.t === "ping") return wsSend(ws, {t: "pong"});
    if (m.t === "prof") { if (db.users[ws.uid] && bucket(ws, "prof", 6, 10000)) { ws.pref = {cue: m.cue, tbl: m.tbl}; ws.profile = mkProfile(db.users[ws.uid], m.cue, m.tbl); } return; }   // the player equipped another cue / table: the opponent of his next match sees it   // the phone checks that the connection is alive (a dead one often looks open for minutes)
    { const rm = ws.room; if (rm && !rm.over && (m.t === "shot" || m.t === "state" || m.t === "result" || m.t === "resign")) rm.rx[ws.seat]++; }   // counted, so a phone that comes back knows which of its messages never arrived
    if (m.t === "queue") {
      if (m.lobby && m.code) {   // already seated in this lobby (the phone reconnected in two ways at once): nothing to do
        const c0 = String(m.code).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8), L0 = lobbies.get(c0);
        if (L0 && ws.lobby === c0 && L0.players.includes(ws)) { lobbyBroadcast(L0); return lobbyWelcome(L0, ws); }
      }
      leaveQueue(ws);
      if (ws.room) return;
      const city = String(m.city || "lon").slice(0, 8);
      const code = m.code ? String(m.code).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) : "";
      ws.pref = {cue: m.cue, tbl: m.tbl}; ws.profile = mkProfile(u, m.cue, m.tbl);
      if (code && m.lobby) {
        let L = lobbies.get(code);
        if (L && !L.players.some(p => seatKept(p))) { lobbies.delete(code); L = null; }
        if (!L) {
          if (m.join || m.rejoin) return wsSend(ws, {t: "nocode"});
          L = {code, host: ws, city, fee: FEE_OF(city), players: [ws], max: 8, state: "open", T: null, pub: !!m.pub && !m.join, rule: m.rule === "nine" ? "nine" : "eight"}; lobbies.set(code, L); ws.lobby = code;   // pub: listed in the open lobbies list (GET /api/lobbies)
          return lobbyBroadcast(L);
        }
        if (L.players.includes(ws)) { lobbyBroadcast(L); return lobbyWelcome(L, ws); }
        const seat = L.players.findIndex(p => p.uid === ws.uid);   // the same player comes back (new socket): he gets his seat back - in a running tournament his live match too
        if (seat >= 0) {
          const old = L.players[seat]; swapSocket(L, old, ws); lobbyBroadcast(L); lobbyWelcome(L, ws);
          if (L.T) {
            tourBroadcast(L);
            const rm = ws.room;
            if (rm && !rm.over) { wsSend(ws, matchMsg(rm, ws.seat)); for (const o of rm.log[1 - ws.seat]) wsSend(ws, o); }   // his match (the phone may have missed its start) + what the opponent has played so far (numbered: a message the phone already has is dropped there)
          }
          return;
        }
        if (m.rejoin) return wsSend(ws, {t: "nocode"});
        if (L.kicked && L.kicked.has(ws.uid)) return wsSend(ws, {t: "nocode", why: "kicked"});   // (the host has put this player out: not into this lobby again)
        if (L.players.length >= L.max) return wsSend(ws, {t: "lobbyfull"});
        L.players.push(ws); ws.lobby = code; lobbyBroadcast(L); return lobbyWelcome(L, ws);   // (also while a tournament runs: he watches it and plays in the next one)
      }
      const nine = !code && m.rule === "nine", qk = code ? "code:" + code : city + (nine ? ":nine" : "");   // (the 9-ball venues have their own queue: a 9-ball player meets a 9-ball player)
      const q = queues.get(qk) || []; queues.set(qk, q);
      const opp = q.find(o => o.uid !== ws.uid && o.readyState === 1);
      if (!opp) { if (code && m.join) return wsSend(ws, {t: "nocode"}); q.push(ws); return wsSend(ws, {t: "queued", city, waiting: q.length, rule: nine ? "nine" : undefined}); }
      q.splice(q.indexOf(opp), 1);
      startRoom(opp, ws, city, null, null, null, nine ? "nine" : "");
    } else if (m.t === "lkick") {   // the lobby host puts a player out while the lobby is open (see "bkick"); he cannot come back into this lobby
      const L = ws.lobby && lobbies.get(ws.lobby), uid = String(m.uid || "").slice(0, 40), p = L && L.players.find(x => x.uid === uid);
      if (!L || L.host !== ws || L.state !== "open" || !p || p === ws || !bucket(ws, "lkick", 8, 3000)) return;
      (L.kicked = L.kicked || new Set()).add(uid); L.players.splice(L.players.indexOf(p), 1); p.lobby = null; p.lvOn = false; p.away = 0;
      wsSend(p, {t: "nocode", why: "kicked"}); lobbyBroadcast(L);
    } else if (m.t === "start") {   // the lobby host starts the tournament (2-8 players)
      const L = ws.lobby && lobbies.get(ws.lobby);
      if (!L || L.host !== ws || L.state !== "open") return;
      const ps = L.players.filter(p => p.readyState === 1 && !p.room);
      if (ps.length < 2) return wsSend(ws, {t: "lobbyerr", why: "min"});
      startTournament(L, ps);
    } else if (m.t === "jcode") {   // one box for every code (the owner, Nov 28: "where does the partner enter the code?")
      if (bucket(ws, "jcode", 10, 10000)) wsSend(ws, jcodeInfo(m));
    } else if (m.t === "cast") {   // a Live watcher listens to the players' voice (see "LIVE WATCHERS HEAR THE PLAYERS TALK" above)
      try { castMessage(ws, m); } catch (e) { console.error("cast:", e && e.stack || e); }
    } else if (BG_T.has(m.t)) {   // board game rooms (see "board game rooms" above)
      try { boardMessage(ws, m, u); } catch (e) { console.error("board:", e && e.stack || e); }
    } else if (TEAM_T.has(m.t)) {   // online 2v2 team rooms (see "online 2v2" above)
      try { teamMessage(ws, m, u); } catch (e) { console.error("team:", e && e.stack || e); }
    } else if (m.t === "lpub") {   // the host makes his lobby public (listed for everybody) or private again
      const L = ws.lobby && lobbies.get(ws.lobby);
      if (!L || L.host !== ws || !bucket(ws, "lpub", 6, 5000)) return;
      L.pub = !!m.on; lobbyBroadcast(L);
    } else if (m.t === "cupjoin" || m.t === "cupleave" || m.t === "cupres" || m.t === "cupstatus") {   // public cups (see "public cups" above)
      try { cupMessage(ws, m); } catch (e) { console.error("cup:", e && e.stack || e); }
    } else if (m.t === "cancel") {
      leaveQueue(ws);
    } else if (m.t === "spectate") {
      if (ws.room && ws.room.over) ws.room = null;   // a finished match never keeps a player from watching
      if (ws.room) return wsSend(ws, {t: "nospec", why: "busy"});   // a player of a running match cannot watch another one: say so (it used to stay silent and the game showed "no connection" after 5 s)
      if (ws.spec) { ws.spec.specs.delete(ws); ws.spec = null; }
      bUnspec(ws);   // (watching a board game: given up for this one)
      const room = rooms.get(String(m.room || ""));
      if (!room || room.over || room.specs.size >= 200) return wsSend(ws, {t: "nospec"});
      room.specs.add(ws); ws.spec = room;
      specCount(room);
      wsSend(ws, {t: "spec", room: room.id, seed: room.seed, first: room.first, rule: room.rule === "nine" ? "nine" : undefined, city: room.city, p: room.p.map(s => { const {code, ...r} = s.profile; return r; }), state: room.last ? (({n, ...r}) => r)(room.last) : null, specs: room.specs.size, list: specList(room), log: room.slog || []});
    } else if (m.t === "unspec") {
      castDrop(ws); if (ws.spec) { const r = ws.spec; r.specs.delete(ws); ws.spec = null; specCount(r); }
    } else if (m.t === "schat" && ws.spec && !ws.spec.over) {   // a spectator writes to the players and the other spectators
      if (!bucket(ws, "schat", 4, 4000)) return;
      const msg = cleanChat(String(m.msg || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 60)); if (!msg) return;
      const room = ws.spec, out = {t: "schat", name: String(u.name || "Player").slice(0, 16), country: u.country || "", avatar: u.avatar | 0, frame: u.frame | 0, msg};
      (room.slog = room.slog || []).push({...out, t: undefined, at: Date.now()}); if (room.slog.length > 30) room.slog.shift();
      for (const p of room.p) wsSend(p, out); for (const sp of room.specs) wsSend(sp, out);
    } else if (m.t === "sgift" && ws.spec && !ws.spec.over) {   // a spectator cheers one of the two players: everyone in the room sees the gift fly to that player
      const room = ws.spec, to = int(m.to, 1) === 1 ? 1 : 0, g = int(m.g, 99);
      if (g > 12 || !room.p[to] || !bucket(ws, "sgift", 3, 3000)) return;
      room.sgifts = room.sgifts || [0, 0]; if (room.sgifts[to] >= 60) return; room.sgifts[to]++;
      const tu = db.users[room.p[to].uid];
      u.cheer = u.cheer || {got: {}, sent: 0}; u.cheer.sent++;
      if (tu) { tu.cheer = tu.cheer || {got: {}, sent: 0}; tu.cheer.got[g] = (tu.cheer.got[g] | 0) + 1; }
      markDirty();
      const out = {t: "sgift", to, g, name: String(u.name || "Player").slice(0, 16), avatar: u.avatar | 0, frame: u.frame | 0};
      for (const p of room.p) wsSend(p, out); for (const sp of room.specs) wsSend(sp, out);
    } else if (m.t === "gift" && ws.room && !ws.room.over) {   // cheer gift to the opponent: counted for both players, rate limited
      const room = ws.room, other = room.p[1 - ws.seat], g = int(m.g, 99);
      if (!other || g > 12 || !bucket(ws, "gift", 3, 3000)) return;
      room.gifts = room.gifts || [0, 0]; if (room.gifts[ws.seat] >= 20) return; room.gifts[ws.seat]++;
      const ou = db.users[other.uid];
      u.cheer = u.cheer || {got: {}, sent: 0}; u.cheer.sent++;
      if (ou) { ou.cheer = ou.cheer || {got: {}, sent: 0}; ou.cheer.got[g] = (ou.cheer.got[g] | 0) + 1; }
      markDirty();
      wsSend(other, {t: "gift", g, name: String(u.name || "").slice(0, 16)}); wsSend(ws, {t: "giftok", g});
    } else if (m.t === "lchat") {   // lobby text chat: a member writes to everybody in the lobby (in the lobby, in a match of it, or watching one); the last messages are kept for those who come in later
      const L = ws.lobby && lobbies.get(ws.lobby);
      if (!L || !L.players.includes(ws) || !bucket(ws, "lchat", 5, 2500)) return;
      const msg = cleanChat(String(m.msg || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 120)); if (!msg) return;
      const out = {t: "lchat", code: L.code, from: ws.uid, name: String(u.name || "Player").slice(0, 16), avatar: u.avatar | 0, frame: u.frame | 0, msg, at: Date.now()};
      (L.chat = L.chat || []).push(out); if (L.chat.length > 40) L.chat.shift();
      for (const p of L.players) wsSend(p, out);
    } else if (m.t === "lvoice") {   // lobby voice room: WebRTC signalling between the members of one lobby (a mesh of up to 8; the audio itself never touches the server)
      const L = ws.lobby && lobbies.get(ws.lobby);
      if (!L || !L.players.includes(ws) || !bucket(ws, "lvoice", 240, 100)) return;
      const k = String(m.k || "");
      if (!LVOICE_KINDS.has(k)) return;
      const d = m.d && typeof m.d === "object" && JSON.stringify(m.d).length < 16000 ? m.d : null;
      if (k === "hello" && !(d && d.q)) ws.lvOn = !vBanned(u); else if (k === "bye") ws.lvOn = false;   // counted in the open lobbies list
      const out = {t: "lvoice", from: ws.uid, k, d, re: m.re ? 1 : 0};
      if (m.to) { const tp = L.players.find(p => p.uid === String(m.to).slice(0, 40)); if (tp && tp !== ws && vPass(ws, tp, k)) wsSend(tp, out); }   // to one member
      else for (const p of L.players) if (p !== ws && vPass(ws, p, k)) wsSend(p, out);                                         // to everybody else
    } else if (m.t === "resume") {   // the phone lost its connection in a match and has a new one: it takes its seat back and gets the shots / positions it missed
      if (!bucket(ws, "resume", 8, 10000)) return;
      const id = String(m.room || "").slice(0, 40), room = rooms.get(id);
      if (!room || room.over) { const r = recentEnd.get(id); return wsSend(ws, r ? {t: "end", winner: r.winner, reason: r.reason, room: id} : {t: "noresume", room: id}); }
      const seat = room.p.findIndex(s => s && s.uid === ws.uid);
      if (seat < 0) return wsSend(ws, {t: "noresume", room: id});
      const old = room.p[seat];
      if (old !== ws) { const L = [...lobbies.values()].find(l => l.players.includes(old)); if (L) { swapSocket(L, old, ws); lobbyBroadcast(L); } else { ws.profile = ws.profile || old.profile; adoptRoom(old, ws); } }
      wsSend(ws, {t: "resumed", room: id, seat, rx: room.rx[seat]});
      const got = m.got | 0; for (const o of room.log[1 - seat]) if (o.n > got) wsSend(ws, o);
    } else if (RELAY.has(m.t) && ws.room && !ws.room.over) {
      const room = ws.room, other = room.p[1 - ws.seat];
      if (m.t === "chat") {
        if (!bucket(ws, "chat", 6, 1500)) return;
        m.msg = cleanChat(String(m.msg || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40)); if (!m.msg) return;
      } else if (m.t === "rtc") {
        if (!bucket(ws, "rtc", 60, 500)) return;
        m = {t: "rtc", k: String(m.k || "").slice(0, 12), d: m.d && typeof m.d === "object" ? m.d : null}; if (!vPass(ws, other, m.k)) return;   // (blocked, or his voice is switched off: see "VOICE SAFETY")
      } else if (m.t === "hi") {
        if (!bucket(ws, "hi", 6, 2000)) return;
        m = {t: "hi", re: m.re ? 1 : 0};
      }
      const out = {...m, from: ws.seat, room: room.id};   // the match id: a phone that has not started this match yet keeps the message, one that is in another match drops it
      delete out.n;
      if (m.t === "shot" || m.t === "state") { out.n = ++room.sn[ws.seat]; const lg = room.log[ws.seat]; lg.push(out); if (lg.length > 80) lg.shift(); }   // numbered + kept: replayed to a phone that was away
      if (m.t === "state") room.last = out;
      wsSend(other, out);
      if (SPEC_FWD.has(m.t) && room.specs.size) { const so = {...out}; delete so.n; for (const sp of room.specs) wsSend(sp, so); }   // a spectator gets messages of BOTH seats, and each seat numbers its own (1, 2, 3 ...): the page's duplicate filter keeps ONE counter per match and threw half of them away (the watcher missed shots and positions, the balls jumped). No number = no filter; a spectator never needs a replay
    } else if (m.t === "result" && ws.room) {
      const room = ws.room, w = +m.winner === 1 ? 1 : 0;
      room.reports[ws.seat] = w;
      const r = room.reports;
      // both devices simulate the same game; if they disagree, the loser's own report wins (nobody gains by lying about losing)
      if (r[0] !== undefined && r[1] !== undefined) { if (r[0] !== r[1]) room.eloNo = 1; finish(room, r[0] === r[1] ? r[0] : (r[0] !== 0 ? r[0] : r[1]), "normal"); }   // (the two phones disagree: the match does not move the Elo rating)
      else setTimeout(() => { if (!room.over) finish(room, w, "normal"); }, 5000);
    } else if (m.t === "resign" && ws.room) {
      finish(ws.room, 1 - ws.seat, "resign");
    }
  });
  ws.on("close", () => {
    leaveLobby(ws, true);
    leaveQueue(ws);
    try { teamDrop(ws); } catch (e) { console.error("team:", e && e.stack || e); }
    try { boardDrop(ws); } catch (e) { console.error("board:", e && e.stack || e); }
    try { cupDrop(ws); } catch (e) { console.error("cup:", e && e.stack || e); }
    if (ws.spec) { const r = ws.spec; r.specs.delete(ws); ws.spec = null; specCount(r); }
    try { bUnspec(ws); } catch (e) { console.error("board spec:", e && e.stack || e); }
    if (clients.get(u.id) === ws) clients.delete(u.id);
    const room = ws.room;
    if (room && !room.over && room.p[ws.seat] === ws) dropSeat(room, ws.seat);   // it has MATCH_GRACE to come back (resume / rejoin); then the opponent wins
  });
  wsSend(ws, {t: "hello", online: clients.size});
});
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
}, 30000);

// ---------------------------------------------------------------- the world chat: ONE room for every player (text, stickers, "my lobby" posts)
// Like the world chat of Mobile Legends: the chat lines on the left, a list of "lobbies looking for players" on the right (the host's league, the table, the seats, a Join button). The lobby's code is NEVER in that list.
// "Join" gives the lobby's code at once and the player walks in like with a typed code (until Dec 21 the host had to accept a request first); the host sees who came in and can put him out (bkick / tkick / lkick).
// Plain HTTP for the chat itself (the page polls every 2-3 s while the window is open): no socket handlers to clash with the lobby's.
const WORLD = []; let worldSeq = 0;                              // the last messages, kept in memory only (a restart empties the room)
const worldPosts = new Map();                                    // lobby wid -> {wid, uid, name, avatar, frame, level, league, country, city, fee, at}: the lobbies posted to the room
const WORLD_TTL = +process.env.WORLD_TTL_MS || 3600e3;   // a chat line lives ONE HOUR (the owner: "1 soat tursin"), then it is gone from the server
function worldPrune() { const old = Date.now() - WORLD_TTL; while (WORLD.length && WORLD[0].at < old) WORLD.shift(); }
const WORLD_KEEP = 150, WORLD_LEN = 100;
const WORLD_STK = new Set(["🎱", "🏆", "🏅", "👑", "🤴", "♨️", "🧊", "⚔️", "🎖️", "🦊", "🐯", "🐼", "🦅", "🐸", "🐺", "🐻", "🐰", "🦎", "🤣", "😜", "🥰", "🕶️", "🤯", "🥶", "😈", "🤡", "🤩", "🍕", "🍔", "🍉", "🍩", "☕", "🍿", "🍟", "🍣", "🥐", "🔮", "⚡", "🌟", "🌈", "🧿", "💎", "🚀", "💗", "💙", "💖", "💔", "❤️", "🌹", "🎁", "💘"]);                              // the sticker emojis of the game's packs
const ubk = new Map();                                           // "uid|key" -> token bucket (per player, not per socket: the chat is plain HTTP)
function ubucket(uid, key, max, perMs) {
  const k = uid + "|" + key, now = Date.now(), x = ubk.get(k) || {n: max, t: now};
  x.n = Math.min(max, x.n + (now - x.t) / perMs); x.t = now;
  const ok = x.n >= 1; if (ok) x.n -= 1; ubk.set(k, x);
  if (ubk.size > 20000) for (const [kk, v] of ubk) if (now - v.t > 600e3) ubk.delete(kk);
  return ok;
}
// ---- translating a world chat line (the owner's idea, Nov 16): a button under a line shows it in the reader's own language. Google Cloud Translation v2 (GOOGLE_TRANSLATE_KEY, set on Render by the owner: never in chat);
// without the key the room says tr:false and the client shows no button. A line is translated once per language (cached), one player gets 8 translations per 48 s, the whole game TRANSLATE_DAILY_CHARS characters
// a day (default 12000, about 360k a month: inside Google's 500k free month); the translated text goes through the same swear filter. TRANSLATE_URL is for the tests (a mock Google).
const TRANSLATE_KEY = process.env.GOOGLE_TRANSLATE_KEY || "", TRANSLATE_URL = process.env.TRANSLATE_URL || "https://translation.googleapis.com/language/translate/v2", TRANSLATE_DAILY = +process.env.TRANSLATE_DAILY_CHARS || 12000;
const TR_LANGS = {uz: "uz", en: "en", ru: "ru", tr: "tr", es: "es", pt: "pt", ar: "ar", id: "id", hi: "hi", fr: "fr", de: "de", ko: "ko", ja: "ja", zh: "zh-CN", th: "th", vi: "vi"};   // the game's language -> Google's code
const trCache = new Map(); let trDay = "", trUsed = 0;
const worldText = s => String(s || "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, WORLD_LEN);
const WORLD_CONTACT = /(https?:|www\.|\b[a-z0-9-]{2,}\.(com|net|org|uz|ru|io|me|gg|ly|xyz|info|tk|cc|co)\b|t\.me|telegram\.me|@[a-z0-9_]{4,}|(?:\d[\s().+-]*){9,})/i;   // links, user names, phone numbers: no advertising, no luring players away
const lobbyByWid = wid => { if (!wid) return null; for (const L of lobbies.values()) if (L.wid === wid) return L; return null; };
const broomByWid = wid => { if (!wid) return null; for (const r of brooms.values()) if (r.wid === wid) return r; return null; };   // a BOARD room (shashka / chess / mafia) posted to the world chat
const broomHost = r => { const w = r && r.seats[r.host]; return w && r.uids[r.host] && !r.away[r.host] && w.readyState === 1 ? w : null; };
const teamByWid = wid => { if (!wid) return null; for (const r of trooms.values()) if (r.wid === wid) return r; return null; };   // a 2v2 room posted to the world chat
const teamHost = r => { const w = r && r.seats[r.host]; return w && r.uids[r.host] && !r.gone[r.host] && !r.away[r.host] && w.readyState === 1 ? w : null; };
const teamFree = r => [0, 1, 2, 3].some(i => !r.uids[i] || r.gone[i]);
const broomFree = r => r.uids.filter(x => !x).length;
function worldAdd(u, kind, text, extra) {
  const m = {id: ++worldSeq, at: Date.now(), uid: u.id, name: cleanChat(String(u.name || "Player").slice(0, 16)), avatar: u.avatar | 0, frame: u.frame | 0, level: u.level | 0, league: u.league | 0, country: String(u.country || "").slice(0, 3), kind, text, ...extra};
  worldPrune(); WORLD.push(m); if (WORLD.length > WORLD_KEEP) WORLD.shift();
  return m;
}
function worldPub(m) {   // a chat line (text or sticker)
  return {id: m.id, at: m.at, uid: m.uid, name: m.name, avatar: m.avatar, frame: m.frame, level: m.level, league: m.league, country: m.country, kind: m.kind, text: m.text};
}
function worldLobbies() {   // the posted lobbies as they are NOW: the seats, whether Join still works; a lobby that is gone or running leaves the list
  const out = [], now = Date.now();
  for (const [wid, w] of worldPosts) {
    if (w.kind === "board") {   // a board room: the card says the game and the seats; its code is not here either
      const R = broomByWid(wid), hs = R ? R.uids.filter(Boolean).length : 0;
      if (!R || R.state !== "open" || !hs || R.uids[R.host] !== w.uid || now - w.at > 30 * 60e3) { worldPosts.delete(wid); continue; }
      out.push({wid, kind: "board", game: R.game, uid: w.uid, name: w.name, avatar: w.avatar, frame: w.frame, level: w.level, league: w.league, country: w.country, n: hs, max: R.max, stake: R.stake | 0, open: hs < R.max && !!broomHost(R), at: w.at});
      continue;
    }
    if (w.kind === "team") {   // a 2v2 room: the card says it is 2v2 and the seats taken; its code is not here either
      const R = teamByWid(wid), hs = R ? tHumans(R).length : 0;
      if (!R || R.state !== "open" || !hs || R.uids[R.host] !== w.uid || now - w.at > 30 * 60e3) { worldPosts.delete(wid); continue; }
      out.push({wid, kind: "team", game: "team", uid: w.uid, name: w.name, avatar: w.avatar, frame: w.frame, level: w.level, league: w.league, country: w.country, n: hs, max: 4, stake: 0, open: teamFree(R) && !!teamHost(R), at: w.at});
      continue;
    }
    const L = lobbyByWid(wid), ps = L ? L.players.filter(p => seatKept(p)) : [];
    if (!L || L.state !== "open" || !ps.length || !L.host || L.host.uid !== w.uid || now - w.at > 30 * 60e3) { worldPosts.delete(wid); continue; }   // (gone, running, empty, or its poster is not the host any more: the card is the host's)
    out.push({wid, uid: w.uid, name: w.name, avatar: w.avatar, frame: w.frame, level: w.level, league: w.league, country: w.country, city: w.city, fee: w.fee, rule: L.rule === "nine" ? "nine" : undefined, n: ps.length, max: L.max, open: ps.length < L.max && !!L.host && L.host.readyState === 1, at: w.at});
  }
  return out.sort((a, b) => (b.open - a.open) || b.at - a.at).slice(0, 30);
}
const muted = u => +u.wmute > Date.now();   // (a timestamp: never `| 0`, it does not fit 32 bits)
Object.assign(routes, {
  "GET /api/world"(req, u) {   // ?after=<id>: what came since (no id: the last 40)
    if (!ubucket(u.id, "wpoll", 12, 6000)) return [429, {error: "slow down"}];
    worldPrune();
    const sp = new URL(req.url, "http://x").searchParams, after = int(sp.get("after"), 1e12), list = after ? WORLD.filter(m => m.id > after) : WORLD.slice(-40);
    if (sp.get("tick")) return {msgs: list.slice(-10).map(worldPub), last: worldSeq, from: WORLD.length ? WORLD[0].id : worldSeq + 1, online: clients.size};   // the home screen's ticker (Dec 19): only the newest lines, no lobby list
    return {tr: !!TRANSLATE_KEY, msgs: list.slice(-60).map(worldPub), lobbies: worldLobbies(), last: worldSeq, from: WORLD.length ? WORLD[0].id : worldSeq + 1, online: clients.size, muted: muted(u)};   // (from: the oldest line still alive: an open window drops what is older)
  },
  async "POST /api/world/translate"(req, u) {   // {id, to}: the line's text in the reader's language: {ok, t, src} or {ok, same}
    const b = await jsonBody(req);
    if (!TRANSLATE_KEY) return [503, {error: "off"}];
    const to = TR_LANGS[String(b.to || "")]; if (!to) return [400, {error: "bad"}];
    const m = WORLD.find(x => x.id === (b.id | 0)); if (!m || m.kind !== "text") return [404, {error: "gone"}];
    const ck = m.id + "|" + to, hit = trCache.get(ck); if (hit) return {ok: true, ...hit};
    if (!ubucket(u.id, "wtr", 8, 6000)) return [429, {error: "slow"}];
    const day = new Date().toISOString().slice(0, 10); if (day !== trDay) { trDay = day; trUsed = 0; }
    if (trUsed + m.text.length > TRANSLATE_DAILY) return [503, {error: "limit"}];
    trUsed += m.text.length;
    let out;
    try {
      const r = await fetch(TRANSLATE_URL, {method: "POST", headers: {"Content-Type": "application/json", "X-goog-api-key": TRANSLATE_KEY}, body: JSON.stringify({q: m.text, target: to, format: "text"}), signal: AbortSignal.timeout(6000)});
      if (!r.ok) { trUsed -= m.text.length; return [502, {error: "fail"}]; }
      const t = ((await r.json()).data || {}).translations || []; if (!t[0] || typeof t[0].translatedText !== "string") { trUsed -= m.text.length; return [502, {error: "fail"}]; }
      const src = String(t[0].detectedSourceLanguage || "").slice(0, 8), same = src.split("-")[0] === to.split("-")[0];
      out = same ? {same: true} : {t: cleanChat(worldText(t[0].translatedText)), src};
    } catch (e) { trUsed -= m.text.length; return [502, {error: "fail"}]; }
    if (trCache.size > 4000) trCache.delete(trCache.keys().next().value);
    trCache.set(ck, out);
    return {ok: true, ...out};
  },
  async "POST /api/world/send"(req, u) {   // {text} or {stk}
    const b = await jsonBody(req);
    if (muted(u)) return [403, {error: "muted"}];
    if (!ubucket(u.id, "wsend", 3, 3000)) return [429, {error: "slow"}];
    if (!ubucket("all", "wflood", 40, 1000)) return [429, {error: "busy"}];   // the whole room: no flood even from many accounts
    let kind = "text", text;
    if (b.stk != null) { kind = "sticker"; text = String(b.stk); if (!WORLD_STK.has(text)) return [400, {error: "bad"}]; }
    else {
      text = cleanChat(worldText(b.text)); if (!text) return [400, {error: "empty"}];
      if (WORLD_CONTACT.test(text)) return [400, {error: "link"}];
      if (u.wlast && u.wlast.t === text && Date.now() - u.wlast.at < 20e3) return {ok: true, dup: true};   // the same line again within 20 s is dropped
      u.wlast = {t: text, at: Date.now()};
    }
    const m = worldAdd(u, kind, text, {});
    return {ok: true, msg: worldPub(m)};
  },
  async "POST /api/world/lobby"(req, u) {   // the host posts his open lobby into the room (his phone must be in it: the lobby lives on his socket)
    if (muted(u)) return [403, {error: "muted"}];
    const b = await jsonBody(req).catch(() => ({}));
    if (b && b.board) {   // the host of an open BOARD room (shashka / chess / mafia) posts it
      const wsb = clients.get(u.id), R = wsb && wsb.broom && brooms.get(wsb.broom);
      if (!R || R.state !== "open" || R.uids[R.host] !== u.id) return [409, {error: "nolobby"}];
      if (!broomFree(R)) return [409, {error: "full"}];
      if (R.wpost && Date.now() - R.wpost < 45e3) return [429, {error: "wait", left: Math.ceil((45e3 - (Date.now() - R.wpost)) / 1000)}];
      if (!ubucket(u.id, "wlobby", 3, 120e3)) return [429, {error: "slow"}];
      R.wpost = Date.now(); R.wid = R.wid || crypto.randomBytes(5).toString("hex");
      worldPosts.set(R.wid, {wid: R.wid, kind: "board", game: R.game, uid: u.id, name: cleanChat(String(u.name || "Player").slice(0, 16)), avatar: u.avatar | 0, frame: u.frame | 0, level: u.level | 0, league: u.league | 0, country: String(u.country || "").slice(0, 3), at: Date.now()});
      return {ok: true, lobbies: worldLobbies()};
    }
    if (b && b.team) {   // the host of an open 2v2 room posts it
      const wst = clients.get(u.id), R = wst && wst.troom && trooms.get(wst.troom);
      if (!R || R.state !== "open" || R.uids[R.host] !== u.id) return [409, {error: "nolobby"}];
      if (!teamFree(R)) return [409, {error: "full"}];
      if (R.wpost && Date.now() - R.wpost < 45e3) return [429, {error: "wait", left: Math.ceil((45e3 - (Date.now() - R.wpost)) / 1000)}];
      if (!ubucket(u.id, "wlobby", 3, 120e3)) return [429, {error: "slow"}];
      R.wpost = Date.now(); R.wid = R.wid || crypto.randomBytes(5).toString("hex");
      worldPosts.set(R.wid, {wid: R.wid, kind: "team", game: "team", uid: u.id, name: cleanChat(String(u.name || "Player").slice(0, 16)), avatar: u.avatar | 0, frame: u.frame | 0, level: u.level | 0, league: u.league | 0, country: String(u.country || "").slice(0, 3), at: Date.now()});
      return {ok: true, lobbies: worldLobbies()};
    }
    const ws = clients.get(u.id), L = ws && ws.lobby && lobbies.get(ws.lobby);
    if (!L || L.host !== ws || L.state !== "open") return [409, {error: "nolobby"}];
    if (L.players.filter(p => seatKept(p)).length >= L.max) return [409, {error: "full"}];
    if (L.wpost && Date.now() - L.wpost < 45e3) return [429, {error: "wait", left: Math.ceil((45e3 - (Date.now() - L.wpost)) / 1000)}];
    if (!ubucket(u.id, "wlobby", 3, 120e3)) return [429, {error: "slow"}];
    L.wpost = Date.now(); L.wid = L.wid || crypto.randomBytes(5).toString("hex");
    worldPosts.set(L.wid, {wid: L.wid, uid: u.id, name: cleanChat(String(u.name || "Player").slice(0, 16)), avatar: u.avatar | 0, frame: u.frame | 0, level: u.level | 0, league: u.league | 0, country: String(u.country || "").slice(0, 3), city: L.city, fee: L.fee, at: Date.now()});
    return {ok: true, lobbies: worldLobbies()};
  },
  async "POST /api/world/join"(req, u) {   // {wid}: "I want into this lobby" -> its code, at once (the owner, Dec 21: "the one who posted the lobby need not give permission, he posted it because he wanted to"); the host can put a player out: bkick / tkick / lkick
    const b = await jsonBody(req);
    if (muted(u)) return [403, {error: "muted"}];
    if (!ubucket(u.id, "wjoin", 5, 5000)) return [429, {error: "slow"}];
    const wid = String(b.wid || "").slice(0, 16), post = worldPosts.get(wid), out = R => !!(R.kicked && R.kicked.has(u.id));   // (why "kicked": an older game reads it as "the lobby is closed")
    if (post && post.kind === "board") {   // a board room
      const R = broomByWid(wid);
      if (!R || R.state !== "open" || !broomHost(R)) return {state: "gone"};
      if (!R.uids.includes(u.id)) {
        if (out(R)) return {state: "gone", why: "kicked"};
        if (!broomFree(R)) return {state: "full"};
        if (R.stake && tcOf(u) < (R.game === "mafia" ? 3 * R.stake : R.stake)) return {state: "coins", need: R.game === "mafia" ? 3 * R.stake : R.stake};   // (not enough table coins for the stake)
      }
      return {state: "in", code: R.code, game: R.game};
    }
    if (post && post.kind === "team") {   // a 2v2 room
      const R = teamByWid(wid);
      if (!R || R.state !== "open" || !teamHost(R)) return {state: "gone"};
      const mine = R.uids.indexOf(u.id);
      if (!(mine >= 0 && !R.gone[mine])) { if (out(R)) return {state: "gone", why: "kicked"}; if (!teamFree(R)) return {state: "full"}; }
      return {state: "in", code: R.code, team: 1};
    }
    const L = post ? lobbyByWid(wid) : null;
    if (!L || L.state !== "open" || !L.host || L.host.readyState !== 1) return {state: "gone"};
    if (!L.players.some(p => p.uid === u.id)) {
      if (out(L)) return {state: "gone", why: "kicked"};
      if (L.players.filter(p => seatKept(p)).length >= L.max) return {state: "full"};
    }
    return {state: "in", code: L.code};
  },
  async "POST /api/world/report"(req, u) {   // {mid}: a player reports a message; three different players within an hour mute its sender for 30 minutes
    worldPrune();
    const b = await jsonBody(req), m = WORLD.find(x => x.id === int(b.mid, 1e12));
    if (!m || m.uid === u.id || !ubucket(u.id, "wrep", 4, 30e3)) return {ok: true};
    const rs = (db.meta.wreports = db.meta.wreports || []);
    if (rs.some(x => x.mid === m.id && x.by === u.id)) return {ok: true};
    rs.push({at: Date.now(), mid: m.id, uid: m.uid, name: m.name, text: m.kind === "text" ? m.text : "[" + m.kind + "]", by: u.id}); if (rs.length > 150) rs.shift();
    const who = new Set(rs.filter(x => x.uid === m.uid && Date.now() - x.at < 3600e3).map(x => x.by));
    const sender = db.users[m.uid]; if (sender && who.size >= 3 && !muted(sender)) { sender.wmute = Date.now() + 30 * 60e3; console.log(`world chat: ${m.uid} muted for 30 minutes (3 reports)`); }
    markDirty(); return {ok: true};
  },
  "GET /api/world/admin"(req) {   // ?key=ADMIN_KEY (or x-admin-key): the room's last messages and the reports
    const k = req.headers["x-admin-key"] || new URL(req.url, "http://x").searchParams.get("key") || "";
    if (!ADMIN_KEY || !safeEq(String(k), ADMIN_KEY)) return [403, {error: "forbidden"}];
    worldPrune();
    return {msgs: WORLD.slice(-100).reverse().map(m => ({...worldPub(m), muted: !!(db.users[m.uid] && muted(db.users[m.uid]))})), lobbies: worldLobbies(), reports: (db.meta.wreports || []).slice(-60).reverse(), voice: (db.meta.vreports || []).slice(-60).reverse().map(x => ({...x, off: vBanned(db.users[x.uid])}))};
  },
  async "POST /api/world/mute"(req) {   // {key, uid, mins}: mins 0 = unmute
    const b = await jsonBody(req), k = req.headers["x-admin-key"] || b.key || "";
    if (!ADMIN_KEY || !safeEq(String(k), ADMIN_KEY)) return [403, {error: "forbidden"}];
    const t = db.users[String(b.uid || "")]; if (!t) return [404, {error: "none"}];
    t.wmute = int(b.mins, 60 * 24 * 365) ? Date.now() + int(b.mins, 60 * 24 * 365) * 60e3 : 0; markDirty(); return {ok: true};
  },
  "GET /admin/world": () => [200, {__html: `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Dunyo chati</title><style>body{font:15px system-ui;background:#0b1226;color:#e8eef7;max-width:820px;margin:16px auto;padding:0 12px}input,button{box-sizing:border-box;margin:4px 0;padding:9px;border-radius:10px;border:1px solid #3b4a74;background:#141d38;color:#fff;font:inherit}button{background:#1f9d4a;border:0;font-weight:700}table{border-collapse:collapse;width:100%;margin:6px 0 16px}td,th{border-bottom:1px solid #26335a;padding:5px 6px;text-align:left;vertical-align:top}small{opacity:.7}.x{background:#b3261e}</style><h2>Dunyo chati</h2><small>Oxirgi xabarlar va shikoyatlar. "Jim qilish" o'yinchini belgilangan vaqtga yozishdan to'xtatadi.</small><br><input id=k type=password placeholder="Admin kalit (ADMIN_KEY)"> <button onclick=go()>Ko'rsatish</button><div id=o></div><script>const H=s=>String(s).replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));async function go(){const r=await fetch('/api/world/admin',{headers:{'x-admin-key':k.value}});if(!r.ok){o.textContent='Xato: '+r.status;return}const j=await r.json();let h='<h3>Xabarlar</h3><table><tr><th>vaqt</th><th>kim</th><th>matn</th><th></th></tr>';for(const m of j.msgs)h+='<tr><td>'+new Date(m.at).toLocaleTimeString()+'</td><td>'+H(m.name)+'<br><small>'+H(m.uid)+(m.muted?' · jim':'')+'</small></td><td>'+(m.kind==='text'?H(m.text):'['+m.kind+']')+'</td><td><button class=x onclick="mute(\\''+H(m.uid)+'\\',1440)">Jim 1 kun</button><button onclick="mute(\\''+H(m.uid)+'\\',0)">Ochish</button></td></tr>';h+='</table><h3>Shikoyatlar</h3><table><tr><th>vaqt</th><th>kim haqida</th><th>matn</th></tr>';for(const x of j.reports)h+='<tr><td>'+new Date(x.at).toLocaleString()+'</td><td>'+H(x.name)+'<br><small>'+H(x.uid)+'</small></td><td>'+H(x.text)+'</td></tr>';h+='</table><h3>Ovozli chat shikoyatlari</h3><small>24 soatda 3 xil oʻyinchi shikoyat qilsa, ovozi oʻzi 1 kunga oʻchadi.</small><table><tr><th>vaqt</th><th>kim haqida</th><th>sabab</th><th></th></tr>';const W={insult:'haqorat',sexual:'uyatsiz gap',hate:'nafrat, tahdid',personal:'shaxsiy maʼlumot soʻradi',other:'boshqa'};for(const x of j.voice||[])h+='<tr><td>'+new Date(x.at).toLocaleString()+'</td><td>'+H(x.name)+'<br><small>'+H(x.uid)+(x.off?' · ovozi oʻchiq':'')+'</small></td><td>'+H(W[x.why]||x.why)+(x.met?'':' <small>(gaplashmagan)</small>')+'</td><td><button class=x onclick="voice(\\''+H(x.uid)+'\\',1440)">Ovozini 1 kunga oʻchirish</button><button onclick="voice(\\''+H(x.uid)+'\\',0)">Ochish</button></td></tr>';o.innerHTML=h+'</table>'}async function voice(uid,mins){await fetch('/api/voice/ban',{method:'POST',headers:{'x-admin-key':k.value,'Content-Type':'application/json'},body:JSON.stringify({uid,mins})});go()}async function mute(uid,mins){await fetch('/api/world/mute',{method:'POST',headers:{'x-admin-key':k.value,'Content-Type':'application/json'},body:JSON.stringify({uid,mins})});go()}</script>`}],
});

store.newTc = TC_START;
const asked = askHandover();
createStore.loadWithRetry(store).then(async loaded => {
  if (loaded) db = Object.assign({users: {}, codes: {}, purchases: {}, meta: {}, clubs: {}, dms: {}, p2p: {}}, loaded);
  db.meta = db.meta || {}; db.clubs = db.clubs || {}; db.dms = db.dms || {}; db.p2p = db.p2p || {}; db.replays = db.replays || {};
  ready = true;
  tcRecover();
  { let n = 0; for (const u of Object.values(db.users)) if ((u.level | 0) > LV_MAX) { u.level = LV_MAX; n++; } if (n) { markDirty(); console.log(`levels: ${n} accounts above ${LV_MAX} set to ${LV_MAX}`); } }
  await takeOver(asked);
  emptyStart = HAND.empty = store.kind === "postgres" && !process.env.ALLOW_EMPTY_DB && Object.keys(db.users).length < (process.env.RENDER ? 1000 : 1); if (emptyStart) console.error("THE DATABASE HAS (ALMOST) NO PLAYERS: is DATABASE_URL the right one?");   // (the live game had 25 850 on Jan 1, 2027)
  setInterval(() => p2pSweep(), 5 * 60e3).unref();
  setInterval(playVoidSweep, +process.env.PLAY_VOID_MS || 30 * 60e3).unref(); setTimeout(playVoidSweep, +process.env.PLAY_VOID_FIRST_MS || 90e3).unref();   // Google Play refunds
  rollWeek();
  if (TG_BOT_TOKEN) { tgCheck(); setInterval(tgCheck, 10 * 60e3).unref(); }
  if (TG_BOT_TOKEN) {   // tell Telegram where to send the payment updates (every start: it is idempotent)
    const base = (process.env.RENDER_EXTERNAL_URL || APP_URL).replace(/\/$/, "");
    if (/^https:/.test(base)) tgApi("setWebhook", {url: base + "/api/tg/webhook", secret_token: TG_HOOK_SECRET, allowed_updates: ["pre_checkout_query", "message", "my_chat_member", "callback_query"], drop_pending_updates: false})
      .then(() => console.log("Telegram webhook set:", base + "/api/tg/webhook")).catch(e => console.error("Telegram setWebhook failed:", e.message));
  }
  server.listen(PORT, () => console.log(`Royal Billiard 8 server on :${PORT} (storage ${store.kind}, ${Object.keys(db.users).length} players, payments ${PADDLE_KEY && PADDLE_TOKEN ? "Paddle" + (PADDLE_SANDBOX ? " sandbox" : "") : STRIPE_KEY ? "Stripe" : "off"})`));
  if (store.window) watchOld().catch(e => console.error("handover:", e.message));
}).catch(e => { console.error("Could not load the database:", e.message); process.exit(1); });
