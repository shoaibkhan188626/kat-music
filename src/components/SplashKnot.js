import React, {useEffect, useMemo, useRef, useState} from "react";
import {Animated, Easing, StyleSheet, Text, View} from "react-native";
import Svg, {Path} from "react-native-svg";
import useReducedMotion from "../hooks/useReducedMotion";

// Cold-start splash (~2s): a trefoil ribbon knot draws itself on true
// black, accent ribbons, then fades to home. Original parametric curve
// (Photon Knot inspired only); lightweight SVG, no WebGL. Reduced motion
// shows the finished knot statically.
const AnimatedPath = Animated.createAnimatedComponent(Path);

const trefoil = (scale, cx, cy, steps = 180) => {
  let d = "";
  let length = 0;
  let prev = null;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = cx + (Math.sin(t) + 2 * Math.sin(2 * t)) * scale;
    const y = cy + (Math.cos(t) - 2 * Math.cos(2 * t)) * scale;
    if (prev) length += Math.hypot(x - prev[0], y - prev[1]);
    prev = [x, y];
    d += `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return {d: d + "Z", length};
};

const RIBBONS = [
  {scale: 34, color: "#E63A1E", width: 6, from: 0, to: 0.82},
  {scale: 37.5, color: "#EAB308", width: 4.5, from: 0.08, to: 0.92},
  {scale: 31, color: "#10B981", width: 4.5, from: 0.16, to: 1},
];

const SplashKnot = () => {
  const reducedMotion = useReducedMotion();
  const [gone, setGone] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const titleFade = useRef(new Animated.Value(0)).current;
  const paths = useMemo(
    () => RIBBONS.map(r => ({...r, ...trefoil(r.scale, 130, 130)})),
    [],
  );

  useEffect(() => {
    let anim;
    if (reducedMotion) {
      progress.setValue(1);
      titleFade.setValue(1);
      anim = Animated.sequence([
        Animated.delay(900),
        Animated.timing(fade, {
          toValue: 0, duration: 300, useNativeDriver: true,
        }),
      ]);
    } else {
      anim = Animated.sequence([
        Animated.parallel([
          Animated.timing(progress, {
            toValue: 1, duration: 1400,
            easing: Easing.inOut(Easing.cubic), useNativeDriver: false,
          }),
          Animated.timing(titleFade, {
            toValue: 1, duration: 900, delay: 500, useNativeDriver: true,
          }),
        ]),
        Animated.delay(250),
        Animated.timing(fade, {
          toValue: 0, duration: 350, useNativeDriver: true,
        }),
      ]);
    }
    anim.start(({finished}) => { if (finished) setGone(true); });
    return () => anim.stop();
  }, [reducedMotion, progress, fade, titleFade]);

  if (gone) return null;
  return (
    <Animated.View style={[styles.wrap, {opacity: fade}]}>
      <Svg width={260} height={260} viewBox="0 0 260 260">
        {paths.map((p, i) => (
          <AnimatedPath
            key={i}
            d={p.d}
            fill="none"
            stroke={p.color}
            strokeWidth={p.width}
            strokeLinecap="round"
            strokeDasharray={`${p.length} ${p.length}`}
            strokeDashoffset={progress.interpolate({
              inputRange: [p.from, p.to],
              outputRange: [p.length, 0],
              extrapolate: "clamp",
            })}
          />
        ))}
      </Svg>
      <Animated.Text style={[styles.title, {opacity: titleFade}]}>
        AURELIA
      </Animated.Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 100,
    elevation: 100,
  },
  title: {
    color: "#FFFFFF", fontSize: 16, fontWeight: "600",
    letterSpacing: 8, marginTop: 18,
  },
});

export default SplashKnot;
