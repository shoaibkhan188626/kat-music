export const EQ_PRESETS = Object.freeze([
  {
    id: "flat",
    label: "Original",
    description: "Neutral equalizer response",
  },
  {
    id: "bass",
    label: "Deep Bass",
    description: "Enhanced low frequencies",
  },
  {
    id: "vocal",
    label: "Vocal Clarity",
    description: "Emphasized vocal frequencies",
  },
  {
    id: "treble",
    label: "Brilliant",
    description: "Enhanced high frequencies",
  },
  {
    id: "live",
    label: "Live Stage",
    description: "Live-style tonal balance",
  },
].map(Object.freeze));

export function isValidPreset(value) {
  return EQ_PRESETS.some(preset => preset.id === value);
}

export function normalizePreset(value) {
  return isValidPreset(value) ? value : "flat";
}

export function getPresetLabel(value) {
  const id = normalizePreset(value);

  return EQ_PRESETS.find(preset => preset.id === id).label;
}

export function createEqualizerController(nativeModule) {
  let tail = Promise.resolve();
  let pending = 0;
  let appliedPreset = null;

  function isSupported() {
    return typeof nativeModule?.setEqPreset === "function";
  }

  function applyPreset(preset) {
    if (!isValidPreset(preset)) {
      return Promise.reject(
        new Error(`Unknown equalizer preset: ${preset}`),
      );
    }

    if (!isSupported()) {
      return Promise.reject(
        new Error("Native equalizer is unavailable"),
      );
    }

    pending += 1;

    const operation = tail.then(async () => {
      try {
        const result = await nativeModule.setEqPreset(preset);

        if (result === false || result?.success === false) {
          throw new Error("Native equalizer rejected preset");
        }

        appliedPreset = preset;

        return preset;
      } catch (error) {
        // Native state may have changed before the failure.
        appliedPreset = null;
        throw error;
      } finally {
        pending -= 1;
      }
    });

    tail = operation.catch(() => undefined);

    return operation;
  }

  return {
    isSupported,
    applyPreset,
    isBusy: () => pending > 0,
    getAppliedPreset: () => appliedPreset,
    waitForIdle: () => tail,
  };
}