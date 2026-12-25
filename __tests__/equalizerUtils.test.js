import {
  millibelsToDb,
  dbToMillibels,
  clampGain,
  formatFrequency,
  formatGain,
  normalizeEqualizerState,
} from "../src/services/equalizerUtils";

const makeState = () => ({
  enabled: true,
  hasControl: true,
  scope: "global-output",
  minGainMb: -1500,
  maxGainMb: 1500,
  bands: [
    { index: 0, frequencyHz: 60, gainMb: 300 },
    { index: 1, frequencyHz: 230, gainMb: -100 },
    { index: 2, frequencyHz: 910, gainMb: 0 },
    { index: 3, frequencyHz: 3600, gainMb: 100 },
    { index: 4, frequencyHz: 14000, gainMb: 200 },
  ],
});

describe("Native equalizer utilities", () => {
  test("converts millibels to decibels", () => {
    expect(millibelsToDb(500)).toBe(5);
    expect(millibelsToDb(-250)).toBe(-2.5);
  });

  test("converts decibels to millibels", () => {
    expect(dbToMillibels(2.5)).toBe(250);
    expect(dbToMillibels(-1.5)).toBe(-150);
  });

  test("handles non-finite conversion inputs", () => {
    expect(dbToMillibels(NaN)).toBe(0);
    expect(millibelsToDb(Infinity)).toBe(0);
  });

  test("clamps gains to device limits", () => {
    expect(clampGain(2000, -1500, 1500)).toBe(1500);
    expect(clampGain(-2000, -1500, 1500)).toBe(-1500);
  });

  test("rejects invalid gain ranges", () => {
    expect(() => clampGain(0, 10, -10)).toThrow();
    expect(() => clampGain(NaN, -10, 10)).toThrow();
  });

  test("formats frequencies", () => {
    expect(formatFrequency(60)).toBe("60 Hz");
    expect(formatFrequency(3600)).toBe("3.6 kHz");
    expect(formatFrequency(14000)).toBe("14 kHz");
  });

  test("formats signed gain labels", () => {
    expect(formatGain(500)).toBe("+5.0 dB");
    expect(formatGain(-250)).toBe("-2.5 dB");
    expect(formatGain(0)).toBe("0.0 dB");
  });

  test("preserves native device capabilities", () => {
    const state = normalizeEqualizerState(makeState());

    expect(state.bands).toHaveLength(5);
    expect(state.scope).toBe("global-output");
    expect(state.minGainMb).toBe(-1500);
  });

  test("supports arbitrary device band counts", () => {
    const state = makeState();

    state.bands = Array.from({ length: 10 }, (_, i) => ({
      index: i,
      frequencyHz: 60 * Math.pow(2, i),
      gainMb: 0,
    }));

    expect(normalizeEqualizerState(state).bands)
      .toHaveLength(10);
  });

  test("rejects duplicate band indices", () => {
    const state = makeState();

    state.bands[1].index = 0;

    expect(() => normalizeEqualizerState(state))
      .toThrow("Invalid native equalizer band");
  });

  test("rejects malformed native responses", () => {
    expect(() => normalizeEqualizerState(null)).toThrow();

    expect(() => normalizeEqualizerState({
      ...makeState(),
      bands: [],
    })).toThrow();
  });

  test("normalizes gain without mutating native response", () => {
    const state = makeState();

    state.bands[0].gainMb = 9000;

    const normalized = normalizeEqualizerState(state);

    expect(normalized.bands[0].gainMb).toBe(1500);
    expect(state.bands[0].gainMb).toBe(9000);
  });
});