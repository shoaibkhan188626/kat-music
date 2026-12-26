// Stats / Wrapped from play history + counts.
function wrappedStats({history = [], counts = {}, tracksById = {}}) {
  const byArtist = {};
  let online = 0, local = 0, totalMs = 0;
  history.forEach((e) => {
    if (e.source && e.source !== "local") online++; else local++;
    if (e.artist) byArtist[e.artist] = (byArtist[e.artist] || 0) + 1;
    totalMs += (e.duration || 0) * 1000;
  });
  const topArtists = Object.entries(byArtist).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([artist, plays]) => ({artist, plays}));
  const topTracks = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([id, plays]) => ({id, plays, title: (tracksById[id] || {}).title || id}));
  return {totalPlays: history.length, online, local, listeningMs: totalMs, topArtists, topTracks};
}
export {wrappedStats};
