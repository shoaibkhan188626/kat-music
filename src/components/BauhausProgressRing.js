import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, Easing, PanResponder, View} from 'react-native';
import Svg, {Circle, Line} from 'react-native-svg';

// Reusable Bauhaus watch-dial progress ring.
//
// A thin red arc wraps a circle of fine white tick marks (hour/minute
// markers, longer every fifth tick) with a small red dot at the progress
// point — the red second hand of a Bauhaus watch, drawn as a seek ring.
//
// Props:
//   size        outer diameter of the dial (ticks included)
//   ratio       progress 0..1 (animated smoothly between updates)
//   onSeek      (ratio, phase) => void; phase is 'move' while scrubbing,
//               'end' on release (commit the seek), 'cancel' if the
//               gesture is terminated. Omit for a display-only ring.
//   onZone      ({x, y, size, inner, outer}) => void, page coordinates of
//               the seek annulus, so a parent swipe gesture can leave
//               touches that start on the ring to this component.
//   accent      arc/dot colour (Bauhaus red by default)
//   tickCount   number of tick marks (60 = minute track)
//   children    centred content (the circular artwork); sized by caller
//               to fit inside the ring.
//
// Only touches that land on the annulus around the ring claim the gesture,
// so taps/swipes on the centred content still belong to the parent.

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const TICK_PAD = 18; // room outside the ring for tick marks + dot
const SEEK_SLOP = 30; // how far from the ring a touch may land and still seek

const clamp01 = v => Math.max(0, Math.min(1, v));

const BauhausProgressRing = React.memo(({
  size,
  ratio,
  onSeek,
  onZone,
  accent = '#E2001A',
  tickCount = 60,
  children,
}) => {
  const center = size / 2;
  const ringR = center - TICK_PAD;
  const circumference = 2 * Math.PI * ringR;

  // Smooth the arc/dot between progress ticks: each new ratio animates
  // linearly over roughly one tick interval instead of jumping.
  const anim = useRef(new Animated.Value(clamp01(ratio || 0))).current;
  const scrubbingRef = useRef(false);
  useEffect(() => {
    const target = clamp01(ratio || 0);
    if (scrubbingRef.current) {
      anim.setValue(target);
      return undefined;
    }
    const animRun = Animated.timing(anim, {
      toValue: target,
      duration: 260,
      easing: Easing.linear,
      useNativeDriver: false, // SVG strokeDashoffset is a JS-driven prop
    });
    animRun.start();
    return () => animRun.stop();
  }, [ratio, anim]);

  const ticks = useMemo(() => {
    const lines = [];
    for (let i = 0; i < tickCount; i++) {
      const major = i % 5 === 0;
      const a = (i / tickCount) * Math.PI * 2 - Math.PI / 2;
      const r1 = ringR + 5;
      const r2 = ringR + (major ? 16 : 11);
      lines.push(
        <Line
          key={i}
          x1={center + Math.cos(a) * r1}
          y1={center + Math.sin(a) * r1}
          x2={center + Math.cos(a) * r2}
          y2={center + Math.sin(a) * r2}
          stroke="#FFFFFF"
          strokeWidth={major ? 1.6 : 1}
          opacity={major ? 0.95 : 0.55}
        />,
      );
    }
    return lines;
  }, [tickCount, ringR, center]);

  const handlersRef = useRef({onSeek});
  handlersRef.current = {onSeek};
  const geomRef = useRef({center, ringR});
  geomRef.current = {center, ringR};

  // Touch math uses page coordinates against the measured origin:
  // locationX is relative to whichever child was hit (artwork edge vs
  // ring), which would skew the angle.
  const originRef = useRef(null);
  const touchDelta = e => {
    const o = originRef.current;
    if (o) {
      return {
        dx: e.nativeEvent.pageX - o.x - geomRef.current.center,
        dy: e.nativeEvent.pageY - o.y - geomRef.current.center,
      };
    }
    return {
      dx: e.nativeEvent.locationX - geomRef.current.center,
      dy: e.nativeEvent.locationY - geomRef.current.center,
    };
  };
  const ratioFromTouch = e => {
    const {dx, dy} = touchDelta(e);
    // 0 at twelve o'clock, clockwise — like a watch hand.
    return clamp01(((Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI * 2) + 1) % 1);
  };
  const nearRing = e => {
    const {ringR: r} = geomRef.current;
    const {dx, dy} = touchDelta(e);
    const dist = Math.sqrt(dx * dx + dy * dy);
    return dist >= r - SEEK_SLOP && dist <= r + SEEK_SLOP;
  };

  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponderCapture: e =>
      !!handlersRef.current.onSeek && nearRing(e),
    onMoveShouldSetPanResponderCapture: e =>
      !!handlersRef.current.onSeek && (scrubbingRef.current || nearRing(e)),
    onPanResponderGrant: e => {
      scrubbingRef.current = true;
      handlersRef.current.onSeek(ratioFromTouch(e), 'move');
    },
    onPanResponderMove: e => {
      handlersRef.current.onSeek(ratioFromTouch(e), 'move');
    },
    onPanResponderRelease: e => {
      scrubbingRef.current = false;
      handlersRef.current.onSeek(ratioFromTouch(e), 'end');
    },
    onPanResponderTerminate: () => {
      scrubbingRef.current = false;
      handlersRef.current.onSeek(null, 'cancel');
    },
    onPanResponderTerminationRequest: () => false,
  })).current;

  const rootRef = useRef(null);
  const reportZone = () => {
    if (rootRef.current) {
      rootRef.current.measureInWindow((x, y, w) => {
        if (w > 0) {
          originRef.current = {x, y};
          if (onZone) {
            onZone({x, y, size: w, inner: ringR - SEEK_SLOP, outer: ringR + SEEK_SLOP});
          }
        }
      });
    }
  };
  // The player slides in with a transform; the first layout measure can
  // capture the translated position, so re-measure once it has settled.
  useEffect(() => {
    const id = setTimeout(reportZone, 450);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View
      ref={rootRef}
      onLayout={reportZone}
      accessibilityRole="adjustable"
      accessibilityLabel="Seek"
      accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]}
      onAccessibilityAction={e => {
        if (!onSeek) { return; }
        const step = e.nativeEvent.actionName === 'increment' ? 0.05 : -0.05;
        onSeek(clamp01((ratio || 0) + step), 'end');
      }}
      style={{width: size, height: size, alignItems: 'center', justifyContent: 'center'}}
      {...pan.panHandlers}>
      <Svg
        pointerEvents="none"
        width={size}
        height={size}
        style={{position: 'absolute', left: 0, top: 0}}>
        {ticks}
        <Circle
          cx={center}
          cy={center}
          r={ringR}
          fill="none"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth={1}
        />
        <AnimatedCircle
          cx={center}
          cy={center}
          r={ringR}
          fill="none"
          stroke={accent}
          strokeWidth={2.5}
          strokeLinecap="butt"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={anim.interpolate({
            inputRange: [0, 1],
            outputRange: [circumference, 0],
          })}
          transform={`rotate(-90 ${center} ${center})`}
        />
      </Svg>
      {/* Red dot at the progress point, rotated around the dial centre. */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: size,
          height: size,
          transform: [{
            rotate: anim.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', '360deg'],
            }),
          }],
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
      {children}
    </View>
  );
});

export default BauhausProgressRing;
