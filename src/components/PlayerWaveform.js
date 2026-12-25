import React, {useEffect, useRef} from 'react';
import {Animated, Easing, NativeEventEmitter, NativeModules, PermissionsAndroid, StyleSheet, View} from 'react-native';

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

// Three-colour spectrum between the elapsed and total time. Bars rest at the
// design's shape and follow the real FFT while music plays.
const PlayerWaveform = React.memo(({playing, enabled}) => {
  const values = useRef(HEIGHTS.map(() => new Animated.Value(1))).current;

  useEffect(() => {
    const settle = () => values.forEach(v =>
      Animated.timing(v, {toValue: 1, duration: 320, useNativeDriver: true}).start());
    if (!playing || !enabled || !KatVisualizer) { settle(); return undefined; }
    let sub = null;
    let cancelled = false;
    (async () => {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {title: 'Music visualizer', message: 'Kat Music uses audio analysis so the visualizer reacts to the song playing. Nothing is recorded or stored.', buttonPositive: 'Allow', buttonNegative: 'Not now'});
        if (cancelled || granted !== PermissionsAndroid.RESULTS.GRANTED) { return; }
        const emitter = new NativeEventEmitter(KatVisualizer);
        sub = emitter.addListener('KatFft', e => {
          const bands = (e && e.bands) || [];
          values.forEach((v, i) => {
            const level = Math.max(0, Math.min(1, bands[i] || 0));
            Animated.timing(v, {toValue: 0.25 + level * 1.1, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true}).start();
          });
        });
        await KatVisualizer.start();
      } catch (e) { settle(); }
    })();
    return () => {
      cancelled = true;
      if (sub) { sub.remove(); }
      KatVisualizer.stop();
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
  row: {flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 48, marginHorizontal: 18, maxWidth: 214},
  bar: {width: 4},
});

export default PlayerWaveform;
