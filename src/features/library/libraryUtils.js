const CHIPS = [
  "Songs",
  "Favourites",
  "Recent",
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

export { CHIPS, SORTS, sortTracks };
