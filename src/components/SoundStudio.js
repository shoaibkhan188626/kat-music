import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import Svg, {
  Circle,
  Line,
  Polyline,
} from "react-native-svg";

import { EQ_PRESETS } from "../services/equalizer";

import {
  formatFrequency,
  formatGain,
  clampGain,
} from "../services/equalizerUtils";

// Memoised, smoothed EQ curve. Band changes are discrete (+/- steps), so
// the graph must never re-render per frame: static grid, Catmull-Rom sampled
// polyline, coordinates rounded to 0.1dp so identical states produce an
// identical points string and React can bail out. No dynamic SVG animation.
const ResponseCurve = React.memo(function ResponseCurve({state, accent, line}) {
  const width = 300;
  const height = 108;
  const padding = 12;
  const range = Math.max(1, Math.abs(state.minGainMb), Math.abs(state.maxGainMb));
  const bands = state.bands;
  const pts = bands.map((band, index) => ({
    x: padding + index * (width - padding * 2) / Math.max(1, bands.length - 1),
    y: height / 2 - (band.gainMb / range) * (height / 2 - padding),
  }));
  const sampled = [];
  const SAMPLES = 48;
  for (let i = 0; i <= SAMPLES; i++) {
    const pos = (i / SAMPLES) * (pts.length - 1);
    const lo = Math.min(pts.length - 2, Math.floor(pos));
    const t = pos - lo;
    const p0 = pts[Math.max(0, lo - 1)], p1 = pts[lo], p2 = pts[lo + 1], p3 = pts[Math.min(pts.length - 1, lo + 2)];
    const x = p1.x + (p2.x - p1.x) * t;
    const y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t * t +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t * t * t);
    sampled.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      {[12, 54, 96].map(y => (
        <Line key={y} x1={0} y1={y} x2={width} y2={y} stroke={line} strokeDasharray="4 5" />
      ))}
      <Polyline points={sampled.join(" ")} fill="none" stroke={accent} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((point, index) => (
        <Circle key={index} cx={point.x.toFixed(1)} cy={point.y.toFixed(1)} r={4} fill={accent} />
      ))}
    </Svg>
  );
});

