const fmt = (s) => {
  if (!isFinite(s) || s < 0) {
    s = 0;
  }
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
};
const fmtSize = (b) =>
  !b
    ? "—"
    : b > 1073741824
    ? `${(b / 1073741824).toFixed(1)} GB`
    : b > 1048576
    ? `${(b / 1048576).toFixed(1)} MB`
    : `${Math.round(b / 1024)} KB`;
const fmtDur = (s) =>
  `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
const AUDIO_EXTENSIONS = {
  flac: "FLAC",
  mp3: "MP3",
  m4a: "M4A",
  aac: "AAC",
  ogg: "OGG",
  oga: "OGG",
  opus: "OPUS",
  wav: "WAV",
  wave: "WAV",
  alac: "ALAC",
  aiff: "AIFF",
  aif: "AIFF",
  wma: "WMA",
  m4b: "M4B",
};

const AUDIO_MIME_TYPES = {
  "audio/flac": "FLAC",
  "audio/x-flac": "FLAC",
  "audio/mpeg": "MP3",
  "audio/mp3": "MP3",
  "audio/mp4": "M4A",
  "audio/x-m4a": "M4A",
  "audio/aac": "AAC",
  "audio/aacp": "AAC",
  "audio/ogg": "OGG",
  "application/ogg": "OGG",
  "audio/opus": "OPUS",
  "audio/wav": "WAV",
  "audio/wave": "WAV",
  "audio/x-wav": "WAV",
  "audio/alac": "ALAC",
  "audio/aiff": "AIFF",
  "audio/x-aiff": "AIFF",
  "audio/x-ms-wma": "WMA",
};

const extOf = (track) => {
  if (!track) {
    return "AUDIO";
  }

  const mime = String(track.mime || "")
    .split(";")[0]
    .trim()
    .toLowerCase();

  // Explicit codec metadata takes precedence over container names.
  if (mime === "audio/alac") {
    return "ALAC";
  }

  for (const source of [track.path, track.url]) {
    if (!source) {
      continue;
    }

    let normalized = String(source)
      .split(/[?#]/)[0]
      .toLowerCase();

    try {
      normalized = decodeURIComponent(normalized);
    } catch {
      // Preserve the original path if URI decoding fails.
    }

    const match = normalized.match(/\.([a-z0-9]+)$/);

    if (
      match &&
      Object.prototype.hasOwnProperty.call(
        AUDIO_EXTENSIONS,
        match[1],
      )
    ) {
      return AUDIO_EXTENSIONS[match[1]];
    }
  }

  if (
    Object.prototype.hasOwnProperty.call(
      AUDIO_MIME_TYPES,
      mime,
    )
  ) {
    return AUDIO_MIME_TYPES[mime];
  }

  return "AUDIO";
};
const isLossless = (t) => ["FLAC", "WAV", "ALAC", "AIFF"].includes(extOf(t));

// Actual format badge: "MP3 \u2022 320 kbps \u2022 8.4 MB". Bitrate derived
// from file size / duration for lossy formats; lossless shows bit depth /
// sample rate only when metadata carries them. Unknown parts are hidden.
const formatBadge = (track) => {
  if (!track) return "";
  const ext = extOf(track);
  const parts = [ext];
  const size = Number(track.size) || 0;
  const duration = Number(track.duration) || 0;
  if (isLossless(track)) {
    const depth = Number(track.bitDepth || track.bitsPerSample) || 0;
    const rate = Number(track.sampleRate || track.sampleRateHz) || 0;
    if (depth > 0 && rate > 0) {
      const khz = rate >= 1000 ? `${(rate / 1000).toFixed(1).replace(/\.0$/, "")} kHz` : `${rate} Hz`;
      parts.push(`${depth}-bit / ${khz}`);
    } else if (depth > 0) {
      parts.push(`${depth}-bit`);
    } else if (rate > 0) {
      parts.push(rate >= 1000 ? `${(rate / 1000).toFixed(1).replace(/\.0$/, "")} kHz` : `${rate} Hz`);
    }
  } else if (size > 0 && duration > 0) {
    const kbps = Math.round((size * 8) / duration / 1000);
    if (kbps > 0) parts.push(`${kbps} kbps`);
  }
  if (size > 0) parts.push(fmtSize(size));
  return parts.join(" \u2022 ");
};

// Quality tier for the format badge: colour + signal-bars shape cue.
// MP3/lossy by derived kbps: 128 silver, 192 yellow, 256 blue,
// 320 vermilion. Lossless (FLAC etc): emerald with a diamond cue.
const qualityTier = (track) => {
  if (!track) return {id: "unknown", color: "#9A9A9A", bars: 0, diamond: false};
  if (isLossless(track)) {
    return {id: "lossless", color: "#10B981", bars: 4, diamond: true};
  }
  const size = Number(track.size) || 0;
  const duration = Number(track.duration) || 0;
  const kbps = size > 0 && duration > 0
    ? Math.round((size * 8) / duration / 1000) : 0;
  if (kbps >= 288) return {id: "320", color: "#E63A1E", bars: 4, diamond: false};
  if (kbps >= 224) return {id: "256", color: "#3B82F6", bars: 3, diamond: false};
  if (kbps >= 160) return {id: "192", color: "#EAB308", bars: 2, diamond: false};
  if (kbps > 0) return {id: "128", color: "#C0C6CE", bars: 1, diamond: false};
  return {id: "unknown", color: "#9A9A9A", bars: 0, diamond: false};
};

export { fmt, fmtSize, fmtDur, extOf, isLossless, formatBadge, qualityTier };
