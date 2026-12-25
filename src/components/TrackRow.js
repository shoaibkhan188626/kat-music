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
    list,
    isCurrent,
    isFav,
    compact,
    t,
    rightLabel,
    onPress,
    onMenu,
  }) => (
    <Pressable
      onPress={() => onPress(list, track)}
      onLongPress={() => onMenu(track, list)}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: isCurrent
            ? t.accentSoft
            : pressed
            ? t.card2
            : "transparent",
          minHeight: compact ? 60 : 72,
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`More options for ${track.title}`}
        onPress={() => onMenu(track, list)}
        style={({ pressed }) => [
          styles.menuButton,
          { opacity: pressed ? 0.5 : 1 },
        ]}
      >
        <Icon name="dots" size={20} color={t.dim} />
      </Pressable>
    </Pressable>
  ),
);

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    marginBottom: 3,
  },
  menuButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  rowNum: {
    width: 24,
    fontWeight: "500",
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 8,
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
