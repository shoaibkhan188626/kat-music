import React from "react";
import { View, StyleSheet } from "react-native";
import { useProgress } from "react-native-track-player";
import { CORAL } from "../theme/tokens";
import {
  progressAccessibilityValue,
} from "../utils/accessibility";

// Isolated progress rendering, independent of the parent player.
const MiniProgress = React.memo(({
  durationFallback,
  accentColor = CORAL,
}) => {
  const progress = useProgress(500);
  const duration = progress.duration || durationFallback || 0;

  const ratio =
    Number.isFinite(duration) &&
    duration > 0 &&
    Number.isFinite(progress.position)
      ? Math.max(0, Math.min(1, progress.position / duration))
      : 0;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Playback progress"
      accessibilityValue={
        progressAccessibilityValue(
          progress.position,
          duration,
        )
      }
      pointerEvents="none"
      style={styles.track}
    >
      <View
        style={[
          styles.miniProgress,
          {
            width: `${ratio * 100}%`,
            backgroundColor: accentColor,
          },
        ]}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  track: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: "rgba(128,128,128,0.15)",
  },
  miniProgress: {
    height: 3,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
});

export default MiniProgress;
