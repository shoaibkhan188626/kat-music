import {
  ANALYTICS_KEY,
  createAnalyticsSnapshot,
  validateAnalyticsSnapshot,
  migrateLegacyAnalytics,
  applyAnalyticsSample,
  createAnalyticsRepository,
} from "../src/services/analyticsRepository";

import {
  STORAGE_KEYS,
} from "../src/storage/keys";

const now = new Date(2026, 11, 26, 12).getTime();

function sample(
  id = "a",
  elapsedSeconds = 1,
  qualified = false,
) {
  return {
    session: {
      id,
      sampledAt: now,
    },
    elapsedSeconds,
    qualified,
  };
}

function fixture(initial = {}) {
  const data = new Map(Object.entries(initial));

  const storage = {
    getItem: jest.fn(async key =>
      data.has(key) ? data.get(key) : null,
    ),

    multiGet: jest.fn(async keys =>
      keys.map(key => [
        key,
        data.has(key) ? data.get(key) : null,
      ]),
    ),

    setItem: jest.fn(async (key, value) => {
      data.set(key, value);
    }),
  };

  const repository = createAnalyticsRepository(
    storage,
    { now: () => now },
  );

  return { data, storage, repository };
}

test("creates a valid analytics snapshot", () => {
  expect(validateAnalyticsSnapshot(
    createAnalyticsSnapshot(),
  )).toBe(true);
});

test("rejects unsupported versions", () => {
  expect(validateAnalyticsSnapshot({
    ...createAnalyticsSnapshot(),
    version: 2,
  })).toBe(false);
});

test("rejects invalid play counts", () => {
  expect(validateAnalyticsSnapshot({
    ...createAnalyticsSnapshot(),
    counts: { a: -1 },
  })).toBe(false);
});

test("migrates existing play counts", () => {
  const result = migrateLegacyAnalytics([
    [STORAGE_KEYS.COUNTS, '{"a":12}'],
  ]);

  expect(result.counts.a).toBe(12);
});

test("migrates recent track identities", () => {
  const result = migrateLegacyAnalytics([
    [STORAGE_KEYS.RECENT, '["a","b","a"]'],
  ]);

  expect(result.recent).toEqual(["a", "b"]);
});

test("rejects damaged legacy data", () => {
  expect(() => migrateLegacyAnalytics([
    [STORAGE_KEYS.COUNTS, "{broken"],
  ])).toThrow();
});

test("records elapsed time without incrementing plays", () => {
  const result = applyAnalyticsSample(
    createAnalyticsSnapshot(),
    sample(),
  );

  expect(result.counts).toEqual({});

  expect(result.history.days["2026-12-26"])
    .toEqual({ seconds: 1, plays: 0 });
});

test("updates all qualified play statistics together", () => {
  const result = applyAnalyticsSample(
    createAnalyticsSnapshot(),
    sample("a", 1, true),
  );

  expect(result.counts.a).toBe(1);
  expect(result.recent).toEqual(["a"]);
  expect(result.lastPlayedAt.a).toBe(now);
  expect(result.history.days["2026-12-26"].plays)
    .toBe(1);
});

test("does not mutate the previous snapshot", () => {
  const previous = createAnalyticsSnapshot();

  applyAnalyticsSample(
    previous,
    sample("a", 1, true),
  );

  expect(previous.counts).toEqual({});
  expect(previous.history.days).toEqual({});
});

test("rejects invalid samples", () => {
  const previous = createAnalyticsSnapshot();

  expect(applyAnalyticsSample(
    previous,
    sample("a", 100, true),
  )).toBe(previous);
});

test("handles reserved object property track IDs", () => {
  const result = applyAnalyticsSample(
    createAnalyticsSnapshot(),
    sample("__proto__", 1, true),
  );

  expect(result.counts["__proto__"]).toBe(1);
});

test("initializes an empty installation", async () => {
  const f = fixture();

  const result = await f.repository.initialize();

  expect(result.counts).toEqual({});
  expect(f.data.has(ANALYTICS_KEY)).toBe(true);
});

test("preserves legacy data during migration", async () => {
  const f = fixture({
    [STORAGE_KEYS.COUNTS]: '{"a":5}',
  });

  await f.repository.initialize();

  expect(f.repository.getSnapshot().counts.a)
    .toBe(5);

  expect(f.data.get(STORAGE_KEYS.COUNTS))
    .toBe('{"a":5}');
});

test("prefers unified data over legacy data", async () => {
  const f = fixture({
    [ANALYTICS_KEY]: JSON.stringify({
      ...createAnalyticsSnapshot(),
      counts: { a: 20 },
    }),

    [STORAGE_KEYS.COUNTS]: '{"a":5}',
  });

  expect((await f.repository.initialize()).counts.a)
    .toBe(20);

  expect(f.storage.multiGet).not.toHaveBeenCalled();
});