export default function SoundStudio({
  theme,
  state,
  busy: operationBusy,
  sessionAvailable = false,
  preset,
  hasCustomProfile,
  onLoad,
  onPreset,
  onBand,
  onRestoreCustom,
  onReset,
}) {
  const accent = theme.primary;
  const busy = operationBusy || !sessionAvailable;

  const buttonStyle = [
    styles.action,
    { borderColor: theme.line },
  ];

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.card,
          borderColor: theme.line,
        },
      ]}
    >
      <Text style={[styles.eyebrow, { color: accent }]}>
        AURELIA / AUDIO
      </Text>

      <Text style={[styles.title, { color: theme.text }]}>
        Sound Studio
      </Text>

      <Text style={[styles.subtitle, { color: theme.dim }]}>
        Fine-tune your listening experience.
      </Text>

      {!sessionAvailable && (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            styles.note,
            {
              color: theme.dim,
              marginBottom: 16,
            },
          ]}
        >
          Start local playback to activate Sound Studio.
          Audio effects are isolated to Aurelia.
        </Text>
      )}

      <View style={styles.presets}>
        {EQ_PRESETS.map(item => {
          const selected = preset === item.id;

          return (
            <Pressable
              key={item.id}
              disabled={busy}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: busy }}
              onPress={() => onPreset(item.id)}
              style={[
                styles.chip,
                {
                  borderColor: selected ? accent : theme.line,
                  opacity: busy ? 0.55 : 1,
                },
              ]}
            >
              <Text
                style={{
                  color: selected ? accent : theme.text,
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}

        {hasCustomProfile && (
          <Pressable
            disabled={busy}
            accessibilityRole="button"
            accessibilityState={{
              selected: preset === "custom",
              disabled: busy,
            }}
            onPress={onRestoreCustom}
            style={[
              styles.chip,
              {
                borderColor: preset === "custom"
                  ? accent
                  : theme.line,
              },
            ]}
          >
            <Text style={{ color: accent, fontSize: 12 }}>
              My Sound
            </Text>
          </Pressable>
        )}
      </View>

      {operationBusy && (
        <ActivityIndicator
          color={accent}
          style={{ marginVertical: 8 }}
        />
      )}

      {!state || !sessionAvailable ? (
        <Pressable
          disabled={busy}
          onPress={onLoad}
          accessibilityRole="button"
          style={buttonStyle}
        >
          <Text style={{ color: accent, fontWeight: "600" }}>
            Load device equalizer
          </Text>
        </Pressable>
      ) : (
        <>
          <View style={styles.statusRow}>
            <Text style={{ color: theme.dim, fontSize: 11 }}>
              {state.bands.length} BANDS
            </Text>

            <Text style={{ color: accent, fontSize: 11 }}>
              {state.enabled ? "ACTIVE" : "BYPASSED"}
            </Text>
          </View>

          <ResponseCurve
            state={state}
            accent={accent}
            line={theme.line}
          />

          {state.bands.map(band => {
            const minus = clampGain(
              band.gainMb - 100,
              state.minGainMb,
              state.maxGainMb,
            );

            const plus = clampGain(
              band.gainMb + 100,
              state.minGainMb,
              state.maxGainMb,
            );

            return (
              <View
                key={band.index}
                style={[
                  styles.bandRow,
                  { borderColor: theme.line },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: theme.text,
                      fontSize: 14,
                      fontWeight: "600",
                    }}
                  >
                    {formatFrequency(band.frequencyHz)}
                  </Text>

                  <Text style={{ color: accent, fontSize: 12 }}>
                    {formatGain(band.gainMb)}
                  </Text>
                </View>

                {[
                  {
                    label: "-",
                    gain: minus,
                    name: "Decrease",
                  },
                  {
                    label: "+",
                    gain: plus,
                    name: "Increase",
                  },
                ].map(action => {
                  const disabled =
                    busy || action.gain === band.gainMb;

                  return (
                    <Pressable
                      key={action.label}
                      disabled={disabled}
                      accessibilityRole="button"
                      accessibilityLabel={
                        `${action.name} ` +
                        formatFrequency(band.frequencyHz)
                      }
                      accessibilityState={{ disabled }}
                      onPress={() =>
                        onBand(band.index, action.gain)
                      }
                      style={[
                        styles.gainButton,
                        {
                          borderColor: theme.line,
                          opacity: disabled ? 0.35 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: theme.text,
                          fontSize: 23,
                        }}
                      >
                        {action.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            );
          })}

          <Pressable
            disabled={busy}
            accessibilityRole="button"
            onPress={onReset}
            style={buttonStyle}
          >
            <Text style={{ color: accent, fontWeight: "600" }}>
              Reset to original
            </Text>
          </Pressable>

          <Text style={[styles.note, { color: theme.dim }]}>
            Manual changes are saved automatically as My Sound.
            The curve shows band gains, not measured audio response.
          </Text>

          {state.scope === "playback-session" && (
            <Text style={[styles.note, { color: theme.dim }]}>
              Dedicated playback session. Audio effects apply
              to Aurelia's local playback.
            </Text>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 12,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
  },
  eyebrow: {
    fontSize: 10,
    letterSpacing: 2,
    fontWeight: "700",
  },
  title: {
    fontSize: 26,
    letterSpacing: -0.7,
    fontWeight: "600",
    marginTop: 6,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 4,
    marginBottom: 16,
  },
  presets: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 16,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 12,
  },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  bandRow: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  gainButton: {
    width: 48,
    height: 48,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  action: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  note: {
    fontSize: 11,
    lineHeight: 17,
    marginTop: 12,
  },
});