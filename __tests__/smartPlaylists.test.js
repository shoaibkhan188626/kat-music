import {
  buildSmartPlaylists,
} from "../src/features/playlists/smartPlaylists";

const DAY = 86400000;
const now = 100 * DAY;

const tracks = [
  { id: "a", title: "A", path: "/music/a.flac" },
  { id: "b", title: "B", path: "/music/b.mp3" },
  { id: "c", title: "C", path: "/music/c.wav" },
  { id: "d", title: "D", path: "/music/d.mp3" },
];

function build(overrides = {}) {
  return buildSmartPlaylists({
    tracks,
    favourites: ["a", "missing"],
    counts: { a: 10, b: 20, c: 2 },
    recent: ["b", "a", "b", "missing"],
    lastPlayedAt: {
      a: now - DAY,
      b: now - 40 * DAY,
      c: now - 5 * DAY,
    },
    now,
    ...overrides,
  });
}

function ids(collections, key) {
  return collections.find(
    item => item.id === `smart:${key}`,
  ).ids;
}

test("creates seven smart collections", () => {
  expect(build()).toHaveLength(7);
});

test("resolves available favourites", () => {
  expect(ids(build(), "favourites")).toEqual(["a"]);
});

test("ranks songs by qualified play count", () => {
  expect(ids(build(), "most-played"))
    .toEqual(["b", "a", "c"]);
});

test("preserves recent order and removes duplicates", () => {
  expect(ids(build(), "recent")).toEqual(["b", "a"]);
});

test("includes only songs played this week", () => {
  expect(ids(build(), "weekly")).toEqual(["a", "c"]);
});

test("finds unplayed tracks", () => {
  expect(ids(build(), "unplayed")).toEqual(["d"]);
});

test("identifies FLAC as lossless", () => {
  expect(ids(build(), "lossless")).toContain("a");
  expect(ids(build(), "lossless")).not.toContain("b");
});

test("rediscovers older listening history", () => {
  expect(ids(build(), "rediscover")).toEqual(["b"]);
});

test("deduplicates library identities", () => {
  expect(ids(build({
    tracks: [...tracks, tracks[0]],
  }), "favourites")).toEqual(["a"]);
});

test("respects most-played limit", () => {
  expect(ids(build({ limit: 1 }), "most-played"))
    .toEqual(["b"]);
});

test("handles empty library", () => {
  expect(build({ tracks: [] }).every(
    item => item.ids.length === 0,
  )).toBe(true);
});

test("ignores invalid and negative counts", () => {
  expect(ids(build({
    counts: { a: NaN, b: -5 },
  }), "most-played")).toEqual([]);
});
