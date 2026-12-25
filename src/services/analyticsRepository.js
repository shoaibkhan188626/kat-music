import { STORAGE_KEYS } from "../storage/keys";

import {
  decodeStoredEntries,
} from "../storage/validation";

import {
  createListeningHistory,
  validateListeningHistory,
  pruneListeningHistory,
  recordListening,
} from "../features/insights/listeningHistory";

export const ANALYTICS_KEY = "aurelia.analytics.v1";

const LEGACY_KEYS = [
  STORAGE_KEYS.COUNTS,
  STORAGE_KEYS.RECENT,
  STORAGE_KEYS.LAST_PLAYED,
  STORAGE_KEYS.LISTENING_HISTORY,
];

function validRecord(value, predicate) {
  return !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.values(value).every(predicate);
}

export function createAnalyticsSnapshot() {
  return {
    version: 1,
    counts: {},
    recent: [],
    lastPlayedAt: {},
    history: createListeningHistory(),
  };
}

export function validateAnalyticsSnapshot(value) {
  return !!value &&
    value.version === 1 &&
    validRecord(
      value.counts,
      count => Number.isSafeInteger(count) && count >= 0,
    ) &&
    Array.isArray(value.recent) &&
    value.recent.length <= 100 &&
    value.recent.every(id => typeof id === "string") &&
    validRecord(
      value.lastPlayedAt,
      timestamp =>
        Number.isFinite(timestamp) && timestamp >= 0,
    ) &&
    validateListeningHistory(value.history);
}

export function migrateLegacyAnalytics(entries) {
  const { values, invalidKeys } =
    decodeStoredEntries(entries);

  if (invalidKeys.length) {
    throw new Error("Invalid legacy analytics data");
  }

  const snapshot = {
    version: 1,
    counts: values[STORAGE_KEYS.COUNTS] || {},
    recent: [
      ...new Set(
        (values[STORAGE_KEYS.RECENT] || []).map(String),
      ),
    ].slice(0, 100),
    lastPlayedAt:
      values[STORAGE_KEYS.LAST_PLAYED] || {},
    history:
      values[STORAGE_KEYS.LISTENING_HISTORY] ||
      createListeningHistory(),
  };

  if (!validateAnalyticsSnapshot(snapshot)) {
    throw new Error("Invalid migrated analytics");
  }

  return snapshot;
}

function setRecordValue(record, key, value) {
  const next = {};

  for (const existingKey of Object.keys(record)) {
    Object.defineProperty(next, existingKey, {
      value: record[existingKey],
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }

  Object.defineProperty(next, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });

  return next;
}

export function applyAnalyticsSample(snapshot, result) {
  const rawId = result?.session?.id;
  const timestamp = result?.session?.sampledAt;
  const elapsed = result?.elapsedSeconds;
  const qualified = result?.qualified === true;

  if (
    rawId == null ||
    String(rawId).length === 0 ||
    !Number.isFinite(timestamp) ||
    timestamp < 0 ||
    !Number.isFinite(elapsed) ||
    elapsed < 0 ||
    elapsed > 5 ||
    (!elapsed && !qualified)
  ) {
    return snapshot;
  }

  const id = String(rawId);

  const history = recordListening(snapshot.history, {
    elapsedSeconds: elapsed,
    qualified,
    now: timestamp,
  });

  if (!qualified) {
    return history === snapshot.history
      ? snapshot
      : { ...snapshot, history };
  }

  const previousCount =
    Object.prototype.hasOwnProperty.call(
      snapshot.counts,
      id,
    )
      ? snapshot.counts[id]
      : 0;

  return {
    ...snapshot,
    history,

    counts: setRecordValue(
      snapshot.counts,
      id,
      Math.min(
        Number.MAX_SAFE_INTEGER,
        previousCount + 1,
      ),
    ),

    recent: [
      id,
      ...snapshot.recent.filter(item => item !== id),
    ].slice(0, 100),

    lastPlayedAt: setRecordValue(
      snapshot.lastPlayedAt,
      id,
      timestamp,
    ),
  };
}

export function createAnalyticsRepository(
  storage,
  {
    now = Date.now,
    onError = () => {},
  } = {},
) {
  let snapshot = null;
  let loading = null;
  let dirty = false;
  let tail = Promise.resolve();

  const listeners = new Set();

  function reportListenerError(error) {
    try {
      onError(error);
    } catch {
      // A diagnostic observer must never prevent
      // a qualified play from being persisted.
    }
  }

  function notify() {
    for (const listener of [...listeners]) {
      try {
        listener(snapshot);
      } catch (error) {
        reportListenerError(error);
      }
    }
  }

  function initialize() {
    if (snapshot) {
      return Promise.resolve(snapshot);
    }

    if (loading) return loading;

    loading = (async () => {
      const raw = await storage.getItem(ANALYTICS_KEY);

      let loaded;

      if (raw !== null) {
        loaded = JSON.parse(raw);

        if (!validateAnalyticsSnapshot(loaded)) {
          throw new Error("Invalid analytics snapshot");
        }
      } else {
        loaded = migrateLegacyAnalytics(
          await storage.multiGet(LEGACY_KEYS),
        );

        // Complete migration before accepting new samples.
        await storage.setItem(
          ANALYTICS_KEY,
          JSON.stringify(loaded),
        );
      }

      const history = pruneListeningHistory(
        loaded.history,
        now(),
      );

      snapshot = {
        ...loaded,
        history,
      };

      dirty = history !== loaded.history;

      notify();

      return snapshot;
    })().finally(() => {
      loading = null;
    });

    return loading;
  }

  function enqueue(operation) {
    const result = tail.then(operation);

    tail = result.catch(() => undefined);

    return result;
  }

  async function writeCurrent() {
    if (!snapshot || !dirty) return false;

    const current = snapshot;

    await storage.setItem(
      ANALYTICS_KEY,
      JSON.stringify(current),
    );

    if (snapshot === current) {
      dirty = false;
    }

    return true;
  }

  function ingest(result) {
    return enqueue(async () => {
      await initialize();

      const next = applyAnalyticsSample(
        snapshot,
        result,
      );

      if (next === snapshot) return false;

      snapshot = next;
      dirty = true;

      notify();

      // Qualified plays receive immediate persistence.
      if (result.qualified === true) {
        await writeCurrent();
      }

      return true;
    });
  }

  function flush() {
    return enqueue(async () => {
      await initialize();
      return writeCurrent();
    });
  }

  return {
    initialize,
    ingest,
    flush,

    getSnapshot() {
      return snapshot;
    },

    isDirty() {
      return dirty;
    },

    subscribe(listener) {
      listeners.add(listener);

      if (snapshot) {
        try {
          listener(snapshot);
        } catch (error) {
          reportListenerError(error);
        }
      }

      return () => listeners.delete(listener);
    },
  };
}
