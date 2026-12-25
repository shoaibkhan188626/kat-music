export function millibelsToDb(value) {
  return Number.isFinite(value) ? value / 100 : 0;
}

export function dbToMillibels(value) {
  return Number.isFinite(value)
    ? Math.round(value * 100)
    : 0;
}

export function clampGain(value, min, max) {
  if (
    !Number.isFinite(value) ||
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    min > max
  ) {
    throw new Error("Invalid equalizer gain range");
  }

  return Math.round(
    Math.max(min, Math.min(max, value)),
  );
}

export function formatFrequency(hz) {
  if (!Number.isFinite(hz) || hz <= 0) {
    return "Unknown";
  }

  if (hz >= 1000) {
    return `${Number((hz / 1000).toFixed(1))} kHz`;
  }

  return `${Math.round(hz)} Hz`;
}

export function formatGain(gainMb) {
  const db = millibelsToDb(gainMb);

  return `${db > 0 ? "+" : ""}${db.toFixed(1)} dB`;
}

export function normalizeEqualizerState(state) {
  if (
    !state ||
    !Number.isInteger(state.minGainMb) ||
    !Number.isInteger(state.maxGainMb) ||
    state.minGainMb > state.maxGainMb ||
    !Array.isArray(state.bands) ||
    state.bands.length === 0
  ) {
    throw new Error("Invalid native equalizer state");
  }

  const seen = new Set();

  const bands = state.bands.map(band => {
    if (
      !band ||
      !Number.isInteger(band.index) ||
      band.index < 0 ||
      seen.has(band.index) ||
      !Number.isFinite(band.frequencyHz) ||
      band.frequencyHz <= 0 ||
      !Number.isFinite(band.gainMb)
    ) {
      throw new Error("Invalid native equalizer band");
    }

    seen.add(band.index);

    return {
      index: band.index,
      frequencyHz: band.frequencyHz,
      gainMb: clampGain(
        band.gainMb,
        state.minGainMb,
        state.maxGainMb,
      ),
    };
  });

  return {
    enabled: state.enabled === true,
    hasControl: state.hasControl === true,
    scope: state.scope || "unknown",
    minGainMb: state.minGainMb,
    maxGainMb: state.maxGainMb,
    bands,
  };
}