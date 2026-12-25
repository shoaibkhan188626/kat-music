import {
  createListeningSession,
  qualifiedPlayThreshold,
  sampleListening,
  rankListeningTracks,
  rankListeningArtists,
} from "../src/features/insights/listeningAnalytics";

function sample(session, position, now, overrides = {}) {
  return sampleListening(session, {
    id: "a",
    position,
    now,
    playing: true,
    duration: 120,
    rate: 1,
    ...overrides,
  });
}

function initial() {
  return createListeningSession("a", 0, 1000, true);
}

test("uses a 30-second threshold for long tracks", () => {
  expect(qualifiedPlayThreshold(240)).toBe(30);
});

test("uses half the duration for short tracks", () => {
  expect(qualifiedPlayThreshold(20)).toBe(10);
});

test("handles unknown duration", () => {
  expect(qualifiedPlayThreshold(NaN)).toBe(30);
});

test("creates an empty session", () => {
  expect(createListeningSession()).toMatchObject({
    id: null,
    position: null,
    listened: 0,
    counted: false,
  });
});

test("initializes the first sample without counting time", () => {
  const result = sample(
    createListeningSession(), 10, 1000,
  );

  expect(result.session.id).toBe("a");
  expect(result.listenedSeconds).toBe(0);
});

test("accumulates valid playback progress", () => {
  const result = sample(initial(), 1, 2000);

  expect(result.listenedSeconds).toBe(1);
  expect(result.elapsedSeconds).toBe(1);
  expect(result.session.listened).toBe(1);
});

test("does not mutate the previous session", () => {
  const previous = initial();

  sample(previous, 1, 2000);

  expect(previous.position).toBe(0);
  expect(previous.listened).toBe(0);
});

test("ignores paused playback", () => {
  const result = sample(initial(), 1, 2000, {
    playing: false,
  });

  expect(result.listenedSeconds).toBe(0);
});

test("ignores first sample after resuming", () => {
  const previous = {
    ...initial(),
    playing: false,
  };

  expect(sample(previous, 1, 2000).listenedSeconds)
    .toBe(0);
});

test("rejects forward seek discontinuities", () => {
  expect(sample(initial(), 45, 2000).listenedSeconds)
    .toBe(0);
});

test("rejects backward seek discontinuities", () => {
  const previous = {
    ...initial(),
    position: 50,
  };

  expect(sample(previous, 20, 2000).listenedSeconds)
    .toBe(0);
});

test("discards long sampling gaps", () => {
  expect(sample(initial(), 10, 11000).listenedSeconds)
    .toBe(0);
});

test("handles playback at twice normal speed", () => {
  const result = sample(initial(), 2, 2000, {
    rate: 2,
  });

  expect(result.listenedSeconds).toBe(2);
  expect(result.elapsedSeconds).toBe(1);
});

test("does not count stalled playback", () => {
  expect(sample(initial(), 0, 2000).listenedSeconds)
    .toBe(0);
});

test("rejects invalid positions", () => {
  const previous = initial();

  expect(sample(previous, NaN, 2000).session)
    .toBe(previous);
});

test("resets session on track identity change", () => {
  const result = sample(initial(), 2, 2000, {
    id: "b",
  });

  expect(result.session.id).toBe("b");
  expect(result.session.listened).toBe(0);
});

test("qualifies exactly once per session", () => {
  const previous = {
    ...initial(),
    listened: 29,
  };

  const first = sample(previous, 1, 2000);
  const second = sample(first.session, 2, 3000);

  expect(first.qualified).toBe(true);
  expect(second.qualified).toBe(false);
});

test("qualifies short tracks correctly", () => {
  const previous = {
    ...initial(),
    listened: 4,
  };

  expect(sample(previous, 1, 2000, {
    duration: 10,
  }).qualified).toBe(true);
});

const tracks = [
  { id: "a", artist: "Artist A" },
  { id: "b", artist: "artist a" },
  { id: "c", artist: "Artist B" },
  { id: "d" },
];

test("ranks tracks by play count", () => {
  const result = rankListeningTracks(
    tracks,
    { a: 5, b: 10, c: 1 },
  );

  expect(result.map(item => item.track.id))
    .toEqual(["b", "a", "c"]);
});

test("breaks track ranking ties using recency", () => {
  const result = rankListeningTracks(
    tracks,
    { a: 5, b: 5 },
    { a: 100, b: 200 },
  );

  expect(result[0].track.id).toBe("b");
});

test("excludes invalid and unavailable play counts", () => {
  expect(rankListeningTracks(
    tracks,
    { a: -1, b: NaN, missing: 100 },
  )).toEqual([]);
});

test("deduplicates ranked track identities", () => {
  expect(rankListeningTracks(
    [...tracks, tracks[0]],
    { a: 5 },
  )).toHaveLength(1);
});

test("limits track rankings", () => {
  expect(rankListeningTracks(
    tracks,
    { a: 5, b: 10, c: 1 },
    {},
    1,
  )).toHaveLength(1);
});

test("aggregates artists case-insensitively", () => {
  expect(rankListeningArtists(
    tracks,
    { a: 5, b: 10, c: 2 },
  )[0]).toEqual({
    name: "Artist A",
    plays: 15,
    tracks: 2,
  });
});

test("handles unknown artists", () => {
  expect(rankListeningArtists(
    tracks,
    { d: 5 },
  )[0].name).toBe("Unknown artist");
});

test("does not double-count duplicate library records", () => {
  expect(rankListeningArtists(
    [...tracks, tracks[0]],
    { a: 5 },
  )[0].plays).toBe(5);
});

test("handles empty analytics", () => {
  expect(rankListeningTracks([], {})).toEqual([]);
  expect(rankListeningArtists([], {})).toEqual([]);
});
