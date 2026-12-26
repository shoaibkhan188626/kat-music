import React, {useEffect, useRef} from 'react';
import {Animated, NativeEventEmitter, NativeModules, PermissionsAndroid, StyleSheet, View} from 'react-native';
import {shouldApplyFft, lineOffset, peakIndex, segmentAngle, segmentScale, smoothPoints} from './waveformMath';

const {KatVisualizer} = NativeModules;
const BANDS = 31;
const POINTS = 61;
const WIDTH = 248;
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
  const segY = useRef(Array.from({length: POINTS - 1}, () => new Animated.Value(0))).current;
  const segA = useRef(Array.from({length: POINTS - 1}, () => new Animated.Value(0))).current;
  const segS = useRef(Array.from({length: POINTS - 1}, () => new Animated.Value(segmentScale(0, STEP)))).current;
  const dotX = useRef(new Animated.Value(WIDTH / 2)).current;
  const dotY = useRef(new Animated.Value(0)).current;
  const offsetsRef = useRef(Array.from({length: BANDS}, () => 0));

  useEffect(() => {
    const settle = () => {
      offsetsRef.current = Array.from({length: BANDS}, () => 0);
      segY.forEach(v => v.setValue(0));
      segA.forEach(v => v.setValue(0));
      segS.forEach(v => v.setValue(segmentScale(0, STEP)));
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
      for (let i = 0; i < POINTS - 1; i++) {
        const dy = pts[i + 1] - pts[i];
        segY[i].setValue((pts[i] + pts[i + 1]) / 2);
        segA[i].setValue(segmentAngle(dy, STEP));
        segS[i].setValue(segmentScale(dy, STEP));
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
      segY.forEach(v => v.stopAnimation());
      segA.forEach(v => v.stopAnimation());
      segS.forEach(v => v.stopAnimation());
      dotX.stopAnimation();
      dotY.stopAnimation();
      try { KatVisualizer.stop(); } catch (e) {}
    };
  }, [playing, enabled, segY, segA, segS, dotX, dotY]);

  return (
    <View style={styles.wrap} pointerEvents="none">
      {segY.map((v, i) => (
        <Animated.View
          key={i}
          style={[styles.segment, {
            left: i * STEP,
            transform: [
              {translateY: v},
              {rotate: segA[i].interpolate({inputRange: [-90, 90], outputRange: ['-90deg', '90deg']})},
              {scaleX: segS[i]},
            ],
          }]}
        />
      ))}
      <Animated.View style={[styles.dot, {transform: [{translateX: dotX}, {translateY: dotY}]}]} />
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {height: 48, width: WIDTH, alignSelf: 'center', justifyContent: 'center'},
  segment: {position: 'absolute', top: 22.75, width: STEP, height: 2.5, borderRadius: 1.25, backgroundColor: '#FFFFFF'},
  dot: {position: 'absolute', left: -3, top: 20, width: 7, height: 7, borderRadius: 4, backgroundColor: '#D0021B'},
});

export default PlayerWaveform;
