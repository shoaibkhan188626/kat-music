import React from "react";
import {
  Pressable,
  Text,
  View,
  StyleSheet,
} from "react-native";
import Icon from "../icons";
import { ArtworkImage } from "./ArtworkComponents";
import { fmt } from "../utils/formatters";

// Module-level row: stable component identity, so list rows (and their
// artwork) never remount when App re-renders.
const TrackRow = React.memo(
  ({
    track,
    index,
    isCurrent,
    isFav,
    compact,
    t,
    rightLabel,
    onPress,
    onMenu,
  }) => (
    <Pressable
      onPress={onPress}
      onLongPress={onMenu}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: isCurrent
            ? "rgba(124,231,193,0.07)"
            : pressed
            ? t.card2
            : "transparent",
          height: compact ? 54 : 62,
        },
      ]}
    >
      <Text style={[styles.rowNum, { color: isCurrent ? t.primary : t.dim }]}>
        {String(index + 1).padStart(2, "0")}
      </Text>
      <ArtworkImage
        uri={track.artwork}
        style={styles.thumb}
        iconSize={22}
        fallbackBg={t.card2}
        iconColor={t.dim}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={1}
          style={[styles.rowTitle, { color: isCurrent ? t.primary : t.text }]}
        >
          {track.title}
        </Text>
        <Text numberOfLines={1} style={[styles.rowSub, { color: t.dim }]}>
          {track.artist} • {track.album}
        </Text>
      </View>
      {isFav && <Icon name="heart" size={16} color={t.primary} />}
      <Text style={[styles.rowDur, { color: t.dim }]}>
        {rightLabel || fmt(track.duration)}
      </Text>
      <Pressable hitSlop={10} onPress={onMenu} style={{ padding: 4 }}>
        <Icon name="dots" size={20} color={t.dim} />
      </Pressable>
    </Pressable>
  ),
);

const styles = StyleSheet.create({
  row: {
    height: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    marginBottom: 2,
  },
  rowNum: {
    width: 28,
    fontWeight: "800",
    fontSize: 13,
  },
  thumb: {
    width: 46,
    height: 46,
    borderRadius: 10,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  rowSub: {
    fontSize: 13,
    marginTop: 2,
  },
  rowDur: {
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
});

export default TrackRow;
