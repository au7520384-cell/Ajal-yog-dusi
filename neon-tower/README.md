# Neon Tower: 40 Heroes

Vertical platformer. This folder holds the ad-free, offline-capable sale version and its Android wrapper.

- `web/` is the game (open `web/index.html` through any static server). No ads, no real-money buttons, plays offline. Only the optional online leaderboard (Firebase) needs a connection.
- `android/` is a Gradle project: a full-screen WebView that serves `web/` from the app's own files.
- `desktop/` is an Electron wrapper for Windows and Linux (it serves `web/` from the app's own files through an `app://` address).
- `make_sale_build.py` turned the original Y8 build into `web/` (kept for reference; it needs the original zip).
- `make_icons.py` makes the launcher icons from `web/assets/generated/hero-00-win.png`.

## Build the APK

1. Install JDK 17+, Gradle 8.11+ and the Android SDK (platform 35, build-tools 35.0.0).
2. Copy the game into the app: `cp -r web android/app/src/main/assets/www`
3. Make a signing key once and keep it safe (without it you cannot update the app for people who installed it):
   `keytool -genkeypair -keystore neontower-release.jks -alias neontower -keyalg RSA -keysize 2048 -validity 10000`
   (the key password must equal the store password)
4. From `android/`:
   `NT_KEYSTORE=/path/neontower-release.jks NT_KEYSTORE_PASS=... ANDROID_HOME=/path/sdk gradle assembleRelease`
5. The APK is `android/app/build/outputs/apk/release/app-release.apk`.

## What changed from the original

- Y8 SDK and ads removed. A revive costs 500 coins instead of an ad.
- The fake "$6.99 – $49.99" hero buttons (they unlocked heroes without any payment) were removed; heroes cost coins.
- Renamed: the game, and the heroes "Harold", "Aquaman", "Dark Knight" and "Matrix Hacker", were too close to existing trademarks.
- The game no longer asks for an internet connection to start, restart or spin the wheel.
- Jackpot rewards are shown as coins, not dollars.

Art in `web/assets/generated/` was produced with generative AI; say so on every store page.

## Build the desktop apps

From `desktop/`: `npm install --save-dev electron @electron/packager`, then `cp -r ../web app/web`, then
`npx electron-packager . "Neon Tower" --platform=win32,linux --arch=x64 --out=dist --overwrite --asar --ignore="^/node_modules" --ignore="^/dist"`.
The Windows exe is not code-signed, so Windows SmartScreen shows an "unknown publisher" warning the first time. The exe has the default Electron icon (changing it needs `wine` or a Windows machine).

## Build the Yandex Games version

```
python3 make_yandex_build.py          # web/ + yandex/ -> dist-yandex/ and neon-tower-yandex.zip
node promo/yandex_media.js            # icon, covers, screenshots -> dist-yandex-media/
node promo/yandex_media.js video      # gameplay recording (raw.webm, convert with ffmpeg)
```

`yandex/` holds what is specific to that platform: SDK start-up, ads, cloud save, translations for 15
languages, bundled fonts (OFL) and the screen layout. `yandex/KONSOL.md` lists the console steps and store texts.
`yandex/look.js` and `look.css` are the menu design; `yandex/art/` holds the coin and menu pictures supplied by the
owner, with the words taken off so they can be drawn live in each language.
