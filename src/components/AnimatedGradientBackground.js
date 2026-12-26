import React, {useEffect, useRef, useState} from "react";
import {Animated, AppState, StyleSheet, View} from "react-native";
import useReducedMotion from "../hooks/useReducedMotion";

// Chroma Halo now-playing background (inspired only): multicolour
// smoke/ink fields from the artwork palette wander continuously behind
// the player. Lightweight Animated views, no WebGL/canvas. Palette
// cross-fades on track change; wandering pauses when the app is
// backgrounded or reduced motion is on. Toggle: Settings > Chroma halo.
const AnimatedGradientBackground = React.memo(({palette, enabled}) => {
  const reducedMotion = useReducedMotion();
  const fade = useRef(new Animated.Value(1)).current;
  const driftA = useRef(new Animated.Value(0)).current;
  const driftB = useRef(new Animated.Value(0)).current;
  const prevRef = useRef(palette);
  const [shown, setShown] = useState(palette);
  const [incoming, setIncoming] = useState(null);
  const [active, setActive] = useState(AppState.currentState === "active");

  useEffect(() => {
    const sub = AppState.addEventListener("change", state =>
      setActive(state === "active"),
    );
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!palette || palette === prevRef.current) return undefined;
    prevRef.current = palette;
    if (reducedMotion) { setShown(palette); setIncoming(null); return undefined; }
    setIncoming(palette);
    fade.setValue(0);
    const anim = Animated.timing(fade, {
      toValue: 1, duration: 900, useNativeDriver: true,
    });
    anim.start(({finished}) => {
      if (finished) { setShown(palette); setIncoming(null); }
    });
    return () => anim.stop();
  }, [palette, reducedMotion, fade]);

  useEffect(() => {
    if (!enabled || reducedMotion || !active) return undefined;
    const loopA = Animated.loop(
      Animated.sequence([
        Animated.timing(driftA, {toValue: 1, duration: 16000, useNativeDriver: true}),
        Animated.timing(driftA, {toValue: 0, duration: 16000, useNativeDriver: true}),
      ]),
    );
    const loopB = Animated.loop(
      Animated.sequence([
        Animated.timing(driftB, {toValue: 1, duration: 23000, useNativeDriver: true}),
        Animated.timing(driftB, {toValue: 0, duration: 23000, useNativeDriver: true}),
      ]),
    );
    loopA.start();
    loopB.start();
    return () => { loopA.stop(); loopB.stop(); };
  }, [enabled, reducedMotion, active, driftA, driftB]);

  if (!enabled || !shown) return null;

  const wander = (v, x0, x1, y0, y1, s0, s1) => ({
    transform: [
      {translateX: v.interpolate({inputRange: [0, 1], outputRange: [x0, x1]})},
      {translateY: v.interpolate({inputRange: [0, 1], outputRange: [y0, y1]})},
      {scale: v.interpolate({inputRange: [0, 1], outputRange: [s0, s1]})},
    ],
  });

  const layer = (p, opacity) => (
    <Animated.View style={[StyleSheet.absoluteFill, {opacity}]}>
      <Animated.View style={[styles.blob, styles.blobTop,
        {backgroundColor: p.top}, wander(driftA, -50, 70, -30, 50, 1, 1.25)]} />
      <Animated.View style={[styles.blob, styles.blobMid,
        {backgroundColor: p.mid}, wander(driftB, 60, -60, 30, -50, 1.15, 0.95)]} />
      <Animated.View style={[styles.blob, styles.blobBottom,
        {backgroundColor: p.bottom}, wander(driftA, 40, -50, 20, -40, 1.2, 1)]} />
      <Animated.View style={[styles.blob, styles.blobHalo,
        {backgroundColor: p.mid}, wander(driftB, -30, 50, -60, 40, 0.9, 1.3)]} />
      <View style={styles.shade} />
    </Animated.View>
  );

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {layer(shown, 1)}
      {incoming ? layer(incoming, fade) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  blob: {position: "absolute", borderRadius: 999, opacity: 0.75},
  blobTop: {width: 400, height: 400, left: -130, top: -150},
  blobMid: {width: 360, height: 360, right: -150, top: 190},
  blobBottom: {width: 420, height: 420, left: -100, bottom: -210},
  blobHalo: {width: 300, height: 300, left: 40, top: 90, opacity: 0.4},
  blobAccent: {width: 340, height: 340, right: -80, bottom: 120, opacity: 0.5},
  shade: {...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.42)"},
});

export default AnimatedGradientBackground;
