import TrackPlayer, {Event} from 'react-native-track-player';

export async function PlaybackService() {
  TrackPlayer.addEventListener(Event.RemotePlay, () => TrackPlayer.play());
  TrackPlayer.addEventListener(Event.RemotePause, () => TrackPlayer.pause());
  TrackPlayer.addEventListener(Event.RemoteNext, () => TrackPlayer.skipToNext());
  TrackPlayer.addEventListener(Event.RemotePrevious, () => TrackPlayer.skipToPrevious());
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
