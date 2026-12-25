import TrackPlayer, {Event, RepeatMode, State} from 'react-native-track-player';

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
  } catch (e) {}
}

let lastRestartAt = 0;

export async function PlaybackService() {
  TrackPlayer.addEventListener(Event.RemotePlay, () => TrackPlayer.play());
  TrackPlayer.addEventListener(Event.RemotePause, () => TrackPlayer.pause());
  // Headphones / notification / lock screen: the headset button mapping
  // (double-tap = next, triple-tap = previous) arrives here as
  // RemoteNext/RemotePrevious. Previous uses the same rule as the in-app
  // button: >10s played -> restart current song (first triple-tap);
  // under 10s -> previous song (second triple-tap, or single press early).
  TrackPlayer.addEventListener(Event.RemoteNext, () => skipBy(1));
  TrackPlayer.addEventListener(Event.RemotePrevious, async () => {
    if (Date.now() - lastRestartAt < 3000) { lastRestartAt = 0; skipBy(-1); return; }
    try {
      const prog = await TrackPlayer.getProgress().catch(() => null);
      if (prog && prog.position > 10) {
        lastRestartAt = Date.now();
        await TrackPlayer.seekTo(0);
        return;
      }
    } catch (e) {}
    skipBy(-1);
  });
  TrackPlayer.addEventListener(Event.RemoteStop, () => TrackPlayer.stop());
  TrackPlayer.addEventListener(Event.RemoteSeek, e => TrackPlayer.seekTo(e.position));
  TrackPlayer.addEventListener(Event.RemoteJumpForward, e =>
    TrackPlayer.seekBy(e.interval || 15),
  );
  TrackPlayer.addEventListener(Event.RemoteJumpBackward, e =>
    TrackPlayer.seekBy(-(e.interval || 15)),
  );
  TrackPlayer.addEventListener(Event.RemoteDuck, async e => {
    if (e.paused) {
      await TrackPlayer.pause();
    } else if (e.permanent) {
      await TrackPlayer.stop();
    }
  });
}
