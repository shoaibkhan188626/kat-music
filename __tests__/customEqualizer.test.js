import {
  createCustomProfile,
  isValidCustomProfile,
  mapProfileToDevice,
  createCustomEqualizer,
} from "../src/services/customEqualizer";

function makeState() {
  return {
    enabled: true,
    hasControl: true,
    scope: "global-output",
    minGainMb: -1500,
    maxGainMb: 1500,
    bands: [
      { index: 0, frequencyHz: 60, gainMb: 300 },
      { index: 1, frequencyHz: 1000, gainMb: -200 },
      { index: 2, frequencyHz: 14000, gainMb: 100 },
    ],
  };
}

function makeNative() {
  const state = makeState();

  return {
    getEqualizerState: jest.fn(async () =>
      JSON.parse(JSON.stringify(state)),
    ),

    setEqBandGain: jest.fn(async (index, gainMb) => {
      state.bands.find(band => band.index === index)
        .gainMb = gainMb;

      state.enabled = true;

      return JSON.parse(JSON.stringify(state));
    }),

    resetEqualizer: jest.fn(async () => {
      state.bands.forEach(band => {
        band.gainMb = 0;
      });

      state.enabled = false;

      return JSON.parse(JSON.stringify(state));
    }),

    setEqualizerEnabled: jest.fn(async enabled => {
      state.enabled = enabled;
      return state;
    }),
  };
}

describe("Aurelia custom equalizer", () => {
  test("creates a portable versioned profile", () => {
    const profile = createCustomProfile(makeState());

    expect(profile.version).toBe(1);
    expect(profile.bands).toHaveLength(3);
    expect(isValidCustomProfile(profile)).toBe(true);
  });

  test("rejects invalid profiles", () => {
    expect(isValidCustomProfile(null)).toBe(false);
    expect(isValidCustomProfile({ version: 2 })).toBe(false);
    expect(isValidCustomProfile({
      version: 1,
      bands: [],
    })).toBe(false);
  });

  test("rejects duplicate frequencies", () => {
    const profile = createCustomProfile(makeState());

    profile.bands.push({ ...profile.bands[0] });

    expect(isValidCustomProfile(profile)).toBe(false);
  });

  test("rejects invalid gains", () => {
    const profile = createCustomProfile(makeState());

    profile.bands[0].gainMb = Infinity;

    expect(isValidCustomProfile(profile)).toBe(false);
  });

  test("maps identical device frequency bands", () => {
    const state = makeState();

    expect(
      mapProfileToDevice(createCustomProfile(state), state),
    ).toEqual([
      { index: 0, gainMb: 300 },
      { index: 1, gainMb: -200 },
      { index: 2, gainMb: 100 },
    ]);
  });

  test("maps nearby frequencies on different devices", () => {
    const profile = createCustomProfile(makeState());
    const device = makeState();

    device.bands[0].frequencyHz = 80;

    expect(mapProfileToDevice(profile, device)[0])
      .toEqual({ index: 0, gainMb: 300 });
  });

  test("respects destination device gain limits", () => {
    const profile = createCustomProfile(makeState());
    const device = makeState();

    device.maxGainMb = 200;

    expect(mapProfileToDevice(profile, device)[0].gainMb)
      .toBe(200);
  });

  test("detects unsupported native modules", async () => {
    const controller = createCustomEqualizer(null);

    expect(controller.supported()).toBe(false);
    await expect(controller.read()).rejects.toThrow();
  });

  test("applies manual band changes", async () => {
    const controller = createCustomEqualizer(makeNative());

    const result = await controller.setBand(0, 500);

    expect(result.bands[0].gainMb).toBe(500);
  });

  test("rejects unknown band indices", async () => {
    const controller = createCustomEqualizer(makeNative());

    await expect(controller.setBand(99, 100))
      .rejects.toThrow("Unknown frequency band");
  });

  test("serializes manual band changes", async () => {
    const native = makeNative();
    const controller = createCustomEqualizer(native);

    await Promise.all([
      controller.setBand(0, 100),
      controller.setBand(0, 200),
      controller.setBand(0, 300),
    ]);

    expect(native.setEqBandGain.mock.calls).toEqual([
      [0, 100],
      [0, 200],
      [0, 300],
    ]);
  });

  test("restores a saved custom profile", async () => {
    const controller = createCustomEqualizer(makeNative());
    const profile = createCustomProfile(makeState());

    profile.bands[0].gainMb = 700;

    const result = await controller.applyProfile(profile);

    expect(result.bands[0].gainMb).toBe(700);
  });

  test("recovers after a failed manual operation", async () => {
    const native = makeNative();

    native.setEqBandGain.mockRejectedValueOnce(
      new Error("Temporary failure"),
    );

    const controller = createCustomEqualizer(native);

    await expect(controller.setBand(0, 100)).rejects.toThrow();

    const result = await controller.setBand(0, 200);

    expect(result.bands[0].gainMb).toBe(200);
  });

  test("resets all gains and bypasses the effect", async () => {
    const controller = createCustomEqualizer(makeNative());

    const result = await controller.reset();

    expect(result.enabled).toBe(false);

    expect(result.bands.every(band => band.gainMb === 0))
      .toBe(true);
  });
});