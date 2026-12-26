import React, {useEffect, useMemo, useState} from "react";
import {AccessibilityInfo, StyleSheet, Text, View} from "react-native";
import Svg, {Path} from "react-native-svg";

// Cold-start splash (~2.3s): a trefoil ribbon knot draws itself on true
// black, accent ribbons staggered, then fades to home. Original
// parametric curve (Photon Knot inspired only); lightweight SVG, no
// WebGL. Progress is rAF + state driven: Animated strokeDashoffset on
// react-native-svg Path did not visibly animate on device (2026-12-26),
// so each frame renders a plain numeric dash offset. Reduced motion
// shows the finished knot statically.
const trefoilPoints = (scale, cx, cy, steps = 180) => {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    pts.push([
      cx + (Math.sin(t) + 2 * Math.sin(2 * t)) * scale,
      cy + (Math.cos(t) - 2 * Math.cos(2 * t)) * scale,
    ]);
  }
  return pts;
};

// Partial polyline up to `local` progress. Geometry slicing instead of
// strokeDashoffset: dash offsets did not repaint mid-draw on device.
const partialD = (pts, local) => {
  if (local <= 0) return "M0 0";
  const count = Math.max(2, Math.floor(local * (pts.length - 1)) + 1);
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < count; i++) {
    d += `L${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)}`;
  }
  return local >= 1 ? d + "Z" : d;
};

const RIBBONS = [
  {scale: 34, color: "#E63A1E", width: 6, from: 0, to: 0.8},
  {scale: 37.5, color: "#EAB308", width: 4.5, from: 0.1, to: 0.9},
  {scale: 31, color: "#10B981", width: 4.5, from: 0.2, to: 1},
];

const DRAW_MS = 1900;
const HOLD_MS = 300;
const FADE_MS = 350;
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = v => Math.max(0, Math.min(1, v));

const SplashKnot = ({onDone}) => {
  // Query directly: the shared hook defaults to true until it resolves,
  // which made the splash render statically on cold start.
  const [reducedMotion, setReducedMotion] = useState(null);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(v => { if (alive) setReducedMotion(v === true); })
      .catch(() => { if (alive) setReducedMotion(false); });
    return () => { alive = false; };
  }, []);
  const [gone, setGone] = useState(false);
  const [progress, setProgress] = useState(0);
  const [opacity, setOpacity] = useState(1);
  const paths = useMemo(
    () => RIBBONS.map(r => ({...r, pts: trefoilPoints(r.scale, 130, 130)})),
    [],
  );

  useEffect(() => {
    if (reducedMotion === null) return undefined;
    let raf = null;
    let cancelled = false;
    if (reducedMotion) {
      setProgress(1);
      const t0 = Date.now();
      const tickReduced = () => {
        if (cancelled) return;
        const elapsed = Date.now() - t0;
        if (elapsed < 900) {
          raf = requestAnimationFrame(tickReduced);
        } else if (elapsed < 900 + FADE_MS) {
          setOpacity(1 - (elapsed - 900) / FADE_MS);
          raf = requestAnimationFrame(tickReduced);
        } else {
          setGone(true);
        }
      };
      raf = requestAnimationFrame(tickReduced);
    } else {
      // Discrete timer steps: rAF callbacks burst without paints during
      // startup load, so step progress on a 100ms timer instead; each
      // step is a visible drawing increment.
      let step = 0;
      const STEPS = 22;
      let timer = null;
      const advance = () => {
        if (cancelled) return;
        step += 1;
        if (step <= 2) {
          timer = setTimeout(advance, 100);
        } else if (step <= 2 + STEPS) {
          setProgress(easeInOut(clamp01((step - 2) / STEPS)));
          timer = setTimeout(advance, 100);
        } else if (step <= 2 + STEPS + 3) {
          setProgress(1);
          timer = setTimeout(advance, 100);
        } else if (step <= 2 + STEPS + 3 + 4) {
          setProgress(1);
          setOpacity(1 - (step - 2 - STEPS - 3) / 4);
          timer = setTimeout(advance, 90);
        } else {
          setGone(true);
        }
      };
      timer = setTimeout(advance, 200);
      return () => {
        cancelled = true;
        if (timer) clearTimeout(timer);
      };
    }
    return () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reducedMotion]);

  useEffect(() => {
    if (gone && onDone) onDone();
  }, [gone, onDone]);
  if (gone) return null;
  const titleOpacity = clamp01((progress - 0.35) / 0.5);
  const scale = 0.92 + 0.08 * progress;
  return (
    <View style={[styles.wrap, {opacity}]}>
      <View style={{transform: [{scale}, {rotate: `${(1 - progress) * -8}deg`}]}}>
        <Svg key={Math.round(progress * 24)} width={260} height={260} viewBox="0 0 260 260">
          {paths.map((p, i) => {
            const local = clamp01((progress - p.from) / (p.to - p.from));
            return (
              <Path
                key={i}
                d={partialD(p.pts, local)}
                fill="none"
                stroke={p.color}
                strokeWidth={p.width}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}
        </Svg>
      </View>
      <Text style={[styles.title, {opacity: titleOpacity}]}>AURELIA</Text>
    </View>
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
