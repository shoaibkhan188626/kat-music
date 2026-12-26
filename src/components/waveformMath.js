// Pure helpers for PlayerWaveform (AUR-P0-001 D07): FFT events arrive
// ~37/s; updates are coalesced to at most one apply per interval and
// applied with setValue only — never per-event Animated.timing.
const FFT_MIN_INTERVAL_MS = 80; // ~12.5 Hz cap
const shouldApplyFft = (lastAppliedAt, now) =>
  lastAppliedAt === null || now - lastAppliedAt >= FFT_MIN_INTERVAL_MS;
const barScale = (previous, level) => {
  const safe = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
  const target = 0.25 + safe * 1.1;
  const prev = Number.isFinite(previous) ? previous : 1;
  return prev + (target - prev) * 0.55;
};
// Oscilloscope line: band level -> vertical offset in dp, centred on 0.
// Silence rests on the centre line; full level rises 18dp.
const lineOffset = (previous, level) => {
  const safe = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
  const target = -safe * 18;
  const prev = Number.isFinite(previous) ? previous : 0;
  return prev + (target - prev) * 0.55;
};
// Index of the highest point (most negative offset) for the red peak dot.
const peakIndex = offsets => {
  let best = 0;
  for (let i = 1; i < offsets.length; i++) {
    if (offsets[i] < offsets[best]) { best = i; }
  }
  return best;
};
// Angle in degrees for a joined trace segment rising dy over dx.
const segmentAngle = (dy, dx) => Math.atan2(dy, dx) * 180 / Math.PI;
module.exports = {FFT_MIN_INTERVAL_MS, shouldApplyFft, barScale, lineOffset, peakIndex, segmentAngle};
