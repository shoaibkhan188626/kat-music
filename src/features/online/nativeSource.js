import {validFileLink} from "../downloads/offlineAudio";

const norm = s => String(s || "").trim().replace(/\s+/g, " ").toLowerCase();

export function matchingCopy(song, library) {
  const artist = norm(song?.artist);
  const title = norm(song?.title);
  if (!title || !artist || artist === "unknown artist") return null;
  let match = null;
  for (const row of library) {
    if (!/^(file:\/\/|content:\/\/|\/)/i.test(row?.url || "")) continue;
    if (norm(row.title) !== title || norm(row.artist) !== artist) continue;
    if (song.duration > 0 && row.duration > 0 && Math.abs(song.duration - row.duration) > 3) continue;
    if (match) return null;
    match = row;
  }
  return match;
}

// Only explicit public audio links. Never treat a provider watch page as media.
export function directAudio(input) {
  const url = typeof input === "string" ? input.trim() : "";
  return /^https:\/\/[a-z0-9.-]+\/[^?#\\\s]+\.(?:mp3|m4a|ogg|wav|aac|flac)$/i.test(url)
    && validFileLink(url) ? url : null;
}

export function directTrack(song, input) {
  const url = directAudio(input);
  if (!url || !/^[a-zA-Z0-9_-]{11}$/.test(song?.providerId || "")) return null;
  return {id:"direct:" + song.providerId, source:"direct", url, title:song.title,
    artist:song.artist, artwork:song.artwork || null, album:song.album || ""};
}
