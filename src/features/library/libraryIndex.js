export function mergeLibraryTracks(imported, scanned) {
  const tracks = [];
  const ids = new Set();

  for (const track of [
    ...(Array.isArray(imported) ? imported : []),
    ...(Array.isArray(scanned) ? scanned : []),
  ]) {
    if (
      !track ||
      typeof track !== "object" ||
      track.id === null ||
      track.id === undefined
    ) {
      continue;
    }

    const id = String(track.id);

    if (!id.trim() || ids.has(id)) {
      continue;
    }

    ids.add(id);
    tracks.push(track);
  }

  return tracks;
}

export function buildTrackIndex(tracks) {
  const index = Object.create(null);

  for (const track of tracks) {
    index[String(track.id)] = track;
  }

  return index;
}