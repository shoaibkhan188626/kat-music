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
const extOf = (t) => {
  const src = (t.path || t.mime || "").toLowerCase();
  const m = src.match(/\.(flac|mp3|m4a|aac|ogg|opus|wav|alac|aiff|wma)$/);
  if (m) {
    return m[1].toUpperCase();
  }
  if (src.includes("flac")) {
    return "FLAC";
  }
  if (src.includes("mpeg")) {
    return "MP3";
  }
  if (src.includes("mp4") || src.includes("m4a")) {
    return "M4A";
  }
  if (src.includes("ogg")) {
    return "OGG";
  }
  if (src.includes("wav")) {
    return "WAV";
  }
  return "AUDIO";
};
const isLossless = (t) => ["FLAC", "WAV", "ALAC", "AIFF"].includes(extOf(t));

export { fmt, fmtSize, fmtDur, extOf, isLossless };
