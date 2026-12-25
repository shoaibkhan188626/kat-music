import { isLossless } from "../../utils/formatters";

export function calculateStatistics({
  allTracks,
  groups,
  counts,
  byId,
  favs,
  playlists,
}) {
  const entries = Object.entries(counts);

  const totalPlays = entries.reduce(
    (total, [, count]) => total + count,
    0,
  );

  const topId = [...entries].sort(
    (a, b) => b[1] - a[1],
  )[0];

  const artistPlays = new Map();

  for (const [id, count] of entries) {
    const track = byId[id];

    if (track) {
      const artist = String(track.artist);

      artistPlays.set(
        artist,
        (artistPlays.get(artist) || 0) + count,
      );
    }
  }

  const topArtist = Array.from(artistPlays).sort(
    (a, b) => b[1] - a[1],
  )[0];

  const seen = new Set();
  let dupes = 0;

  for (const track of allTracks) {
    const key = JSON.stringify([
      String(track.title).toLowerCase(),
      String(track.artist).toLowerCase(),
    ]);

    if (seen.has(key)) {
      dupes++;
    }

    seen.add(key);
  }

  return {
    songs: allTracks.length,
    albums: groups.Albums.length,
    artists: groups.Artists.length,

    duration: allTracks.reduce(
      (total, track) => total + (track.duration || 0),
      0,
    ),

    size: allTracks.reduce(
      (total, track) => total + (track.size || 0),
      0,
    ),

    favs: favs.length,
    playlists: playlists.length,
    totalPlays,

    topTrack: topId ? byId[topId[0]] : null,
    topPlays: topId ? topId[1] : 0,
    topArtist: topArtist ? topArtist[0] : null,

    dupes,

    lossless: allTracks.filter(isLossless).length,
  };
}