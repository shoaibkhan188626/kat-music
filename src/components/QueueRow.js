import React, {useRef} from "react";
import {Animated, PanResponder, StyleSheet, Text, Vibration, View} from "react-native";
import TrackRow from "./TrackRow";

// Queue row: identical home TrackRow look, hold-and-drag to reorder,
// swipe left to remove (undo handled by parent). No arrow/X buttons.
const QueueRow = React.memo(({
  track, index, list, t, isCurrent, isFav, compact,
  onSkip, onRemove, onReorder, onDragState,
}) => {
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;
  const mode = useRef(null); // 'drag' | 'swipe'
  const heightRef = useRef(compact ? 63 : 75);
  const widthRef = useRef(400);
  const holdTimer = useRef(null);
  const startY = useRef(0);
  const lastY = useRef(0);
  const propsRef = useRef({});
  propsRef.current = {track, index, list, isCurrent, onRemove, onReorder, onDragState};

  const reset = () => {
    Animated.spring(tx, {toValue: 0, useNativeDriver: true, speed: 24, bounciness: 4}).start();
    Animated.spring(ty, {toValue: 0, useNativeDriver: true, speed: 24, bounciness: 4}).start();
  };

  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponderCapture: (e) => {
      if (propsRef.current.isCurrent) return false;
      // Drag handle (right edge) claims touch so list cannot scroll away.
      return e.nativeEvent.pageX > widthRef.current - 70;
    },
    onPanResponderGrant: () => {
      if (mode.current) return;
      mode.current = "pending";
      holdTimer.current = setTimeout(() => {
        if (mode.current === "pending") {
          mode.current = "drag";
          Vibration.vibrate(20);
          propsRef.current.onDragState(true);
        }
      }, 220);
    },
    onMoveShouldSetPanResponderCapture: (_, g) => {
      if (propsRef.current.isCurrent) return false;
      if (mode.current === "drag") return Math.abs(g.dy) > 2;
      if (Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4 && g.dx < 0) {
        mode.current = "swipe";
        return true;
      }
      return false;
    },
    onPanResponderMove: (_, g) => {
      if (mode.current === "drag") ty.setValue(g.dy);
      else if (mode.current === "swipe") tx.setValue(Math.max(-160, g.dx));
    },
    onPanResponderRelease: (_, g) => {
      clearTimeout(holdTimer.current);
      const p = propsRef.current;
      if (mode.current === "pending") { mode.current = null; return; }
      if (mode.current === "drag") {
        const steps = Math.round(g.dy / heightRef.current);
        const to = Math.max(0, Math.min(p.list.length - 1, p.index + steps));
        mode.current = null;
        p.onDragState(false);
        reset();
        if (to !== p.index) p.onReorder(p.track, to);
      } else if (mode.current === "swipe") {
        mode.current = null;
        if (g.dx < -90) {
          Animated.timing(tx, {toValue: -420, duration: 160, useNativeDriver: true}).start(() => p.onRemove(p.track));
        } else reset();
      }
    },
    onPanResponderTerminate: () => {
      clearTimeout(holdTimer.current);
      if (mode.current === "drag") propsRef.current.onDragState(false);
      mode.current = null;
      reset();
    },
  })).current;

  return (
    <View
      onLayout={(e) => { heightRef.current = e.nativeEvent.layout.height + 3; widthRef.current = e.nativeEvent.layout.width; }}
      style={styles.wrap}
      {...pan.panHandlers}
      onTouchStart={(e) => {
        if (!isCurrent && e.nativeEvent.pageX > widthRef.current - 70) {
          startY.current = e.nativeEvent.pageY;
          lastY.current = e.nativeEvent.pageY;
          mode.current = "pending";
          onDragState(true);
          clearTimeout(holdTimer.current);
          holdTimer.current = setTimeout(() => {
            if (mode.current === "pending") { mode.current = "drag"; Vibration.vibrate(20); }
          }, 220);
        }
      }}
      onTouchMove={(e) => {
        lastY.current = e.nativeEvent.pageY;
        if (mode.current === "drag") ty.setValue(lastY.current - startY.current);
      }}
      onTouchEnd={() => {
        clearTimeout(holdTimer.current);
        if (mode.current === "pending") { mode.current = null; onDragState(false); }
        if (mode.current === "drag") {
          const dy = lastY.current - startY.current;
          const steps = Math.round(dy / heightRef.current);
          const to = Math.max(0, Math.min(list.length - 1, index + steps));
          mode.current = null;
          onDragState(false);
          reset();
          if (to !== index) onReorder(track, to);
        }
      }}
    >
      <View style={styles.removeBg}>
        <Text style={styles.removeText}>Remove</Text>
      </View>
      <Animated.View style={{transform: [{translateX: tx}, {translateY: ty}], backgroundColor: "#0B0B0D", borderRadius: 12}}>
        <TrackRow
          track={track}
          index={index}
          list={list}
          t={t}
          isCurrent={isCurrent}
          isFav={isFav}
          compact={compact}
          variant="queue"
          onPress={() => onSkip(track, index)}
          onMenu={() => { if (!isCurrent) onRemove(track); }}
          onLongPress={() => {
            if (isCurrent) return;
            mode.current = "drag";
            Vibration.vibrate(20);
            onDragState(true);
          }}
        />
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {position: "relative"},
  removeBg: {
    position: "absolute", right: 8, top: 3, bottom: 6, width: 110,
    borderRadius: 12, backgroundColor: "#B00020",
    alignItems: "flex-end", justifyContent: "center", paddingRight: 16,
  },
  removeText: {color: "#FFFFFF", fontWeight: "700", fontSize: 13},
});

export default QueueRow;
