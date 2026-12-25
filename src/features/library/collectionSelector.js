import {
  sortTracks,
} from "./libraryUtils";

import {
  isLossless,
} from "../../utils/formatters";

export function selectCollection({
  chip,
  tracks,
  byId,
  favourites,
  favouriteIds,
  recent,
  counts,
  lastPlayedAt,
  sort,
  sortAsc,
  now = Date.now(),
}) {
  switch (chip) {
    case "Favourites":
      return favourites
        .map(id => byId[id])
        .filter(Boolean);

    case "Recent":
      return recent
        .map(id => byId[id])
        .filter(Boolean);

    case "Most played":
      return tracks
        .filter(track => counts[String(track.id)])
        .sort((a, b) =>
          (counts[String(b.id)] || 0) -
          (counts[String(a.id)] || 0),
        );

    case "Recently added":
      return [...tracks]
        .sort((a, b) =>
          (b.dateAdded || 0) - (a.dateAdded || 0),
        )
        .slice(0, 100);

    case "Rediscover":
      return tracks.filter(track => {
        const id = String(track.id);
        const last = lastPlayedAt[id];

        return (
          (favouriteIds.has(id) || counts[id]) &&
          (!last || now - last > 30 * 864e5)
        );
      });

    case "Never played":
      return tracks.filter(
        track => !counts[String(track.id)],
      );

    case "Lossless":
      return tracks.filter(isLossless);

    case "Long tracks":
      return tracks.filter(
        track => track.duration > 360,
      );

    default:
      return sortTracks(tracks, sort, sortAsc);
  }
}
