import {
  runPlaybackOperation,
  isPlaybackBusy,
  waitForPlaybackIdle,
} from "../src/services/playbackCoordinator";

function deferred() {
  let resolve;
  let reject;

  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

afterEach(async () => {
  await waitForPlaybackIdle();
  jest.restoreAllMocks();
});

describe("Aurelia playback coordinator", () => {
  test("executes operations in FIFO order", async () => {
    const order = [];

    const first = runPlaybackOperation("first", async () => {
      order.push("first");
    });

    const second = runPlaybackOperation("second", async () => {
      order.push("second");
    });

    const third = runPlaybackOperation("third", async () => {
      order.push("third");
    });

    await Promise.all([first, second, third]);

    expect(order).toEqual([
      "first",
      "second",
      "third",
    ]);
  });

  test("never overlaps asynchronous operations", async () => {
    let active = 0;
    let maximum = 0;

    const gate = deferred();
    const started = deferred();

    const first = runPlaybackOperation("first", async () => {
      active++;
      maximum = Math.max(maximum, active);

      started.resolve();
      await gate.promise;

      active--;
    });

    const second = runPlaybackOperation("second", async () => {
      active++;
      maximum = Math.max(maximum, active);
      active--;
    });

    await started.promise;

    const activeBeforeRelease = active;

    gate.resolve();

    await Promise.all([first, second]);

    expect(activeBeforeRelease).toBe(1);
    expect(maximum).toBe(1);
    expect(active).toBe(0);
  });

  test("continues processing after an operation fails", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => {});

    const failure = runPlaybackOperation("failure", async () => {
      throw new Error("Expected failure");
    });

    const next = runPlaybackOperation("next", async () => {
      return "recovered";
    });

    await expect(failure).rejects.toThrow("Expected failure");
    await expect(next).resolves.toBe("recovered");

    expect(isPlaybackBusy()).toBe(false);
  });

  test("tracks pending and running operations", async () => {
    expect(isPlaybackBusy()).toBe(false);

    const gate = deferred();

    const first = runPlaybackOperation("first", () => {
      return gate.promise;
    });

    const second = runPlaybackOperation("second", async () => {
      return true;
    });

    const busyBeforeRelease = isPlaybackBusy();

    gate.resolve();

    await Promise.all([first, second]);

    expect(busyBeforeRelease).toBe(true);
    expect(isPlaybackBusy()).toBe(false);
  });

  test("waits for previously submitted operations", async () => {
    const gate = deferred();

    const operation = runPlaybackOperation("pending", () => {
      return gate.promise;
    });

    let idle = false;

    const waiting = waitForPlaybackIdle().then(() => {
      idle = true;
    });

    await Promise.resolve();

    const idleBeforeRelease = idle;

    gate.resolve();

    await Promise.all([operation, waiting]);

    expect(idleBeforeRelease).toBe(false);
    expect(idle).toBe(true);
  });

  test("preserves operation return values", async () => {
    const result = await runPlaybackOperation(
      "returnValue",
      async () => ({
        id: "track-123",
        position: 42,
      }),
    );

    expect(result).toEqual({
      id: "track-123",
      position: 42,
    });
  });
});