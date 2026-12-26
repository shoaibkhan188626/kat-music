import React, {useEffect, useMemo, useRef, useState} from "react";
import {AccessibilityInfo, Animated, Easing, StyleSheet, Text} from "react-native";
import Svg, {Path} from "react-native-svg";

// Cold-start splash (~2.1s): continuous glowing trefoil ribbon draws
// itself on true black, accent ribbons staggered, then fades to home.
// Original parametric curve (Photon Knot inspired only). The native
// Android splash (values-v31) shows the same knot drawing immediately
// on launch; this JS splash continues it once the bundle loads.
// Reduced motion is queried directly: the shared hook defaults true
// until it resolves, which rendered the splash statically.
const AnimatedPath = Animated.createAnimatedComponent(Path);
const STEPS = 140;

const trefoil = (scale, cx, cy) => {
  let d = "";
  let length = 0;
  let prev = null;
  for (let i = 0; i <= STEPS; i++) {
    const t = (i / STEPS) * Math.PI * 2;
    const x = cx + (Math.sin(t) + 2 * Math.sin(2 * t)) * scale;
    const y = cy + (Math.cos(t) - 2 * Math.cos(2 * t)) * scale;
    if (prev) length += Math.hypot(x - prev[0], y - prev[1]);
    prev = [x, y];
    d += `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return {d: d + "Z", length};
};

const RIBBONS = [
  {scale: 34, color: "#E63A1E", width: 6, from: 0, to: 0.8},
  {scale: 37.5, color: "#EAB308", width: 4.5, from: 0.1, to: 0.9},
  {scale: 31, color: "#10B981", width: 4.5, from: 0.2, to: 1},
].map(r => ({...r, ...trefoil(r.scale, 130, 130)}));

const DRAW_MS = 1400;
const HOLD_MS = 300;
const FADE_MS = 350;

const SplashKnot = ({onDone}) => {
  const [reducedMotion, setReducedMotion] = useState(null);
  const [gone, setGone] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const title = useRef(new Animated.Value(0)).current;
  const container = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(v => { if (alive) setReducedMotion(v === true); })
      .catch(() => { if (alive) setReducedMotion(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (reducedMotion === null) return undefined;
    let cancelled = false;
    const finish = () => {
      if (!cancelled) {
        setGone(true);
        if (onDone) onDone();
      }
    };
    if (reducedMotion) {
      progress.setValue(1);
      title.setValue(1);
      container.setValue(1);
      const anim = Animated.timing(fade, {
        toValue: 0, duration: FADE_MS, delay: 900,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      });
      anim.start(({finished}) => { if (finished) finish(); });
      return () => { cancelled = true; anim.stop(); };
    }
    const group = Animated.parallel([
      Animated.timing(progress, {
        toValue: 1, duration: DRAW_MS,
        easing: Easing.inOut(Easing.cubic), useNativeDriver: false,
      }),
      Animated.timing(container, {
        toValue: 1, duration: DRAW_MS + HOLD_MS,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }),
      Animated.timing(title, {
        toValue: 1, duration: 600, delay: 650,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }),
      Animated.timing(fade, {
        toValue: 0, duration: FADE_MS, delay: DRAW_MS + HOLD_MS,
        easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }),
    ]);
    group.start(({finished}) => { if (finished) finish(); });
    return () => { cancelled = true; group.stop(); };
  }, [reducedMotion, progress, fade, title, container, onDone]);

  const offsets = useMemo(
    () =>
      RIBBONS.map(ribbon =>
        progress.interpolate({
          inputRange: [ribbon.from, ribbon.to],
          outputRange: [ribbon.length, 0],
          extrapolate: "clamp",
        }),
      ),
    [progress],
  );

  if (gone) return null;
  return (
    <Animated.View style={[styles.wrap, {opacity: fade}]}>
      <Animated.View
        style={{
          transform: [
            {scale: container.interpolate({inputRange: [0, 1], outputRange: [0.92, 1]})},
            {rotate: container.interpolate({inputRange: [0, 1], outputRange: ["-8deg", "0deg"]})},
          ],
        }}
      >
        <Svg width={260} height={260} viewBox="0 0 260 260">
          {RIBBONS.map((ribbon, i) => (
            <React.Fragment key={i}>
              <AnimatedPath
                d={ribbon.d} fill="none" stroke={ribbon.color}
                strokeWidth={ribbon.width + 10} strokeOpacity={0.14}
                strokeLinecap="round" strokeLinejoin="round"
                strokeDasharray={`${ribbon.length} ${ribbon.length}`}
                strokeDashoffset={offsets[i]}
              />
              <AnimatedPath
                d={ribbon.d} fill="none" stroke={ribbon.color}
                strokeWidth={ribbon.width + 4} strokeOpacity={0.3}
                strokeLinecap="round" strokeLinejoin="round"
                strokeDasharray={`${ribbon.length} ${ribbon.length}`}
                strokeDashoffset={offsets[i]}
              />
              <AnimatedPath
                d={ribbon.d} fill="none" stroke={ribbon.color}
                strokeWidth={ribbon.width}
                strokeLinecap="round" strokeLinejoin="round"
                strokeDasharray={`${ribbon.length} ${ribbon.length}`}
                strokeDashoffset={offsets[i]}
              />
            </React.Fragment>
          ))}
        </Svg>
      </Animated.View>
      <Animated.Text style={[styles.title, {opacity: title}]}>AURELIA</Animated.Text>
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
