// Sleep timer fade: volume multiplier ramps down over the final fade window
// instead of cutting off. Pure function, applied by the existing 1s timer.
function sleepFadeVolume({remainingMs, fadeMs = 30000, baseVolume = 1}) {
  if (remainingMs == null) return baseVolume;
  if (remainingMs <= 0) return 0;
  if (remainingMs >= fadeMs) return baseVolume;
  return baseVolume * (remainingMs / fadeMs);
}
export {sleepFadeVolume};
