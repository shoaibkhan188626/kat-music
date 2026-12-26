import React from "react";
import { Image, Linking, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { BAUHAUS_RED } from "../theme/tokens";

// Official YouTube playback route: handoff to YouTube Music (app if
// installed, web otherwise). No audio extraction, no background
// separation, no fake native playback. Queue/history live in Kat Music.
export default function OfficialOnlinePlayer({ track, queue, onClose, onNext, onPrev, onQueue }) {
  if (!track) return null;
  const openOfficial = async () => {
    const deep = `vnd.youtube.music://watch?v=${track.providerId}`;
    try {
      if (await Linking.canOpenURL(deep)) { await Linking.openURL(deep); return; }
    } catch (e) { /* fall through to web */ }
    Linking.openURL(track.watchUrl).catch(() => {});
  };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.wrap}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close online player">
          <Text style={styles.close}>CLOSE</Text>
        </Pressable>
        {track.artwork ? <Image source={{ uri: track.artwork }} style={styles.art} /> : <View style={[styles.art, styles.artFallback]} />}
        <Text numberOfLines={2} style={styles.title}>{track.title}</Text>
        <Text numberOfLines={1} style={styles.artist}>{track.artist}{track.album ? ` • ${track.album}` : ""}</Text>
        <Text style={styles.online}>ONLINE · YOUTUBE MUSIC</Text>
        <Pressable onPress={openOfficial} style={styles.play} accessibilityRole="button" accessibilityLabel="Play in YouTube Music">
          <Text style={styles.playText}>▶  PLAY IN YOUTUBE MUSIC</Text>
        </Pressable>
        <View style={styles.row}>
          <Pressable onPress={onPrev} style={styles.btn} accessibilityRole="button" accessibilityLabel="Previous online track"><Text style={styles.btnText}>|◀◀</Text></Pressable>
          <Pressable onPress={() => onQueue && onQueue(track)} style={styles.btn} accessibilityRole="button" accessibilityLabel="Add to online queue"><Text style={styles.btnText}>+ QUEUE</Text></Pressable>
          <Pressable onPress={onNext} style={styles.btn} accessibilityRole="button" accessibilityLabel="Next online track"><Text style={styles.btnText}>▶▶|</Text></Pressable>
        </View>
        {!!(queue && queue.length) && (
          <Text style={styles.queueNote}>{queue.length} in online queue · long-press a search result to add</Text>
        )}
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center", padding: 24 },
  close: { position: "absolute", top: 48, right: 24, color: "#8A8A8A", fontWeight: "800", letterSpacing: 2 },
  art: { width: 260, height: 260, borderRadius: 12 },
  artFallback: { backgroundColor: "#1A1A1A" },
  title: { color: "#FFF", fontSize: 26, fontWeight: "800", textAlign: "center", marginTop: 24 },
  artist: { color: "#8A8A8A", fontSize: 16, marginTop: 6 },
  online: { color: BAUHAUS_RED, fontSize: 11, fontWeight: "800", letterSpacing: 2, marginTop: 12 },
  play: { backgroundColor: BAUHAUS_RED, paddingHorizontal: 28, paddingVertical: 16, marginTop: 32 },
  playText: { color: "#FFF", fontWeight: "800", letterSpacing: 1 },
  row: { flexDirection: "row", gap: 16, marginTop: 24 },
  btn: { borderWidth: 1, borderColor: "#333", paddingHorizontal: 18, paddingVertical: 12 },
  btnText: { color: "#FFF", fontWeight: "700" },
  queueNote: { color: "#8A8A8A", marginTop: 20, fontSize: 13 },
});
