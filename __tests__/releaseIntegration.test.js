import {
  createBackgroundListening,
} from "../src/services/backgroundListening";

import {
  ANALYTICS_KEY,
  createAnalyticsRepository,
  createAnalyticsSnapshot,
} from "../src/services/analyticsRepository";

function createStorage() {
  const values = new Map([
    [
      ANALYTICS_KEY,
      JSON.stringify(createAnalyticsSnapshot()),
    ],
  ]);

  return {
    getItem: jest.fn(async key =>
      values.has(key) ? values.get(key) : null,
    ),

    multiGet: jest.fn(async keys =>
      keys.map(key => [
        key,
        values.get(key) ?? null,
      ]),
    ),

    setItem: jest.fn(async (key, value) => {
      values.set(key, value);
    }),
  };
}

function createPlayer() {
  let position = 0;
  let time = 1000;
  let id = "track-a";

  const player = {
    getActiveTrack: jest.fn(async () => ({
      id,
    })),

    getPlaybackState: jest.fn(async () => ({
      state: "playing",
    })),

    getProgress: jest.fn(async () => ({
      position,
      duration: 60,
    })),

    getRate: jest.fn(async () => 1),
  };

  return {
    player,

    now: () => time,

    advance(seconds = 1) {
      position += seconds;
      time += seconds * 1000;
    },

    changeTrack(next) {
      id = next;
      position = 0;
    },
  };
}

test("persists qualified plays despite failing observers", async () => {
  const storage = createStorage();

  const repository = createAnalyticsRepository(
    storage,
    {
      onError() {
        throw new Error("Diagnostics unavailable");
      },
    },
  );

  await repository.initialize();

  repository.subscribe(() => {
    throw new Error("Observer unavailable");
  });

  await expect(repository.ingest({
    session: {
      id: "track-a",
      sampledAt: Date.now(),
    },
    elapsedSeconds: 1,
    qualified: true,
  })).resolves.toBe(true);

  expect(
    repository.getSnapshot().counts["track-a"],
  ).toBe(1);

  const persisted = JSON.parse(
    await storage.getItem(ANALYTICS_KEY),
  );

  expect(persisted.counts["track-a"]).toBe(1);
});

test("continues notifying healthy observers", async () => {
  const repository = createAnalyticsRepository(
    createStorage(),
    {
      onError() {
        throw new Error("Diagnostic failure");
      },
    },
  );

  await repository.initialize();

  repository.subscribe(() => {
    throw new Error("Observer failure");
  });

  const healthy = jest.fn();

  repository.subscribe(healthy);

  await repository.ingest({
    session: {
      id: "track-a",
      sampledAt: Date.now(),
    },
    elapsedSeconds: 1,
    qualified: true,
  });

  expect(healthy).toHaveBeenCalledTimes(2);
});

test("transient native errors preserve qualified-play identity", async () => {
  const fixture = createPlayer();
  const onSample = jest.fn();

  const sampler = createBackgroundListening({
    player: fixture.player,
    playingState: "playing",
    now: fixture.now,
    onSample,
  });

  await sampler.tick();

  for (let i = 0; i < 30; i++) {
    fixture.advance();
    await sampler.tick();
  }

  expect(sampler.getSession().counted).toBe(true);

  fixture.player.getProgress.mockRejectedValueOnce(
    new Error("Native player temporarily unavailable"),
  );

  fixture.advance();

  expect(await sampler.tick()).toBe(false);

  expect(sampler.getSession().counted).toBe(true);
  expect(sampler.getSession().playing).toBe(false);

  for (let i = 0; i < 35; i++) {
    fixture.advance();
    await sampler.tick();
  }

  const qualified = onSample.mock.calls.filter(
    ([sample]) => sample.qualified,
  );

  expect(qualified).toHaveLength(1);
});

test("native errors do not count unsampled listening time", async () => {
  const fixture = createPlayer();
  const onSample = jest.fn();

  const sampler = createBackgroundListening({
    player: fixture.player,
    playingState: "playing",
    now: fixture.now,
    onSample,
  });

  await sampler.tick();

  fixture.player.getProgress.mockRejectedValueOnce(
    new Error("Native failure"),
  );

  fixture.advance();
  await sampler.tick();

  fixture.advance();
  await sampler.tick();

  expect(onSample).not.toHaveBeenCalled();

  fixture.advance();
  await sampler.tick();

  expect(onSample).toHaveBeenCalledTimes(1);
});

test("diagnostic failures do not reject background sampling", async () => {
  const fixture = createPlayer();

  fixture.player.getActiveTrack.mockRejectedValueOnce(
    new Error("Native failure"),
  );

  const sampler = createBackgroundListening({
    player: fixture.player,
    playingState: "playing",
    now: fixture.now,
    onSample: jest.fn(),

    onError() {
      throw new Error("Diagnostics failed");
    },
  });

  await expect(sampler.tick()).resolves.toBe(false);

  expect(sampler.isPending()).toBe(false);
});

test("stale sampling failures cannot report against a newer generation", async () => {
  const fixture = createPlayer();
  const onError = jest.fn();

  let rejectRequest;

  fixture.player.getActiveTrack.mockImplementationOnce(
    () => new Promise((resolve, reject) => {
      rejectRequest = reject;
    }),
  );

  const sampler = createBackgroundListening({
    player: fixture.player,
    playingState: "playing",
    now: fixture.now,
    onSample: jest.fn(),
    onError,
  });

  const pending = sampler.tick();

  sampler.reset();

  rejectRequest(new Error("Stale native request"));

  expect(await pending).toBe(false);
  expect(onError).not.toHaveBeenCalled();
});

test("stopped sampling cannot report stale native errors", async () => {
  const fixture = createPlayer();
  const onError = jest.fn();

  let rejectRequest;

  fixture.player.getActiveTrack.mockImplementationOnce(
    () => new Promise((resolve, reject) => {
      rejectRequest = reject;
    }),
  );

  const sampler = createBackgroundListening({
    player: fixture.player,
    playingState: "playing",
    now: fixture.now,
    onSample: jest.fn(),
    onError,
  });

  const pending = sampler.tick();

  sampler.stop();

  rejectRequest(new Error("Stopped request"));

  expect(await pending).toBe(false);
  expect(onError).not.toHaveBeenCalled();
});

test("new tracks can qualify after transient failures", async () => {
  const fixture = createPlayer();
  const onSample = jest.fn();

  const sampler = createBackgroundListening({
    player: fixture.player,
    playingState: "playing",
    now: fixture.now,
    onSample,
  });

  await sampler.tick();

  for (let i = 0; i < 30; i++) {
    fixture.advance();
    await sampler.tick();
  }

  fixture.player.getProgress.mockRejectedValueOnce(
    new Error("Temporary failure"),
  );

  await sampler.tick();

  fixture.changeTrack("track-b");
  sampler.reset();

  await sampler.tick();

  for (let i = 0; i < 30; i++) {
    fixture.advance();
    await sampler.tick();
  }

  const qualified = onSample.mock.calls
    .map(([sample]) => sample)
    .filter(sample => sample.qualified)
    .map(sample => sample.session.id);

  expect(qualified).toEqual([
    "track-a",
    "track-b",
  ]);
});
