import TrackPlayer, {
  Event,
  State,
} from "react-native-track-player";

import {
  createBackgroundListening,
} from "./backgroundListening";

import {
  listeningChannel,
} from "./listeningChannel";

let controller = null;
let timer = null;
let subscriptions = [];

export function stopPlaybackListening() {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }

  for (const subscription of subscriptions) {
    subscription.remove();
  }

  subscriptions = [];

  controller?.stop();
  controller = null;
}

export function startPlaybackListening() {
  if (controller) return controller;

  const sampler = createBackgroundListening({
    player: TrackPlayer,
    playingState: State.Playing,

    onSample(result) {
      listeningChannel.publish(result);
    },

    onError(error) {
      // Player may be temporarily unavailable.
    },
  });

  controller = sampler;

  subscriptions.push(
    TrackPlayer.addEventListener(
      Event.PlaybackActiveTrackChanged,
      () => sampler.reset(),
    ),
  );

  subscriptions.push(
    TrackPlayer.addEventListener(
      Event.PlaybackState,
      event => {
        if (
          event.state === State.Stopped ||
          event.state === State.None ||
          event.state === State.Ended
        ) {
          sampler.reset();
        }
      },
    ),
  );

  timer = setInterval(() => {
    sampler.tick();
  }, 1000);

  sampler.tick();

  return sampler;
}
