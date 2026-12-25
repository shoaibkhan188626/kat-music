import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, View} from 'react-native';
import {useProgress} from 'react-native-track-player';

// D06-C4 prototype: native progress ring replacing dynamic SVG
// strokeDashoffset (AUR-P0-001 root cause: JS-driven SVG prop updates
// retain native graphics resources).
//
// Two clipped semicircles with native-driven rotation transforms:
//  - First half: right-half clip; arc rotates -180deg (hidden in left
//    half) -> 0deg (full right semicircle) as ratio goes 0 -> 0.5.
//  - Second half: left-half clip; arc rotates 0deg (hidden in right
//    half) -> 180deg (full left semicircle) as ratio goes 0.5 -> 1.
// One persistent Animated.Value, updated with setValue only (no
// Animated.timing restarts, stability over smoothness). Progress tick
// is consumed here in the leaf, not by the parent dial.

const clamp01 = v => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

// Right semicircle arc: a full circular border clipped to its right
// half. (Border-colour semicircle trick does not render on Android.)
const ArcSemicircle = React.memo(({ringR, accent}) => (
  <View
    pointerEvents="none"
    style={{
      position: 'absolute',
      left: ringR,
      top: 0,
      width: ringR,
      height: ringR * 2,
      overflow: 'hidden',
    }}>
    <View
      style={{
        position: 'absolute',
        left: -ringR,
        top: 0,
        width: ringR * 2,
        height: ringR * 2,
        borderRadius: ringR,
        borderWidth: 2.5,
        borderColor: accent,
      }}
    />
  </View>
));

const NativeProgressRing = React.memo(({
  size,
  ringR,
  center,
  accent = '#E2001A',
  ratioOverride,
  durationFallback,
  playing,
  onProgress,
}) => {
  const progress = useProgress(200);
  const dur = progress.duration || durationFallback || 0;
  const ratio =
    ratioOverride !== null && ratioOverride !== undefined
      ? clamp01(ratioOverride)
      : dur
      ? clamp01(progress.position / dur)
      : 0;

  const animRef = useRef(null);
  if (!animRef.current) {
    animRef.current = new Animated.Value(ratio);
  }
  const anim = animRef.current;

  const rotations = useMemo(
    () => ({
      first: anim.interpolate({
        inputRange: [0, 0.5],
        outputRange: ['-180deg', '0deg'],
        extrapolate: 'clamp',
      }),
      second: anim.interpolate({
        inputRange: [0.5, 1],
        outputRange: ['0deg', '180deg'],
        extrapolate: 'clamp',
      }),
      dot: anim.interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', '360deg'],
        extrapolate: 'clamp',
      }),
    }),
    [anim],
  );

  const lastRatioRef = useRef(null);
  useEffect(() => {
    if (onProgress) {
      onProgress(progress.position, dur);
    }
    if (lastRatioRef.current === ratio) {
      return;
    }
    lastRatioRef.current = ratio;
    anim.setValue(ratio);
  }, [ratio, anim, playing, onProgress, progress.position, dur]);

  useEffect(() => {
    return () => {
      anim.stopAnimation();
    };
  }, [anim]);

  const clipBase = {
    position: 'absolute',
    top: center - ringR,
    width: ringR,
    height: ringR * 2,
    overflow: 'hidden',
  };
  const rotatorBase = {
    position: 'absolute',
    top: 0,
    width: ringR * 2,
    height: ringR * 2,
  };

  return (
    <View
      pointerEvents="none"
      style={{position: 'absolute', left: 0, top: 0, width: size, height: size}}>
      {/* No static track: original signature look has ticks + arc only. */}
      {/* First half (0-50%): right clip */}
      <View style={{...clipBase, left: center}}>
        <Animated.View
          style={{
            ...rotatorBase,
            left: -ringR,
            transform: [{rotate: rotations.first}],
          }}>
          <ArcSemicircle ringR={ringR} accent={accent} />
        </Animated.View>
      </View>
      {/* Second half (50-100%): left clip */}
      <View style={{...clipBase, left: center - ringR}}>
        <Animated.View
          style={{
            ...rotatorBase,
            left: 0,
            transform: [{rotate: rotations.second}],
          }}>
          <ArcSemicircle ringR={ringR} accent={accent} />
        </Animated.View>
      </View>
      {/* Progress dot, native-driven rotation */}
      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: size,
          height: size,
          transform: [{rotate: rotations.dot}],
        }}>
        <View
          style={{
            position: 'absolute',
            left: center - 5,
            top: center - ringR - 5,
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: accent,
          }}
        />
      </Animated.View>
    </View>
  );
});

export default NativeProgressRing;
