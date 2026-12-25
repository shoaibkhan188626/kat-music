import {
  fmt,
  fmtSize,
  fmtDur,
  extOf,
  isLossless,
} from "../src/utils/formatters";

import {
  sortTracks,
} from "../src/features/library/libraryUtils";

import {
  shuffleArr,
} from "../src/features/playback/queueUtils";

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Audio formatting", () => {
  test("formats playback timestamps", () => {
    expect(fmt(0)).toBe("0:00");
    expect(fmt(65)).toBe("1:05");
    expect(fmt(3599)).toBe("59:59");
  });

  test("handles invalid playback timestamps", () => {
    expect(fmt(-10)).toBe("0:00");
    expect(fmt(NaN)).toBe("0:00");
    expect(fmt(Infinity)).toBe("0:00");
  });

  test("formats file sizes", () => {
    expect(fmtSize(1024)).toBe("1 KB");
    expect(fmtSize(2097152)).toBe("2.0 MB");
    expect(fmtSize(2147483648)).toBe("2.0 GB");
  });

  test("handles unavailable file sizes", () => {
    expect(fmtSize(0)).toBe("—");
    expect(fmtSize(undefined)).toBe("—");
  });

  test("formats long durations", () => {
    expect(fmtDur(3660)).toBe("1h 1m");
    expect(fmtDur(7200)).toBe("2h 0m");
  });

  test("detects audio file extensions", () => {
    expect(extOf({ path: "song.FLAC" })).toBe("FLAC");
    expect(extOf({ path: "song.mp3" })).toBe("MP3");
    expect(extOf({ path: "song.wav" })).toBe("WAV");
  });

  test("detects audio formats from MIME types", () => {
    expect(extOf({ mime: "audio/flac" })).toBe("FLAC");
    expect(extOf({ mime: "audio/mpeg" })).toBe("MP3");
    expect(extOf({ mime: "audio/mp4" })).toBe("M4A");
  });

  test("classifies supported lossless formats", () => {
    expect(isLossless({ path: "song.flac" })).toBe(true);
    expect(isLossless({ path: "song.wav" })).toBe(true);
    expect(isLossless({ path: "song.alac" })).toBe(true);
    expect(isLossless({ path: "song.aiff" })).toBe(true);
    expect(isLossless({ path: "song.mp3" })).toBe(false);
    expect(isLossless({})).toBe(false);
  });
});

describe("Library sorting", () => {
  const tracks = [
    { id: "1", title: "Charlie", duration: 240, size: 300 },
    { id: "2", title: "Alpha", duration: 120, size: 100 },
    { id: "3", title: "Bravo", duration: 180, size: 200 },
  ];

  test("sorts titles in ascending order", () => {
    expect(
      sortTracks(tracks, "title", true).map(t => t.id),
    ).toEqual(["2", "3", "1"]);
  });

  test("sorts titles in descending order", () => {
    expect(
      sortTracks(tracks, "title", false).map(t => t.id),
    ).toEqual(["1", "3", "2"]);
  });

  test("sorts numeric fields numerically", () => {
    expect(
      sortTracks(tracks, "duration", true).map(t => t.id),
    ).toEqual(["2", "3", "1"]);

    expect(
      sortTracks(tracks, "size", false).map(t => t.id),
    ).toEqual(["1", "3", "2"]);
  });

  test("does not mutate the original array", () => {
    const original = [...tracks];

    const sorted = sortTracks(tracks, "title", true);

    expect(tracks).toEqual(original);
    expect(sorted).not.toBe(tracks);
  });

  test("handles empty lists and missing metadata", () => {
    expect(sortTracks([], "title", true)).toEqual([]);

    const incomplete = [
      { id: "1", duration: 100 },
      { id: "2" },
    ];

    expect(
      sortTracks(incomplete, "duration", true).map(t => t.id),
    ).toEqual(["2", "1"]);
  });
});

describe("Queue shuffle", () => {
  test("handles an empty queue", () => {
    expect(shuffleArr([])).toEqual([]);
  });

  test("handles a single-track queue", () => {
    expect(shuffleArr(["track-1"])).toEqual(["track-1"]);
  });

  test("preserves every queue entry", () => {
    const input = ["a", "b", "c", "d", "e"];

    const shuffled = shuffleArr(input);

    expect(shuffled).toHaveLength(input.length);
    expect([...shuffled].sort()).toEqual([...input].sort());
  });

  test("does not mutate the original queue", () => {
    const input = ["a", "b", "c"];
    const original = [...input];

    const shuffled = shuffleArr(input);

    expect(input).toEqual(original);
    expect(shuffled).not.toBe(input);
  });

  test("performs predictable swaps with mocked randomness", () => {
    jest.spyOn(Math, "random").mockReturnValue(0);

    expect(
      shuffleArr(["a", "b", "c", "d"]),
    ).toEqual(["b", "c", "d", "a"]);
  });
});