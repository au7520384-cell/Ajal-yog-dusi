#!/usr/bin/env python3
"""The Ludo chat window as the owner's 5 animated pictures (Dec 11: "5 ta animatsiyali stikerlarni 6 chidagini o'rniga qo'y" = "put the 5 animated
stickers in place of the 6th", the 6th being a picture of our chat window; tools/art/ludo_chat_mockup.gif is one of the four window pictures,
tools/art/ludo_stickers.gif the fifth: his 9 3D stickers).

python3 tools/add_ludo_chat_fx.py     (run once, after tools/add_ludo_chat_art.py; it stops if index.html already has it)

What his pictures show and what this puts in:
  - the window: a gold frame that glows (a light runs round it, a purple neon line around it, flares on two corners), a night-blue ground with
    twinkling stars, a white chat bubble with a little crown, "Chat" in gold letters, a round gold X;
  - the 9 quick phrases as glossy blue keys; 15 emojis in dark keys with a gold edge (his set: the first row of all four pictures, the second of the
    4th); a row of his 9 stickers, each moving in its key (the hand waves, the heart beats, the angry one shakes ...); a dark text box and a green
    key with a paper plane;
  - the animation of his pictures: one key after the other an emoji (or sticker) jumps out big over its key with its own effect (sun rays, tears,
    hearts, a blue ring, "?!", falling tears, fire and steam, gold sparks, flames, a purple swirl, confetti ...); a tapped one jumps out the same way
    and goes to my card;
  - on the card it shows big (an emoji) or as the 3D sticker (it moves as in the window) with the same effect, on every phone of the match.
A sticker goes out as its emoji + U+2060 (an invisible word joiner): the server passes the line on unchanged, a phone without this code shows the
emoji. The window is laid out at a 560 px design size and scaled (--u) to fit the Ludo screen (a 360 px high one too)."""
import os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, "index.html")
s = open(P, encoding="utf-8").read()
if "function lcPop(" in s: sys.exit("index.html already has the new chat window")
if "/*LDST_ART*/" not in s: sys.exit("run tools/add_ludo_chat_art.py first (the stickers)")


def rep(old, new, n=1):
    global s
    c = s.count(old)
    assert c == n, (c, old[:120])
    s = s.replace(old, new)


