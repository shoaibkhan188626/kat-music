const shuffleArr = (a) => {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};

let entryCounter = 0;
// Logical queue entry identity (YT Music style): the same song may appear
// many times in one queue; every occurrence is its own entry.
function makeEntryId() {
  entryCounter += 1;
  return `qe-${Date.now().toString(36)}-${entryCounter.toString(36)}-${Math.floor(Math.random() * 0xffffffff).toString(36)}`;
}

function toPlayerTrack(track) {
  return {
    id: String(track.id),
    entryId: track.entryId || makeEntryId(),
    source: track.source || (String(track.id).startsWith('ytmusic:') ? 'ytmusic' : 'local'),
    url: track.url,
    title: track.title,
    artist: track.artist,
    album: track.album,
    artwork: track.artwork,
    duration: track.duration,
  };
}

// Give every queue row a unique entryId, preserving ids already present and
// reusing the previous queue's ids where the row at the same position is the
// same track (native queue may drop custom fields on some builds).
function withEntryIds(queue, previous = []) {
  const seen = new Set();
  return (queue || []).map((track, index) => {
    let entryId = track.entryId;
    if (!entryId || seen.has(entryId)) {
      const prev = previous[index];
      entryId = prev && String(prev.id) === String(track.id) && prev.entryId && !seen.has(prev.entryId)
        ? prev.entryId
        : makeEntryId();
    }
    seen.add(entryId);
    return entryId === track.entryId ? track : {...track, entryId};
  });
}

// Resolve a queue row to its index by entryId first (duplicate-safe), then
// by track id + position hint, then by unique track id. -1 when missing.
function resolveEntryIndex(queue, entry) {
  if (!Array.isArray(queue) || !entry) return -1;
  if (entry.entryId) {
    const byEntry = queue.findIndex((q) => q.entryId === entry.entryId);
    if (byEntry >= 0) return byEntry;
  }
  const id = String(entry.id);
  const hint = Number(entry.index);
  if (Number.isInteger(hint) && queue[hint] && String(queue[hint].id) === id) return hint;
  const matches = queue.map((q, i) => (String(q.id) === id ? i : -1)).filter((i) => i >= 0);
  return matches.length === 1 ? matches[0] : -1;
}

function clampQueueIndex(index, length) {
  const requested = Number(index);
  if (!Number.isFinite(requested) || !Number.isInteger(length) || length <= 0) return 0;
  return Math.max(0, Math.min(Math.trunc(requested), length - 1));
}

export {shuffleArr, toPlayerTrack, clampQueueIndex, makeEntryId, withEntryIds, resolveEntryIndex};
