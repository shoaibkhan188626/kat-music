import React from "react";
import {Pressable, StyleSheet, Text, View} from "react-native";
// Car mode: huge targets, minimal glance time. Bauhaus black/red.
const CarMode = ({track, playing, onToggle, onNext, onPrev, onClose}) => (
  <View style={styles.wrap}>
    <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Exit car mode">
      <Text style={styles.closeText}>EXIT</Text>
    </Pressable>
    <Text numberOfLines={2} style={styles.title}>{track ? track.title : "Nothing playing"}</Text>
    <Text numberOfLines={1} style={styles.artist}>{track ? track.artist : ""}</Text>
    <View style={styles.row}>
      <Pressable onPress={onPrev} style={styles.btn} accessibilityRole="button" accessibilityLabel="Previous">
        <Text style={styles.btnText}>|◀◀</Text>
      </Pressable>
      <Pressable onPress={onToggle} style={[styles.btn, styles.play]} accessibilityRole="button" accessibilityLabel={playing ? "Pause" : "Play"}>
        <Text style={[styles.btnText, styles.playText]}>{playing ? "❚❚" : "▶"}</Text>
      </Pressable>
      <Pressable onPress={onNext} style={styles.btn} accessibilityRole="button" accessibilityLabel="Next">
        <Text style={styles.btnText}>▶▶|</Text>
      </Pressable>
    </View>
  </View>
);
const styles = StyleSheet.create({
  wrap: {flex: 1, backgroundColor: "#000000", alignItems: "center", justifyContent: "center", padding: 24},
  close: {position: "absolute", top: 48, right: 24, padding: 16},
  closeText: {color: "#8A8A8A", fontWeight: "800", letterSpacing: 2},
  title: {color: "#FFFFFF", fontSize: 34, fontWeight: "800", textAlign: "center"},
  artist: {color: "#8A8A8A", fontSize: 20, marginTop: 8, marginBottom: 48},
  row: {flexDirection: "row", alignItems: "center", gap: 24},
  btn: {width: 96, height: 96, borderRadius: 48, borderWidth: 2, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center"},
  play: {width: 128, height: 128, borderRadius: 64, backgroundColor: "#E5322D", borderColor: "#E5322D"},
  btnText: {color: "#FFFFFF", fontSize: 26, fontWeight: "800"},
  playText: {fontSize: 40},
});
export default CarMode;
