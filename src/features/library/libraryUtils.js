const CHIPS = [
  "Songs",
  "Favourites",
  "Recent",
  "History",
  "Most played",
  "Albums",
  "Artists",
  "Folders",
  "Playlists",
  "Queue",
  "Recently added",
  "Rediscover",
  "Never played",
  "Lossless",
  "Long tracks",
];
const SORTS = [
  ["title", "Title"],
  ["artist", "Artist"],
  ["album", "Album"],
  ["duration", "Duration"],
  ["dateAdded", "Date added"],
  ["size", "File size"],
];

function sortTracks(list, key, sortAsc = true) {
  return [...list].sort((a, b) => {
    let r;

    if (key === "duration" || key === "dateAdded" || key === "size") {
      r = (a[key] || 0) - (b[key] || 0);
    } else {
      r = String(a[key] || "").localeCompare(
        String(b[key] || ""),
      );
    }

    return sortAsc ? r : -r;
  });
}

function groupTracks(tracks, keyFn) {
  const groups = new Map();

  for (const track of tracks) {
    const name = String(keyFn(track) || "Unknown");

    if (!groups.has(name)) {
      groups.set(name, []);
    }

    groups.get(name).push(track);
  }

  return Array.from(
    groups,
    ([name, list]) => ({ name, list }),
  ).sort((a, b) => a.name.localeCompare(b.name));
}

function buildLibraryGroups(tracks) {
  return {
    Albums: groupTracks(tracks, track => track.album),

    Artists: groupTracks(tracks, track => track.artist),

    Folders: groupTracks(tracks, track => {
      const path = track.path || "";
      const parts = path.split("/");

      return parts.length > 1
        ? parts[parts.length - 2]
        : "Imported";
    }),
  };
}

function searchLibrary(query, tracks, groups) {
  const normalized = query.trim().toLowerCase();

  if (!normalized) {
    return null;
  }

  const matches = track =>
    [track.title, track.artist, track.album]
      .join(" ")
      .toLowerCase()
      .includes(normalized);

  return {
    songs: tracks.filter(matches),

    albums: groups.Albums.filter(group =>
      group.name.toLowerCase().includes(normalized),
    ),

    artists: groups.Artists.filter(group =>
      group.name.toLowerCase().includes(normalized),
    ),
  };
}

export {
  CHIPS,
  SORTS,
  sortTracks,
  groupTracks,
  buildLibraryGroups,
  searchLibrary,
};
