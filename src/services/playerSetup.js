import TrackPlayer, { AppKilledPlaybackBehavior, Capability } from "react-native-track-player";

let playerReady = false;
let nativeReady = false;
let setupPromise = null;

async function initializePlayer() {
  if (!nativeReady) {
    try {
      await TrackPlayer.setupPlayer({
        autoHandleInterruptions: true,
      });
    } catch (error) {
      const code = String(error?.code || "");

      if (code !== "player_already_initialized") {
        throw error;
      }
    }

    nativeReady = true;
  }

  await TrackPlayer.updateOptions({
    android: {
      appKilledPlaybackBehavior: AppKilledPlaybackBehavior.ContinuePlayback,
    },
    capabilities: [
      Capability.Play,
      Capability.Pause,
      Capability.SkipToNext,
      Capability.SkipToPrevious,
      Capability.SeekTo,
      Capability.Stop,
      Capability.JumpForward,
      Capability.JumpBackward,
    ],
    compactCapabilities: [
      Capability.Play,
      Capability.Pause,
      Capability.SkipToNext,
    ],
    // Native progress events drive background analytics.
    progressUpdateEventInterval: 1,
    forwardJumpInterval: 15,
    backwardJumpInterval: 15,
    notificationCapabilities: [
      Capability.Play,
      Capability.Pause,
      Capability.SkipToNext,
      Capability.SkipToPrevious,
      Capability.SeekTo,
    ],
  });
  playerReady = true;
}

function setupPlayer() {
  if (playerReady) {
    return Promise.resolve();
  }

  if (setupPromise) {
    return setupPromise;
  }

  setupPromise = Promise.resolve()
    .then(initializePlayer)
    .catch(error => {
      playerReady = false;

      console.warn(
        "[Aurelia] Player initialization failed",
        error,
      );

      throw error;
    })
    .finally(() => {
      setupPromise = null;
    });

  return setupPromise;
}

export { setupPlayer };
