import React, {useEffect, useRef} from "react";
import {Animated, StyleSheet, View} from "react-native";
import useReducedMotion from "../hooks/useReducedMotion";

// Blurred artwork gradient: palette colours cross-fade on track change,
// large soft colour fields drift slowly. One transition animation per
// track, one looping drift; no per-event timing restarts.
const AnimatedGradientBackground = React.memo(({palette, enabled}) => {
  const reducedMotion = useReducedMotion();
  const fade = useRef(new Animated.Value(1)).current;
  const drift = useRef(new Animated.Value(0)).current;
  const prevRef = useRef(palette);
  const [shown, setShown] = React.useState(palette);
  const [incoming, setIncoming] = React.useState(null);

  useEffect(() => {
    if (!palette || palette === prevRef.current) return;
    prevRef.current = palette;
    if (reducedMotion) { setShown(palette); setIncoming(null); return; }
    setIncoming(palette);
    fade.setValue(0);
    const anim = Animated.timing(fade, {toValue: 1, duration: 900, useNativeDriver: true});
    anim.start(({finished}) => {
      if (finished) { setShown(palette); setIncoming(null); }
    });
    return () => anim.stop();
  }, [palette, reducedMotion, fade]);

  useEffect(() => {
    if (!enabled || reducedMotion) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {toValue: 1, duration: 14000, useNativeDriver: true}),
        Animated.timing(drift, {toValue: 0, duration: 14000, useNativeDriver: true}),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [enabled, reducedMotion, drift]);

  if (!enabled || !shown) return null;
  const layer = (p, opacity) => (
    <Animated.View style={[StyleSheet.absoluteFill, {opacity}]}>
      <Animated.View style={[styles.blob, styles.blobTop, {
        backgroundColor: p.top,
        transform: [
          {translateX: drift.interpolate({inputRange: [0, 1], outputRange: [-40, 50]})},
          {translateY: drift.interpolate({inputRange: [0, 1], outputRange: [0, 36]})},
          {scale: drift.interpolate({inputRange: [0, 1], outputRange: [1, 1.18]})},
        ],
      }]} />
      <Animated.View style={[styles.blob, styles.blobMid, {
        backgroundColor: p.mid,
        transform: [
          {translateX: drift.interpolate({inputRange: [0, 1], outputRange: [46, -38]})},
          {translateY: drift.interpolate({inputRange: [0, 1], outputRange: [20, -24]})},
        ],
      }]} />
      <Animated.View style={[styles.blob, styles.blobBottom, {
        backgroundColor: p.bottom,
        transform: [
          {translateX: drift.interpolate({inputRange: [0, 1], outputRange: [-24, 34]})},
          {scale: drift.interpolate({inputRange: [0, 1], outputRange: [1.12, 1]})},
        ],
      }]} />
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
  blob: {position: "absolute", borderRadius: 999, opacity: 0.88},
  blobTop: {width: 520, height: 520, left: -160, top: -190},
  blobMid: {width: 460, height: 460, right: -190, top: 190},
  blobBottom: {width: 540, height: 540, left: -120, bottom: -260},
  shade: {...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.34)"},
});

export default AnimatedGradientBackground;
