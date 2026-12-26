import React, {useEffect, useRef} from 'react';
import {Animated, NativeEventEmitter, NativeModules, PermissionsAndroid, StyleSheet, View} from 'react-native';
import {shouldApplyFft, barScale} from './waveformMath';

const {KatVisualizer} = NativeModules;

// Resting bar heights and colour bands, taken from the Bauhaus Player design.
const HEIGHTS = [4, 6, 5, 9, 13, 19, 12, 25, 30, 22, 14, 9, 18, 29, 36, 26, 16, 11, 17, 25, 31, 23, 15, 8, 13, 19, 12, 8, 6, 7, 4];
const GREY = '#55565A';
const colourOf = i => {
  if (i >= 4 && i <= 10) { return '#1D4ED8'; }
  if (i >= 12 && i <= 17) { return '#D9AE00'; }
  if (i >= 19 && i <= 24) { return '#D0021B'; }
  return GREY;
};

// Three-colour spectrum, centred under the dial. D07 root cause: the old
// code started 31 Animated.timing animations per FFT event (~37/s),
// saturating native callbacks and hanging JS. Now FFT events are
// coalesced to ~12.5Hz and applied with setValue only; smoothing is a
// JS lerp, so zero animation callbacks are registered per event.
const PlayerWaveform = React.memo(({playing, enabled}) => {
  const values = useRef(HEIGHTS.map(() => new Animated.Value(1))).current;
  const scalesRef = useRef(HEIGHTS.map(() => 1));

  useEffect(() => {
    const settle = () => {
      scalesRef.current = HEIGHTS.map(() => 1);
      values.forEach(v => v.setValue(1));
    };
    if (!playing || !enabled || !KatVisualizer) { settle(); return undefined; }
    let sub = null;
    let cancelled = false;
    let lastAppliedAt = null;
    let pendingBands = null;
    let flushTimer = null;
    const apply = bands => {
      lastAppliedAt = Date.now();
      values.forEach((v, i) => {
        const next = barScale(scalesRef.current[i], bands[i] || 0);
        scalesRef.current[i] = next;
        v.setValue(next);
      });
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
            // Coalesce: keep only the latest bands, flush once.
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
      values.forEach(v => v.stopAnimation());
      try { KatVisualizer.stop(); } catch (e) {}
    };
  }, [playing, enabled, values]);

  return (
    <View style={styles.row} pointerEvents="none">
      {values.map((v, i) => (
        <Animated.View key={i} style={[styles.bar, {height: HEIGHTS[i], backgroundColor: colourOf(i), transform: [{scaleY: v}]}]} />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 48, width: 214, alignSelf: 'center'},
  bar: {width: 4},
});

export default PlayerWaveform;
