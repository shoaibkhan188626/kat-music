import React, {useEffect, useRef} from 'react';
import {Animated, View} from 'react-native';
import useReducedMotion from '../hooks/useReducedMotion';
import Svg, {Circle, Path} from 'react-native-svg';

// Thin-stroke icons from the Bauhaus Player design. `accent` colours the one
// detail that carries a primary colour.
const ICONS = {
  back: c => <Path d="M21 12H3M11 4l-8 8 8 8" stroke={c} />,
  'chevron-down': c => <Path d="M4 8l8 8 8-8" stroke={c} />,
  'chevron-up': c => <Path d="M4 16l8-8 8 8" stroke={c} />,
  close: c => <Path d="M5 5l14 14M19 5L5 19" stroke={c} />,
  dots: c => (
    <>
      <Circle cx={12} cy={5} r={1.8} fill={c} stroke="none" />
      <Circle cx={12} cy={12} r={1.8} fill={c} stroke="none" />
      <Circle cx={12} cy={19} r={1.8} fill={c} stroke="none" />
    </>
  ),
  settings: c => (
    <>
      <Circle cx={12} cy={12} r={7} stroke={c} />
      <Circle cx={12} cy={12} r={2.5} stroke={c} />
      <Path d="M12 1v4M12 19v4M1 12h4M19 12h4M4.2 4.2L7 7M17 17l2.8 2.8M19.8 4.2L17 7M7 17l-2.8 2.8" stroke={c} />
    </>
  ),
  shuffle: c => <Path d="M2 6h4c6 0 6 12 12 12h3M2 18h4c6 0 6-12 12-12h3M18 3l3 3-3 3M18 15l3 3-3 3" stroke={c} />,
  repeat: c => <Path d="M3 11V9a3 3 0 0 1 3-3h15M18 3l3 3-3 3M21 13v2a3 3 0 0 1-3 3H3M6 15l-3 3 3 3" stroke={c} />,
  home: (c, a) => (
    <>
      <Path d="M3 10.5L12 3l9 7.5V21H3z" stroke={c} />
      <Path d="M9 21v-7h6v7" stroke={a} />
    </>
  ),
  library: (c, a) => (
    <>
      <Path d="M4 4v16M9 4v16M14 4v16" stroke={c} />
      <Path d="M17 4l4 16" stroke={a} />
    </>
  ),
  search: (c, a) => (
    <>
      <Circle cx={10.5} cy={10.5} r={7.5} stroke={c} />
      <Path d="M16 16l5.5 5.5" stroke={a} />
    </>
  ),
  playlist: (c, a) => (
    <>
      <Path d="M3 6h15M3 11h11M3 16h8" stroke={c} />
      <Circle cx={17} cy={18} r={2.5} stroke={a} />
      <Path d="M19.5 18v-7l3 1.5" stroke={a} />
    </>
  ),
};

export default function LineIcon({name, size = 24, color = '#FFFFFF', accent}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeWidth={1.7}>
      {ICONS[name](color, accent || color)}
    </Svg>
  );
}

// Vertical dots that hop in stagger when `trigger` changes (AUR-UI-003).
export function HopDots({trigger = 0, color = '#FFFFFF', size = 28}) {
  const reducedMotion = useReducedMotion();
  const hops = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    if (reducedMotion) return undefined;
    const anims = hops.map((h, i) =>
      Animated.sequence([
        Animated.delay(i * 60),
        Animated.timing(h, {toValue: -5, duration: 90, useNativeDriver: true}),
        Animated.spring(h, {toValue: 0, useNativeDriver: true, speed: 24, bounciness: 7}),
      ]),
    );
    anims.forEach(a => a.start());
    return () => anims.forEach(a => a.stop());
  }, [trigger, reducedMotion, hops]);
  const dot = Math.max(4, size / 6);
  return (
    <View style={{width: size, height: size, alignItems: 'center', justifyContent: 'center', gap: dot * 0.9}}>
      {hops.map((h, i) => (
        <Animated.View
          key={i}
          style={{
            width: dot, height: dot, borderRadius: dot / 2,
            backgroundColor: color, transform: [{translateY: h}],
          }}
        />
      ))}
    </View>
  );
}
