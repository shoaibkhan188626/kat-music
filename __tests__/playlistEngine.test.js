import {
  normalizePlaylistName,
  normalizeTrackIds,
  validatePlaylistName,
  migratePlaylists,
  createPlaylistRecord,
  renamePlaylist,
  addPlaylistTracks,
  removePlaylistTracks,
  movePlaylistTrack,
  setPlaylistDescription,
} from "../src/features/playlists/playlistEngine";

const fixture = () => [{
  id: "p1",
  name: "Evening",
  ids: ["a", "b", "c"],
  description: "",
  createdAt: 100,
  updatedAt: 100,
  version: 1,
}];

test("normalizes names", () => {
  expect(normalizePlaylistName("  Night   Drive  "))
    .toBe("Night Drive");
});

test("rejects empty names", () => {
  expect(validatePlaylistName(" ").valid).toBe(false);
});

test("rejects long names", () => {
  expect(validatePlaylistName("a".repeat(81)).valid)
    .toBe(false);
});

test("rejects duplicate names", () => {
  expect(validatePlaylistName(" evening ", fixture()).valid)
    .toBe(false);
});

test("allows unchanged names", () => {
  expect(validatePlaylistName("Evening", fixture(), "p1").valid)
    .toBe(true);
});

test("normalizes numeric IDs", () => {
  expect(normalizeTrackIds([1, "1", 2]))
    .toEqual(["1", "2"]);
});

test("rejects invalid IDs", () => {
  expect(normalizeTrackIds([null, {}, "", " ", NaN, "a"]))
    .toEqual(["a"]);
});

test("preserves track order", () => {
  expect(normalizeTrackIds(["c", "a", "c", "b"]))
    .toEqual(["c", "a", "b"]);
});

test("migrates legacy playlists", () => {
  expect(migratePlaylists([{
    id: 1,
    name: "Legacy",
    ids: ["a", "a", "b"],
  }])).toEqual([{
    id: "1",
    name: "Legacy",
    ids: ["a", "b"],
    description: "",
    createdAt: null,
    updatedAt: null,
    version: 1,
  }]);
});

test("handles malformed collections", () => {
  expect(migratePlaylists(null)).toEqual([]);
  expect(migratePlaylists({})).toEqual([]);
});

test("removes invalid records", () => {
  expect(migratePlaylists([null, {}, { id: "" }]))
    .toEqual([]);
});

test("deduplicates playlist identities", () => {
  expect(migratePlaylists([
    { id: 1, name: "A" },
    { id: "1", name: "B" },
  ])).toHaveLength(1);
});

test("migration is idempotent", () => {
  const migrated = migratePlaylists(fixture());
  expect(migratePlaylists(migrated)).toEqual(migrated);
});

test("creates playlist metadata", () => {
  expect(createPlaylistRecord(
    fixture(), "Morning", ["a", "a"], 200,
  )).toMatchObject({
    name: "Morning",
    ids: ["a"],
    createdAt: 200,
    updatedAt: 200,
    version: 1,
  });
});

test("generates unique identities", () => {
  const a = createPlaylistRecord([], "A", [], 100);
  const b = createPlaylistRecord([], "B", [], 100);
  expect(a.id).not.toBe(b.id);
});

test("rejects duplicate creation", () => {
  expect(() =>
    createPlaylistRecord(fixture(), "Evening"),
  ).toThrow();
});

test("renames immutably", () => {
  const previous = fixture();
  const next = renamePlaylist(previous, "p1", "Night", 200);

  expect(previous[0].name).toBe("Evening");
  expect(next[0].name).toBe("Night");
  expect(next[0].updatedAt).toBe(200);
});

test("bulk adds unique tracks", () => {
  expect(addPlaylistTracks(
    fixture(), "p1", ["a", "d", "e", "d"],
  )[0].ids).toEqual(["a", "b", "c", "d", "e"]);
});

test("duplicate additions are no-ops", () => {
  const previous = fixture();
  expect(addPlaylistTracks(previous, "p1", ["a", "b"]))
    .toBe(previous);
});

test("bulk removes tracks", () => {
  expect(removePlaylistTracks(
    fixture(), "p1", ["a", "c"],
  )[0].ids).toEqual(["b"]);
});

test("missing removal is a no-op", () => {
  const previous = fixture();
  expect(removePlaylistTracks(previous, "p1", ["missing"]))
    .toBe(previous);
});

test("reorders tracks", () => {
  expect(movePlaylistTrack(
    fixture(), "p1", "c", 0,
  )[0].ids).toEqual(["c", "a", "b"]);
});

test("clamps reorder index", () => {
  expect(movePlaylistTrack(
    fixture(), "p1", "a", 999,
  )[0].ids).toEqual(["b", "c", "a"]);
});

test("rejects invalid reorder index", () => {
  const previous = fixture();
  expect(movePlaylistTrack(previous, "p1", "a", NaN))
    .toBe(previous);
});

test("missing playlist is a no-op", () => {
  const previous = fixture();
  expect(addPlaylistTracks(previous, "missing", ["d"]))
    .toBe(previous);
});

test("updates descriptions", () => {
  expect(setPlaylistDescription(
    fixture(), "p1", "  Late night music  ", 200,
  )[0]).toMatchObject({
    description: "Late night music",
    updatedAt: 200,
  });
});

test("rejects oversized descriptions", () => {
  expect(() => setPlaylistDescription(
    fixture(), "p1", "a".repeat(501),
  )).toThrow();
});

test("preserves unavailable track references", () => {
  expect(migratePlaylists(fixture())[0].ids)
    .toEqual(["a", "b", "c"]);
});
