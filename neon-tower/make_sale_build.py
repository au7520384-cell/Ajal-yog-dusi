"""Builds the ad-free, offline-capable sale version of the game from the original Y8 zip contents.
usage: python3 -I make_sale_build.py <original_dir> <output_dir>   (output_dir must not exist)"""
import re, pathlib, shutil, sys

src, dst = sys.argv[1], sys.argv[2]
shutil.copytree(src, dst, ignore=shutil.ignore_patterns('y8-platform.js'))   # the Y8 bridge is simply not carried over
root = pathlib.Path(dst)


def sub(path, pairs, regex=()):
    p = root / path
    s = p.read_text()
    for a, b, n in pairs:
        c = s.count(a)
        assert c == n, (path, a[:60], c, n)
        s = s.replace(a, b)
    for pat, rep, n in regex:
        s, c = re.subn(pat, lambda m: rep, s, flags=re.S)
        assert c == n, (path, pat, c, n)
    p.write_text(s)


TITLE = "Neon Tower: 40 Heroes"
sub('index.html', [
    ('<script id="y8-sdk-script" src="https://cdn.y8.com/minimal-sdk/2-0/y8.min.js" async></script>\n', '', 1),
    ('<script defer src="y8-platform.js"></script>\n', '', 1),
    ('Icy Tower: 40 Heroes', TITLE, 4),
    ('<h1 class="modern-logo">ICY TOWER</h1>', '<h1 class="modern-logo">NEON TOWER</h1>', 1),
    ('content="icy tower, jumping game', 'content="neon tower, jumping game', 1),
    ('free browser game', 'offline game', 1),
    (' Free to play \u00b7 Progress saved', ' No ads \u00b7 Progress saved', 1),
    ('\U0001F3AC WATCH AD TO REVIVE (+CONTINUE)', '\u2764\ufe0f REVIVE \u00b7 \U0001FA99 500', 1),
])

sub('engine.js', [
    ("function notifyGameplayStart() { window.IcyY8?.gameplay(true); }", "function notifyGameplayStart() {}", 1),
    ("function notifyGameplayStop() { window.IcyY8?.gameplay(false); }", "function notifyGameplayStop() {}", 1),
    ("""function showFullscreenAd(onComplete) {
  if (window.IcyY8) return window.IcyY8.interstitial(onComplete);
  if (typeof onComplete === "function") onComplete();
}""", """// This build has no ads: the restart callback runs at once.
function showFullscreenAd(onComplete) {
  if (typeof onComplete === "function") onComplete();
}""", 1),
    ("""function showRewardedAd(onSuccess, name = "extra-life") {
  if (window.IcyY8) return window.IcyY8.rewarded(onSuccess, name);
  const t = TRANSLATIONS[currentLang] || TRANSLATIONS.en;
  showMsg(t.adUnavailable, "\U0001F4E1");
}""", """// This build has no ads: a revive costs coins instead (see REVIVE_COST).
const REVIVE_COST = 500;
function showRewardedAd(onSuccess) {
  const t = TRANSLATIONS[currentLang] || TRANSLATIONS.en;
  if (totalCoins < REVIVE_COST) { showMsg(t.notEnough, "\U0001FA99"); return; }
  totalCoins -= REVIVE_COST; saveGameDataNow();
  if (typeof onSuccess === "function") onSuccess();
}""", 1),
    ("""function checkInternetStatus() {
  const noIntModal = document.getElementById("no-internet-modal");
  if (!navigator.onLine) { noIntModal.style.display = "flex"; return false; }
  else { noIntModal.style.display = "none"; return true; }
}""", """// The game is playable offline; only the online leaderboard needs a connection.
function checkInternetStatus() { return true; }""", 1),
    ("actions.appendChild(buyCoinBtn); actions.appendChild(buyUsdBtn);", "actions.appendChild(buyCoinBtn);", 1),
    ('ICY TOWER: 40 HEROES', 'NEON TOWER: 40 HEROES', 15),
    ('"Harold Classic 3D"', '"Classic Jumper 3D"', 1),
    ('"Diver Aquaman"', '"Deep Sea Diver"', 1),
    ('"Dark Knight Vigilante"', '"Night Vigilante"', 1),
    ('"Matrix Hacker"', '"Neon Hacker"', 1),
    ("`\U0001F3C1 ${highestFloor} / ${nextM.floor} FL (\U0001F451 $${nextM.prize.toLocaleString()})`",
     "`\U0001F3C1 ${highestFloor} / ${nextM.floor} FL (\U0001F451 \U0001FA99${nextM.prize.toLocaleString()})`", 1),
    ("`+$${m.prize.toLocaleString()} COINS`", "`+${m.prize.toLocaleString()} COINS`", 1),
    ('fillText("$" + spinSlices[i].val', 'fillText("\U0001FA99" + spinSlices[i].val', 1),
    ("`${t.youWon} $${won}!`", "`${t.youWon} \U0001FA99${won}!`", 1),
], regex=[
    (r'revive: "[^"]*"', 'revive: "\u2764\ufe0f \U0001FA99 500"', 15),
    (r'\$\{prize\}', '\U0001FA99{prize}', 15),
    (r'<b>3\.[^<]*</b>[^`]*?Y8 SDK[^`]*?`',
     '<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`', 15),
])
print('ok')
