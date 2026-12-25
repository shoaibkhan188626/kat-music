import {
  getLyricsCandidates,
  parseLyrics,
} from "./lyricsEngine";

const MAX_LYRICS_BYTES = 1024 * 1024;

export async function loadLocalLyrics(
  filesystem,
  track,
) {
  const candidates = getLyricsCandidates(track?.path);

  let lastError = null;

  for (const path of candidates) {
    try {
      if (!(await filesystem.exists(path))) {
        continue;
      }

      const stat = await filesystem.stat(path);
      const size = Number(stat.size);

      if (
        !Number.isFinite(size) ||
        size < 0 ||
        size > MAX_LYRICS_BYTES
      ) {
        throw new Error("Invalid lyrics file size");
      }

      const raw = await filesystem.readFile(
        path,
        "utf8",
      );

      const parsed = parseLyrics(raw);

      if (parsed.type !== "empty") {
        return {
          ...parsed,
          raw,
          origin: "sidecar",
          source: path,
        };
      }
    } catch (error) {
      lastError = error;

      console.warn(
        "[Aurelia] Unable to read lyrics",
        path,
        error,
      );
    }
  }

  return {
    ...parseLyrics(""),
    source: null,
    error: lastError
      ? "Unable to read local lyrics"
      : null,
  };
}

export function createLyricsRequestGate() {
  let generation = 0;

  return {
    begin() {
      generation += 1;
      return generation;
    },

    isCurrent(request) {
      return request === generation;
    },

    cancel() {
      generation += 1;
    },
  };
}
