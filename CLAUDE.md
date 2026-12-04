# Royal Billiard 8: rules that must never be broken

## 1. The HTML of every page the game ships is English: NEVER lang="uz", no Uzbek text in the HTML
The owner (Nov 16): *"never lang=uz - understood? never forget this."*

- **Why:** Y8's developer found that Google AdX judges a page from its **raw HTML** and does not serve Uzbek pages, so it declined every in-game ad request
  (`noAdPreloaded`, eCPM $0.01, no income). Details: README, section "Y8: AdX declined the page (Uzbek HTML)...".
- **What it means:** every page that leaves this repo (the website + Telegram `web/`, the Android app, Y8, Playgama, any portal) has `<html lang="en">`,
  an English `<title>` / `<noscript>`, and **no Uzbek label in its markup**. The Uzbek labels in `index.html`'s markup are only the *keys* of the translations
  (`collectStatic()` / `T()`): `tools/portal_html.py` (run by `tools/build_web.py` and `tools/build_crazy.py`) moves them into `window.__SEN`, and the page puts them back
  when it starts (`restoreStatic()`), so players see exactly what they always saw.
- **Never:** write `lang="uz"` in any HTML file, add Uzbek text to a page's HTML outside that mechanism, ship a page built without the step, or use `UZ_HTML=1`
  (the plain Uzbek page: the tests use it, the build scripts refuse it outside the temp folder).
- At run time the game still sets `document.documentElement.lang` to the **player's own language** (`applyLang()`): that is the live page, not the HTML an ad network reads.
- **Do this after ANY change of `index.html`:** rebuild `web/` (`SAME_ORIGIN=1 INLINE_UNDER=6000 NO_ZIP=1 python3 tools/build_web.py web`, run it from the repo root, then commit `web/`;
  the server only serves `web/` while `web/.src` is the sha1 of `index.html`), and run `node tools/test_html_lang.js` (about 30 s). `node tools/test_portal_html.js` (about 6 min) proves
  the game reads and looks the same in uz / en / ru / th / tr.
- The Android app gets it through `tools/build_android.sh` (it fails the build if the HTML is not English); the Y8 zip through `tools/build_y8.py`.

## 2. Y8 IDs
Royal Billiard 8 = Y8 **game `288343`**, **app `6ad579a6abe0343702b12ba1`** (`CONFIG.y8GameId` / `y8AppId` in `index.html`).
`282389` / `6a9dd9da38fed6db2f1f1339` are **Icy Tower's**: never put them back. Check an ID against README before changing it.

## 3. Which portal builds the owner uses
The owner (Nov 16) said the **CrazyGames** build is not needed: do not build or send it. **GameMonetize is in use again** (Nov 17: he uploaded the game to GameMonetize's portal and went through its "Verify SDK" step).
The ones in use: the website + Telegram (Render), the Android app, Y8, Playgama (`PORTAL=playgama python3 tools/build_crazy.py <out>`) and GameMonetize (`PORTAL=gamemonetize python3 tools/build_crazy.py <out>`, its Game ID is in the script).
GameMonetize has **no rewarded video** (only `sdk.showBanner()` interstitials): its build shows one at game open and after every 2nd match (at most one per 90 s); the 📺 keys use the same interstitial and pay only when the SDK really showed an ad (the SDK refuses a 2nd ad inside its 130 s gap: then "no ad now"); `node tools/test_gm_ads.js` checks it on a mock SDK.
GameMonetize's SDK brings its own jQuery and asks for every ad through the bare name `$`; the game's own `const $ = id => document.getElementById(id)` hid it and **no ad was ever requested** (found Nov 21 by running the real `sdk.js`). So the GameMonetize build renames the game's helper to `$b8` (`tools/jsrename.py`, called by `tools/build_crazy.py`): **never ship a GameMonetize page that defines its own `$`**. `tools/test_gm_real_sdk.js` (needs the real SDK files, README "GameMonetize") re-checks it on the real script.
**A GameMonetize upload can silently not go live** (Nov 21: v2.5 / v2.6 / v2.7 were "uploaded", the host kept the Nov 16 build, so the owner's screenshots were of the OLD game). Before judging a screenshot, look at the live copy: `curl -sSI https://html5.gamemonetize.co/<gameId>/index.html | grep -i last-modified` (= the build time of the zip) and `grep -c '$b8'` on it (the sandbox needs `html5.gamemonetize.com/.co` allowed). README, "GameMonetize". The host also sends `cache-control: max-age=315360000` for index.html: **after an upload the owner must clear the browser's cached files before testing** (or use an incognito tab), or his phone keeps showing the old game for years. Uploads are applied 10 - 15 minutes late; a full zip whose index.html is over about 6 MB (the 36 MB zips, 6.1 MB index) is never applied. **Build the GameMonetize zip with `PORTAL=gamemonetize INLINE_UNDER=4500 /usr/bin/python3 tools/build_crazy.py <out>`** (pictures squeezed, index.html 5.6 MB, zip 34 MB); the portal's "uncached" copy holds only the last upload's files, the public copy merges: README, "GameMonetize". `tools/gm_delta.py` makes a delta zip when only a few files changed.

## 4. Files sent to the owner
Every zip (or other file) sent to the owner has a **unique name with the portal, the version and the commit**, e.g. `bilyard8-y8-v1.8-a1b2c3d.zip` (copy the built file to that name in the scratchpad before SendUserFile).
All our zips used to be called `bilyard8-y8.zip` etc., so his phone's file picker offered an OLD one (the Nov 17 screenshots with garbled labels came from the first, buggy Y8 zip). Never send two files with the same name.

## 5. The installed Android icon and name are the Play listing's: never ship Capacitor's default
The owner (Dec 4): Google Play rejected the update, *"Violation of Misleading Claims policy - App store listing mismatch: your app's installed icon or name differs from its store listing"*: the app showed Capacitor's default blue "X" while the listing's Hi-res icon (`store/play/icon-512.png`) is the black 8 ball.
- **What it means:** the launcher icon is `android/res-icons/` (made by `python3 tools/make_android_icons.py` from `store/play/icon-512.png`, committed). The workflow copies it over the template's resources and runs `tools/check_android_icons.py`, which stops the build if the template's icon is left, a launcher file is not ours, or the app's name (`app_name`) or the launcher's (`title_activity_main`) is not "Royal Billiard 8".
- **Never:** run `capacitor-assets` for the launcher icon, edit a file of `android/res-icons/` by hand, delete the guard step from `.github/workflows/android.yml`, or change the app's name (`android/capacitor.config.json` `appName`) or the listing's icon without the other. If the listing's icon changes: re-run `tools/make_android_icons.py`, commit `android/res-icons/`, run `python3 tools/test_android_icons.py`. README, "Android: the launcher icon".
