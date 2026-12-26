import React, {useEffect, useRef} from "react";

import {
  Animated,
  Pressable,
  Text,
  View,
  StyleSheet,
} from "react-native";

import Icon from "../icons";

import {
  ArtworkImage,
} from "./ArtworkComponents";

import {
  fmt,
} from "../utils/formatters";

import {
  MIN_TOUCH_TARGET,
  trackAccessibilityLabel,
} from "../utils/accessibility";

// Animated equaliser bars overlaid on the current queue row artwork.
const EqBars = ({playing}) => {
  const bars = useRef([0, 1, 2].map(() => new Animated.Value(0.3))).current;
  useEffect(() => {
    if (!playing) {
      bars.forEach((b) => b.setValue(0.3));
      return undefined;
    }
    const loops = bars.map((b, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(b, {
            toValue: 1, duration: 320 + i * 140, useNativeDriver: true,
          }),
          Animated.timing(b, {
            toValue: 0.25, duration: 320 + i * 140, useNativeDriver: true,
          }),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [playing, bars]);
  return (
    <View style={styles.eqWrap} pointerEvents="none">
      {bars.map((b, i) => (
        <Animated.View
          key={i}
          style={[styles.eqBar, {transform: [{scaleY: b}]}]}
        />
      ))}
    </View>
  );
};

const TrackRow = React.memo(({
  track,
  index,
  list,
  isCurrent,
  isFav,
  compact,
  t,
  rightLabel,
  onPress,
  onMenu,
  isPlaying,
  onLongPress,
  variant,
}) => (
  <View style={[
    styles.row,
    {
      backgroundColor: isCurrent
        ? t.accentSoft
        : "transparent",
      minHeight: compact ? 60 : 72,
    },
  ]}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        trackAccessibilityLabel(track, {
          isCurrent,
          isFav,
        })
      }
      accessibilityHint="Play this track"
      onPress={() => onPress(list, track)}
      onLongPress={() => (onLongPress ? onLongPress(track, list) : onMenu(track, list))}
      delayLongPress={350}
      style={({ pressed }) => [
        styles.mainAction,
        {
          backgroundColor:
            pressed && !isCurrent
              ? t.card2
              : "transparent",
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      {variant !== "queue" && (<Text style={[
        styles.rowNum,
        {
          color: isCurrent
            ? t.primary
            : t.dim,
        },
      ]}>
        {String(index + 1).padStart(2, "0")}
      </Text>)}

      <View style={{position: "relative"}}>
        <ArtworkImage
          uri={track.artwork}
          style={variant === "queue" ? styles.thumbQueue : styles.thumb}
          iconSize={22}
          fallbackBg={t.card2}
          iconColor={t.dim}
        />
        {variant === "queue" && isCurrent && <EqBars playing={!!isPlaying} />}
      </View>

      <View style={{
        flex: 1,
        minWidth: 0,
      }}>
        <Text
          numberOfLines={1}
          style={[
            styles.rowTitle,
            {
              color: isCurrent
                ? t.primary
                : t.text,
            },
          ]}
        >
          {track.title || "Untitled track"}
        </Text>

        <Text
          numberOfLines={1}
          style={[
            styles.rowSub,
            { color: t.dim },
          ]}
        >
          {track.artist || "Unknown artist"}
          {variant === "queue"
            ? ` \u2022 ${fmt(track.duration)}`
            : track.album ? ` \u2022 ${track.album}` : ""}
        </Text>
      </View>

      {variant !== "queue" && isFav && (
        <Icon
          name="heart"
          size={16}
          color={t.primary}
        />
      )}

      {variant !== "queue" && (<Text
        numberOfLines={1}
        style={[
          styles.rowDur,
          { color: t.dim },
        ]}
      >
        {rightLabel || fmt(track.duration)}
      </Text>)}
    </Pressable>

    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        `More options for ${track.title || "this track"}`
      }
      onPress={() => onMenu(track, list)}
      style={({ pressed }) => [
        styles.menuButton,
        {
          opacity: pressed ? 0.5 : 1,
        },
      ]}
    >
      {variant === "queue" ? (
        <Text style={{color: t.dim, fontSize: 20, fontWeight: "300"}}>{"\u2261"}</Text>
      ) : (
        <Icon name="dots" size={20} color={t.dim} />
      )}
    </Pressable>
  </View>
));

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    borderRadius: 12,
    marginBottom: 3,
  },
  mainAction: {
    flex: 1,
    minWidth: 0,
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 6,
    paddingHorizontal: 2,
    borderRadius: 10,
  },
  menuButton: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
  },
  rowNum: {
    minWidth: 24,
    fontWeight: "500",
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 9,
  },
  thumbQueue: {
    width: 56,
    height: 56,
    borderRadius: 6,
  },
  eqWrap: {
    position: "absolute", left: 0, right: 0, bottom: 0, height: 22,
    flexDirection: "row", alignItems: "flex-end", justifyContent: "center",
    gap: 3, paddingBottom: 5,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderBottomLeftRadius: 6, borderBottomRightRadius: 6,
  },
  eqBar: {
    width: 3, height: 14, borderRadius: 1.5, backgroundColor: "#FFFFFF",
    transformOrigin: "bottom",
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: -0.15,
  },
  rowSub: {
    fontSize: 13,
    marginTop: 3,
  },
  rowDur: {
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
});

export default TrackRow;
