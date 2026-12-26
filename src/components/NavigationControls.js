import React, { useEffect, useRef } from "react";
import useReducedMotion from "../hooks/useReducedMotion";
import {
  MIN_TOUCH_TARGET,
  iconAccessibilityLabel,
} from "../utils/accessibility";
import {
  Animated,
  Pressable,
  Vibration,
  View,
  Text,
  StyleSheet,
} from "react-native";
import Icon from "../icons";
import LineIcon from "./LineIcons";
import { NAV } from "../theme/tokens";
import { alphaColor } from "../theme/colors";

const GlassButton = React.memo(
  ({
    icon,
    iconSize = 24,
    iconColor = "#fff",
    style,
    onPress,
    children,
    accessibilityLabel,
    accessibilityHint,
    accessibilityState,
    disabled = false,
    motion,
    pressScale = 0.92,
    haptic = false,
  }) => {
    const scale = useRef(new Animated.Value(1)).current;
    const travel = useRef(new Animated.Value(0)).current;
    const spin = useRef(new Animated.Value(0)).current;
    const spinTarget = useRef(0);
    const reducedMotion = useReducedMotion();

    useEffect(() => {
      if (reducedMotion || disabled) {
        scale.stopAnimation();
        scale.setValue(1);
      }

      return () => scale.stopAnimation();
    }, [reducedMotion, disabled, scale]);

    const springTo = value => {
      scale.stopAnimation();

      if (reducedMotion || disabled) {
        scale.setValue(1);
        return;
      }

      Animated.spring(scale, {
        toValue: value,
        useNativeDriver: true,
        tension: 180,
        friction: 12,
      }).start();
    };
    const runMotion = () => {
      if (haptic) Vibration.vibrate(8);
      if (!motion || reducedMotion) return;
      if (motion === "travel-next" || motion === "travel-prev") {
        const dir = motion === "travel-next" ? 1 : -1;
        Animated.sequence([
          Animated.timing(travel, {toValue: 12 * dir, duration: 110, useNativeDriver: true}),
          Animated.spring(travel, {toValue: 0, useNativeDriver: true, speed: 20, bounciness: 6}),
        ]).start();
      } else if (motion === "rotate180" || motion === "rotate360") {
        spinTarget.current += motion === "rotate180" ? 180 : 360;
        Animated.timing(spin, {
          toValue: spinTarget.current, duration: 320, useNativeDriver: true,
        }).start();
      } else if (motion === "hop") {
        Animated.sequence([
          Animated.timing(travel, {toValue: -6, duration: 90, useNativeDriver: true}),
          Animated.spring(travel, {toValue: 0, useNativeDriver: true, speed: 22, bounciness: 8}),
        ]).start();
      }
    };
    const motionTransform = motion === "hop"
      ? [{translateY: travel}]
      : motion && motion.startsWith("travel")
        ? [{translateX: travel}]
        : motion && motion.startsWith("rotate")
          ? [{rotate: spin.interpolate({inputRange: [0, 360], outputRange: ["0deg", "360deg"]})}]
          : [];
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          accessibilityLabel ||
          iconAccessibilityLabel(icon)
        }
        accessibilityHint={accessibilityHint}
        accessibilityState={{
          ...accessibilityState,
          disabled,
        }}
        disabled={disabled}
        onPress={() => { runMotion(); if (onPress) onPress(); }}
        onPressIn={() => springTo(reducedMotion ? 1 : pressScale)}
        onPressOut={() => springTo(1)}
        style={{
          minWidth: MIN_TOUCH_TARGET,
          minHeight: MIN_TOUCH_TARGET,
          alignItems: "center",
          justifyContent: "center",
          opacity: disabled ? 0.45 : 1,
        }}
      >
        <Animated.View style={[style, { transform: [{ scale }, ...motionTransform] }]}>
          {children || <Icon name={icon} size={iconSize} color={iconColor} />}
        </Animated.View>
      </Pressable>
    );
  },
);

const BottomNav = React.memo(({
  active,
  color = "#F5F2EB",
  dim = "#B3AFA7",
  accentColor = "#D8B978",
  onSelect,
  style,
}) => (
  <View
    accessibilityRole="tablist"
    style={[styles.bottomNav, style]}
  >
    {NAV.map(([label, icon]) => {
      const selected = active === label;
      const foreground = selected ? accentColor : dim;

      return (
        <Pressable
          key={label}
          accessibilityRole="tab"
          accessibilityLabel={label}
          accessibilityState={{ selected }}
          onPress={() => onSelect(label)}
          style={({ pressed }) => [
            styles.navItem,
            { opacity: pressed ? 0.65 : 1 },
          ]}
        >
          <View
            style={[
              styles.navIndicator,
              {
                backgroundColor: selected
                  ? accentColor
                  : "transparent",
              },
            ]}
          />

          <View
            style={[
              styles.navIcon,
              selected && {
                backgroundColor: alphaColor(accentColor, 0.12),
              },
            ]}
          >
            <LineIcon
              name={icon}
              size={23}
              color={foreground}
              accent={foreground}
            />
          </View>

          <Text
            numberOfLines={1}
            style={[
              styles.navLabel,
              {
                color: selected ? color : dim,
                fontWeight: selected ? "700" : "500",
              },
            ]}
          >
            {label}
          </Text>
        </Pressable>
      );
    })}
  </View>
));

const styles = StyleSheet.create({
  bottomNav: {
    minHeight: 72,
    flexDirection: "row",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingBottom: 5,
  },
  navItem: {
    flex: 1,
    minHeight: 64,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    position: "relative",
  },
  navIndicator: {
    position: "absolute",
    top: 0,
    width: 22,
    height: 2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  navIcon: {
    width: 46,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  navLabel: {
    fontSize: 12,
    letterSpacing: 0.1,
  },
});

export { GlassButton, BottomNav };
