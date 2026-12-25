import {
  readAudioSession,
  sameAudioSession,
} from "./audioSession";

import {
  clampGain,
  normalizeEqualizerState,
} from "./equalizerUtils";

import {
  mapProfileToDevice,
} from "./customEqualizer";

export function createSessionEqualizer(nativeModule) {
  let tail = Promise.resolve();

  function supported() {
    return [
      "getAudioSessionState",
      "getSessionEqualizerState",
      "setSessionEqPreset",
      "setSessionEqBandGain",
      "resetSessionEqualizer",
      "applySessionEqProfile",
    ].every(
      name => typeof nativeModule?.[name] === "function",
    );
  }

  function run(expected, operation) {
    const result = tail.then(async () => {
      if (!supported()) {
        throw new Error("Session equalizer unavailable");
      }

      const session = await readAudioSession(nativeModule);

      if (!session.available) {
        throw new Error("Playback session unavailable");
      }

      if (expected && !sameAudioSession(expected, session)) {
        throw new Error("Playback session changed");
      }

      const args = [
        session.sessionId,
        session.generation,
      ];

      const value = await operation(args);

      const confirmed = await readAudioSession(nativeModule);

      if (!sameAudioSession(session, confirmed)) {
        throw new Error("Playback session changed");
      }

      return value;
    });

    tail = result.catch(() => undefined);

    return result;
  }

  function validateState(raw, args) {
    if (
      raw?.sessionId !== args[0] ||
      raw?.generation !== args[1] ||
      raw?.scope !== "playback-session"
    ) {
      throw new Error("Stale equalizer state");
    }

    const state = normalizeEqualizerState(raw);

    if (!state.hasControl) {
      throw new Error("Equalizer control unavailable");
    }

    return state;
  }

  async function readState(args) {
    return validateState(
      await nativeModule.getSessionEqualizerState(...args),
      args,
    );
  }

  return {
    supported,

    read(expected) {
      return run(expected, readState);
    },

    applyPreset(preset, expected) {
      return run(expected, async args => {
        const result = await nativeModule.setSessionEqPreset(
          preset,
          ...args,
        );

        if (result !== preset) {
          throw new Error("Native preset rejected");
        }

        return preset;
      });
    },

    setBand(index, gainMb, expected) {
      return run(expected, async args => {
        const state = await readState(args);

        if (!state.bands.some(band => band.index === index)) {
          throw new Error("Unknown frequency band");
        }

        return validateState(
          await nativeModule.setSessionEqBandGain(
            index,
            clampGain(
              gainMb,
              state.minGainMb,
              state.maxGainMb,
            ),
            ...args,
          ),
          args,
        );
      });
    },

    applyProfile(profile, expected) {
      return run(expected, async args => {
        const state = await readState(args);

        const gains = mapProfileToDevice(profile, state);

        return validateState(
          await nativeModule.applySessionEqProfile(
            gains,
            ...args,
          ),
          args,
        );
      });
    },

    reset(expected) {
      return run(expected, async args => {
        return validateState(
          await nativeModule.resetSessionEqualizer(...args),
          args,
        );
      });
    },
  };
}