# ---------------------------------------------------------------- the code
a = s.index("// ---- the chat\nfunction ldChatOpen() {"); b = s.index("// ---- the gift center", a)
CODE = r'''// ---- the chat (the owner, Dec 11 (4): his 5 animated pictures in place of our window: a glowing gold frame, emojis that jump out with their own effect, his 3D stickers)
const LD_EMO = ["😀", "😂", "😍", "😎", "😮", "😢", "😡", "👍", "👏", "🔥", "🤪", "🤦", "❤️", "⭐", "👑"];   // (his pictures: the first row of all four, the second of the 4th)
const LD_STK = [   // his 9 stickers (IMG.ldst_*, tools/add_ludo_chat_art.py); k: the effect, a: how it moves
  {id: "wave", e: "👋", k: "wave", a: "wave"}, {id: "heart", e: "❤️", k: "heart", a: "beat"}, {id: "like", e: "👍", k: "like", a: "bounce"},
  {id: "joy", e: "😂", k: "joy", a: "shake"}, {id: "cool", e: "😎", k: "cool", a: "tilt"}, {id: "love", e: "😍", k: "love", a: "beat"},
  {id: "plead", e: "🥺", k: "plead", a: "wobble"}, {id: "angry", e: "😡", k: "rage", a: "rage"}, {id: "party", e: "🥳", k: "party", a: "bob"}];
const LD_STK_MARK = "⁠";   // a sticker goes out as its emoji + an invisible word joiner: a phone with this code shows the 3D sticker, an older one the emoji
const ldStk = id => (LD_STK.find(x => x.id === id) || LD_STK[0]).e + LD_STK_MARK;
const ldStkOf = m => { m = String(m || ""); if (!m.endsWith(LD_STK_MARK)) return null; const e = m.slice(0, -1); return LD_STK.find(x => x.e === e) || null; };
const LD_EFX = {"😀": "sun", "😂": "joy", "🤣": "joy", "😆": "joy", "😍": "love", "🥰": "love", "😎": "cool", "😮": "wow", "🤔": "wow", "😢": "cry", "😭": "cry", "😡": "rage",
  "👍": "like", "🤝": "like", "👏": "clap", "🔥": "fire", "🤪": "crazy", "🤦": "facepalm", "😅": "facepalm", "❤️": "heart", "💖": "heart", "⭐": "star", "🙏": "star", "🍀": "star",
  "👑": "crown", "👋": "wave", "🥺": "plead", "🥳": "party", "🎉": "party"};
const LD_EANI = {sun: "bounce", joy: "shake", love: "beat", heart: "beat", cool: "tilt", wow: "pulse", cry: "wobble", rage: "rage", like: "bounce", clap: "pulse", fire: "flick",
  crazy: "wobble", facepalm: "tilt", star: "spin", crown: "tilt", wave: "wave", plead: "wobble", party: "bob"};
function lcP(L, x, y, cls, html, ms, vars) {   // one piece of an effect at (x, y) of the layer L, gone after ms
  const e = document.createElement("i"); e.className = "lc-p " + cls; e.style.left = Math.round(x) + "px"; e.style.top = Math.round(y) + "px";
  if (html) e.innerHTML = html; if (vars) for (const k in vars) e.style.setProperty(k, vars[k]);
  L.appendChild(e); setTimeout(() => e.remove(), ms); return e;
}
function lcFx(L, x, y, S, k) {   // an emoji's effect around (x, y); S: the emoji's size
  if (!L) return;
  const R = (a, b) => a + Math.random() * (b - a), px = v => Math.round(v) + "px";
  const glow = (c, w, t) => lcP(L, x, y, "lc-glow", "", t * 1000 + 80, {"--c": c, "--w": px(w), "--t": t + "s"});
  const ring = (c, w, d, t) => lcP(L, x, y + S * 0.3, "lc-ring", "", (t + d) * 1000 + 80, {"--c": c, "--w": px(w), "--d": d + "s", "--t": t + "s", "--r": R(-16, -6).toFixed(0) + "deg"});
  const rays = (c, w, t) => lcP(L, x, y, "lc-rays", "", t * 1000 + 80, {"--c": c, "--w": px(w), "--t": t + "s"});
  const burst = (n, html, rad, t, cls, ex) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R(-0.3, 0.3), r = R(rad * 0.55, rad);
    lcP(L, x, y, "lc-burst " + (cls || ""), typeof html === "function" ? html(i) : html, (t + 0.2) * 1000, {"--dx": px(Math.cos(a) * r), "--dy": px(Math.sin(a) * r), "--r": R(-200, 200).toFixed(0) + "deg", "--t": t + "s", "--d": R(0, 0.12).toFixed(2) + "s", "--s": R(0.6, 1.1).toFixed(2), "--sz": px(S * R(0.13, 0.2)), "font-size": px(S * R(0.2, 0.32)), ...(ex ? ex(i) : {})}); } };
  const rise = (n, html, h, t, cls) => { for (let i = 0; i < n; i++) lcP(L, x + R(-S * 0.4, S * 0.4), y + R(-S * 0.1, S * 0.3), "lc-rise " + (cls || ""), typeof html === "function" ? html(i) : html, (t + 1) * 1000, {"--dx": px(R(-S * 0.6, S * 0.6)), "--h": px(h * R(0.7, 1.2)), "--t": t + "s", "--d": (i * 0.09).toFixed(2) + "s", "--sz": px(S * R(0.08, 0.15)), "font-size": px(S * R(0.22, 0.34))}); };
  const fall = (n, html, h, t, cls) => { for (let i = 0; i < n; i++) lcP(L, x + R(-S * 0.45, S * 0.45), y + R(-S * 0.1, S * 0.2), "lc-fall " + (cls || ""), html, (t + 1) * 1000, {"--dx": px(R(-S * 0.3, S * 0.3)), "--h": px(h * R(0.7, 1.2)), "--t": t + "s", "--d": (i * 0.1).toFixed(2) + "s", "--sz": px(S * R(0.14, 0.22))}); };
  const spk = (n, rad, c) => burst(n, "✦", rad, 0.9, "lc-spk", () => c ? {color: c} : null);
  const CONF = ["#ff3d6e", "#ffd23a", "#3ad1ff", "#7dff6a", "#b46aff", "#ff8a2a"];
  switch (k) {
    case "sun": glow("#ffd84ab0", S * 2.3, 1.1); rays("#ffe27a", S * 2.5, 1.2); spk(8, S * 1.15); break;
    case "joy": glow("#ffcf4a88", S * 2, 1); ring("#ffcf4a", S * 2, 0, 1); ring("#fff0b0", S * 1.5, 0.15, 1);
      for (let i = 0; i < 6; i++) { const sd = i % 2 ? 1 : -1; lcP(L, x + sd * S * 0.35, y, "lc-burst lc-drop", "", 1300, {"--dx": px(sd * R(S * 0.5, S * 1.1)), "--dy": px(R(-S * 0.5, S * 0.3)), "--r": (sd * R(20, 70)).toFixed(0) + "deg", "--t": "1s", "--d": (i * 0.07).toFixed(2) + "s", "--s": "1", "--sz": px(S * R(0.16, 0.24))}); } break;
    case "love": glow("#ff5ab488", S * 2.2, 1.2); ring("#ff6ac8", S * 2, 0, 1.1); rise(8, i => ["❤️", "💖", "💕", "💗"][i % 4], S * 1.4, 1.5); break;
    case "heart": glow("#ff3a5a99", S * 2.2, 1.1); burst(9, i => ["❤️", "💖", "💕"][i % 3], S * 1.2, 1.1); break;
    case "cool": glow("#4ab4ffa0", S * 2.2, 1.1); ring("#5ad0ff", S * 2, 0, 1); ring("#a0e8ff", S * 1.5, 0.12, 1); spk(5, S * 1.05, "#e6f8ff"); break;
    case "wow": glow("#ffd84a77", S * 2, 1); ring("#ffd84a", S * 1.9, 0, 0.9); burst(4, i => ["❓", "❗", "❓", "❗"][i], S * 1, 1.1); break;
    case "cry": glow("#4aa8ff88", S * 2, 1.1); fall(9, "", S * 1.3, 1.1, "lc-drop"); break;
    case "rage": glow("#ff3a0acc", S * 2.3, 1.2); rise(7, "🔥", S * 1, 1.1); lcP(L, x - S * 0.45, y + S * 0.1, "lc-burst", "💨", 1300, {"--dx": px(-S * 0.7), "--dy": "0px", "--t": "1s", "--s": "1.3", "font-size": px(S * 0.36)}); lcP(L, x + S * 0.45, y + S * 0.1, "lc-burst lc-flip", "💨", 1300, {"--dx": px(S * 0.7), "--dy": "0px", "--t": "1s", "--s": "1.3", "font-size": px(S * 0.36)}); break;
    case "like": glow("#ffd84aaa", S * 2.2, 1.1); rays("#fff0a0", S * 2.4, 1.1); spk(9, S * 1.2, "#fff3a0"); break;
    case "clap": glow("#ffd84a88", S * 2, 1); burst(10, i => i % 2 ? "✨" : "✦", S * 1.25, 0.9, "lc-spk"); ring("#ffe27a", S * 1.8, 0.1, 0.9); break;
    case "fire": glow("#ff7a1acc", S * 2.2, 1.3); rise(12, "", S * 1.3, 1.1, "lc-emb"); break;
    case "crazy": glow("#c06aff88", S * 2, 1.1); ring("#c06aff", S * 2, 0, 1); ring("#ff6ae0", S * 1.5, 0.12, 1); burst(5, "💫", S * 1.05, 1.1); break;
    case "facepalm": glow("#9ab4ff55", S * 1.8, 1); burst(3, "💦", S * 0.85, 1); break;
    case "star": glow("#ffe27acc", S * 2.2, 1.1); rays("#fff3a0", S * 2.5, 1.2); burst(8, i => i % 2 ? "⭐" : "✦", S * 1.2, 1, "lc-spk"); break;
    case "crown": glow("#ffd84acc", S * 2.2, 1.1); rays("#ffe27a", S * 2.4, 1.2); spk(10, S * 1.15, "#ffe27a"); break;
    case "wave": glow("#ffd84a66", S * 1.8, 1); burst(5, "✨", S * 1, 1); break;
    case "plead": glow("#ffe7a088", S * 2, 1.1); burst(6, "✨", S * 1.05, 1.1); break;
    case "party": glow("#ff8adc77", S * 2, 1.1); burst(20, "", S * 1.5, 1.3, "lc-conf", i => ({"--c": CONF[i % CONF.length]})); burst(3, "🎉", S * 0.9, 1.1); break;
    default: glow("#ffffff66", S * 1.8, 1); spk(6, S, "#fff");
  }
}
function lcPop(p, tile, big) {   // the window's animation (his pictures): an emoji / a sticker jumps out big over its key with its effect
  const L = p && p.querySelector(".lc-fx"); if (!L || !tile || !tile.isConnected) return;
  let x = tile.offsetWidth / 2, y = tile.offsetHeight / 2, n = tile; while (n && n !== p) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }   // (offsets: the page may be turned)
  const st = tile.dataset.s ? LD_STK.find(q => q.id === tile.dataset.s) : null, e = tile.dataset.m, k = st ? st.k : LD_EFX[e] || "star", a = st ? st.a : LD_EANI[k] || "pulse";
  const S = tile.offsetHeight * (big ? 2.5 : 2.1);
  lcP(L, x, y, "lc-big", st ? `<img class="lca-${a}" src="${IMG["ldst_" + st.id]}" alt="">` : `<b class="lca-${a}">${e}</b>`, 1350, {"--S": Math.round(S) + "px"});
  lcFx(L, x, y - S * 0.14, S * 0.6, k);
  tile.classList.add("lit"); clearTimeout(tile._lt); tile._lt = setTimeout(() => tile.classList.remove("lit"), 1150);
}
function ldStkWarm() { if (ldStkWarm.done) return; ldStkWarm.done = 1; LD_STK.forEach(x => { const i = new Image(); i.src = IMG["ldst_" + x.id]; }); }   // (a match starts: the stickers are ready when one comes)
function ldChatOpen() {
  if (!ldSoc() || !LDU.G) return; ldStkWarm();
  const plane = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.6 10.9 20.4 3.3c.9-.4 1.7.5 1.3 1.3l-7.6 17.8c-.4.9-1.7.8-1.9-.1l-1.7-6.9-6.9-1.7c-.9-.2-1-1.5-.1-1.9z" fill="#fff"/><path d="M10.6 13.4 20.8 3.7" stroke="#16862f" stroke-width="1.7" stroke-linecap="round"/></svg>`;
  const p = ldPan(`<div class="lc-sky"></div><i class="lc-fl"></i><i class="lc-fl br"></i>
    <div class="ld-ph"><span class="lc-ic">💬<i>👑</i></span><b class="lc-t">${esc(T("Chat"))}</b><button class="ld-px">✕</button></div>
    <div class="ld-qp">${CHAT.map(c => `<button data-m="${esc(c)}">${esc(T(c))}</button>`).join("")}</div>
    <div class="ld-em">${LD_EMO.map(c => `<button data-m="${esc(c)}"><span>${c}</span></button>`).join("")}</div>
    <div class="lc-st">${LD_STK.map((x, i) => `<button data-s="${x.id}" aria-label="${x.e}"><img class="lca-${x.a}" src="${IMG["ldst_" + x.id]}" alt="" style="animation-delay:-${(i * 0.37 % 1.1).toFixed(2)}s"></button>`).join("")}</div>
    <div class="ld-ty"><input maxlength="40" autocomplete="off" enterkeyhint="send" placeholder="${esc(T("Xabar yozing…"))}"><button aria-label="Send">${plane}</button></div><div class="lc-fx"></div>`);
  p.id = "ldChatP";
  const sky = p.querySelector(".lc-sky"); let h = "";   // the twinkling stars and two soft lights of his pictures' ground
  for (let i = 0; i < 22; i++) h += `<i style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;--z:${(1.5 + Math.random() * 2.5).toFixed(1)}px;--t:${(1.6 + Math.random() * 2.2).toFixed(1)}s;--d:-${(Math.random() * 3).toFixed(1)}s"></i>`;
  sky.innerHTML = h + `<b style="left:8%;top:55%"></b><b style="left:72%;top:8%;--c:#3a7aff"></b>`;
  const send = m => { if (p._go) return; p._go = 1; ldChatSend(m); p._go = 0; };
  p.querySelectorAll(".ld-qp [data-m]").forEach(b => b.onclick = () => { b.classList.add("lit"); send(b.dataset.m); });
  p.querySelectorAll(".ld-em [data-m], .lc-st [data-s]").forEach(b => b.onclick = () => {   // a tapped emoji / sticker jumps out as in his pictures, then goes to my card
    if (p._go) return; p._go = 1; const st = b.dataset.s ? LD_STK.find(x => x.id === b.dataset.s) : null, m = st ? st.e + LD_STK_MARK : b.dataset.m;
    lcPop(p, b, true); try { Snd.pop(); } catch (e) {}
    setTimeout(() => { p._go = 0; if (p.isConnected) send(m); }, 480);
  });
  const inp = p.querySelector("input"), go = () => { const t = inp.value.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40); if (!t) return; inp.value = ""; ldChatSend(t); };
  p.querySelector(".ld-ty button").onclick = go; inp.onkeydown = e => { if (e.key === "Enter") go(); e.stopPropagation(); };
  const de = document.documentElement, fit = () => {   // his window at a 560 px design size, scaled to the Ludo screen (not while a keyboard is up: only the text box shows then)
    if (!p.isConnected) return removeEventListener("resize", fit);
    if (de.classList.contains("igk") || de.classList.contains("osk")) return;
    const ov = $("ldScr"); p.style.setProperty("--u", "1px");
    const u = Math.max(0.5, Math.min(1, (ov.clientHeight - 18) / p.offsetHeight, (ov.clientWidth - 16) / p.offsetWidth));
    p.style.setProperty("--u", u.toFixed(3) + "px");
  };
  fit(); addEventListener("resize", fit);
  p._touch = 0; p.addEventListener("pointerdown", () => { p._touch = performance.now(); }, true);
  const tiles = [...p.querySelectorAll(".ld-em [data-m], .lc-st [data-s]")]; let i = 0;
  const idle = () => {   // one key after the other jumps out (not while a finger is busy or a keyboard is up)
    if (!p.isConnected) return;
    if (!p._go && performance.now() - p._touch > 2200 && document.activeElement !== inp && !de.classList.contains("igk") && !de.classList.contains("osk")) lcPop(p, tiles[i++ % tiles.length], false);
    setTimeout(idle, 1500);
  };
  setTimeout(idle, 650);
}
function ldChatSend(msg) {
  const G = LDU.G; if (!G || !ldSoc()) return;
  if (performance.now() - (ldChatSend.last || 0) < 700) return; ldChatSend.last = performance.now();
  const me = LDU.mode === "online" ? LDU.net.seat : 0;
  ldPanClose(); ldBubble(me, msg, true);
  if (LDU.mode === "online") Net.send({t: "ldchat", msg});
  else {   // the bots answer now and then (as in the billiards); a sticker often gets a sticker back
    const bots = LDU.pl.map((p, s) => p && p.bot && !G.out[s] ? s : -1).filter(s => s > 0), st = ldStkOf(msg);
    const rep = st ? (st.id === "wave" ? [ldStk("wave"), "Salom! 👋"] : Math.random() < 0.6 ? [ldStk(pick(["joy", "cool", "like", "love", "party", st.id]))] : null) : AI_REPLY[msg];
    if (bots.length && (rep || Math.random() < 0.35)) ldBotSay(pick(bots), rep || ["😅", "👍", "😎", "Ha-ha 😂", ldStk("like")], 900 + Math.random() * 900);
  }
}
function ldBubble(s, msg, mine) {   // a speech bubble over a player's card; a lone emoji shows big with its effect, a sticker as his 3D sticker
  const c = ldCardOf(s); if (!c) return; const b = c.querySelector(".ld-bub"); if (!b) return;
  const st = ldStkOf(msg), t = st ? st.e : T(String(msg)), em = !st && !/[\p{L}\p{N}]/u.test(t) && [...t].length <= 4, k = st ? st.k : em ? LD_EFX[t] : null;
  if (st) b.innerHTML = `<img class="lca-${st.a}" src="${IMG["ldst_" + st.id]}" alt="${st.e}">`;
  else if (k) b.innerHTML = `<b class="lca-${LD_EANI[k] || "pulse"}">${esc(t)}</b>`;
  else b.textContent = t;
  b.className = "ld-bub" + (st ? " stk" : k ? " big" : em ? " em" : ""); void b.offsetWidth; b.classList.add("on");
  clearTimeout(b._t); b._t = setTimeout(() => { b.classList.remove("on"); b.classList.add("off"); }, st || k ? 3400 : 3200);
  if (k) setTimeout(() => { if (!b.isConnected || !LDU.on || !b.classList.contains("on")) return; const A = LDU.ava || 60; lcFx(b, b.offsetWidth / 2, b.offsetHeight / 2, A * (st ? 0.6 : 0.5), k); }, 140);   // (in the bubble: the glows and rings behind the emoji, gone with it)
  const v = st ? st.e : t;
  try { if (STK_VOX[v] && !(LDU.pl[s] && LDU.pl[s].bot)) Snd.stk(v); else Snd.pop(); } catch (e) {}
}
'''
s = s[:a] + CODE + s[b:]