test("deduplicates concurrent initialization", async () => {
  const f = fixture();

  await Promise.all([
    f.repository.initialize(),
    f.repository.initialize(),
    f.repository.initialize(),
  ]);

  expect(f.storage.getItem).toHaveBeenCalledTimes(1);
});

test("persists analytics without any UI subscribers", async () => {
  const f = fixture();

  await f.repository.ingest(
    sample("a", 1, true),
  );

  expect(JSON.parse(
    f.data.get(ANALYTICS_KEY),
  ).counts.a).toBe(1);
});

test("buffers ordinary elapsed samples until flush", async () => {
  const f = fixture();

  await f.repository.initialize();
  await f.repository.ingest(sample());

  expect(f.repository.isDirty()).toBe(true);

  await f.repository.flush();

  expect(f.repository.isDirty()).toBe(false);

  expect(JSON.parse(
    f.data.get(ANALYTICS_KEY),
  ).history.days["2026-12-26"].seconds).toBe(1);
});

test("serializes concurrent qualified samples", async () => {
  const f = fixture();

  await Promise.all([
    f.repository.ingest(sample("a", 1, true)),
    f.repository.ingest(sample("a", 1, true)),
    f.repository.ingest(sample("b", 1, true)),
  ]);

  expect(f.repository.getSnapshot().counts)
    .toEqual({ a: 2, b: 1 });
});

test("restores analytics after repository recreation", async () => {
  const f = fixture();

  await f.repository.ingest(
    sample("a", 1, true),
  );

  const restarted = createAnalyticsRepository(
    f.storage,
    { now: () => now },
  );

  expect((await restarted.initialize()).counts.a)
    .toBe(1);
});

test("retains dirty data after a failed write", async () => {
  const f = fixture();

  await f.repository.initialize();

  f.storage.setItem.mockRejectedValueOnce(
    new Error("Disk unavailable"),
  );

  await expect(f.repository.ingest(
    sample("a", 1, true),
  )).rejects.toThrow();

  expect(f.repository.isDirty()).toBe(true);
  expect(f.repository.getSnapshot().counts.a).toBe(1);
});

test("recovers failed writes without duplicate plays", async () => {
  const f = fixture();

  await f.repository.initialize();

  f.storage.setItem.mockRejectedValueOnce(
    new Error("Temporary failure"),
  );

  await expect(f.repository.ingest(
    sample("a", 1, true),
  )).rejects.toThrow();

  await f.repository.flush();

  expect(JSON.parse(
    f.data.get(ANALYTICS_KEY),
  ).counts.a).toBe(1);
});

test("does not overwrite corrupt unified storage", async () => {
  const f = fixture({
    [ANALYTICS_KEY]: "{broken",
  });

  await expect(
    f.repository.initialize(),
  ).rejects.toThrow();

  expect(f.storage.setItem).not.toHaveBeenCalled();
});

test("retries initialization after a transient failure", async () => {
  const f = fixture();

  f.storage.getItem.mockRejectedValueOnce(
    new Error("Temporary failure"),
  );

  await expect(
    f.repository.initialize(),
  ).rejects.toThrow();

  expect(await f.repository.initialize())
    .toMatchObject({ version: 1 });
});

test("notifies subscribers about analytics updates", async () => {
  const f = fixture();
  const listener = jest.fn();

  f.repository.subscribe(listener);

  await f.repository.ingest(
    sample("a", 1, true),
  );

  expect(listener).toHaveBeenLastCalledWith(
    expect.objectContaining({
      counts: { a: 1 },
    }),
  );
});

test("delivers current state to late subscribers", async () => {
  const f = fixture();

  await f.repository.ingest(
    sample("a", 1, true),
  );

  const listener = jest.fn();

  f.repository.subscribe(listener);

  expect(listener).toHaveBeenCalledTimes(1);
});

test("removes unsubscribed listeners", async () => {
  const f = fixture();
  const listener = jest.fn();

  await f.repository.initialize();

  const unsubscribe =
    f.repository.subscribe(listener);

  unsubscribe();
  listener.mockClear();

  await f.repository.ingest(sample());

  expect(listener).not.toHaveBeenCalled();
});

test("skips unnecessary storage writes", async () => {
  const f = fixture();

  await f.repository.initialize();

  f.storage.setItem.mockClear();

  expect(await f.repository.flush()).toBe(false);

  expect(f.storage.setItem).not.toHaveBeenCalled();
});

test("bounds recent listening history to 100 tracks", () => {
  let snapshot = createAnalyticsSnapshot();

  for (let index = 0; index < 120; index++) {
    snapshot = applyAnalyticsSample(
      snapshot,
      sample(String(index), 1, true),
    );
  }

  expect(snapshot.recent).toHaveLength(100);
  expect(snapshot.recent[0]).toBe("119");
});
