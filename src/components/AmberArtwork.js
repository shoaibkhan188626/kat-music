import React from 'react';
import Svg, {Circle, Rect} from 'react-native-svg';

// Bauhaus geometric fallback cover (reference panel): cream ground, red
// disc, black semicircle, yellow band, vertical stripes. Shown ONLY when
// a track has no album art; real artwork always wins.
export default function AmberArtwork({size}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 276 276">
      <Rect x={0} y={0} width={276} height={276} fill="#EDE3D0" />
      <Rect x={0} y={108} width={54} height={112} fill="#E8A812" />
      {[66, 78, 90, 102, 114].map(x => (
        <Rect key={x} x={x} y={0} width={4} height={108} fill="#141414" />
      ))}
      <Circle cx={198} cy={84} r={58} fill="#D92315" />
      <Circle cx={112} cy={196} r={86} fill="#141414" />
      <Rect x={112} y={220} width={84} height={56} fill="#EDE3D0" />
      <Rect x={196} y={220} width={80} height={56} fill="#141414" />
      <Rect x={0} y={220} width={54} height={56} fill="#141414" />
    </Svg>
  );
}
