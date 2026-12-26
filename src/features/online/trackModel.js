// Unified track model (AUR-P3-001).
//
// One shape for local files and online results so search, queue and
// library code can treat them uniformly. The offline engine keeps its
// existing track objects untouched; `toUnifiedTrack` only *reads* a
// local track and tags it. Online tracks are metadata-only for now:
// `playable` stays false until a playback route is proven, so nothing
// in the player can mistake a search result for a playable file.

export const TRACK_SOURCE = {
  LOCAL: "local",
  YTMUSIC: "ytmusic",
};

export function isOnlineTrack(track) {
  return !!track && track.source === TRACK_SOURCE.YTMUSIC;
}

export function toUnifiedTrack(local) {
  if (!local) return null;
  if (local.source) return local;
  return { ...local, source: TRACK_SOURCE.LOCAL, playable: true };
}

// Build a unified track from provider metadata. `providerId` is the
// provider's own id (YouTube videoId); the unified `id` is namespaced
// so it can never collide with a local file id.
export function createOnlineTrack({
  providerId,
  title,
  artist,
  album,
  durationSec,
  artwork,
  playsText,
}) {
  return {
    id: `${TRACK_SOURCE.YTMUSIC}:${providerId}`,
    providerId,
    source: TRACK_SOURCE.YTMUSIC,
    title: title || "Unknown title",
    artist: artist || "Unknown artist",
    album: album || "",
    duration: Number.isFinite(durationSec) ? durationSec : 0,
    artwork: artwork || null,
    playsText: playsText || "",
    playable: false,
  };
}
