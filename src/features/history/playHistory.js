// Play history (YT Music style): every play, local or online, newest first,
// grouped Today / Yesterday / Earlier. Online entries keep their metadata so
// they render and replay even though they are not in the local library.
const HISTORY_CAP = 500;

function sourceOf(track) {
  if (track.source) return track.source;
  return String(track.id).startsWith('ytmusic:') ? 'ytmusic' : 'local';
}

function historyEntry(track, playedAt = Date.now()) {
  return {
    entryId: `hist-${playedAt.toString(36)}-${Math.floor(Math.random() * 0xffffffff).toString(36)}`,
    trackId: String(track.id),
    source: sourceOf(track),
    title: track.title || 'Unknown title',
    artist: track.artist || '',
    album: track.album || '',
    artwork: track.artwork || null,
    duration: track.duration || 0,
    playedAt,
  };
}

// Record a play. Consecutive replays of the same track collapse into one
// entry with the newest timestamp (YT Music behaviour on repeat-one).
function recordPlay(entries, track, playedAt = Date.now()) {
  const list = Array.isArray(entries) ? entries : [];
  const entry = historyEntry(track, playedAt);
  const rest = list.length && list[0].trackId === entry.trackId ? list.slice(1) : list;
  return [entry, ...rest].slice(0, HISTORY_CAP);
}

function startOfDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function groupHistory(entries, now = Date.now()) {
  const today = startOfDay(now);
  const yesterday = today - 86400000;
  const groups = [
    {key: 'today', title: 'Today', data: []},
    {key: 'yesterday', title: 'Yesterday', data: []},
    {key: 'earlier', title: 'Earlier', data: []},
  ];
  [...(entries || [])]
    .sort((a, b) => b.playedAt - a.playedAt)
    .forEach((entry) => {
      if (entry.playedAt >= today) groups[0].data.push(entry);
      else if (entry.playedAt >= yesterday) groups[1].data.push(entry);
      else groups[2].data.push(entry);
    });
  return groups.filter((g) => g.data.length);
}

function validateHistory(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((e) => e && e.trackId && Number.isFinite(e.playedAt))
    .map((e) => ({...e, trackId: String(e.trackId), source: e.source || 'local'}))
    .slice(0, HISTORY_CAP);
}

export {HISTORY_CAP, historyEntry, recordPlay, groupHistory, validateHistory, sourceOf};
