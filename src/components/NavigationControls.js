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

const BottomNav = ({
  active,
  color = "#FFFFFF",
  dim = "#B4B4B8",
  onSelect,
  style,
}) => (
  <View style={[styles.bottomNav, style]}>
    {NAV.map(([label, icon, accent]) => (
      <Pressable
        key={label}
        accessibilityRole="tab"
        accessibilityState={{ selected: active === label }}
        onPress={() => onSelect(label)}
        style={styles.navItem}
      >
        <LineIcon name={icon} size={24} color={color} accent={accent} />
        <Text
          style={[styles.navLabel, { color: active === label ? color : dim }]}
        >
          {label === "Playlists" ? "Playlist" : label}
        </Text>
      </Pressable>
    ))}
  </View>
);

const styles = StyleSheet.create({
  bottomNav: {
    height: 68,
    flexDirection: "row",
    borderTopWidth: 1,
    paddingHorizontal: 8,
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  navLabel: {
    fontSize: 11,
  },
});

export { GlassButton, BottomNav };
