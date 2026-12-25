import { STORAGE_KEYS } from "./keys";

import {
  validateListeningHistory,
} from "../features/insights/listeningHistory";

const ARRAY_KEYS = new Set([
  STORAGE_KEYS.FAVOURITES,
  STORAGE_KEYS.PLAYLISTS,
  STORAGE_KEYS.RECENT,
  STORAGE_KEYS.IMPORTED,
]);

const OBJECT_KEYS = new Set([
  STORAGE_KEYS.COUNTS,
  STORAGE_KEYS.LAST_PLAYED,
  STORAGE_KEYS.SETTINGS,
  STORAGE_KEYS.RESUME,
]);

function isRecord(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

export function validateStoredValue(key, value) {
  if (value === null) {
    return true;
  }

  if (key === STORAGE_KEYS.LISTENING_HISTORY) {
    return validateListeningHistory(value);
  }

  if (ARRAY_KEYS.has(key)) {
    return Array.isArray(value);
  }

  if (OBJECT_KEYS.has(key)) {
    if (!isRecord(value)) {
      return false;
    }

    if (
      key === STORAGE_KEYS.COUNTS ||
      key === STORAGE_KEYS.LAST_PLAYED
    ) {
      return Object.values(value).every(
        number =>
          typeof number === "number" &&
          Number.isFinite(number) &&
          number >= 0,
      );
    }

    return true;
  }

  if (key === STORAGE_KEYS.DARK_MODE) {
    return typeof value === "boolean";
  }

  return false;
}

export function decodeStoredEntries(entries) {
  const values = Object.create(null);
  const invalidKeys = [];

  for (const [key, raw] of entries) {
    try {
      const value = raw === null
        ? null
        : JSON.parse(raw);

      if (!validateStoredValue(key, value)) {
        throw new Error("Invalid persisted value");
      }

      values[key] = value;
    } catch {
      values[key] = null;
      invalidKeys.push(key);
    }
  }

  return { values, invalidKeys };
}