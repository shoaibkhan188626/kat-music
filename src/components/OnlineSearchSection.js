// Online (YouTube Music) results inside Search (AUR-P3-001).
//
// Bauhaus rows matching the local list: square artwork, title,
// artist • duration, red ONLINE marker. Metadata only for now —
// tapping a row explains playback is not wired yet instead of
// pretending to play. Debounced, abortable, and every failure lands
// in a calm inline state so offline search is never disturbed.

import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { searchYtMusic } from "../features/online/ytMusic";
import { fmt } from "../utils/formatters";
import { BAUHAUS_RED } from "../theme/tokens";

const DEBOUNCE_MS = 450;

export default function OnlineSearchSection({ query, theme: t, onPressTrack }) {
  const [state, setState] = useState({ status: "idle", tracks: [] });
  const abortRef = useRef(null);

  useEffect(() => {
    const q = String(query || "").trim();
    if (q.length < 2) {
      setState({ status: "idle", tracks: [] });
      return undefined;
    }
    setState((s) => ({ status: "loading", tracks: s.tracks }));
    const timer = setTimeout(() => {
      if (abortRef.current) abortRef.current.abort();
      const controller =
        typeof AbortController !== "undefined" ? new AbortController() : null;
      abortRef.current = controller;
      searchYtMusic(q, { signal: controller?.signal })
        .then((tracks) => setState({ status: "ready", tracks }))
        .catch((e) => {
          if (e && e.name === "AbortError") return;
          setState({
            status: "error",
            tracks: [],
            message:
              e?.kind === "blocked"
                ? "YouTube Music is blocking this network right now."
                : "Could not reach YouTube Music.",
          });
        });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  if (state.status === "idle") return null;

  return (
    <View>
      <View style={styles.header}>
        <View style={[styles.marker, { backgroundColor: BAUHAUS_RED }]} />
        <Text style={[styles.section, { color: t.dim }]}>YOUTUBE MUSIC</Text>
        {state.status === "loading" && (
          <ActivityIndicator size="small" color={BAUHAUS_RED} />
        )}
      </View>

      {state.status === "error" && (
        <Text style={[styles.note, { color: t.dim }]}>{state.message}</Text>
      )}
      {state.status === "ready" && state.tracks.length === 0 && (
        <Text style={[styles.note, { color: t.dim }]}>
          No online matches for this search.
        </Text>
      )}

      {state.tracks.map((track) => (
        <Pressable
          key={track.id}
          onPress={() => onPressTrack && onPressTrack(track)}
          style={[styles.row, { backgroundColor: t.card }]}
          accessibilityRole="button"
          accessibilityLabel={`${track.title} by ${track.artist}, online result`}
        >
          {track.artwork ? (
            <Image source={{ uri: track.artwork }} style={styles.thumb} />
          ) : (
            <View
              style={[
                styles.thumb,
                styles.thumbFallback,
                { backgroundColor: t.card2 },
              ]}
            />
          )}
          <View style={{ flex: 1 }}>
            <Text
              numberOfLines={1}
              style={[styles.rowTitle, { color: t.text }]}
            >
              {track.title}
            </Text>
            <Text numberOfLines={1} style={[styles.rowSub, { color: t.dim }]}>
              {track.artist}
              {track.duration ? ` • ${fmt(track.duration)}` : ""}
              {track.playsText ? ` • ${track.playsText}` : ""}
            </Text>
          </View>
          <Text style={[styles.onlineTag, { color: BAUHAUS_RED }]}>ONLINE</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 18,
    marginBottom: 8,
  },
  marker: { width: 10, height: 10 },
  section: { fontSize: 12, fontWeight: "700", letterSpacing: 2 },
  note: { fontSize: 13, marginBottom: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 12,
    marginBottom: 8,
  },
  thumb: { width: 52, height: 52, borderRadius: 8 },
  thumbFallback: {},
  rowTitle: { fontSize: 15, fontWeight: "600" },
  rowSub: { fontSize: 13, marginTop: 2 },
  onlineTag: { fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
});
