#!/usr/bin/env python3
"""Builds the Yandex Games version from web/ into dist-yandex/ and neon-tower-yandex.zip.

Every text patch must match exactly once (or the stated number of times), so a change
in web/ that would silently skip a fix stops the build instead.
"""
import json
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WEB, SRC = ROOT / "web", ROOT / "yandex"
OUT, ZIP = ROOT / "dist-yandex", ROOT / "neon-tower-yandex.zip"


def patch(name, old, new, count=1):
    path = OUT / name
    text = path.read_text(encoding="utf-8")
    found = text.count(old)
    if found != count:
        sys.exit(f"{name}: expected {count} match(es), found {found}: {old[:90]!r}")
    path.write_text(text.replace(old, new), encoding="utf-8")


def cut(name, pattern, new="", count=1):
    path = OUT / name
    text, found = re.subn(pattern, lambda m: new, path.read_text(encoding="utf-8"), flags=re.S)
    if found != count:
        sys.exit(f"{name}: expected {count} match(es), found {found}: /{pattern[:90]}/")
    path.write_text(text, encoding="utf-8")


def check_translations():
    script = """
      globalThis.window = globalThis;
      require(process.argv[1]);
      const en = YX.data.en, problems = [];
      for (const code of YX.codes) {
        const d = YX.data[code];
        for (const key of Object.keys(en)) if (d[key] === undefined || d[key] === '') problems.push(code + ': ' + key);
        for (const key of Object.keys(d)) if (en[key] === undefined) problems.push(code + ': extra ' + key);
        if (d.names.length !== 40) problems.push(code + ': ' + d.names.length + ' hero names');
        if (d.bosses.length !== 10) problems.push(code + ': ' + d.bosses.length + ' boss names');
        for (const key of Object.keys(en)) if (typeof en[key] === 'string') {
          const marks = s => (String(s).match(/\\{\\w+\\}/g) || []).sort().join();
          if (marks(d[key]) !== marks(en[key])) problems.push(code + ': placeholders in ' + key);
        }
      }
      console.log(JSON.stringify(problems));
    """
    out = subprocess.run(["node", "-e", script, str(SRC / "i18n.js")], capture_output=True, text=True, check=True).stdout
    problems = json.loads(out)
    if problems:
        sys.exit("Translation problems:\n  " + "\n  ".join(problems))


def copy_files():
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(WEB, OUT, ignore=shutil.ignore_patterns("original", "README*", ".*"))
    for name in ("i18n.js", "boot.js", "yandex.js", "look.js", "yandex.css", "look.css", "fonts.css"):
        shutil.copy(SRC / name, OUT / name)
    shutil.copytree(SRC / "fonts", OUT / "fonts")
    shutil.copytree(SRC / "art", OUT / "art")


def patch_html():
    name = "index.html"
    cut(name, r"<!-- =+ SEO / Social sharing meta tags =+ -->.*?(?=<!-- Mobile browser chrome)")
    cut(name, r"<!-- Favicon .*?(?=<link rel=\"stylesheet\")",
        '<link rel="icon" href="assets/generated/hero-00.png">\n<script src="/sdk.js"></script>\n')
    patch(name, '<link rel="stylesheet" href="legacy.css"><link rel="stylesheet" href="modern.css">',
          '<link rel="stylesheet" href="fonts.css"><link rel="stylesheet" href="legacy.css">'
          '<link rel="stylesheet" href="modern.css"><link rel="stylesheet" href="yandex.css"><link rel="stylesheet" href="look.css">')
    cut(name, r'<aside class="desktop-note desktop-left">.*?</aside><aside class="desktop-note desktop-right">.*?</aside>')
    cut(name, r'  <div id="reaction-bar">.*?<div id="reaction-fx-layer"></div>\n')
    cut(name, r'      <div class="setting-row"><span id="lbl-sett-voice">.*?</div>\n')
    cut(name, r'    <div id="lead-name-box".*?(?=    <div id="lead-items-container">)')
    patch(name, "+10,000 🪙", "+10,000 ◉")
    cut(name, r'<script defer src="tower-course\.js"></script>.*<script defer src="modern-ui\.js"></script>',
        '<div id="yx-loader" aria-hidden="true"><i></i></div>\n'
        '<script src="i18n.js"></script>\n<script src="boot.js"></script>')


