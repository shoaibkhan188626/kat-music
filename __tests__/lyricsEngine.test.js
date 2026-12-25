import {
  parseLyrics,
  findActiveLyric,
  getLyricsCandidates,
} from "../src/features/lyrics/lyricsEngine";

import {
  loadLocalLyrics,
  createLyricsRequestGate,
} from "../src/features/lyrics/lyricsRepository";

test("parses centisecond timestamps", () => {
  expect(parseLyrics("[01:02.34]Hello").lines)
    .toEqual([{ timeMs: 62340, text: "Hello" }]);
});

test("parses millisecond timestamps", () => {
  expect(parseLyrics("[00:02.345]Hello").lines[0].timeMs)
    .toBe(2345);
});

test("parses whole seconds", () => {
  expect(parseLyrics("[00:02]Hello").lines[0].timeMs)
    .toBe(2000);
});

test("supports multiple timestamps", () => {
  expect(parseLyrics("[00:01][00:05]Chorus").lines)
    .toHaveLength(2);
});

test("sorts unordered lyrics", () => {
  const result = parseLyrics("[00:05]B\n[00:01]A");

  expect(result.lines.map(line => line.text))
    .toEqual(["A", "B"]);
});

test("applies positive offset", () => {
  const result = parseLyrics(
    "[00:01]A\n[offset:500]",
  );

  expect(result.lines[0].timeMs).toBe(1500);
});

test("clamps negative offset to zero", () => {
  const result = parseLyrics(
    "[offset:-5000]\n[00:01]A",
  );

  expect(result.lines[0].timeMs).toBe(0);
});

test("extracts metadata", () => {
  expect(parseLyrics("[ar:Artist]\n[ti:Song]").metadata)
    .toEqual({ ar: "Artist", ti: "Song" });
});

test("combines simultaneous lyric lines", () => {
  const result = parseLyrics(
    "[00:01]Original\n[00:01]Translation",
  );

  expect(result.lines).toEqual([
    { timeMs: 1000, text: "Original\nTranslation" },
  ]);
});

test("deduplicates identical timestamped text", () => {
  const result = parseLyrics(
    "[00:01]A\n[00:01]A",
  );

  expect(result.lines).toHaveLength(1);
  expect(result.lines[0].text).toBe("A");
});

test("preserves plain lyrics", () => {
  expect(parseLyrics("First\nSecond").text)
    .toBe("First\nSecond");
});

test("handles BOM and Windows newlines", () => {
  expect(parseLyrics("\uFEFF[00:01]A\r\n[00:02]B").lines)
    .toHaveLength(2);
});

test("handles empty input", () => {
  expect(parseLyrics(null).type).toBe("empty");
});

test("rejects malformed timestamp seconds", () => {
  expect(parseLyrics("[00:99]Invalid").type)
    .toBe("plain");
});

test("returns no active line before first timestamp", () => {
  const { lines } = parseLyrics("[00:01]A");

  expect(findActiveLyric(lines, 999)).toBe(-1);
});

test("selects exact timestamp", () => {
  const { lines } = parseLyrics(
    "[00:01]A\n[00:03]B",
  );

  expect(findActiveLyric(lines, 3000)).toBe(1);
});

test("selects preceding lyric between timestamps", () => {
  const { lines } = parseLyrics(
    "[00:01]A\n[00:03]B",
  );

  expect(findActiveLyric(lines, 2500)).toBe(0);
});

test("selects final lyric after last timestamp", () => {
  const { lines } = parseLyrics(
    "[00:01]A\n[00:03]B",
  );

  expect(findActiveLyric(lines, 99999)).toBe(1);
});

test("handles invalid playback position", () => {
  expect(findActiveLyric([], NaN)).toBe(-1);
});

test("prefers LRC over TXT", () => {
  expect(getLyricsCandidates("/music/song.flac"))
    .toEqual([
      "/music/song.lrc",
      "/music/song.txt",
    ]);
});

test("preserves dots in directory names", () => {
  expect(getLyricsCandidates("/music.v2/song"))
    .toEqual([
      "/music.v2/song.lrc",
      "/music.v2/song.txt",
    ]);
});

test("does not derive SAF content URI siblings", () => {
  expect(getLyricsCandidates("content://music/123"))
    .toEqual([]);
});

test("new request invalidates old request", () => {
  const gate = createLyricsRequestGate();

  const first = gate.begin();
  const second = gate.begin();

  expect(gate.isCurrent(first)).toBe(false);
  expect(gate.isCurrent(second)).toBe(true);
});

test("closing lyrics invalidates pending request", () => {
  const gate = createLyricsRequestGate();
  const request = gate.begin();

  gate.cancel();

  expect(gate.isCurrent(request)).toBe(false);
});

test("loads synchronized lyrics from sidecar", async () => {
  const fs = {
    exists: jest.fn(async () => true),
    stat: jest.fn(async () => ({ size: 20 })),
    readFile: jest.fn(async () => "[00:01]Hello"),
  };

  const result = await loadLocalLyrics(fs, {
    path: "/music/song.flac",
  });

  expect(result.type).toBe("synchronized");
  expect(result.source).toBe("/music/song.lrc");
});

test("falls back to TXT when LRC is missing", async () => {
  const fs = {
    exists: jest.fn(async path => path.endsWith(".txt")),
    stat: jest.fn(async () => ({ size: 10 })),
    readFile: jest.fn(async () => "Hello"),
  };

  const result = await loadLocalLyrics(fs, {
    path: "/music/song.flac",
  });

  expect(result.type).toBe("plain");
  expect(result.source).toBe("/music/song.txt");
});

test("returns empty result for missing sidecars", async () => {
  const fs = {
    exists: jest.fn(async () => false),
  };

  const result = await loadLocalLyrics(fs, {
    path: "/music/song.flac",
  });

  expect(result.type).toBe("empty");
  expect(result.source).toBeNull();
});

test("rejects oversized lyrics before reading", async () => {
  const warning = jest.spyOn(console, "warn")
    .mockImplementation(() => {});

  try {
    const fs = {
      exists: jest.fn(async () => true),
      stat: jest.fn(async () => ({
        size: 2 * 1024 * 1024,
      })),
      readFile: jest.fn(),
    };

    const result = await loadLocalLyrics(fs, {
      path: "/music/song.flac",
    });

    expect(fs.readFile).not.toHaveBeenCalled();
    expect(result.error).toBeTruthy();
  } finally {
    warning.mockRestore();
  }
});
