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
// Scale factor so a segment of base width dx, rotated by segmentAngle,
// exactly spans its endpoints plus overlap. Fixed-length segments left
// visible gaps on steep slopes: their horizontal projection shrank below
// dx, so neighbouring ends no longer met (Shoaib screenshot 2026-12-26).
const segmentScale = (dy, dx, overlap = 2.5) =>
  (Math.hypot(dx, dy) + overlap) / dx;
// Catmull-Rom smoothing of band offsets into `points` trace points, so
// the line curves through the bands instead of stepping between them.
const smoothPoints = (offsets, points) => {
  const n = offsets.length;
  const pts = [];
  for (let i = 0; i < points; i++) {
    const pos = (i / (points - 1)) * (n - 1);
    const lo = Math.min(n - 2, Math.floor(pos));
    const t = pos - lo;
    const p0 = offsets[Math.max(0, lo - 1)];
    const p1 = offsets[lo];
    const p2 = offsets[lo + 1];
    const p3 = offsets[Math.min(n - 1, lo + 2)];
    pts.push(0.5 * ((2 * p1) + (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t));
  }
  return pts;
};
module.exports = {FFT_MIN_INTERVAL_MS, shouldApplyFft, barScale, lineOffset, peakIndex, segmentAngle, segmentScale, smoothPoints};
