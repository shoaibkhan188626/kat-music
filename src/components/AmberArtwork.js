import React from 'react';
import Svg, {Circle, Rect} from 'react-native-svg';

// Fallback cover from the Bauhaus Player design, shown when a track has no art.
// The viewBox uses the design file's own coordinates.
export default function AmberArtwork({size}) {
  return (
    <Svg width={size} height={size} viewBox="57 167 276 276">
      <Rect x={57} y={167} width={276} height={276} fill="#1F0E02" />
      <Circle cx={222} cy={292} r={95} fill="#B35C12" />
      <Circle cx={108} cy={394} r={107} fill="#3B1C04" />
      <Rect x={217} y={378} width={40} height={9} fill="#B35C12" />
      <Rect x={57} y={345} width={276} height={34} fill="#1D4ED8" />
      <Circle cx={262} cy={427} r={55} fill="#F2C200" />
      <Circle cx={308} cy={192} r={55} fill="#E2001A" />
      <Circle cx={195} cy={305} r={10} fill="#000000" />
    </Svg>
  );
}
