import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";
import TrackPlayer, {
  useProgress,
} from "react-native-track-player";
import BauhausProgressRing from "./BauhausProgressRing";
import LinearSeekBar from "./LinearSeekBar";
import PlayerWaveform from "./PlayerWaveform";
import { BauhausArtwork } from "./ArtworkComponents";

import {
  DIAL_SIZE,
  BAUHAUS_RED,
} from "../theme/tokens";
import {
  runPlaybackOperation,
} from "../services/playbackCoordinator";

// Bauhaus watch-dial player head: circular artwork inside the reusable
// BauhausProgressRing, elapsed/total time under the dial. Owns the
// progress tick (200ms) so the rest of the player never re-renders for it;
// scrubbing previews on the ring and commits the seek on release.
const BauhausPlayerDial = React.memo(
  ({
    trackId,
    accentColor = BAUHAUS_RED,
    playing,
    waveform,
    durationFallback,
    artworkUri,
    onArtworkPress,
    onArtworkLongPress,

  }) => {
    // D06-C4: progress tick consumed in leaf components (ring/seek bar),
    // not here, so the dial does not re-render 5x/s.
    const [scrubRatio, setScrubRatio] = useState(null);
    const pendingRef = useRef(null); // {targetSec, until} after a committed seek
    const durRef = useRef(durationFallback || 0);
    const posRef=useRef(null);
    const onProgress = useCallback((position, duration) => {
      if (duration) durRef.current = duration;
      if (posRef.current !== position) {
        posRef.current = position;
      }
      const pending = pendingRef.current;
      if (
        pending &&
        pending.committed &&
        (Math.abs(position - pending.targetSec) < 1.5 ||
          Date.now() > pending.until)
      ) {
        pendingRef.current = null;
        setScrubRatio(null);
      }
    }, []);

    const seekTrackRef = useRef(trackId);
    seekTrackRef.current = trackId;

    // A new track drops any unfinished scrub.
    useEffect(() => {
      pendingRef.current = null;
      setScrubRatio(null);
    }, [trackId]);

    const onSeek = useCallback((ratio, phase) => {
      if (phase === "move") {
        pendingRef.current = null;
        setScrubRatio(ratio);
      } else if (phase === "end" && ratio !== null && ratio !== undefined) {
        const normalizedRatio = Number(ratio);

        if (!Number.isFinite(normalizedRatio)) {
          pendingRef.current = null;
          setScrubRatio(null);
          return;
        }

        const safeRatio = Math.max(
          0,
          Math.min(1, normalizedRatio),
        );

        const expectedTrackId = String(seekTrackRef.current);
        const targetSec = safeRatio * (durRef.current || 0);

        const request = {
          targetSec,
          committed: false,
          until: Infinity,
        };

        pendingRef.current = request;
        setScrubRatio(safeRatio);

        runPlaybackOperation("seek", async () => {
          if (pendingRef.current !== request) {
            return;
          }

          const activeTrack = await TrackPlayer.getActiveTrack();

          if (
            !activeTrack ||
            String(activeTrack.id) !== expectedTrackId
          ) {
            if (pendingRef.current === request) {
              pendingRef.current = null;
              setScrubRatio(null);
            }
            return;
          }

          const progress = await TrackPlayer.getProgress();
          const duration = Number(progress.duration);

          const confirmed = await TrackPlayer.getActiveTrack();

          if (
            pendingRef.current !== request ||
            String(confirmed?.id) !== expectedTrackId
          ) {
            if (pendingRef.current === request) {
              pendingRef.current = null;
              setScrubRatio(null);
            }
            return;
          }

          const position =
            Number.isFinite(duration) && duration > 0
              ? safeRatio * duration
              : targetSec;

          request.targetSec = position;

          await TrackPlayer.seekTo(position);

          if (pendingRef.current === request) {
            request.committed = true;
            request.until = Date.now() + 1800;
          }
        }).catch(error => {
          console.warn("[Aurelia] Seek failed", error);

          if (pendingRef.current === request) {
            pendingRef.current = null;
            setScrubRatio(null);
          }
        });
      } else {
        pendingRef.current = null;
        setScrubRatio(null);
      }
    }, []);

    const artSize = DIAL_SIZE - 40;
    return (
      <View style={{ alignSelf: "stretch", alignItems: "center" }}>
        <RingLeaf
          accent={accentColor}
          scrubRatio={scrubRatio}
          durationFallback={durationFallback}
          playing={playing}
          onProgress={onProgress}
        >
          <Pressable onPress={onArtworkPress} onLongPress={onArtworkLongPress}>
            <BauhausArtwork uri={artworkUri} size={artSize} />
          </Pressable>
        </RingLeaf>
        <View style={styles.timeRow}>
          <PlayerWaveform playing={playing} enabled={waveform} />
        </View>
        <SeekBarLeaf
          scrubRatio={scrubRatio}
          durationFallback={durationFallback}
          accent={accentColor}
          onSeek={onSeek}
        />
      </View>
    );
  },
);

// Leaf progress consumer for the ring (D06-C4). In c4 mode the native
// ring consumes progress itself; ratio prop keeps original SVG mode
// working unchanged for A/B/A comparison.
const RingLeaf = React.memo(({accent, scrubRatio, durationFallback, playing, onProgress, children}) => {
  const progress = useProgress(200);
  const dur = progress.duration || durationFallback || 0;
  const ratio =
    scrubRatio !== null && scrubRatio !== undefined
      ? scrubRatio
      : dur
      ? Math.min(1, progress.position / dur)
      : 0;
  return (
    <BauhausProgressRing
      size={DIAL_SIZE}
      ratio={ratio}
      accent={accent}
      ratioOverride={scrubRatio}
      durationFallback={durationFallback}
      playing={playing}
      onProgress={onProgress}
    >
      {children}
    </BauhausProgressRing>
  );
});

// Leaf progress consumer for the linear seek bar (D06-C4).
const SeekBarLeaf = React.memo(({scrubRatio, durationFallback, accent, onSeek}) => {
  const progress = useProgress(200);
  const dur = progress.duration || durationFallback || 0;
  const ratio =
    scrubRatio !== null && scrubRatio !== undefined
      ? scrubRatio
      : dur
      ? Math.min(1, progress.position / dur)
      : 0;
  return (
    <LinearSeekBar
      ratio={ratio}
      duration={dur}
      accent={accent}
      onSeek={onSeek}
    />
  );
});

const styles = StyleSheet.create({
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    alignSelf: "stretch",
    marginTop: 20,
    paddingHorizontal: 12,
  },
  timeText: {
    color: "#FFFFFF",
    fontSize: 13,
    minWidth: 38,
    fontVariant: ["tabular-nums"],
  },
});

export default BauhausPlayerDial;
