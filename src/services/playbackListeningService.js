import TrackPlayer, {
  Event,
  State,
} from "react-native-track-player";

import {
  createBackgroundListening,
} from "./backgroundListening";

import {
  analyticsStore,
} from "./analyticsStore";

let controller = null;
let timer = null;
let flushTimer = null;
let recovering = false;
let ready = false;
let failureCount = 0;
let retryAt = 0;

function reportFailure(error) {
  failureCount += 1;

  retryAt = Date.now() + Math.min(
    60000,
    1000 * Math.pow(2, Math.min(failureCount, 6)),
  );

  console.warn(
    "[Aurelia] Analytics persistence unavailable",
    error,
  );
}

async function recover() {
  if (
    recovering ||
    Date.now() < retryAt
  ) return;

  recovering = true;

  try {
    await analyticsStore.initialize();
    await analyticsStore.flush();

    ready = true;
    failureCount = 0;
    retryAt = 0;
  } catch (error) {
    ready = false;
    reportFailure(error);
  } finally {
    recovering = false;
  }
}

function flushAnalytics() {
  if (Date.now() < retryAt) return;

  analyticsStore.flush().then(() => {
    failureCount = 0;
    retryAt = 0;
  }).catch(reportFailure);
}
let subscriptions = [];

export function stopPlaybackListening() {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }

  if (flushTimer !== null) {
    clearInterval(flushTimer);
    flushTimer = null;
  }

  if (ready) {
    analyticsStore.flush().catch(reportFailure);
  }

  ready = false;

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
      if (!ready) return;

      analyticsStore.ingest(result).catch(
        reportFailure,
      );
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

          if (ready) {
            flushAnalytics();
          }
        }
      },
    ),
  );

  timer = setInterval(() => {
    if (!ready) {
      recover();
      return;
    }

    sampler.tick();
  }, 1000);

  flushTimer = setInterval(() => {
    if (ready) {
      flushAnalytics();
    }
  }, 10000);

  recover();

  return sampler;
}
