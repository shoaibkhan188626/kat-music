import TrackPlayer from "react-native-track-player";
import {setupPlayer} from "./playerSetup";
import {runPlaybackOperation} from "./playbackCoordinator";
import {toPlayerTrack} from "../features/playback/queueUtils";
import {directAudio} from "../features/online/nativeSource";

export async function streamTrack(track, streamUrl) {
  if (!track?.id || !track?.title) {
    throw new Error("Invalid track");
  }

  const url = directAudio(streamUrl);

  if (!url) {
    throw new Error("Invalid audio stream");
  }

  return runPlaybackOperation("nativeStream", async () => {
    await setupPlayer();

    const item = toPlayerTrack({
      ...track,
      url,
      entryId: undefined,
      source: "direct",
    });

    const position = (await TrackPlayer.getQueue()).length;

    await TrackPlayer.add(item);
    await TrackPlayer.skip(position);
    await TrackPlayer.play();

    return item;
  });
}

export function pauseStream() {
  return runPlaybackOperation("pause", () => TrackPlayer.pause());
}

export function resumeStream() {
  return runPlaybackOperation("resume", () => TrackPlayer.play());
}

export function seekStream(seconds) {
  if (!Number.isFinite(seconds)) {
    return Promise.reject(new Error("Invalid seek position"));
  }

  return runPlaybackOperation("seek", () =>
    TrackPlayer.seekTo(Math.max(0, seconds))
  );
}
