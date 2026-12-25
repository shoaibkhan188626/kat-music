import { STORAGE_KEYS as K } from "../src/storage/keys";

import {
  validateStoredValue,
  decodeStoredEntries,
} from "../src/storage/validation";

describe("Persisted storage validation", () => {
  test("accepts missing stored values", () => {
    expect(
      validateStoredValue(K.FAVOURITES, null),
    ).toBe(true);
  });

  test("accepts valid array-based storage", () => {
    for (const key of [
      K.FAVOURITES,
      K.PLAYLISTS,
      K.RECENT,
      K.IMPORTED,
    ]) {
      expect(validateStoredValue(key, [])).toBe(true);
    }
  });

  test("rejects invalid array-based storage", () => {
    expect(
      validateStoredValue(K.IMPORTED, {}),
    ).toBe(false);

    expect(
      validateStoredValue(K.PLAYLISTS, "invalid"),
    ).toBe(false);
  });

  test("accepts valid object-based storage", () => {
    expect(
      validateStoredValue(K.SETTINGS, { speed: 1 }),
    ).toBe(true);

    expect(
      validateStoredValue(K.RESUME, {
        track: { id: "1" },
      }),
    ).toBe(true);
  });

  test("rejects arrays for object-based storage", () => {
    expect(
      validateStoredValue(K.SETTINGS, []),
    ).toBe(false);
  });

  test("validates dark mode as a boolean", () => {
    expect(validateStoredValue(K.DARK_MODE, true)).toBe(true);
    expect(validateStoredValue(K.DARK_MODE, false)).toBe(true);
    expect(validateStoredValue(K.DARK_MODE, "false")).toBe(false);
  });

  test("accepts valid listening counts", () => {
    expect(
      validateStoredValue(K.COUNTS, {
        "1": 5,
        "2": 0,
      }),
    ).toBe(true);
  });

  test("rejects invalid listening counts", () => {
    for (const value of [-1, NaN, Infinity, "5"]) {
      expect(
        validateStoredValue(K.COUNTS, {
          "1": value,
        }),
      ).toBe(false);
    }
  });

  test("rejects invalid last-played timestamps", () => {
    expect(
      validateStoredValue(K.LAST_PLAYED, {
        "1": -1,
      }),
    ).toBe(false);
  });

  test("decodes valid persisted entries", () => {
    const result = decodeStoredEntries([
      [K.FAVOURITES, '["1","2"]'],
      [K.DARK_MODE, "true"],
      [K.COUNTS, '{"1":5}'],
    ]);

    expect(result.invalidKeys).toEqual([]);
    expect(result.values[K.FAVOURITES]).toEqual(["1", "2"]);
    expect(result.values[K.DARK_MODE]).toBe(true);
    expect(result.values[K.COUNTS]).toEqual({ "1": 5 });
  });

  test("isolates malformed JSON without losing valid entries", () => {
    const result = decodeStoredEntries([
      [K.FAVOURITES, "{invalid"],
      [K.DARK_MODE, "true"],
    ]);

    expect(result.invalidKeys).toEqual([K.FAVOURITES]);
    expect(result.values[K.FAVOURITES]).toBeNull();
    expect(result.values[K.DARK_MODE]).toBe(true);
  });

  test("isolates structurally invalid persisted values", () => {
    const result = decodeStoredEntries([
      [K.IMPORTED, "{}"],
      [K.SETTINGS, "[]"],
      [K.COUNTS, '{"1":"5"}'],
      [K.PLAYLISTS, "[]"],
    ]);

    expect(result.invalidKeys).toEqual([
      K.IMPORTED,
      K.SETTINGS,
      K.COUNTS,
    ]);

    expect(result.values[K.PLAYLISTS]).toEqual([]);
  });
});