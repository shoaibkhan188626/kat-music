// The shared request cache owns its timeout. Each query has its own UI lifetime.
import {loadSaved} from "../features/online/savedSongs";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { searchYtMusicPage, peekSearchCache } from "../features/online/ytMusic";
import { fmt } from "../utils/formatters";
import { BAUHAUS_RED } from "../theme/tokens";

const DEBOUNCE_MS = 180;

export default function OnlineSearchSection(props) {
  const {theme: t, query, next, count, onStart} = props;
  const q = String(query || "").trim();
  return (
    <View>
      {next && (
        <Pressable accessibilityRole="button" onPress={onStart}
          style={[styles.row, {backgroundColor: t.card}]}>
          <Text numberOfLines={1} style={[styles.rowTitle, {color: t.primary}]}>
            Up next ({count}) · {next.title}
          </Text>
        </Pressable>
      )}
      <Results {...props} query={q} key={q.length < 2 ? "saved:" + props.revision : "query:" + q} />
    </View>
  );
}

function Results({query, theme: t, onPressTrack, onQueueTrack}) {
  const [state, setState] = useState({ status: "idle", tracks: [], continuation: null, elapsedMs: null, cached: false });
  const [loadingMore, setLoadingMore] = useState(false);
  const active = useRef(false);
  const loading = useRef(false);
  const saved = query.length < 2;
  useEffect(() => {
    active.current = true;
    let live = true;
    let timer;
    const ready = (page) => {
      if (live) setState({status: "ready", ...page});
    };
    const failed = () => {
      if (live) setState({status: "error", tracks: [], message: saved
        ? "Could not load bookmarks." : "Could not reach YouTube Music. Local songs are still available."});
    };
    setState({status: "loading", tracks: []});
    if (saved) {
      loadSaved().then(tracks => ready({tracks, elapsedMs: null})).catch(failed);
    } else {
      const hit = peekSearchCache(query);
      if (hit) ready({...hit, elapsedMs: 0, cached: true});
      else timer = setTimeout(() => searchYtMusicPage(query).then(ready).catch(failed), DEBOUNCE_MS);
    }
    return () => { active.current = false; live = false; clearTimeout(timer); };
  }, [query, saved]);

  if (state.status === "idle") return null;

  return (
    <View>
      <View style={styles.header}>
        <View style={[styles.marker, { backgroundColor: BAUHAUS_RED }]} />
        <Text style={[styles.section, { color: t.dim }]}>{saved ? "SAVED LINKS" : "YOUTUBE MUSIC"}</Text>
        {state.status === "ready" && state.elapsedMs !== null && (
          <Text style={[styles.note, { color: t.dim }]}>
            {state.cached ? "instant · cached" : `${state.elapsedMs}ms`}
          </Text>
        )}
        {state.status === "loading" && (
          <ActivityIndicator size="small" color={BAUHAUS_RED} />
        )}
      </View>

      {state.status === "error" && (
        <Text style={[styles.note, { color: t.dim }]}>{state.message}</Text>
      )}
      {state.status === "ready" && state.tracks.length === 0 && (
        <Text style={[styles.note, { color: t.dim }]}>
          {saved ? "Search for a song, then tap Save link. Long-press a result to queue it." : "No online matches for this search."}
        </Text>
      )}

      {state.tracks.map((track) => (
        <Pressable
          key={track.id}
          onPress={() => onPressTrack && onPressTrack(track)}
          onLongPress={() => onQueueTrack && onQueueTrack(track)}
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
      {!!state.continuation && (
        <Pressable
          disabled={loadingMore}
          accessibilityRole="button"
          accessibilityLabel="Load more online results"
          onPress={async () => {
            if (loading.current) return;
            loading.current = true;
            setLoadingMore(true);
            try {
              const page = await searchYtMusicPage(query, { continuation: state.continuation });
              if (!active.current) return;
              setState((s) => {
                const seen = new Set(s.tracks.map((x) => x.id));
                return { ...s, tracks: [...s.tracks, ...page.tracks.filter((x) => !seen.has(x.id))], continuation: page.continuation };
              });
            } catch (e) { /* keep current results */ }
            loading.current = false;
            if (active.current) setLoadingMore(false);
          }}
          style={[styles.row, { backgroundColor: t.card, justifyContent: "center" }]}
        >
          <Text style={{ color: BAUHAUS_RED, fontWeight: "800", letterSpacing: 1.5 }}>
            {loadingMore ? "LOADING…" : "LOAD MORE"}
          </Text>
        </Pressable>
      )}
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
