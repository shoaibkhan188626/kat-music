import React, {useEffect, useRef, useState} from "react";
import {Animated, PanResponder, StyleSheet, Text, Vibration, View} from "react-native";
import TrackRow from "./TrackRow";

// Queue row: 56dp artwork, title, artist \u2022 duration, \u2261 handle.
// Hold the handle and drag to reorder: the row lifts (scale + shadow),
// rows between source and target slot shift to open a gap. Swipe left
// removes (undo handled by parent). Tap plays and closes the sheet.
const QueueRow = React.memo(({
  track, index, list, t, isCurrent, isFav, compact, isPlaying, shift,
  onSkip, onRemove, onReorder, onDragState, onDragMove,
}) => {
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;
  const shiftY = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const [lifted, setLifted] = useState(false);
  const mode = useRef(null); // 'pending' | 'drag' | 'swipe'
  const heightRef = useRef(compact ? 63 : 75);
  const widthRef = useRef(400);
  const holdTimer = useRef(null);
  const startY = useRef(0);
  const lastY = useRef(0);
  const lastSteps = useRef(0);
  const propsRef = useRef({});
  propsRef.current = {track, index, list, onRemove};

  useEffect(() => {
    Animated.spring(shiftY, {
      toValue: shift || 0, useNativeDriver: true, speed: 26, bounciness: 2,
    }).start();
  }, [shift, shiftY]);

  const setLift = (on) => {
    setLifted(on);
    Animated.timing(lift, {
      toValue: on ? 1 : 0, duration: 140, useNativeDriver: true,
    }).start();
  };

  const reset = () => {
    Animated.spring(tx, {toValue: 0, useNativeDriver: true, speed: 24, bounciness: 4}).start();
    Animated.spring(ty, {toValue: 0, useNativeDriver: true, speed: 24, bounciness: 4}).start();
  };

  const endDrag = (commit) => {
    clearTimeout(holdTimer.current);
    const dy = lastY.current - startY.current;
    const steps = Math.round(dy / heightRef.current);
    const to = Math.max(0, Math.min(list.length - 1, index + steps));
    mode.current = null;
    lastSteps.current = 0;
    setLift(false);
    onDragState(false);
    reset();
    if (commit && to !== index) onReorder(track, to);
  };

  // Swipe-left-to-remove only; drag uses touch observation on the handle
  // zone so the list scroll can be disabled the moment the handle is held.
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => {
      if (mode.current === "drag" || mode.current === "pending") return false;
      if (Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4 && g.dx < 0) {
        mode.current = "swipe";
        return true;
      }
      return false;
    },
    onPanResponderMove: (_, g) => {
      if (mode.current === "swipe") tx.setValue(Math.max(-160, g.dx));
    },
    onPanResponderRelease: (_, g) => {
      if (mode.current !== "swipe") return;
      mode.current = null;
      if (g.dx < -90) {
        Animated.timing(tx, {toValue: -420, duration: 160, useNativeDriver: true})
          .start(() => propsRef.current.onRemove(propsRef.current.track));
      } else {
        reset();
      }
    },
    onPanResponderTerminate: () => {
      if (mode.current === "swipe") mode.current = null;
      reset();
    },
  })).current;

  return (
    <View
      onLayout={(e) => {
        heightRef.current = e.nativeEvent.layout.height + 3;
        widthRef.current = e.nativeEvent.layout.width;
      }}
      style={[styles.wrap, lifted && styles.wrapLifted]}
      {...pan.panHandlers}
      onTouchStart={(e) => {
        // Handle zone: right edge of the row (\u2261 button).
        if (e.nativeEvent.pageX > widthRef.current - 40) {
          startY.current = e.nativeEvent.pageY;
          lastY.current = e.nativeEvent.pageY;
          lastSteps.current = 0;
          mode.current = "pending";
          onDragState(true);
          clearTimeout(holdTimer.current);
          holdTimer.current = setTimeout(() => {
            if (mode.current === "pending") {
              mode.current = "drag";
              Vibration.vibrate(20);
              setLift(true);
              if (onDragMove) onDragMove(index, index);
            }
          }, 220);
        }
      }}
      onTouchMove={(e) => {
        lastY.current = e.nativeEvent.pageY;
        if (mode.current === "drag") {
          const dy = lastY.current - startY.current;
          ty.setValue(dy);
          const steps = Math.round(dy / heightRef.current);
          if (steps !== lastSteps.current) {
            lastSteps.current = steps;
            const to = Math.max(0, Math.min(list.length - 1, index + steps));
            if (onDragMove) onDragMove(index, to);
          }
        }
      }}
      onTouchEnd={() => {
        if (mode.current === "pending") {
          clearTimeout(holdTimer.current);
          mode.current = null;
          onDragState(false);
        } else if (mode.current === "drag") {
          endDrag(true);
        }
      }}
      onTouchCancel={() => {
        if (mode.current === "pending" || mode.current === "drag") {
          endDrag(false);
        }
      }}
    >
      <View style={styles.removeBg}>
        <Text style={styles.removeText}>Remove</Text>
      </View>
      <Animated.View
        style={{
          transform: [
            {translateX: tx},
            {translateY: Animated.add(ty, shiftY)},
            {scale: lift.interpolate({inputRange: [0, 1], outputRange: [1, 1.03]})},
          ],
          backgroundColor: lifted ? "#1B1B1B" : "#000000",
          borderRadius: 12,
          shadowColor: "#000000",
          shadowOffset: {width: 0, height: 8},
          shadowOpacity: lifted ? 0.6 : 0,
          shadowRadius: 14,
          elevation: lifted ? 10 : 0,
        }}
      >
        <TrackRow
          track={track}
          index={index}
          list={list}
          t={t}
          isCurrent={isCurrent}
          isFav={isFav}
          compact={compact}
          isPlaying={isPlaying}
          variant="queue"
          onPress={() => onSkip(track, index)}
          onMenu={() => { if (!isCurrent) onRemove(track); }}
          onLongPress={() => {}}
        />
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {position: "relative"},
  wrapLifted: {zIndex: 10},
  removeBg: {
    position: "absolute", right: 8, top: 3, bottom: 6, width: 110,
    borderRadius: 12, backgroundColor: "#B00020",
    alignItems: "flex-end", justifyContent: "center", paddingRight: 16,
  },
  removeText: {color: "#FFFFFF", fontWeight: "700", fontSize: 14},
});

export default QueueRow;
