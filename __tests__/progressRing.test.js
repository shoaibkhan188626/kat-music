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
  const {lineOffset, peakIndex, segmentScale, smoothPoints} = require('../src/components/waveformMath');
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
  test('segment scale spans endpoints plus overlap at any slope', () => {
    const step = 248 / 120;
    for (const dy of [0, 1, -3, 8, -15]) {
      const len = segmentScale(dy, step) * step;
      expect(len).toBeCloseTo(Math.hypot(step, dy) + 2.5);
      // horizontal projection must cover the full step: no gap
      const theta = Math.atan2(dy, step);
      expect(len * Math.cos(theta)).toBeGreaterThan(step);
    }
  });
  test('smooth points pass through bands and stay finite', () => {
    const offsets = Array.from({length: 31}, (_, i) => -Math.abs(Math.sin(i)) * 10);
    const pts = smoothPoints(offsets, 121);
    expect(pts).toHaveLength(121);
    expect(pts[0]).toBeCloseTo(offsets[0]);
    expect(pts[120]).toBeCloseTo(offsets[30]);
    expect(pts.every(Number.isFinite)).toBe(true);
    const flat = smoothPoints(Array(31).fill(0), 121);
    expect(flat.every(v => v === 0)).toBe(true);
  });
});

describe('shuffle exact-once + clock hands', () => {
  test('shuffleArr is a permutation: every track exactly once', () => {
    const {shuffleArr} = require('../src/features/playback/queueUtils');
    const input = Array.from({length: 437}, (_, i) => i);
    for (let run = 0; run < 20; run++) {
      const out = shuffleArr(input);
      expect(out).toHaveLength(437);
      expect(new Set(out).size).toBe(437);
      expect([...out].sort((a, b) => a - b)).toEqual(input);
    }
    expect(input[0]).toBe(0); // input untouched
  });
  test('handAngles matches system time', () => {
    const {handAngles} = require('../src/components/clockMath');
    const a = handAngles(new Date(2026, 11, 26, 13, 30, 30, 0));
    expect(a.second).toBe(180);
    expect(a.minute).toBe(183);
    expect(a.hour).toBeCloseTo(45.25);
    const midnight = handAngles(new Date(2026, 11, 26, 0, 0, 0, 0));
    expect(midnight).toEqual({hour: 0, minute: 0, second: 0});
  });
});
