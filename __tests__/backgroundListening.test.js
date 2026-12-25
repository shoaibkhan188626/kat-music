import {
  createBackgroundListening,
} from "../src/services/backgroundListening";

import {
  createListeningChannel,
} from "../src/services/listeningChannel";

function fixture() {
  let position = 0;
  let timestamp = 1000;
  let track = { id: "a" };
  let state = "playing";
  let rate = 1;

  const samples = [];
  const errors = [];

  const player = {
    getActiveTrack: jest.fn(async () => track),
    getPlaybackState: jest.fn(async () => ({ state })),
    getProgress: jest.fn(async () => ({
      position,
      duration: 120,
    })),
    getRate: jest.fn(async () => rate),
  };

  const sampler = createBackgroundListening({
    player,
    playingState: "playing",
    now: () => timestamp,
    onSample: result => samples.push(result),
    onError: error => errors.push(error),
  });

  return {
    player,
    sampler,
    samples,
    errors,

    advance(seconds = 1, delta = seconds) {
      timestamp += seconds * 1000;
      position += delta;
    },

    setTrack(value) {
      track = value;
    },

    setState(value) {
      state = value;
    },

    setRate(value) {
      rate = value;
    },
  };
}

test("initial sample establishes a baseline", async () => {
  const f = fixture();

  expect(await f.sampler.tick()).toBe(true);
  expect(f.samples).toHaveLength(0);
  expect(f.sampler.getSession().id).toBe("a");
});

test("publishes valid listening progress", async () => {
  const f = fixture();

  await f.sampler.tick();

  f.advance();

  await f.sampler.tick();

  expect(f.samples[0].elapsedSeconds).toBe(1);
});

test("uses native playback rate", async () => {
  const f = fixture();

  f.setRate(2);

  await f.sampler.tick();

  f.advance(1, 2);

  await f.sampler.tick();

  expect(f.samples[0]).toMatchObject({
    elapsedSeconds: 1,
    listenedSeconds: 2,
  });
});

test("ignores paused playback", async () => {
  const f = fixture();

  await f.sampler.tick();

  f.setState("paused");
  f.advance();

  await f.sampler.tick();

  expect(f.samples).toHaveLength(0);
});

test("ignores missing active tracks", async () => {
  const f = fixture();

  f.setTrack(null);

  expect(await f.sampler.tick()).toBe(false);
  expect(f.samples).toHaveLength(0);
});

test("discards samples after a track change", async () => {
  const f = fixture();

  f.player.getActiveTrack
    .mockResolvedValueOnce({ id: "a" })
    .mockResolvedValueOnce({ id: "b" });

  expect(await f.sampler.tick()).toBe(false);
});

test("resets the listening baseline", async () => {
  const f = fixture();

  await f.sampler.tick();

  f.sampler.reset();
  f.advance();

  await f.sampler.tick();

  expect(f.samples).toHaveLength(0);
});

test("prevents overlapping native samples", async () => {
  const f = fixture();

  let resolve;

  f.player.getActiveTrack.mockImplementationOnce(
    () => new Promise(done => {
      resolve = done;
    }),
  );

  const first = f.sampler.tick();

  expect(f.sampler.isPending()).toBe(true);
  expect(await f.sampler.tick()).toBe(false);

  resolve({ id: "a" });

  await first;

  expect(f.sampler.isPending()).toBe(false);
});

test("invalidates in-flight samples on reset", async () => {
  const f = fixture();

  let resolve;

  f.player.getActiveTrack.mockImplementationOnce(
    () => new Promise(done => {
      resolve = done;
    }),
  );

  const pending = f.sampler.tick();

  f.sampler.reset();

  resolve({ id: "a" });

  expect(await pending).toBe(false);
  expect(f.samples).toHaveLength(0);
});

test("recovers from native playback failures", async () => {
  const f = fixture();

  f.player.getProgress.mockRejectedValueOnce(
    new Error("Unavailable"),
  );

  expect(await f.sampler.tick()).toBe(false);
  expect(f.errors).toHaveLength(1);
  expect(await f.sampler.tick()).toBe(true);
});

test("stops sampling when disabled", async () => {
  const f = fixture();

  f.sampler.stop();

  expect(await f.sampler.tick()).toBe(false);
  expect(f.player.getActiveTrack).not.toHaveBeenCalled();
});

test("can restart after stopping", async () => {
  const f = fixture();

  f.sampler.stop();
  f.sampler.start();

  expect(await f.sampler.tick()).toBe(true);
});

test("qualifies a track only once per session", async () => {
  const f = fixture();

  await f.sampler.tick();

  for (let i = 0; i < 35; i++) {
    f.advance();

    await f.sampler.tick();
  }

  expect(f.samples.filter(
    sample => sample.qualified,
  )).toHaveLength(1);
});

test("does not count suspended timer gaps", async () => {
  const f = fixture();

  await f.sampler.tick();

  f.advance(60);

  await f.sampler.tick();

  expect(f.samples).toHaveLength(0);
});

test("does not expose mutable session state", async () => {
  const f = fixture();

  await f.sampler.tick();

  const session = f.sampler.getSession();

  session.id = "modified";

  expect(f.sampler.getSession().id).toBe("a");
});

test("channel distributes samples to subscribers", () => {
  const channel = createListeningChannel();
  const listener = jest.fn();

  channel.subscribe(listener);

  const sample = { elapsedSeconds: 1 };

  channel.publish(sample);

  expect(listener).toHaveBeenCalledWith(sample);
});

test("channel supports multiple subscribers", () => {
  const channel = createListeningChannel();
  const first = jest.fn();
  const second = jest.fn();

  channel.subscribe(first);
  channel.subscribe(second);
  channel.publish({});

  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);
});

test("channel removes unsubscribed listeners", () => {
  const channel = createListeningChannel();
  const listener = jest.fn();

  const unsubscribe = channel.subscribe(listener);

  unsubscribe();

  channel.publish({});

  expect(listener).not.toHaveBeenCalled();
  expect(channel.subscriberCount()).toBe(0);
});

test("channel deduplicates identical subscribers", () => {
  const channel = createListeningChannel();
  const listener = jest.fn();

  channel.subscribe(listener);
  channel.subscribe(listener);
  channel.publish({});

  expect(listener).toHaveBeenCalledTimes(1);
});

test("channel rejects invalid listeners", () => {
  const channel = createListeningChannel();

  expect(() => channel.subscribe(null)).toThrow();
});

test("channel isolates subscriber exceptions", () => {
  const channel = createListeningChannel();
  const listener = jest.fn();

  const warn = jest.spyOn(
    console, "warn",
  ).mockImplementation(() => {});

  try {
    channel.subscribe(() => {
      throw new Error("Subscriber failure");
    });

    channel.subscribe(listener);
    channel.publish({});

    expect(listener).toHaveBeenCalledTimes(1);
  } finally {
    warn.mockRestore();
  }
});
