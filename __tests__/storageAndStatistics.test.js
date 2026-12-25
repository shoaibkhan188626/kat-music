import { STORAGE_KEYS } from "../src/storage/keys";

import {
  calculateStatistics,
} from "../src/features/insights/statistics";

import {
  buildLibraryGroups,
} from "../src/features/library/libraryUtils";

function createInput(tracks = [], counts = {}) {
  return {
    allTracks: tracks,
    groups: buildLibraryGroups(tracks),
    counts,
    byId: Object.fromEntries(
      tracks.map(track => [String(track.id), track]),
    ),
    favs: [],
    playlists: [],
  };
}

const tracks = [
  {
    id: "1",
    title: "Midnight",
    artist: "Aurora",
    album: "Night",
    duration: 240,
    size: 1000,
    path: "midnight.flac",
  },
  {
    id: "2",
    title: "Sunrise",
    artist: "Aurora",
    album: "Morning",
    duration: 180,
    size: 2000,
    path: "sunrise.mp3",
  },
  {
    id: "3",
    title: "Ocean",
    artist: "Luna",
    album: "Blue",
    duration: 120,
    size: 3000,
    path: "ocean.wav",
  },
];

describe("Persistent storage configuration", () => {
  test("preserves legacy storage identifiers", () => {
    expect(STORAGE_KEYS).toEqual({
      FAVOURITES: "kat.favs",
      PLAYLISTS: "kat.playlists",
      COUNTS: "kat.counts",
      RECENT: "kat.recent",
      LAST_PLAYED: "kat.lastPlayedAt",
      LISTENING_HISTORY: "aurelia.listeningHistory.v1",
      SETTINGS: "kat.settings",
      DARK_MODE: "kat.dark",
      IMPORTED: "kat.imported",
      RESUME: "kat.resume",
    });
  });

  test("contains unique storage identifiers", () => {
    const keys = Object.values(STORAGE_KEYS);

    expect(new Set(keys).size).toBe(keys.length);
  });

  test("prevents accidental configuration mutation", () => {
    expect(Object.isFrozen(STORAGE_KEYS)).toBe(true);
  });
});

describe("Listening statistics", () => {
  test("handles an empty music library", () => {
    const result = calculateStatistics(createInput());

    expect(result.songs).toBe(0);
    expect(result.totalPlays).toBe(0);
    expect(result.topTrack).toBeNull();
    expect(result.topArtist).toBeNull();
  });

  test("calculates library collection totals", () => {
    const result = calculateStatistics(
      createInput(tracks),
    );

    expect(result.songs).toBe(3);
    expect(result.albums).toBe(3);
    expect(result.artists).toBe(2);
  });

  test("aggregates duration and file size", () => {
    const result = calculateStatistics(
      createInput(tracks),
    );

    expect(result.duration).toBe(540);
    expect(result.size).toBe(6000);
  });

  test("identifies the most-played track", () => {
    const result = calculateStatistics(
      createInput(tracks, {
        "1": 5,
        "2": 3,
        "3": 7,
      }),
    );

    expect(result.totalPlays).toBe(15);
    expect(result.topTrack.id).toBe("3");
    expect(result.topPlays).toBe(7);
  });

  test("aggregates plays across an artist's tracks", () => {
    const result = calculateStatistics(
      createInput(tracks, {
        "1": 5,
        "2": 3,
        "3": 7,
      }),
    );

    expect(result.topArtist).toBe("Aurora");
  });

  test("counts supported lossless tracks", () => {
    const result = calculateStatistics(
      createInput(tracks),
    );

    expect(result.lossless).toBe(2);
  });

  test("detects case-insensitive duplicate metadata", () => {
    const input = [
      ...tracks,
      {
        ...tracks[0],
        id: "4",
        title: "MIDNIGHT",
        artist: "AURORA",
      },
    ];

    expect(
      calculateStatistics(createInput(input)).dupes,
    ).toBe(1);
  });

  test("avoids duplicate key delimiter collisions", () => {
    const input = [
      { id: "1", title: "A|B", artist: "C" },
      { id: "2", title: "A", artist: "B|C" },
    ];

    expect(
      calculateStatistics(createInput(input)).dupes,
    ).toBe(0);
  });

  test("handles artist names matching object prototypes", () => {
    const input = [
      {
        id: "1",
        title: "Song",
        artist: "constructor",
      },
      {
        id: "2",
        title: "Other Song",
        artist: "__proto__",
      },
    ];

    const result = calculateStatistics(
      createInput(input, {
        "1": 10,
        "2": 5,
      }),
    );

    expect(result.topArtist).toBe("constructor");
  });
});