# a match starts: the stickers are loaded ahead (a bot or another phone may send one before I open the window)
rep("  ldFwStop(1); try { Snd.fwWarm(); } catch (e) {}", "  ldFwStop(1); try { Snd.fwWarm(); } catch (e) {} try { ldStkWarm(); } catch (e) {}")
# the bots use the stickers too
rep('if (LD_NICE.has(id)) { if (Math.random() < 0.75) ldBotSay(s, ["Rahmat! 🙏", "😍", "👍", "Qoyil! 🔥"], wait); return; }',
    'if (LD_NICE.has(id)) { if (Math.random() < 0.75) ldBotSay(s, ["Rahmat! 🙏", "😍", "👍", "Qoyil! 🔥", ldStk("love"), ldStk("heart")], wait); return; }')
rep('else ldBotSay(s, ["😡", "Ha-ha 😂", "Voy! 😮", "😢"], wait);', 'else ldBotSay(s, ["😡", "Ha-ha 😂", "Voy! 😮", "😢", ldStk("angry"), ldStk("plead")], wait);')
rep('if (bb && r < 0.3) ldBotSay(by, ["Ha-ha 😂", "😎", "Kechirasiz 😅"], 1300);', 'if (bb && r < 0.3) ldBotSay(by, ["Ha-ha 😂", "😎", "Kechirasiz 😅", ldStk("joy"), ldStk("cool")], 1300);')