def patch_engine():
    name = "engine.js"
    cut(name, r"const firebaseConfig = \{.*?\};", "const firebaseConfig = {};")
    heroes = "\n".join(f'  {i}: "assets/generated/hero-{i:02d}.png",' for i in range(40))
    cut(name, r"const HERO_ART = \{.*?\n\};", "const HERO_ART = {\n" + heroes + "\n};")
    # photographs and recorded reaction clips are not part of this build
    cut(name, r"const WINDOW_SKY_SOURCES = \[.*?\];", "const WINDOW_SKY_SOURCES = [];")
    patch(name, "function drawWallWindows(theme) {\n", "function drawWallWindows(theme) {\n  if (!WINDOW_SKY_IMAGES.length) return;\n")
    for const in ("REAL_LAUGH_CLIPS", "REAL_FIRE_CLIPS"):
        cut(name, rf"const {const} = \[.*?\];", f"const {const} = [];")
    for const in ("REAL_ANGRY_CLIP", "REAL_CLAP_CLIP", "REAL_WOW_CLIP"):
        cut(name, rf'const {const} = "[^"]*";', f'const {const} = "";')
    cut(name, r"  decodeAngryBuffer\(\);\n  decodeClapBuffer\(\);\n  decodeWowBuffer\(\);\n  decodeLaughBuffers\(\);\n  decodeFireBuffers\(\);\n")
    # texts drawn on the canvas
    patch(name, 'ctx.fillText("0 - START FLOOR", px + 45, py + 18);',
          'ctx.fillText("0 · " + YX.t("start"), px + 45, py + 18, p.w - 55);')
    patch(name, 'ctx.fillText("★ BOOST", px + p.w - 65, py + 16); }',
          'ctx.textAlign = "right"; ctx.fillText("★ " + YX.t("boost"), px + p.w - 8, py + 16, 90); ctx.textAlign = "left"; }')
    # collectible coins on the platforms use the game's coin picture
    cut(name, r'      ctx\.fillStyle = "#f1c40f"; ctx\.beginPath\(\); ctx\.arc\(0, 0, 9,[^\n]*\n[^\n]*\n[^\n]*ctx\.fillText\("\$", 0, 0\.5\);\n',
        '      if (YX.coin.naturalWidth) ctx.drawImage(YX.coin, -12, -12, 24, 24);\n')
    patch(name, "ctx.fillText(zoneText, VIEW_W / 2, 135);", "ctx.fillText(zoneText, VIEW_W / 2, 135, VIEW_W - 16);")
    patch(name, "ctx.fillText(comboText, VIEW_W / 2, 175);", "ctx.fillText(comboText, VIEW_W / 2, 175, VIEW_W - 16);")
    # the coin emoji is an empty box on many Windows and Android devices
    patch(name, 'spinCtx.fillText("🪙" + spinSlices[i].val', 'spinCtx.fillText("◉ " + spinSlices[i].val')
    patch(name, "showMsg(`${t.youWon} 🪙${won}!`, \"🎉\")", "showMsg(YX.t(\"won\", { n: won.toLocaleString(YX.locale()) }), \"🎉\")")
    patch(name, 'if (totalCoins < REVIVE_COST) { showMsg(t.notEnough, "🪙"); return; }',
          'if (totalCoins < REVIVE_COST) { showMsg(t.notEnough, "◉"); return; }')
    patch(name, 'reward.toLocaleString() + " 🪙"', 'reward.toLocaleString() + " ◉"')
    patch(name, 'okBtn.innerText = "OK";', 'okBtn.innerText = YX.t("ok");')
    # resizing must use the replacement fit function, and a paused ad must stay silent
    patch(name, 'window.addEventListener("resize", fitGameToScreen);', 'window.addEventListener("resize", () => fitGameToScreen());')
    patch(name, 'window.addEventListener("orientationchange", fitGameToScreen);', 'window.addEventListener("orientationchange", () => fitGameToScreen());')
    patch(name, "if (settings.music && audioCtx && audioCtx.state === 'suspended') audioCtx.resume();",
          "if (settings.music && audioCtx && audioCtx.state === 'suspended' && !window.__sdkAdPaused) audioCtx.resume();")


