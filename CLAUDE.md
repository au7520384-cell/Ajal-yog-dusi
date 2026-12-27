# Royal Billiard 8: rules that must never be broken

## 1. The HTML of every page the game ships is English: NEVER lang="uz", no Uzbek text in the HTML
The owner (Nov 16): *"never lang=uz - understood? never forget this."*

- **Why:** Y8's developer found that Google AdX judges a page from its **raw HTML** and does not serve Uzbek pages, so it declined every in-game ad request
  (`noAdPreloaded`, eCPM $0.01, no income). Details: README, section "Y8: AdX declined the page (Uzbek HTML)...".
- **What it means:** every page that leaves this repo (the website + Telegram `web/`, the Android app, Y8, Playgama, any portal) has `<html lang="en">`,
  an English `<title>` / `<noscript>`, and **no Uzbek label in its markup**. The Uzbek labels in `index.html`'s markup are only the *keys* of the translations
  (`collectStatic()` / `T()`): `tools/portal_html.py` (run by `tools/build_web.py` and `tools/build_playgama.py`) moves them into `window.__SEN`, and the page puts them back
  when it starts (`restoreStatic()`), so players see exactly what they always saw.
- **Never:** write `lang="uz"` in any HTML file, add Uzbek text to a page's HTML outside that mechanism, ship a page built without the step, or use `UZ_HTML=1`
  (the plain Uzbek page: the tests use it, the build scripts refuse it outside the temp folder).
- At run time the game still sets `document.documentElement.lang` to the **player's own language** (`applyLang()`): that is the live page, not the HTML an ad network reads.
- **Do this after ANY change of `index.html`:** rebuild `web/` (`SAME_ORIGIN=1 INLINE_UNDER=6000 NO_ZIP=1 python3 tools/build_web.py web`, run it from the repo root, then commit `web/` and `server/page.sha1` (the build writes it: Render deploys only a push that changes `server/`);
  the server only serves `web/` while `web/.src` is the sha1 of `index.html`), and run `node tools/test_html_lang.js` (about 30 s). `node tools/test_portal_html.js` (about 6 min) proves
  the game reads and looks the same in uz / en / ru / th / tr.
- The Android app gets it through `tools/build_android.sh` (it fails the build if the HTML is not English); the Y8 zip through `tools/build_y8.py`.

## 2. Y8 IDs
Royal Billiard 8 = Y8 **game `288343`**, **app `6ad579a6abe0343702b12ba1`** (`CONFIG.y8GameId` / `y8AppId` in `index.html`).
`282389` / `6a9dd9da38fed6db2f1f1339` are **Icy Tower's**: never put them back. Check an ID against README before changing it.

## 3. Which builds the owner uses: ONLY Google Play, Y8, Playgama, Yandex Games (since Dec 28) (and, being prepared since Dec 25, the App Store)
The owner (Dec 12): *"menga faqat Play Market'dagi, Y8'dagi, Playgama'dagilar kerak, qolganlari umuman kerak emas"* (= "I need only the ones on Play Market, Y8 and Playgama; the rest are not needed at all").
Dec 22: *"shularni umuma o'chirib tasha iltimos"* (= "delete them completely"): the build code, tests and notes of the other portals are gone from the repo.
- **In use:** the Android app (Google Play: `tools/build_android.sh` + the GitHub workflow), Y8 (`python3 tools/build_y8.py <out>`), Playgama (`INLINE_UNDER=6000 python3 tools/build_playgama.py <out>`; uploaded through the Playgama tools, the catalog update only on his explicit yes).
- **App Store (iPhone), being prepared.** The owner, Dec 25: *"Biz app stiresga chiqarishni harakatini qilaylik unda oʻyinimizni"* (= "Then let's work on getting our game onto the App Store").
  `tools/build_ios.sh`, `ios/`, `.github/workflows/ios.yml` (a simulator test, by hand only). README, "The iPhone app (App Store)".
- **Yandex Games.** The owner, Dec 28: *"Qara endi oʻyinimizni yandex gamesga moslashimiz kerak ungayam yuklaylik ... icy towerni 4 marta rat qildi bu billiard oʻyinimizni rad etmasligi uchun hamma bantdini mukkammal oʻrganib chiqib oshanga qarab tayyorla"* (= "Now we need to adapt our game to Yandex Games and upload it there too ... they refused Icy Tower 4 times; so that they do not refuse this one, study every clause and prepare it accordingly").
  `python3 tools/build_yandex.py <out>`: it changes the built page only (`tools/yandex_page.py`, `tools/yandex/`), **never `index.html`**. README, "Yandex Games". The owner uploads it in the Yandex console.
- **Never build, upload, send or offer** any other portal, and never bring their code, tests or notes back.
- The Render server stays: it is the online part (rooms, ratings, accounts) of all three. `web/` is still rebuilt after a change of `index.html` (section 1): the server serves it.

## 4. Files sent to the owner
Every zip (or other file) sent to the owner has a **unique name with the portal, the version and the commit**, e.g. `bilyard8-y8-v1.8-a1b2c3d.zip` (copy the built file to that name in the scratchpad before SendUserFile).
All our zips used to be called `bilyard8-y8.zip` etc., so his phone's file picker offered an OLD one (the Nov 17 screenshots with garbled labels came from the first, buggy Y8 zip). Never send two files with the same name.

## 5. The installed Android icon and name are the Play listing's: never ship Capacitor's default
The owner (Dec 4): Google Play rejected the update, *"Violation of Misleading Claims policy - App store listing mismatch: your app's installed icon or name differs from its store listing"*: the app showed Capacitor's default blue "X" while the listing's Hi-res icon (`store/play/icon-512.png`) is the black 8 ball.
- **What it means:** the launcher icon is `android/res-icons/` (made by `python3 tools/make_android_icons.py` from `store/play/icon-512.png`, committed). The workflow copies it over the template's resources and runs `tools/check_android_icons.py`, which stops the build if the template's icon is left, a launcher file is not ours, or the app's name (`app_name`) or the launcher's (`title_activity_main`) is not "Royal Billiard 8".
- **Never:** run `capacitor-assets` for the launcher icon, edit a file of `android/res-icons/` by hand, delete the guard step from `.github/workflows/android.yml`, or change the app's name (`android/capacitor.config.json` `appName`) or the listing's icon without the other. If the listing's icon changes: re-run `tools/make_android_icons.py`, commit `android/res-icons/`, run `python3 tools/test_android_icons.py`. README, "Android: the launcher icon".
