import {
  clampGain,
  normalizeEqualizerState,
} from "./equalizerUtils";

export function createCustomProfile(state) {
  const normalized = normalizeEqualizerState(state);

  return {
    version: 1,
    bands: normalized.bands.map(band => ({
      frequencyHz: band.frequencyHz,
      gainMb: band.gainMb,
    })),
  };
}

export function isValidCustomProfile(profile) {
  if (
    profile?.version !== 1 ||
    !Array.isArray(profile.bands) ||
    profile.bands.length === 0 ||
    profile.bands.length > 128
  ) {
    return false;
  }

  const frequencies = new Set();

  for (const band of profile.bands) {
    if (
      !band ||
      !Number.isFinite(band.frequencyHz) ||
      band.frequencyHz <= 0 ||
      !Number.isInteger(band.gainMb) ||
      Math.abs(band.gainMb) > 32767 ||
      frequencies.has(band.frequencyHz)
    ) {
      return false;
    }

    frequencies.add(band.frequencyHz);
  }

  return true;
}

export function mapProfileToDevice(profile, state) {
  if (!isValidCustomProfile(profile)) {
    throw new Error("Invalid custom equalizer profile");
  }

  const device = normalizeEqualizerState(state);

  return device.bands.map(band => {
    const nearest = profile.bands.reduce((best, candidate) => {
      const distance = Math.abs(
        Math.log(candidate.frequencyHz / band.frequencyHz),
      );

      const bestDistance = Math.abs(
        Math.log(best.frequencyHz / band.frequencyHz),
      );

      return distance < bestDistance ? candidate : best;
    });

    return {
      index: band.index,
      gainMb: clampGain(
        nearest.gainMb,
        device.minGainMb,
        device.maxGainMb,
      ),
    };
  });
}

export function createCustomEqualizer(nativeModule) {
  let tail = Promise.resolve();

  function run(operation) {
    const result = tail.then(operation);
    tail = result.catch(() => undefined);
    return result;
  }

  function supported() {
    return (
      typeof nativeModule?.getEqualizerState === "function" &&
      typeof nativeModule?.setEqBandGain === "function" &&
      typeof nativeModule?.resetEqualizer === "function"
    );
  }

  async function readNative() {
    if (!supported()) {
      throw new Error("Custom equalizer unavailable");
    }

    const state = normalizeEqualizerState(
      await nativeModule.getEqualizerState(),
    );

    if (!state.hasControl) {
      throw new Error("Native equalizer control unavailable");
    }

    return state;
  }

  return {
    supported,

    read() {
      return run(readNative);
    },

    setBand(index, gainMb) {
      return run(async () => {
        const state = await readNative();

        if (!state.bands.some(band => band.index === index)) {
          throw new Error("Unknown frequency band");
        }

        return normalizeEqualizerState(
          await nativeModule.setEqBandGain(
            index,
            clampGain(
              gainMb,
              state.minGainMb,
              state.maxGainMb,
            ),
          ),
        );
      });
    },

    applyProfile(profile) {
      return run(async () => {
        const original = await readNative();
        const gains = mapProfileToDevice(profile, original);

        try {
          for (const band of gains) {
            await nativeModule.setEqBandGain(
              band.index,
              band.gainMb,
            );
          }

          return await readNative();
        } catch (error) {
          // Best-effort recovery of previous band gains.
          try {
            for (const band of original.bands) {
              await nativeModule.setEqBandGain(
                band.index,
                band.gainMb,
              );
            }

            if (
              typeof nativeModule.setEqualizerEnabled === "function"
            ) {
              await nativeModule.setEqualizerEnabled(
                original.enabled,
              );
            }
          } catch (recoveryError) {
            console.warn(
              "[Aurelia] EQ recovery failed",
              recoveryError,
            );
          }

          throw error;
        }
      });
    },

    reset() {
      return run(async () => {
        if (!supported()) {
          throw new Error("Custom equalizer unavailable");
        }

        return normalizeEqualizerState(
          await nativeModule.resetEqualizer(),
        );
      });
    },
  };
}