def patch_hero_prices():
    """The owner's choice: every hero costs ten times the price in web/."""
    path = OUT / "engine.js"
    text = path.read_text(encoding="utf-8")
    block = re.search(r"const HEROES = \[.*?\n\];", text, re.S)
    if not block:
        sys.exit("engine.js: hero list not found")
    heroes, found = re.subn(r"coins: (\d+)", lambda m: f"coins: {int(m[1]) * 10}", block[0])
    if found != 40:
        sys.exit(f"engine.js: expected 40 hero prices, found {found}")
    path.write_text(text[:block.start()] + heroes + text[block.end():], encoding="utf-8")


def patch_dragon_face():
    # the first boss was drawn without a face
    patch("engine.js", "cx.beginPath(); cx.moveTo(14, -22); cx.lineTo(20, -38); cx.lineTo(6, -24); cx.fill();\n",
          "cx.beginPath(); cx.moveTo(14, -22); cx.lineTo(20, -38); cx.lineTo(6, -24); cx.fill();\n"
          "    cx.fillStyle = boss.eye; cx.shadowColor = boss.eye; cx.shadowBlur = 10 * glow;\n"
          "    cx.beginPath(); cx.ellipse(-11, -6, 5, 3.5, 0.35, 0, Math.PI * 2); cx.ellipse(11, -6, 5, 3.5, -0.35, 0, Math.PI * 2); cx.fill(); cx.shadowBlur = 0;\n"
          "    cx.strokeStyle = boss.c2; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(-13, 9); cx.lineTo(-6, 14); cx.lineTo(0, 9); cx.lineTo(6, 14); cx.lineTo(13, 9); cx.stroke();\n")


def patch_prize_numbers():
    # numbers follow the game's language, not the browser's
    patch("engine.js", "totalCoins.toLocaleString('en-US')", "totalCoins.toLocaleString(YX.locale())", 2)
    patch("engine.js", "replace('{prize}', nextM.prize.toLocaleString())", "replace('{prize}', nextM.prize.toLocaleString(YX.locale()))")


def patch_ui():
    name = "modern-ui.js"
    patch(name, "new Intl.NumberFormat(currentLang==='uz'?'uz-UZ':'en-US')", "new Intl.NumberFormat(YX.locale())")
    cut(name, r"  \$\('desktop-heroes'\)\.innerHTML=.*?\n")
    patch(name, "$('desktop-select-hero').onclick=openShop;", "")
    patch(name, "{ 'btn-left':localizedText('Move left','Chapga yurish'),'btn-right':localizedText('Move right','O‘ngga yurish'),'btn-jump':localizedText('Jump','Sakrash')}",
          "{ 'btn-left':YX.t('moveLeft'),'btn-right':YX.t('moveRight'),'btn-jump':YX.t('jump')}")
    cut(name, r"\$\('preview-hero-perk'\)\.textContent=h\.id===0\?localizedText\(.*?\):h\.perk;",
        "$('preview-hero-perk').textContent=YX.perk(h);")
    patch(name, "localizedText('SPEED','TEZLIK')", "YX.t('speed')")
    patch(name, "localizedText('JUMP','SAKRASH')", "YX.t('jumpStat')")
    patch(name, "localizedText('✓ EQUIPPED','✓ TANLANGAN')", "YX.t('equipped')")
    patch(name, "localizedText('EQUIP HERO','QAHRAMONNI TANLASH')", "YX.t('equip')")
    cut(name, r"toast\(localizedText\('Not enough coins\..*?\)\);", "toast(YX.t('notEnough'));")
    cut(name, r"toast\(h\.name\+localizedText\(' equipped\.',.*?\)\);", "toast(YX.t('selected',{name:h.name}));")
    patch(name, "localizedText('ACTIVE','FAOL')", "YX.t('active')")
    patch(name, "localizedText('UNLOCKED','OCHILGAN')", "YX.t('unlocked')")
    # the collection is rebuilt whenever the language changes
    patch(name, "if(!collectionBuilt){", "if(collectionBuilt!==currentLang){")
    patch(name, 'aria-label="View ${h.name}"', 'aria-label="${h.name}"')
    patch(name, "$('shop-items-container').addEventListener('click',e=>{const card=e.target.closest('[data-hero]');if(card){previewId=+card.dataset.hero;renderPreview();}});collectionBuilt=true;}",
          "$('shop-items-container').onclick=e=>{const card=e.target.closest('[data-hero]');if(card){previewId=+card.dataset.hero;renderPreview();}};collectionBuilt=currentLang;}")
    patch(name, "home.textContent='Back to menu';", "home.textContent=YX.t('menu');")
    # hooks for the look: locked cards, progress towards a hero, a coin beside the jackpot
    patch(name, "if(lock)lock.hidden=ownedHeroes.includes(id);",
          "if(lock)lock.hidden=ownedHeroes.includes(id);card.classList.toggle('locked',!ownedHeroes.includes(id));")
    patch(name, "drawPortrait($('preview-hero'),h.id,0,false,true);",
          "drawPortrait($('preview-hero'),h.id,0,false,true);YX.onPreview?.(h,owned);")
    patch(name, "${labels[0]} · ${money(m.prize)}", "${labels[0]} · ◉ ${money(m.prize)}")


