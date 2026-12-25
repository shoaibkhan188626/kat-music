import {
  mergeLibraryTracks,
  buildTrackIndex,
} from "../src/features/library/libraryIndex";

describe("Library indexing", () => {
  test("merges imported and scanned tracks", () => {
    const imported = [{ id: "import-1" }];
    const scanned = [{ id: "1" }];

    expect(
      mergeLibraryTracks(imported, scanned),
    ).toEqual([...imported, ...scanned]);
  });

  test("preserves imported track priority", () => {
    const imported = [{ id: "1", title: "Imported" }];
    const scanned = [{ id: "1", title: "Scanned" }];

    expect(
      mergeLibraryTracks(imported, scanned),
    ).toEqual(imported);
  });

  test("removes duplicate scanned identifiers", () => {
    expect(
      mergeLibraryTracks([], [
        { id: "1" },
        { id: "1" },
        { id: "2" },
      ]),
    ).toHaveLength(2);
  });

  test("normalizes numeric and string identifiers", () => {
    expect(
      mergeLibraryTracks([], [
        { id: 1 },
        { id: "1" },
      ]),
    ).toHaveLength(1);
  });

  test("ignores invalid library entries", () => {
    expect(
      mergeLibraryTracks([], [
        null,
        undefined,
        {},
        { id: null },
        { id: "" },
        { id: " " },
        { id: "valid" },
      ]),
    ).toEqual([{ id: "valid" }]);
  });

  test("handles missing library arrays", () => {
    expect(
      mergeLibraryTracks(null, undefined),
    ).toEqual([]);
  });

  test("builds a direct track lookup", () => {
    const track = { id: 42, title: "Song" };
    const index = buildTrackIndex([track]);

    expect(index["42"]).toBe(track);
  });

  test("handles prototype-like track identifiers", () => {
    const first = { id: "__proto__" };
    const second = { id: "constructor" };

    const index = buildTrackIndex([first, second]);

    expect(index["__proto__"]).toBe(first);
    expect(index.constructor).toBe(second);
  });

  test("returns undefined for unknown identifiers", () => {
    const index = buildTrackIndex([]);

    expect(index.constructor).toBeUndefined();
    expect(index.toString).toBeUndefined();
    expect(index.missing).toBeUndefined();
  });

  test("does not mutate source arrays", () => {
    const imported = Object.freeze([{ id: "1" }]);
    const scanned = Object.freeze([{ id: "2" }]);

    expect(
      mergeLibraryTracks(imported, scanned),
    ).toHaveLength(2);

    expect(imported).toHaveLength(1);
    expect(scanned).toHaveLength(1);
  });
});