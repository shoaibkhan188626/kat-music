# Aurelia — React Native Edition (v15.8.0)

Offline Android music player rebuilt in React Native (0.74, JavaScript, Hermes),
package `com.kat.music.rn` — installs alongside the native Kat Music.

## Design
Aurelia / Obsidian design merged from Shoaib's three HTML designs
(code.html, deepseek_html_20261224_40c1d9.html, kat-music.html):
near-black `#060709` background, `#0F1115`/`#171A21` surfaces, champagne-gold
`#E6C18F` accent, `#F5F7FA` text, `#A3ABB8` muted, hairline borders,
16-22px radii, pill chips, serif "Your music." masthead, hero Continue
Listening card with codec pill, Recently added + Albums card rails (no
On-repeat carousel), glass mini-player, gold-glow player with circular gold
play, queue NOW PLAYING / UP NEXT header. Light theme is warm paper.
Player stays dark in both themes; dark/light toggle in header + Settings.

## Features
- Offline library scan (MediaStore native module) + SAF-style file import
- Songs / Albums / Artists / Folders / Playlists / Favourites / Recent / Most played / Queue
- Smart collections: Recently added, Rediscover, Never played, Lossless, Long tracks
- Grouped instant search (songs/albums/artists), 6 sort orders
- Background playback + notification/lock-screen controls (react-native-track-player)
- Full player: swipe down to close, swipe left/right next/previous, double-tap artwork
  favourite, long-press details, seek, volume, shuffle, repeat (off/queue/track),
  playback speed 0.5–2x, sleep timer with fade-out, A-B repeat, animated waveform
  (on/off), codec badge; extra actions under the player gear button
- Mini-player with swipe gestures and progress
- Queue management: play next, add, move up/down, remove with Undo, clear, M3U export
- Playlists: create/rename/delete, add from any track, M3U export to Downloads
- Lyrics from sidecar .lrc/.txt next to the song
- Continue Listening, resume queue+position paused (no autoplay unless enabled)
- Settings: dark/light toggle (also in header), compact rows, haptics, waveform
  animation, speed, rescan, import, clear history
- Listening stats + library health (duplicates, lossless count)
- No account, no ads. English UI, system toast.

## Permissions (why each one exists)
- `READ_MEDIA_AUDIO` / `READ_EXTERNAL_STORAGE` (≤ Android 12): scan your
  on-device music library.
- `POST_NOTIFICATIONS`, `FOREGROUND_SERVICE(_MEDIA_PLAYBACK)`, `WAKE_LOCK`:
  background playback with notification / lock-screen controls.
- `RECORD_AUDIO` + `MODIFY_AUDIO_SETTINGS`: the FFT waveform visualizer
  reads the app's own playback audio session; nothing is recorded or sent.
- `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`,
  `CHANGE_WIFI_MULTICAST_STATE`: Cast discovery/streaming to your own
  TV/speaker on your Wi-Fi (token-protected LAN server, closed when the
  Cast session ends), online YouTube Music search/playback handoff, and
  OTA update checks/downloads.
- `REQUEST_INSTALL_PACKAGES`: install OTA updates you approve.
- `VIBRATE`: haptics.

## Build
JDK 17 + Android SDK 34. `cd android && ./gradlew assembleRelease`
APK: `android/app/build/outputs/apk/release/app-release.apk` (arm64-v8a)

## v15.0.0 changes (Shoaib's screenshot notes, 24 Dec)
- Professional track bottom-sheet: artwork header, icon rows with hints, drag handle
- Frosted/liquid-glass mini-player with prev/play/next (no heart)
- Volume is a drag slider (tap icon to mute), not segmented buttons
- Smooth visualizer (smoothed sine composite, rAF) over artwork
- Player background: animated blurred-artwork gradient, no bubble glows
- Continue Listening card removed (mini-player already shows last played)
- Whole page scrolls (masthead/chips/rails inside list header);
  top app header collapses on scroll and returns at top / tab change
- Settings gear replaces the K avatar in the header; Shuffle all pill on page


## v15.1.0 — fluid animations
- Visualizer/backdrop/seek/volume/mini-progress are stable module-level
  components (no remount on progress ticks); App progress tick slowed to 1s
- Seek bar: isolated 150ms tick, local scrub state, thumb follows finger
- Volume: local drag state, throttled live updates, commit on release (no lag)
- Artwork sync: keyed images (fadeDuration 0), backdrop crossfades with art,
  neighbour artwork prefetched for instant skip
- Player drags with the finger (down to close, sideways to skip, spring back)
- Bottom sheet: spring in, drag-down to dismiss, animated scrim


## v15.2.0 — video-review fluidity pass
- Volume/seek jitter root-caused: touch math used locationX, which jumps
  when the finger crosses the moving thumb/fill. Sliders now use pageX
  against a measured track origin, pointerEvents="none" children, and
  Animated.Value-driven fill/thumb with zero re-renders while dragging
- Visualizer bars are Animated.Values (no 30fps setState); backdrop no
  longer drifts a full-screen blurred image endlessly (cheap glow pulse)
- App no longer re-renders every second from useProgress; TrackRow is a
  stable module-level memoized component, so rows/artwork never remount
- Player opens/closes with its own native-driver slide over a transparent
  modal + scrim — no white modal-window flash; swipe-down velocity close
- ArtworkImage fallback everywhere: missing album art (e.g. Downloads in
  Recently added) shows the album placeholder instead of blank black cards;
  native scan returns null artwork when albumId is 0
- FlatList batching/window tuning; header collapse is a 200ms timing

## v15.4.0
- Volume bar removed from the player (Shoaib's call); system volume keys handle it

## v15.8.0 — Bauhaus player screen
Now Playing redesigned to Shoaib's approved Bauhaus concept (Nomos/Junghans
watch-dial): true-black background, circular album artwork inside a
reusable `BauhausProgressRing` (`src/components/BauhausProgressRing.js`) —
60 white tick marks, thin Bauhaus-red (#E2001A) progress arc wrapping the
artwork, red dot at the progress point, seek by dragging/tapping the ring.
Centred geometric-sans title, spaced-uppercase artist, elapsed/total time
under the dial, flat geometric transport (play/pause in a thin white circle
outline), settings gear top right, back top left, red-dot/yellow-square/
white-line motif. No volume bar. Kept: previous-button 10s rule, swipe
down to close, swipe left/right to skip (ring touches excluded from the
swipe capture), double-tap artwork favourite, real FFT visualizer under
the dial, shuffle/repeat, lyrics/sleep/speed/A-B/share actions, cast and
queue. Rest of the app (Aurelia Home/Library/mini-player) untouched.
