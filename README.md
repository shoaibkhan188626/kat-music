# Aurelia (Kat Music)

**Aurelia** is a local-first Android music player built with React Native
(0.74, JavaScript, Hermes), designed around a Bauhaus watch-dial now-playing
screen. It plays the music already on your phone — scanned from Android's
MediaStore or imported by hand — with a serious queue, synced lyrics, an
equaliser, listening statistics, home-screen widget, Chromecast support, and
a visual identity that treats the player screen as an object, not a form.

- **Application ID:** `com.kat.music.rn` (installs alongside other players)
- **Current release on `main`:** 15.8.1 (version code 38)
- **Platform:** Android (arm64-v8a release APK), English UI
- **Accounts:** none. **Ads:** none. **Analytics/tracking:** none — listening
  history and statistics are computed and stored on the device only.

> **Status note — read this first.** This README describes `main` (15.8.1)
> unless a section explicitly says otherwise. Several larger features —
> online YouTube Music guest search, official-handoff online playback, the
> OTA self-update pipeline, smart radio, listen-together, car mode, and
> cast/palette hardening — exist on **unmerged branches** listed in
> [Branch status](#branch-status). They are documented here so the whole
> project is understandable, but they are **not in the 15.8.1 build** until
> those branches are reviewed and merged by the maintainer.

## Table of contents

- [Design philosophy](#design-philosophy)
- [Features on main (15.8.1)](#features-on-main-1581)
- [Features on unmerged branches](#features-on-unmerged-branches)
- [Online music policy](#online-music-policy)
- [Architecture](#architecture)
- [The performance story](#the-performance-story)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Testing](#testing)
- [OTA updates (branch)](#ota-updates-branch)
- [Permissions](#permissions)
- [Privacy](#privacy)
- [Branch status](#branch-status)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## Design philosophy

Aurelia's look merges two ideas: an obsidian/champagne library interface for
browsing, and a strict Bauhaus instrument for playback.

- **The Bauhaus ring is the signature.** Now Playing is a watch dial:
  true-black background, circular album artwork, 60 tick marks, a thin
  Bauhaus-red (`#E2001A`) progress arc with a red dot at the playhead, and
  geometric transport controls. The ring is non-negotiable as a design
  element — only its rendering technique may change (see
  [The performance story](#the-performance-story) for why it is now native
  clipped semicircles instead of animated SVG).
- **Watch hands under the art.** Hour/minute-style hands rotate beneath the
  circular artwork, tips reaching into the ring gap, so the dial reads as a
  clock without covering the cover.
- **One continuous waveform line.** The FFT visualiser is a single centred,
  continuous smooth line (Catmull-Rom through coalesced FFT samples) — no
  bars, no segmented sections, no reflection hairlines. It is display-only
  and fully decoupled from seeking.
- **Artwork-tinted atmosphere.** Behind the dial, an animated gradient is
  derived from the current artwork's palette and crossfades on track change.
  When a track has no artwork, geometric Bauhaus fallback art is generated
  instead of a blank placeholder.
- **Chroma Halo (branch).** On the queue/online branches, a continuous
  multicoloured halo effect inspired by React Bits' Chroma Halo wraps the
  now-playing artwork. It is an inspiration-level reimplementation, not
  copied code.
- **Photon Knot splash.** Cold start shows a true-black native splash with
  an animated trefoil/knot ribbon (inspired by React Bits' Photon Knot,
  again reimplemented, not copied), handing off to a continuous glowing
  ribbon in JS. No white flash, no dev-screen flicker.
- **Motion with restraint.** Component-level Bauhaus motion — play button
  compress/rebound, next/previous travel, shuffle rotate, sheet springs —
  uses the native animation driver with persistent animated values. No
  per-frame JavaScript animation, no decorative infinite loops, and a
  reduced-motion setting is respected.
- **Themes.** Dark (near-black `#060709`, champagne-gold `#E6C18F` accent)
  and warm-paper light themes for browsing; the player stays true black in
  both. Accent colour is user-selectable.

## Features on main (15.8.1)

### Library

- Offline library scan through a native MediaStore module, plus manual
  file import (document picker) for audio outside MediaStore.
- Browse by Songs, Albums, Artists, Folders, Playlists, Favourites,
  Recent, and Most Played.
- Smart collections: Recently Added, Rediscover, Never Played, Lossless,
  Long Tracks.
- Grouped instant search across songs/albums/artists, multiple sort orders.
- Library health view: duplicate detection, lossless count, format mix.
- Opening an audio file from another app (VIEW intent) plays it in Aurelia.

### Playback

- Background playback with notification and lock-screen controls via
  `react-native-track-player`, foreground media-playback service, wake lock.
- Full player: swipe down to close, swipe/carousel left-right for
  next/previous (finger-following dial with neighbour preview), double-tap
  artwork to favourite, long-press for details.
- Seek by dragging/tapping the Bauhaus ring or the linear seek bar;
  previous-button rule (restart after 10 s, previous track before that or
  on a quick second press).
- Shuffle, repeat (off / queue / track), playback speed 0.5×–2×, A-B repeat.
- Sleep timer with volume fade-out.
- Resume queue and position on relaunch, paused — no autoplay on open
  unless explicitly enabled.
- Mini-player with frosted glass, swipe left/right to skip, tap to open,
  progress indicator, previous/play/next.
- Audio output handling: Bluetooth/headset routing through Android's audio
  session, output selection from the player.
- Chromecast: cast the current track to a Cast receiver on the local
  network (see [Permissions](#permissions) for the network permissions this
  needs, and [Branch status](#branch-status) for cast hardening in review).

### Queue

- Play next, add to queue, clear queue, save queue to playlist.
- Queue sheet in YouTube-Music style: true-black rounded sheet, grab
  handle, mini strip, 56 dp rows with square artwork, title,
  artist • duration, current track highlighted with an EQ indicator,
  previously played tracks above the current one, auto-scroll to current.
- Hold-and-drag to reorder (no arrow buttons, no per-row ✕), swipe to
  remove with Undo.
- Duplicate-safe: queue entries carry logical entry IDs, so the same song
  can appear multiple times and skip/remove/reorder/highlight always act on
  the exact entry you touched. (Entry-ID queue landed with the queue
  branch work; see branch table for what is merged where.)
- M3U export of the queue.

### Playlists, lyrics, history, statistics

- Playlists: create, rename, delete, add from any track, M3U
  import/export (export to Downloads).
- Lyrics from sidecar `.lrc` / `.txt` files next to the song, with
  synchronised line highlighting and karaoke-style active-line progress.
- Listening history grouped Today / Yesterday / Earlier, tap to replay,
  long-press to queue, clear history in Settings.
- Listening insights ("Wrapped"-style statistics): play counts, top
  tracks/artists, listening time, computed locally from on-device history.
- Quality badge on the player: real codec, bitrate (kbps, VBR averaged),
  and file size, colour-tiered — MP3 128 silver, 192 yellow, 256 blue,
  320 vermilion; FLAC/ALAC/WAV emerald; AAC/Opus/Vorbis tiers; signal-bar
  indicator; accessible label. The badge never guesses: unknown values are
  omitted, and a transcoded file is never labelled as original lossless.

### Sound

- Equaliser with presets and custom bands, session EQ, and a response-curve
  display (memoised and smoothed; no per-frame rendering).
- Real FFT visualiser fed from Aurelia's own playback session (see
  `RECORD_AUDIO` in [Permissions](#permissions)), coalesced to ~12.5 Hz and
  driven with `setValue` only — see the performance story.
- Haptics toggle, compact rows, waveform on/off, rescan and import actions
  in Settings.

### Widget and system integration

- Home-screen widget (true-black, artwork, previous/play/next) with
  pin-from-Settings support on supported launchers.
- App shortcuts, system toasts for feedback, back-to-top button on long
  lists (home, library, playlists, search, queue).

## Features on unmerged branches

These are built and tested on branches but **not merged to `main` yet**.
Merges require maintainer approval.

| Branch | What it adds |
| --- | --- |
| `feat/ytmusic-p3-001` | YouTube Music **guest search** (no account): zero-dependency InnerTube adapter over `fetch`, unified online track model, online results section in search. Online tracks are not playable from this branch alone. |
| `feat/queue-ytmusic-mint` | Source-aware history with ONLINE markers, smart radio (queue continuation from listening patterns), listen-together share-code MVP (export/import a queue code), karaoke active-line progress, Wrapped insights wiring, unified offline/online dedupe, car-mode component, sleep-fade wiring. |
| `feat/remaining-ota-yt` | Version 15.9.0 candidate: fast online search (180 ms debounce, 5-minute cache, in-flight dedupe, pagination), **official-handoff online playback**, smart radio / karaoke / Wrapped / listen-together / car-mode UI wiring, restyled widget, and the full OTA self-update pipeline (see below). Build was paused by the maintainer before release; OTA manifest hash is intentionally unset until an APK is published. |
| `fix/review-cast-palette-ci` | Review hardening: per-session cast token (only `/track/<token>` is served, everything else 404), cast server shutdown on session end, Wi-Fi-only LAN address selection, downsampled palette decoding (no full-size bitmap decode, OOM-safe), truthful README permissions, and a ready-to-commit CI test workflow. |
| `feat/aurelia-native-streaming` | Experimental native streaming work; not part of any release and not described as a feature until reviewed. |

## Online music policy

Aurelia is a local player first. Where online features exist (branches
above), the line is explicit and permanent:

- Online search uses guest access; no YouTube account is required or stored.
- Online playback, where implemented, is an **official handoff** — the track
  opens in the YouTube Music app or web player under YouTube's own controls.
- Aurelia does **not** extract, download, transcode, or background-play
  YouTube audio outside YouTube's approved playback surfaces, and does not
  implement unofficial stream extraction of any kind.
- Downloads and transcoding features, where present, apply only to
  user-owned or otherwise authorised audio files already on the device.
- Lossy audio is never relabelled as lossless.

## Architecture

- **React Native 0.74.5, React 18.2, JavaScript (no TypeScript in app
  code), Hermes enabled, new architecture disabled.** Node ≥ 18 for tooling.
- **State and storage:** React state plus AsyncStorage
  (`@react-native-async-storage/async-storage`) with a validated storage
  layer (`src/storage/`). No backend, no account system.
- **Playback:** `react-native-track-player` 4.1.1 owns the playback
  service, queue, notification, and lock-screen controls. App-level
  coordination (retry with backoff, generation guards against stale events,
  seek validation, remote-control error handling) lives in
  `src/services/playbackCoordinator.js` and friends.
- **Native Android (Kotlin):** MediaStore library scan, artwork palette
  extraction, FFT visualiser session, Cast framework integration and local
  cast file server, home-screen widget provider, splash, and (on the OTA
  branch) APK install via FileProvider. A separate Gradle module,
  `aurelia-kotlin-audio`, holds native audio pieces.
- **UI:** `App.js` composes screens from `src/components/` (Bauhaus dial,
  native progress ring, waveform, queue rows, lyrics, Sound Studio EQ,
  insights, splash knot) with feature logic isolated in `src/features/`
  (library, lyrics, playback queue utils, playlists, insights) and
  services in `src/services/` (EQ, analytics store, audio session,
  diagnostics). Theme tokens live in `src/theme/`.
- **SVG** (`react-native-svg`) is used for static/icon geometry only.
  Anything that moves every frame is native-driver transforms/opacity or
  native views — never per-tick SVG attribute updates. The next section
  explains why that rule exists.

## The performance story

Two real freezes shaped this codebase. Both were diagnosed on device with
memory/graphics profiling, and the fixes are load-bearing — please do not
"simplify" them away.

### 1. The ring that ate the GPU

The first Bauhaus ring animated an SVG circle's `strokeDashoffset` from
JavaScript on every progress tick. On device, graphics memory climbed from
~155 MB to 353–368 MB and kept growing while paused; view count and CPU
exploded. Controlled experiments isolated it precisely: a static ring was
fine, a frozen SVG offset was fine, ticks were innocent — per-tick JS
`strokeDashoffset` through `react-native-svg`'s animated circle caused
native view churn and retention.

**Fix:** the progress arc is now two native clipped semicircles rotated by
a persistent animated value (`src/components/NativeProgressRing.js`), ticks
are memoised, and the progress consumer is isolated so ticks re-render
almost nothing. Result: graphics memory flat at ~155–157 MB across
play/pause soaks, zero dynamic SVG updates, visually identical dial.

### 2. The waveform that froze the player

With the ring fixed, the full player still froze after ~2 minutes: JS
heartbeat collapsed, pause events went unprocessed, pending callbacks
piled into the hundreds. Root cause: the FFT visualiser started **31
`Animated.timing` animations per FFT event** — roughly 1,150 animation
starts per second, 66,712 starts with 0 completions in one capture —
saturating the JS thread and bridge.

**Fix:** FFT events are coalesced to ~12.5 Hz (80 ms), values are smoothed
in JS with a lerp, and the waveform is driven by direct `setValue` calls.
Zero per-event timing animations. Result: immediate pause response, zero
pending callbacks, stable memory over 180 s device tests, and a single
continuous centred line instead of jittery bars.

### Rules that came out of this

- No per-frame/per-tick JS-driven SVG attributes.
- No `Animated.timing` storms from high-frequency events; coalesce first,
  then `setValue`.
- Native driver for transform/opacity; persistent animated values;
  cleanup on unmount; interruption-safe gestures.
- Profile on a real device before calling a visual change "smooth";
  long-list and player changes get soak checks (memory, views, CPU),
  not vibes.

## Project structure

```text
.
├── App.js                  # App composition, screens, player wiring
├── index.js                # RN entry point
├── service.js              # Track Player background service
├── app.json                # App name / display name (Aurelia)
├── package.json            # Scripts and dependencies (version 15.8.1)
├── src/
│   ├── components/         # Bauhaus dial/ring/hands, waveform, queue,
│   │                       # lyrics, EQ (Sound Studio), insights, splash
│   ├── features/
│   │   ├── library/        # Indexing, collections, import enrichment
│   │   ├── lyrics/         # LRC parsing, lyrics store/repository
│   │   ├── playback/       # Queue utilities
│   │   ├── playlists/      # Playlist engine, M3U exchange, smart lists
│   │   └── insights/       # History, analytics, statistics models
│   ├── services/           # Playback coordination, EQ, audio session,
│   │                       # analytics store, diagnostics, retry budget
│   ├── storage/            # AsyncStorage keys and validation
│   ├── theme/              # Colour tokens and theme definitions
│   ├── hooks/              # Reduced motion, stable event helpers
│   └── utils/              # Formatters, accessibility helpers
├── android/
│   ├── app/                # Main Android app (Kotlin + manifest + res)
│   ├── vendor/             # Vendored native pieces
│   └── gradlew[.bat]       # Gradle wrapper
├── __tests__/              # Jest suites (32 files)
├── docs/                   # Release build, validation checklists
└── scripts/                # Windows dev start/install helpers
```

On the OTA branch, this grows an `ota/` manifest folder and
`scripts/publish-ota.ps1`; on the online branches, `src/features/online/`
holds the guest-search adapter and unified track model.

## Getting started

### Prerequisites

- Node.js ≥ 18 and npm
- JDK 17
- Android SDK 34 (platform + build tools), Android Studio or command-line
  tools
- A physical Android device is strongly recommended for playback,
  visualiser, widget, and cast testing; the maintainer does not use an
  emulator for this project (8 GB RAM development machine), and several
  performance behaviours only reproduce on real hardware.

### Install and run (development)

```bash
npm install
npm start            # Metro bundler
npm run android      # build + install debug variant on a connected device
```

The debug variant installs as `com.kat.music.rn.dev` with a `-dev` version
suffix, so it can sit next to a release install. Windows helpers live in
`scripts/dev-start.ps1` and `scripts/dev-install.ps1`.

### Build a release APK

Release signing is fail-closed: the build refuses to produce a release APK
without production signing credentials in environment variables. Never
commit a keystore or its passwords.

```bash
# Required environment variables:
#   AURELIA_STORE_FILE, AURELIA_STORE_PASSWORD,
#   AURELIA_KEY_ALIAS,  AURELIA_KEY_PASSWORD

cd android
./gradlew :app:verifyAureliaReleaseSigning :app:validateSigningRelease
./gradlew :app:assembleRelease
```

Output: `android/app/build/outputs/apk/release/Aurelia-<version>.apk`
(arm64-v8a). **APK filenames always carry the version**
(`Aurelia-15.8.1.apk`), and release notes/messages should state the version
before any download link.

R8 minification/resource shrinking is opt-in
(`-PaureliaMinify=true`) until the optimised APK passes physical-device
regression testing; the default release build prioritises compatibility.
See [`docs/release-build.md`](docs/release-build.md) and
[`docs/final-release-checklist.md`](docs/final-release-checklist.md).

An APK signed with a different certificate cannot update an existing
installation — if you hit a signature conflict, stop; do not uninstall and
lose library/history data to force it.

## Testing

```bash
npm test             # Jest
npm run lint         # ESLint
```

The suite in `__tests__/` (32 files) covers library indexing and queue
logic, playlist engine and M3U exchange, lyrics parsing/store, EQ math,
history/analytics/statistics, storage validation, formatters, accessibility
helpers, progress-ring and waveform math, playback coordination, retry
budgets, and release integration checks. The last recorded full run on the
15.8.x line was **499 tests passing across 32 suites**; run `npm test` for
the current count on your checkout.

Device verification is separate and manual by design: cold-start splash,
player open/close cycles, 2–15 minute playback soaks watching graphics
memory and pending callbacks, queue gestures, widget taps, cast session,
and lock-screen controls. A ready-to-commit GitHub Actions workflow that
runs Jest on push exists on the review branch (it could not be pushed from
the maintainer's automation due to workflow-file permissions).

## OTA updates (branch)

On `feat/remaining-ota-yt` (15.9.0 candidate), Aurelia can update itself
outside an app store:

1. `ota/manifest.json` in the repo advertises the latest version, APK URL
   (GitHub Release asset), and its SHA-256.
2. The app checks silently once a day and on demand from Settings.
3. The APK downloads to the device Downloads folder and is verified against
   the manifest SHA-256 before anything is installed; a mismatch aborts.
4. Installation goes through Android's package installer via FileProvider
   (user confirms; no silent installs), using the
   `REQUEST_INSTALL_PACKAGES` permission declared on that branch.
5. `scripts/publish-ota.ps1` builds, hashes, and prepares the release and
   manifest update so the published hash always matches the published APK.

Until that branch merges and a release is published, update by installing a
newer signed APK manually.

## Permissions

Truthful list from `android/app/src/main/AndroidManifest.xml` on `main`.
Earlier README versions claimed "no internet permission" — that was wrong
and has been corrected.

| Permission | Why |
| --- | --- |
| `READ_MEDIA_AUDIO` | Scan the on-device music library (MediaStore). |
| `READ_EXTERNAL_STORAGE` (max SDK 32) | Same, on older Android versions. |
| `POST_NOTIFICATIONS` | Playback notification with controls. |
| `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_MEDIA_PLAYBACK` | Background playback service. |
| `WAKE_LOCK` | Keep playback alive with the screen off. |
| `VIBRATE` | Optional haptics. |
| `RECORD_AUDIO` | FFT visualiser analysing **Aurelia's own playback session**. It is not used to record the microphone or conversations; Android requires this permission for audio-session visualisation APIs. |
| `MODIFY_AUDIO_SETTINGS` | Equaliser and audio routing/output selection. |
| `INTERNET` | Chromecast (and, on online branches, guest search/handoff). Local playback itself needs no network. |
| `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE` | Detect local network/Wi-Fi for cast device discovery and LAN address selection. |
| `CHANGE_WIFI_MULTICAST_STATE` | mDNS/multicast discovery of Cast receivers. |
| `REQUEST_INSTALL_PACKAGES` | **OTA branch only:** hand the downloaded, hash-verified update APK to Android's installer. Not present on `main`. |

`android:allowBackup="false"` is set: app data is excluded from Android
cloud backup.

## Privacy

- Local-first by design: library index, playlists, favourites, history,
  statistics, and settings live on the device (AsyncStorage + MediaStore).
- No accounts, no ads, no third-party analytics or crash-reporting SDKs in
  `package.json`, no telemetry endpoints in app code.
- Network use on `main` is local-network casting. On online branches,
  guest search queries go to YouTube's public endpoints and online playback
  hands off to YouTube's own app/player; Aurelia stores no YouTube
  credentials.
- Cast serving (review branch) is token-scoped per session and stops when
  the cast session ends; nothing is exposed beyond the local network.

## Branch status

`main` is at **15.8.1** (`c06d82d`). Unmerged remote branches at the time of
writing: `feat/ytmusic-p3-001`, `feat/queue-ytmusic-mint`,
`feat/remaining-ota-yt`, `fix/review-cast-palette-ci`,
`feat/aurelia-native-streaming`, plus the historical
`fix/aur-p0-001-native-ring` and `react-native-v15.8.0` lines whose work is
already in `main`. Nothing merges without maintainer approval; feature
claims in this README are labelled by branch wherever they are not on
`main`.

## Known limitations

- Android only; no iOS build is maintained (`npm run ios` exists from the
  RN template but is untested).
- `App.js` is large (several thousand lines). Extraction into hooks
  (`useLibrary`, `useQueue`, `useCast`) is planned incrementally; a big-bang
  rewrite is explicitly not the plan.
- Cast on `main` predates the token-scoped hardening on
  `fix/review-cast-palette-ci`; prefer that branch's behaviour once merged,
  and cast only on networks you trust meanwhile.
- Palette extraction on `main` predates the downsampled decode fix on the
  review branch; very large artwork is the risk case.
- Online search/playback and OTA are branch features (above), not in
  15.8.1. Online playback is official-handoff only, by policy.
- Release signing credentials are maintainer-held; forks must supply their
  own keystore and will produce differently signed APKs.
- Long-soak (60-minute) and release-build device regression are ongoing;
  treat 15.8.x as a personal daily-driver release, not a store release.

## Roadmap

1. Merge review hardening (cast token, palette decode, CI) and enable the
   Jest workflow.
2. Merge queue/history/online branches in order, then publish 15.9.0 with
   OTA manifest hash and GitHub Release APK.
3. Incremental `App.js` extraction into feature hooks with tests first.
4. Device soak programme: 60-minute playback, repeated player open/close,
   widget/car-mode/karaoke verification on hardware.
5. R8-optimised release after device regression passes.

## Contributing

Issues and pull requests are welcome. Please:

- Branch from `main`; never push directly to `main`. Merges are approved by
  the maintainer.
- Keep the design rules: Bauhaus ring signature, true-black player, single
  continuous waveform line, no per-tick SVG animation, no
  `Animated.timing` from high-frequency events.
- Add or update Jest tests for logic changes; run `npm test` and
  `npm run lint` before opening a PR.
- State plainly what you verified on a real device and what you did not.
  "Works on my emulator" is not verification for playback/visualiser work.
- Do not add unofficial online extraction/download features; they will be
  declined on policy grounds (see [Online music policy](#online-music-policy)).
- Never commit keystores, passwords, tokens, or personal media.

## License

There is **no license file in this repository yet**, so no open-source
license is granted by default; all rights are reserved by the author until
a `LICENSE` file is added. If you want to reuse code, ask first. (Design
inspirations such as Photon Knot and Chroma Halo are reimplemented from
their public descriptions; no third-party component code is copied.)
