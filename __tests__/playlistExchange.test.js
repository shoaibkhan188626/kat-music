import {
  safePlaylistFilename,
  exportM3U8,
  parseM3U,
  matchPlaylistEntries,
  availablePlaylistName,
} from "../src/features/playlists/playlistExchange";

const tracks = [
  {
    id: "a",
    title: "Song A",
    artist: "Artist",
    path: "/music/a.flac",
    duration: 120,
  },
  {
    id: "b",
    title: "Song B",
    path: "/music/b.mp3",
  },
];

test("sanitizes unsafe filenames", () => {
  expect(safePlaylistFilename("Night/Drive"))
    .toBe("Night_Drive.m3u8");
});

test("uses fallback filename", () => {
  expect(safePlaylistFilename("")).toBe("Playlist.m3u8");
});

test("exports extended M3U8", () => {
  const result = exportM3U8("Mix", tracks);

  expect(result.body).toContain("#EXTM3U");
  expect(result.body).toContain("#PLAYLIST:Mix");
  expect(result.body).toContain("#EXTINF:120,Artist - Song A");
  expect(result.exported).toBe(2);
});

test("prevents metadata newline injection", () => {
  const result = exportM3U8("Mix\n#BAD", [{
    ...tracks[0],
    title: "Song\n#BAD",
  }]);

  expect(result.body).not.toContain("\n#BAD");
});

test("skips nonportable content and remote URLs", () => {
  const result = exportM3U8("Mix", [
    { url: "https://example.com/song.mp3" },
    { url: "content://media/123" },
  ]);

  expect(result.exported).toBe(0);
  expect(result.skipped).toBe(2);
});

test("parses BOM and CRLF", () => {
  expect(parseM3U(
    "\uFEFF#EXTM3U\r\n#PLAYLIST:Mix\r\n/music/a.flac",
  )).toEqual({
    name: "Mix",
    entries: ["/music/a.flac"],
  });
});

test("ignores metadata and comments", () => {
  expect(parseM3U(
    "#EXTM3U\n#EXTINF:120,Song\n/music/a.flac",
  ).entries).toEqual(["/music/a.flac"]);
});

test("matches exact local paths", () => {
  expect(matchPlaylistEntries(
    ["/music/a.flac"],
    tracks,
  ).ids).toEqual(["a"]);
});

test("matches encoded file URIs", () => {
  expect(matchPlaylistEntries(
    ["file:///music/a.flac"],
    tracks,
  ).ids).toEqual(["a"]);
});

test("matches unique relative filenames", () => {
  expect(matchPlaylistEntries(
    ["../album/b.mp3"],
    tracks,
  ).ids).toEqual(["b"]);
});

test("matches Windows paths", () => {
  expect(matchPlaylistEntries(
    ["D:\\Music\\a.flac"],
    tracks,
  ).ids).toEqual(["a"]);
});

test("does not guess ambiguous filenames", () => {
  const result = matchPlaylistEntries(
    ["a.flac"],
    [
      ...tracks,
      { id: "c", path: "/other/a.flac" },
    ],
  );

  expect(result.ids).toEqual([]);
  expect(result.ambiguous).toEqual(["a.flac"]);
});

test("prefers exact match over ambiguous basename", () => {
  expect(matchPlaylistEntries(
    ["/music/a.flac"],
    [
      ...tracks,
      { id: "c", path: "/other/a.flac" },
    ],
  ).ids).toEqual(["a"]);
});

test("reports missing tracks", () => {
  expect(matchPlaylistEntries(
    ["missing.mp3"],
    tracks,
  ).missing).toEqual(["missing.mp3"]);
});

test("does not import remote audio", () => {
  expect(matchPlaylistEntries(
    ["https://example.com/a.flac"],
    tracks,
  ).unsupported).toHaveLength(1);
});

test("preserves order and prevents duplicate IDs", () => {
  const result = matchPlaylistEntries(
    ["b.mp3", "a.flac", "b.mp3"],
    tracks,
  );

  expect(result.ids).toEqual(["b", "a"]);
  expect(result.duplicates).toBe(1);
});

test("round-trips exported local tracks", () => {
  const exported = exportM3U8("Mix", tracks);
  const parsed = parseM3U(exported.body);

  expect(matchPlaylistEntries(
    parsed.entries,
    tracks,
  ).ids).toEqual(["a", "b"]);
});

test("generates collision-free imported names", () => {
  expect(availablePlaylistName("Mix", [
    { name: "mix" },
    { name: "Mix (2)" },
  ])).toBe("Mix (3)");
});

test("keeps imported names within length limit", () => {
  const name = "a".repeat(80);

  expect(availablePlaylistName(
    name,
    [{ name }],
  ).length).toBeLessThanOrEqual(80);
});

test("rejects oversized playlist content", () => {
  expect(() => parseM3U(
    "a".repeat(2 * 1024 * 1024 + 1),
  )).toThrow();
});
