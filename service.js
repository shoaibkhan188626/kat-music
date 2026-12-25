import TrackPlayer, {Event, RepeatMode, State} from 'react-native-track-player';
import {runPlaybackOperation} from './src/services/playbackCoordinator';
import {startPlaybackListening} from './src/services/playbackListeningService';

function remoteOperation(name, operation) {
  return runPlaybackOperation(
    `remote:${name}`,
    operation,
  ).catch(error => {
    console.warn(`[Aurelia] Remote ${name} failed`, error);
  });
}

// Explicit index-based skipping, same as the in-app buttons:
// skipToPrevious() restarts the current song after a few seconds of
// playback instead of changing to the previous song.
async function skipBy(dir) {
  try {
    const [idx, q, st] = await Promise.all([
      TrackPlayer.getActiveTrackIndex().catch(() => null),
      TrackPlayer.getQueue().catch(() => []),
      TrackPlayer.getPlaybackState().catch(() => null),
    ]);
    if (idx === null || idx === undefined || !q.length) { return; }
    const repeat = await TrackPlayer.getRepeatMode().catch(() => RepeatMode.Off);
    let target = idx + dir;
    if (target >= q.length) { target = repeat === RepeatMode.Queue ? 0 : idx; }
    if (target < 0) { target = repeat === RepeatMode.Queue ? q.length - 1 : 0; }
    if (target === idx && dir < 0) { await TrackPlayer.seekTo(0); return; }
    if (target === idx) { return; }
    const wasPlaying = st && (st.state === State.Playing || st.state === State.Buffering);
    await TrackPlayer.skip(target);
    if (wasPlaying) { await TrackPlayer.play().catch(() => {}); }
  } catch (error) { throw error; }
}

let lastRestartAt = 0;
let lastRestartTrackId = null;
let serviceRegistered = false;

export async function PlaybackService() {
  if (serviceRegistered) return;

  startPlaybackListening();

  serviceRegistered = true;

  TrackPlayer.addEventListener(
    Event.PlaybackActiveTrackChanged,
    () => {
      lastRestartAt = 0;
      lastRestartTrackId = null;
    },
  );
  TrackPlayer.addEventListener(Event.RemotePlay, () => remoteOperation("play", () => TrackPlayer.play()));
  TrackPlayer.addEventListener(Event.RemotePause, () => remoteOperation("pause", () => TrackPlayer.pause()));
  // Headphones / notification / lock screen: the headset button mapping
  // (double-tap = next, triple-tap = previous) arrives here as
  // RemoteNext/RemotePrevious. Previous uses the same rule as the in-app
  // button: >10s played -> restart current song (first triple-tap);
  // under 10s -> previous song (second triple-tap, or single press early).
  TrackPlayer.addEventListener(Event.RemoteNext, () => remoteOperation("next", () => skipBy(1)));
  TrackPlayer.addEventListener(Event.RemotePrevious, () =>
    remoteOperation("previous", async () => {
      const active = await TrackPlayer.getActiveTrack();

      if (active?.id == null) return;

      const id = String(active.id);

      if (
        lastRestartTrackId === id &&
        Date.now() - lastRestartAt < 3000
      ) {
        lastRestartAt = 0;
        lastRestartTrackId = null;
        await skipBy(-1);
        return;
      }

      const progress = await TrackPlayer.getProgress();

      if (progress.position > 10) {
        await TrackPlayer.seekTo(0);
        lastRestartAt = Date.now();
        lastRestartTrackId = id;
        return;
      }

      await skipBy(-1);
    }),
  );
  TrackPlayer.addEventListener(Event.RemoteStop, () => remoteOperation("stop", () => TrackPlayer.stop()));
  TrackPlayer.addEventListener(
    Event.RemoteSeek,
    event => remoteOperation("seek", async () => {
      if (
        !Number.isFinite(event.position) ||
        event.position < 0
      ) return;

      const progress = await TrackPlayer.getProgress();

      const duration = Number(progress.duration);

      const position =
        Number.isFinite(duration) && duration > 0
          ? Math.min(event.position, duration)
          : event.position;

      await TrackPlayer.seekTo(position);
    }),
  );
  TrackPlayer.addEventListener(Event.RemoteJumpForward, e =>
    remoteOperation("forward", () => TrackPlayer.seekBy(e.interval || 15)),
  );
  TrackPlayer.addEventListener(Event.RemoteJumpBackward, e =>
    remoteOperation("backward", () => TrackPlayer.seekBy(-(e.interval || 15))),
  );
  // Native audio focus remains the sole interruption owner.
  // Observe focus transitions without competing playback commands.
  TrackPlayer.addEventListener(Event.RemoteDuck, event => {
    console.info(
      "[Aurelia:AudioFocus]",
      JSON.stringify({
        paused: event.paused,
        permanent: event.permanent,
        timestamp: Date.now(),
      }),
    );
  });

  TrackPlayer.addEventListener(Event.PlaybackState, event => {
    console.info(
      "[Aurelia:PlaybackState]",
      JSON.stringify({
        state: event.state,
        timestamp: Date.now(),
      }),
    );
  });
}
