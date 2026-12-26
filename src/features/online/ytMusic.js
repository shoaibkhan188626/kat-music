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

export function buildSearchBody(query, { hl = "en", gl = "IN", continuation } = {}) {
  const body = {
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
  if (continuation) body.continuation = continuation;
  return body;
}

export function normalizeQuery(query) {
  return String(query || "").trim().toLowerCase().replace(/\s+/g, " ");
}

// Fast search: 5-minute LRU-ish cache + in-flight dedupe so retyping,
// backspacing and repeat searches are instant and never double-fetch.
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX = 50;
const searchCache = new Map();
const inFlight = new Map();
export function clearSearchCache() { searchCache.clear(); inFlight.clear(); }
export function peekSearchCache(query, now = Date.now()) {
  const hit = searchCache.get(normalizeQuery(query));
  if (!hit || now - hit.at > CACHE_TTL_MS) return null;
  return hit.page;
}
function storeCache(key, page) {
  searchCache.delete(key);
  searchCache.set(key, { at: Date.now(), page });
  while (searchCache.size > CACHE_MAX) {
    searchCache.delete(searchCache.keys().next().value);
  }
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

export function parseContinuation(json) {
  let token = null;
  (function walk(node) {
    if (token || !node || typeof node !== "object") return;
    const c = node.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token
      || node.nextContinuationData?.continuation
      || node.continuationCommand?.token;
    if (typeof c === "string" && c) { token = c; return; }
    for (const key of Object.keys(node)) walk(node[key]);
  })(json);
  return token;
}

export function parseSearchPage(json) {
  return { tracks: parseSearchResponse(json), continuation: parseContinuation(json) };
}

export class YtMusicError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = "YtMusicError";
    this.kind = kind; // "blocked" | "http" | "network" | "parse"
  }
}

// Guest search page. `fetchImpl` injectable for tests. Returns
// {tracks, continuation, cached, elapsedMs}. Timeout-guarded so a hung
// network never leaves the spinner running.
export async function searchYtMusicPage(query, { fetchImpl, signal, continuation, timeoutMs = 8000 } = {}) {
  const q = String(query || "").trim();
  if (!q && !continuation) return { tracks: [], continuation: null, cached: false, elapsedMs: 0 };
  const key = normalizeQuery(q);
  if (!continuation) {
    const hit = peekSearchCache(q);
    if (hit) return { ...hit, cached: true, elapsedMs: 0 };
    if (inFlight.has(key) && !fetchImpl) return inFlight.get(key);
  }
  const started = Date.now();
  const run = (async () => {
    const doFetch = fetchImpl || globalThis.fetch;
    let timer = null;
    let fetchSignal = signal;
    if (!signal && typeof AbortController !== "undefined" && timeoutMs > 0) {
      const controller = new AbortController();
      fetchSignal = controller.signal;
      timer = setTimeout(() => controller.abort(), timeoutMs);
    }
    let res;
    try {
      res = await doFetch(SEARCH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildSearchBody(q, { continuation })),
        signal: fetchSignal,
      });
    } catch (e) {
      if (e && e.name === "AbortError" && signal) throw e;
      throw new YtMusicError("network", "YouTube Music unreachable");
    } finally {
      if (timer) clearTimeout(timer);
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
    const page = { ...parseSearchPage(json), cached: false, elapsedMs: Date.now() - started };
    if (!continuation) storeCache(key, page);
    return page;
  })();
  if (!continuation && !fetchImpl) {
    inFlight.set(key, run);
    run.catch(() => {}).finally(() => inFlight.delete(key));
  }
  return run;
}

export async function searchYtMusic(query, opts = {}) {
  const page = await searchYtMusicPage(query, opts);
  return page.tracks;
}
