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
Open Search → YouTube Music to run the existing guest search. The
On device tab does not issue online requests. Long-press a song to queue
it. Tap to open the visible YouTube player, then press play. In compact
windows or when embedding fails, the YouTube Music link opens externally.
Next and Previous select entries manually. The online queue remains in
memory. Save link stores a bookmark on the device, accessible by clearing
the query. This does not download audio or change a Google account.

Local playback pauses before opening. Closing the player or leaving the
app releases the embed. History is recorded at most once per player
session after an embedded PLAYING event. External plays are not counted.

## Android verification
Rebuild the Android app after applying this patch. Test a local song,
online search with rapid edits, pagination, opening an unavailable video,
returning to the local queue, screen lock, Back, repeated queue entries
and bookmark restoration after process restart. Verify that the external
fallback is usable when embedding is unavailable.

## Fast search
180ms debounce, 5-minute cache (repeat/backspace = instant, labelled),
in-flight dedupe, 8s timeout, continuation pagination (Load more),
elapsed-ms shown in the section header.

## App-managed offline audio and optional export

- Header + → Download from link takes a direct HTTPS audio file that you own
  or may download. Redirects and YouTube links are rejected. 256 MiB maximum.
- Additional links are optional pre-encoded variants. No conversion is done.
  Labels describe the supplied links. The app checks container compatibility,
  not original master provenance or exact bitrate.
- After saving, open the song from the library. The download arrow beside
  its title exports an unchanged copy to Downloads/Aurelia on Android 10+.
  The app-private copy is removed on uninstall. This is a foreground action.
- The YouTube player arrow explains the Premium handoff. YouTube Music
  downloads remain managed by YouTube Music. A saved link is not offline audio.
- Validate cancellation, insufficient storage, malformed content, duplicate
  imports, restart and airplane-mode playback on a device. Compare exported
  file bytes with the supplied original before distributing the APK.
- Share online songs using the original provider link, not the audio file.

## Follow-up scope (not implemented by this patch)

- Separate YouTube discovery adapter, LRCLIB synced lyrics, MusicBrainz and
  Cover Art Archive metadata, Spotify and Apple Music playlist imports.
- Dedicated download management screen with deletion and storage totals.
- FLAC conversion is deferred; no source quality improvement is implied.
- Preserve local playback and avoid additional periodic bridge polling.
