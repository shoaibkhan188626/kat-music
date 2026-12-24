import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator, Alert, Animated, AppState, BackHandler, FlatList, Image,
  Modal, NativeModules, PanResponder, PermissionsAndroid, Platform, Pressable,
  ScrollView, Share, StatusBar, StyleSheet, Switch, Text, TextInput,
  ToastAndroid, Vibration, View,
} from 'react-native';
import TrackPlayer, {
  AppKilledPlaybackBehavior, Capability, Event, RepeatMode, State,
  useActiveTrack, usePlaybackState, useProgress,
} from 'react-native-track-player';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DocumentPicker from 'react-native-document-picker';
import RNFS from 'react-native-fs';
import Icon from './src/icons';

const {KatLibrary} = NativeModules;
const CORAL = '#7CE7C1'; // Aurelia mint accent — component sheet token --accent
const GOLD_SOFT = 'rgba(124,231,193,0.12)';
const DESTRUCTIVE = '#EF4444';
const VERSION = '15.1.0';

// shadcn/ui tokens (zinc): background / card / primary / muted / border, radius 0.625rem
// Aurelia / Obsidian tokens from the three HTML designs (code.html, DeepSeek, kat-music.html)
const THEMES = {
  dark: {bg: '#050607', card: '#0E1014', card2: '#151920', text: '#F5F7FA', dim: '#A8B0BD', faint: '#6F7887', line: 'rgba(255,255,255,0.08)', chip: '#151920', input: '#0E1014', primary: '#7CE7C1', onPrimary: '#04120E'},
  light: {bg: '#F4F1EB', card: '#FFFDF8', card2: '#EDE6DA', text: '#171512', dim: '#6E675C', faint: '#9A917F', line: 'rgba(23,21,18,0.10)', chip: '#EDE6DA', input: '#FFFDF8', primary: '#0B7A5C', onPrimary: '#FFFFFF'},
};

const fmt = s => {
  if (!isFinite(s) || s < 0) { s = 0; }
  const m = Math.floor(s / 60); const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
};
const fmtSize = b => !b ? '—' : b > 1073741824 ? `${(b / 1073741824).toFixed(1)} GB` : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`;
const fmtDur = s => `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
const extOf = t => {
  const src = (t.path || t.mime || '').toLowerCase();
  const m = src.match(/\.(flac|mp3|m4a|aac|ogg|opus|wav|alac|aiff|wma)$/);
  if (m) { return m[1].toUpperCase(); }
  if (src.includes('flac')) { return 'FLAC'; }
  if (src.includes('mpeg')) { return 'MP3'; }
  if (src.includes('mp4') || src.includes('m4a')) { return 'M4A'; }
  if (src.includes('ogg')) { return 'OGG'; }
  if (src.includes('wav')) { return 'WAV'; }
  return 'AUDIO';
};
const isLossless = t => ['FLAC', 'WAV', 'ALAC', 'AIFF'].includes(extOf(t));
const toast = msg => ToastAndroid.show(msg, ToastAndroid.SHORT);
const shuffleArr = a => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };

const CHIPS = ['Songs', 'Favourites', 'Recent', 'Most played', 'Albums', 'Artists', 'Folders', 'Playlists', 'Queue', 'Recently added', 'Rediscover', 'Never played', 'Lossless', 'Long tracks'];
const SORTS = [['title', 'Title'], ['artist', 'Artist'], ['album', 'Album'], ['duration', 'Duration'], ['dateAdded', 'Date added'], ['size', 'File size']];

let playerReady = false;
async function setupPlayer() {
  if (playerReady) { return; }
  try {
    await TrackPlayer.setupPlayer({autoHandleInterruptions: true});
  } catch (e) { /* already setup */ }
  await TrackPlayer.updateOptions({
    android: {appKilledPlaybackBehavior: AppKilledPlaybackBehavior.ContinuePlayback},
    capabilities: [Capability.Play, Capability.Pause, Capability.SkipToNext, Capability.SkipToPrevious, Capability.SeekTo, Capability.Stop, Capability.JumpForward, Capability.JumpBackward],
    compactCapabilities: [Capability.Play, Capability.Pause, Capability.SkipToNext],
    progressUpdateEventInterval: 1,
    notificationCapabilities: [Capability.Play, Capability.Pause, Capability.SkipToNext, Capability.SkipToPrevious, Capability.SeekTo],
  });
  playerReady = true;
}


// ---- Stable (module-level) animated components ----
// Defined OUTSIDE App so React never remounts them on App re-renders
// (progress ticks etc.) — that remounting was killing animation smoothness.

const Visualizer = React.memo(({playing, mode, onCycle}) => {
  const N = 32;
  const [bars, setBars] = useState(Array(N).fill(0.12));
  const barsRef = useRef(Array(N).fill(0.12));
  useEffect(() => {
    let raf = null; let start = null; let last = 0;
    const tick = ts => {
      if (start === null) { start = ts; }
      if (ts - last >= 33) { // ~30fps is plenty with smoothing, half the work
        last = ts;
        const time = (ts - start) / 1000;
        const next = barsRef.current.map((prev, i) => {
          const target = playing
            ? 0.18 + 0.82 * Math.abs(
                0.55 * Math.sin(time * 2.6 + i * 0.55) +
                0.30 * Math.sin(time * 4.3 - i * 0.32) +
                0.15 * Math.sin(time * 7.1 + i * 1.15))
            : 0.10;
          return prev + (Math.min(1, target) - prev) * 0.22;
        });
        barsRef.current = next;
        setBars(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { if (raf) { cancelAnimationFrame(raf); } };
  }, [playing]);
  if (mode === 'off') { return null; }
  return (
    <Pressable onPress={onCycle} style={styles.viz}>
      {bars.map((h, i) => (
        <View key={i} style={{
          width: mode === 'circle' ? 6 : 4,
          height: mode === 'wave' ? 4 + h * 20 : 5 + h * 42,
          borderRadius: 3,
          backgroundColor: CORAL, opacity: 0.45 + h * 0.55,
        }} />
      ))}
    </Pressable>
  );
});

// Animated gradient backdrop from the artwork, crossfading in sync with
// the artwork itself on track change (old art stays underneath until the
// new art has faded in — no flash, no mismatch with the title).
const ArtworkBackdrop = React.memo(({uri}) => {
  const drift = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const [layers, setLayers] = useState({prev: null, curr: uri});
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(drift, {toValue: 1, duration: 9000, useNativeDriver: true}),
      Animated.timing(drift, {toValue: 0, duration: 9000, useNativeDriver: true}),
    ]));
    loop.start();
    return () => loop.stop();
  }, [drift]);
  useEffect(() => {
    setLayers(prev => {
      if (prev.curr === uri) { return prev; }
      return {prev: prev.curr, curr: uri};
    });
    fade.setValue(0);
    Animated.timing(fade, {toValue: 1, duration: 480, useNativeDriver: true}).start(({finished}) => {
      if (finished) { setLayers(prev => (prev.curr === uri ? {prev: null, curr: uri} : prev)); }
    });
  }, [uri, fade]);
  const scale = drift.interpolate({inputRange: [0, 1], outputRange: [1.25, 1.45]});
  const translateY = drift.interpolate({inputRange: [0, 1], outputRange: [-18, 18]});
  const translateX = drift.interpolate({inputRange: [0, 1], outputRange: [12, -12]});
  const layer = (u, opacity, key) => u ? (
    <Animated.Image key={key} source={{uri: u}} blurRadius={55} fadeDuration={0}
      style={[StyleSheet.absoluteFill, {opacity, transform: [{scale}, {translateX}, {translateY}]}]} />
  ) : (
    <View key={key} style={[StyleSheet.absoluteFill, {backgroundColor: '#0B1512', opacity}]} />
  );
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {layers.prev !== null && layer(layers.prev, 0.75, 'prev-' + layers.prev)}
      {layer(layers.curr, fade.interpolate({inputRange: [0, 1], outputRange: [0, 0.75]}), 'curr-' + layers.curr)}
      <View style={[StyleSheet.absoluteFill, {backgroundColor: 'rgba(5,6,7,0.42)'}]} />
      <View style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%', backgroundColor: 'rgba(5,6,7,0.55)'}} />
      <View style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: '28%', backgroundColor: 'rgba(5,6,7,0.55)'}} />
    </View>
  );
});

// Isolated seek bar: own fast progress tick + local scrub state, so dragging
// never re-renders the whole app and the thumb follows the finger 1:1.
const SeekBar = React.memo(({durationFallback}) => {
  const progress = useProgress(150);
  const widthRef = useRef(1);
  const [scrub, setScrub] = useState(null);
  const dur = progress.duration || durationFallback || 0;
  const ratio = scrub !== null ? scrub : (dur ? Math.min(1, progress.position / dur) : 0);
  const shownPos = scrub !== null ? scrub * dur : progress.position;
  const ratioFromTouch = e => Math.max(0, Math.min(1, e.nativeEvent.locationX / widthRef.current));
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: e => setScrub(ratioFromTouchRef.current(e)),
    onPanResponderMove: e => setScrub(ratioFromTouchRef.current(e)),
    onPanResponderRelease: e => {
      const r = ratioFromTouchRef.current(e);
      setScrub(null);
      TrackPlayer.seekTo(r * (durRef.current || 0)).catch(() => {});
    },
    onPanResponderTerminate: () => setScrub(null),
  })).current;
  const ratioFromTouchRef = useRef(ratioFromTouch); ratioFromTouchRef.current = ratioFromTouch;
  const durRef = useRef(dur); durRef.current = dur;
  return (
    <View>
      <View style={styles.seekWrap} onLayout={e => { widthRef.current = e.nativeEvent.layout.width; }} {...pan.panHandlers}>
        <View style={styles.seekTrack}>
          <View style={[styles.seekFill, {width: `${ratio * 100}%`}]} />
          <View style={[styles.seekThumb, {
            left: `${ratio * 100}%`,
            transform: [{scale: scrub !== null ? 1.7 : 1}],
          }]} />
        </View>
      </View>
      <View style={styles.timeRow}>
        <Text style={styles.timeText}>{fmt(shownPos)}</Text>
        <Text style={styles.timeText}>-{fmt(Math.max(0, dur - shownPos))}</Text>
      </View>
    </View>
  );
});