def drop_old_brand_mentions():
    # developer notes only: another game's name has no place inside the upload
    patch("engine.js", "Icy Tower's", "classic tower games'", 2)
    patch("engine.js", "classic Icy Tower touch", "classic touch")
    patch("assets/audio/CREDITS.md", "; no original Icy Tower recording is used", "")
    cut("assets/audio/CREDITS.md", r"These cues are inspired by playful retro platform games\. They are not original Icy Tower sound recordings\.\n?")


def patch_css():
    # fonts ship with the game
    cut("modern.css", r"@import url\('https://fonts\.googleapis\.com/[^']*'\);")
    patch_media("modern.css")
    cut("legacy.css", r"url\('assets/original/[0-9a-f]+\.jpg'\)", "linear-gradient(180deg,#0b2236,#04101a)")


def patch_media(name):
    """One layout for every screen: the compact phone rules always apply, width and height queries are dropped."""
    path = OUT / name
    text = path.read_text(encoding="utf-8")
    result, i, unwrapped, dropped = [], 0, 0, 0
    head = re.compile(r"@media\s*([^{]+)\{")
    while True:
        match = head.search(text, i)
        if not match:
            result.append(text[i:])
            break
        depth, j = 1, match.end()
        while depth:
            depth += {"{": 1, "}": -1}.get(text[j], 0)
            j += 1
        query = match.group(1).replace(" ", "")
        result.append(text[i:match.start()])
        if "prefers-reduced-motion" in query:
            result.append(text[match.start():j])
        elif query in ("(max-width:600px)", "(max-height:780px)"):
            result.append(text[match.end():j - 1])
            unwrapped += 1
        elif query in ("(max-width:1220px)", "(max-width:1000px)", "(max-width:600px)and(max-height:730px)"):
            dropped += 1
        else:
            sys.exit(f"{name}: unexpected media query {query}")
        i = j
    body = "".join(result)
    # viewport units would follow the window, not the fixed stage
    body = body.replace("clamp(52px,15.5vw,70px)", "54px")
    if re.search(r"\d(vw|vh|vmin|vmax)\b", body):
        print(f"note: {name} still uses viewport units:", re.findall(r"[^;{}]*\d(?:vw|vh|vmin|vmax)\b[^;}]*", body))
    path.write_text(body, encoding="utf-8")
    print(f"{name}: {unwrapped} media blocks applied always, {dropped} dropped")


def verify():
    problems = []
    for path in OUT.rglob("*"):
        if path.suffix not in (".js", ".css", ".html"):
            continue
        text = path.read_text(encoding="utf-8")
        for bad in ("assets/original", "gstatic.com", "googleapis.com", "Google Play", "Icy Tower"):
            if bad in text:
                problems.append(f"{path.name}: contains {bad}")
        if path.suffix == ".js":
            run = subprocess.run(["node", "--check", str(path)], capture_output=True, text=True)
            if run.returncode:
                problems.append(f"{path.name}: {run.stderr.strip()[:400]}")
    if problems:
        sys.exit("Build problems:\n  " + "\n  ".join(problems))


def pack():
    ZIP.unlink(missing_ok=True)
    with zipfile.ZipFile(ZIP, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in sorted(OUT.rglob("*")):
            if path.is_file():
                archive.write(path, path.relative_to(OUT).as_posix())
    unpacked = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print(f"{ZIP.name}: {ZIP.stat().st_size / 1e6:.2f} MB, unpacked {unpacked / 1e6:.2f} MB")


if __name__ == "__main__":
    check_translations()
    copy_files()
    patch_html()
    patch_engine()
    patch_prize_numbers()
    patch_hero_prices()
    patch_dragon_face()
    patch_ui()
    patch_css()
    drop_old_brand_mentions()
    verify()
    pack()
