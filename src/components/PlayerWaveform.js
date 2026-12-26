import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, NativeEventEmitter, NativeModules, PermissionsAndroid, StyleSheet, View} from 'react-native';
import {shouldApplyFft, lineOffset, peakIndex, smoothPoints} from './waveformMath';

const {KatVisualizer} = NativeModules;
const BANDS = 31;
const POINTS = 41;
const WIDTH = 330;
const STEP = WIDTH / (POINTS - 1);

// ONE continuous oscilloscope line, centred under the dial (Shoaib,
// 2026-12-26: "bas ek line hi rehne do", one polyline, not sections).
// The trace is a Catmull-Rom smoothed curve rendered as 60 overlapping
// round-capped segments, each scaled to its exact endpoint distance so
// neighbouring ends always meet: one unbroken line, red dot on the peak.
// (Fixed-length segments gapped on steep slopes; Shoaib, 2026-12-26.)
// No dynamic SVG (AUR-P0-001), no per-event Animated.timing (D07):
// FFT coalesced to ~12.5Hz, setValue only, cleanup on unmount.
const PlayerWaveform = React.memo(({playing, enabled}) => {
  // One Animated.Value per trace point; segment angle/scale and the
  // reflection hairlines are derived by interpolation, so each FFT apply
  // is POINTS setValue calls, not ~4x that (JS-thread cost, 2026-12-26).
  const ptVals = useRef(Array.from({length: POINTS}, () => new Animated.Value(0))).current;
  const segments = useMemo(() => Array.from({length: POINTS - 1}, (_, i) => {
    const dy = Animated.subtract(ptVals[i + 1], ptVals[i]);
    return {
      y: Animated.divide(Animated.add(ptVals[i], ptVals[i + 1]), 2),
      rotate: dy.interpolate({
        inputRange: [-18, 18], outputRange: ['-65deg', '65deg'],
        extrapolate: 'clamp',
      }),
      scaleX: dy.interpolate({
        inputRange: [-18, 0, 18], outputRange: [2.5, 1.15, 2.5],
        extrapolate: 'clamp',
      }),
    };
  }), [ptVals]);
  const reflections = useMemo(() => Array.from(
    {length: Math.ceil(POINTS / 2)}, (_, i) => ({
      y: ptVals[i * 2],
      scaleY: ptVals[i * 2].interpolate({
        inputRange: [-18, 0], outputRange: [1, 0], extrapolate: 'clamp',
      }),
      opacity: ptVals[i * 2].interpolate({
        inputRange: [-18, 0], outputRange: [0.55, 0.05], extrapolate: 'clamp',
      }),
    })), [ptVals]);
  const dotX = useRef(new Animated.Value(WIDTH / 2)).current;
  const dotY = useRef(new Animated.Value(0)).current;
  const offsetsRef = useRef(Array.from({length: BANDS}, () => 0));

  useEffect(() => {
    const settle = () => {
      offsetsRef.current = Array.from({length: BANDS}, () => 0);
      ptVals.forEach(v => v.setValue(0));
      dotX.setValue(WIDTH / 2);
      dotY.setValue(0);
    };
    if (!playing || !enabled || !KatVisualizer) { settle(); return undefined; }
    let sub = null;
    let cancelled = false;
    let lastAppliedAt = null;
    let pendingBands = null;
    let flushTimer = null;
    const apply = bands => {
      lastAppliedAt = Date.now();
      for (let i = 0; i < BANDS; i++) {
        offsetsRef.current[i] = lineOffset(offsetsRef.current[i], bands[i] || 0);
      }
      const pts = smoothPoints(offsetsRef.current, POINTS);
      for (let i = 0; i < POINTS; i++) {
        ptVals[i].setValue(pts[i]);
      }
      const peak = peakIndex(offsetsRef.current);
      dotX.setValue((peak / (BANDS - 1)) * WIDTH);
      dotY.setValue(offsetsRef.current[peak]);
    };
    (async () => {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {title: 'Music visualizer', message: 'Kat Music uses audio analysis so the visualizer reacts to the song playing. Nothing is recorded or stored.', buttonPositive: 'Allow', buttonNegative: 'Not now'});
        if (cancelled || granted !== PermissionsAndroid.RESULTS.GRANTED) { return; }
        const emitter = new NativeEventEmitter(KatVisualizer);
        sub = emitter.addListener('KatFft', e => {
          if (cancelled) { return; }
          const bands = (e && e.bands) || [];
          const now = Date.now();
          if (shouldApplyFft(lastAppliedAt, now)) {
            apply(bands);
          } else {
            pendingBands = bands;
            if (!flushTimer) {
              flushTimer = setTimeout(() => {
                flushTimer = null;
                if (!cancelled && pendingBands) {
                  const b = pendingBands;
                  pendingBands = null;
                  apply(b);
                }
              }, 80 - (now - lastAppliedAt));
            }
          }
        });
        await KatVisualizer.start();
      } catch (e) { settle(); }
    })();
    return () => {
      cancelled = true;
      if (flushTimer) { clearTimeout(flushTimer); }
      pendingBands = null;
      if (sub) { sub.remove(); }
      ptVals.forEach(v => v.stopAnimation());
      dotX.stopAnimation();
      dotY.stopAnimation();
      try { KatVisualizer.stop(); } catch (e) {}
    };
  }, [playing, enabled, ptVals, dotX, dotY]);

  return (
    <View style={styles.wrap} pointerEvents="none">
      {reflections.map((r, i) => (
        <Animated.View
          key={`r${i}`}
          style={[styles.reflection, {
            left: i * STEP * 2,
            opacity: r.opacity,
            transform: [{translateY: r.y}, {scaleY: r.scaleY}],
          }]}
        />
      ))}
      {segments.map((seg, i) => (
        <Animated.View
          key={i}
          style={[styles.segment, {
            left: i * STEP,
            transform: [
              {translateY: seg.y},
              {rotate: seg.rotate},
              {scaleX: seg.scaleX},
            ],
          }]}
        />
      ))}
      <Animated.View style={[styles.dot, {transform: [{translateX: dotX}, {translateY: dotY}]}]} />
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {height: 60, width: WIDTH, alignSelf: 'center', justifyContent: 'center'},
  segment: {position: 'absolute', top: 24.75, width: STEP, height: 2, borderRadius: 1, backgroundColor: '#FFFFFF'},
  reflection: {
    position: 'absolute', top: 27, width: 1, height: 30,
    backgroundColor: '#FFFFFF', transformOrigin: 'top',
  },
  dot: {position: 'absolute', left: -3, top: 22.5, width: 7, height: 7, borderRadius: 4, backgroundColor: '#E10600'},
});

export default PlayerWaveform;
