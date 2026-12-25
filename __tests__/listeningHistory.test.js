import {
  createListeningHistory,
  localDayKey,
  validateListeningHistory,
  pruneListeningHistory,
  recordListening,
  dailyListeningSeries,
  summarizeListeningHistory,
} from "../src/features/insights/listeningHistory";

import {
  validateStoredValue,
  decodeStoredEntries,
} from "../src/storage/validation";

import { STORAGE_KEYS } from "../src/storage/keys";

const now = new Date(2026, 11, 25, 12).getTime();

const day = offset =>
  new Date(2026, 11, 25 + offset, 12).getTime();

function fixture() {
  return {
    version: 1,
    days: {
      "2026-12-23": { seconds: 120, plays: 2 },
      "2026-12-24": { seconds: 240, plays: 4 },
      "2026-12-25": { seconds: 360, plays: 6 },
    },
  };
}

test("creates an empty versioned history", () => {
  expect(createListeningHistory()).toEqual({
    version: 1,
    days: {},
  });
});

test("uses local calendar dates", () => {
  expect(localDayKey(now)).toBe("2026-12-25");
});

test("rejects invalid timestamps", () => {
  expect(localDayKey(NaN)).toBeNull();
});

test("validates a well-formed history", () => {
  expect(validateListeningHistory(fixture())).toBe(true);
});

test("rejects unsupported schema versions", () => {
  expect(validateListeningHistory({
    version: 2,
    days: {},
  })).toBe(false);
});

test("rejects array day collections", () => {
  expect(validateListeningHistory({
    version: 1,
    days: [],
  })).toBe(false);
});

test("rejects impossible dates", () => {
  expect(validateListeningHistory({
    version: 1,
    days: {
      "2026-02-30": { seconds: 1, plays: 1 },
    },
  })).toBe(false);
});

test("rejects negative listening duration", () => {
  expect(validateListeningHistory({
    version: 1,
    days: {
      "2026-12-25": { seconds: -1, plays: 1 },
    },
  })).toBe(false);
});

test("rejects fractional play counts", () => {
  expect(validateListeningHistory({
    version: 1,
    days: {
      "2026-12-25": { seconds: 1, plays: 0.5 },
    },
  })).toBe(false);
});

test("records elapsed listening time", () => {
  const result = recordListening(
    createListeningHistory(),
    { elapsedSeconds: 1.25, now },
  );

  expect(result.days["2026-12-25"]).toEqual({
    seconds: 1.25,
    plays: 0,
  });
});

test("records qualified plays independently", () => {
  const result = recordListening(
    createListeningHistory(),
    { qualified: true, now },
  );

  expect(result.days["2026-12-25"].plays).toBe(1);
});

test("accumulates existing daily values", () => {
  const result = recordListening(fixture(), {
    elapsedSeconds: 2,
    qualified: true,
    now,
  });

  expect(result.days["2026-12-25"]).toEqual({
    seconds: 362,
    plays: 7,
  });
});

test("does not mutate previous history", () => {
  const previous = fixture();

  recordListening(previous, {
    elapsedSeconds: 2,
    now,
  });

  expect(previous.days["2026-12-25"].seconds)
    .toBe(360);
});

test("ignores invalid elapsed samples", () => {
  const previous = fixture();

  expect(recordListening(previous, {
    elapsedSeconds: NaN,
    now,
  })).toBe(previous);
});

test("rejects excessive sampling gaps", () => {
  const previous = fixture();

  expect(recordListening(previous, {
    elapsedSeconds: 30,
    now,
  })).toBe(previous);
});

test("preserves identity for empty samples", () => {
  const previous = fixture();

  expect(recordListening(previous, { now }))
    .toBe(previous);
});

test("caps daily listening duration", () => {
  const previous = {
    version: 1,
    days: {
      "2026-12-25": {
        seconds: 86399,
        plays: 0,
      },
    },
  };

  expect(recordListening(previous, {
    elapsedSeconds: 5,
    now,
  }).days["2026-12-25"].seconds).toBe(86400);
});

test("records different calendar days separately", () => {
  const result = recordListening(fixture(), {
    elapsedSeconds: 2,
    now: day(1),
  });

  expect(result.days["2026-12-26"].seconds).toBe(2);
  expect(result.days["2026-12-25"].seconds).toBe(360);
});

test("prunes expired history", () => {
  const result = pruneListeningHistory(
    fixture(), now, 2,
  );

  expect(Object.keys(result.days)).toEqual([
    "2026-12-24",
    "2026-12-25",
  ]);
});

test("removes future-dated records", () => {
  const previous = fixture();

  previous.days["2026-12-26"] = {
    seconds: 10,
    plays: 1,
  };

  expect(pruneListeningHistory(previous, now)
    .days["2026-12-26"]).toBeUndefined();
});

test("creates chronological daily series", () => {
  expect(dailyListeningSeries(
    fixture(), 3, now,
  ).map(item => item.date)).toEqual([
    "2026-12-23",
    "2026-12-24",
    "2026-12-25",
  ]);
});

test("fills missing days with zeros", () => {
  const result = dailyListeningSeries(
    createListeningHistory(), 7, now,
  );

  expect(result).toHaveLength(7);
  expect(result.every(item =>
    item.seconds === 0 && item.plays === 0,
  )).toBe(true);
});

test("calculates historical totals", () => {
  expect(summarizeListeningHistory(
    fixture(), now,
  )).toMatchObject({
    seconds: 720,
    plays: 12,
    activeDays: 3,
    streak: 3,
  });
});

test("calculates weekly totals", () => {
  expect(summarizeListeningHistory(
    fixture(), now,
  ).weekly).toEqual({
    seconds: 720,
    plays: 12,
  });
});

test("calculates monthly totals", () => {
  expect(summarizeListeningHistory(
    fixture(), now,
  ).monthly).toEqual({
    seconds: 720,
    plays: 12,
  });
});

test("preserves streak before today's first play", () => {
  expect(summarizeListeningHistory(
    fixture(), day(1),
  ).streak).toBe(3);
});

test("breaks streak after an inactive day", () => {
  expect(summarizeListeningHistory(
    fixture(), day(2),
  ).streak).toBe(0);
});

test("handles empty history summaries", () => {
  expect(summarizeListeningHistory(
    createListeningHistory(), now,
  )).toMatchObject({
    seconds: 0,
    plays: 0,
    activeDays: 0,
    streak: 0,
  });
});

test("accepts valid persisted history", () => {
  expect(validateStoredValue(
    STORAGE_KEYS.LISTENING_HISTORY,
    fixture(),
  )).toBe(true);
});

test("accepts missing history on existing installations", () => {
  const result = decodeStoredEntries([
    [STORAGE_KEYS.LISTENING_HISTORY, null],
  ]);

  expect(result.invalidKeys).toEqual([]);
});

test("rejects corrupt persisted history", () => {
  const result = decodeStoredEntries([
    [
      STORAGE_KEYS.LISTENING_HISTORY,
      JSON.stringify({ version: 99, days: {} }),
    ],
  ]);

  expect(result.invalidKeys).toEqual([
    STORAGE_KEYS.LISTENING_HISTORY,
  ]);
});

test("round-trips history through storage validation", () => {
  const result = decodeStoredEntries([
    [
      STORAGE_KEYS.LISTENING_HISTORY,
      JSON.stringify(fixture()),
    ],
  ]);

  expect(result.values[STORAGE_KEYS.LISTENING_HISTORY])
    .toEqual(fixture());
});
