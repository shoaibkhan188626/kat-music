# OTA + online playback (v15.9.0)

## OTA pipeline (P0)
Changes ship as APK updates:
1. Bump versionName/versionCode (package.json, android/app/build.gradle,
   src/theme/tokens.js) and `ota/manifest.json`.
2. Build release APK on the PC (original debug.keystore signing so it
   updates in place): `scripts/publish-ota.ps1`.
3. Upload `kat-music-v<version>.apk` to a GitHub release `v<version>`,
   put its SHA-256 in `ota/manifest.json`, merge to main.
4. Installed apps check the manifest daily (silent) and from
   Settings → Updates → Check for OTA update. Download goes to
   Download/, SHA-256 verified when present, Android installer opens;
   user taps Update (Android allows no silent sideload install).
Rollback: install the previous release APK; package + signing key are
unchanged so data survives. Never uninstall to update.

## Online playback
Official route only: search/metadata via guest InnerTube, playback by
handoff to YouTube Music (app deep link, web fallback). Queue and
history for online tracks live in Kat Music. No audio extraction, no
unrestricted downloading, no background audio separation.

## Fast search
180ms debounce, 5-minute cache (repeat/backspace = instant, labelled),
in-flight dedupe, 8s timeout, continuation pagination (Load more),
elapsed-ms shown in the section header.
