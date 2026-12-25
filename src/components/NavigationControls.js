import React, { useRef } from "react";
import {
  Animated,
  Pressable,
  View,
  Text,
  StyleSheet,
} from "react-native";
import Icon from "../icons";
import LineIcon from "./LineIcons";
import { NAV } from "../theme/tokens";
import { alphaColor } from "../theme/colors";

const GlassButton = React.memo(
  ({ icon, iconSize = 24, iconColor = "#fff", style, onPress, children }) => {
    const scale = useRef(new Animated.Value(1)).current;
    const springTo = (v) =>
      Animated.spring(scale, {
        toValue: v,
        useNativeDriver: true,
        tension: 180,
        friction: 12,
      }).start();
    return (
      <Pressable
        onPress={onPress}
        onPressIn={() => springTo(0.92)}
        onPressOut={() => springTo(1)}
      >
        <Animated.View style={[style, { transform: [{ scale }] }]}>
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
  <View style={[styles.bottomNav, style]}>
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
    fontSize: 11,
    letterSpacing: 0.15,
  },
});

export { GlassButton, BottomNav };