// Isolated volume slider: local state while dragging (no App re-render per
// move = no lag), live volume throttled to ~11/s, parent committed on release.
const VolumeSlider = React.memo(({value, onLive, onCommit}) => {
  const widthRef = useRef(1);
  const [local, setLocal] = useState(value);
  const draggingRef = useRef(false);
  const lastSentRef = useRef(0);
  const localRef = useRef(value);
  useEffect(() => { if (!draggingRef.current) { setLocal(value); localRef.current = value; } }, [value]);
  const apply = (e, force) => {
    const r = Math.max(0, Math.min(1, e.nativeEvent.locationX / widthRef.current));
    localRef.current = r;
    setLocal(r);
    const now = Date.now();
    if (force || now - lastSentRef.current > 90) {
      lastSentRef.current = now;
      onLive(r);
    }
  };
  const applyRef = useRef(apply); applyRef.current = apply;
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: e => { draggingRef.current = true; applyRef.current(e, true); },
    onPanResponderMove: e => applyRef.current(e, false),
    onPanResponderRelease: e => {
      draggingRef.current = false;
      applyRef.current(e, true);
      onCommitRef.current(localRef.current);
    },
    onPanResponderTerminate: () => { draggingRef.current = false; onCommitRef.current(localRef.current); },
  })).current;
  const onCommitRef = useRef(onCommit); onCommitRef.current = onCommit;
  return (
    <View style={styles.volumeRow}>
      <Pressable hitSlop={8} onPress={() => {
        const v = localRef.current > 0 ? 0 : 0.8;
        localRef.current = v; setLocal(v); onLive(v); onCommit(v);
      }}>
        <Icon name="volume" size={20} color={local === 0 ? '#6F7887' : '#A8B0BD'} />
      </Pressable>
      <View style={styles.volumeSlider} onLayout={e => { widthRef.current = e.nativeEvent.layout.width; }} {...pan.panHandlers}>
        <View style={styles.volumeTrack}>
          <View style={[styles.volumeFill, {width: `${local * 100}%`}]} />
          <View style={[styles.volumeThumb, {left: `${local * 100}%`}]} />
        </View>
      </View>
      <Text style={[styles.timeText, {width: 42, textAlign: 'right'}]}>{Math.round(local * 100)}%</Text>
    </View>
  );
});

// Isolated mini-player progress line.
const MiniProgress = React.memo(({durationFallback}) => {
  const progress = useProgress(400);
  const dur = progress.duration || durationFallback || 0;
  const ratio = dur ? Math.min(1, progress.position / dur) : 0;
  return <View style={[styles.miniProgress, {width: `${ratio * 100}%`}]} />;
});

