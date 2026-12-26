// Store file identity only. Private links and their query strings stay out of library storage.
export function validFileLink(input) {
  const match = /^https:\/\/([a-z0-9.-]+)(?::\d+)?\/[^\s]+$/i.exec(input.trim());
  if (!match) return false;
  const domain = match[1].toLowerCase().replace(/\.+$/, "");
  return !["youtube.com","youtu.be","youtube-nocookie.com","googlevideo.com"]
    .some(host => domain === host || domain.endsWith("." + host));
}

export function offlineTrack(file, meta = {}, title = "") {
  if (!file?.path || !file.id || !(file.size > 0)) throw new Error("Invalid file.");
  return {
    id: file.id, sourceUri: "aurelia:" + file.id,
    url: "file://" + file.path, path: file.path,
    title: title.trim() || meta.title || "Saved audio " + file.id.slice(-6),
    artist: meta.artist || "Unknown artist", album: meta.album || "Unknown album",
    duration: Number.isFinite(meta.duration) ? Math.max(0, meta.duration) : 0,
    artwork: meta.artwork || null, size: file.size, mime: meta.mime || "",
    dateAdded: Date.now() / 1000, metadataVersion: meta.duration ? 1 : 0,
  };
}

export function addOfflineTrack(rows, track) {
  return rows.some(row => row.id === track.id) ? rows : [track, ...rows];
}
