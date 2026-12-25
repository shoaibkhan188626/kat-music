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

import {
  runtimeDiagnostics,
} from "./runtimeDiagnostics";

let controller = null;
let subscriptions = [];
let retryTimer = null;
let flushTimer = null;
let generation = 0;

export function stopPlaybackListening() {
  generation += 1;

  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }

  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }

  for (const subscription of subscriptions) {
    subscription.remove();
  }

  subscriptions = [];

  controller?.stop();
  controller = null;

  return analyticsStore.flush().catch(error => {
    runtimeDiagnostics.report(
      "analytics-final-checkpoint",
      error,
    );
  });
}

export function startPlaybackListening() {
  if (controller) return controller;

  const expected = ++generation;

  let ready = false;
  let recovering = false;
  let failures = 0;
  let retryAt = 0;
  let flushing = false;

  const current = () => generation === expected;

  function scheduleRecovery() {
    if (!current() || retryTimer !== null) return;

    const delay = Math.max(
      0,
      retryAt - Date.now(),
    );

    retryTimer = setTimeout(() => {
      retryTimer = null;

      if (current()) {
        recover();
      }
    }, delay);
  }

  function reportFailure(error) {
    if (!current()) return;

    failures += 1;

    retryAt = Date.now() + Math.min(
      60000,
      1000 * Math.pow(
        2,
        Math.min(failures, 6),
      ),
    );

    runtimeDiagnostics.report(
      "analytics-persistence",
      error,
    );

    scheduleRecovery();
  }

  async function recover() {
    if (!current() || recovering) return;

    if (Date.now() < retryAt) {
      scheduleRecovery();
      return;
    }

    recovering = true;

    try {
      await analyticsStore.initialize();
      await analyticsStore.flush();

      if (!current()) return;

      if (!ready) {
        sampler.reset();
      }

      ready = true;
      failures = 0;
      retryAt = 0;
    } catch (error) {
      reportFailure(error);
    } finally {
      recovering = false;
    }
  }

  async function flush() {
    if (
      !current() ||
      !ready ||
      flushing ||
      !analyticsStore.isDirty()
    ) return;

    if (Date.now() < retryAt) {
      scheduleRecovery();
      return;
    }

    flushing = true;

    try {
      await analyticsStore.flush();

      if (current()) {
        failures = 0;
        retryAt = 0;
      }
    } catch (error) {
      reportFailure(error);
    } finally {
      flushing = false;
    }
  }

  function scheduleCheckpoint() {
    if (!current() || flushTimer !== null) {
      return;
    }

    flushTimer = setTimeout(() => {
      flushTimer = null;
      flush();
    }, 10000);
  }

  const sampler = createBackgroundListening({
    player: TrackPlayer,
    playingState: State.Playing,

    onSample(result) {
      if (!current() || !ready) return;

      analyticsStore.ingest(result)
        .then(() => {
          if (
            current() &&
            analyticsStore.isDirty()
          ) {
            scheduleCheckpoint();
          }
        })
        .catch(reportFailure);
    },

    onError() {
      // Native player can be temporarily unavailable.
    },
  });

  controller = sampler;

  subscriptions.push(
    TrackPlayer.addEventListener(
      Event.PlaybackProgressUpdated,
      () => {
        if (!current()) return;

        if (!ready) {
          recover();
          return;
        }

        sampler.tick();
      },
    ),
  );

  subscriptions.push(
    TrackPlayer.addEventListener(
      Event.PlaybackActiveTrackChanged,
      () => {
        if (!current()) return;

        sampler.reset();
        flush();
      },
    ),
  );

  subscriptions.push(
    TrackPlayer.addEventListener(
      Event.PlaybackState,
      event => {
        if (!current()) return;

        if (event.state === State.Playing) {
          if (ready) {
            sampler.tick();
          } else {
            recover();
          }

          return;
        }

        if (
          event.state === State.Stopped ||
          event.state === State.None ||
          event.state === State.Ended ||
          event.state === State.Error
        ) {
          sampler.reset();
        } else if (ready) {
          sampler.tick();
        }

        flush();
      },
    ),
  );

  recover();

  return sampler;
}