# ---------------------------------------------------------------- the look
rep('html.igk #ldChatP .ld-qp,html.igk #ldChatP .ld-em,html.osk #ldChatP .ld-qp,html.osk #ldChatP .ld-em{display:none}',
    'html.igk #ldChatP .ld-qp,html.igk #ldChatP .ld-em,html.osk #ldChatP .ld-qp,html.osk #ldChatP .ld-em,html.igk #ldChatP .lc-st,html.osk #ldChatP .lc-st,html.igk #ldChatP .lc-fx,html.osk #ldChatP .lc-fx{display:none}')
CSS = r'''
/* the chat window as the owner's 5 animated pictures (Dec 11 (4), tools/add_ludo_chat_fx.py): sizes in --u (1px at the 560 px design size, less on a small screen) */
@property --lca{syntax:"<angle>";inherits:false;initial-value:0deg}
#ldScr #ldChatP{--u:1px;width:calc(560 * var(--u));max-width:calc(100% - 16px);max-height:none;overflow:visible;padding:calc(9 * var(--u)) calc(14 * var(--u)) calc(14 * var(--u));border-radius:calc(22 * var(--u));border:calc(3 * var(--u)) solid transparent;
  background:radial-gradient(70% 60% at 12% 0%,#6a46e655,#0000 70%) padding-box,radial-gradient(70% 60% at 100% 100%,#2a6aff44,#0000 70%) padding-box,linear-gradient(170deg,#2a2590,#191370 45%,#0d0a3c) padding-box,
    linear-gradient(135deg,#fff6c4,#ffcd45 20%,#b8740c 42%,#ffe68a 60%,#c98a12 80%,#fff0a8) border-box;
  box-shadow:0 0 0 1px #6a4000,0 0 calc(12 * var(--u)) #ffbf4d99,0 0 calc(30 * var(--u)) #8a4cffaa,0 0 calc(56 * var(--u)) #3a6aff55,0 14px 40px #000c,inset 0 0 calc(20 * var(--u)) #6a5aff44}
#ldScr #ldChatP::before{content:"";position:absolute;inset:calc(-3 * var(--u));border-radius:inherit;padding:calc(3 * var(--u));pointer-events:none;z-index:3;
  background:conic-gradient(from var(--lca),#0000 0 60%,#fff0 63%,#fffbe0 69%,#ffd34a 73%,#0000 80% 100%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;animation:lcSweep 3.2s linear infinite}
#ldScr #ldChatP::after{content:"";position:absolute;inset:calc(-8 * var(--u));border-radius:calc(28 * var(--u));border:calc(2 * var(--u)) solid #c39aff99;box-shadow:0 0 calc(10 * var(--u)) #a46aff,inset 0 0 calc(8 * var(--u)) #a46aff88;pointer-events:none;animation:lcNeon 2.4s ease-in-out infinite}
@keyframes lcSweep{to{--lca:360deg}}
@keyframes lcNeon{50%{opacity:.4;box-shadow:0 0 calc(4 * var(--u)) #a46aff,inset 0 0 calc(3 * var(--u)) #a46aff88}}
#ldChatP .lc-sky{position:absolute;inset:0;border-radius:calc(19 * var(--u));overflow:hidden;pointer-events:none;z-index:0}
#ldChatP .lc-sky i{position:absolute;width:var(--z);height:var(--z);border-radius:50%;background:radial-gradient(circle,#fff 0 35%,#b8c8ff00 70%);opacity:.15;animation:lcTw var(--t) ease-in-out var(--d) infinite}
#ldChatP .lc-sky b{position:absolute;width:calc(150 * var(--u));height:calc(150 * var(--u));border-radius:50%;background:radial-gradient(circle,var(--c,#9a5aff) 0,#0000 65%);opacity:.3;animation:lcBok 5s ease-in-out infinite alternate}
@keyframes lcTw{50%{opacity:1;transform:scale(1.7)}}
@keyframes lcBok{to{transform:translate(calc(30 * var(--u)),calc(-14 * var(--u))) scale(1.2);opacity:.45}}
#ldChatP .lc-fl{position:absolute;left:calc(-24 * var(--u));top:calc(-24 * var(--u));width:calc(48 * var(--u));height:calc(48 * var(--u));pointer-events:none;z-index:4;
  background:radial-gradient(circle,#fff 0 7%,#ffe9a0b0 13%,#0000 34%),linear-gradient(90deg,#0000 0 46%,#fffc 50%,#0000 54%),linear-gradient(0deg,#0000 0 47%,#fff9 50%,#0000 53%);
  -webkit-mask:radial-gradient(circle,#000 25%,#0000 70%);mask:radial-gradient(circle,#000 25%,#0000 70%);animation:lcFlare 2.8s ease-in-out infinite}
#ldChatP .lc-fl.br{left:auto;top:auto;right:calc(-24 * var(--u));bottom:calc(-24 * var(--u));animation-delay:-1.4s}
@keyframes lcFlare{0%,100%{opacity:.45;transform:scale(.7) rotate(0)}50%{opacity:1;transform:scale(1.15) rotate(45deg)}}
#ldScr #ldChatP .ld-ph{position:relative;z-index:2;height:calc(40 * var(--u));margin:0 0 calc(7 * var(--u));gap:calc(9 * var(--u));text-shadow:none}
#ldChatP .lc-ic{position:relative;font-size:calc(28 * var(--u));line-height:1;filter:drop-shadow(0 2px 2px #0009);margin-left:calc(4 * var(--u))}
#ldChatP .lc-ic i{position:absolute;left:calc(-5 * var(--u));top:calc(-11 * var(--u));font-size:calc(16 * var(--u));font-style:normal;transform:rotate(-20deg);animation:lcCrown 2.6s ease-in-out infinite}
@keyframes lcCrown{50%{transform:rotate(-8deg) translateY(calc(-2 * var(--u)))}}
#ldChatP .lc-t{font:900 calc(30 * var(--u))/1 var(--fh,system-ui);letter-spacing:.5px;-webkit-text-stroke:calc(1.2 * var(--u)) #9a5200;paint-order:stroke fill;background:linear-gradient(#fffbe0,#ffe066 35%,#ffb71c 62%,#e8890c);-webkit-background-clip:text;background-clip:text;color:#0000;filter:drop-shadow(0 calc(2 * var(--u)) 0 #7a3c00) drop-shadow(0 0 calc(6 * var(--u)) #ffb84d88)}
#ldScr #ldChatP .ld-px{width:calc(36 * var(--u));height:calc(36 * var(--u));margin-left:auto;font:900 calc(17 * var(--u))/1 system-ui;border:calc(2 * var(--u)) solid #fff3b0;background:radial-gradient(circle at 40% 30%,#fff6c0,#ffd03a 45%,#d48c0c);color:#3a1d00;box-shadow:0 0 0 1px #7a4a00,0 3px 6px #0008,0 0 10px #ffc84a99}
#ldScr #ldChatP .ld-qp{position:relative;z-index:2;gap:calc(7 * var(--u))}
#ldScr #ldChatP .ld-qp button{height:calc(33 * var(--u));padding:0 calc(6 * var(--u));border-radius:calc(12 * var(--u));border:calc(1.5 * var(--u)) solid #9aa8ffa0;background:linear-gradient(#5858ea,#3230bc 48%,#241d90 52%,#1c1670);
  box-shadow:inset 0 1px 0 #ffffff80,inset 0 -2px 4px #0006,0 2px 5px #000a,0 0 8px #5a6aff55;font:800 calc(14.5 * var(--u))/1 system-ui;color:#fff;text-shadow:0 1px 2px #000a;transition:box-shadow .15s,border-color .15s}
#ldScr #ldChatP .ld-qp button:active,#ldScr #ldChatP .ld-qp button.lit{transform:scale(.96);border-color:#ffd34a;background:linear-gradient(#6464f0,#3834c8 48%,#2a2298 52%,#201878);box-shadow:inset 0 1px 0 #fff8,0 0 0 1px #ffd34a,0 0 14px #ffcf4a}
#ldScr #ldChatP .ld-em{position:relative;z-index:2;display:flex;flex-wrap:wrap;justify-content:center;gap:calc(5 * var(--u));margin-top:calc(9 * var(--u))}
#ldScr #ldChatP .ld-em button{flex:none;width:calc((100% - 40 * var(--u)) / 9);height:calc(46 * var(--u));padding:0;border-radius:calc(11 * var(--u));border:calc(1.5 * var(--u)) solid #ffcf5acc;background:linear-gradient(#2e2884,#161150);
  box-shadow:inset 0 1px 0 #ffffff40,inset 0 -3px 6px #0007,0 2px 4px #0009;font-size:calc(28 * var(--u));line-height:1;display:flex;align-items:center;justify-content:center;overflow:visible;transition:box-shadow .2s,border-color .2s}
#ldScr #ldChatP .ld-em button span{filter:drop-shadow(0 2px 2px #0008)}
#ldScr #ldChatP .lc-st{position:relative;z-index:2;display:flex;justify-content:center;gap:calc(5 * var(--u));margin-top:calc(8 * var(--u))}
#ldScr #ldChatP .lc-st button{flex:none;width:calc((100% - 40 * var(--u)) / 9);height:calc(54 * var(--u));padding:calc(3 * var(--u));border-radius:calc(12 * var(--u));border:calc(1.5 * var(--u)) solid #c9a0ffa0;background:radial-gradient(circle at 50% 35%,#5c3ad8,#2a1a7a 72%);
  box-shadow:inset 0 1px 0 #ffffff50,0 2px 5px #000a,0 0 8px #a06aff55;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:box-shadow .2s,border-color .2s}
#ldScr #ldChatP .lc-st img{display:block;max-width:100%;max-height:100%;filter:drop-shadow(0 2px 2px #0008)}
#ldScr #ldChatP .ld-em button:active,#ldScr #ldChatP .lc-st button:active{transform:scale(.92)}
#ldScr #ldChatP .ld-em button.lit,#ldScr #ldChatP .lc-st button.lit{border-color:#fff3b0;box-shadow:0 0 0 calc(2 * var(--u)) #ffd34a,0 0 16px #ffcf4a,inset 0 0 10px #ffcf4a88}
#ldScr #ldChatP .ld-ty{position:relative;z-index:2;margin-top:calc(9 * var(--u));gap:calc(8 * var(--u))}
#ldScr #ldChatP .ld-ty input{height:calc(42 * var(--u));box-sizing:border-box;border-radius:calc(14 * var(--u));border:calc(1.5 * var(--u)) solid #8a7aff88;background:linear-gradient(#07051e,#130f3a);box-shadow:inset 0 2px 6px #000c;font:600 calc(16 * var(--u))/1 system-ui;padding:0 calc(14 * var(--u))}
#ldScr #ldChatP .ld-ty input::placeholder{color:#b8b4e8aa}
#ldScr #ldChatP .ld-ty button{width:calc(60 * var(--u));height:calc(42 * var(--u));border-radius:calc(13 * var(--u));border:calc(1.5 * var(--u)) solid #c0ffb8;background:linear-gradient(#80f27e,#26c63e 50%,#0f8a26);box-shadow:inset 0 1px 0 #ffffffa0,0 3px 0 #0a5a18,0 0 10px #3aff6a66;display:flex;align-items:center;justify-content:center;padding:0}
#ldScr #ldChatP .ld-ty button svg{width:calc(25 * var(--u));height:calc(25 * var(--u));filter:drop-shadow(0 1px 1px #0006)}
#ldChatP .lc-fx{position:absolute;inset:0;z-index:5;pointer-events:none;overflow:visible}
/* the effects (in the window and around a card's bubble) */
#ldScr .lc-p{position:absolute;transform:translate(-50%,-50%);pointer-events:none;font-style:normal;line-height:1;white-space:nowrap}
#ldScr .lc-big{font-size:var(--S);z-index:3;animation:lcBig 1.3s cubic-bezier(.2,1.2,.4,1) forwards;filter:drop-shadow(0 6px 8px #000b) drop-shadow(0 0 10px #fff5)}
#ldScr .lc-big>*{display:block;font-style:normal}
#ldScr .lc-big img{width:var(--S);height:auto}
@keyframes lcBig{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}16%{opacity:1;transform:translate(-50%,-64%) scale(1.12)}28%{transform:translate(-50%,-62%) scale(1)}80%{opacity:1;transform:translate(-50%,-62%) scale(1)}100%{opacity:0;transform:translate(-50%,-50%) scale(.45)}}
#ldScr .lc-glow,#ldScr .lc-ring,#ldScr .lc-rays{z-index:-1}
#ldScr .lc-glow{width:var(--w);height:var(--w);border-radius:50%;background:radial-gradient(circle,var(--c) 0,var(--c) 16%,#0000 66%);opacity:0;animation:lcGlow var(--t,1.1s) ease-out forwards}
@keyframes lcGlow{0%{opacity:0;transform:translate(-50%,-50%) scale(.3)}25%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(-50%,-50%) scale(1.2)}}
#ldScr .lc-ring{width:var(--w);height:calc(var(--w) * .38);border-radius:50%;border:3px solid var(--c);box-shadow:0 0 8px var(--c),inset 0 0 8px var(--c);opacity:0;animation:lcRing var(--t,1s) ease-out var(--d,0s) forwards}
@keyframes lcRing{0%{opacity:0;transform:translate(-50%,-50%) rotate(var(--r)) scale(.35)}30%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) rotate(calc(var(--r) + 25deg)) scale(1.15)}}
#ldScr .lc-rays{width:var(--w);height:var(--w);border-radius:50%;background:repeating-conic-gradient(var(--c) 0 5deg,#0000 7deg 22.5deg);-webkit-mask:radial-gradient(circle,#0000 22%,#000 32%,#000 46%,#0000 70%);mask:radial-gradient(circle,#0000 22%,#000 32%,#000 46%,#0000 70%);opacity:0;animation:lcRays var(--t,1.2s) ease-out forwards}
@keyframes lcRays{0%{opacity:0;transform:translate(-50%,-50%) rotate(0) scale(.4)}25%{opacity:.95}100%{opacity:0;transform:translate(-50%,-50%) rotate(70deg) scale(1.1)}}
#ldScr .lc-burst{opacity:0;animation:lcBurst var(--t,1s) cubic-bezier(.15,.7,.4,1) var(--d,0s) forwards}
@keyframes lcBurst{0%{opacity:1;transform:translate(-50%,-50%) scale(.3) rotate(0)}70%{opacity:1}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(var(--s,1)) rotate(var(--r,0deg))}}
#ldScr .lc-rise{opacity:0;animation:lcRise var(--t,1.4s) ease-out var(--d,0s) forwards}
@keyframes lcRise{0%{opacity:0;transform:translate(-50%,-50%) scale(.3)}15%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% - var(--h))) scale(.85)}}
#ldScr .lc-fall{opacity:0;animation:lcFall var(--t,1.1s) cubic-bezier(.5,0,.9,.6) var(--d,0s) forwards}
@keyframes lcFall{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}12%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--h))) scale(.8)}}
#ldScr .lc-drop{width:calc(var(--sz) * .72);height:var(--sz);border-radius:50% 50% 50% 50%/62% 62% 38% 38%;background:radial-gradient(circle at 38% 62%,#effbff 0 12%,#5ac4ff 40%,#1a72e0 82%);box-shadow:0 0 6px #5ac4ff}
#ldScr .lc-conf{width:calc(var(--sz) * .5);height:var(--sz);border-radius:2px;background:var(--c)}
#ldScr .lc-emb{width:var(--sz);height:var(--sz);border-radius:50%;background:radial-gradient(circle,#fff6c0,#ffb02a 45%,#ff5a0a00 72%)}
#ldScr .lc-spk{color:#fff6b0;text-shadow:0 0 6px #ffd34a,0 0 12px #ffb02a}
#ldScr .lc-flip{scale:-1 1}
/* how an emoji / a sticker moves (in the window's keys, when it jumps out, on a card) */
#ldScr .lca-beat{animation:lcBeat 1s ease-in-out infinite}
@keyframes lcBeat{0%,100%{transform:scale(1)}15%{transform:scale(1.16)}30%{transform:scale(.98)}45%{transform:scale(1.1)}60%{transform:scale(1)}}
#ldScr .lca-shake{animation:lcShake .5s ease-in-out infinite}
@keyframes lcShake{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(8deg) translateY(-3%)}}
#ldScr .lca-wave{transform-origin:78% 88%;animation:lcWave .9s ease-in-out infinite}
@keyframes lcWave{0%,100%{transform:rotate(-12deg)}50%{transform:rotate(14deg)}}
#ldScr .lca-bounce{animation:lcBounce .8s cubic-bezier(.3,0,.5,1) infinite}
@keyframes lcBounce{0%,100%{transform:translateY(0) scale(1,1)}40%{transform:translateY(-12%) scale(.96,1.04)}70%{transform:translateY(0) scale(1.06,.94)}}
#ldScr .lca-tilt{animation:lcTilt 1.6s ease-in-out infinite}
@keyframes lcTilt{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(7deg) scale(1.05)}}
#ldScr .lca-rage{animation:lcRage .18s linear infinite}
@keyframes lcRage{0%,100%{transform:translate(-3%,0) rotate(-2deg)}50%{transform:translate(3%,1%) rotate(2deg)}}
#ldScr .lca-wobble{animation:lcWob 1.1s ease-in-out infinite}
@keyframes lcWob{0%,100%{transform:rotate(0) scale(1)}25%{transform:rotate(-9deg) scale(1.04)}75%{transform:rotate(9deg) scale(1.04)}}
#ldScr .lca-flick{transform-origin:50% 90%;animation:lcFlick .35s ease-in-out infinite alternate}
@keyframes lcFlick{from{transform:scale(1,1) skewX(-3deg)}to{transform:scale(.95,1.09) skewX(3deg)}}
#ldScr .lca-pulse{animation:lcPulse .5s ease-in-out infinite}
@keyframes lcPulse{50%{transform:scale(1.13)}}
#ldScr .lca-bob{animation:lcBob 1s ease-in-out infinite}
@keyframes lcBob{0%,100%{transform:translateY(0) rotate(-6deg)}50%{transform:translateY(-8%) rotate(6deg)}}
#ldScr .lca-spin{animation:lcSpin 1.4s ease-in-out infinite}
@keyframes lcSpin{0%,100%{transform:scale(1) rotate(0)}50%{transform:scale(1.12) rotate(18deg)}}
/* a card's bubble: a lone emoji big, a sticker as his 3D sticker (no white box) */
#ldScr .ld-bub.big,#ldScr .ld-bub.stk{background:none;box-shadow:none;padding:0;top:calc(var(--ava) * -.12);left:calc(var(--ava) * .5);max-width:none}
#ldScr .ld-card.rt .ld-bub.big,#ldScr .ld-card.rt .ld-bub.stk{left:auto;right:calc(var(--ava) * .5)}
#ldScr .ld-bub.big::before,#ldScr .ld-bub.stk::before{display:none}
#ldScr .ld-bub.big{width:calc(var(--ava) * .92);height:calc(var(--ava) * .92);display:flex;align-items:center;justify-content:center}
#ldScr .ld-bub.big b{display:block;font-size:calc(var(--ava) * .8);line-height:1;filter:drop-shadow(0 4px 6px #000b)}
#ldScr .ld-bub.stk{width:calc(var(--ava) * 1.15);height:calc(var(--ava) * 1.05)}
#ldScr .ld-bub.stk img{display:block;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 5px 8px #000b)}'''
rep('#ldScr .ld-bub.em{font-size:calc(var(--ava) * .42);padding:2px 8px;line-height:1.1}', '#ldScr .ld-bub.em{font-size:calc(var(--ava) * .42);padding:2px 8px;line-height:1.1}' + CSS)
open(P, "w", encoding="utf-8").write(s)
print("index.html: the new chat window")
