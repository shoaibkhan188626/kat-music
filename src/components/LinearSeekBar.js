import React, { useRef } from "react";
import { View, Text, StyleSheet } from "react-native";
import useReducedMotion from "../hooks/useReducedMotion";
import { fmt } from "../utils/formatters";

const clamp = value => Math.max(0, Math.min(1, value));

export default function LinearSeekBar({
  ratio = 0,
  duration = 0,
  accent = "#D8B978",
  onSeek,
}) {
  const reducedMotion = useReducedMotion();
  const [scrubbing, setScrubbing] = React.useState(false);
  const widthRef = useRef(1);
  const ratioRef = useRef(0);
  const safeRatio = clamp(Number(ratio) || 0);
  const enabled = duration > 0;

  const update = (event, phase) => {
    const x = event.nativeEvent.locationX;
    if (!Number.isFinite(x)) return;

    const next = clamp(x / widthRef.current);
    ratioRef.current = next;
    onSeek?.(next, phase);
  };

  return (
    <View style={styles.container}>
      <View
        style={styles.touchArea}
        onLayout={event => {
          widthRef.current = Math.max(
            1,
            event.nativeEvent.layout.width,
          );
        }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Playback position"
        accessibilityState={{ disabled: !enabled }}
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.round(safeRatio * 100),
          text: fmt(safeRatio * duration),
        }}
        accessibilityActions={[
          { name: "increment" },
          { name: "decrement" },
        ]}
        onAccessibilityAction={event => {
          if (!enabled) return;
          const step = 10 / duration;
          const action = event.nativeEvent.actionName;
          if (action === "increment") {
            onSeek?.(clamp(safeRatio + step), "end");
          } else if (action === "decrement") {
            onSeek?.(clamp(safeRatio - step), "end");
          }
        }}
        onStartShouldSetResponder={() => enabled}
        onResponderGrant={event => { setScrubbing(true); update(event, "move"); }}
        onResponderMove={event => update(event, "move")}
        onResponderRelease={() => {
          setScrubbing(false);
          onSeek?.(ratioRef.current, "end");
        }}
        onResponderTerminate={() => {
          setScrubbing(false);
          onSeek?.(null, "cancel");
        }}
        onResponderTerminationRequest={() => false}
      >
        <View pointerEvents="none" style={styles.rail}>
          <View
            style={[
              styles.fill,
              {
                width: `${safeRatio * 100}%`,
                backgroundColor: accent,
              },
            ]}
          />
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              left: `${safeRatio * 100}%`,
              backgroundColor: accent,
              transform: [{scale: scrubbing && !reducedMotion ? 1.7 : 1}],
            },
          ]}
        />
      </View>

      <View style={styles.times}>
        <Text style={styles.time}>
          {fmt(safeRatio * duration)}
        </Text>
        <Text style={styles.time}>
          -{fmt(Math.max(0, duration * (1 - safeRatio)))}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: "stretch",
    marginTop: 8,
    paddingHorizontal: 12,
  },
  touchArea: {
    height: 48,
    justifyContent: "center",
  },
  rail: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "#343437",
    overflow: "hidden",
  },
  fill: {
    height: 4,
    borderRadius: 2,
  },
  thumb: {
    position: "absolute",
    width: 12,
    height: 12,
    borderRadius: 6,
    marginLeft: -6,
    top: 18,
  },
  times: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: -8,
  },
  time: {
    color: "#B8B8B8",
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
});