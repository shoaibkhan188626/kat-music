import {
  groupTracks,
  buildLibraryGroups,
  searchLibrary,
} from "../src/features/library/libraryUtils";

import {
  toPlayerTrack,
  clampQueueIndex,
} from "../src/features/playback/queueUtils";

const tracks = [
  {
    id: 1,
    title: "Midnight",
    artist: "Aurora",
    album: "Northern Lights",
    path: "/Music/Ambient/midnight.flac",
  },
  {
    id: 2,
    title: "Sunrise",
    artist: "Aurora",
    album: "Northern Lights",
    path: "/Music/Ambient/sunrise.flac",
  },
  {
    id: 3,
    title: "Ocean",
    artist: "Unknown Artist",
    album: "Blue",
  },
];

describe("Library grouping", () => {
  test("groups tracks by album", () => {
    const groups = buildLibraryGroups(tracks);

    expect(groups.Albums).toHaveLength(2);

    const album = groups.Albums.find(
      group => group.name === "Northern Lights",
    );

    expect(album.list).toHaveLength(2);
  });

  test("groups tracks by artist", () => {
    const groups = buildLibraryGroups(tracks);

    expect(
      groups.Artists.find(
        group => group.name === "Aurora",
      ).list,
    ).toHaveLength(2);
  });

  test("groups local folders and imported tracks", () => {
    const groups = buildLibraryGroups(tracks);

    expect(groups.Folders.map(group => group.name))
      .toEqual(["Ambient", "Imported"]);
  });

  test("handles missing grouping metadata", () => {
    expect(
      groupTracks([{ id: 1 }], track => track.album),
    ).toEqual([
      {
        name: "Unknown",
        list: [{ id: 1 }],
      },
    ]);
  });

  test("handles object prototype names safely", () => {
    const input = [
      { album: "__proto__" },
      { album: "constructor" },
      { album: "toString" },
    ];

    const result = groupTracks(
      input,
      track => track.album,
    );

    expect(result).toHaveLength(3);

    expect(result.map(group => group.name))
      .toEqual(
        expect.arrayContaining([
          "__proto__",
          "constructor",
          "toString",
        ]),
      );
  });
});

describe("Library search", () => {
  const groups = buildLibraryGroups(tracks);

  test("returns null for blank searches", () => {
    expect(searchLibrary("", tracks, groups)).toBeNull();
    expect(searchLibrary("   ", tracks, groups)).toBeNull();
  });

  test("searches titles case-insensitively", () => {
    const result = searchLibrary(
      "MIDNIGHT",
      tracks,
      groups,
    );

    expect(result.songs.map(track => track.id))
      .toEqual([1]);
  });

  test("matches artist and album metadata", () => {
    const artist = searchLibrary(
      "aurora",
      tracks,
      groups,
    );

    const album = searchLibrary(
      "northern",
      tracks,
      groups,
    );

    expect(artist.songs).toHaveLength(2);
    expect(artist.artists).toHaveLength(1);

    expect(album.songs).toHaveLength(2);
    expect(album.albums).toHaveLength(1);
  });

  test("does not truncate large search results", () => {
    const input = Array.from(
      { length: 150 },
      (_, id) => ({
        id,
        title: `Song ${id}`,
      }),
    );

    const result = searchLibrary(
      "song",
      input,
      buildLibraryGroups(input),
    );

    expect(result.songs).toHaveLength(150);
  });
});

describe("Playback queue utilities", () => {
  test("maps library tracks to native playback tracks", () => {
    const track = {
      id: 42,
      url: "file:///music/song.flac",
      title: "Song",
      artist: "Artist",
      album: "Album",
      artwork: "file:///artwork.jpg",
      duration: 240,
      internalMetadata: "excluded",
    };

    expect(toPlayerTrack(track)).toEqual({
      id: "42",
      entryId: expect.any(String),
      source: "local",
      url: track.url,
      title: "Song",
      artist: "Artist",
      album: "Album",
      artwork: track.artwork,
      duration: 240,
    });
  });

  test("clamps queue indices to valid boundaries", () => {
    expect(clampQueueIndex(-5, 10)).toBe(0);
    expect(clampQueueIndex(100, 10)).toBe(9);
    expect(clampQueueIndex(4.8, 10)).toBe(4);
    expect(clampQueueIndex(3, 10)).toBe(3);
  });

  test("handles invalid indices and empty queues", () => {
    expect(clampQueueIndex(NaN, 10)).toBe(0);
    expect(clampQueueIndex(Infinity, 10)).toBe(0);
    expect(clampQueueIndex(5, 0)).toBe(0);
    expect(clampQueueIndex(5, -1)).toBe(0);
  });
});