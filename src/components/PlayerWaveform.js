import React, {useEffect, useRef} from 'react';
import {Animated, NativeEventEmitter, NativeModules, PermissionsAndroid, StyleSheet, View} from 'react-native';
import {shouldApplyFft, lineOffset, peakIndex, segmentAngle} from './waveformMath';

const {KatVisualizer} = NativeModules;
const BANDS = 31;
const POINTS = 61;
const WIDTH = 248;
const STEP = WIDTH / (POINTS - 1);

// ONE continuous oscilloscope line, centred under the dial (Shoaib,
// 2026-12-26: "bas ek line hi rehne do", one polyline, not sections).
// The trace is 60 joined segments, each rotated to meet its neighbours
// so the line is unbroken end to end, with a red dot on the peak.
// No dynamic SVG (AUR-P0-001), no per-event Animated.timing (D07):
// FFT coalesced to ~12.5Hz, setValue only, cleanup on unmount.
const PlayerWaveform = React.memo(({playing, enabled}) => {
  const segY = useRef(Array.from({length: POINTS - 1}, () => new Animated.Value(0))).current;
  const segA = useRef(Array.from({length: POINTS - 1}, () => new Animated.Value(0))).current;
  const dotX = useRef(new Animated.Value(WIDTH / 2)).current;
  const dotY = useRef(new Animated.Value(0)).current;
  const offsetsRef = useRef(Array.from({length: BANDS}, () => 0));

  useEffect(() => {
    const settle = () => {
      offsetsRef.current = Array.from({length: BANDS}, () => 0);
      segY.forEach(v => v.setValue(0));
      segA.forEach(v => v.setValue(0));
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
      // Interpolate 31 bands to 61 points for a smooth unbroken trace.
      const pts = [];
      for (let i = 0; i < POINTS; i++) {
        const pos = (i / (POINTS - 1)) * (BANDS - 1);
        const lo = Math.floor(pos);
        const hi = Math.min(BANDS - 1, lo + 1);
        pts.push(offsetsRef.current[lo] + (offsetsRef.current[hi] - offsetsRef.current[lo]) * (pos - lo));
      }
      for (let i = 0; i < POINTS - 1; i++) {
        segY[i].setValue((pts[i] + pts[i + 1]) / 2);
        segA[i].setValue(segmentAngle(pts[i + 1] - pts[i], STEP));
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
      dotX.stopAnimation();
      dotY.stopAnimation();
      try { KatVisualizer.stop(); } catch (e) {}
    };
  }, [playing, enabled, segY, segA, dotX, dotY]);

  return (
    <View style={styles.wrap} pointerEvents="none">
      {segY.map((v, i) => (
        <Animated.View
          key={i}
          style={[styles.segment, {
            left: i * STEP - 1,
            transform: [
              {translateY: v},
              {rotate: segA[i].interpolate({inputRange: [-90, 90], outputRange: ['-90deg', '90deg']})},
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
  segment: {position: 'absolute', top: 23, width: STEP + 2, height: 2, borderRadius: 1, backgroundColor: '#FFFFFF'},
  dot: {position: 'absolute', left: -3, top: 20, width: 7, height: 7, borderRadius: 4, backgroundColor: '#D0021B'},
});

export default PlayerWaveform;
