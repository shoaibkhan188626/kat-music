import React, { useState, useRef } from "react";

import {
  adjustBrightnessValue,
} from "../utils/accessibility";

import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
} from "react-native";

import Svg, {
  Path,
  Circle,
  Defs,
  RadialGradient,
  Stop,
} from "react-native-svg";

import {
  DEFAULT_ACCENT,
  normalizeHex,
  hexToHsv,
  hsvToHex,
  contrastText,
} from "../theme/colors";

const SIZE = 220;
const CENTER = SIZE / 2;
const RADIUS = 100;

const PRESETS = [
  "#D8B978",
  "#7CE7C1",
  "#E2001A",
  "#6495ED",
  "#A78BFA",
  "#F472B6",
  "#F59E0B",
  "#FFFFFF",
];

const SEGMENTS = Array.from({ length: 120 }, (_, i) => {
  const start = i * 3;
  const end = start + 3.3;

  const point = angle => {
    const rad = angle * Math.PI / 180;

    return [
      CENTER + RADIUS * Math.cos(rad),
      CENTER + RADIUS * Math.sin(rad),
    ];
  };

  const a = point(start);
  const b = point(end);

  return {
    color: hsvToHex(start, 1, 1),
    path:
      `M ${CENTER} ${CENTER} ` +
      `L ${a[0]} ${a[1]} ` +
      `A ${RADIUS} ${RADIUS} 0 0 1 ${b[0]} ${b[1]} Z`,
  };
});

