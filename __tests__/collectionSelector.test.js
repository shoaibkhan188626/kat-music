import {
  selectCollection,
} from "../src/features/library/collectionSelector";

const now = new Date(2026, 11, 26, 12).getTime();

const tracks = [
  {
    id: "a",
    title: "Alpha",
    artist: "Artist A",
    album: "Album A",
    path: "/music/a.flac",
    duration: 400,
    dateAdded: 100,
  },
  {
    id: "b",
    title: "Beta",
    artist: "Artist B",
    album: "Album B",
    path: "/music/b.mp3",
    duration: 180,
    dateAdded: 300,
  },
  {
    id: "c",
    title: "Charlie",
    artist: "Artist C",
    album: "Album C",
    path: "/music/c.mp3",
    duration: 200,
    dateAdded: 200,
  },
];

const byId = Object.fromEntries(
  tracks.map(track => [track.id, track]),
);

function select(chip, overrides = {}) {
  return selectCollection({
    chip,
    tracks,
    byId,
    favourites: ["c", "a"],
    favouriteIds: new Set(["c", "a"]),
    recent: ["b", "a"],
    counts: { a: 3, b: 10 },
    lastPlayedAt: {
      a: now - 40 * 864e5,
      b: now - 864e5,
    },
    now,
    sort: "Title",
    sortAsc: true,
    ...overrides,
  });
}

const ids = items => items.map(item => item.id);

test("preserves favourite ordering", () => {
  expect(ids(select("Favourites")))
    .toEqual(["c", "a"]);
});

test("preserves recent ordering", () => {
  expect(ids(select("Recent")))
    .toEqual(["b", "a"]);
});

test("ranks tracks by play count", () => {
  expect(ids(select("Most played")))
    .toEqual(["b", "a"]);
});

test("ranks recently added tracks", () => {
  expect(ids(select("Recently added")))
    .toEqual(["b", "c", "a"]);
});

test("selects tracks eligible for rediscovery", () => {
  expect(ids(select("Rediscover")))
    .toEqual(["a", "c"]);
});

test("selects never-played tracks", () => {
  expect(ids(select("Never played")))
    .toEqual(["c"]);
});

test("selects long tracks", () => {
  expect(ids(select("Long tracks")))
    .toEqual(["a"]);
});

test("selects lossless tracks", () => {
  expect(ids(select("Lossless")))
    .toEqual(["a"]);
});

test("ignores missing favourite tracks", () => {
  expect(ids(select("Favourites", {
    favourites: ["missing", "a"],
  }))).toEqual(["a"]);
});

test("ignores missing recent tracks", () => {
  expect(ids(select("Recent", {
    recent: ["missing", "b"],
  }))).toEqual(["b"]);
});

test("does not mutate the original library", () => {
  const before = JSON.stringify(tracks);

  select("Recently added");
  select("Most played");

  expect(JSON.stringify(tracks)).toBe(before);
});

test("retains original track object identities", () => {
  expect(select("Favourites")[0]).toBe(tracks[2]);
});

test("does not require analytics for long tracks", () => {
  expect(ids(select("Long tracks", {
    counts: null,
    recent: null,
    favourites: null,
    lastPlayedAt: null,
  }))).toEqual(["a"]);
});

test("does not require analytics for recently added", () => {
  expect(ids(select("Recently added", {
    counts: null,
    recent: null,
    favourites: null,
    lastPlayedAt: null,
  }))).toEqual(["b", "c", "a"]);
});

test("limits recently added tracks to 100", () => {
  const largeLibrary = Array.from(
    { length: 150 },
    (_, index) => ({
      id: String(index),
      dateAdded: index,
    }),
  );

  const result = select("Recently added", {
    tracks: largeLibrary,
  });

  expect(result).toHaveLength(100);
  expect(result[0].id).toBe("149");
});

test("handles an empty library", () => {
  expect(select("Most played", {
    tracks: [],
  })).toEqual([]);
});

test("returns an empty collection when no tracks qualify", () => {
  expect(select("Never played", {
    counts: { a: 1, b: 1, c: 1 },
  })).toEqual([]);
});

test("excludes recently played favourites from rediscovery", () => {
  expect(ids(select("Rediscover", {
    lastPlayedAt: { a: now, b: now, c: now },
  }))).toEqual([]);
});
