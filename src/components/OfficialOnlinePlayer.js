import React, {useEffect, useRef, useState} from "react";
import {
  AppState, Linking, Modal, Pressable, Share, StyleSheet, Text, View, requireNativeComponent,
  UIManager, useWindowDimensions,
} from "react-native";
import DownloadQualitySheet, {DownloadIcon} from "./DownloadQualitySheet";
import {loadSaved, toggleSaved} from "../features/online/savedSongs";
import {officialWatchUrl} from "../features/online/trackModel";

const Player = UIManager.getViewManagerConfig("AureliaYouTube")
  ? requireNativeComponent("AureliaYouTube") : null;

function Button({title, onPress, disabled, accent}) {
  return (
    <Pressable accessibilityRole="button" disabled={!!disabled}
      accessibilityState={{disabled: !!disabled}} onPress={onPress} style={s.button}>
      <Text style={{fontWeight: "700", color: accent || "white", opacity: disabled ? 0.45 : 1}}>
        {title}
      </Text>
    </Pressable>
  );
}

// App keys the modal by queue revision, including repeated copies of the same video.
export default function OfficialOnlinePlayer(props) {
  return props.track ? <Session {...props} /> : null;
}

function Session({track, accent, foreground, queue, hasPrevious, beforeOpen, localPlaying, onPlayed,
  onClose, onNext, onPrev, onQueue}) {
  const {width, height} = useWindowDimensions();
  const [options, setOptions] = useState(false);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(true);
  const wasPlaying = useRef(localPlaying);
  const recorded = useRef(false);
  const alive = useRef(true);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    let live = true;
    alive.current = true;
    const sub = AppState.addEventListener("change", state => {
      if (state !== "active") closeRef.current();
    });
    beforeOpen(() => live).then(() => { if (live) setReady(true); })
      .catch(() => { if (live) setNotice("Could not pause local playback. Close and retry."); });
    loadSaved().then(rows => {
      if (live) setSaved(rows.some(r => r.providerId === track.providerId));
    }).catch(() => { if (live) setNotice("Could not load saved links."); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; alive.current = false; sub.remove(); };
  }, [track, beforeOpen]);
  useEffect(() => {
    if (ready && localPlaying && !wasPlaying.current) closeRef.current();
    wasPlaying.current = localPlaying;
  }, [ready, localPlaying]);

  function handleState({nativeEvent}) {
    if (!alive.current || nativeEvent.videoId !== track.providerId) return;
    if (nativeEvent.state === "playing" && !recorded.current) {
      recorded.current = true;
      onPlayed(track);
    }
    if (nativeEvent.state === "unavailable") setNotice("Try opening this song in YouTube Music.");
  }

  async function bookmark() {
    setBusy(true);
    try {
      const next = await toggleSaved(track);
      if (alive.current) setSaved(next.some(r => r.providerId === track.providerId));
    } catch {
      if (alive.current) setNotice("Could not update saved links.");
    } finally { if (alive.current) setBusy(false); }
  }

  const embed = ready && !!Player && width >= 232 && height >= 540;
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={s.screen}>
        <View style={s.controls}>
          <Text style={s.meta}>YouTube · {queue.length} queued</Text>
          <Button title="Close" onPress={onClose} />
        </View>
        {embed && !options && <Player videoId={track.providerId} onAureliaState={handleState}
          style={{width: width - 32, height: Math.max(200, Math.min(height * 0.4, (width - 32) * 9 / 16))}} />}
        <View style={s.controls}>
          <Text numberOfLines={2} style={[s.now, {flex: 1}]}>{track.title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Offline listening options"
            onPress={() => setOptions(true)} style={[s.button,{minWidth:48}]}>
            <DownloadIcon color={accent} />
          </Pressable>
        </View>
        {options && <DownloadQualitySheet track={track} accent={accent} foreground={foreground}
          close={() => setOptions(false)} openMusic={() => Linking.openURL(officialWatchUrl(track.providerId))} />}
        <Text numberOfLines={1} style={s.meta}>{track.artist}</Text>
        <View style={s.controls}>
          <Button title="Previous" disabled={!hasPrevious} onPress={onPrev} />
          <Button title="+ Queue" onPress={() => onQueue(track)} />
          <Button title="Next" disabled={!queue.length} onPress={onNext} />
        </View>
        <View style={s.controls}>
          <Button title={saved ? "Unsave" : "Save link"} disabled={busy} accent="#FF857A" onPress={bookmark} />
          <Button title="Share link" onPress={() => Share.share({message: officialWatchUrl(track.providerId)})
            .catch(() => { if (alive.current) setNotice("Could not share this song."); })} />
          <Button title="YouTube Music ↗" disabled={!ready}
            onPress={() => Linking.openURL(officialWatchUrl(track.providerId))
              .catch(() => { if (alive.current) setNotice("Could not open YouTube Music."); })} />
        </View>
        {!!notice && <Text style={s.meta}>{notice}</Text>}
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  screen: {flex: 1, backgroundColor: "#0C0C0F", padding: 16, justifyContent: "center"},
  controls: {flexDirection: "row", alignItems: "center", justifyContent: "space-between"},
  button: {minHeight: 48, paddingHorizontal: 6, justifyContent: "center", alignItems: "center", flexShrink: 1},
  now: {fontSize: 22, fontWeight: "700", color: "white", marginTop: 12},
  meta: {fontSize: 14, color: "#C7C7CF", marginVertical: 5},
});
