// Pure geometry for the native Bauhaus progress ring (AUR-P0-001).
// SVG stroke was centred on ringR (borderWidth 2.5 => ±1.25); a native
// border draws inward, so the arc circle radius is ringR + 1.25 while
// the dot stays centred on ringR.
const clamp01 = v => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
const ARC_BORDER = 2.5;
const arcOuterRadius = ringR => ringR + ARC_BORDER / 2;
const rotationsForRatio = ratio => {
  const r = clamp01(ratio);
  return {
    first: -180 + Math.min(r, 0.5) * 360,
    second: Math.max(0, r - 0.5) * 360,
    dot: r * 360,
  };
};
const ratioFromProgress = (position, duration, scrubRatio) => {
  if (scrubRatio !== null && scrubRatio !== undefined) return clamp01(scrubRatio);
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return clamp01(position / duration);
};
module.exports = {clamp01, ARC_BORDER, arcOuterRadius, rotationsForRatio, ratioFromProgress};
