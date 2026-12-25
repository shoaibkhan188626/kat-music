import {
  createListeningSession,
  sampleListening,
} from "../features/insights/listeningAnalytics";

export function createBackgroundListening({
  player,
  playingState,
  onSample,
  now = Date.now,
  onError = () => {},
}) {
  let session = createListeningSession();
  let generation = 0;
  let pending = false;
  let enabled = true;

  function reset() {
    generation += 1;
    session = createListeningSession();
  }

  async function tick() {
    if (!enabled || pending) return false;

    pending = true;

    const expected = generation;

    try {
      const track = await player.getActiveTrack();

      if (track?.id == null) {
        reset();
        return false;
      }

      const state = await player.getPlaybackState();
      const progress = await player.getProgress();
      const rate = await player.getRate();
      const confirmed = await player.getActiveTrack();

      if (
        !enabled ||
        expected !== generation ||
        confirmed?.id == null ||
        String(track.id) !== String(confirmed.id)
      ) {
        return false;
      }

      const result = sampleListening(session, {
        id: String(track.id),
        position: Number(progress.position),
        duration: Number(progress.duration),
        playing: state.state === playingState,
        rate,
        now: now(),
      });

      session = result.session;

      if (
        result.elapsedSeconds > 0 ||
        result.qualified
      ) {
        onSample(result);
      }

      return true;
    } catch (error) {
      reset();
      onError(error);
      return false;
    } finally {
      pending = false;
    }
  }

  return {
    tick,
    reset,

    stop() {
      enabled = false;
      reset();
    },

    start() {
      enabled = true;
      reset();
    },

    isPending() {
      return pending;
    },

    getSession() {
      return { ...session };
    },
  };
}
