import React from "react";
import {Image, Pressable, SectionList, StyleSheet, Text, View} from "react-native";
import {groupHistory} from "../features/history/playHistory";

// YT Music style history: grouped Today / Yesterday / Earlier, artwork rows,
// online entries carry a red ONLINE marker. Tap replays, long-press queues.
const HistorySection = ({entries, t, onPlay, onQueue, onClear}) => {
  const sections = groupHistory(entries);
  if (!sections.length) {
    return (
      <View style={styles.empty}>
        <Text style={[styles.emptyTitle, {color: t.text}]}>Nothing here yet</Text>
        <Text style={{color: t.dim}}>Songs you play, local or online, will appear here.</Text>
      </View>
    );
  }
  return (
    <SectionList
      sections={sections}
      keyExtractor={(item) => item.entryId}
      stickySectionHeadersEnabled={false}
      renderSectionHeader={({section}) => (
        <View style={styles.head}>
          <Text style={[styles.headTitle, {color: t.text}]}>{section.title}</Text>
          {section.key === "today" && onClear ? (
            <Pressable onPress={onClear} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear history">
              <Text style={styles.clear}>Clear history</Text>
            </Pressable>
          ) : null}
        </View>
      )}
      renderItem={({item}) => (
        <Pressable
          onPress={() => onPlay && onPlay(item)}
          onLongPress={() => onQueue && onQueue(item)}
          accessibilityRole="button"
          accessibilityLabel={`Play ${item.title} by ${item.artist}`}
          style={({pressed}) => [styles.row, {opacity: pressed ? 0.65 : 1}]}>
          {item.artwork ? (
            <Image source={{uri: item.artwork}} style={styles.art} />
          ) : (
            <View style={[styles.art, styles.artFallback]} />
          )}
          <View style={styles.meta}>
            <Text numberOfLines={1} style={[styles.title, {color: t.text}]}>{item.title}</Text>
            <Text numberOfLines={1} style={[styles.artist, {color: t.dim}]}>
              {item.artist}{item.album ? ` • ${item.album}` : ""}
            </Text>
          </View>
          {item.source !== "local" ? <Text style={styles.online}>ONLINE</Text> : null}
        </Pressable>
      )}
    />
  );
};

const styles = StyleSheet.create({
  empty: {padding: 24, gap: 6},
  emptyTitle: {fontSize: 18, fontWeight: "800"},
  head: {flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 22, paddingBottom: 8},
  headTitle: {fontSize: 20, fontWeight: "800"},
  clear: {color: "#E5322D", fontSize: 13, fontWeight: "700"},
  row: {flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 8},
  art: {width: 56, height: 56, borderRadius: 6},
  artFallback: {backgroundColor: "#1A1A1A"},
  meta: {flex: 1, minWidth: 0, marginLeft: 12},
  title: {fontSize: 15, fontWeight: "700"},
  artist: {fontSize: 13, marginTop: 2},
  online: {color: "#E5322D", fontSize: 10, fontWeight: "800", letterSpacing: 1, marginLeft: 8},
});

export default HistorySection;
