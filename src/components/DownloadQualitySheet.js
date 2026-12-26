import React, {useRef, useState} from 'react';
import {
  Modal, PanResponder, Pressable, ScrollView, StyleSheet, Switch,
  Text, View, useWindowDimensions,
} from 'react-native';
import Svg, {Path} from 'react-native-svg';
import {ArtworkImage} from './ArtworkComponents';
import {alphaColor} from '../theme/colors';

export const formats = [
  ['aac64', 'Data saver', 'AAC', 64],
  ['aac128', 'Standard', 'AAC', 128],
  ['aac256', 'High', 'AAC', 256],
  ['mp3320', 'Very high', 'MP3', 320],
  ['flac', 'Lossless', 'FLAC', 0],
  ['original', 'Original', 'Source file', 0],
];

function fileSize(bytes, rate, seconds) {
  if (Number.isFinite(bytes) && bytes > 0) {
    return (bytes / 1e6).toFixed(1) + ' MB';
  }
  return rate && seconds > 0
    ? '≈ ' + (seconds * rate / 8000).toFixed(1) + ' MB'
    : '—';
}

export function DownloadIcon({color}) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" fill="none"
        stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// An authorised provider can supply offers keyed by format and a queue handler.
// With no provider the sheet edits preferences only. Never invent a FLAC source.
export default function QualitySheet({track, accent, preferred, onPreference, close,
  offers, onDownload, onCancel, openMusic, localCopy, foreground = "#101013"}) {
  const {height} = useWindowDimensions();
  const seconds = Math.max(0, Math.floor(Number(track.duration) || 0));
  const canDownload = typeof onDownload === 'function' && !!offers;
  const rows = openMusic ? [] : canDownload
    ? formats.filter(([id]) => offers[id] && (id !== 'flac' || offers[id].lossless === true))
    : formats.slice(0, 5);
  const [choice, choose] = useState(() =>
    [preferred, 'original', 'aac256', rows[0]?.[0]].find(key => rows.some(([id]) => id === key)));
  const [remember, setRemember] = useState(Boolean(preferred));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const submitting = useRef(false);
  const dismiss = () => { if (!submitting.current) close(); else onCancel?.(); };
  const drag = React.useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && g.dy > Math.abs(g.dx),
    onPanResponderRelease: (_, g) => {
      if (!submitting.current && (g.dy > 65 || (g.dy > 20 && g.vy > 0.8))) close();
    },
  }), [close]);
  const selected = rows.find(([id]) => id === choice);
  const size = selected && fileSize(offers?.[choice]?.bytes, selected[3], seconds);
  const local = /^(content:|file:|\/)/i.test(String(track.url || track.uri || ''));
  const label = localCopy ? 'Export to Downloads' : openMusic ? 'Open YouTube Music' : canDownload
    ? 'Download' + (size && size !== '—' ? ' · ' + size : '')
    : remember ? 'Save preference' : preferred ? 'Clear preference' : 'Done';
  async function apply() {
    if (submitting.current) return;
    if (openMusic) {
      submitting.current = true;
      try { await openMusic(); close(); }
      catch { submitting.current = false; setError('Could not open YouTube Music.'); }
      return;
    }
    if (!selected) return;
    submitting.current = true;
    setBusy(true);
    try {
      if (canDownload) await onDownload(track, choice, offers[choice]);
      if (!localCopy) onPreference(remember ? choice : null);
      close();
    } catch (e) {
      submitting.current = false;
      setBusy(false);
      setError(e.message || 'Could not save the file.');
    }
  }
  return (
    <Modal transparent visible animationType="slide" onRequestClose={dismiss}>
      <View style={s.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss}
          accessibilityRole="button" accessibilityLabel="Dismiss download options" />
        <View style={[s.sheet, {maxHeight: height * 0.91}]}>
          <View {...drag.panHandlers}>
            <View style={s.handle} />
            <View style={s.row}>
              <Text accessibilityRole="header" style={[s.heading, s.grow]}>{openMusic ? "Offline listening" : "Download quality"}</Text>
              <Pressable accessibilityLabel="Close" accessibilityRole="button"
                style={s.icon} onPress={dismiss}><Text style={s.cross}>×</Text></Pressable>
            </View>
          </View>
          <ScrollView style={s.scroll} contentContainerStyle={s.content}>
            <View style={[s.row, s.track]}>
              <ArtworkImage uri={track.artwork} style={s.art} />
              <View style={s.grow}>
                <Text numberOfLines={1} style={s.name}>{track.title}</Text>
                <Text numberOfLines={2} style={s.meta}>
                  {[track.artist, seconds ? Math.floor(seconds / 60) + ':' +
                    String(seconds % 60).padStart(2, '0') : '', local && 'On device']
                    .filter(Boolean).join('  ·  ')}
                </Text>
              </View>
            </View>
            {!canDownload && !openMusic && <Text style={s.note}>
              Already on this device. Choose your preference for future files. Sizes are estimates.
            </Text>}
            {openMusic && <Text style={s.note}>With YouTube Music Premium, open the song and tap Download there if available. Offline audio stays in YouTube Music. Choose its quality in that app.</Text>}
            {canDownload && <Text style={s.note}>{localCopy
              ? 'Available offline in Aurelia. Export is optional; no export is needed to listen.'
              : 'Files are saved unchanged. Quality labels reflect the links you supplied.'}</Text>}
            {!openMusic && !rows.length && <Text style={s.note}>No downloads available for this track.</Text>}
            {rows.map(([id, name, codec, rate]) => {
              const active = choice === id;
              const detail = rate ? rate + ' kbps' : id === 'original' ? 'Unchanged' : offers?.[id]?.resolution || 'When available';
              return (
                <Pressable key={id} accessibilityRole="radio"
                  accessibilityState={{checked: active}} disabled={busy}
                  onPress={() => { choose(id); if (!canDownload) setRemember(true); }}
                  style={[s.row, s.option, active && {
                    borderColor: accent, backgroundColor: alphaColor(accent, 0.11),
                  }]}>
                  <View style={[s.radio, active && {borderColor: accent}]}>
                    {active && <View style={[s.dot, {backgroundColor: accent}]} />}
                  </View>
                  <View style={s.grow}>
                    <Text style={s.name}>{name}{canDownload && offers[id].original === true
                      ? <Text style={[s.badge, {color: accent}]}>  ORIGINAL</Text> : null}</Text>
                    <Text style={s.meta}>{codec} · {detail}</Text>
                  </View>
                  <Text style={s.size}>{fileSize(offers?.[id]?.bytes, rate, seconds)}</Text>
                </Pressable>
              );
            })}
            {!!selected && !localCopy && <View style={[s.row, s.remember]}>
              <Text style={[s.label, s.grow]}>Remember my choice</Text>
              <Switch value={remember} disabled={busy} onValueChange={setRemember}
                trackColor={{true: accent, false: '#49494E'}} thumbColor="#FFFFFF"
                accessibilityLabel="Remember my choice" />
            </View>}
            {error && <Text accessibilityRole="alert" style={s.note}>{error}</Text>}
            {(!!selected || !!openMusic) && <Pressable accessibilityRole="button" disabled={busy}
              onPress={apply} style={[s.row, s.action, {backgroundColor: accent}]}>
              {canDownload && <DownloadIcon color={foreground} />}
              <Text style={[s.actionText,{color:foreground}]}>{busy ? 'Saving…' : label}</Text>
            </Pressable>}
            {busy && onCancel && <Pressable style={s.action} accessibilityRole="button" onPress={onCancel}>
              <Text style={s.label}>Cancel download</Text>
            </Pressable>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', gap: 12},
  grow: {flex: 1},
  titleRow: {alignSelf: 'stretch', marginTop: 10, paddingLeft: 60},
  title: {flex: 1, marginTop: 0, alignSelf: 'center'},
  icon: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center'},
  overlay: {flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.48)'},
  sheet: {backgroundColor: '#101013', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18},
  handle: {alignSelf: 'center', width: 44, height: 4, borderRadius: 2, backgroundColor: '#66666B', marginVertical: 12},
  heading: {color: 'white', fontSize: 25, fontWeight: '700', letterSpacing: -0.6},
  cross: {color: 'white', fontSize: 26, textAlign: 'center', width: 34, lineHeight: 34, borderRadius: 17, backgroundColor: '#313135'},
  scroll: {flexShrink: 1},
  content: {paddingBottom: 24},
  track: {paddingVertical: 14, borderBottomWidth: 1, borderColor: '#353539', marginBottom: 8},
  art: {width: 58, height: 58, borderRadius: 9},
  name: {color: '#FAFAFB', fontWeight: '600', fontSize: 17},
  meta: {color: '#B7B7BF', fontSize: 13, marginTop: 3},
  note: {color: '#C9C9D0', fontSize: 14, marginVertical: 8},
  option: {minHeight: 60, padding: 10, borderWidth: 1, borderColor: 'transparent', borderRadius: 14},
  radio: {width: 21, height: 21, borderRadius: 11, borderColor: '#96969D', borderWidth: 2, alignItems: 'center', justifyContent: 'center'},
  dot: {width: 11, height: 11, borderRadius: 6},
  badge: {fontSize: 11, fontWeight: '700'},
  size: {color: '#E5E5E8', fontSize: 14, fontVariant: ['tabular-nums']},
  remember: {minHeight: 62, borderTopWidth: 1, borderColor: '#353539', marginTop: 10},
  label: {color: 'white', fontSize: 16},
  action: {minHeight: 54, justifyContent: 'center', padding: 10, borderRadius: 28},
  actionText: {color: '#101013', fontWeight: '700', fontSize: 17, flexShrink: 1},
});
