import {
  lyricsStorageKey,
  validateLyricsText,
  createLyricsStore,
  MAX_LYRICS_LENGTH,
} from "../src/features/lyrics/lyricsStore";

function fixture() {
  const records = new Map();

  const storage = {
    getItem: jest.fn(async key =>
      records.get(key) ?? null,
    ),

    setItem: jest.fn(async (key, value) => {
      records.set(key, value);
    }),

    removeItem: jest.fn(async key => {
      records.delete(key);
    }),
  };

  return {
    storage,
    store: createLyricsStore(storage),
    track: {
      id: "song-1",
      path: "/music/song.flac",
    },
  };
}

test("generates stable track association", () => {
  const track = { id: 1, path: "/song.flac" };

  expect(lyricsStorageKey(track))
    .toBe(lyricsStorageKey({ ...track }));
});

test("distinguishes reused IDs with different paths", () => {
  expect(lyricsStorageKey({ id: 1, path: "/a" }))
    .not.toBe(
      lyricsStorageKey({ id: 1, path: "/b" }),
    );
});

test("rejects missing track identity", () => {
  expect(() => lyricsStorageKey({})).toThrow();
});

test("rejects empty lyrics", () => {
  expect(() => validateLyricsText("  ")).toThrow();
});

test("rejects oversized lyrics", () => {
  expect(() =>
    validateLyricsText(
      "a".repeat(MAX_LYRICS_LENGTH + 1),
    ),
  ).toThrow();
});

test("preserves timestamps during normalization", () => {
  expect(validateLyricsText(
    "\uFEFF[00:01]A\r\n[00:02]B",
  )).toBe("[00:01]A\n[00:02]B");
});

test("returns null for missing association", async () => {
  const f = fixture();

  expect(await f.store.read(f.track)).toBeNull();
});

test("persists imported synchronized lyrics", async () => {
  const f = fixture();

  await f.store.save(
    f.track,
    "[00:01]Hello",
    "imported",
  );

  const result = await f.store.read(f.track);

  expect(result.origin).toBe("imported");
  expect(result.raw).toBe("[00:01]Hello");
  expect(result.type).toBe("synchronized");
});

test("persists edited plain lyrics", async () => {
  const f = fixture();

  await f.store.save(f.track, "Edited text");

  expect((await f.store.read(f.track)).text)
    .toBe("Edited text");
});

test("serializes overlapping saves", async () => {
  const f = fixture();

  await Promise.all([
    f.store.save(f.track, "First"),
    f.store.save(f.track, "Second"),
  ]);

  expect((await f.store.read(f.track)).raw)
    .toBe("Second");
});

test("removes only selected association", async () => {
  const f = fixture();
  const other = { id: "song-2" };

  await f.store.save(f.track, "First");
  await f.store.save(other, "Second");
  await f.store.remove(f.track);

  expect(await f.store.read(f.track)).toBeNull();

  expect((await f.store.read(other)).raw)
    .toBe("Second");
});

test("rejects corrupted stored records", async () => {
  const f = fixture();

  f.storage.getItem.mockResolvedValue("{bad json");

  await expect(f.store.read(f.track)).rejects.toThrow();
});

test("rejects unsupported record versions", async () => {
  const f = fixture();

  f.storage.getItem.mockResolvedValue(
    JSON.stringify({ version: 99 }),
  );

  await expect(f.store.read(f.track)).rejects.toThrow();
});

test("failed write does not poison subsequent operations", async () => {
  const f = fixture();

  f.storage.setItem.mockRejectedValueOnce(
    new Error("Storage failure"),
  );

  await expect(
    f.store.save(f.track, "First"),
  ).rejects.toThrow();

  await expect(
    f.store.save(f.track, "Second"),
  ).resolves.toMatchObject({
    raw: "Second",
  });
});

test("rejects invalid lyrics origin", async () => {
  const f = fixture();

  await expect(
    f.store.save(f.track, "Hello", "unknown"),
  ).rejects.toThrow();
});
