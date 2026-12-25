import { parseLyrics } from "./lyricsEngine";

export const MAX_LYRICS_LENGTH = 256 * 1024;

export function lyricsStorageKey(track) {
  if (!track || track.id == null) {
    throw new Error("Track identity unavailable");
  }

  const id = String(track.id).trim();

  if (!id) {
    throw new Error("Track identity unavailable");
  }

  const identity = JSON.stringify([
    id,
    track.sourceUri || track.path || track.url || "",
  ]);

  return `aurelia.lyrics.v1:${encodeURIComponent(identity)}`;
}

export function validateLyricsText(value) {
  if (typeof value !== "string") {
    throw new Error("Invalid lyrics text");
  }

  const text = value
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n");

  if (!text.trim()) {
    throw new Error("Lyrics cannot be empty");
  }

  if (text.length > MAX_LYRICS_LENGTH) {
    throw new Error("Lyrics exceed the supported size");
  }

  const parsed = parseLyrics(text);

  if (parsed.type === "empty") {
    throw new Error("No readable lyrics found");
  }

  return text;
}

export function createLyricsStore(storage) {
  let tail = Promise.resolve();

  function serialize(operation) {
    const result = tail.then(operation);
    tail = result.catch(() => undefined);
    return result;
  }

  return {
    read(track) {
      return serialize(async () => {
        const key = lyricsStorageKey(track);
        const raw = await storage.getItem(key);

        if (raw === null) return null;

        const record = JSON.parse(raw);

        if (
          record?.version !== 1 ||
          !["imported", "edited"].includes(record.origin)
        ) {
          throw new Error("Invalid saved lyrics record");
        }

        const text = validateLyricsText(record.raw);

        return {
          ...parseLyrics(text),
          raw: text,
          origin: record.origin,
          updatedAt: record.updatedAt,
          source: key,
        };
      });
    },

    save(track, value, origin = "edited") {
      return serialize(async () => {
        if (!["imported", "edited"].includes(origin)) {
          throw new Error("Invalid lyrics origin");
        }

        const key = lyricsStorageKey(track);
        const text = validateLyricsText(value);

        const record = {
          version: 1,
          raw: text,
          origin,
          updatedAt: Date.now(),
        };

        await storage.setItem(
          key,
          JSON.stringify(record),
        );

        return {
          ...parseLyrics(text),
          raw: text,
          origin,
          updatedAt: record.updatedAt,
          source: key,
        };
      });
    },

    remove(track) {
      return serialize(() =>
        storage.removeItem(lyricsStorageKey(track)),
      );
    },
  };
}
