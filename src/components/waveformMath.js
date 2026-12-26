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
  // JS smoothing replaces the old 90ms timing animation.
  return prev + (target - prev) * 0.55;
};
module.exports = {FFT_MIN_INTERVAL_MS, shouldApplyFft, barScale};
