import { isLossless } from "../../utils/formatters";

export function buildSmartPlaylists({
  tracks = [],
  favourites = [],
  counts = {},
  recent = [],
  lastPlayedAt = {},
  now = Date.now(),
  limit = 100,
} = {}) {
  const unique = new Map();

  for (const track of tracks) {
    if (track?.id == null) continue;

    const id = String(track.id);

    if (!unique.has(id)) {
      unique.set(id, track);
    }
  }

  const library = [...unique.values()];

  const favouriteIds = new Set(
    favourites.map(String),
  );

  const count = track => {
    const value = Number(counts[String(track.id)]);

    return Number.isFinite(value) && value > 0
      ? value
      : 0;
  };

  const lastPlayed = track => {
    const value = Number(
      lastPlayedAt[String(track.id)],
    );

    return Number.isFinite(value) &&
      value > 0 &&
      value <= now
      ? value
      : 0;
  };

  const recentTracks = [...new Set(recent.map(String))]
    .map(id => unique.get(id))
    .filter(Boolean);

  const recentCutoff = now - 7 * 86400000;

  const definitions = [
    {
      id: "smart:favourites",
      name: "Favourites",
      description: "Songs you have marked as favourites",
      tracks: library.filter(track =>
        favouriteIds.has(String(track.id)),
      ),
    },
    {
      id: "smart:most-played",
      name: "Most Played",
      description: "Your most frequently played songs",
      tracks: library
        .filter(track => count(track) > 0)
        .sort((a, b) =>
          count(b) - count(a) ||
          lastPlayed(b) - lastPlayed(a),
        )
        .slice(0, limit),
    },
    {
      id: "smart:recent",
      name: "Recently Played",
      description: "Your latest listening history",
      tracks: recentTracks.slice(0, limit),
    },
    {
      id: "smart:weekly",
      name: "This Week",
      description: "Songs played in the last seven days",
      tracks: library
        .filter(track => lastPlayed(track) >= recentCutoff &&
          lastPlayed(track) > 0)
        .sort((a, b) => lastPlayed(b) - lastPlayed(a)),
    },
    {
      id: "smart:unplayed",
      name: "Unplayed",
      description: "Songs without a recorded qualified play",
      tracks: library.filter(track => count(track) === 0),
    },
    {
      id: "smart:lossless",
      name: "Lossless Collection",
      description: "Lossless audio formats",
      tracks: library.filter(track =>
        isLossless(track),
      ),
    },
    {
      id: "smart:rediscover",
      name: "Rediscover",
      description: "Previously played songs not heard for 30 days",
      tracks: library
        .filter(track =>
          count(track) > 0 &&
          lastPlayed(track) > 0 &&
          now - lastPlayed(track) >= 30 * 86400000,
        )
        .sort((a, b) => lastPlayed(a) - lastPlayed(b))
        .slice(0, limit),
    },
  ];

  return definitions.map(item => ({
    ...item,
    smart: true,
    ids: item.tracks.map(track => String(track.id)),
  }));
}
