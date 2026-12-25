import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet } from "react-native";
import { useProgress } from "react-native-track-player";
import { CORAL } from "../theme/tokens";

// Isolated mini-player progress line (Animated, no layout per tick).
const MiniProgress = React.memo(({ durationFallback }) => {
  const progress = useProgress(500);
  const anim = useRef(new Animated.Value(0)).current;
  const dur = progress.duration || durationFallback || 0;
  useEffect(() => {
    anim.setValue(dur ? Math.min(1, progress.position / dur) : 0);
  }, [progress.position, dur, anim]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.miniProgress,
        {
          width: "100%",
          transformOrigin: "left center",
          transform: [{ scaleX: anim }],
        },
      ]}
    />
  );
});

const styles = StyleSheet.create({
  miniProgress: {
    position: "absolute",
    bottom: 0,
    left: 0,
    height: 3,
    backgroundColor: CORAL,
  },
});

export default MiniProgress;
