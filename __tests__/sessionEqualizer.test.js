import {
  createSessionEqualizer,
} from "../src/services/sessionEqualizer";

function fixture() {
  let session = {
    available: true,
    sessionId: 12,
    generation: 1,
    scope: "playback-session",
  };

  const state = () => ({
    enabled: true,
    hasControl: true,
    scope: "playback-session",
    sessionId: session.sessionId,
    generation: session.generation,
    minGainMb: -1500,
    maxGainMb: 1500,
    bands: [
      {
        index: 0,
        frequencyHz: 100,
        gainMb: 0,
      },
    ],
  });

  const native = {
    getAudioSessionState: jest.fn(async () => ({
      ...session,
    })),

    getSessionEqualizerState: jest.fn(async () => state()),

    setSessionEqPreset: jest.fn(async preset => preset),

    setSessionEqBandGain: jest.fn(async () => state()),

    resetSessionEqualizer: jest.fn(async () => state()),

    applySessionEqProfile: jest.fn(async () => state()),
  };

  return {
    native,
    controller: createSessionEqualizer(native),
    current: () => ({ ...session }),
    change: changes => {
      session = { ...session, ...changes };
    },
  };
}

test("detects supported native interface", () => {
  expect(fixture().controller.supported()).toBe(true);
});

test("rejects missing native session methods", () => {
  expect(createSessionEqualizer({}).supported()).toBe(false);
});

test("passes session identity to native preset", async () => {
  const f = fixture();

  await f.controller.applyPreset("bass", f.current());

  expect(f.native.setSessionEqPreset)
    .toHaveBeenCalledWith("bass", 12, 1);
});

test("rejects recycled session identity", async () => {
  const f = fixture();
  const expected = f.current();

  f.change({ generation: 2 });

  await expect(
    f.controller.applyPreset("bass", expected),
  ).rejects.toThrow("Playback session changed");

  expect(f.native.setSessionEqPreset).not.toHaveBeenCalled();
});

test("rejects unavailable session", async () => {
  const f = fixture();

  f.change({ available: false, sessionId: 0 });

  await expect(f.controller.read())
    .rejects.toThrow("Playback session unavailable");
});

test("rejects stale native state", async () => {
  const f = fixture();

  f.native.getSessionEqualizerState.mockResolvedValue({
    sessionId: 12,
    generation: 99,
    scope: "playback-session",
  });

  await expect(f.controller.read())
    .rejects.toThrow("Stale equalizer state");
});

test("rejects session change during native operation", async () => {
  const f = fixture();

  f.native.setSessionEqPreset.mockImplementation(async preset => {
    f.change({ generation: 2 });
    return preset;
  });

  await expect(
    f.controller.applyPreset("bass", f.current()),
  ).rejects.toThrow("Playback session changed");
});

test("clamps band gain and passes session identity", async () => {
  const f = fixture();

  await f.controller.setBand(0, 9999, f.current());

  expect(f.native.setSessionEqBandGain)
    .toHaveBeenCalledWith(0, 1500, 12, 1);
});

test("applies profile in one native transaction", async () => {
  const f = fixture();

  await f.controller.applyProfile({
    version: 1,
    bands: [{ frequencyHz: 100, gainMb: 300 }],
  }, f.current());

  expect(f.native.applySessionEqProfile)
    .toHaveBeenCalledWith(
      [{ index: 0, gainMb: 300 }],
      12,
      1,
    );

  expect(f.native.setSessionEqBandGain).not.toHaveBeenCalled();
});

test("does not perform JavaScript rollback after native failure", async () => {
  const f = fixture();

  f.native.applySessionEqProfile.mockRejectedValue(
    new Error("Native transaction failed"),
  );

  await expect(f.controller.applyProfile({
    version: 1,
    bands: [{ frequencyHz: 100, gainMb: 300 }],
  }, f.current())).rejects.toThrow("Native transaction failed");

  expect(f.native.setSessionEqBandGain).not.toHaveBeenCalled();
});

test("controller recovers after rejected operation", async () => {
  const f = fixture();

  f.native.setSessionEqPreset.mockRejectedValueOnce(
    new Error("Failed"),
  );

  await expect(
    f.controller.applyPreset("bass"),
  ).rejects.toThrow("Failed");

  await expect(
    f.controller.applyPreset("flat"),
  ).resolves.toBe("flat");
});

test("reset is bound to expected session", async () => {
  const f = fixture();

  await f.controller.reset(f.current());

  expect(f.native.resetSessionEqualizer)
    .toHaveBeenCalledWith(12, 1);
});
