jest.mock("react-native-track-player", () => ({
  __esModule: true,

  default: {
    setupPlayer: jest.fn(),
    updateOptions: jest.fn(),
  },

  AppKilledPlaybackBehavior: {
    ContinuePlayback: "continue-playback",
  },

  Capability: {
    Play: "play",
    Pause: "pause",
    SkipToNext: "next",
    SkipToPrevious: "previous",
    SeekTo: "seek",
    Stop: "stop",
    JumpForward: "forward",
    JumpBackward: "backward",
  },
}));

let player;
let setupPlayer;

beforeEach(() => {
  jest.resetModules();

  player = require(
    "react-native-track-player"
  ).default;

  setupPlayer = require(
    "../src/services/playerSetup"
  ).setupPlayer;

  player.setupPlayer.mockResolvedValue(undefined);
  player.updateOptions.mockResolvedValue(undefined);

  jest.spyOn(console, "warn")
    .mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Native player initialization", () => {
  test("initializes and configures the native player", async () => {
    await setupPlayer();

    expect(player.setupPlayer)
      .toHaveBeenCalledTimes(1);

    expect(player.setupPlayer)
      .toHaveBeenCalledWith({
        autoHandleInterruptions: true,
      });

    expect(player.updateOptions)
      .toHaveBeenCalledTimes(1);
  });

  test("shares one promise across concurrent callers", async () => {
    const first = setupPlayer();
    const second = setupPlayer();
    const third = setupPlayer();

    expect(first).toBe(second);
    expect(second).toBe(third);

    await Promise.all([
      first,
      second,
      third,
    ]);

    expect(player.setupPlayer)
      .toHaveBeenCalledTimes(1);

    expect(player.updateOptions)
      .toHaveBeenCalledTimes(1);
  });

  test("does not initialize an already ready player again", async () => {
    await setupPlayer();
    await setupPlayer();

    expect(player.setupPlayer)
      .toHaveBeenCalledTimes(1);

    expect(player.updateOptions)
      .toHaveBeenCalledTimes(1);
  });

  test("accepts the already-initialized native error", async () => {
    player.setupPlayer.mockRejectedValueOnce({
      code: "player_already_initialized",
    });

    await expect(setupPlayer())
      .resolves.toBeUndefined();

    expect(player.updateOptions)
      .toHaveBeenCalledTimes(1);
  });

  test("propagates unexpected initialization failures", async () => {
    player.setupPlayer.mockRejectedValueOnce(
      new Error("Native initialization failed"),
    );

    await expect(setupPlayer())
      .rejects.toThrow(
        "Native initialization failed",
      );

    expect(player.updateOptions)
      .not.toHaveBeenCalled();
  });

  test("allows retry after native initialization failure", async () => {
    player.setupPlayer.mockRejectedValueOnce(
      new Error("Temporary failure"),
    );

    await expect(setupPlayer())
      .rejects.toThrow("Temporary failure");

    await expect(setupPlayer())
      .resolves.toBeUndefined();

    expect(player.setupPlayer)
      .toHaveBeenCalledTimes(2);

    expect(player.updateOptions)
      .toHaveBeenCalledTimes(1);
  });

  test("retries configuration without repeating native setup", async () => {
    player.updateOptions.mockRejectedValueOnce(
      new Error("Configuration failed"),
    );

    await expect(setupPlayer())
      .rejects.toThrow("Configuration failed");

    await expect(setupPlayer())
      .resolves.toBeUndefined();

    expect(player.setupPlayer)
      .toHaveBeenCalledTimes(1);

    expect(player.updateOptions)
      .toHaveBeenCalledTimes(2);
  });
});