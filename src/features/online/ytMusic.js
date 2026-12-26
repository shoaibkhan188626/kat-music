// YouTube Music guest search adapter (AUR-P3-001 feasibility).
//
// Why not youtubei.js: v18 is ~16 MB unpacked and ships a JS parser
// (meriyah) plus protobuf for stream deciphering. That is heavy for
// Hermes and aimed at playback extraction, which is out of scope here.
// Guest search + metadata needs exactly one InnerTube POST, so this is
// a zero-dependency, fetch-only client: Hermes-safe, no polyfills, no
// auth, no cookies, no download or stream handling.
//
// Proven 2026-12-26 from Shoaib's network: POST WEB_REMIX search
// returns 200 with musicResponsiveListItemRenderer rows (title,
// artist • album • duration, plays, thumbnail, videoId). Datacenter
// IPs get a 403 "automated queries" page, so failures must surface as
// a calm offline state, never a crash.

import { createOnlineTrack } from "./trackModel";

const SEARCH_URL =
  "https://music.youtube.com/youtubei/v1/search?prettyPrint=false";

// "Songs" filter param for WEB_REMIX search.
const SONGS_PARAMS = "EgWKAQIIAWoKEAoQAxAEEAkQBQ%3D%3D";

export function buildSearchBody(query, { hl = "en", gl = "IN" } = {}) {
  return {
    context: {
      client: {
        clientName: "WEB_REMIX",
        clientVersion: "1.20241202.01.00",
        hl,
        gl,
      },
    },
    query,
    params: SONGS_PARAMS,
  };
}

export function parseDurationText(text) {
  if (!text) return 0;
  const parts = String(text).trim().split(":").map((p) => parseInt(p, 10));
  if (parts.some((p) => Number.isNaN(p))) return 0;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

function runsText(column) {
  const runs =
    column?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
  return runs.map((r) => r.text || "").join("");
}

function itemVideoId(item) {
  return (
    item.playlistItemData?.videoId ||
    item.overlay?.musicItemThumbnailOverlayRenderer?.content
      ?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint
      ?.videoId ||
    null
  );
}

function itemArtwork(item) {
  const thumbs =
    item.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
  if (!thumbs.length) return null;
  // Largest thumbnail, upgraded to a player-friendly size.
  const url = thumbs[thumbs.length - 1].url || "";
  return url.replace(/=w\d+-h\d+/, "=w544-h544") || null;
}

// Second flex column reads "Artist • Album • 4:22" (album optional).
export function parseSubtitle(text) {
  const parts = String(text || "")
    .split("•")
    .map((p) => p.trim())
    .filter(Boolean);
  let durationSec = 0;
  if (parts.length && /^\d+:\d{2}(:\d{2})?$/.test(parts[parts.length - 1])) {
    durationSec = parseDurationText(parts.pop());
  }
  return {
    artist: parts[0] || "",
    album: parts.slice(1).join(" • "),
    durationSec,
  };
}

// Pure parser: InnerTube search JSON -> unified online tracks.
// Dedupes by videoId, skips rows without one.
export function parseSearchResponse(json) {
  const items = [];
  (function walk(node) {
    if (!node || typeof node !== "object") return;
    if (node.musicResponsiveListItemRenderer) {
      items.push(node.musicResponsiveListItemRenderer);
    }
    for (const key of Object.keys(node)) walk(node[key]);
  })(json);

  const seen = new Set();
  const tracks = [];
  for (const item of items) {
    const videoId = itemVideoId(item);
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);
    const cols = (item.flexColumns || []).map(runsText);
    const { artist, album, durationSec } = parseSubtitle(cols[1]);
    tracks.push(
      createOnlineTrack({
        providerId: videoId,
        title: cols[0],
        artist,
        album,
        durationSec,
        artwork: itemArtwork(item),
        playsText: cols[2] || "",
      }),
    );
  }
  return tracks;
}

export class YtMusicError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = "YtMusicError";
    this.kind = kind; // "blocked" | "http" | "network" | "parse"
  }
}

// Guest search. `fetchImpl` is injectable for tests; on device it is
// the global fetch. Throws YtMusicError, never returns partial junk.
export async function searchYtMusic(query, { fetchImpl, signal } = {}) {
  const q = String(query || "").trim();
  if (!q) return [];
  const doFetch = fetchImpl || globalThis.fetch;
  let res;
  try {
    res = await doFetch(SEARCH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildSearchBody(q)),
      signal,
    });
  } catch (e) {
    if (e && e.name === "AbortError") throw e;
    throw new YtMusicError("network", "YouTube Music unreachable");
  }
  if (res.status === 403) {
    throw new YtMusicError("blocked", "YouTube Music blocked this network");
  }
  if (!res.ok) {
    throw new YtMusicError("http", `YouTube Music search failed (${res.status})`);
  }
  let json;
  try {
    json = await res.json();
  } catch (e) {
    throw new YtMusicError("parse", "YouTube Music sent an unreadable reply");
  }
  return parseSearchResponse(json);
}
