import React, {useEffect, useRef, useState} from "react";
import {
  Linking, Modal, Pressable, Share, StyleSheet, Text, View, ScrollView, TextInput, Image,
} from "react-native";
import {matchingCopy, directTrack} from "../features/online/nativeSource";
import DownloadQualitySheet, {DownloadIcon} from "./DownloadQualitySheet";
import {loadSaved, toggleSaved} from "../features/online/savedSongs";
import {officialWatchUrl} from "../features/online/trackModel";

function Button({title, onPress, disabled, accent}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={!!disabled}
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

function Session({track, accent, foreground, queue, hasPrevious, beforeOpen, library = [], onNative,
  onClose, onNext, onPrev, onQueue}) {
  const [url, setUrl] = useState("");
  const [showLink, setShowLink] = useState(false);
  const local = React.useMemo(() => matchingCopy(track, library), [track, library]);
  const direct = directTrack(track, url);
  const launching = useRef(false);
  const [options, setOptions] = useState(false);

  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(true);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    loadSaved().then(rows => {
      if (alive.current) setSaved(rows.some(r => r.providerId === track.providerId));
    }).catch(() => { if (alive.current) setNotice("Could not load saved links."); })
      .finally(() => { if (alive.current) setBusy(false); });
    return () => { alive.current = false; };
  }, [track]);

  async function handoff() {
    if (launching.current) return;
    launching.current = true;
    try {
      await beforeOpen(() => alive.current);
      if (!alive.current) return;
      await Linking.openURL(officialWatchUrl(track.providerId));
      if (alive.current) onClose();
    } catch {
      if (alive.current) setNotice("Could not open YouTube Music. Try again.");
    } finally { launching.current = false; }
  }

  function start(item) {
    if (!item || launching.current) return;
    launching.current = true;
    onNative(item);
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


  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{backgroundColor:"#0C0C0F"}} contentContainerStyle={s.screen}>
        <View style={s.controls}>
          <Text style={s.meta}>YouTube · {queue.length} queued</Text>
          <Button title="Close" onPress={onClose} />
        </View>
        {!!track.artwork && <Image source={{uri:track.artwork}} style={{width:180,height:180,borderRadius:90,alignSelf:"center"}} />}
        <View style={s.controls}>
          <Text numberOfLines={2} style={[s.now, {flex: 1}]}>{track.title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Offline listening options"
            onPress={() => setOptions(true)} style={[s.button,{minWidth:48}]}>
            <DownloadIcon color={accent} />
          </Pressable>
        </View>
        {options && <DownloadQualitySheet track={track} accent={accent} foreground={foreground}
          close={() => setOptions(false)} openMusic={handoff} />}
        <Text numberOfLines={1} style={s.meta}>{track.artist}</Text>
        {local && <Button title="Play matching device file" accent={accent} onPress={() => start(local)} />}
        <Button title="Open in YouTube Music" onPress={handoff} />
        <Button title={showLink ? "Hide audio link" : "Use my own audio link"} onPress={() => setShowLink(v => !v)} />
        {showLink && <View>
          <Text style={s.meta}>Public HTTPS audio you can stream and save. Playback adds the file to your queue.</Text>
          <TextInput style={{color:"white",minHeight:48}} keyboardType="url" autoCapitalize="none"
            autoCorrect={false} accessibilityLabel="Direct audio URL" value={url} onChangeText={setUrl}
            placeholder="https://example.org/song.mp3" placeholderTextColor="#999" />
          <Button title="Play in Aurelia" accent={accent} disabled={!direct} onPress={() => start(direct)} />
        </View>}
        <View style={s.controls}>
          <Button title="Previous" disabled={!hasPrevious} onPress={onPrev} />
          <Button title="+ Queue" onPress={() => onQueue(track)} />
          <Button title="Next" disabled={!queue.length} onPress={onNext} />
        </View>
        <View style={s.controls}>
          <Button title={saved ? "Unsave" : "Save link"} disabled={busy} accent="#FF857A" onPress={bookmark} />
          <Button title="Share link" onPress={() => Share.share({message: officialWatchUrl(track.providerId)})
            .catch(() => { if (alive.current) setNotice("Could not share this song."); })} />
        </View>
        {!!notice && <Text style={s.meta}>{notice}</Text>}
      </ScrollView>
    </Modal>
  );
}
const s = StyleSheet.create({
  screen: {flexGrow: 1, backgroundColor: "#0C0C0F", padding: 16, justifyContent: "center"},
  controls: {flexDirection: "row", alignItems: "center", justifyContent: "space-between"},
  button: {minHeight: 48, paddingHorizontal: 6, justifyContent: "center", alignItems: "center", flexShrink: 1},
  now: {fontSize: 22, fontWeight: "700", color: "white", marginTop: 12},
  meta: {fontSize: 14, color: "#C7C7CF", marginVertical: 5},
});