export default function AccentPicker({
  value,
  onChange,
  theme,
}) {
  const [hsv, setHsv] = useState(
    () => hexToHsv(value || DEFAULT_ACCENT),
  );

  const hsvRef = useRef(hsv);
  const [hex, setHex] = useState(
    normalizeHex(value) || DEFAULT_ACCENT,
  );

  const [expanded, setExpanded] = useState(false);

  const current = hsvToHex(hsv.h, hsv.s, hsv.v);

  const update = next => {
    hsvRef.current = next;
    setHsv(next);
    setHex(hsvToHex(next.h, next.s, next.v));
  };

  const chooseHex = color => {
    const normalized = normalizeHex(color);

    if (!normalized) {
      return;
    }

    update(hexToHsv(normalized));
  };

  const touchWheel = event => {
    const { locationX, locationY } = event.nativeEvent;

    const x = locationX - CENTER;
    const y = locationY - CENTER;

    const distance = Math.sqrt(x * x + y * y);

    update({
      ...hsvRef.current,
      h: (Math.atan2(y, x) * 180 / Math.PI + 360) % 360,
      s: Math.min(1, distance / RADIUS),
    });
  };

  const adjustBrightness = delta => {
    update({
      ...hsvRef.current,
      v: adjustBrightnessValue(
        hsvRef.current.v,
        delta >= 0 ? "increment" : "decrement",
        Math.abs(delta),
      ),
    });
  };

  const angle = hsv.h * Math.PI / 180;

  return (
    <View style={[
      styles.container,
      {
        backgroundColor: theme.card,
        borderColor: theme.line,
      },
    ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Customize accent colour"
        accessibilityState={{ expanded }}
        onPress={() => {
          if (!expanded) {
            chooseHex(value || DEFAULT_ACCENT);
          }

          setExpanded(previous => !previous);
        }}
        style={styles.header}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.text }]}>
            Accent colour
          </Text>
          <Text style={[styles.subtitle, { color: theme.dim }]}>
            {value || "System default"}
          </Text>
        </View>

        <View style={[
          styles.swatch,
          { backgroundColor: value || theme.primary },
        ]}/>

        <Text style={{ color: theme.dim, fontSize: 20 }}>
          {expanded ? "-" : "+"}
        </Text>
      </Pressable>

      {expanded && (
        <View style={styles.body}>
          <View
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            style={styles.wheel}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={touchWheel}
            onResponderMove={touchWheel}
            onResponderTerminationRequest={() => false}
          >
            <View pointerEvents="none">
              <Svg width={SIZE} height={SIZE}>
                <Defs>
                  <RadialGradient id="wheelWhite">
                    <Stop offset="0%" stopColor="#FFFFFF" />
                    <Stop
                      offset="100%"
                      stopColor="#FFFFFF"
                      stopOpacity={0}
                    />
                  </RadialGradient>
                </Defs>

                {SEGMENTS.map((segment, i) => (
                  <Path
                    key={i}
                    d={segment.path}
                    fill={segment.color}
                  />
                ))}

                <Circle
                  cx={CENTER}
                  cy={CENTER}
                  r={RADIUS}
                  fill="url(#wheelWhite)"
                />

                <Circle
                  cx={CENTER}
                  cy={CENTER}
                  r={RADIUS}
                  fill="#000000"
                  opacity={1 - hsv.v}
                />

                <Circle
                  cx={CENTER + RADIUS * hsv.s * Math.cos(angle)}
                  cy={CENTER + RADIUS * hsv.s * Math.sin(angle)}
                  r={8}
                  fill={current}
                  stroke="#FFFFFF"
                  strokeWidth={3}
                />
              </Svg>
            </View>
          </View>

          <Text style={[styles.label, { color: theme.dim }]}>
            BRIGHTNESS
          </Text>

          <View style={styles.brightness}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Decrease brightness"
              onPress={() => adjustBrightness(-0.05)}
              style={[styles.adjust, { backgroundColor: theme.card2 }]}
            >
              <Text style={{ color: theme.text, fontSize: 24 }}>-</Text>
            </Pressable>

            <View
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel="Accent colour brightness"
              accessibilityValue={{
                min: 0,
                max: 100,
                now: Math.round(hsv.v * 100),
              }}
              accessibilityActions={[
                { name: "increment", label: "Increase brightness" },
                { name: "decrement", label: "Decrease brightness" },
              ]}
              onAccessibilityAction={event => {
                const action = event.nativeEvent.actionName;

                if (action === "increment") {
                  adjustBrightness(0.05);
                } else if (action === "decrement") {
                  adjustBrightness(-0.05);
                }
              }}
              style={{ flex: 1, alignItems: "center" }}
            >
              <Text style={{ color: theme.text, fontWeight: "700" }}>
                {Math.round(hsv.v * 100)}%
              </Text>

              <View style={[
                styles.brightnessTrack,
                { backgroundColor: theme.card2 },
              ]}>
                <View style={{
                  width: `${hsv.v * 100}%`,
                  height: 5,
                  borderRadius: 3,
                  backgroundColor: current,
                }}/>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Increase brightness"
              onPress={() => adjustBrightness(0.05)}
              style={[styles.adjust, { backgroundColor: theme.card2 }]}
            >
              <Text style={{ color: theme.text, fontSize: 24 }}>+</Text>
            </Pressable>
          </View>

          <Text style={[styles.label, { color: theme.dim }]}>
            PRESETS
          </Text>

          <View style={styles.presets}>
            {PRESETS.map(color => (
              <Pressable
                key={color}
                accessibilityRole="button"
                accessibilityLabel={`Select colour ${color}`}
                accessibilityState={{
                  selected: current === color,
                }}
                onPress={() => chooseHex(color)}
                style={[
                  styles.preset,
                  {
                    backgroundColor: color,
                    borderColor:
                      current === color ? theme.text : theme.line,
                  },
                ]}
              />
            ))}
          </View>

          <Text style={[styles.label, { color: theme.dim }]}>
            HEX COLOUR
          </Text>

          <View style={styles.inputRow}>
            <View style={[
              styles.preview,
              { backgroundColor: current },
            ]}/>

            <TextInput
              value={hex}
              onChangeText={text => {
                setHex(text);

                const normalized = normalizeHex(text);

                if (normalized && text.replace(/^#/, "").length === 6) {
                  const next = hexToHsv(normalized);
                  hsvRef.current = next;
                  setHsv(next);
                }
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={7}
              accessibilityLabel="Hexadecimal accent colour"
              style={[
                styles.input,
                {
                  color: theme.text,
                  borderColor: theme.line,
                  backgroundColor: theme.input,
                },
              ]}
            />
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={!normalizeHex(hex)}
            accessibilityState={{
              disabled: !normalizeHex(hex),
            }}
            onPress={() => {
              const normalized = normalizeHex(hex);

              if (normalized) {
                onChange(normalized);
                setExpanded(false);
              }
            }}
            style={[
              styles.apply,
              {
                backgroundColor: current,
                opacity: normalizeHex(hex) ? 1 : 0.4,
              },
            ]}
          >
            <Text style={{
              color: contrastText(current),
              fontWeight: "700",
              fontSize: 15,
            }}>
              Apply colour
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              onChange(null);
              chooseHex(DEFAULT_ACCENT);
              setExpanded(false);
            }}
            style={styles.reset}
          >
            <Text style={{ color: theme.dim }}>
              Reset to default
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  header: {
    minHeight: 68,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  title: {
    fontSize: 15,
    fontWeight: "600",
  },
  subtitle: {
    fontSize: 12,
    marginTop: 4,
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  body: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 12,
  },
  wheel: {
    width: SIZE,
    height: SIZE,
    alignSelf: "center",
  },
  label: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 2,
  },
  brightness: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  adjust: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  brightnessTrack: {
    width: "100%",
    height: 5,
    marginTop: 8,
    borderRadius: 3,
  },
  presets: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  preset: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
  },
  inputRow: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
  },
  preview: {
    width: 48,
    height: 48,
    borderRadius: 12,
  },
  input: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  apply: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  reset: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
});