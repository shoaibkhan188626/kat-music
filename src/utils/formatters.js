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

export { fmt, fmtSize, fmtDur, extOf, isLossless };