export default function App() {
  const [dark, setDark] = useState(true);
  const t = dark ? THEMES.dark : THEMES.light;
  const [tracks, setTracks] = useState([]);
  const [imported, setImported] = useState([]);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [tab, setTab] = useState('Home');
  const [chip, setChip] = useState('Songs');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [group, setGroup] = useState(null); // {type,name,tracks}
  const [favs, setFavs] = useState([]);
  const [playlists, setPlaylists] = useState([]); // {id,name,ids:[]}
  const [counts, setCounts] = useState({});
  const [recent, setRecent] = useState([]);
  const [lastPlayedAt, setLastPlayedAt] = useState({});
  const [settings, setSettings] = useState({haptics: true, autoplay: false, visualizer: 'bars', compact: false, speed: 1});
  const [sort, setSort] = useState('title');
  const [sortAsc, setSortAsc] = useState(true);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [queue, setQueue] = useState([]);
  const [repeat, setRepeat] = useState(RepeatMode.Off);
  const [shuffled, setShuffled] = useState(false);
  const [volume, setVolumeState] = useState(1);
  const volumeRef = useRef(1);
  const applyVolume = v => { volumeRef.current = v; TrackPlayer.setVolume(v).catch(() => {}); };
  const commitVolume = v => { volumeRef.current = v; setVolumeState(v); };
  const [sleepMin, setSleepMin] = useState(0);
  const [ab, setAb] = useState({a: null, b: null});
  const [menu, setMenu] = useState(null); // {title, items:[{label,onPress,danger}]}
  const sheetY = useRef(new Animated.Value(560)).current;
  useEffect(() => {
    if (menu) {
      sheetY.setValue(560);
      Animated.spring(sheetY, {toValue: 0, useNativeDriver: true, bounciness: 3, speed: 16}).start();
    }
  }, [menu, sheetY]);
  const closeSheet = useCallback(after => {
    Animated.timing(sheetY, {toValue: 560, duration: 190, useNativeDriver: true}).start(() => {
      setMenu(null);
      if (after) { after(); }
    });
  }, [sheetY]);
  const sheetPan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (e, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (e, g) => { if (g.dy > 0) { sheetY.setValue(g.dy); } },
    onPanResponderRelease: (e, g) => {
      if (g.dy > 90 || g.vy > 0.7) { closeSheetRef.current(); }
      else { Animated.spring(sheetY, {toValue: 0, useNativeDriver: true, bounciness: 4}).start(); }
    },
    onPanResponderTerminate: () => Animated.spring(sheetY, {toValue: 0, useNativeDriver: true}).start(),
  })).current;
  const closeSheetRef = useRef(closeSheet); closeSheetRef.current = closeSheet;
  const [prompt, setPrompt] = useState(null); // {title, value, onSubmit}
  const [details, setDetails] = useState(null);
  const [lyrics, setLyrics] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [undo, setUndo] = useState(null);
  const [continueTrack, setContinueTrack] = useState(null);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  const headerCollapsedRef = useRef(false);
  const headerAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.spring(headerAnim, {toValue: headerCollapsed ? 0 : 1, useNativeDriver: false, bounciness: 0, speed: 14}).start();
  }, [headerCollapsed, headerAnim]);
  const handleScroll = e => {
    const y = e.nativeEvent.contentOffset.y;
    const collapsed = y > 56;
    if (collapsed !== headerCollapsedRef.current) {
      headerCollapsedRef.current = collapsed;
      setHeaderCollapsed(collapsed);
    }
  };
  const expandHeader = () => { headerCollapsedRef.current = false; setHeaderCollapsed(false); };

  const active = useActiveTrack();
  const playback = usePlaybackState();
  const progress = useProgress(1000); // isolated SeekBar/MiniProgress tick faster
  const playing = playback.state === State.Playing;
  const sleepRef = useRef(null);
  const stateRef = useRef({});
  stateRef.current = {favs, playlists, counts, recent, lastPlayedAt, settings, dark, imported};

  const allTracks = useMemo(() => [...imported, ...tracks], [imported, tracks]);
  const byId = useMemo(() => Object.fromEntries(allTracks.map(x => [String(x.id), x])), [allTracks]);
  const current = active ? (byId[String(active.id)] || active) : null;

  const haptic = useCallback(() => { if (stateRef.current.settings.haptics) { Vibration.vibrate(12); } }, []);

  const persist = useCallback(async () => {
    const s = stateRef.current;
    await AsyncStorage.multiSet([
      ['kat.favs', JSON.stringify(s.favs)],
      ['kat.playlists', JSON.stringify(s.playlists)],
      ['kat.counts', JSON.stringify(s.counts)],
      ['kat.recent', JSON.stringify(s.recent)],
      ['kat.lastPlayedAt', JSON.stringify(s.lastPlayedAt)],
      ['kat.settings', JSON.stringify(s.settings)],
      ['kat.dark', JSON.stringify(s.dark)],
      ['kat.imported', JSON.stringify(s.imported)],
    ]).catch(() => {});
  }, []);
  useEffect(() => { const id = setTimeout(persist, 400); return () => clearTimeout(id); },
    [favs, playlists, counts, recent, lastPlayedAt, settings, dark, imported, persist]);

  const scan = useCallback(async () => {
    setLoading(true);
    try {
      const perm = Platform.Version >= 33
        ? PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO
        : PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE;
      const granted = await PermissionsAndroid.request(perm, {
        title: 'Kat Music library access',
        message: 'Kat Music needs access to your audio files to build your offline library.',
        buttonPositive: 'Allow', buttonNegative: 'Deny',
      });
      if (Platform.Version >= 33) {
        PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => {});
      }
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) { setDenied(true); setLoading(false); return; }
      setDenied(false);
      const list = await KatLibrary.scan();
      setTracks(list || []);
    } catch (e) { toast('Library scan failed'); }
    setLoading(false);
  }, []);

  // init
  useEffect(() => {
    (async () => {
      await setupPlayer();
      try {
        const entries = await AsyncStorage.multiGet(['kat.favs', 'kat.playlists', 'kat.counts', 'kat.recent', 'kat.lastPlayedAt', 'kat.settings', 'kat.dark', 'kat.imported', 'kat.resume']);
        const get = k => { const e = entries.find(x => x[0] === k); return e && e[1] ? JSON.parse(e[1]) : null; };
        if (get('kat.favs')) { setFavs(get('kat.favs')); }
        if (get('kat.playlists')) { setPlaylists(get('kat.playlists')); }
        if (get('kat.counts')) { setCounts(get('kat.counts')); }
        if (get('kat.recent')) { setRecent(get('kat.recent')); }
        if (get('kat.lastPlayedAt')) { setLastPlayedAt(get('kat.lastPlayedAt')); }
        if (get('kat.settings')) { setSettings(s => ({...s, ...get('kat.settings')})); }
        if (get('kat.dark') !== null) { setDark(get('kat.dark')); }
        if (get('kat.imported')) { setImported(get('kat.imported')); }
        const resume = get('kat.resume');
        if (resume && resume.track) { setContinueTrack(resume); }
      } catch (e) {}
      await scan();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // restore queue paused (never autoplay unless setting on)
  const restoredRef = useRef(false);
  useEffect(() => {
    if (restoredRef.current || !allTracks.length || !continueTrack) { return; }
    restoredRef.current = true;
    (async () => {
      const ids = (continueTrack.queueIds || [continueTrack.track.id]).map(String);
      const list = ids.map(id => byId[id]).filter(Boolean);
      if (!list.length) { return; }
      const idx = Math.max(0, list.findIndex(x => String(x.id) === String(continueTrack.track.id)));
      await TrackPlayer.reset();
      await TrackPlayer.add(list.map(toPlayerTrack));
      await TrackPlayer.skip(idx);
      if (continueTrack.position > 3) { await TrackPlayer.seekTo(continueTrack.position); }
      await TrackPlayer.setRate(settings.speed || 1).catch(() => {});
      if (settings.autoplay) { await TrackPlayer.play(); } else { await TrackPlayer.pause(); }
      refreshQueue();
    })().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allTracks.length, continueTrack]);

  useEffect(() => {
    if (!current || !queue.length) { return; }
    const idx = queue.findIndex(q => String(q.id) === String(current.id));
    [queue[idx - 1], queue[idx + 1], queue[idx + 2]].forEach(q => {
      const tr = q && (byId[String(q.id)] || q);
      if (tr && tr.artwork) { Image.prefetch(tr.artwork).catch(() => {}); }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current && current.id, queue.length]);

  const refreshQueue = useCallback(async () => {
    try { setQueue(await TrackPlayer.getQueue()); } catch (e) {}
  }, []);

  // track change bookkeeping + resume save
  useEffect(() => {
    const sub = TrackPlayer.addEventListener(Event.PlaybackActiveTrackChanged, async e => {
      refreshQueue();
      setAb({a: null, b: null});
      const tr = e.track;
      if (tr && tr.id) {
        const id = String(tr.id);
        setCounts(c => ({...c, [id]: (c[id] || 0) + 1}));
        setRecent(r => [id, ...r.filter(x => x !== id)].slice(0, 100));
        setLastPlayedAt(m => ({...m, [id]: Date.now()}));
      }
    });
    return () => sub.remove();
  }, [refreshQueue]);

  useEffect(() => {
    const save = async () => {
      if (!current) { return; }
      const q = await TrackPlayer.getQueue().catch(() => []);
      AsyncStorage.setItem('kat.resume', JSON.stringify({
        track: {id: String(current.id)}, position: progress.position,
        queueIds: q.map(x => String(x.id)),
      })).catch(() => {});
    };
    const id = setInterval(save, 5000);
    const sub = AppState.addEventListener('change', s => { if (s !== 'active') { save(); } });
    return () => { clearInterval(id); sub.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current && current.id, Math.floor(progress.position / 5)]);

  // A-B repeat + sleep fade
  useEffect(() => {
    if (ab.a !== null && ab.b !== null && progress.position >= ab.b) {
      TrackPlayer.seekTo(ab.a).catch(() => {});
    }
  }, [progress.position, ab]);

  function toPlayerTrack(x) {
    return {id: String(x.id), url: x.url, title: x.title, artist: x.artist, album: x.album, artwork: x.artwork, duration: x.duration};
  }

  const playList = useCallback(async (list, startIndex = 0, openPlayer = false) => {
    if (!list.length) { return; }
    await setupPlayer();
    await TrackPlayer.reset();
    await TrackPlayer.add(list.map(toPlayerTrack));
    await TrackPlayer.skip(Math.min(startIndex, list.length - 1));
    await TrackPlayer.setRate(stateRef.current.settings.speed || 1).catch(() => {});
    await TrackPlayer.play();
    setShuffled(false);
    refreshQueue();
    if (openPlayer) { setPlayerOpen(true); }
  }, [refreshQueue]);

  const playTrackIn = (list, track) => playList(list, Math.max(0, list.findIndex(x => String(x.id) === String(track.id))));

  const togglePlay = async () => {
    haptic();
    if (!current) {
      if (allTracks.length) { playList(sortedTracks(allTracks), 0); }
      return;
    }
    if (playing) { await TrackPlayer.pause(); } else { await TrackPlayer.play(); }
  };

  const toggleFav = id => {
    id = String(id); haptic();
    setFavs(f => f.includes(id) ? f.filter(x => x !== id) : [id, ...f]);
    toast(favs.includes(id) ? 'Removed from favourites' : 'Added to favourites');
  };

  function sortedTracks(list) {
    const key = sort;
    return [...list].sort((a, b) => {
      let r;
      if (key === 'duration' || key === 'dateAdded' || key === 'size') { r = (a[key] || 0) - (b[key] || 0); }
      else { r = String(a[key] || '').localeCompare(String(b[key] || '')); }
      return sortAsc ? r : -r;
    });
  }

  const collection = useMemo(() => {
    const now = Date.now();
    switch (chip) {
      case 'Favourites': return favs.map(id => byId[id]).filter(Boolean);
      case 'Recent': return recent.map(id => byId[id]).filter(Boolean);
      case 'Most played': return [...allTracks].filter(x => counts[String(x.id)]).sort((a, b) => (counts[String(b.id)] || 0) - (counts[String(a.id)] || 0));
      case 'Recently added': return [...allTracks].sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0)).slice(0, 100);
      case 'Rediscover': return allTracks.filter(x => {
        const id = String(x.id); const last = lastPlayedAt[id];
        return (favs.includes(id) || counts[id]) && (!last || now - last > 30 * 864e5);
      });
      case 'Never played': return allTracks.filter(x => !counts[String(x.id)]);
      case 'Lossless': return allTracks.filter(isLossless);
      case 'Long tracks': return allTracks.filter(x => x.duration > 360);
      default: return sortedTracks(allTracks);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chip, allTracks, favs, recent, counts, lastPlayedAt, sort, sortAsc]);

  const groups = useMemo(() => {
    const make = keyFn => {
      const map = {};
      allTracks.forEach(x => { const k = keyFn(x) || 'Unknown'; (map[k] = map[k] || []).push(x); });
      return Object.entries(map).map(([name, list]) => ({name, list})).sort((a, b) => a.name.localeCompare(b.name));
    };
    return {
      Albums: make(x => x.album),
      Artists: make(x => x.artist),
      Folders: make(x => {
        const p = x.path || '';
        const parts = p.split('/'); return parts.length > 1 ? parts[parts.length - 2] : 'Imported';
      }),
    };
  }, [allTracks]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) { return null; }
    const match = x => [x.title, x.artist, x.album].join(' ').toLowerCase().includes(q);
    return {
      songs: allTracks.filter(match).slice(0, 60),
      albums: groups.Albums.filter(g => g.name.toLowerCase().includes(q)).slice(0, 20),
      artists: groups.Artists.filter(g => g.name.toLowerCase().includes(q)).slice(0, 20),
    };
  }, [query, allTracks, groups]);

  const importFiles = async () => {
    try {
      const res = await DocumentPicker.pick({type: [DocumentPicker.types.audio], allowMultiSelection: true, copyTo: 'cachesDirectory'});
      const added = res.map((f, i) => ({
        id: `import-${Date.now()}-${i}`,
        title: (f.name || 'Imported track').replace(/\.[^.]+$/, ''),
        artist: 'Imported', album: 'Imported files',
        duration: 0, url: f.fileCopyUri || f.uri, artwork: null,
        path: f.fileCopyUri || '', size: f.size || 0, dateAdded: Date.now() / 1000, mime: f.type || '',
      }));
      setImported(prev => [...added, ...prev]);
      toast(`Imported ${added.length} file${added.length > 1 ? 's' : ''}`);
    } catch (e) {
      if (!DocumentPicker.isCancel(e)) { toast('Import failed'); }
    }
  };

  const showLyrics = async track => {
    let text = null;
    if (track.path) {
      for (const ext of ['.lrc', '.txt']) {
        const p = track.path.replace(/\.[^.]+$/, ext);
        try { if (await RNFS.exists(p)) { text = await RNFS.readFile(p, 'utf8'); break; } } catch (e) {}
      }
    }
    setLyrics({track, text: text ? text.replace(/\[\d+:\d+(\.\d+)?\]/g, '') : null});
  };

  const exportM3U = async (name, list) => {
    const body = '#EXTM3U\n' + list.map(x => `#EXTINF:${Math.round(x.duration || 0)},${x.artist} - ${x.title}\n${x.path || x.url}`).join('\n');
    try {
      const path = `${RNFS.DownloadDirectoryPath}/${name.replace(/[^\w\- ]/g, '')}.m3u`;
      await RNFS.writeFile(path, body, 'utf8');
      toast(`Saved to Downloads/${name}.m3u`);
    } catch (e) {
      Share.share({title: name, message: body}).catch(() => {});
    }
  };

  const trackMenu = (track, list) => {
    const id = String(track.id);
    setMenu({
      title: track.title,
      subtitle: `${track.artist} • ${track.album}`,
      artwork: track.artwork,
      items: [
        {label: 'Play', icon: 'play', hint: 'Play this track now', onPress: () => playTrackIn(list, track)},
        {label: 'Play next', icon: 'next', hint: 'Queue right after the current song', onPress: async () => {
          const idx = await TrackPlayer.getActiveTrackIndex().catch(() => null);
          await TrackPlayer.add(toPlayerTrack(track), idx === null || idx === undefined ? undefined : idx + 1);
          refreshQueue(); toast('Playing next');
        }},
        {label: 'Add to queue', icon: 'queue', hint: 'Add to the end of the queue', onPress: async () => { await TrackPlayer.add(toPlayerTrack(track)); refreshQueue(); toast('Added to queue'); }},
        {label: favs.includes(id) ? 'Remove from favourites' : 'Add to favourites', icon: 'heart', hint: favs.includes(id) ? 'Remove from your favourites' : 'Save to your favourites', onPress: () => toggleFav(id)},
        {label: 'Add to playlist…', icon: 'plus', hint: 'Choose or create a playlist', onPress: () => playlistPicker(track)},
        {label: 'Lyrics', icon: 'lyrics', hint: 'Sidecar .lrc / .txt lyrics', onPress: () => showLyrics(track)},
        {label: 'Details', icon: 'info', hint: 'Format, size and file path', onPress: () => setDetails(track)},
        {label: 'Share', icon: 'share', hint: 'Share title and artist', onPress: () => Share.share({message: `${track.title} — ${track.artist} (${track.album})`}).catch(() => {})},
      ],
    });
  };

  const playlistPicker = track => {
    const id = String(track.id);
    setMenu({
      title: 'Add to playlist',
      items: [
        {label: 'New playlist', icon: 'plus', hint: 'Create a playlist with this song', onPress: () => setPrompt({title: 'New playlist', value: '', onSubmit: name => {
          if (!name.trim()) { return; }
          setPlaylists(p => [{id: String(Date.now()), name: name.trim(), ids: [id]}, ...p]);
          toast('Playlist created');
        }})},
        ...playlists.map(pl => ({
          label: pl.name, icon: 'queue', hint: `${pl.ids.length} songs`,
          onPress: () => {
            setPlaylists(p => p.map(x => x.id === pl.id ? {...x, ids: x.ids.includes(id) ? x.ids : [...x.ids, id]} : x));
            toast(`Added to ${pl.name}`);
          },
        })),
      ],
    });
  };

  const createPlaylist = () => setPrompt({title: 'New playlist', value: '', onSubmit: name => {
    if (!name.trim()) { return; }
    setPlaylists(p => [{id: String(Date.now()), name: name.trim(), ids: []}, ...p]);
  }});

  const setSleep = minutes => {
    if (sleepRef.current) { clearInterval(sleepRef.current); sleepRef.current = null; }
    setSleepMin(minutes);
    TrackPlayer.setVolume(volumeRef.current).catch(() => {});
    if (!minutes) { toast('Sleep timer off'); return; }
    const endAt = Date.now() + minutes * 60000;
    toast(`Sleep in ${minutes} min`);
    sleepRef.current = setInterval(async () => {
      const left = endAt - Date.now();
      if (left <= 0) {
        clearInterval(sleepRef.current); sleepRef.current = null;
        await TrackPlayer.pause().catch(() => {});
        await TrackPlayer.setVolume(volumeRef.current).catch(() => {});
        setSleepMin(0); toast('Sleep timer: paused');
      } else if (left < 15000) {
        TrackPlayer.setVolume(Math.max(0, volumeRef.current * (left / 15000))).catch(() => {});
      }
    }, 1000);
  };

  const toggleShuffle = async () => {
    const q = await TrackPlayer.getQueue().catch(() => []);
    if (q.length < 2) { toast('Queue too small to shuffle'); return; }
    const idx = (await TrackPlayer.getActiveTrackIndex().catch(() => 0)) || 0;
    const pos = (await TrackPlayer.getProgress().catch(() => ({position: 0}))).position;
    const cur = q[idx];
    const rest = q.filter((_, i) => i !== idx);
    const newOrder = shuffled
      ? [...q].sort((a, b) => String(a.title).localeCompare(String(b.title)))
      : [cur, ...shuffleArr(rest)];
    await TrackPlayer.reset();
    await TrackPlayer.add(newOrder);
    const newIdx = newOrder.findIndex(x => String(x.id) === String(cur.id));
    await TrackPlayer.skip(Math.max(0, newIdx));
    await TrackPlayer.seekTo(pos);
    if (playing) { await TrackPlayer.play(); }
    setShuffled(!shuffled);
    refreshQueue();
    toast(shuffled ? 'Shuffle off' : 'Shuffle on');
  };

  const cycleRepeat = async () => {
    const nextMode = repeat === RepeatMode.Off ? RepeatMode.Queue : repeat === RepeatMode.Queue ? RepeatMode.Track : RepeatMode.Off;
    await TrackPlayer.setRepeatMode(nextMode);
    setRepeat(nextMode);
    toast(nextMode === RepeatMode.Off ? 'Repeat off' : nextMode === RepeatMode.Queue ? 'Repeat queue' : 'Repeat track');
  };

  const cycleSpeed = async () => {
    const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
    const nextSpeed = speeds[(speeds.indexOf(settings.speed) + 1) % speeds.length] || 1;
    setSettings(s => ({...s, speed: nextSpeed}));
    await TrackPlayer.setRate(nextSpeed).catch(() => {});
    toast(`Speed ${nextSpeed}×`);
  };

  const stats = useMemo(() => {
    const totalPlays = Object.values(counts).reduce((a, b) => a + b, 0);
    const topId = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    const artistPlays = {};
    Object.entries(counts).forEach(([id, c]) => { const tr = byId[id]; if (tr) { artistPlays[tr.artist] = (artistPlays[tr.artist] || 0) + c; } });
    const topArtist = Object.entries(artistPlays).sort((a, b) => b[1] - a[1])[0];
    const seen = {}; let dupes = 0;
    allTracks.forEach(x => { const k = `${x.title}|${x.artist}`.toLowerCase(); if (seen[k]) { dupes++; } seen[k] = 1; });
    return {
      songs: allTracks.length,
      albums: groups.Albums.length, artists: groups.Artists.length,
      duration: allTracks.reduce((a, x) => a + (x.duration || 0), 0),
      size: allTracks.reduce((a, x) => a + (x.size || 0), 0),
      favs: favs.length, playlists: playlists.length, totalPlays,
      topTrack: topId ? byId[topId[0]] : null, topPlays: topId ? topId[1] : 0,
      topArtist: topArtist ? topArtist[0] : null,
      dupes,
      lossless: allTracks.filter(isLossless).length,
    };
  }, [allTracks, groups, counts, byId, favs, playlists]);

  const TrackRow = ({track, index, list, rightLabel}) => {
    const isCurrent = current && String(current.id) === String(track.id);
    return (
      <Pressable
        onPress={() => playTrackIn(list, track)}
        onLongPress={() => trackMenu(track, list)}
        style={({pressed}) => [styles.row, {backgroundColor: isCurrent ? 'rgba(124,231,193,0.07)' : pressed ? t.card2 : 'transparent', height: settings.compact ? 54 : 62}]}>
        <Text style={[styles.rowNum, {color: isCurrent ? t.primary : t.dim}]}>{String(index + 1).padStart(2, '0')}</Text>
        {track.artwork
          ? <Image source={{uri: track.artwork}} style={styles.thumb} />
          : <View style={[styles.thumb, styles.thumbFallback, {backgroundColor: t.card2}]}><Icon name="album" size={22} color={t.dim} /></View>}
        <View style={{flex: 1, minWidth: 0}}>
          <Text numberOfLines={1} style={[styles.rowTitle, {color: isCurrent ? t.primary : t.text}]}>{track.title}</Text>
          <Text numberOfLines={1} style={[styles.rowSub, {color: t.dim}]}>{track.artist} • {track.album}</Text>
        </View>
        {favs.includes(String(track.id)) && <Icon name="heart" size={16} color={t.primary} />}
        <Text style={[styles.rowDur, {color: t.dim}]}>{rightLabel || fmt(track.duration)}</Text>
        <Pressable hitSlop={10} onPress={() => trackMenu(track, list)} style={{padding: 4}}>
          <Icon name="dots" size={20} color={t.dim} />
        </Pressable>
      </Pressable>
    );
  };

  const Empty = ({title, sub, actionLabel, onAction}) => (
    <View style={styles.empty}>
      <Icon name="album" size={52} color={t.dim} />
      <Text style={[styles.emptyTitle, {color: t.text}]}>{title}</Text>
      {!!sub && <Text style={[styles.emptySub, {color: t.dim}]}>{sub}</Text>}
      {!!actionLabel && (
        <Pressable onPress={onAction} style={[styles.coralBtn, {backgroundColor: t.primary}]}>
          <Text style={[styles.coralBtnText, {color: t.onPrimary}]}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );

  const renderCollection = () => {
    if (group) {
      return (
        <FlatList onScroll={handleScroll} scrollEventThrottle={16}
          data={group.list} keyExtractor={x => String(x.id)}
          contentContainerStyle={styles.listPad}
          ListHeaderComponent={
            <View style={styles.groupHead}>
              <Pressable onPress={() => setGroup(null)} style={styles.iconBtn}><Icon name="back" size={24} color={t.text} /></Pressable>
              <View style={{flex: 1}}>
                <Text numberOfLines={1} style={[styles.groupTitle, {color: t.text}]}>{group.name}</Text>
                <Text style={{color: t.dim}}>{group.type} • {group.list.length} songs • {fmtDur(group.list.reduce((a, x) => a + (x.duration || 0), 0))}</Text>
              </View>
              <Pressable onPress={() => playList(shuffleArr(group.list), 0)} style={[styles.coralBtnSmall, {backgroundColor: t.primary}]}>
                <Icon name="shuffle" size={16} color={t.onPrimary} /><Text style={[styles.coralBtnText, {color: t.onPrimary}]}> Shuffle</Text>
              </Pressable>
            </View>
          }
          renderItem={({item, index}) => <TrackRow track={item} index={index} list={group.list} />}
        />
      );
    }
    if (['Albums', 'Artists', 'Folders'].includes(chip)) {
      const data = groups[chip];
      const icon = chip === 'Albums' ? 'album' : chip === 'Artists' ? 'artist' : 'folder';
      return (
        <FlatList onScroll={handleScroll} scrollEventThrottle={16}
          data={data} keyExtractor={g => g.name} contentContainerStyle={styles.listPad}
          ListHeaderComponent={pageHeader}
          ListEmptyComponent={<Empty title={`No ${chip.toLowerCase()} yet`} sub="Your offline library will appear here." />}
          renderItem={({item}) => (
            <Pressable onPress={() => setGroup({type: chip.slice(0, -1), name: item.name, list: sortedTracks(item.list)})}
              style={[styles.row, {backgroundColor: t.card}]}>
              {chip === 'Albums' && item.list[0] && item.list[0].artwork
                ? <Image source={{uri: item.list[0].artwork}} style={styles.thumb} />
                : <View style={[styles.thumb, styles.thumbFallback, {backgroundColor: t.card2}]}><Icon name={icon} size={22} color={t.dim} /></View>}
              <View style={{flex: 1}}>
                <Text numberOfLines={1} style={[styles.rowTitle, {color: t.text}]}>{item.name}</Text>
                <Text style={[styles.rowSub, {color: t.dim}]}>{item.list.length} songs • {fmtDur(item.list.reduce((a, x) => a + (x.duration || 0), 0))}</Text>
              </View>
              <Pressable hitSlop={10} onPress={() => playList(item.list, 0)} style={{padding: 6}}>
                <Icon name="play" size={22} color={t.primary} />
              </Pressable>
            </Pressable>
          )}
        />
      );
    }
    if (chip === 'Playlists') {
      return (
        <FlatList onScroll={handleScroll} scrollEventThrottle={16}
          data={playlists} keyExtractor={p => p.id} contentContainerStyle={styles.listPad}
          ListHeaderComponent={<>{pageHeader}
            <Pressable onPress={createPlaylist} style={[styles.coralBtn, {alignSelf: 'flex-start', marginBottom: 12, backgroundColor: t.primary}]}>
              <Text style={[styles.coralBtnText, {color: t.onPrimary}]}>+ New playlist</Text>
            </Pressable></>}
          ListEmptyComponent={<Empty title="No playlists yet" sub="Create one and add songs from any track menu." actionLabel="Create playlist" onAction={createPlaylist} />}
          renderItem={({item}) => {
            const list = item.ids.map(id => byId[id]).filter(Boolean);
            return (
              <Pressable onPress={() => list.length && setGroup({type: 'Playlist', name: item.name, list})}
                onLongPress={() => setMenu({title: item.name, items: [
                  {label: 'Play', icon: 'play', onPress: () => playList(list, 0)},
                  {label: 'Shuffle play', icon: 'shuffle', onPress: () => playList(shuffleArr(list), 0)},
                  {label: 'Rename', icon: 'lyrics', onPress: () => setPrompt({title: 'Rename playlist', value: item.name, onSubmit: name => name.trim() && setPlaylists(p => p.map(x => x.id === item.id ? {...x, name: name.trim()} : x))})},
                  {label: 'Export M3U', icon: 'share', onPress: () => exportM3U(item.name, list)},
                  {label: 'Delete playlist', icon: 'close', danger: true, onPress: () => setPlaylists(p => p.filter(x => x.id !== item.id))},
                ]})}
                style={[styles.row, {backgroundColor: t.card}]}>
                <View style={[styles.thumb, styles.thumbFallback, {backgroundColor: t.card2}]}><Icon name="queue" size={22} color={t.dim} /></View>
                <View style={{flex: 1}}>
                  <Text numberOfLines={1} style={[styles.rowTitle, {color: t.text}]}>{item.name}</Text>
                  <Text style={[styles.rowSub, {color: t.dim}]}>{list.length} songs</Text>
                </View>
                <Pressable hitSlop={10} onPress={() => list.length && playList(list, 0)} style={{padding: 6}}>
                  <Icon name="play" size={22} color={t.primary} />
                </Pressable>
              </Pressable>
            );
          }}
        />
      );
    }
    if (chip === 'Queue') {
      const qTracks = queue.map(q => byId[String(q.id)] || q);
      return (
        <FlatList onScroll={handleScroll} scrollEventThrottle={16}
          data={qTracks} keyExtractor={(x, i) => `${x.id}-${i}`} contentContainerStyle={styles.listPad}
          ListHeaderComponent={<>{pageHeader}
            <View style={styles.groupHead}>
              <View style={{flex: 1}}>
                <Text style={[styles.groupTitle, {color: t.text}]}>Queue</Text>
                <Text style={{color: t.primary, letterSpacing: 2, fontSize: 11, fontWeight: '800'}}>NOW PLAYING · UP NEXT {Math.max(0, qTracks.length - 1)} TRACKS</Text>
              </View>
              {!!qTracks.length && (
                <>
                  <Pressable onPress={() => exportM3U('Kat Music Queue', qTracks)} style={styles.chipBtn}><Text style={{color: t.text}}>Export M3U</Text></Pressable>
                  <Pressable onPress={async () => { await TrackPlayer.reset(); refreshQueue(); }} style={styles.chipBtn}><Text style={{color: DESTRUCTIVE}}>Clear</Text></Pressable>
                </>
              )}
            </View></>}
          ListEmptyComponent={<Empty title="Queue is empty" sub="Play a song or add tracks to the queue." actionLabel="Browse songs" onAction={() => setChip('Songs')} />}
          renderItem={({item, index}) => (
            <View>
              <TrackRow track={item} index={index} list={qTracks} />
              <View style={styles.queueActions}>
                <Pressable onPress={async () => { if (index > 0) { await TrackPlayer.move(index, index - 1); refreshQueue(); } }}><Text style={{color: t.dim}}>Move up</Text></Pressable>
                <Pressable onPress={async () => { if (index < qTracks.length - 1) { await TrackPlayer.move(index, index + 1); refreshQueue(); } }}><Text style={{color: t.dim}}>Move down</Text></Pressable>
                <Pressable onPress={async () => {
                  await TrackPlayer.remove(index); refreshQueue();
                  setUndo({track: item, index});
                  setTimeout(() => setUndo(null), 5000);
                }}><Text style={{color: DESTRUCTIVE}}>Remove</Text></Pressable>
              </View>
            </View>
          )}
        />
      );
    }
    return (
      <FlatList onScroll={handleScroll} scrollEventThrottle={16}
        data={collection} keyExtractor={x => String(x.id)} contentContainerStyle={styles.listPad}
        ListHeaderComponent={<>{pageHeader}
          <View style={styles.groupHead}>
            <Text style={{color: t.dim, flex: 1}}>{collection.length} songs • {fmtDur(collection.reduce((a, x) => a + (x.duration || 0), 0))} offline</Text>
            <Pressable onPress={() => setMenu({title: 'Sort by', items: SORTS.map(([k, label]) => ({
              label: `${sort === k ? '✓ ' : ''}${label}`, icon: 'sort',
              onPress: () => { if (sort === k) { setSortAsc(!sortAsc); } else { setSort(k); setSortAsc(true); } },
            }))})} style={styles.iconBtn}>
              <Icon name="sort" size={22} color={t.text} />
            </Pressable>
          </View></>}
        ListEmptyComponent={
          chip === 'Favourites'
            ? <Empty title="No favourites yet" sub="Tap the heart on any song." actionLabel="Browse songs" onAction={() => setChip('Songs')} />
            : <Empty title="Nothing here yet" sub="This collection is empty right now." actionLabel="Browse songs" onAction={() => setChip('Songs')} />
        }
        renderItem={({item, index}) => (
          <TrackRow track={item} index={index} list={collection}
            rightLabel={chip === 'Most played' ? `${counts[String(item.id)] || 0} plays` : undefined} />
        )}
      />
    );
  };

  const playerDragY = useRef(new Animated.Value(0)).current;
  const playerDragX = useRef(new Animated.Value(0)).current;
  const playerPan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (e, g) => Math.abs(g.dx) > 24 || g.dy > 24,
    onPanResponderMove: (e, g) => {
      if (g.dy > 0 && Math.abs(g.dy) >= Math.abs(g.dx)) {
        playerDragY.setValue(g.dy);
        playerDragX.setValue(0);
      } else {
        playerDragX.setValue(Math.max(-90, Math.min(90, g.dx * 0.55)));
        playerDragY.setValue(0);
      }
    },
    onPanResponderRelease: (e, g) => {
      if (g.dy > 110 && Math.abs(g.dy) > Math.abs(g.dx)) {
        Animated.timing(playerDragY, {toValue: 760, duration: 220, useNativeDriver: true}).start(() => {
          setPlayerOpen(false);
          playerDragY.setValue(0); playerDragX.setValue(0);
        });
      } else {
        if (g.dx < -60) { TrackPlayer.skipToNext().catch(() => {}); }
        else if (g.dx > 60) { TrackPlayer.skipToPrevious().catch(() => {}); }
        Animated.spring(playerDragY, {toValue: 0, useNativeDriver: true, bounciness: 4}).start();
        Animated.spring(playerDragX, {toValue: 0, useNativeDriver: true, bounciness: 6}).start();
      }
    },
    onPanResponderTerminate: () => {
      Animated.spring(playerDragY, {toValue: 0, useNativeDriver: true}).start();
      Animated.spring(playerDragX, {toValue: 0, useNativeDriver: true}).start();
    },
  })).current;

  const miniPan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (e, g) => Math.abs(g.dx) > 24 || g.dy < -24,
    onPanResponderRelease: (e, g) => {
      if (g.dy < -50) { setPlayerOpen(true); }
      else if (g.dx < -60) { TrackPlayer.skipToNext().catch(() => {}); }
      else if (g.dx > 60) { TrackPlayer.skipToPrevious().catch(() => {}); }
    },
  })).current;

  const lastTap = useRef(0);
  const artworkTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 300 && current) { toggleFav(current.id); }
    lastTap.current = now;
  };

  const renderPlayer = () => {
    if (!current) { return null; }
    const isFav = favs.includes(String(current.id));
    const artUri = current.artwork || null;
    return (
      <Modal visible={playerOpen} animationType="slide" onRequestClose={() => setPlayerOpen(false)}>
        <Animated.View style={[styles.player, {backgroundColor: '#050607',
          transform: [{translateY: playerDragY}, {translateX: playerDragX}],
          borderTopLeftRadius: playerDragY.interpolate({inputRange: [0, 120], outputRange: [0, 28]}),
          borderTopRightRadius: playerDragY.interpolate({inputRange: [0, 120], outputRange: [0, 28]}),
        }]} {...playerPan.panHandlers}>
          <ArtworkBackdrop uri={artUri} />
          <View style={styles.playerTop}>
            <Pressable onPress={() => setPlayerOpen(false)} style={styles.iconBtn}><Icon name="down" size={28} color="#fff" /></Pressable>
            <View style={{alignItems: 'center', flex: 1}}><Text style={styles.nowPlaying}>PLAYING FROM {String(current.album || 'LIBRARY').toUpperCase()}</Text></View>
            <Pressable onPress={() => { setPlayerOpen(false); setChip('Queue'); setTab('Library'); }} style={styles.iconBtn}>
              <Icon name="queue" size={24} color="#fff" />
            </Pressable>
          </View>
          <Pressable onPress={artworkTap} onLongPress={() => setDetails(current)} style={styles.artWrap}>
            {artUri
              ? <Image key={`${current.id}-${artUri}`} source={{uri: artUri}} fadeDuration={0} style={styles.art} />
              : <View key={`${current.id}-noart`} style={[styles.art, {backgroundColor: '#151920', alignItems: 'center', justifyContent: 'center'}]}><Icon name="album" size={90} color="#A8B0BD" /></View>}
            <View style={styles.vizOverlay}>
              <Visualizer playing={playing} mode={settings.visualizer} onCycle={() => {
                const stylesCycle = ['bars', 'wave', 'circle', 'off'];
                const nextStyle = stylesCycle[(stylesCycle.indexOf(settings.visualizer) + 1) % stylesCycle.length];
                setSettings(prev => ({...prev, visualizer: nextStyle}));
                toast(`Visualizer: ${nextStyle}`);
              }} />
            </View>
          </Pressable>
          <View style={styles.playerMeta}>
            <View style={{flex: 1, minWidth: 0}}>
              <Text numberOfLines={2} style={styles.playerTitle}>{current.title}</Text>
              <Text numberOfLines={1} style={styles.playerArtist}>{current.artist}</Text>
              <Text numberOfLines={1} style={styles.playerAlbum}>{current.album}</Text>
            </View>
            <Pressable onPress={() => toggleFav(current.id)} style={styles.iconBtn}>
              <Icon name="heart" size={28} color={isFav ? CORAL : '#6F7887'} />
            </Pressable>
            <Pressable onPress={() => trackMenu(current, collection.length ? collection : [current])} style={styles.iconBtn}>
              <Icon name="dots" size={26} color="#fff" />
            </Pressable>
          </View>
          <Pressable onPress={() => setDetails(current)} style={styles.signalPill}>
            <Text style={styles.signalText}>
              {extOf(current)}{isLossless(current) ? ' • Lossless' : ''} • {fmt(current.duration)} • {fmtSize(current.size)}{current.year ? ` • ${current.year}` : ''}
            </Text>
          </Pressable>
          <SeekBar durationFallback={current.duration} />
          <View style={styles.transport}>
            <Pressable onPress={toggleShuffle} style={styles.iconBtn}><Icon name="shuffle" size={24} color={shuffled ? CORAL : '#6F7887'} /></Pressable>
            <Pressable onPress={() => TrackPlayer.skipToPrevious().catch(() => {})} style={styles.iconBtn}><Icon name="prev" size={38} color="#fff" /></Pressable>
            <Pressable onPress={togglePlay} style={styles.playBlock}>
              <Icon name={playing ? 'pause' : 'play'} size={38} color="#04120E" />
            </Pressable>
            <Pressable onPress={() => TrackPlayer.skipToNext().catch(() => {})} style={styles.iconBtn}><Icon name="next" size={38} color="#fff" /></Pressable>
            <Pressable onPress={cycleRepeat} style={styles.iconBtn}>
              <Icon name="repeat" size={24} color={repeat !== RepeatMode.Off ? CORAL : '#6F7887'} />
              {repeat === RepeatMode.Track && <Text style={styles.repeatOne}>1</Text>}
            </Pressable>
          </View>
          <VolumeSlider value={volume} onLive={applyVolume} onCommit={commitVolume} />
          <View style={styles.playerActions}>
            <Pressable onPress={() => showLyrics(current)} style={styles.actionBtn}><Icon name="lyrics" size={22} color="#fff" /><Text style={styles.actionText}>Lyrics</Text></Pressable>
            <Pressable onPress={() => setMenu({title: 'Sleep timer', items: [0, 5, 10, 15, 30, 45, 60].map(m => ({
              label: m === 0 ? 'Off' : `${m} minutes${sleepMin === m ? ' ✓' : ''}`, icon: 'timer', onPress: () => setSleep(m),
            }))})} style={styles.actionBtn}>
              <Icon name="timer" size={22} color={sleepMin ? CORAL : '#6F7887'} /><Text style={styles.actionText}>{sleepMin ? `${sleepMin}m` : 'Sleep'}</Text>
            </Pressable>
            <Pressable onPress={cycleSpeed} style={styles.actionBtn}><Icon name="speed" size={22} color="#fff" /><Text style={styles.actionText}>{settings.speed}×</Text></Pressable>
            <Pressable onPress={() => {
              if (ab.a === null) { setAb({a: progress.position, b: null}); toast(`A set at ${fmt(progress.position)}`); }
              else if (ab.b === null) { setAb({a: ab.a, b: progress.position}); toast('A-B loop on'); }
              else { setAb({a: null, b: null}); toast('A-B loop off'); }
              haptic();
            }} style={styles.actionBtn}>
              <Text style={[styles.actionText, {fontSize: 15, color: ab.a !== null ? CORAL : '#6F7887'}]}>A-B</Text>
              <Text style={styles.actionText}>{ab.a === null ? 'Repeat' : ab.b === null ? 'Set B' : 'Looping'}</Text>
            </Pressable>
            <Pressable onPress={() => Share.share({message: `${current.title} — ${current.artist}`}).catch(() => {})} style={styles.actionBtn}>
              <Icon name="share" size={22} color="#fff" /><Text style={styles.actionText}>Share</Text>
            </Pressable>
          </View>
        </Animated.View>
      </Modal>
    );
  };

  const renderMini = () => {
    if (!current || playerOpen) { return null; }
    return (
      <View style={[styles.mini, {
        backgroundColor: dark ? 'rgba(18,22,29,0.78)' : 'rgba(255,253,248,0.82)',
        borderColor: dark ? 'rgba(255,255,255,0.16)' : 'rgba(23,21,18,0.12)',
        shadowColor: '#000', shadowOpacity: dark ? 0.55 : 0.18, shadowRadius: 18,
        shadowOffset: {width: 0, height: 8}, elevation: 12,
      }]} {...miniPan.panHandlers}>
        <View pointerEvents="none" style={styles.miniGlassHighlight} />
        <MiniProgress durationFallback={current.duration} />
        <Pressable onPress={() => setPlayerOpen(true)} style={{flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0}}>
          {current.artwork
            ? <Image key={`${current.id}-${current.artwork}`} source={{uri: current.artwork}} fadeDuration={0} style={styles.miniArt} />
            : <View style={[styles.miniArt, styles.thumbFallback, {backgroundColor: t.card2}]}><Icon name="album" size={20} color={t.dim} /></View>}
          <View style={{flex: 1, minWidth: 0, marginLeft: 10}}>
            <Text numberOfLines={1} style={[styles.rowTitle, {color: t.text}]}>{current.title}</Text>
            <Text numberOfLines={1} style={[styles.rowSub, {color: t.dim}]}>{current.artist}</Text>
          </View>
        </Pressable>
        <Pressable hitSlop={6} onPress={() => TrackPlayer.skipToPrevious().catch(() => {})} style={styles.miniCtrl}>
          <Icon name="prev" size={24} color={t.text} />
        </Pressable>
        <Pressable onPress={togglePlay} style={[styles.miniPlay, {backgroundColor: t.primary}]}>
          <Icon name={playing ? 'pause' : 'play'} size={24} color={t.onPrimary} />
        </Pressable>
        <Pressable hitSlop={6} onPress={() => TrackPlayer.skipToNext().catch(() => {})} style={styles.miniCtrl}>
          <Icon name="next" size={24} color={t.text} />
        </Pressable>
      </View>
    );
  };

  const SettingRow = ({label, sub, value, onChange}) => (
    <View style={[styles.settingRow, {borderColor: t.line}]}>
      <View style={{flex: 1}}>
        <Text style={[styles.rowTitle, {color: t.text}]}>{label}</Text>
        {!!sub && <Text style={[styles.rowSub, {color: t.dim}]}>{sub}</Text>}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{false: '#3F3F46', true: t.primary}} thumbColor={value ? t.onPrimary : '#FAFAFA'} />
    </View>
  );

  const renderSettings = () => (
    <Modal visible={showSettings} animationType="slide" onRequestClose={() => setShowSettings(false)}>
      <View style={[styles.screen, {backgroundColor: t.bg}]}>
        <View style={styles.header}>
          <Pressable onPress={() => setShowSettings(false)} style={styles.iconBtn}><Icon name="back" size={26} color={t.text} /></Pressable>
          <Text style={[styles.headerTitle, {color: t.text}]}>Settings</Text>
        </View>
        <ScrollView contentContainerStyle={{padding: 16, paddingBottom: 40}}>
          <Text style={[styles.section, {color: t.dim}]}>APPEARANCE</Text>
          <SettingRow label="Dark mode" sub="Studio black theme" value={dark} onChange={setDark} />
          <SettingRow label="Compact rows" value={settings.compact} onChange={v => setSettings(s => ({...s, compact: v}))} />
          <Text style={[styles.section, {color: t.dim}]}>PLAYBACK</Text>
          <SettingRow label="Autoplay on open" sub="Resume playing when the app opens" value={settings.autoplay} onChange={v => setSettings(s => ({...s, autoplay: v}))} />
          <SettingRow label="Haptics" value={settings.haptics} onChange={v => setSettings(s => ({...s, haptics: v}))} />
          <Pressable style={[styles.settingRow, {borderColor: t.line}]} onPress={() => setMenu({title: 'Visualizer style', items: ['bars', 'wave', 'circle', 'off'].map(s => ({
            label: `${settings.visualizer === s ? '✓ ' : ''}${s}`, onPress: () => setSettings(prev => ({...prev, visualizer: s})),
          }))})}>
            <Text style={[styles.rowTitle, {color: t.text, flex: 1}]}>Visualizer style</Text>
            <Text style={{color: t.dim, textTransform: 'capitalize'}}>{settings.visualizer}</Text>
          </Pressable>
          <Pressable style={[styles.settingRow, {borderColor: t.line}]} onPress={cycleSpeed}>
            <Text style={[styles.rowTitle, {color: t.text, flex: 1}]}>Playback speed</Text>
            <Text style={{color: t.dim}}>{settings.speed}×</Text>
          </Pressable>
          <Text style={[styles.section, {color: t.dim}]}>LIBRARY</Text>
          <Pressable style={[styles.settingRow, {borderColor: t.line}]} onPress={scan}>
            <Text style={[styles.rowTitle, {color: t.text, flex: 1}]}>Rescan library</Text>
            <Text style={{color: t.dim}}>{allTracks.length} songs</Text>
          </Pressable>
          <Pressable style={[styles.settingRow, {borderColor: t.line}]} onPress={importFiles}>
            <Text style={[styles.rowTitle, {color: t.text, flex: 1}]}>Import audio files</Text>
            <Icon name="plus" size={22} color={t.dim} />
          </Pressable>
          <Pressable style={[styles.settingRow, {borderColor: t.line}]} onPress={() => { setShowSettings(false); setShowStats(true); }}>
            <Text style={[styles.rowTitle, {color: t.text, flex: 1}]}>Listening stats & library health</Text>
            <Icon name="chart" size={22} color={t.dim} />
          </Pressable>
          <Pressable style={[styles.settingRow, {borderColor: t.line}]} onPress={() => Alert.alert('Clear listening history?', 'Play counts and recent list will be cleared.', [
            {text: 'Cancel', style: 'cancel'},
            {text: 'Clear', style: 'destructive', onPress: () => { setCounts({}); setRecent([]); setLastPlayedAt({}); toast('History cleared'); }},
          ])}>
            <Text style={[styles.rowTitle, {color: DESTRUCTIVE, flex: 1}]}>Clear listening history</Text>
          </Pressable>
          <Text style={[styles.section, {color: t.dim}]}>ABOUT</Text>
          <Text style={{color: t.dim, lineHeight: 21}}>
            Kat Music v{VERSION} — React Native edition. Fully offline: your library, playlists,
            favourites and stats never leave this phone. No account, no ads, no internet permission.
          </Text>
        </ScrollView>
      </View>
    </Modal>
  );

  const renderStats = () => (
    <Modal visible={showStats} animationType="slide" onRequestClose={() => setShowStats(false)}>
      <View style={[styles.screen, {backgroundColor: t.bg}]}>
        <View style={styles.header}>
          <Pressable onPress={() => setShowStats(false)} style={styles.iconBtn}><Icon name="back" size={26} color={t.text} /></Pressable>
          <Text style={[styles.headerTitle, {color: t.text}]}>Your library</Text>
        </View>
        <ScrollView contentContainerStyle={{padding: 16, paddingBottom: 40}}>
          <View style={styles.statGrid}>
            {[['Songs', stats.songs], ['Albums', stats.albums], ['Artists', stats.artists], ['Favourites', stats.favs],
              ['Playlists', stats.playlists], ['Total plays', stats.totalPlays], ['Lossless', stats.lossless], ['Possible duplicates', stats.dupes],
            ].map(([label, value]) => (
              <View key={label} style={[styles.statCard, {backgroundColor: t.card}]}>
                <Text style={[styles.statValue, {color: t.text}]}>{value}</Text>
                <Text style={{color: t.dim}}>{label}</Text>
              </View>
            ))}
          </View>
          <Text style={[styles.section, {color: t.dim}]}>COLLECTION</Text>
          <Text style={{color: t.text, lineHeight: 24}}>
            Total duration: {fmtDur(stats.duration)}{'\n'}
            Total size: {fmtSize(stats.size)}{'\n'}
            {stats.topTrack ? `Most played: ${stats.topTrack.title} (${stats.topPlays} plays)\n` : ''}
            {stats.topArtist ? `Top artist: ${stats.topArtist}` : ''}
          </Text>
        </ScrollView>
      </View>
    </Modal>
  );

  const renderSearch = () => {
    if (!searchResults) {
      return (
        <ScrollView onScroll={handleScroll} scrollEventThrottle={16} contentContainerStyle={styles.listPad}>
          {pageHeader}
          <Empty title="Search your collection" sub="Songs, albums and artists — all offline." />
        </ScrollView>
      );
    }
    return (
      <ScrollView onScroll={handleScroll} scrollEventThrottle={16} contentContainerStyle={styles.listPad}>
        {pageHeader}
        {!!searchResults.albums.length && <Text style={[styles.section, {color: t.dim}]}>ALBUMS</Text>}
        {searchResults.albums.map(g => (
          <Pressable key={g.name} onPress={() => setGroup({type: 'Album', name: g.name, list: g.list})} style={[styles.row, {backgroundColor: t.card}]}>
            <View style={[styles.thumb, styles.thumbFallback, {backgroundColor: t.card2}]}><Icon name="album" size={22} color={t.dim} /></View>
            <View style={{flex: 1}}><Text style={[styles.rowTitle, {color: t.text}]}>{g.name}</Text>
            <Text style={[styles.rowSub, {color: t.dim}]}>{g.list.length} songs</Text></View>
          </Pressable>
        ))}
        {!!searchResults.artists.length && <Text style={[styles.section, {color: t.dim}]}>ARTISTS</Text>}
        {searchResults.artists.map(g => (
          <Pressable key={g.name} onPress={() => setGroup({type: 'Artist', name: g.name, list: g.list})} style={[styles.row, {backgroundColor: t.card}]}>
            <View style={[styles.thumb, styles.thumbFallback, {backgroundColor: t.card2}]}><Icon name="artist" size={22} color={t.dim} /></View>
            <View style={{flex: 1}}><Text style={[styles.rowTitle, {color: t.text}]}>{g.name}</Text>
            <Text style={[styles.rowSub, {color: t.dim}]}>{g.list.length} songs</Text></View>
          </Pressable>
        ))}
        <Text style={[styles.section, {color: t.dim}]}>SONGS</Text>
        {searchResults.songs.length
          ? searchResults.songs.map((x, i) => <TrackRow key={x.id} track={x} index={i} list={searchResults.songs} />)
          : <Empty title="No results" sub={`Nothing matches “${query}”.`} actionLabel="Clear search" onAction={() => setQuery('')} />}
      </ScrollView>
    );
  };

  // Masthead + chips + rails live INSIDE the scrolling list (ListHeaderComponent),
  // so the whole page scrolls — not just the track rows.
  const pageHeader = group ? null : (
    <View style={{marginHorizontal: -14}}>
      <Text style={[styles.kicker, {color: t.primary}]}>LOCAL LIBRARY</Text>
      <Text style={[styles.masthead, {color: t.text}]}>{tab === 'Library' ? 'Library' : tab === 'Playlists' ? 'Playlists' : 'Aurelia'}</Text>
      <Text style={[styles.mastSub, {color: t.dim}]}>
        {allTracks.length} TRACKS • {fmtDur(allTracks.reduce((a, x) => a + (x.duration || 0), 0)).toUpperCase()} · {fmtSize(allTracks.reduce((a, x) => a + (x.size || 0), 0)).toUpperCase()}
      </Text>
      {tab !== 'Search' && !group && allTracks.length > 0 && (
        <View style={styles.shuffleRow}>
          <Pressable onPress={() => playList(shuffleArr(allTracks), 0)} style={[styles.shufflePill, {backgroundColor: t.primary}]}>
            <Icon name="shuffle" size={16} color={t.onPrimary} />
            <Text style={[styles.coralBtnText, {color: t.onPrimary}]}> Shuffle all</Text>
          </Pressable>
        </View>
      )}

      {(tab === 'Search' || searchOpen) && (
        <View style={[styles.searchBar, {backgroundColor: t.input, borderColor: t.line}]}>
          <Icon name="search" size={20} color={t.dim} />
          <TextInput
            value={query} onChangeText={setQuery} autoFocus={tab === 'Search'}
            placeholder="Search songs, albums, artists" placeholderTextColor={t.dim}
            style={[styles.searchInput, {color: t.text}]} returnKeyType="search" />
          {!!query && (
            <Pressable onPress={() => setQuery('')}><Icon name="close" size={20} color={t.dim} /></Pressable>
          )}
        </View>
      )}

      {tab !== 'Search' && !group && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} contentContainerStyle={styles.chips}>
          {CHIPS.map(c => (
            <Pressable key={c} onPress={() => { expandHeader(); setChip(c); setTab(c === 'Queue' || c === 'Playlists' ? 'Library' : 'Home'); }}
              style={[styles.chip, {backgroundColor: chip === c ? 'rgba(124,231,193,0.14)' : t.chip, borderColor: chip === c ? t.primary : t.line}]}>
              <Text style={{color: chip === c ? t.primary : t.text, fontWeight: '600', fontSize: 13}}>{c}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {tab === 'Home' && chip === 'Songs' && !group && !loading && allTracks.length > 0 && (
        <View>
          <View style={styles.railHead}>
            <Text style={[styles.railTitle, {color: t.text}]}>Recently added</Text>
            <Pressable onPress={() => setChip('Recently added')}><Text style={{color: t.primary, fontWeight: '700'}}>See all</Text></Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
            {[...allTracks].sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0)).slice(0, 12).map(tr => (
              <Pressable key={String(tr.id)} onPress={() => playTrackIn(allTracks, tr)} style={styles.card}>
                {tr.artwork ? <Image source={{uri: tr.artwork}} style={styles.cardArt} />
                  : <View style={[styles.cardArt, styles.thumbFallback, {backgroundColor: t.card2}]}><Icon name="album" size={34} color={t.dim} /></View>}
                <Text numberOfLines={1} style={[styles.cardTitle, {color: t.text}]}>{tr.album && tr.album !== '<unknown>' ? tr.album : tr.title}</Text>
                <Text numberOfLines={1} style={[styles.cardSub, {color: t.dim}]}>{tr.artist && tr.artist !== '<unknown>' ? tr.artist : 'Unknown artist'}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={styles.railHead}>
            <Text style={[styles.railTitle, {color: t.text}]}>Albums</Text>
            <Pressable onPress={() => { setChip('Albums'); setTab('Library'); }}><Text style={{color: t.primary, fontWeight: '700'}}>See all</Text></Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
            {groups.Albums.slice(0, 12).map(g => (
              <Pressable key={g.name} onPress={() => setGroup({type: 'Album', name: g.name, list: sortedTracks(g.list)})} style={styles.card}>
                {g.list[0] && g.list[0].artwork ? <Image source={{uri: g.list[0].artwork}} style={styles.cardArt} />
                  : <View style={[styles.cardArt, styles.thumbFallback, {backgroundColor: t.card2}]}><Icon name="album" size={34} color={t.dim} /></View>}
                <Text numberOfLines={1} style={[styles.cardTitle, {color: t.text}]}>{g.name}</Text>
                <Text numberOfLines={1} style={[styles.cardSub, {color: t.dim}]}>{g.list[0] ? g.list[0].artist : ''} · {g.list.length} tracks</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

    </View>
  );

  return (
    <View style={[styles.screen, {backgroundColor: t.bg}]}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={t.bg} />
      <Animated.View style={{overflow: 'hidden', opacity: headerAnim,
        height: headerAnim.interpolate({inputRange: [0, 1], outputRange: [0, 64]}),
        transform: [{translateY: headerAnim.interpolate({inputRange: [0, 1], outputRange: [-14, 0]})}]}}>
      <View style={styles.header}>
        <View style={[styles.logo, {backgroundColor: t.primary}]}><Icon name="play" size={20} color={t.onPrimary} /></View>
        <View style={{flex: 1}}>
          <Text style={[styles.wordmark, {color: t.text}]}>Aurelia</Text>
          <Text style={{color: t.dim, fontSize: 11, letterSpacing: 2, fontWeight: '700'}}>LOCAL LIBRARY</Text>
        </View>
        <Pressable onPress={() => { setDark(!dark); toast(dark ? 'Light mode' : 'Dark mode'); }} style={styles.iconBtn}>
          <Icon name={dark ? 'sun' : 'moon'} size={24} color={t.text} />
        </Pressable>
        <Pressable onPress={() => { setTab('Search'); setSearchOpen(true); }} style={styles.iconBtn}>
          <Icon name="search" size={24} color={t.text} />
        </Pressable>
        <Pressable onPress={importFiles} style={styles.iconBtn}><Icon name="plus" size={26} color={t.text} /></Pressable>
        <Pressable accessibilityLabel="Settings" onPress={() => setShowSettings(true)} style={styles.iconBtn}>
          <Icon name="settings" size={24} color={t.text} />
        </Pressable>
      </View>
      </Animated.View>

      <View style={{flex: 1}}>
        {loading
          ? <View style={{flex: 1}}><View style={{paddingHorizontal: 14}}>{pageHeader}</View><View style={styles.empty}><ActivityIndicator size="large" color={t.primary} /><Text style={{color: t.dim, marginTop: 12}}>Scanning your library…</Text></View></View>
          : denied
            ? <ScrollView contentContainerStyle={styles.listPad}>{pageHeader}<Empty title="Library access needed" sub="Allow audio access so Kat Music can find your songs." actionLabel="Allow access" onAction={scan} /></ScrollView>
            : tab === 'Search' && !group
              ? renderSearch()
              : renderCollection()}
      </View>

      {!!undo && (
        <View style={[styles.undoBar, {backgroundColor: t.card2}]}>
          <Text style={{color: t.text, flex: 1}} numberOfLines={1}>Removed {undo.track.title}</Text>
          <Pressable onPress={async () => { await TrackPlayer.add(toPlayerTrack(undo.track), undo.index); refreshQueue(); setUndo(null); }}>
            <Text style={{color: t.primary, fontWeight: '700'}}>UNDO</Text>
          </Pressable>
        </View>
      )}

      {renderMini()}

      <View style={[styles.bottomNav, {backgroundColor: t.card, borderColor: t.line}]}>
        {[['Home', 'home'], ['Library', 'library'], ['Search', 'search'], ['Playlists', 'queue']].map(([label, icon]) => (
          <Pressable key={label} onPress={() => {
            expandHeader(); setTab(label); setGroup(null);
            if (label === 'Home') { setChip('Songs'); setSearchOpen(false); }
            if (label === 'Library') { setChip('Songs'); setSearchOpen(false); }
            if (label === 'Search') { setSearchOpen(true); }
            if (label === 'Playlists') { setChip('Playlists'); setSearchOpen(false); }
          }} style={styles.navItem}>
            <Icon name={icon} size={22} color={tab === label ? t.primary : t.dim} />
            <Text style={[styles.navLabel, {color: tab === label ? t.primary : t.dim}]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {renderPlayer()}
      {renderSettings()}
      {renderStats()}

      <Modal visible={!!menu} transparent animationType="none" onRequestClose={() => closeSheet()}>
        <Animated.View style={[styles.scrim, {backgroundColor: sheetY.interpolate({
          inputRange: [0, 560], outputRange: ['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)']})}]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => closeSheet()} />
          <Animated.View style={[styles.sheet, {backgroundColor: t.card, borderColor: t.line,
            transform: [{translateY: sheetY}]}]}>
            <View {...sheetPan.panHandlers} style={{paddingBottom: 4}}>
              <View style={[styles.sheetHandle, {backgroundColor: t.dim}]} />
            </View>
            <View style={styles.sheetHead}>
              {menu && menu.artwork
                ? <Image key={menu.artwork} source={{uri: menu.artwork}} fadeDuration={0} style={styles.sheetArt} />
                : <View style={[styles.sheetArt, styles.thumbFallback, {backgroundColor: t.card2}]}><Icon name="album" size={24} color={t.dim} /></View>}
              <View style={{flex: 1, minWidth: 0}}>
                <Text numberOfLines={2} style={[styles.sheetTitle, {color: t.text}]}>{menu && menu.title}</Text>
                {!!(menu && menu.subtitle) && <Text numberOfLines={1} style={{color: t.dim, marginTop: 2}}>{menu.subtitle}</Text>}
              </View>
              <Pressable accessibilityLabel="Close" onPress={() => closeSheet()} style={styles.iconBtn}>
                <Icon name="close" size={20} color={t.dim} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {menu && menu.items.map((item, i) => (
                <Pressable key={i} onPress={() => closeSheet(() => setTimeout(item.onPress, 30))}
                  style={({pressed}) => [styles.sheetItem, {backgroundColor: pressed ? t.card2 : 'transparent'}]}>
                  <View style={[styles.sheetItemIcon, {backgroundColor: item.danger ? 'rgba(239,68,68,0.12)' : 'rgba(124,231,193,0.10)', borderColor: t.line}]}>
                    <Icon name={item.icon || 'play'} size={20} color={item.danger ? DESTRUCTIVE : t.primary} />
                  </View>
                  <View style={{flex: 1, minWidth: 0}}>
                    <Text style={{color: item.danger ? DESTRUCTIVE : t.text, fontSize: 16, fontWeight: '600'}}>{item.label}</Text>
                    {!!item.hint && <Text numberOfLines={1} style={{color: t.dim, fontSize: 12, marginTop: 1}}>{item.hint}</Text>}
                  </View>
                  <Text style={{color: t.faint, fontSize: 18}}>›</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Animated.View>
        </Animated.View>
      </Modal>

      <Modal visible={!!prompt} transparent animationType="fade" onRequestClose={() => setPrompt(null)}>
        <View style={styles.scrimCenter}>
          <View style={[styles.dialog, {backgroundColor: t.card}]}>
            <Text style={[styles.sheetTitle, {color: t.text}]}>{prompt && prompt.title}</Text>
            <TextInput
              defaultValue={prompt ? prompt.value : ''} autoFocus
              onChangeText={v => { if (prompt) { prompt.value = v; } }}
              placeholder="Playlist name" placeholderTextColor={t.dim}
              style={[styles.promptInput, {color: t.text, borderColor: t.line}]} />
            <View style={{flexDirection: 'row', justifyContent: 'flex-end', gap: 18, marginTop: 16}}>
              <Pressable onPress={() => setPrompt(null)}><Text style={{color: t.dim, fontWeight: '700'}}>CANCEL</Text></Pressable>
              <Pressable onPress={() => { const p = prompt; setPrompt(null); if (p) { p.onSubmit(p.value || ''); } }}>
                <Text style={{color: t.primary, fontWeight: '700'}}>SAVE</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={!!details} transparent animationType="fade" onRequestClose={() => setDetails(null)}>
        <Pressable style={styles.scrimCenter} onPress={() => setDetails(null)}>
          <View style={[styles.dialog, {backgroundColor: t.card}]}>
            {details && (
              <>
                <Text style={[styles.sheetTitle, {color: t.text}]}>{details.title}</Text>
                <Text style={{color: t.dim, lineHeight: 23}}>
                  Artist: {details.artist}{'\n'}Album: {details.album}{'\n'}
                  Format: {extOf(details)}{isLossless(details) ? ' (lossless)' : ''}{'\n'}
                  Duration: {fmt(details.duration)}{'\n'}Size: {fmtSize(details.size)}
                  {details.year ? `\nYear: ${details.year}` : ''}
                  {details.path ? `\nPath: ${details.path}` : ''}
                </Text>
              </>
            )}
          </View>
        </Pressable>
      </Modal>

      <Modal visible={!!lyrics} animationType="slide" onRequestClose={() => setLyrics(null)}>
        <View style={[styles.screen, {backgroundColor: '#050607'}]}>
          <View style={styles.header}>
            <Pressable onPress={() => setLyrics(null)} style={styles.iconBtn}><Icon name="back" size={26} color="#fff" /></Pressable>
            <View style={{flex: 1}}>
              <Text numberOfLines={1} style={[styles.headerTitle, {color: '#fff'}]}>{lyrics && lyrics.track.title}</Text>
              <Text style={{color: '#A8B0BD'}}>{lyrics && lyrics.track.artist}</Text>
            </View>
          </View>
          <ScrollView contentContainerStyle={{padding: 22, paddingBottom: 60}}>
            <Text style={{color: '#FAFAFA', fontSize: 19, lineHeight: 30}}>
              {lyrics && lyrics.text ? lyrics.text : 'No lyrics file found.\n\nPlace a .lrc or .txt file with the same name next to the song and Kat Music will show it here.'}
            </Text>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 14, paddingBottom: 6, gap: 4},
  headerTitle: {fontSize: 21, fontWeight: '800', flex: 1},
  logo: {width: 38, height: 38, borderRadius: 12, backgroundColor: CORAL, alignItems: 'center', justifyContent: 'center', marginRight: 8},
  wordmark: {fontSize: 17, fontWeight: '900', letterSpacing: 2},
  iconBtn: {width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)'},
  kicker: {fontSize: 11, fontWeight: '800', letterSpacing: 3, paddingHorizontal: 16, marginTop: 10},
  masthead: {fontSize: 34, fontWeight: '800', letterSpacing: -0.5, paddingHorizontal: 16, marginTop: 2},
  heroArt: {width: 68, height: 68, borderRadius: 16},
  heroTitle: {fontSize: 19, fontWeight: '800', marginTop: 3},
  codecBadge: {alignSelf: 'flex-start', marginTop: 7, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, fontSize: 10, fontWeight: '800', letterSpacing: 1, overflow: 'hidden'},
  railHead: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginTop: 6, marginBottom: 10},
  railTitle: {fontSize: 19, fontWeight: '800'},
  rail: {paddingHorizontal: 16, paddingBottom: 14, gap: 14},
  card: {width: 120},
  cardArt: {width: 120, height: 120, borderRadius: 16, marginBottom: 9},
  cardTitle: {fontSize: 13, fontWeight: '600'},
  cardSub: {fontSize: 12, marginTop: 2},
  mastSub: {fontSize: 12, fontWeight: '700', letterSpacing: 1.5, paddingHorizontal: 16, marginTop: 2, marginBottom: 8},
  shuffleRow: {flexDirection: 'row', paddingHorizontal: 16, marginBottom: 12},
  shufflePill: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999},
  searchBar: {flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 14, marginBottom: 12, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1},
  searchInput: {flex: 1, height: 46, fontSize: 16},
  chipsScroll: {flexGrow: 0},
  chips: {paddingHorizontal: 14, paddingBottom: 10, gap: 8},
  chip: {height: 36, paddingHorizontal: 15, justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)'},
  chipBtn: {paddingHorizontal: 12, paddingVertical: 8},
  listPad: {paddingHorizontal: 14, paddingBottom: 24},
  row: {height: 62, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, borderRadius: 12, marginBottom: 2},
  rowNum: {width: 28, fontWeight: '800', fontSize: 13},
  thumb: {width: 46, height: 46, borderRadius: 10},
  thumbFallback: {backgroundColor: CORAL, alignItems: 'center', justifyContent: 'center'},
  rowTitle: {fontSize: 15, fontWeight: '600'},
  rowSub: {fontSize: 13, marginTop: 2},
  rowDur: {fontSize: 13, fontVariant: ['tabular-nums']},
  groupHead: {flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10},
  groupTitle: {fontSize: 24, fontWeight: '900'},
  coralBtn: {backgroundColor: CORAL, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 999, marginTop: 16},
  coralBtnSmall: {backgroundColor: CORAL, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, flexDirection: 'row', alignItems: 'center'},
  coralBtnText: {color: '#04120E', fontWeight: '800'},
  empty: {alignItems: 'center', justifyContent: 'center', padding: 32},
  emptyTitle: {fontSize: 20, fontWeight: '800', marginTop: 14, textAlign: 'center'},
  emptySub: {marginTop: 6, textAlign: 'center', lineHeight: 20},
  queueActions: {flexDirection: 'row', gap: 22, paddingHorizontal: 16, paddingBottom: 12, marginTop: -4},
  undoBar: {flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 14, marginBottom: 8, padding: 14, borderRadius: 16},
  mini: {height: 68, flexDirection: 'row', alignItems: 'center', marginHorizontal: 12, marginBottom: 8, paddingHorizontal: 10, borderRadius: 22, borderWidth: 1, overflow: 'hidden'},
  miniGlassHighlight: {position: 'absolute', top: 0, left: 14, right: 14, height: 1, backgroundColor: 'rgba(255,255,255,0.22)'},
  miniCtrl: {width: 40, height: 44, alignItems: 'center', justifyContent: 'center'},
  miniProgress: {position: 'absolute', bottom: 0, left: 0, height: 3, backgroundColor: CORAL},
  miniArt: {width: 44, height: 44, borderRadius: 10},
  miniPlay: {width: 50, height: 50, borderRadius: 25, backgroundColor: CORAL, alignItems: 'center', justifyContent: 'center'},
  bottomNav: {height: 66, flexDirection: 'row', borderTopWidth: 1, paddingHorizontal: 8},
  navItem: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3},
  navLabel: {fontSize: 10, fontWeight: '500'},
  player: {flex: 1, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 22, overflow: 'hidden'},
  playerTop: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  nowPlaying: {color: CORAL, fontWeight: '800', letterSpacing: 3, fontSize: 12},
  artWrap: {marginTop: 10, alignSelf: 'center'},
  art: {width: 330, height: 330, maxWidth: '100%', borderRadius: 32, alignItems: 'center', justifyContent: 'center'},
  vizOverlay: {position: 'absolute', bottom: 10, left: 0, right: 0, alignItems: 'center'},
  viz: {flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 3, height: 52, paddingHorizontal: 12, paddingVertical: 6},
  playerMeta: {flexDirection: 'row', alignItems: 'flex-start', marginTop: 20, gap: 4},
  playerTitle: {color: '#FAFAFA', fontSize: 28, fontWeight: '900', lineHeight: 33},
  playerArtist: {color: '#A8B0BD', fontSize: 16, fontWeight: '600', marginTop: 4},
  playerAlbum: {color: '#A8B0BD', marginTop: 2},
  signalPill: {alignSelf: 'flex-start', marginTop: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: GOLD_SOFT, borderWidth: 1, borderColor: 'rgba(124,231,193,0.35)'},
  signalText: {color: CORAL, fontSize: 12, fontWeight: '700', letterSpacing: 0.5},
  seekWrap: {marginTop: 22, paddingVertical: 12},
  seekTrack: {height: 4, borderRadius: 2, backgroundColor: '#1F232C'},
  seekFill: {height: 4, borderRadius: 2, backgroundColor: CORAL},
  seekThumb: {position: 'absolute', top: -2.5, width: 9, height: 9, borderRadius: 5, backgroundColor: '#fff', marginLeft: -4.5},
  timeRow: {flexDirection: 'row', justifyContent: 'space-between'},
  timeText: {color: '#A8B0BD', fontVariant: ['tabular-nums']},
  transport: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, paddingHorizontal: 2},
  playBlock: {width: 76, height: 76, borderRadius: 38, backgroundColor: CORAL, alignItems: 'center', justifyContent: 'center'},
  repeatOne: {position: 'absolute', top: 2, right: 4, color: CORAL, fontSize: 11, fontWeight: '900'},
  volumeRow: {flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18},
  volumeSlider: {flex: 1, paddingVertical: 14},
  volumeTrack: {height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.16)'},
  volumeFill: {height: 6, borderRadius: 3, backgroundColor: CORAL},
  volumeThumb: {position: 'absolute', top: -5, width: 16, height: 16, borderRadius: 8, backgroundColor: '#fff', borderWidth: 2, borderColor: CORAL, marginLeft: -8},
  playerActions: {flexDirection: 'row', justifyContent: 'space-between', marginTop: 20},
  actionBtn: {alignItems: 'center', gap: 3, minWidth: 56, paddingVertical: 6},
  actionText: {color: '#A8B0BD', fontSize: 11, fontWeight: '700'},
  section: {fontSize: 12, fontWeight: '900', letterSpacing: 2, marginTop: 22, marginBottom: 8},
  settingRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1},
  statGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  statCard: {width: '47%', padding: 16, borderRadius: 16},
  statValue: {fontSize: 28, fontWeight: '900'},
  scrim: {flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end'},
  scrimCenter: {flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 24},
  sheet: {borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 22, maxHeight: '82%'},
  sheetHandle: {alignSelf: 'center', width: 42, height: 5, borderRadius: 3, opacity: 0.45, marginBottom: 14},
  sheetHead: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 14},
  sheetArt: {width: 52, height: 52, borderRadius: 14},
  sheetItemIcon: {width: 42, height: 42, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center'},
  sheetTitle: {fontSize: 18, fontWeight: '800', lineHeight: 23},
  sheetItem: {flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 58, paddingHorizontal: 8, paddingVertical: 8, borderRadius: 16},
  dialog: {borderRadius: 20, padding: 20},
  promptInput: {borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, height: 48, fontSize: 16},
});
