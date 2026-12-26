# AUR-P3-001 — YouTube Music integration, feasibility phase

Date: 2026-12-26. Branch: `feat/ytmusic-p3-001`. Offline engine untouched.

## Proven

- Guest (no-auth) InnerTube search works from a residential network:
  `POST music.youtube.com/youtubei/v1/search`, `WEB_REMIX` client,
  Songs filter. Live run through the shipped adapter returned 20
  tracks with title, artist, album, duration, plays, artwork, videoId.
- Datacenter IPs get HTTP 403 ("automated queries"). The adapter maps
  that to a calm inline error; local search is never disturbed.

## Why not youtubei.js

v18.3.0 is ~16 MB unpacked and bundles a JS parser (meriyah) +
protobuf aimed at stream deciphering. Heavy for Hermes, and playback
extraction is out of scope. Guest search/metadata needs one POST, so
`src/features/online/ytMusic.js` is a zero-dependency fetch-only
client (Hermes-safe, injectable fetch for tests).

## What landed

- `src/features/online/trackModel.js` — unified track shape;
  online tracks namespaced `ytmusic:<videoId>`, `playable: false`
  until a playback route is proven.
- `src/features/online/ytMusic.js` — guest search adapter + pure
  parser (dedupe, subtitle/duration parsing, typed errors).
- `src/components/OnlineSearchSection.js` — Bauhaus YOUTUBE MUSIC
  section inside Search: debounced, abortable, loading/error/empty
  states, ONLINE marker. Tap shows "online playback coming next".
- `__tests__/ytMusic.test.js` — 7 tests, fixture mirrors live shape.

## Not yet / blocked

- Playback: no stream route implemented or claimed. Next phase must
  decide the route (official API limits vs InnerTube player) with
  Shoaib; nothing here circumvents anything.
- Auth, library sync, downloads: not started, by design.
- On-device verification pending (aggressive testing later, per
  Shoaib 2026-12-26). Verified so far: unit tests + live adapter run
  on PC network + Babel parse of App.js/component.
