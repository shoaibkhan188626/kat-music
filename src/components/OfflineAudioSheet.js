import React, {useRef, useState} from "react";
import {Modal, NativeModules, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from "react-native";
import DownloadQualitySheet, {formats} from "./DownloadQualitySheet";
import {offlineTrack, validFileLink} from "../features/downloads/offlineAudio";

export default function OfflineAudioSheet({onClose, onSave, accent, foreground, preferred, onPreference}) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [extra, setExtra] = useState(false);
  const [versions, setVersions] = useState({});
  const [offers, setOffers] = useState(null);
  const completed = useRef(false);
  const {AureliaOffline, KatLibrary} = NativeModules;
  function review() {
    const links = extra ? {...versions, original:url} : {original:url};
    const choices = {};
    for (const [id, link] of Object.entries(links)) {
      if (!link.trim()) continue;
      if (!validFileLink(link)) return setError("Use direct HTTPS audio files. YouTube links open in YouTube Music.");
      choices[id] = {link:link.trim(), lossless:id === "flac", resolution:"Supplied file"};
    }
    if (!Object.keys(choices).length) return setError("Paste a direct audio link.");
    setError("");
    setOffers(choices);
  }

  async function download(_track, _choice, offer) {
    if (!AureliaOffline) throw new Error("Install the updated Android build first.");
    const file = await AureliaOffline.download(offer.link, _choice);
    const metadata = await KatLibrary.readAudioMetadata(file.path).catch(() => ({}));
    const item = offlineTrack(file, metadata || {}, title);
    onSave(item);
    completed.current = true;
  }

  if (offers) return (
    <DownloadQualitySheet track={{title:title.trim() || "Audio file",artist:"Direct download"}}
      accent={accent} foreground={foreground} preferred={preferred} onPreference={onPreference}
      offers={offers} onDownload={download} onCancel={() => AureliaOffline?.cancel()}
      close={() => completed.current ? onClose() : setOffers(null)} />
  );
  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose}>
      <View style={s.wrap}>
        <ScrollView keyboardShouldPersistTaps="handled" style={s.sheet} contentContainerStyle={{padding: 22}}>
          <Text style={s.heading}>Download audio</Text>
          <Text style={s.note}>Use a direct link to audio you own or have permission to save. Maximum 256 MB.</Text>
          <TextInput style={s.input} value={url} onChangeText={setUrl}
            autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://…/song.flac"
            accessibilityLabel="Direct audio file URL" placeholderTextColor="#ABABB1" />
          <TextInput style={s.input} value={title} onChangeText={setTitle}
            placeholder="Title (optional)" accessibilityLabel="Song title" placeholderTextColor="#ABABB1" />
          <Pressable accessibilityRole="button" style={s.action} onPress={() => setExtra(!extra)}>
            <Text style={[s.label, {color:accent}]}>{extra ? "Use original only" : "+ Add alternate quality links"}</Text>
          </Pressable>
          {extra && formats.slice(0,5).map(([id, name, codec, rate]) => (
            <TextInput key={id} style={s.input} value={versions[id] || ""}
              onChangeText={text => setVersions(v => ({...v, [id]:text}))}
              autoCapitalize="none" autoCorrect={false} keyboardType="url"
              accessibilityLabel={name + " direct file URL"}
              placeholder={name + " · " + codec + (rate ? " " + rate + " kbps" : "")}
              placeholderTextColor="#ABABB1" />
          ))}
          <Text style={s.note}>Audio stays inside Aurelia in its original format. No public file is needed for offline listening.</Text>
          {!!error && <Text accessibilityRole="alert" style={s.note}>{error}</Text>}
          <Pressable accessibilityRole="button" onPress={review} style={[s.action,{backgroundColor:accent}]}>
            <Text style={[s.label,{color:foreground}]}>Choose quality</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onClose} style={s.action}>
            <Text style={s.label}>Close</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  wrap:{flex:1,justifyContent:"flex-end",backgroundColor:"#0009"},
  sheet:{backgroundColor:"#121216",borderTopLeftRadius:24,borderTopRightRadius:24,flexGrow:0,maxHeight:"90%"},
  heading:{color:"white",fontWeight:"700",fontSize:26},
  label:{color:"white",fontWeight:"700",fontSize:16},
  note:{color:"#C6C6CE",fontSize:15,marginVertical:12},
  input:{backgroundColor:"#26262B",color:"white",padding:14,borderRadius:12,marginBottom:14},
  action:{minHeight:48,justifyContent:"center",alignItems:"center",borderRadius:24,marginTop:6},
});
