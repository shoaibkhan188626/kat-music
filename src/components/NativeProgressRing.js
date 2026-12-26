import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, View} from 'react-native';
import {clamp01, ARC_BORDER, arcOuterRadius} from './progressRingMath';

// Native progress ring replacing dynamic SVG strokeDashoffset
// (AUR-P0-001). Two clipped semicircles, one persistent Animated.Value
// updated with setValue only. Ratio comes from the single shared
// progress poller in BauhausPlayerDial — this leaf does not poll.
// Arc circle radius is ringR + 1.25 so the 2.5 border is centred on
// ringR exactly like the original SVG stroke; dot stays on ringR.

const ArcSemicircle = React.memo(({outerR, accent}) => (
  <View
    pointerEvents="none"
    style={{
      position: 'absolute',
      left: outerR,
      top: 0,
      width: outerR,
      height: outerR * 2,
      overflow: 'hidden',
    }}>
    <View
      style={{
        position: 'absolute',
        left: -outerR,
        top: 0,
        width: outerR * 2,
        height: outerR * 2,
        borderRadius: outerR,
        borderWidth: ARC_BORDER,
        borderColor: accent,
      }}
    />
  </View>
));

const NativeProgressRing = React.memo(({size, ringR, center, accent = '#E2001A', ratio}) => {
  const safeRatio = clamp01(ratio);
  const outerR = arcOuterRadius(ringR);
  const animRef = useRef(null);
  if (!animRef.current) {
    animRef.current = new Animated.Value(safeRatio);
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
    if (lastRatioRef.current === safeRatio) {
      return;
    }
    lastRatioRef.current = safeRatio;
    anim.setValue(safeRatio);
  }, [safeRatio, anim]);

  useEffect(() => {
    return () => {
      anim.stopAnimation();
    };
  }, [anim]);

  const clipBase = {
    position: 'absolute',
    top: center - outerR,
    width: outerR,
    height: outerR * 2,
    overflow: 'hidden',
  };
  const rotatorBase = {
    position: 'absolute',
    top: 0,
    width: outerR * 2,
    height: outerR * 2,
  };

  return (
    <View
      pointerEvents="none"
      style={{position: 'absolute', left: 0, top: 0, width: size, height: size}}>
      {/* First half (0-50%): right clip */}
      <View style={{...clipBase, left: center}}>
        <Animated.View
          style={{
            ...rotatorBase,
            left: -outerR,
            transform: [{rotate: rotations.first}],
          }}>
          <ArcSemicircle outerR={outerR} accent={accent} />
        </Animated.View>
      </View>
      {/* Second half (50-100%): left clip */}
      <View style={{...clipBase, left: center - outerR}}>
        <Animated.View
          style={{
            ...rotatorBase,
            left: 0,
            transform: [{rotate: rotations.second}],
          }}>
          <ArcSemicircle outerR={outerR} accent={accent} />
        </Animated.View>
      </View>
      {/* Progress dot centred on ringR */}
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
