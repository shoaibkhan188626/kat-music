const {clamp01, arcOuterRadius, rotationsForRatio, ratioFromProgress} = require('../src/components/progressRingMath');
const {shouldApplyFft, barScale, FFT_MIN_INTERVAL_MS} = require('../src/components/waveformMath');

describe('native progress ring geometry', () => {
  test('clamp01 guards invalid progress', () => {
    expect(clamp01(NaN)).toBe(0);
    expect(clamp01(undefined)).toBe(0);
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(2)).toBe(1);
    expect(clamp01(0.5)).toBe(0.5);
  });
  test('arc radius centres 2.5 border on ringR', () => {
    expect(arcOuterRadius(100)).toBe(101.25);
    // border spans outerR-2.5 .. outerR, centre = ringR
    expect(arcOuterRadius(100) - 1.25).toBe(100);
  });
  test('rotations continuous at 49/50/51 percent', () => {
    expect(rotationsForRatio(0)).toEqual({first: -180, second: 0, dot: 0});
    expect(rotationsForRatio(0.49).first).toBeCloseTo(-3.6);
    expect(rotationsForRatio(0.49).second).toBe(0);
    expect(rotationsForRatio(0.5)).toEqual({first: 0, second: 0, dot: 180});
    expect(rotationsForRatio(0.51).first).toBe(0);
    expect(rotationsForRatio(0.51).second).toBeCloseTo(3.6);
    expect(rotationsForRatio(1)).toEqual({first: 0, second: 180, dot: 360});
    expect(rotationsForRatio(0.25).dot).toBe(90);
    expect(rotationsForRatio(0.75).second).toBe(90);
  });
  test('scrub ratio wins over polled progress (backward seek, no flicker)', () => {
    expect(ratioFromProgress(90, 100, 0.1)).toBe(0.1);
    expect(ratioFromProgress(90, 100, null)).toBe(0.9);
    expect(ratioFromProgress(10, 0, null)).toBe(0);
    expect(ratioFromProgress(NaN, 100, null)).toBe(0);
  });
});

describe('waveform FFT coalescing', () => {
  test('caps FFT applies to ~12.5Hz', () => {
    expect(FFT_MIN_INTERVAL_MS).toBe(80);
    expect(shouldApplyFft(null, 1000)).toBe(true);
    expect(shouldApplyFft(1000, 1027)).toBe(false); // 37/s event spacing
    expect(shouldApplyFft(1000, 1080)).toBe(true);
  });
  test('barScale smooths and clamps levels', () => {
    expect(barScale(1, 0)).toBeCloseTo(1 + (0.25 - 1) * 0.55);
    expect(barScale(1, 5)).toBeCloseTo(1 + (1.35 - 1) * 0.55);
    expect(barScale(1, NaN)).toBeCloseTo(1 + (0.25 - 1) * 0.55);
    expect(Number.isFinite(barScale(NaN, 0.5))).toBe(true);
  });
});

describe('oscilloscope line waveform', () => {
  const {lineOffset, peakIndex} = require('../src/components/waveformMath');
  test('silence rests on centre line, full level rises', () => {
    expect(lineOffset(0, 0)).toBe(0);
    expect(lineOffset(0, 1)).toBeCloseTo(-9.9);
    expect(lineOffset(-18, 1)).toBe(-18);
    expect(lineOffset(0, NaN)).toBe(0);
    expect(Number.isFinite(lineOffset(NaN, 0.5))).toBe(true);
  });
  test('peak dot sits on highest point', () => {
    expect(peakIndex([0, -5, -12, -3])).toBe(2);
    expect(peakIndex([0, 0, 0])).toBe(0);
  });
});
