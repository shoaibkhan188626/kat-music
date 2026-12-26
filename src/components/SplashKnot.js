import React, {useEffect, useMemo, useRef, useState} from "react";
import {AccessibilityInfo, Animated, Easing, StyleSheet, Text, View} from "react-native";
import Svg, {Path} from "react-native-svg";

// Cold-start splash (~2.1s): a trefoil ribbon knot draws itself on true
// black, accent ribbons staggered, then fades to home. Original
// parametric curve (Photon Knot inspired only).
//
// Fluidity: points are precomputed at module load; each point is a dot
// whose opacity/scale is animated with the NATIVE driver on a staggered
// delay, so drawing runs at display refresh with zero JS per frame.
// (Earlier JS-timer stepping was visibly laggy; the shared reduced-motion
// hook also defaults true until it resolves, which rendered it static,
// so reduced motion is queried directly here.)
const POINTS = 72;
const trefoilPoints = (scale, cx, cy) => {
  const pts = [];
  for (let i = 0; i < POINTS; i++) {
    const t = (i / POINTS) * Math.PI * 2;
    pts.push([
      cx + (Math.sin(t) + 2 * Math.sin(2 * t)) * scale,
      cy + (Math.cos(t) - 2 * Math.cos(2 * t)) * scale,
    ]);
  }
  return pts;
};

const RIBBONS = [
  {scale: 34, color: "#E63A1E", size: 11, delay: 0},
  {scale: 37.5, color: "#EAB308", size: 9, delay: 140},
  {scale: 31, color: "#10B981", size: 9, delay: 280},
].map(r => {
  const pts = trefoilPoints(r.scale, 130, 130);
  const d =
    pts.map((pt, i) => `${i === 0 ? "M" : "L"}${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`).join("") + "Z";
  return {...r, pts, d};
});

const DRAW_MS = 1400;
const HOLD_MS = 300;
const FADE_MS = 350;

const SplashKnot = ({onDone}) => {
  const [reducedMotion, setReducedMotion] = useState(null);
  const [gone, setGone] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const title = useRef(new Animated.Value(0)).current;
  const container = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;
  // One native-driver progress value; every dot's opacity/scale is a
  // native interpolation of it (stagger encoded in the input range).
  const dots = useMemo(
    () =>
      RIBBONS.map(ribbon =>
        ribbon.pts.map((_, i) => {
          const start =
            ribbon.delay / DRAW_MS + (i / POINTS) * ((DRAW_MS - 280) / DRAW_MS);
          return progress.interpolate({
            inputRange: [start, Math.min(1, start + 0.035)],
            outputRange: [0, 1],
            extrapolate: "clamp",
          });
        }),
      ),
    [progress],
  );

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
    const animations = [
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
    ];
    animations.push(
      Animated.timing(progress, {
        toValue: 1, duration: DRAW_MS,
        easing: Easing.inOut(Easing.cubic), useNativeDriver: true,
      }),
    );
    const group = Animated.parallel(animations);
    group.start(({finished}) => { if (finished) finish(); });
    return () => { cancelled = true; group.stop(); };
  }, [reducedMotion, progress, fade, title, container, onDone]);

  if (gone) return null;
  return (
    <Animated.View style={[styles.wrap, {opacity: fade}]}>
      <Animated.View
        style={{
          width: 260,
          height: 260,
          transform: [
            {scale: container.interpolate({inputRange: [0, 1], outputRange: [0.92, 1]})},
            {rotate: container.interpolate({inputRange: [0, 1], outputRange: ["-8deg", "0deg"]})},
          ],
        }}
      >
        <Animated.View
          style={{
            position: "absolute", left: 0, top: 0,
            opacity: progress.interpolate({
              inputRange: [0.82, 1], outputRange: [0, 1], extrapolate: "clamp",
            }),
          }}
        >
          <Svg width={260} height={260} viewBox="0 0 260 260">
            {RIBBONS.map((ribbon, r) => (
              <Path
                key={r}
                d={ribbon.d}
                fill="none"
                stroke={ribbon.color}
                strokeWidth={ribbon.size - 4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </Svg>
        </Animated.View>
        {RIBBONS.map((ribbon, r) =>
          ribbon.pts.map((pt, i) => (
            <Animated.View
              key={`${r}-${i}`}
              style={{
                position: "absolute",
                left: pt[0] - ribbon.size / 2,
                top: pt[1] - ribbon.size / 2,
                width: ribbon.size,
                height: ribbon.size,
                borderRadius: ribbon.size / 2,
                backgroundColor: ribbon.color,
                opacity: dots[r][i],
                transform: [{scale: dots[r][i]}],
              }}
            />
          )),
        )}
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
