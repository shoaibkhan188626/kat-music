# Kat Music — React Native Edition (v15.1.0)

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
  playback speed 0.5–2x, sleep timer with fade-out, A-B repeat, animated visualizer
  (bars/wave/circle), signal-path pill (format/lossless/duration/size/year)
- Mini-player with swipe gestures and progress
- Queue management: play next, add, move up/down, remove with Undo, clear, M3U export
- Playlists: create/rename/delete, add from any track, M3U export to Downloads
- Lyrics from sidecar .lrc/.txt next to the song
- Continue Listening, resume queue+position paused (no autoplay unless enabled)
- Settings: dark/light toggle (also in header), compact rows, haptics, visualizer
  style, speed, rescan, import, clear history
- Listening stats + library health (duplicates, lossless count)
- No internet permission, no account, no ads. English UI, system toast.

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
