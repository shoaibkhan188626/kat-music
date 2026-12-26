import React, {useEffect, useRef} from 'react';
import {Animated, AppState, StyleSheet, View} from 'react-native';
import {handAngles} from './clockMath';

// AUR-UI-001 Bauhaus chronograph overlay: hour/minute/second hands over
// the dial, driven by local system time. One second-aligned timer, three
// persistent Animated.Values updated with setValue only — zero React
// re-renders, no playback polling, stops in background/on unmount.

const BauhausClockHands = React.memo(({size}) => {
  const hour = useRef(new Animated.Value(0)).current;
  const minute = useRef(new Animated.Value(0)).current;
  const second = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let timer = null;
    let stopped = false;
    const tick = () => {
      if (stopped) { return; }
      const now = new Date();
      const a = handAngles(now);
      hour.setValue(a.hour);
      minute.setValue(a.minute);
      second.setValue(a.second);
      timer = setTimeout(tick, 1000 - now.getMilliseconds());
    };
    const start = () => { if (!timer) { tick(); } };
    const stop = () => { if (timer) { clearTimeout(timer); timer = null; } };
    start();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') { start(); } else { stop(); }
    });
    return () => {
      stopped = true;
      stop();
      sub.remove();
      hour.stopAnimation();
      minute.stopAnimation();
      second.stopAnimation();
    };
  }, [hour, minute, second]);

  const hand = (value, length, width, color) => (
    <Animated.View
      style={{
        position: 'absolute',
        left: size / 2 - width / 2,
        top: size / 2 - length,
        width,
        height: length,
        borderRadius: width / 2,
        backgroundColor: color,
        transformOrigin: '50% 100%',
        transform: [{
          rotate: value.interpolate({
            inputRange: [0, 360],
            outputRange: ['0deg', '360deg'],
          }),
        }],
      }}
    />
  );

  return (
    <View pointerEvents="none" style={[styles.wrap, {width: size, height: size}]}>
      {hand(hour, size * 0.445, 5, 'rgba(255,255,255,0.92)')}
      {hand(minute, size * 0.47, 3.5, 'rgba(255,255,255,0.92)')}
      {hand(second, size * 0.485, 1.5, '#D0021B')}
      <View style={[styles.pivot, {left: size / 2 - 4, top: size / 2 - 4}]} />
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {position: 'absolute', left: 0, top: 0},
  pivot: {
    position: 'absolute', width: 8, height: 8, borderRadius: 4,
    backgroundColor: '#D0021B', borderWidth: 1.5, borderColor: '#FFFFFF',
  },
});

export default BauhausClockHands;
