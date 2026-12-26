import { Image } from "react-native";
import { STORAGE_KEYS } from "./src/storage/keys";
import {
  createAccentTheme,
  readableAccent,
  alphaColor,
} from "./src/theme/colors";
import AccentPicker from "./src/components/AccentPicker";
import SoundStudio from "./src/components/SoundStudio";
import PlaylistManager from "./src/components/PlaylistManager";
import ListeningInsights from "./src/components/ListeningInsights";

import { buildSmartPlaylists } from "./src/features/playlists/smartPlaylists";

import {
  MAX_PLAYLIST_FILE_BYTES,
  safePlaylistFilename,
  exportM3U8,
  parseM3U,
  matchPlaylistEntries,
  availablePlaylistName,
} from "./src/features/playlists/playlistExchange";

import {
  migratePlaylists,
  validatePlaylistName,
  createPlaylistRecord,
  renamePlaylist,
  addPlaylistTracks,
  removePlaylistTracks,
  movePlaylistTrack,
  setPlaylistDescription,
} from "./src/features/playlists/playlistEngine";
import LyricsManager, { lyricsStore } from "./src/components/LyricsManager";

import {
  loadLocalLyrics,
  createLyricsRequestGate,
} from "./src/features/lyrics/lyricsRepository";
import { createSessionEqualizer } from "./src/services/sessionEqualizer";
import { createRetryBudget } from "./src/services/retryBudget";

import {
  readAudioSession,
  sameAudioSession,
} from "./src/services/audioSession";

import {
  createCustomProfile,
  isValidCustomProfile,
} from "./src/services/customEqualizer";
import { decodeStoredEntries } from "./src/storage/validation";

import {
  mergeLibraryTracks,
  buildTrackIndex,
} from "./src/features/library/libraryIndex";

import {
  runPlaybackOperation,
  isPlaybackBusy,
} from "./src/services/playbackCoordinator";

import {
  fmt,
  fmtSize,
  fmtDur,
  extOf,
  isLossless,
  formatBadge,
  qualityTier,
} from "./src/utils/formatters";

import {
  CORAL,
  GOLD_SOFT,
  DESTRUCTIVE,
  VERSION,
  PLAYER_SHADE,
  BAUHAUS_RED,
  PLAYER_H,
  PLAYER_W,
  DIAL_SIZE,
  THEMES,
} from "./src/theme/tokens";

import { setupPlayer } from "./src/services/playerSetup";
import {
  initialOnline,
  onlineQueueReducer,
  validOnline,
} from "./src/features/online/onlineQueue";
import OnlineSearchSection from "./src/components/OnlineSearchSection";

import {
  CHIPS,
  SORTS,
  sortTracks,
  buildLibraryGroups,
  searchLibrary,
} from "./src/features/library/libraryUtils";

import {
  shuffleArr,
  toPlayerTrack,
  clampQueueIndex,
  withEntryIds,
  resolveEntryIndex,
} from "./src/features/playback/queueUtils";
import {
  recordPlay,
  validateHistory,
} from "./src/features/history/playHistory";
import HistorySection from "./src/components/HistorySection";
import { sleepFadeVolume } from "./src/features/playback/sleepFade";
import CarMode from "./src/components/CarMode";
import OfflineAudioSheet from "./src/components/OfflineAudioSheet";
import DownloadQualitySheet from "./src/components/DownloadQualitySheet";
import {
  offlineTrack,
  addOfflineTrack,
} from "./src/features/downloads/offlineAudio";
import { directAudio } from "./src/features/online/nativeSource";
import OfficialOnlinePlayer from "./src/components/OfficialOnlinePlayer";
import { radioContinuation } from "./src/features/playback/smartQueue";
import {
  encodeQueueCode,
  decodeQueueCode,
} from "./src/features/playback/listenTogether";
import { wrappedStats } from "./src/features/insights/wrapped";
import { fetchManifest, updateDecision } from "./src/features/ota/ota";

import { calculateStatistics } from "./src/features/insights/statistics";

import { createListeningHistory } from "./src/features/insights/listeningHistory";

import { analyticsStore } from "./src/services/analyticsStore";

import {
  ArtworkImage,
  BauhausArtwork,
} from "./src/components/ArtworkComponents";

import MiniProgress from "./src/components/MiniProgress";

import TrackRow from "./src/components/TrackRow";
import QueueRow from "./src/components/QueueRow";
import AnimatedGradientBackground from "./src/components/AnimatedGradientBackground";
import SplashKnot from "./src/components/SplashKnot";
import useStableEvent from "./src/hooks/useStableEvent";
import { selectCollection } from "./src/features/library/collectionSelector";

import BauhausPlayerDial from "./src/components/BauhausPlayerDial";

import { GlassButton, BottomNav } from "./src/components/NavigationControls";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  BackHandler,
  Easing,
  FlatList,
  Modal,
  NativeModules,
  PanResponder,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  ToastAndroid,
  Vibration,
  View,
} from "react-native";
import TrackPlayer, {
  Event,
  RepeatMode,
  State,
  useActiveTrack,
  usePlaybackState,
} from "react-native-track-player";
import AsyncStorage from "@react-native-async-storage/async-storage";
import DocumentPicker from "react-native-document-picker";

import {
  collectImportedMetadata,
  mergeImportedMetadata,
} from "./src/features/library/enrichImportedTracks";
import RNFS from "react-native-fs";
import Icon from "./src/icons";

import LineIcon, { HopDots } from "./src/components/LineIcons";

import {
  EQ_PRESETS,
  normalizePreset,
  getPresetLabel,
} from "./src/services/equalizer";
import { streamTrack } from "./src/services/nativeStreaming";

const { KatLibrary, KatExtras } = NativeModules;
const sessionEqualizer = createSessionEqualizer(KatExtras);

const equalizer = {
  isSupported: sessionEqualizer.supported,
  applyPreset: sessionEqualizer.applyPreset,
};
const customEqualizer = sessionEqualizer;
let skipDirection = 1; // +1 next (slide from right), -1 previous (from left)
const toast = (msg) => ToastAndroid.show(msg, ToastAndroid.SHORT);
// ---- Stable (module-level) animated components ----
// Defined OUTSIDE App so React never remounts them on App re-renders.
// v15.2.0 (video review): sliders/visualizer are Animated.Value-driven —
// dragging never setStates per move, and touch math uses pageX against a
// measured track origin. The old locationX math jumped whenever the finger
// crossed the moving thumb/fill child views — that was the volume jitter.

export default function App() {
  const [dark, setDark] = useState(true);

  const [tracks, setTracks] = useState([]);
  const [imported, setImported] = useState([]);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [tab, setTab] = useState("Home");
  const [chip, setChip] = useState("Songs");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [group, setGroup] = useState(null); // {type,name,tracks}
  const [favs, setFavs] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [managedPlaylistId, setManagedPlaylistId] = useState(null);
  const playlistImportBusyRef = useRef(false);

  const managedPlaylist = playlists.find(
    (item) => item.id === managedPlaylistId,
  );
  const [counts, setCounts] = useState({});
  const [recent, setRecent] = useState([]);
  const [playHistory, setPlayHistory] = useState([]);
  const [online, dispatchOnline] = React.useReducer(
    onlineQueueReducer,
    initialOnline,
  );
  const [searchOnline, setSearchOnline] = useState(false);
  const [carMode, setCarMode] = useState(false);
  const [otaState, setOtaState] = useState(null); // {manifest, downloading}
  const playHistoryRef = useRef([]);
  const [lastPlayedAt, setLastPlayedAt] = useState({});

  const listeningHistoryRef = useRef(createListeningHistory());

  // Analytics persistence is owned by the playback service.
  const [settings, setSettings] = useState({
    haptics: true,
    autoplay: false,
    visualizer: "bars",
    compact: false,
    speed: 1,
    eq: "flat",
    customEq: null,
    accentColor: null,
    gradientBackground: true,
  });

  const t = useMemo(
    () =>
      createAccentTheme(
        dark ? THEMES.dark : THEMES.light,
        settings.accentColor,
      ),
    [dark, settings.accentColor],
  );

  const playerAccent = useMemo(
    () =>
      settings.accentColor
        ? readableAccent(settings.accentColor, PLAYER_SHADE)
        : BAUHAUS_RED,
    [settings.accentColor],
  );

  const playerControlAccent = settings.accentColor ? playerAccent : "#D8B978";

  const [storageReady, setStorageReady] = useState(false);
  const storageReadyRef = useRef(false);

  const [eqState, setEqState] = useState(null);
  const [eqBusy, setEqBusy] = useState(false);
  const eqBusyRef = useRef(false);
  const eqRequestRef = useRef(0);
  const eqRestoreKeyRef = useRef(null);

  const eqRetryBudgetRef = useRef(createRetryBudget(3, 500));

  const eqRetryTimerRef = useRef(null);

  const [eqRetryTick, setEqRetryTick] = useState(0);

  useEffect(() => {
    return () => {
      clearTimeout(eqRetryTimerRef.current);
    };
  }, []);
  const [audioSession, setAudioSession] = useState(null);
  const audioSessionRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let pending = false;

    const refreshSession = async () => {
      if (cancelled || pending) return;

      pending = true;

      try {
        const next = await readAudioSession(KatExtras);

        if (cancelled) return;

        const previous = audioSessionRef.current;

        if (
          !previous ||
          previous.available !== next.available ||
          previous.sessionId !== next.sessionId ||
          previous.generation !== next.generation
        ) {
          audioSessionRef.current = next;
          eqRestoreKeyRef.current = null;
          setEqState(null);
          setAudioSession(next);
        }
      } finally {
        pending = false;
      }
    };

    refreshSession();

    const timer = setInterval(refreshSession, 1500);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const applyEqualizerPreset = async (preset) => {
    if (!storageReadyRef.current) {
      toast("Audio settings are still loading");
      return;
    }

    if (eqBusyRef.current) {
      toast("Equalizer is updating");
      return;
    }

    if (!audioSessionRef.current?.available) {
      toast("Start playback to enable audio effects");
      return;
    }

    if (!equalizer.isSupported()) {
      toast("Equalizer unavailable on this device");
      return;
    }

    eqBusyRef.current = true;
    setEqBusy(true);

    clearTimeout(eqRetryTimerRef.current);
    eqRetryTimerRef.current = null;
    eqRetryBudgetRef.current.reset();
    eqRestoreKeyRef.current = null;

    const request = ++eqRequestRef.current;
    const session = audioSessionRef.current;

    try {
      await equalizer.applyPreset(preset, session);

      if (
        request !== eqRequestRef.current ||
        !sameAudioSession(session, audioSessionRef.current)
      ) {
        return;
      }

      setSettings((previous) => ({
        ...previous,
        eq: preset,
      }));

      if (customEqualizer.supported()) {
        try {
          setEqState(await customEqualizer.read(session));
        } catch (error) {
          setEqState(null);
        }
      }

      toast(`EQ: ${getPresetLabel(preset)}`);
    } catch (error) {
      console.warn("[Aurelia] Equalizer preset failed", error);

      eqRestoreKeyRef.current = null;
      setEqState(null);

      toast("Unable to apply equalizer preset");
    } finally {
      if (request === eqRequestRef.current) {
        eqBusyRef.current = false;
        setEqBusy(false);
      }
    }
  };

  const runStudioOperation = async (operation, { readOnly = false } = {}) => {
    if (
      eqBusyRef.current ||
      !storageReadyRef.current ||
      !audioSessionRef.current?.available
    ) {
      return;
    }

    eqBusyRef.current = true;
    setEqBusy(true);

    if (!readOnly) {
      clearTimeout(eqRetryTimerRef.current);
      eqRetryTimerRef.current = null;
      eqRetryBudgetRef.current.reset();
      eqRestoreKeyRef.current = null;
    }

    const session = audioSessionRef.current;

    try {
      await operation(session);
    } catch (error) {
      console.warn("[Aurelia] Sound Studio failed", error);

      setEqState(null);
      eqRestoreKeyRef.current = null;

      toast("Audio effect unavailable");
    } finally {
      eqBusyRef.current = false;
      setEqBusy(false);
    }
  };

  const loadStudio = () =>
    runStudioOperation(
      async (session) => {
        const state = await customEqualizer.read(session);

        if (sameAudioSession(session, audioSessionRef.current)) {
          setEqState(state);
        }
      },
      { readOnly: true },
    );

  const selectStudioPreset = (preset) =>
    runStudioOperation(async (session) => {
      await equalizer.applyPreset(preset, session);

      setSettings((previous) => ({
        ...previous,
        eq: preset,
      }));

      setEqState(await customEqualizer.read(session));
    });

  const changeStudioBand = (index, gainMb) =>
    runStudioOperation(async (session) => {
      const state = await customEqualizer.setBand(index, gainMb, session);
      const profile = createCustomProfile(state);

      setEqState(state);

      setSettings((previous) => ({
        ...previous,
        eq: "custom",
        customEq: profile,
      }));
    });

  const restoreStudioProfile = () =>
    runStudioOperation(async (session) => {
      if (!isValidCustomProfile(settings.customEq)) {
        throw new Error("No valid custom profile");
      }

      const state = await customEqualizer.applyProfile(
        settings.customEq,
        session,
      );

      setEqState(state);

      setSettings((previous) => ({
        ...previous,
        eq: "custom",
      }));
    });

  const resetStudio = () =>
    runStudioOperation(async (session) => {
      const state = await customEqualizer.reset(session);

      setEqState(state);

      setSettings((previous) => ({
        ...previous,
        eq: "flat",
      }));
    });

  const [sort, setSort] = useState("title");
  const [sortAsc, setSortAsc] = useState(true);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [playerQueueOpen, setPlayerQueueOpen] = useState(false);
  const [queueDragging, setQueueDragging] = useState(false);
  const [dragSlot, setDragSlot] = useState(null);
  const [carouselPreview, setCarouselPreview] = useState(null);
  const [dotsHop, setDotsHop] = useState(0);
  const [splashDone, setSplashDone] = useState(false);
  const favPop = useRef(new Animated.Value(0)).current;
  const miniSlide = useRef(new Animated.Value(80)).current;
  const carouselPreviewRef = useRef(null);
  const suppressSlideRef = useRef(false);

  useEffect(() => {
    if (!playerOpen) {
      setPlayerQueueOpen(false);
    }
  }, [playerOpen]);
  const playerDragY = useRef(new Animated.Value(0)).current;
  // Queue sheet: own slide-up over the player; swipe-down on its header
  // (grab pill / mini strip / title row) drags it closed, YT-style.
  const queueSheetY = useRef(new Animated.Value(PLAYER_H)).current;
  const openQueueSheet = useCallback(() => {
    queueSheetY.setValue(PLAYER_H);
    setPlayerQueueOpen(true);
    requestAnimationFrame(() => {
      Animated.timing(queueSheetY, {
        toValue: 0,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
  }, [queueSheetY]);
  const closeQueueSheet = useCallback(() => {
    Animated.timing(queueSheetY, {
      toValue: PLAYER_H,
      duration: 260,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setPlayerQueueOpen(false);
    });
  }, [queueSheetY]);
  // Swipe-down-to-close via touch observation on the sheet header
  // (PanResponder capture proved unreliable against header Pressables).
  const queueHeaderTouchRef = useRef(null);
  const queueHeaderHandlers = {
    onTouchStart: (e) => {
      queueHeaderTouchRef.current = { y: e.nativeEvent.pageY, dy: 0 };
    },
    onTouchMove: (e) => {
      const start = queueHeaderTouchRef.current;
      if (!start) return;
      start.dy = Math.max(0, e.nativeEvent.pageY - start.y);
      if (start.dy > 4) queueSheetY.setValue(start.dy);
    },
    onTouchEnd: () => {
      const start = queueHeaderTouchRef.current;
      queueHeaderTouchRef.current = null;
      if (!start) return;
      if (start.dy > 90) {
        closeQueueSheet();
      } else if (start.dy > 4) {
        Animated.spring(queueSheetY, {
          toValue: 0,
          useNativeDriver: true,
          speed: 22,
          bounciness: 3,
        }).start();
      }
    },
    onTouchCancel: () => {
      queueHeaderTouchRef.current = null;
      Animated.spring(queueSheetY, {
        toValue: 0,
        useNativeDriver: true,
        speed: 22,
        bounciness: 3,
      }).start();
    },
  };
  const queueSheetPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        g.dy > 10 && g.dy > Math.abs(g.dx) * 1.2,
      onPanResponderMove: (_, g) => queueSheetY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 90 || g.vy > 0.6) {
          Animated.timing(queueSheetY, {
            toValue: PLAYER_H,
            duration: 220,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }).start(({ finished }) => {
            if (finished) setPlayerQueueOpen(false);
          });
        } else {
          Animated.spring(queueSheetY, {
            toValue: 0,
            useNativeDriver: true,
            speed: 22,
            bounciness: 3,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(queueSheetY, {
          toValue: 0,
          useNativeDriver: true,
          speed: 22,
          bounciness: 3,
        }).start();
      },
    }),
  ).current;
  const playerDragX = useRef(new Animated.Value(0)).current;
  const playerAxisRef = useRef(null);
  // Own native-driver slide over a transparent modal: the stock Modal
  // "slide" animation exposed the white modal window behind the player
  // (white flash on open/close in the screen recording).
  const openPlayer = useCallback(() => {
    playerDragX.setValue(0);
    playerDragY.setValue(PLAYER_H);
    setPlayerOpen(true);
    // Start after the Modal mounts; starting before mount left the
    // sheet translated off-screen and the tap appeared to do nothing.
    requestAnimationFrame(() => {
      Animated.timing(playerDragY, {
        toValue: 0,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
  }, [playerDragX, playerDragY]);
  const dragYRef = useRef(0);

  const closePlayer = useCallback(
    (after) => {
      const remaining = Math.max(0, PLAYER_H - dragYRef.current);
      const duration = Math.max(120, Math.min(300, remaining * 0.45));
      Animated.timing(playerDragY, {
        toValue: PLAYER_H,
        duration,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) {
          return;
        }
        setPlayerOpen(false);
        dragYRef.current = 0;
        playerDragY.setValue(0);
        playerDragX.setValue(0);
        if (after) {
          after();
        }
      });
    },
    [playerDragX, playerDragY],
  );
  const [queue, setQueue] = useState([]);
  const queueRef = useRef([]);
  const [repeat, setRepeat] = useState(RepeatMode.Off);
  const [shuffled, setShuffled] = useState(false);
  const shuffledRef = useRef(false);
  const volumeRef = useRef(1); // sleep-timer fade restore (no volume bar in player)
  const [sleepMin, setSleepMin] = useState(0);
  const [ab, setAb] = useState({ a: null, b: null });
  const [menu, setMenu] = useState(null); // {title, items:[{label,onPress,danger}]}
  const sheetY = useRef(new Animated.Value(560)).current;
  useEffect(() => {
    if (menu) {
      sheetY.setValue(560);
      Animated.spring(sheetY, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 3,
        speed: 16,
      }).start();
    }
  }, [menu, sheetY]);
  const closeSheet = useCallback(
    (after) => {
      Animated.timing(sheetY, {
        toValue: 560,
        duration: 190,
        useNativeDriver: true,
      }).start(() => {
        setMenu(null);
        if (after) {
          after();
        }
      });
    },
    [sheetY],
  );
  const sheetPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (e, g) =>
        g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (e, g) => {
        if (g.dy > 0) {
          sheetY.setValue(g.dy);
        }
      },
      onPanResponderRelease: (e, g) => {
        if (g.dy > 90 || g.vy > 0.7) {
          closeSheetRef.current();
        } else {
          Animated.spring(sheetY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 4,
          }).start();
        }
      },
      onPanResponderTerminate: () =>
        Animated.spring(sheetY, { toValue: 0, useNativeDriver: true }).start(),
    }),
  ).current;
  const closeSheetRef = useRef(closeSheet);
  closeSheetRef.current = closeSheet;
  const [prompt, setPrompt] = useState(null); // {title, value, onSubmit}
  const [details, setDetails] = useState(null);
  const [lyrics, setLyricsState] = useState(null);

  const lyricsRequestRef = useRef(null);

  if (!lyricsRequestRef.current) {
    lyricsRequestRef.current = createLyricsRequestGate();
  }

  const setLyrics = (value) => {
    if (value === null) {
      lyricsRequestRef.current.cancel();
    }

    setLyricsState(value);
  };

  useEffect(() => {
    return () => lyricsRequestRef.current.cancel();
  }, []);
  const [offlineOpen, setOfflineOpen] = useState(false);
  const [copyTrack, setCopyTrack] = useState(null);
  useEffect(() => {
    if (!playerOpen) setCopyTrack(null);
  }, [playerOpen]);
  const [showSettings, setShowSettings] = useState(false);
  const settingsScrollRef = useRef(null);
  const studioYRef = useRef(0);
  const openSettingsAt = (section) => {
    setShowSettings(true);
    setTimeout(() => {
      if (settingsScrollRef.current) {
        settingsScrollRef.current.scrollTo({
          y: section === "studio" ? Math.max(0, studioYRef.current - 12) : 0,
          animated: false,
        });
      }
    }, 350);
  };
  const [showStats, setShowStats] = useState(false);
  const [undo, setUndoState] = useState(null);
  const undoRef = useRef(null);

  const setUndo = useCallback((entry) => {
    undoRef.current = entry;
    setUndoState(entry);
  }, []);
  const [continueTrack, setContinueTrack] = useState(null);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  const headerCollapsedRef = useRef(false);
  const headerAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.timing(headerAnim, {
      toValue: headerCollapsed ? 0 : 1,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [headerCollapsed, headerAnim]);
  const listRef = useRef(null);
  const queueListRef = useRef(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [queueShowTop, setQueueShowTop] = useState(false);
  const backToTopRef = useRef(false);
  const queueTopRef = useRef(false);
  const handleScroll = (e) => {
    const y = e.nativeEvent.contentOffset.y;
    const showTop = y > 600;
    if (showTop !== backToTopRef.current) {
      backToTopRef.current = showTop;
      setShowBackToTop(showTop);
    }
    const collapsed = y > 56;
    if (collapsed !== headerCollapsedRef.current) {
      headerCollapsedRef.current = collapsed;
      setHeaderCollapsed(collapsed);
    }
  };
  const expandHeader = () => {
    headerCollapsedRef.current = false;
    setHeaderCollapsed(false);
  };

  const active = useActiveTrack();
  const playback = usePlaybackState();
  const playing = playback.state === State.Playing;
  const sleepRef = useRef(null);
  const stateRef = useRef({});
  stateRef.current = {
    favs,
    playlists,
    counts,
    recent,
    lastPlayedAt,
    settings,
    dark,
    imported,
  };

  const allTracks = useMemo(
    () => mergeLibraryTracks(imported, tracks),
    [imported, tracks],
  );

  const byId = useMemo(() => buildTrackIndex(allTracks), [allTracks]);
  const current = active ? byId[String(active.id)] || active : null;
  useEffect(() => {
    if (current && !playerOpen) {
      miniSlide.setValue(80);
      Animated.spring(miniSlide, {
        toValue: 0,
        useNativeDriver: true,
        speed: 18,
        bounciness: 4,
      }).start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!current, playerOpen]);
  const [artworkPalette, setArtworkPalette] = useState(null);
  const [animatedAccent, setAnimatedAccent] = useState(BAUHAUS_RED);
  const accentFromRef = useRef(BAUHAUS_RED);
  useEffect(() => {
    let alive = true;
    let timer = null;
    const uri = current ? current.artwork : null;
    if (!uri || !KatExtras || !KatExtras.palette) return undefined;
    KatExtras.palette(uri)
      .then((pal) => {
        if (!alive || !pal) return;
        setArtworkPalette(pal);
        if (!settings.accentColor && pal.mid) {
          const hex = (h) =>
            [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
          const raw = hex(pal.mid);
          const mx = Math.max(...raw, 1);
          const boost = (v) => Math.min(255, Math.round((v / mx) * 235));
          const from = hex(accentFromRef.current);
          const to = raw.map(boost);
          const start = Date.now();
          timer = setInterval(() => {
            const k = Math.min(1, (Date.now() - start) / 900);
            const c = from.map((v, i) => Math.round(v + (to[i] - v) * k));
            const next =
              "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
            accentFromRef.current = next;
            setAnimatedAccent(next);
            if (k >= 1) clearInterval(timer);
          }, 50);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, [current && current.id, settings.accentColor]);

  const favouriteIds = useMemo(() => new Set(favs), [favs]);

  const smartPlaylists = useMemo(
    () =>
      buildSmartPlaylists({
        tracks: allTracks,
        favourites: favs,
        counts,
        recent,
        lastPlayedAt,
      }),
    [allTracks, favs, counts, recent, lastPlayedAt],
  );

  // Restore the preferred preset when playback becomes active.
  useEffect(() => {
    if (
      !storageReady ||
      !audioSession?.available ||
      !equalizer.isSupported() ||
      eqBusyRef.current
    ) {
      return;
    }

    const useCustom =
      settings.eq === "custom" && isValidCustomProfile(settings.customEq);

    const preset = useCustom ? "custom" : normalizePreset(settings.eq);

    const session = audioSession;

    const key = JSON.stringify([
      session.sessionId,
      session.generation,
      preset,
      useCustom ? settings.customEq : null,
    ]);

    if (eqRestoreKeyRef.current === key) {
      return;
    }

    const budget = eqRetryBudgetRef.current;

    if (!budget.begin(key)) {
      return;
    }

    clearTimeout(eqRetryTimerRef.current);

    eqRestoreKeyRef.current = key;
    eqBusyRef.current = true;
    setEqBusy(true);

    const restore = async () => {
      try {
        let nextState = null;

        const before = await readAudioSession(KatExtras);

        if (!sameAudioSession(session, before)) {
          eqRestoreKeyRef.current = null;
          return;
        }

        if (useCustom) {
          nextState = await customEqualizer.applyProfile(
            settings.customEq,
            session,
          );
        } else {
          await equalizer.applyPreset(preset, session);

          if (customEqualizer.supported()) {
            nextState = await customEqualizer.read(session);
          }
        }

        const confirmed = await readAudioSession(KatExtras);

        if (
          sameAudioSession(session, confirmed) &&
          sameAudioSession(session, audioSessionRef.current)
        ) {
          setEqState(nextState);
        } else {
          eqRestoreKeyRef.current = null;
          setEqState(null);
        }
      } catch (error) {
        setEqState(null);

        const delay = budget.nextDelay(key);

        if (
          delay !== null &&
          sameAudioSession(session, audioSessionRef.current)
        ) {
          eqRetryTimerRef.current = setTimeout(() => {
            if (
              eqRestoreKeyRef.current === key &&
              sameAudioSession(session, audioSessionRef.current)
            ) {
              eqRestoreKeyRef.current = null;
              setEqRetryTick((previous) => previous + 1);
            }
          }, delay);
        } else {
          eqRestoreKeyRef.current = null;
        }

        console.warn("[Aurelia] Equalizer restoration failed", error);
      } finally {
        eqBusyRef.current = false;
        setEqBusy(false);
      }
    };

    restore();
  }, [
    storageReady,
    audioSession,
    settings.eq,
    settings.customEq,
    eqBusy,
    eqRetryTick,
  ]);
  // Home-screen widget stays in sync with playback.
  useEffect(() => {
    if (KatExtras && KatExtras.updateWidget) {
      KatExtras.updateWidget(
        current ? current.title : "Aurelia",
        current ? current.artist : "Tap to open",
        !!playing,
        current ? current.artwork || null : null,
      );
    }
  }, [current && current.id, playing]); // eslint-disable-line react-hooks/exhaustive-deps
  const castCurrentTrack = async () => {
    if (!current || !KatExtras) {
      return;
    }
    try {
      const state = await KatExtras.castState();
      if (!state.connected) {
        await KatExtras.showCast();
        toast("Pick a Cast device, then tap Cast again to send this song");
        return;
      }
      await KatExtras.castCurrent(
        current.path || current.url,
        current.title,
        current.artist,
        current.album || "",
        current.mime || "",
      );
      await TrackPlayer.pause().catch(() => {});
      toast(`Casting to ${state.device || "device"}`);
    } catch (e) {
      toast(String((e && e.message) || e));
    }
  };
  // Song-change slide: artwork + meta slide in from the skip direction.
  const trackSlideX = useRef(new Animated.Value(0)).current;
  const trackFade = useRef(new Animated.Value(1)).current;
  const prevTrackId = useRef(null);
  useLayoutEffect(() => {
    const id = current ? String(current.id) : null;
    if (!id || prevTrackId.current === id) {
      prevTrackId.current = id;
      return;
    }
    const first = prevTrackId.current === null;
    prevTrackId.current = id;
    if (first) {
      return;
    }
    const dir = skipDirection;
    skipDirection = 1;
    if (suppressSlideRef.current) {
      // Carousel swipe already slid the artwork into place.
      suppressSlideRef.current = false;
      trackSlideX.setValue(0);
      trackFade.setValue(1);
      return;
    }
    trackSlideX.setValue(72 * dir);
    trackFade.setValue(0.25);
    Animated.parallel([
      Animated.spring(trackSlideX, {
        toValue: 0,
        useNativeDriver: true,
        tension: 90,
        friction: 14,
      }),
      Animated.timing(trackFade, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [current, trackSlideX, trackFade]);

  const repeatRef = useRef(repeat);
  repeatRef.current = repeat;
  const skipLockRef = useRef(0);
  const skipBy = useCallback(
    (dir) =>
      runPlaybackOperation("skip", async () => {
        const now = Date.now();
        if (now - skipLockRef.current < 700) {
          return;
        }
        skipLockRef.current = now;
        skipDirection = dir;
        try {
          const [idx, q, st] = await Promise.all([
            TrackPlayer.getActiveTrackIndex().catch(() => null),
            TrackPlayer.getQueue().catch(() => []),
            TrackPlayer.getPlaybackState().catch(() => null),
          ]);
          if (idx === null || idx === undefined || !q.length) {
            skipLockRef.current = 0;
            return;
          }
          let target = idx + dir;
          if (target >= q.length) {
            if (repeatRef.current === RepeatMode.Queue) {
              target = 0;
            } else {
              toast("Last song in queue");
              skipLockRef.current = 0;
              return;
            }
          }
          if (target < 0) {
            if (repeatRef.current === RepeatMode.Queue) {
              target = q.length - 1;
            } else {
              toast("First song in queue");
              skipLockRef.current = 0;
              return;
            }
          }
          const wasPlaying =
            st && (st.state === State.Playing || st.state === State.Buffering);
          await TrackPlayer.skip(target);
          if (wasPlaying) {
            await TrackPlayer.play().catch(() => {});
          }
        } catch (error) {
          skipLockRef.current = 0;
          console.warn("[Aurelia] Skip failed", error);
          toast("Unable to skip track");
        }
      }),
    [],
  );
  const skipNext = useCallback(() => skipBy(1), [skipBy]);
  const skipPrevious = useCallback(() => skipBy(-1), [skipBy]); // swipe: always previous song
  // Previous BUTTON (player + mini-player): if more than 10s of the song
  // has played, first tap restarts it from the beginning; a second tap
  // (now under the 10s threshold) goes to the previous song. If under
  // 10s, a single tap goes straight to the previous song.
  const lastRestartRef = useRef(0);
  const previousPressed = useCallback(async () => {
    // Second tap shortly after a restart -> previous song, even if the
    // reported position has not caught up with the seek yet.
    if (Date.now() - lastRestartRef.current < 3000) {
      lastRestartRef.current = 0;
      skipBy(-1);
      return;
    }
    try {
      const prog = await TrackPlayer.getProgress().catch(() => null);
      if (prog && prog.position > 10) {
        lastRestartRef.current = Date.now();
        skipLockRef.current = 0; // allow the immediate second tap through
        await TrackPlayer.seekTo(0);
        return;
      }
    } catch (e) {}
    skipBy(-1);
  }, [skipBy]);

  const haptic = useCallback(() => {
    if (stateRef.current.settings.haptics) {
      Vibration.vibrate(12);
    }
  }, []);

  const persistenceQueueRef = useRef(Promise.resolve());

  const persist = useCallback(async () => {
    if (!storageReadyRef.current) {
      return;
    }

    const s = stateRef.current;

    const snapshot = [
      [STORAGE_KEYS.FAVOURITES, JSON.stringify(s.favs)],
      [STORAGE_KEYS.PLAYLISTS, JSON.stringify(s.playlists)],
      // Analytics keys are managed by analyticsStore.
      [STORAGE_KEYS.SETTINGS, JSON.stringify(s.settings)],
      [STORAGE_KEYS.DARK_MODE, JSON.stringify(s.dark)],
      [STORAGE_KEYS.IMPORTED, JSON.stringify(s.imported)],
    ];

    persistenceQueueRef.current = persistenceQueueRef.current
      .catch(() => {})
      .then(() => AsyncStorage.multiSet(snapshot))
      .catch((error) => {
        console.warn("[Aurelia] Persistence failed", error);
      });

    return persistenceQueueRef.current;
  }, []);

  useEffect(() => {
    if (!storageReady) {
      return;
    }

    const id = setTimeout(persist, 400);

    return () => clearTimeout(id);
  }, [
    storageReady,
    favs,
    playlists,
    counts,
    recent,
    lastPlayedAt,
    settings,
    dark,
    imported,
    persist,
  ]);

  const scanBusyRef = useRef(false);

  const scan = useCallback(async () => {
    if (scanBusyRef.current) {
      return;
    }

    scanBusyRef.current = true;
    setLoading(true);
    try {
      const perm =
        Platform.Version >= 33
          ? PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO
          : PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE;
      const granted = await PermissionsAndroid.request(perm, {
        title: "Aurelia library access",
        message:
          "Aurelia needs access to your audio files to build your offline library.",
        buttonPositive: "Allow",
        buttonNegative: "Deny",
      });
      if (Platform.Version >= 33) {
        PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        ).catch(() => {});
      }
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        setDenied(true);
        return;
      }
      setDenied(false);
      const list = await KatLibrary.scan();

      if (!Array.isArray(list)) {
        throw new Error("Invalid native library scan result");
      }

      setTracks(list);
    } catch (error) {
      console.warn("[Aurelia] Library scan failed", error);
      toast("Library scan failed");
    } finally {
      scanBusyRef.current = false;
      setLoading(false);
    }
  }, []);

  // init
  useEffect(() => {
    let cancelled = false;

    const initialize = async () => {
      try {
        await setupPlayer();
      } catch (error) {
        console.warn("[Aurelia] Player initialization failed", error);
        toast("Audio engine initialization failed");
      }

      try {
        const keys = [
          STORAGE_KEYS.FAVOURITES,
          STORAGE_KEYS.PLAYLISTS,
          STORAGE_KEYS.SETTINGS,
          STORAGE_KEYS.DARK_MODE,
          STORAGE_KEYS.IMPORTED,
          STORAGE_KEYS.RESUME,
        ];

        const entries = await AsyncStorage.multiGet(keys);

        const { values, invalidKeys } = decodeStoredEntries(entries);

        if (invalidKeys.length) {
          console.warn("[Aurelia] Invalid persisted storage keys", invalidKeys);
        }

        if (cancelled) {
          return;
        }

        if (values[STORAGE_KEYS.FAVOURITES] !== null) {
          setFavs(values[STORAGE_KEYS.FAVOURITES]);
        }

        if (values[STORAGE_KEYS.PLAYLISTS] !== null) {
          setPlaylists(migratePlaylists(values[STORAGE_KEYS.PLAYLISTS]));
        }

        // Analytics are hydrated independently by their repository.

        if (values[STORAGE_KEYS.SETTINGS] !== null) {
          setSettings((previous) => ({
            ...previous,
            ...values[STORAGE_KEYS.SETTINGS],
          }));
        }

        if (values[STORAGE_KEYS.DARK_MODE] !== null) {
          setDark(values[STORAGE_KEYS.DARK_MODE]);
        }

        if (values[STORAGE_KEYS.IMPORTED] !== null) {
          setImported(values[STORAGE_KEYS.IMPORTED]);
        }

        const resume = values[STORAGE_KEYS.RESUME];

        if (resume?.track) {
          setContinueTrack(resume);
        }

        if (invalidKeys.length) {
          toast("Some saved data is damaged. Automatic saving disabled.");

          if (!cancelled) {
            await scan();
          }

          return;
        }

        storageReadyRef.current = true;
        setStorageReady(true);
      } catch (error) {
        console.warn("[Aurelia] Storage hydration failed", error);
        toast("Saved data could not be loaded. Automatic saving disabled.");
      }

      if (!cancelled) {
        await scan();
      }
    };

    initialize();

    return () => {
      cancelled = true;
    };
  }, []);

  // Restore playback without replacing an active native queue.
  const restoredRef = useRef(false);
  const restoringRef = useRef(false);

  useEffect(() => {
    if (
      !storageReady ||
      loading ||
      restoredRef.current ||
      restoringRef.current ||
      !allTracks.length ||
      !continueTrack?.track
    ) {
      return;
    }

    restoringRef.current = true;

    const restore = async () => {
      let restorationStarted = false;

      try {
        if (restoredRef.current) {
          return;
        }

        await setupPlayer();

        const existingQueue = await TrackPlayer.getQueue();

        if (existingQueue.length > 0) {
          restoredRef.current = true;
          await refreshQueue();
          return;
        }

        const savedId = String(continueTrack.track.id);
        const ids = (
          Array.isArray(continueTrack.queueIds) && continueTrack.queueIds.length
            ? continueTrack.queueIds
            : [savedId]
        ).map(String);

        const list = ids.map((id) => byId[id]).filter(Boolean);

        const index = list.findIndex((track) => String(track.id) === savedId);

        if (!list.length || index < 0) {
          return;
        }

        const playable = list.map(toPlayerTrack);

        if (playable.some((track) => !track.url)) {
          throw new Error("Invalid restored audio source");
        }

        restorationStarted = true;

        await TrackPlayer.add(playable);
        await TrackPlayer.skip(index);

        const position = Number(continueTrack.position);

        if (Number.isFinite(position) && position > 0) {
          const duration = Number(list[index].duration);

          await TrackPlayer.seekTo(
            duration > 0 ? Math.min(position, duration) : position,
          );
        }

        await TrackPlayer.setRate(settings.speed || 1);

        if (settings.autoplay) {
          await TrackPlayer.play();
        } else {
          await TrackPlayer.pause();
        }

        restoredRef.current = true;
        await refreshQueue();
      } catch (error) {
        console.warn("[Aurelia] Playback restoration failed", error);

        restoredRef.current = false;

        if (restorationStarted) {
          try {
            await TrackPlayer.reset();
          } catch (cleanupError) {
            console.warn("[Aurelia] Restoration cleanup failed", cleanupError);
          }
        }

        await refreshQueue();
      } finally {
        restoringRef.current = false;
      }
    };

    runPlaybackOperation("restore", restore).catch(() => {});
  }, [
    storageReady,
    loading,
    allTracks,
    byId,
    continueTrack,
    settings.speed,
    settings.autoplay,
  ]);

  useEffect(() => {
    if (!current || !queue.length) {
      return;
    }
    const idx = queue.findIndex((q) => String(q.id) === String(current.id));
    [queue[idx - 1], queue[idx + 1], queue[idx + 2]].forEach((q) => {
      const tr = q && (byId[String(q.id)] || q);
      if (tr && tr.artwork) {
        Image.prefetch(tr.artwork).catch(() => {});
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current && current.id, queue.length]);

  const refreshQueue = useCallback(async () => {
    try {
      const nativeQueue = await TrackPlayer.getQueue();

      if (!Array.isArray(nativeQueue)) {
        throw new Error("Invalid native playback queue");
      }

      const withIds = withEntryIds(nativeQueue, queueRef.current);
      queueRef.current = withIds;
      setQueue(withIds);
      return withIds;
    } catch (error) {
      console.warn("[Aurelia] Queue refresh failed", error);
      return null;
    }
  }, []);

  // Native queue changes remain independent of analytics.
  useEffect(() => {
    const sub = TrackPlayer.addEventListener(
      Event.PlaybackActiveTrackChanged,
      () => {
        refreshQueue();
        setAb({ a: null, b: null });
      },
    );

    return () => sub.remove();
  }, [refreshQueue]);

  // Play history (local + online), persisted separately from analytics.
  useEffect(() => {
    AsyncStorage.getItem("aurelia.playHistory.v1")
      .then((raw) => {
        if (!raw) return;
        const parsed = validateHistory(JSON.parse(raw));
        playHistoryRef.current = parsed;
        setPlayHistory(parsed);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    const sub = TrackPlayer.addEventListener(
      Event.PlaybackActiveTrackChanged,
      async (e) => {
        const track =
          e && e.track
            ? e.track
            : await TrackPlayer.getActiveTrack().catch(() => null);
        if (!track || !track.id) return;
        const next = recordPlay(playHistoryRef.current, track);
        playHistoryRef.current = next;
        setPlayHistory(next);
        AsyncStorage.setItem(
          "aurelia.playHistory.v1",
          JSON.stringify(next),
        ).catch(() => {});
      },
    );
    return () => sub.remove();
  }, []);

  // Observe the service-owned analytics repository.
  useEffect(() => {
    let cancelled = false;
    let previousSnapshot = null;

    const applySnapshot = (snapshot) => {
      if (cancelled || !snapshot) return;

      listeningHistoryRef.current = snapshot.history;

      if (previousSnapshot?.counts !== snapshot.counts) {
        setCounts(snapshot.counts);
      }

      if (previousSnapshot?.recent !== snapshot.recent) {
        setRecent(snapshot.recent);
      }

      if (previousSnapshot?.lastPlayedAt !== snapshot.lastPlayedAt) {
        setLastPlayedAt(snapshot.lastPlayedAt);
      }

      previousSnapshot = snapshot;
    };

    const unsubscribe = analyticsStore.subscribe(applySnapshot);

    const refresh = () => {
      analyticsStore
        .initialize()
        .then(applySnapshot)
        .catch((error) => {
          console.warn("[Aurelia] Analytics hydration failed", error);
        });
    };

    refresh();

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        refresh();
      } else {
        analyticsStore.flush().catch((error) => {
          console.warn("[Aurelia] Analytics flush failed", error);
        });
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
      subscription.remove();
    };
  }, []);

  // Persist consistent native playback snapshots.
  useEffect(() => {
    if (!storageReady) {
      return;
    }

    let saving = false;
    let cancelled = false;

    const save = async () => {
      if (saving || cancelled || restoringRef.current || isPlaybackBusy()) {
        return;
      }

      saving = true;

      try {
        await runPlaybackOperation("resumeSnapshot", async () => {
          if (cancelled || restoringRef.current) {
            return;
          }

          const track = await TrackPlayer.getActiveTrack();

          if (!track?.id) {
            return;
          }

          const queue = await TrackPlayer.getQueue();
          const progress = await TrackPlayer.getProgress();
          const confirmed = await TrackPlayer.getActiveTrack();

          if (
            cancelled ||
            restoringRef.current ||
            !confirmed?.id ||
            String(track.id) !== String(confirmed.id)
          ) {
            return;
          }

          const id = String(track.id);
          const queueIds = queue.map((item) => String(item.id));
          const position = Number(progress.position);

          if (
            !queueIds.includes(id) ||
            !Number.isFinite(position) ||
            position < 0
          ) {
            return;
          }

          const snapshot = {
            version: 1,
            track: { id },
            position,
            queueIds,
            savedAt: Date.now(),
          };

          await AsyncStorage.setItem(
            STORAGE_KEYS.RESUME,
            JSON.stringify(snapshot),
          );
        });
      } catch (error) {
        console.warn("[Aurelia] Resume snapshot failed", error);
      } finally {
        saving = false;
      }
    };

    const timer = setInterval(save, 5000);

    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        save();
      }
    });

    return () => {
      cancelled = true;
      clearInterval(timer);
      subscription.remove();
    };
  }, [storageReady]);

  // Track-bound, serialized A-B repeat.
  useEffect(() => {
    const start = ab.a;
    const end = ab.b;
    const expectedId = current?.id;

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end <= start ||
      expectedId == null
    ) {
      return undefined;
    }

    let cancelled = false;
    let pending = false;

    const tick = async () => {
      if (cancelled || pending || isPlaybackBusy()) {
        return;
      }

      pending = true;

      try {
        await runPlaybackOperation("abRepeat", async () => {
          if (cancelled) {
            return;
          }

          const track = await TrackPlayer.getActiveTrack();

          if (!track || String(track.id) !== String(expectedId)) {
            return;
          }

          const state = await TrackPlayer.getPlaybackState();

          if (state.state !== State.Playing) {
            return;
          }

          const progress = await TrackPlayer.getProgress();
          const confirmed = await TrackPlayer.getActiveTrack();

          if (
            !cancelled &&
            String(confirmed?.id) === String(expectedId) &&
            progress.position >= end
          ) {
            await TrackPlayer.seekTo(start);
          }
        });
      } catch (error) {
        console.warn("[Aurelia] A-B repeat failed", error);
      } finally {
        pending = false;
      }
    };

    const timer = setInterval(tick, 300);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [ab.a, ab.b, current?.id]);

  const playList = useCallback(
    (list, startIndex = 0, shouldOpenPlayer = false) =>
      runPlaybackOperation("playList", async () => {
        if (!list.length) {
          return;
        }
        const playable = list.map(toPlayerTrack);

        if (playable.some((track) => !track.url)) {
          throw new Error("Playlist contains an invalid audio source");
        }

        const safeIndex = clampQueueIndex(startIndex, playable.length);

        skipDirection = 1;

        try {
          await setupPlayer();
          await TrackPlayer.reset();

          shuffledRef.current = false;
          originalQueueRef.current = [];
          setShuffled(false);
          setUndo(null);

          await TrackPlayer.add(playable);
          await TrackPlayer.skip(safeIndex);

          await TrackPlayer.setRate(stateRef.current.settings.speed || 1).catch(
            (error) => {
              console.warn("[Aurelia] Playback speed failed", error);
            },
          );

          await TrackPlayer.play();

          if (shouldOpenPlayer) {
            openPlayer();
          }
        } finally {
          await refreshQueue();
        }
      }).catch(() => toast("Unable to start playback")),
    [refreshQueue, openPlayer],
  );

  const playTrackIn = (list, track) =>
    playList(
      list,
      Math.max(
        0,
        list.findIndex((x) => String(x.id) === String(track.id)),
      ),
    );

  const openOnlineTrack = useCallback((track) => {
    if (!validOnline(track)) return toast("Invalid YouTube link");
    dispatchOnline({ type: "open", track });
  }, []);
  const queueOnlineTrack = useCallback((track) => {
    if (!validOnline(track)) return toast("Invalid YouTube link");
    dispatchOnline({ type: "append", tracks: [track] });
    toast("Added to online queue");
  }, []);
  const pauseForOnline = useCallback(
    (isCurrent) =>
      runPlaybackOperation("pause", async () => {
        if (
          isCurrent() &&
          (await TrackPlayer.getPlayWhenReady()) &&
          isCurrent()
        ) {
          await TrackPlayer.pause();
        }
      }),
    [],
  );

  // Smart queue / radio: append related local tracks, never repeats.
  const appendSmartRadio = useCallback(
    async (seed) => {
      const base = seed || current;
      if (!base) {
        toast("Play something first");
        return 0;
      }
      const picks = radioContinuation({
        seed: base,
        library: allTracks,
        queueIds: queueRef.current.map((q) => q.id),
        counts,
        favourites: new Set(favs),
        limit: 20,
      });
      if (!picks.length) {
        toast("No related tracks in library");
        return 0;
      }
      await TrackPlayer.add(picks.map(toPlayerTrack)).catch(() => {});
      await refreshQueue();
      toast(`Smart radio: +${picks.length} related`);
      return picks.length;
    },
    [allTracks, counts, favs, current, refreshQueue],
  );

  // Listen together: share/import queue codes (no server, no fake sync).
  const shareQueueCode = useCallback(() => {
    const list = queueRef.current.length
      ? queueRef.current
      : current
      ? [current]
      : [];
    if (!list.length) {
      toast("Queue is empty");
      return;
    }
    Share.share({
      message: `Kat Music queue:\n${encodeQueueCode(list)}`,
    }).catch(() => {});
  }, [current]);
  const importQueueCode = useCallback(() => {
    setPrompt({
      title: "Paste listen-together code",
      value: "",
      onSubmit: (value) => {
        const entries = decodeQueueCode(String(value || "").trim());
        if (!entries) {
          toast("Invalid queue code");
          return;
        }
        const local = entries.map((e) => byId[String(e.id)]).filter(Boolean);
        const online = entries
          .filter((e) => String(e.id).startsWith("ytmusic:"))
          .map((e) => ({
            id: e.id,
            providerId: String(e.id).slice(8),
            source: "ytmusic",
            title: e.title,
            artist: e.artist,
            album: "",
            duration: 0,
            artwork: null,
            watchUrl: `https://music.youtube.com/watch?v=${String(e.id).slice(
              8,
            )}`,
          }))
          .filter(validOnline);
        if (online.length) dispatchOnline({ type: "append", tracks: online });
        if (local.length) playList(local, 0);
        toast(`Queue imported: ${local.length} local, ${online.length} online`);
      },
    });
  }, [byId, playList]);

  // OTA (P0): check manifest, download APK, verify hash, launch installer.
  const checkOta = useCallback(async (silent = false) => {
    try {
      const manifest = await fetchManifest();
      const version =
        KatExtras && KatExtras.appVersion
          ? await KatExtras.appVersion().catch(() => null)
          : null;
      const decision = updateDecision(
        version ? version.versionCode : 0,
        manifest,
      );
      if (!decision.update) {
        if (!silent) toast("Kat Music is up to date");
        return;
      }
      setOtaState({ manifest, downloading: false });
      Alert.alert(
        `Update available: v${manifest.versionName}`,
        manifest.notes || "A new Kat Music build is ready.",
        [
          { text: "Later", style: "cancel" },
          {
            text: "Download & install",
            onPress: async () => {
              try {
                setOtaState({ manifest, downloading: true });
                const path = `${RNFS.DownloadDirectoryPath}/kat-music-v${manifest.versionName}.apk`;
                const result = await RNFS.downloadFile({
                  fromUrl: manifest.apkUrl,
                  toFile: path,
                }).promise;
                if (result.statusCode !== 200)
                  throw new Error(`download ${result.statusCode}`);
                if (manifest.sha256) {
                  const hash = await RNFS.hash(path, "sha256");
                  if (String(hash).toLowerCase() !== manifest.sha256) {
                    await RNFS.unlink(path).catch(() => {});
                    throw new Error("hash mismatch");
                  }
                }
                await KatExtras.installApk(path);
                toast("Tap Update to install");
              } catch (e) {
                toast("OTA download failed — try again on Wi-Fi");
              } finally {
                setOtaState(null);
              }
            },
          },
        ],
      );
    } catch (e) {
      if (!silent) toast("Could not check for updates");
    }
  }, []);

  // Smart queue: when playback reaches the end, continue with related
  // local tracks instead of stopping (repeat modes keep their behaviour).
  useEffect(() => {
    const sub = TrackPlayer.addEventListener(
      Event.PlaybackQueueEnded,
      async () => {
        if (repeat !== RepeatMode.Off) return;
        const added = await appendSmartRadio(current);
        if (added) {
          const q = await TrackPlayer.getQueue().catch(() => []);
          if (q.length) {
            await TrackPlayer.skip(q.length - added).catch(() => {});
            await TrackPlayer.play().catch(() => {});
          }
        }
      },
    );
    return () => sub.remove();
  }, [appendSmartRadio, current, repeat]);

  // OTA auto-check: once a day, silent unless an update exists.
  useEffect(() => {
    AsyncStorage.getItem("aurelia.otaLastCheck.v1")
      .then((raw) => {
        const last = Number(raw) || 0;
        if (Date.now() - last < 24 * 60 * 60 * 1000) return;
        AsyncStorage.setItem(
          "aurelia.otaLastCheck.v1",
          String(Date.now()),
        ).catch(() => {});
        checkOta(true);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const togglePlay = async () => {
    haptic();

    try {
      const needsQueue = await runPlaybackOperation("togglePlay", async () => {
        await setupPlayer();

        const queue = await TrackPlayer.getQueue();

        if (!queue.length) {
          return true;
        }

        const state = await TrackPlayer.getPlaybackState();

        if (state.state === State.Playing || state.state === State.Buffering) {
          await TrackPlayer.pause();
        } else {
          await TrackPlayer.play();
        }

        return false;
      });

      if (needsQueue && allTracks.length) {
        await playList(sortedTracks(allTracks), 0);
      }
    } catch (error) {
      console.warn("[Aurelia] Play/pause failed", error);
      toast("Unable to change playback state");
    }
  };

  const toggleFav = (id) => {
    id = String(id);
    haptic();
    setFavs((f) => (f.includes(id) ? f.filter((x) => x !== id) : [id, ...f]));
    toast(
      favs.includes(id) ? "Removed from favourites" : "Added to favourites",
    );
  };

  function sortedTracks(list) {
    return sortTracks(list, sort, sortAsc);
  }

  // Only invalidate collections for analytics data
  // that can actually affect the selected collection.
  const collectionFavourites = chip === "Favourites" ? favs : null;

  const collectionFavouriteIds = chip === "Rediscover" ? favouriteIds : null;

  const collectionRecent = chip === "Recent" ? recent : null;

  const collectionCounts = [
    "Most played",
    "Never played",
    "Rediscover",
  ].includes(chip)
    ? counts
    : null;

  const collectionLastPlayed = chip === "Rediscover" ? lastPlayedAt : null;

  const collection = useMemo(
    () =>
      selectCollection({
        chip,
        tracks: allTracks,
        byId,
        favourites: collectionFavourites,
        favouriteIds: collectionFavouriteIds,
        recent: collectionRecent,
        counts: collectionCounts,
        lastPlayedAt: collectionLastPlayed,
        sort,
        sortAsc,
      }),
    [
      chip,
      allTracks,
      byId,
      collectionFavourites,
      collectionFavouriteIds,
      collectionRecent,
      collectionCounts,
      collectionLastPlayed,
      sort,
      sortAsc,
    ],
  );

  const groups = useMemo(() => buildLibraryGroups(allTracks), [allTracks]);

  const searchResults = useMemo(
    () => searchLibrary(query, allTracks, groups),
    [query, allTracks, groups],
  );

  const importBusyRef = useRef(false);
  const enrichmentSnapshotRef = useRef(imported);
  enrichmentSnapshotRef.current = imported;

  useEffect(() => {
    if (!storageReady || typeof KatLibrary?.readAudioMetadata !== "function") {
      return;
    }

    let cancelled = false;

    const enrichImports = async () => {
      const snapshot = enrichmentSnapshotRef.current;

      const updates = await collectImportedMetadata(
        snapshot,
        {
          exists: (path) => RNFS.exists(path),

          readMetadata: (path) => KatLibrary.readAudioMetadata(path),

          onError: (track, error) => {
            console.warn(
              "[Aurelia] Imported metadata unavailable",
              track.id,
              error,
            );
          },
        },
        () => cancelled,
      );

      if (!cancelled && updates.length) {
        setImported((previous) => mergeImportedMetadata(previous, updates));
      }
    };

    enrichImports().catch((error) => {
      console.warn("[Aurelia] Metadata enrichment failed", error);
    });

    return () => {
      cancelled = true;
    };
  }, [storageReady]);

  const saveOffline = (item) => {
    if (!storageReadyRef.current) throw new Error("Library is still loading.");
    const existing = stateRef.current.imported.some(
      (row) => row.id === item.id,
    );
    setImported((rows) => addOfflineTrack(rows, item));
    toast(existing ? "Already in your library" : "Saved to your library");
  };

  const saveDirect = async (track, quality) => {
    const url = directAudio(track.url);
    if (!url || quality !== "original" || !storageReadyRef.current)
      throw new Error("Unavailable");
    const file = await NativeModules.AureliaOffline.download(url, quality);
    const meta = await NativeModules.KatLibrary.readAudioMetadata(
      file.path,
    ).catch(() => null);
    saveOffline(
      offlineTrack(
        file,
        { artist: track.artist, artwork: track.artwork, ...meta },
        track.title,
      ),
    );
  };

  const exportOffline = async (track) => {
    await NativeModules.AureliaOffline.exportFile(
      track.path,
      track.title || "Audio",
    );
    toast("Exported to Downloads/Aurelia");
  };

  const importFiles = async () => {
    if (!storageReadyRef.current) {
      toast("Saved library data is not ready");
      return;
    }

    if (importBusyRef.current) {
      toast("An audio import is already running");
      return;
    }

    importBusyRef.current = true;

    try {
      const results = await DocumentPicker.pick({
        type: [DocumentPicker.types.audio],
        allowMultiSelection: true,
        copyTo: "documentDirectory",
      });

      const added = [];
      const existing = new Set(
        stateRef.current.imported
          .map((track) => track.sourceUri)
          .filter(Boolean),
      );

      const usedIds = new Set(
        stateRef.current.imported.map((track) => String(track.id)),
      );

      const batchTimestamp = Date.now();
      let sequence = 0;
      let duplicates = 0;
      let failed = 0;

      for (const file of results) {
        if (!file || !file.uri) {
          failed++;
          continue;
        }
        if (existing.has(file.uri)) {
          duplicates++;
          continue;
        }

        if (!file.fileCopyUri || file.copyError) {
          failed++;
          continue;
        }

        let localPath;

        try {
          if (!file.fileCopyUri.startsWith("file://")) {
            throw new Error("Unsupported copied file URI");
          }

          localPath = decodeURIComponent(
            file.fileCopyUri.replace(/^file:\/\//, ""),
          );
        } catch (error) {
          console.warn("[Aurelia] Invalid imported file path", error);
          failed++;
          continue;
        }

        const exists = await RNFS.exists(localPath).catch(() => false);

        if (!exists) {
          failed++;
          continue;
        }

        existing.add(file.uri);

        let id;

        do {
          id = `import-${batchTimestamp}-${sequence++}`;
        } while (usedIds.has(id));

        usedIds.add(id);

        let metadata = {};

        if (typeof KatLibrary?.readAudioMetadata === "function") {
          try {
            metadata = (await KatLibrary.readAudioMetadata(localPath)) || {};
          } catch (error) {
            console.warn("[Aurelia] Imported metadata unavailable", error);
          }
        }

        const fallbackTitle =
          (file.name || "Imported track").replace(/\.[^.]+$/, "") ||
          "Imported track";

        added.push({
          id,
          title: metadata.title || fallbackTitle,
          artist: metadata.artist || "Unknown artist",
          album: metadata.album || "Unknown album",
          duration: Number.isFinite(metadata.duration)
            ? Math.max(0, metadata.duration)
            : 0,
          url: file.fileCopyUri,
          sourceUri: file.uri,
          artwork: metadata.artwork || null,
          path: localPath,
          size: Number.isFinite(metadata.size)
            ? Math.max(0, metadata.size)
            : file.size || 0,
          dateAdded: Date.now() / 1000,
          mime: metadata.mime || file.type || "",
          metadataVersion: Object.keys(metadata).length > 0 ? 1 : 0,
        });
      }

      if (added.length) {
        setImported((previous) => {
          const previousUris = new Set(
            previous.map((track) => track.sourceUri).filter(Boolean),
          );

          const unique = added.filter((track) => {
            if (previousUris.has(track.sourceUri)) {
              return false;
            }

            previousUris.add(track.sourceUri);
            return true;
          });

          return [...unique, ...previous];
        });
      }

      toast(
        `Imported ${added.length} · ` +
          `${duplicates} duplicates · ${failed} failed`,
      );
    } catch (error) {
      if (!DocumentPicker.isCancel(error)) {
        console.warn("[Aurelia] Import failed", error);
        toast("Unable to import audio files");
      }
    } finally {
      importBusyRef.current = false;
    }
  };

  const showLyrics = async (track) => {
    if (!track) return;

    const gate = lyricsRequestRef.current;
    const request = gate.begin();

    setLyricsState({
      track,
      loading: true,
    });

    try {
      let result = null;

      try {
        result = await lyricsStore.read(track);
      } catch (error) {
        console.warn("[Aurelia] Saved lyrics unavailable", error);
      }

      if (!gate.isCurrent(request)) return;

      if (!result) {
        result = await loadLocalLyrics(RNFS, track);
      }

      if (!gate.isCurrent(request)) return;

      setLyricsState({
        track,
        ...result,
        loading: false,
      });
    } catch (error) {
      if (!gate.isCurrent(request)) return;

      console.warn("[Aurelia] Lyrics loading failed", error);

      setLyricsState({
        track,
        type: "empty",
        loading: false,
        error: "Unable to load local lyrics",
      });
    }
  };

  const exportM3U = async (name, list) => {
    const result = exportM3U8(name, list);

    if (!result.exported) {
      toast("No exportable local tracks");
      return;
    }

    const filename = safePlaylistFilename(name);

    try {
      const base = RNFS.DownloadDirectoryPath;
      let path = `${base}/${filename}`;
      let suffix = 2;

      while (await RNFS.exists(path)) {
        path = `${base}/${filename.replace(/\.m3u8$/, ` (${suffix++}).m3u8`)}`;
      }

      await RNFS.writeFile(path, result.body, "utf8");

      toast(
        `Exported ${result.exported} songs` +
          (result.skipped ? `, ${result.skipped} skipped` : ""),
      );
    } catch (error) {
      console.warn("[Aurelia] Playlist export failed", error);

      try {
        await Share.share({
          title: filename,
          message: result.body,
        });
      } catch (shareError) {
        toast("Playlist export failed");
      }
    }
  };

  const importPlaylist = async () => {
    if (!storageReadyRef.current || playlistImportBusyRef.current) return;

    playlistImportBusyRef.current = true;

    let copiedPath = null;

    try {
      const files = await DocumentPicker.pick({
        type: [DocumentPicker.types.allFiles],
        allowMultiSelection: false,
        copyTo: "cachesDirectory",
      });

      const file = files[0];

      if (!file) return;

      if (!file.fileCopyUri?.startsWith("file://")) {
        throw new Error("Unable to access playlist file");
      }

      copiedPath = decodeURIComponent(
        file.fileCopyUri.replace(/^file:\/\//, ""),
      );

      if (!/\.m3u8?$/i.test(file.name || "")) {
        throw new Error("Select an M3U or M3U8 playlist");
      }

      const stat = await RNFS.stat(copiedPath);
      const size = Number(stat.size);

      if (
        !Number.isFinite(size) ||
        size < 0 ||
        size > MAX_PLAYLIST_FILE_BYTES
      ) {
        throw new Error("Playlist file is too large");
      }

      const raw = await RNFS.readFile(copiedPath, "utf8");
      const parsed = parseM3U(raw);

      const matched = matchPlaylistEntries(parsed.entries, allTracks);

      if (!matched.ids.length) {
        toast("No matching local songs found");
        return;
      }

      const requestedName = parsed.name || file.name.replace(/\.m3u8?$/i, "");

      const now = Date.now();

      const name = availablePlaylistName(
        requestedName,
        stateRef.current.playlists,
      );

      const record = createPlaylistRecord(
        stateRef.current.playlists,
        name,
        matched.ids,
        now,
      );

      if (!storageReadyRef.current) return;

      setPlaylists((previous) => {
        const finalName = availablePlaylistName(record.name, previous);

        if (previous.some((item) => item.id === record.id)) {
          return previous;
        }

        return [{ ...record, name: finalName }, ...previous];
      });

      const skipped =
        matched.missing.length +
        matched.ambiguous.length +
        matched.unsupported.length +
        matched.duplicates;

      toast(
        `Imported ${matched.ids.length} songs` +
          (skipped ? `, ${skipped} skipped` : ""),
      );
    } catch (error) {
      if (!DocumentPicker.isCancel(error)) {
        console.warn("[Aurelia] Playlist import failed", error);

        toast(error?.message || "Playlist import failed");
      }
    } finally {
      if (copiedPath) {
        await RNFS.unlink(copiedPath).catch(() => {});
      }

      playlistImportBusyRef.current = false;
    }
  };

  const trackMenu = (track, list) => {
    const id = String(track.id);
    setMenu({
      title: track.title,
      subtitle: `${track.artist} • ${track.album}`,
      artwork: track.artwork,
      items: [
        {
          label: "Play",
          icon: "play",
          hint: "Play this track now",
          onPress: () => playTrackIn(list, track),
        },
        {
          label: "Play next",
          icon: "next",
          hint: "Queue right after the current song",
          onPress: () =>
            runPlaybackOperation("queueEdit", async () => {
              const idx = await TrackPlayer.getActiveTrackIndex().catch(
                () => null,
              );
              await TrackPlayer.add(
                toPlayerTrack(track),
                idx === null || idx === undefined ? undefined : idx + 1,
              );
              refreshQueue();
              toast("Playing next");
            }).catch(() => toast("Queue operation failed")),
        },
        {
          label: "Add to queue",
          icon: "queue",
          hint: "Add to the end of the queue",
          onPress: () =>
            runPlaybackOperation("queueEdit", async () => {
              await TrackPlayer.add(toPlayerTrack(track));
              refreshQueue();
              toast("Added to queue");
            }).catch(() => toast("Queue operation failed")),
        },
        {
          label: favs.includes(id)
            ? "Remove from favourites"
            : "Add to favourites",
          icon: "heart",
          hint: favs.includes(id)
            ? "Remove from your favourites"
            : "Save to your favourites",
          onPress: () => toggleFav(id),
        },
        {
          label: "Add to playlist…",
          icon: "plus",
          hint: "Choose or create a playlist",
          onPress: () => playlistPicker(track),
        },
        {
          label: "Lyrics",
          icon: "lyrics",
          hint: "Sidecar .lrc / .txt lyrics",
          onPress: () => showLyrics(track),
        },
        {
          label: "Details",
          icon: "info",
          hint: "Format, size and file path",
          onPress: () => setDetails(track),
        },
        {
          label: "Smart radio from this song",
          icon: "shuffle",
          onPress: () => appendSmartRadio(current),
        },
        { label: "Car mode", icon: "play", onPress: () => setCarMode(true) },
        {
          label: "Listen together: share queue",
          icon: "share",
          onPress: shareQueueCode,
        },
        {
          label: "Listen together: import code",
          icon: "plus",
          onPress: importQueueCode,
        },
        {
          label: "Share",
          icon: "share",
          hint: "Share title and artist",
          onPress: () =>
            Share.share({
              message: `${track.title} — ${track.artist} (${track.album})`,
            }).catch(() => {}),
        },
      ],
    });
  };

  const playlistPicker = (track) => {
    const id = String(track.id);
    setMenu({
      title: "Add to playlist",
      items: [
        {
          label: "New playlist",
          icon: "plus",
          hint: "Create a playlist with this song",
          onPress: () =>
            setPrompt({
              title: "New playlist",
              value: "",
              onSubmit: (name) => {
                if (!storageReadyRef.current) return;

                const validation = validatePlaylistName(name, playlists);

                if (!validation.valid) {
                  toast(validation.error);
                  return;
                }

                const record = createPlaylistRecord(
                  playlists,
                  validation.name,
                  [id],
                );

                setPlaylists((previous) =>
                  validatePlaylistName(record.name, previous).valid
                    ? [record, ...previous]
                    : previous,
                );
              },
            }),
        },
        ...playlists.map((pl) => ({
          label: pl.name,
          icon: "queue",
          hint: `${pl.ids.length} songs`,
          onPress: () => {
            if (!storageReadyRef.current) return;

            const now = Date.now();

            setPlaylists((previous) =>
              addPlaylistTracks(previous, pl.id, [id], now),
            );
          },
        })),
      ],
    });
  };

  const createPlaylist = () =>
    setPrompt({
      title: "New playlist",
      value: "",
      onSubmit: (name) => {
        if (!storageReadyRef.current) return;

        const validation = validatePlaylistName(name, playlists);

        if (!validation.valid) {
          toast(validation.error);
          return;
        }

        const record = createPlaylistRecord(playlists, validation.name);

        setPlaylists((previous) =>
          validatePlaylistName(record.name, previous).valid
            ? [record, ...previous]
            : previous,
        );
      },
    });

  const setSleep = (minutes) => {
    if (sleepRef.current) {
      clearInterval(sleepRef.current);
      sleepRef.current = null;
    }
    setSleepMin(minutes);
    TrackPlayer.setVolume(volumeRef.current).catch(() => {});
    if (!minutes) {
      toast("Sleep timer off");
      return;
    }
    const endAt = Date.now() + minutes * 60000;
    toast(`Sleep in ${minutes} min`);
    sleepRef.current = setInterval(async () => {
      const left = endAt - Date.now();
      if (left <= 0) {
        clearInterval(sleepRef.current);
        sleepRef.current = null;
        await TrackPlayer.pause().catch(() => {});
        await TrackPlayer.setVolume(volumeRef.current).catch(() => {});
        setSleepMin(0);
        toast("Sleep timer: paused");
      } else {
        TrackPlayer.setVolume(
          sleepFadeVolume({
            remainingMs: left,
            fadeMs: 30000,
            baseVolume: volumeRef.current,
          }),
        ).catch(() => {});
      }
    }, 1000);
  };

  const resolveQueueIndex = async (entry) => {
    const queue = withEntryIds(await TrackPlayer.getQueue(), queueRef.current);
    const target = entry && typeof entry === "object" ? entry : { id: entry };
    const index = resolveEntryIndex(queue, target);
    if (index < 0) throw new Error("Queue entry is missing or ambiguous");
    return { queue, index };
  };

  const originalQueueRef = useRef([]);
  const shuffleBusyRef = useRef(false);

  const restoreQueueOrder = async (expectedIds) => {
    const nativeQueue = await TrackPlayer.getQueue();

    const working = nativeQueue.map((track) => String(track.id));

    if (
      working.length !== expectedIds.length ||
      new Set(working).size !== working.length ||
      new Set(expectedIds).size !== expectedIds.length ||
      expectedIds.some((id) => !working.includes(id))
    ) {
      throw new Error("Queue membership changed during shuffle recovery");
    }

    for (let index = 0; index < expectedIds.length; index++) {
      const from = working.indexOf(expectedIds[index]);

      if (from !== index) {
        await TrackPlayer.move(from, index);

        const [id] = working.splice(from, 1);
        working.splice(index, 0, id);
      }
    }
  };

  const toggleShuffle = () =>
    runPlaybackOperation("shuffle", async () => {
      if (shuffleBusyRef.current) {
        return;
      }

      shuffleBusyRef.current = true;

      let previousOrder = null;
      let mutationStarted = false;

      const previousShuffleState = shuffledRef.current;
      const previousOriginalOrder = [...originalQueueRef.current];

      try {
        const queue = await TrackPlayer.getQueue();

        if (queue.length < 2) {
          toast("Queue too small to shuffle");
          return;
        }

        const activeIndex = await TrackPlayer.getActiveTrackIndex();

        if (activeIndex == null || !queue[activeIndex]) {
          return;
        }

        const current = queue[activeIndex];
        const ids = queue.map((track) => String(track.id));

        if (new Set(ids).size !== ids.length) {
          toast("Shuffle unavailable for duplicate queue entries");
          return;
        }

        previousOrder = [...ids];

        let target;
        const wasShuffled = shuffledRef.current;

        if (!wasShuffled) {
          originalQueueRef.current = [...ids];

          target = [
            ...queue.slice(0, activeIndex + 1),
            ...shuffleArr(queue.slice(activeIndex + 1)),
          ];
        } else {
          const rank = new Map(
            originalQueueRef.current.map((id, index) => [id, index]),
          );

          target = [...queue].sort(
            (a, b) =>
              (rank.get(String(a.id)) ?? Number.MAX_SAFE_INTEGER) -
              (rank.get(String(b.id)) ?? Number.MAX_SAFE_INTEGER),
          );
        }

        const working = [...queue];

        for (let index = 0; index < target.length; index++) {
          const from = working.findIndex(
            (track) => String(track.id) === String(target[index].id),
          );

          if (from < 0) {
            throw new Error("Queue changed during shuffle");
          }

          if (from !== index) {
            mutationStarted = true;

            await TrackPlayer.move(from, index);
            const [track] = working.splice(from, 1);
            working.splice(index, 0, track);
          }
        }

        shuffledRef.current = !wasShuffled;
        setShuffled(shuffledRef.current);

        if (wasShuffled) {
          originalQueueRef.current = [];
        }

        toast(wasShuffled ? "Shuffle off" : "Shuffle on");
      } catch (error) {
        console.warn("[Aurelia] Shuffle failed", error);

        try {
          if (mutationStarted && previousOrder) {
            await restoreQueueOrder(previousOrder);
          }

          shuffledRef.current = previousShuffleState;
          originalQueueRef.current = previousOriginalOrder;

          setShuffled(previousShuffleState);

          toast("Shuffle failed; previous order preserved");
        } catch (recoveryError) {
          console.warn("[Aurelia] Shuffle recovery failed", recoveryError);

          shuffledRef.current = false;
          originalQueueRef.current = [];

          setShuffled(false);

          toast("Queue order changed; shuffle reset");
        }
      } finally {
        shuffleBusyRef.current = false;
        await refreshQueue();
      }
    });

  const cycleRepeat = () =>
    runPlaybackOperation("repeatMode", async () => {
      await setupPlayer();

      const currentMode = await TrackPlayer.getRepeatMode();

      const nextMode =
        currentMode === RepeatMode.Off
          ? RepeatMode.Queue
          : currentMode === RepeatMode.Queue
          ? RepeatMode.Track
          : RepeatMode.Off;

      await TrackPlayer.setRepeatMode(nextMode);

      repeatRef.current = nextMode;
      setRepeat(nextMode);

      toast(
        nextMode === RepeatMode.Off
          ? "Repeat off"
          : nextMode === RepeatMode.Queue
          ? "Repeat queue"
          : "Repeat track",
      );
    }).catch((error) => {
      console.warn("[Aurelia] Repeat mode failed", error);
      toast("Unable to change repeat mode");
    });

  const cycleSpeed = () =>
    runPlaybackOperation("playbackSpeed", async () => {
      await setupPlayer();

      const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
      const currentRate = await TrackPlayer.getRate();

      const index = speeds.findIndex(
        (speed) => Math.abs(speed - currentRate) < 0.01,
      );

      const nextSpeed = index < 0 ? 1 : speeds[(index + 1) % speeds.length];

      await TrackPlayer.setRate(nextSpeed);

      setSettings((previous) => ({
        ...previous,
        speed: nextSpeed,
      }));

      toast(`Speed ${nextSpeed}×`);
    }).catch((error) => {
      console.warn("[Aurelia] Playback speed failed", error);
      toast("Unable to change playback speed");
    });

  const stats = useMemo(
    () =>
      calculateStatistics({
        allTracks,
        groups,
        counts,
        byId,
        favs,
        playlists,
      }),
    [allTracks, groups, counts, byId, favs, playlists],
  );

  const Empty = ({ title, sub, actionLabel, onAction }) => (
    <View style={styles.empty}>
      <Icon name="album" size={52} color={t.dim} />
      <Text style={[styles.emptyTitle, { color: t.text }]}>{title}</Text>
      {!!sub && <Text style={[styles.emptySub, { color: t.dim }]}>{sub}</Text>}
      {!!actionLabel && (
        <Pressable
          onPress={onAction}
          style={[styles.coralBtn, { backgroundColor: t.primary }]}
        >
          <Text style={[styles.coralBtnText, { color: t.onPrimary }]}>
            {actionLabel}
          </Text>
        </Pressable>
      )}
    </View>
  );

  const handleRowPlay = useStableEvent((list, track) =>
    playTrackIn(list, track),
  );

  const handleRowMenu = useStableEvent((track, list) => trackMenu(track, list));

  const rowProps = (track, index, list, rightLabel) => ({
    track,
    index,
    list,
    t,
    rightLabel,
    isCurrent: !!current && String(current.id) === String(track.id),
    isFav: favouriteIds.has(String(track.id)),
    compact: settings.compact,
    onPress: handleRowPlay,
    onMenu: handleRowMenu,
  });

  const scrollListToTop = (ref) => {
    const node = ref.current;
    if (!node) return;
    if (node.scrollToOffset) node.scrollToOffset({ offset: 0, animated: true });
    else if (node.scrollTo) node.scrollTo({ y: 0, animated: true });
  };
  const renderBackToTop = (visible, onPress, bottom) =>
    visible ? (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Back to top"
        style={({ pressed }) => ({
          position: "absolute",
          right: 18,
          bottom,
          width: 48,
          height: 48,
          borderRadius: 24,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#E10600",
          opacity: pressed ? 0.75 : 0.95,
          transform: [{ scale: pressed ? 0.92 : 1 }],
          shadowColor: "#000000",
          shadowOpacity: 0.45,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 4 },
          elevation: 8,
          zIndex: 60,
        })}
      >
        <LineIcon name="chevron-up" size={26} color="#FFFFFF" />
      </Pressable>
    ) : null;

  const renderCollection = () => {
    if (group) {
      return (
        <FlatList
          ref={listRef}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          initialNumToRender={12}
          maxToRenderPerBatch={8}
          windowSize={7}
          updateCellsBatchingPeriod={50}
          data={group.list}
          keyExtractor={(x) => String(x.id)}
          contentContainerStyle={styles.listPad}
          ListHeaderComponent={
            <View style={styles.groupHead}>
              <Pressable onPress={() => setGroup(null)} style={styles.iconBtn}>
                <Icon name="back" size={24} color={t.text} />
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={[styles.groupTitle, { color: t.text }]}
                >
                  {group.name}
                </Text>
                <Text style={{ color: t.dim }}>
                  {group.type} • {group.list.length} songs •{" "}
                  {fmtDur(
                    group.list.reduce((a, x) => a + (x.duration || 0), 0),
                  )}
                </Text>
              </View>
              <Pressable
                onPress={() => playList(shuffleArr(group.list), 0)}
                style={[styles.coralBtnSmall, { backgroundColor: t.primary }]}
              >
                <Icon name="shuffle" size={16} color={t.onPrimary} />
                <Text style={[styles.coralBtnText, { color: t.onPrimary }]}>
                  {" "}
                  Shuffle
                </Text>
              </Pressable>
            </View>
          }
          renderItem={({ item, index }) => (
            <TrackRow {...rowProps(item, index, group.list)} />
          )}
        />
      );
    }
    if (["Albums", "Artists", "Folders"].includes(chip)) {
      const data = groups[chip];
      const icon =
        chip === "Albums" ? "album" : chip === "Artists" ? "artist" : "folder";
      return (
        <FlatList
          ref={listRef}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          initialNumToRender={12}
          maxToRenderPerBatch={8}
          windowSize={7}
          updateCellsBatchingPeriod={50}
          data={data}
          keyExtractor={(g) => g.name}
          contentContainerStyle={styles.listPad}
          ListHeaderComponent={pageHeader}
          ListEmptyComponent={
            <Empty
              title={`No ${chip.toLowerCase()} yet`}
              sub="Your offline library will appear here."
            />
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() =>
                setGroup({
                  type: chip.slice(0, -1),
                  name: item.name,
                  list: sortedTracks(item.list),
                })
              }
              style={[styles.row, { backgroundColor: t.card }]}
            >
              <ArtworkImage
                uri={
                  chip === "Albums" && item.list[0]
                    ? item.list[0].artwork
                    : null
                }
                style={styles.thumb}
                icon={icon}
                iconSize={22}
                fallbackBg={t.card2}
                iconColor={t.dim}
              />
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={[styles.rowTitle, { color: t.text }]}
                >
                  {item.name}
                </Text>
                <Text style={[styles.rowSub, { color: t.dim }]}>
                  {item.list.length} songs •{" "}
                  {fmtDur(item.list.reduce((a, x) => a + (x.duration || 0), 0))}
                </Text>
              </View>
              <Pressable
                hitSlop={10}
                onPress={() => playList(item.list, 0)}
                style={{ padding: 6 }}
              >
                <Icon name="play" size={22} color={t.primary} />
              </Pressable>
            </Pressable>
          )}
        />
      );
    }
    if (chip === "Playlists") {
      return (
        <FlatList
          ref={listRef}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          initialNumToRender={12}
          maxToRenderPerBatch={8}
          windowSize={7}
          updateCellsBatchingPeriod={50}
          data={playlists}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.listPad}
          ListHeaderComponent={
            <>
              {pageHeader}
              <Pressable
                onPress={createPlaylist}
                style={[
                  styles.coralBtn,
                  {
                    alignSelf: "flex-start",
                    marginBottom: 12,
                    backgroundColor: t.primary,
                  },
                ]}
              >
                <Text style={[styles.coralBtnText, { color: t.onPrimary }]}>
                  + New playlist
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={importPlaylist}
                style={[
                  styles.coralBtn,
                  {
                    alignSelf: "flex-start",
                    marginBottom: 16,
                    backgroundColor: t.card2,
                  },
                ]}
              >
                <Text style={[styles.coralBtnText, { color: t.primary }]}>
                  Import M3U / M3U8
                </Text>
              </Pressable>

              <Text
                style={{
                  color: t.primary,
                  fontSize: 11,
                  fontWeight: "700",
                  letterSpacing: 2,
                  marginBottom: 12,
                }}
              >
                SMART COLLECTIONS
              </Text>

              {smartPlaylists.map((collection) => (
                <Pressable
                  key={collection.id}
                  accessibilityRole="button"
                  onPress={() => {
                    if (!collection.tracks.length) {
                      toast("No songs in this collection yet");
                      return;
                    }

                    setGroup({
                      type: "Playlist",
                      name: collection.name,
                      list: collection.tracks,
                    });
                  }}
                  onLongPress={() =>
                    setMenu({
                      title: collection.name,
                      items: [
                        {
                          label: "Play",
                          icon: "play",
                          onPress: () =>
                            collection.tracks.length &&
                            playList(collection.tracks, 0),
                        },
                        {
                          label: "Shuffle play",
                          icon: "shuffle",
                          onPress: () =>
                            collection.tracks.length &&
                            playList(shuffleArr(collection.tracks), 0),
                        },
                        {
                          label: "Export M3U8",
                          icon: "share",
                          onPress: () =>
                            exportM3U(collection.name, collection.tracks),
                        },
                      ],
                    })
                  }
                  style={[
                    styles.row,
                    {
                      backgroundColor: t.card,
                      marginBottom: 8,
                      minHeight: 68,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.thumb,
                      styles.thumbFallback,
                      { backgroundColor: t.card2 },
                    ]}
                  >
                    <Icon name="queue" size={22} color={t.primary} />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: t.text }]}>
                      {collection.name}
                    </Text>

                    <Text
                      numberOfLines={2}
                      style={[styles.rowSub, { color: t.dim }]}
                    >
                      {collection.tracks.length} songs
                      {" · "}
                      {collection.description}
                    </Text>
                  </View>
                </Pressable>
              ))}

              <Text
                style={{
                  color: t.primary,
                  fontSize: 11,
                  fontWeight: "700",
                  letterSpacing: 2,
                  marginTop: 16,
                  marginBottom: 12,
                }}
              >
                YOUR PLAYLISTS
              </Text>
            </>
          }
          ListEmptyComponent={
            <Empty
              title="No playlists yet"
              sub="Create one and add songs from any track menu."
              actionLabel="Create playlist"
              onAction={createPlaylist}
            />
          }
          renderItem={({ item }) => {
            const list = item.ids.map((id) => byId[id]).filter(Boolean);
            return (
              <Pressable
                onPress={() => {
                  if (list.length) {
                    setGroup({
                      type: "Playlist",
                      name: item.name,
                      list,
                    });
                  } else if (storageReadyRef.current) {
                    setManagedPlaylistId(item.id);
                  }
                }}
                onLongPress={() =>
                  setMenu({
                    title: item.name,
                    items: [
                      {
                        label: "Play",
                        icon: "play",
                        onPress: () => playList(list, 0),
                      },
                      {
                        label: "Shuffle play",
                        icon: "shuffle",
                        onPress: () => playList(shuffleArr(list), 0),
                      },
                      {
                        label: "Rename",
                        icon: "lyrics",
                        onPress: () =>
                          setPrompt({
                            title: "Rename playlist",
                            value: item.name,
                            onSubmit: (name) => {
                              if (!storageReadyRef.current) return;

                              const validation = validatePlaylistName(
                                name,
                                playlists,
                                item.id,
                              );

                              if (!validation.valid) {
                                toast(validation.error);
                                return;
                              }

                              const now = Date.now();

                              setPlaylists((previous) =>
                                validatePlaylistName(
                                  validation.name,
                                  previous,
                                  item.id,
                                ).valid
                                  ? renamePlaylist(
                                      previous,
                                      item.id,
                                      validation.name,
                                      now,
                                    )
                                  : previous,
                              );
                            },
                          }),
                      },
                      {
                        label: "Manage playlist",
                        icon: "queue",
                        onPress: () => {
                          if (storageReadyRef.current) {
                            setManagedPlaylistId(item.id);
                          }
                        },
                      },
                      {
                        label: "Export M3U",
                        icon: "share",
                        onPress: () => exportM3U(item.name, list),
                      },
                      {
                        label: "Delete playlist",
                        icon: "close",
                        danger: true,
                        onPress: () =>
                          setPlaylists((p) =>
                            p.filter((x) => x.id !== item.id),
                          ),
                      },
                    ],
                  })
                }
                style={[styles.row, { backgroundColor: t.card }]}
              >
                <View
                  style={[
                    styles.thumb,
                    styles.thumbFallback,
                    { backgroundColor: t.card2 },
                  ]}
                >
                  <Icon name="queue" size={22} color={t.dim} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={[styles.rowTitle, { color: t.text }]}
                  >
                    {item.name}
                  </Text>
                  <Text style={[styles.rowSub, { color: t.dim }]}>
                    {list.length} songs
                  </Text>
                </View>
                <Pressable
                  hitSlop={10}
                  onPress={() => list.length && playList(list, 0)}
                  style={{ padding: 6 }}
                >
                  <Icon name="play" size={22} color={t.primary} />
                </Pressable>
              </Pressable>
            );
          }}
        />
      );
    }
    if (chip === "History") {
      return (
        <View style={{ flex: 1 }}>
          {pageHeader}
          <HistorySection
            entries={playHistory}
            t={t}
            onPlay={(entry) => {
              const local = byId[String(entry.trackId)];
              if (local) playTrackIn([local], local);
              else if (String(entry.trackId).startsWith("ytmusic:")) {
                const providerId = String(entry.trackId).slice(8);
                openOnlineTrack({
                  id: entry.trackId,
                  providerId,
                  source: "ytmusic",
                  title: entry.title,
                  artist: entry.artist,
                  album: entry.album,
                  artwork: entry.artwork,
                  duration: entry.duration,
                  watchUrl: `https://music.youtube.com/watch?v=${providerId}`,
                });
              }
            }}
            onQueue={(entry) => {
              const local = byId[String(entry.trackId)];
              if (local) {
                TrackPlayer.add(toPlayerTrack(local))
                  .then(refreshQueue)
                  .catch(() => {});
                toast("Added to queue");
              } else if (String(entry.trackId).startsWith("ytmusic:")) {
                const providerId = String(entry.trackId).slice(8);
                queueOnlineTrack({
                  id: entry.trackId,
                  providerId,
                  source: "ytmusic",
                  title: entry.title,
                  artist: entry.artist,
                  album: entry.album,
                  artwork: entry.artwork,
                  duration: entry.duration,
                  watchUrl: `https://music.youtube.com/watch?v=${providerId}`,
                });
              }
            }}
            onClear={() =>
              Alert.alert(
                "Clear history?",
                "Local and online plays will be removed.",
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Clear",
                    style: "destructive",
                    onPress: () => {
                      playHistoryRef.current = [];
                      setPlayHistory([]);
                      AsyncStorage.removeItem("aurelia.playHistory.v1").catch(
                        () => {},
                      );
                      toast("History cleared");
                    },
                  },
                ],
              )
            }
          />
        </View>
      );
    }
    if (chip === "Queue") {
      const qTracks = queue.map((q) => ({
        ...(byId[String(q.id)] || q),
        entryId: q.entryId,
        source: q.source,
      }));
      return (
        <FlatList
          ref={listRef}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          initialNumToRender={12}
          maxToRenderPerBatch={8}
          windowSize={7}
          updateCellsBatchingPeriod={50}
          data={qTracks}
          keyExtractor={(x, i) => x.entryId || `${x.id}-${i}`}
          contentContainerStyle={styles.listPad}
          ListHeaderComponent={
            <>
              {pageHeader}
              <View style={styles.groupHead}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.groupTitle, { color: t.text }]}>
                    Queue
                  </Text>
                  <Text
                    style={{
                      color: t.primary,
                      letterSpacing: 2,
                      fontSize: 11,
                      fontWeight: "800",
                    }}
                  >
                    NOW PLAYING · UP NEXT {Math.max(0, qTracks.length - 1)}{" "}
                    TRACKS
                  </Text>
                </View>
                {!!qTracks.length && (
                  <>
                    <Pressable
                      onPress={() => exportM3U("Aurelia Queue", qTracks)}
                      style={styles.chipBtn}
                    >
                      <Text style={{ color: t.text }}>Export M3U</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        runPlaybackOperation("queueEdit", async () => {
                          await TrackPlayer.reset();

                          shuffledRef.current = false;
                          originalQueueRef.current = [];
                          restoredRef.current = true;

                          setShuffled(false);
                          setUndo(null);
                          setContinueTrack(null);

                          await refreshQueue();

                          await AsyncStorage.removeItem(STORAGE_KEYS.RESUME);

                          toast("Playback queue cleared");
                        }).catch(() => toast("Queue operation failed"))
                      }
                      style={styles.chipBtn}
                    >
                      <Text style={{ color: DESTRUCTIVE }}>Clear</Text>
                    </Pressable>
                  </>
                )}
              </View>
            </>
          }
          ListEmptyComponent={
            <Empty
              title="Queue is empty"
              sub="Play a song or add tracks to the queue."
              actionLabel="Browse songs"
              onAction={() => setChip("Songs")}
            />
          }
          renderItem={({ item, index }) => (
            <QueueRow
              track={item}
              index={index}
              list={qTracks}
              t={t}
              isCurrent={
                !!current &&
                (item.entryId && current.entryId
                  ? item.entryId === current.entryId
                  : String(current.id) === String(item.id))
              }
              isFav={favouriteIds.has(String(item.id))}
              compact={settings.compact}
              onDragState={setQueueDragging}
              onSkip={(track) => handleRowPlay(qTracks, track)}
              onRemove={(track) =>
                runPlaybackOperation("queueEdit", async () => {
                  const r = await resolveQueueIndex(track);
                  if (r.index < 0) return;
                  const removed = r.queue[r.index];
                  await TrackPlayer.remove(r.index);
                  await refreshQueue();
                  const entry = {
                    track: removed,
                    index: r.index,
                    expiresAt: Date.now() + 5000,
                  };
                  setUndo(entry);
                  setTimeout(() => {
                    if (undoRef.current === entry) setUndo(null);
                  }, 5000);
                }).catch(() => toast("Queue operation failed"))
              }
              onReorder={(track, to) =>
                runPlaybackOperation("queueEdit", async () => {
                  const r = await resolveQueueIndex(track);
                  if (r.index < 0) return;
                  const target = Math.max(0, Math.min(r.queue.length - 1, to));
                  if (target !== r.index) {
                    await TrackPlayer.move(r.index, target);
                    await refreshQueue();
                  }
                }).catch(() => toast("Queue operation failed"))
              }
            />
          )}
        />
      );
    }
    return (
      <FlatList
        ref={listRef}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        initialNumToRender={12}
        maxToRenderPerBatch={8}
        windowSize={7}
        updateCellsBatchingPeriod={50}
        data={collection}
        keyExtractor={(x) => String(x.id)}
        contentContainerStyle={styles.listPad}
        ListHeaderComponent={
          <>
            {pageHeader}
            <View style={styles.groupHead}>
              <Text style={{ color: t.dim, flex: 1 }}>
                {collection.length} songs •{" "}
                {fmtDur(collection.reduce((a, x) => a + (x.duration || 0), 0))}{" "}
                offline
              </Text>
              <Pressable
                onPress={() =>
                  setMenu({
                    title: "Sort by",
                    items: SORTS.map(([k, label]) => ({
                      label: `${sort === k ? "✓ " : ""}${label}`,
                      icon: "sort",
                      onPress: () => {
                        if (sort === k) {
                          setSortAsc(!sortAsc);
                        } else {
                          setSort(k);
                          setSortAsc(true);
                        }
                      },
                    })),
                  })
                }
                style={styles.iconBtn}
              >
                <Icon name="sort" size={22} color={t.text} />
              </Pressable>
            </View>
          </>
        }
        ListEmptyComponent={
          chip === "Favourites" ? (
            <Empty
              title="No favourites yet"
              sub="Tap the heart on any song."
              actionLabel="Browse songs"
              onAction={() => setChip("Songs")}
            />
          ) : (
            <Empty
              title="Nothing here yet"
              sub="This collection is empty right now."
              actionLabel="Browse songs"
              onAction={() => setChip("Songs")}
            />
          )
        }
        renderItem={({ item, index }) => (
          <TrackRow
            {...rowProps(
              item,
              index,
              collection,
              chip === "Most played"
                ? `${counts[String(item.id)] || 0} plays`
                : undefined,
            )}
          />
        )}
      />
    );
  };

  // Manual touch tracking (not PanResponder): a PanResponder on the
  // container claimed every touch and killed child buttons/taps, while
  // bubble-phase pan never fired because children claimed first.
  // onTouch* handlers observe without claiming the responder, so taps,
  // buttons and seek scrubbing keep working and swipes still register.
  const playerTouchRef = useRef(null);
  const playerTouchHandlers = {
    onTouchStart: (e) => {
      const t = e.nativeEvent;
      playerTouchRef.current = {
        x: t.pageX,
        y: t.pageY,
        axis: null,
        lastX: t.pageX,
        lastT: Date.now(),
        vx: 0,
      };
      playerAxisRef.current = null;
    },
    onTouchMove: (e) => {
      const start = playerTouchRef.current;
      if (!start) {
        return;
      }
      const dx = e.nativeEvent.pageX - start.x;
      const dy = e.nativeEvent.pageY - start.y;
      if (!start.axis) {
        if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
          start.axis = "y";
        } else if (Math.abs(dx) > 12) {
          start.axis = "x";
        } else {
          return;
        }
        playerAxisRef.current = start.axis;
      }
      if (start.axis === "y") {
        const y = Math.max(0, dy - 12);
        dragYRef.current = y;
        playerDragY.setValue(y);
        playerDragX.setValue(0);
      } else {
        // Artwork carousel: 1:1 finger-following, prev/next artwork peeks
        // in from the edge, title + gradient preview past the threshold.
        const now = Date.now();
        if (now > start.lastT) {
          start.vx = (e.nativeEvent.pageX - start.lastX) / (now - start.lastT);
          start.lastX = e.nativeEvent.pageX;
          start.lastT = now;
        }
        const seekBand = start.y > PLAYER_H * 0.55 && start.y < PLAYER_H * 0.64;
        if (seekBand || playerQueueOpen) {
          return;
        }
        const qIdx = queue.findIndex(
          (q) => current && String(q.id) === String(current.id),
        );
        const wrap = repeat === RepeatMode.Queue && queue.length > 1;
        const nextT =
          qIdx >= 0 ? queue[qIdx + 1] || (wrap ? queue[0] : null) : null;
        const prevT =
          qIdx >= 0
            ? queue[qIdx - 1] || (wrap ? queue[queue.length - 1] : null)
            : null;
        let x = Math.sign(dx) * Math.max(0, Math.abs(dx) - 12);
        if ((x < 0 && !nextT) || (x > 0 && !prevT)) {
          x *= 0.35;
        }
        x = Math.max(-PLAYER_W, Math.min(PLAYER_W, x));
        playerDragX.setValue(x);
        dragYRef.current = 0;
        playerDragY.setValue(0);
        const target = x < -72 ? nextT : x > 72 ? prevT : null;
        const targetId = target ? String(target.id) : null;
        const shownId = carouselPreviewRef.current
          ? String(carouselPreviewRef.current.id)
          : null;
        if (targetId !== shownId) {
          carouselPreviewRef.current = target;
          setCarouselPreview(target);
          const uri = target ? target.artwork : current && current.artwork;
          if (uri && KatExtras && KatExtras.palette) {
            KatExtras.palette(uri)
              .then((pal) => {
                if (pal) setArtworkPalette(pal);
              })
              .catch(() => {});
          }
        }
      }
    },
    onTouchEnd: (e) => {
      const start = playerTouchRef.current;
      playerTouchRef.current = null;
      if (!start) {
        return;
      }
      const dx = e.nativeEvent.pageX - start.x;
      const dy = e.nativeEvent.pageY - start.y;
      const axis = start.axis;
      playerAxisRef.current = null;
      // Seek-bar scrub starts in its band; never treat it as swipe.
      const seekBand = start.y > PLAYER_H * 0.55 && start.y < PLAYER_H * 0.64;
      if (!seekBand && axis === "y" && dy < -80) {
        dragYRef.current = 0;
        playerDragY.setValue(0);
        playerDragX.setValue(0);
        openQueueSheet();
        return;
      }
      if (!seekBand && axis === "y" && dy > 110) {
        closePlayer();
        return;
      }
      if (!seekBand && axis === "x" && !playerQueueOpen) {
        const qIdx = queue.findIndex(
          (q) => current && String(q.id) === String(current.id),
        );
        const wrap = repeat === RepeatMode.Queue && queue.length > 1;
        const hasNext = qIdx >= 0 && (!!queue[qIdx + 1] || wrap);
        const hasPrev = qIdx >= 0 && (!!queue[qIdx - 1] || wrap);
        const flick =
          Math.abs(dx) > 36 &&
          Math.abs(start.vx) > 0.5 &&
          Math.sign(start.vx) === Math.sign(dx);
        const commit =
          (dx < -72 || (flick && dx < 0)) && hasNext
            ? -1
            : (dx > 72 || (flick && dx > 0)) && hasPrev
            ? 1
            : 0;
        carouselPreviewRef.current = null;
        setCarouselPreview(null);
        if (commit !== 0) {
          suppressSlideRef.current = true;
          setTimeout(() => {
            suppressSlideRef.current = false;
          }, 1500);
          Animated.timing(playerDragX, {
            toValue: commit < 0 ? -PLAYER_W : PLAYER_W,
            duration: 170,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }).start(() => {
            playerDragX.setValue(0);
            if (commit < 0) {
              skipNext();
            } else {
              skipPrevious();
            }
          });
          dragYRef.current = 0;
          return;
        }
        if (current && current.artwork && KatExtras && KatExtras.palette) {
          KatExtras.palette(current.artwork)
            .then((pal) => {
              if (pal) setArtworkPalette(pal);
            })
            .catch(() => {});
        }
        Animated.spring(playerDragX, {
          toValue: 0,
          useNativeDriver: true,
          speed: 22,
          bounciness: 4,
        }).start();
      }
      dragYRef.current = 0;
      Animated.timing(playerDragY, {
        toValue: 0,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      Animated.spring(playerDragX, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 2,
        speed: 16,
      }).start();
    },
    onTouchCancel: () => {
      playerTouchRef.current = null;
    },
  };

  const miniTouchRef = useRef(null);
  const miniTouchHandlers = {
    onTouchStart: (e) => {
      miniTouchRef.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    },
    onTouchEnd: (e) => {
      const start = miniTouchRef.current;
      miniTouchRef.current = null;
      if (!start) {
        return;
      }
      const dx = e.nativeEvent.pageX - start.x;
      const dy = e.nativeEvent.pageY - start.y;
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && start.x < PLAYER_W * 0.62) {
        openPlayer(); // tap on artwork/title (Pressable onPress unreliable here)
      } else if (dy < -50 && Math.abs(dy) > Math.abs(dx)) {
        openPlayer();
      } else if (dx < -60) {
        skipNext();
      } else if (dx > 60) {
        skipPrevious();
      }
      // Tap: child Pressable opens the player; buttons keep working.
    },
    onTouchCancel: () => {
      miniTouchRef.current = null;
    },
  };

  const lastTap = useRef(0);
  const artworkTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 300 && current) {
      toggleFav(current.id); // toast + haptic inside
      favPop.setValue(0);
      Animated.sequence([
        Animated.spring(favPop, {
          toValue: 1,
          useNativeDriver: true,
          speed: 20,
          bounciness: 10,
        }),
        Animated.timing(favPop, {
          toValue: 0,
          duration: 260,
          delay: 240,
          useNativeDriver: true,
        }),
      ]).start();
    }
    lastTap.current = now;
  };

  const selectTab = (label) => {
    expandHeader();
    setTab(label);
    setGroup(null);
    if (label === "Home" || label === "Library") {
      setChip("Songs");
      setSearchOpen(false);
    }
    if (label === "Search") {
      setSearchOpen(true);
    }
    if (label === "Playlists") {
      setChip("Playlists");
      setSearchOpen(false);
    }
  };

  const cycleAb = async () => {
    const pos = (await TrackPlayer.getProgress().catch(() => ({ position: 0 })))
      .position;
    if (ab.a === null) {
      setAb({ a: pos, b: null });
      toast(`A set at ${fmt(pos)}`);
    } else if (ab.b === null) {
      setAb({ a: ab.a, b: pos });
      toast("A-B loop on");
    } else {
      setAb({ a: null, b: null });
      toast("A-B loop off");
    }
    haptic();
  };

  const openOutputRouteMenu = () =>
    setMenu({
      title: "Output route",
      items: [
        ...["speaker", "bluetooth", "auto"].map((route) => ({
          label:
            route === "auto"
              ? "Auto (system)"
              : route[0].toUpperCase() + route.slice(1),
          icon: "volume",
          onPress: async () => {
            try {
              await KatExtras.setOutputRoute(route);
              toast(
                route === "auto"
                  ? "Audio output: auto"
                  : `Audio output: ${route}`,
              );
            } catch (e) {
              toast(`No ${route} device available`);
            }
          },
        })),
        {
          label: "Audio output devices",
          icon: "info",
          onPress: async () => {
            try {
              Alert.alert("Audio output", await KatExtras.outputDevices());
            } catch (e) {
              toast("Output info unavailable");
            }
          },
        },
      ],
    });

  // Now-playing options behind the vertical-dots button.
  const playerMenu = () => {
    const isFav = favs.includes(String(current.id));
    const outputRouteMenu = openOutputRouteMenu;
    setMenu({
      title: current.title,
      subtitle: `${current.artist} \u2022 ${current.album || ""}`,
      artwork: current.artwork,
      items: [
        { label: "Details", icon: "info", onPress: () => setDetails(current) },
        { label: "Lyrics", icon: "lyrics", onPress: () => showLyrics(current) },
        {
          label:
            ab.a === null
              ? "A-B repeat: set A"
              : ab.b === null
              ? "A-B repeat: set B"
              : "A-B repeat: turn off",
          icon: "repeat",
          onPress: cycleAb,
        },
        {
          label: "Sound studio",
          icon: "volume",
          onPress: () => openSettingsAt("studio"),
        },
        { label: "Output route", icon: "cast", onPress: outputRouteMenu },
        {
          label: isFav ? "Remove from favourites" : "Add to favourites",
          icon: "heart",
          onPress: () => toggleFav(current.id),
        },
        {
          label: "Settings",
          icon: "settings",
          onPress: () => openSettingsAt("top"),
        },
        {
          label: "Add to playlist\u2026",
          icon: "plus",
          onPress: () => playlistPicker(current),
        },
        {
          label: sleepMin ? `Sleep timer (${sleepMin}m)` : "Sleep timer",
          icon: "timer",
          onPress: () =>
            setMenu({
              title: "Sleep timer",
              items: [0, 5, 10, 15, 30, 45, 60].map((m) => ({
                label:
                  m === 0
                    ? "Off"
                    : `${m} minutes${sleepMin === m ? " \u2713" : ""}`,
                icon: "timer",
                onPress: () => setSleep(m),
              })),
            }),
        },
        {
          label: `Speed (${settings.speed}\u00d7)`,
          icon: "speed",
          onPress: cycleSpeed,
        },
        { label: "Cast", icon: "cast", onPress: castCurrentTrack },
        {
          label: "Share",
          icon: "share",
          onPress: () =>
            Share.share({
              message: `${current.title} \u2014 ${current.artist}`,
            }).catch(() => {}),
        },
      ],
    });
  };

  const renderPlayer = () => {
    if (!current) {
      return null;
    }
    const artUri = current.artwork || null;
    const qIdx = queue.findIndex((q) => String(q.id) === String(current.id));
    const wrapQ = repeat === RepeatMode.Queue && queue.length > 1;
    const prevTrack =
      qIdx >= 0
        ? queue[qIdx - 1] || (wrapQ ? queue[queue.length - 1] : null)
        : null;
    const nextTrack =
      qIdx >= 0 ? queue[qIdx + 1] || (wrapQ ? queue[0] : null) : null;
    const displayTrack = carouselPreview
      ? byId[String(carouselPreview.id)] || carouselPreview
      : current;
    const peekSize = DIAL_SIZE - 40;
    const peekLeft = (PLAYER_W - 48 - peekSize) / 2;
    return (
      <Modal
        visible={playerOpen}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => closePlayer()}
      >
        <View style={{ flex: 1 }}>
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: "#000",
                opacity: playerDragY.interpolate({
                  inputRange: [0, PLAYER_H],
                  outputRange: [0.45, 0],
                  extrapolate: "clamp",
                }),
              },
            ]}
          />
          <Animated.View
            style={[
              styles.player,
              StyleSheet.absoluteFill,
              {
                backgroundColor: PLAYER_SHADE,
                transform: [{ translateY: playerDragY }],
              },
            ]}
            {...playerTouchHandlers}
          >
            <AnimatedGradientBackground
              palette={artworkPalette}
              enabled={settings.gradientBackground !== false}
            />
            <View style={styles.playerTop}>
              <GlassButton
                style={styles.glassBtn}
                onPress={() => closePlayer()}
                accessibilityLabel="Close player"
              >
                <LineIcon name="chevron-down" size={28} />
              </GlassButton>
              <Text style={styles.playerAppTitle}>AURELIA</Text>
              <GlassButton
                style={styles.glassBtn}
                haptic={settings.haptics}
                onPress={() => {
                  setDotsHop((h) => h + 1);
                  playerMenu();
                }}
                accessibilityLabel="Player options"
              >
                <HopDots trigger={dotsHop} size={28} />
              </GlassButton>
            </View>
            <Animated.View
              style={[
                styles.playerBody,
                {
                  opacity: trackFade,
                  transform: [
                    { translateX: Animated.add(trackSlideX, playerDragX) },
                  ],
                },
              ]}
            >
              <View style={{ width: PLAYER_W - 48, alignItems: "center" }}>
                {!!prevTrack &&
                  (prevTrack.artwork ? (
                    <Image
                      source={{ uri: prevTrack.artwork }}
                      style={[
                        styles.carouselPeek,
                        {
                          width: peekSize,
                          height: peekSize,
                          borderRadius: peekSize / 2,
                          left: peekLeft,
                          transform: [{ translateX: -PLAYER_W }],
                        },
                      ]}
                    />
                  ) : (
                    <View
                      style={[
                        styles.carouselPeek,
                        {
                          width: peekSize,
                          height: peekSize,
                          borderRadius: peekSize / 2,
                          left: peekLeft,
                          transform: [{ translateX: -PLAYER_W }],
                        },
                      ]}
                    >
                      <BauhausArtwork uri={null} size={peekSize} />
                    </View>
                  ))}
                {!!nextTrack &&
                  (nextTrack.artwork ? (
                    <Image
                      source={{ uri: nextTrack.artwork }}
                      style={[
                        styles.carouselPeek,
                        {
                          width: peekSize,
                          height: peekSize,
                          borderRadius: peekSize / 2,
                          left: peekLeft,
                          transform: [{ translateX: PLAYER_W }],
                        },
                      ]}
                    />
                  ) : (
                    <View
                      style={[
                        styles.carouselPeek,
                        {
                          width: peekSize,
                          height: peekSize,
                          borderRadius: peekSize / 2,
                          left: peekLeft,
                          transform: [{ translateX: PLAYER_W }],
                        },
                      ]}
                    >
                      <BauhausArtwork uri={null} size={peekSize} />
                    </View>
                  ))}
                <BauhausPlayerDial
                  accentColor={
                    settings.accentColor ? playerAccent : animatedAccent
                  }
                  trackId={current.id}
                  playing={playing}
                  waveform={settings.visualizer !== "off"}
                  durationFallback={current.duration}
                  artworkUri={artUri}
                  onArtworkPress={artworkTap}
                  onArtworkLongPress={() => setDetails(current)}
                />
              </View>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.favPop,
                  {
                    opacity: favPop,
                    transform: [
                      {
                        scale: favPop.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.4, 1.15],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <Icon name="heart" size={84} color="#E10600" />
              </Animated.View>
              <View style={{ alignSelf: "stretch" }}>
                <Text numberOfLines={1} style={styles.playerTitle}>
                  {displayTrack.title}
                </Text>
                <Pressable
                  onPress={() => setCopyTrack(displayTrack)}
                  accessibilityRole="button"
                  accessibilityLabel="Offline audio options"
                  style={styles.downloadBadge}
                >
                  <Icon name="download" size={22} color={playerAccent} />
                </Pressable>
                {copyTrack && playerOpen && (
                  <DownloadQualitySheet
                    track={copyTrack}
                    accent={t.primary}
                    foreground={t.onPrimary}
                    preferred={settings.downloadQuality}
                    onPreference={(downloadQuality) =>
                      setSettings((prev) => ({ ...prev, downloadQuality }))
                    }
                    close={() => setCopyTrack(null)}
                    localCopy={String(copyTrack.id).startsWith("offline-")}
                    offers={
                      String(copyTrack.id).startsWith("direct:") &&
                      directAudio(copyTrack.url)
                        ? { original: { resolution: "Source file" } }
                        : String(copyTrack.id).startsWith("offline-")
                        ? { original: { bytes: copyTrack.size } }
                        : null
                    }
                    onCancel={() => NativeModules.AureliaOffline?.cancel()}
                    onDownload={
                      String(copyTrack.id).startsWith("direct:")
                        ? saveDirect
                        : exportOffline
                    }
                  />
                )}
              </View>
              <View style={styles.artistRow}>
                <Text numberOfLines={1} style={styles.playerArtist}>
                  {String(displayTrack.artist || "").toUpperCase()}
                </Text>
                {(() => {
                  const tier = qualityTier(displayTrack);
                  return (
                    <Pressable
                      onPress={() => setDetails(current)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Audio details: ${formatBadge(
                        displayTrack,
                      )}`}
                      style={[
                        styles.codecBadge,
                        { backgroundColor: "#141414", borderColor: tier.color },
                      ]}
                    >
                      {tier.diamond ? (
                        <View
                          style={[
                            styles.tierDiamond,
                            { backgroundColor: tier.color },
                          ]}
                        />
                      ) : tier.bars > 0 ? (
                        <View style={styles.tierBars}>
                          {[0, 1, 2, 3].map((i) => (
                            <View
                              key={i}
                              style={{
                                width: 3,
                                height: 4 + i * 3,
                                borderRadius: 1,
                                backgroundColor:
                                  i < tier.bars ? tier.color : "#3A3A3A",
                              }}
                            />
                          ))}
                        </View>
                      ) : null}
                      <Text style={[styles.codecText, { color: tier.color }]}>
                        {formatBadge(displayTrack)}
                      </Text>
                    </Pressable>
                  );
                })()}
              </View>
            </Animated.View>
            <View style={styles.transport}>
              <GlassButton
                style={styles.transportBtn}
                onPress={toggleShuffle}
                motion="rotate180"
                haptic={settings.haptics}
              >
                <LineIcon
                  name="shuffle"
                  color={shuffled ? playerControlAccent : "#FFFFFF"}
                />
              </GlassButton>
              <GlassButton
                icon="prev"
                iconSize={40}
                style={styles.transportBtn}
                motion="travel-prev"
                haptic={settings.haptics}
                onPress={() => previousPressed()}
              />
              <GlassButton
                icon={playing ? "pause" : "play"}
                iconSize={38}
                style={styles.playBlock}
                pressScale={0.86}
                haptic={settings.haptics}
                onPress={togglePlay}
              />
              <GlassButton
                icon="next"
                iconSize={40}
                style={styles.transportBtn}
                motion="travel-next"
                haptic={settings.haptics}
                onPress={() => skipNext()}
              />
              <GlassButton
                style={styles.transportBtn}
                onPress={cycleRepeat}
                motion="rotate360"
                haptic={settings.haptics}
              >
                <LineIcon
                  name="repeat"
                  color={repeat !== RepeatMode.Off ? "#F2C200" : "#FFFFFF"}
                />
                {repeat === RepeatMode.Track && (
                  <Text style={styles.repeatOne}>1</Text>
                )}
              </GlassButton>
            </View>
            <View style={styles.playerActions}>
              <Pressable
                style={({ pressed }) => [
                  styles.playerAction,
                  {
                    opacity: pressed ? 0.65 : 1,
                    transform: [{ scale: pressed ? 0.9 : 1 }],
                  },
                ]}
                onPress={() => showLyrics(current)}
                accessibilityRole="button"
                accessibilityLabel="Lyrics"
              >
                <Icon name="lyrics" size={24} color="#FFFFFF" />
                <Text style={styles.playerActionLabel}>Lyrics</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.playerAction,
                  {
                    opacity: pressed ? 0.65 : 1,
                    transform: [{ scale: pressed ? 0.9 : 1 }],
                  },
                ]}
                onPress={cycleAb}
                accessibilityRole="button"
                accessibilityLabel="A-B repeat"
              >
                <Text style={styles.playerActionAB}>A-B</Text>
                <Text style={styles.playerActionLabel}>
                  {ab.a === null ? "A-B" : ab.b === null ? "Set B" : "On"}
                </Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.playerAction,
                  {
                    opacity: pressed ? 0.65 : 1,
                    transform: [{ scale: pressed ? 0.9 : 1 }],
                  },
                ]}
                onPress={() => openSettingsAt("studio")}
                accessibilityRole="button"
                accessibilityLabel="Sound studio"
              >
                <Icon name="eq" size={24} color="#FFFFFF" />
                <Text style={styles.playerActionLabel}>Sound</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.playerAction,
                  {
                    opacity: pressed ? 0.65 : 1,
                    transform: [{ scale: pressed ? 0.9 : 1 }],
                  },
                ]}
                onPress={openOutputRouteMenu}
                accessibilityRole="button"
                accessibilityLabel="Output route"
              >
                <Icon name="cast" size={24} color="#FFFFFF" />
                <Text style={styles.playerActionLabel}>Output</Text>
              </Pressable>
            </View>
            <Pressable
              onPress={openQueueSheet}
              accessibilityRole="button"
              accessibilityLabel="Open queue"
              style={styles.queueHandleBar}
            >
              <LineIcon name="chevron-up" size={22} color="#FFFFFF" />
              <Text style={styles.queueHandleText}>Queue</Text>
            </Pressable>
          </Animated.View>
          {playerQueueOpen && (
            <Animated.View
              style={[
                styles.queueSheet,
                { transform: [{ translateY: queueSheetY }] },
              ]}
            >
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  {
                    backgroundColor:
                      (artworkPalette && artworkPalette.mid) || "#000000",
                    opacity: 0.1,
                    borderTopLeftRadius: 28,
                    borderTopRightRadius: 28,
                  },
                ]}
              />
              <View {...queueHeaderHandlers}>
                <View style={styles.queueGrabWrap}>
                  <View style={styles.queueGrab} />
                </View>
                <View style={styles.queueMini}>
                  <ArtworkImage
                    uri={current.artwork}
                    style={styles.queueMiniArt}
                    iconSize={18}
                    fallbackBg="#1A1A1A"
                    iconColor="#8A8A8A"
                  />
                  <View style={{ flex: 1, minWidth: 0, marginLeft: 10 }}>
                    <Text numberOfLines={1} style={styles.queueMiniTitle}>
                      {current.title}
                    </Text>
                    <Text numberOfLines={1} style={styles.queueMiniArtist}>
                      {current.artist}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Previous track"
                    onPress={() => previousPressed()}
                    style={styles.queueMiniCtrl}
                  >
                    <Icon name="prev" size={24} color="#FFFFFF" />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={playing ? "Pause" : "Play"}
                    onPress={togglePlay}
                    style={styles.queueMiniPlay}
                  >
                    <Icon
                      name={playing ? "pause" : "play"}
                      size={22}
                      color="#000000"
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Next track"
                    onPress={() => skipNext()}
                    style={styles.queueMiniCtrl}
                  >
                    <Icon name="next" size={24} color="#FFFFFF" />
                  </Pressable>
                </View>
                <View style={styles.queueHead}>
                  <Text style={styles.queueTitle}>Queue</Text>
                  <Pressable
                    onPress={toggleShuffle}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Shuffle queue"
                    style={{ marginRight: 14 }}
                  >
                    <Icon
                      name="shuffle"
                      size={20}
                      color={shuffled ? "#E5322D" : "#FFFFFF"}
                    />
                  </Pressable>
                  <Pressable
                    onPress={cycleRepeat}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Repeat mode"
                    style={{ marginRight: 14 }}
                  >
                    <Icon
                      name="repeat"
                      size={20}
                      color={repeat !== RepeatMode.Off ? "#E5322D" : "#FFFFFF"}
                    />
                  </Pressable>
                  <Pressable
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Save queue to playlist"
                    style={{ marginRight: 14 }}
                    onPress={() => {
                      const ids = queue
                        .map((q) => String(q.id))
                        .filter((id) => byId[id]);
                      if (!ids.length) {
                        toast("Nothing local to save");
                        return;
                      }
                      const name = availablePlaylistName("Queue", playlists);
                      const record = createPlaylistRecord(
                        playlists,
                        name,
                        ids,
                        Date.now(),
                      );
                      setPlaylists((prev) => [record, ...prev]);
                      toast(`Saved as ${name}`);
                    }}
                  >
                    <Text
                      style={{
                        color: "#FFFFFF",
                        fontSize: 13,
                        fontWeight: "700",
                      }}
                    >
                      Save
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      runPlaybackOperation("queueEdit", async () => {
                        const idx = await TrackPlayer.getActiveTrackIndex();
                        const q = await TrackPlayer.getQueue();
                        const upcoming = q
                          .map((_, i) => i)
                          .filter((i) => i > idx);
                        if (upcoming.length) {
                          await TrackPlayer.remove(upcoming);
                          await refreshQueue();
                          toast("Up next cleared");
                        }
                      }).catch(() => toast("Queue operation failed"))
                    }
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Clear up next"
                  >
                    <Text
                      style={{
                        color: DESTRUCTIVE,
                        fontSize: 13,
                        fontWeight: "700",
                      }}
                    >
                      Clear up next
                    </Text>
                  </Pressable>
                </View>
              </View>
              <FlatList
                ref={queueListRef}
                onScroll={(e) => {
                  const showTop = e.nativeEvent.contentOffset.y > 600;
                  if (showTop !== queueTopRef.current) {
                    queueTopRef.current = showTop;
                    setQueueShowTop(showTop);
                  }
                }}
                scrollEventThrottle={16}
                data={queue}
                extraData={dragSlot}
                scrollEnabled={!queueDragging}
                keyExtractor={(item, index) =>
                  item.entryId || `${item.id}-${index}`
                }
                initialScrollIndex={Math.max(
                  0,
                  queue.findIndex((q) => String(q.id) === String(current.id)) -
                    2,
                )}
                getItemLayout={(_, index) => {
                  const len = settings.compact ? 63 : 75;
                  return { length: len, offset: len * index, index };
                }}
                renderItem={({ item, index }) => (
                  <QueueRow
                    track={item}
                    index={index}
                    list={queue}
                    t={t}
                    isCurrent={
                      item.entryId && current.entryId
                        ? item.entryId === current.entryId
                        : String(item.id) === String(current.id)
                    }
                    isFav={favouriteIds.has(String(item.id))}
                    compact={settings.compact}
                    isPlaying={playing}
                    shift={
                      dragSlot && index !== dragSlot.from
                        ? dragSlot.from < dragSlot.to &&
                          index > dragSlot.from &&
                          index <= dragSlot.to
                          ? -(settings.compact ? 63 : 75)
                          : dragSlot.from > dragSlot.to &&
                            index >= dragSlot.to &&
                            index < dragSlot.from
                          ? settings.compact
                            ? 63
                            : 75
                          : 0
                        : 0
                    }
                    onDragState={(dragging) => {
                      setQueueDragging(dragging);
                      if (!dragging) setDragSlot(null);
                    }}
                    onDragMove={(from, to) =>
                      setDragSlot((prev) =>
                        prev && prev.from === from && prev.to === to
                          ? prev
                          : { from, to },
                      )
                    }
                    onSkip={(track, idx) => {
                      closeQueueSheet();
                      if (String(track.id) === String(current.id)) return;
                      runPlaybackOperation("skip", async () => {
                        const r = await resolveQueueIndex(track);
                        await TrackPlayer.skip(r.index >= 0 ? r.index : idx);
                        await TrackPlayer.play().catch(() => {});
                      }).catch(() => toast("Queue operation failed"));
                    }}
                    onRemove={(track) =>
                      runPlaybackOperation("queueEdit", async () => {
                        const r = await resolveQueueIndex(track);
                        if (r.index < 0) return;
                        const removed = r.queue[r.index];
                        await TrackPlayer.remove(r.index);
                        await refreshQueue();
                        const entry = {
                          track: removed,
                          index: r.index,
                          expiresAt: Date.now() + 5000,
                        };
                        setUndo(entry);
                        setTimeout(() => {
                          if (undoRef.current === entry) setUndo(null);
                        }, 5000);
                      }).catch(() => toast("Queue operation failed"))
                    }
                    onReorder={(track, to) =>
                      runPlaybackOperation("queueEdit", async () => {
                        const r = await resolveQueueIndex(track);
                        if (r.index < 0) return;
                        const target = Math.max(
                          0,
                          Math.min(r.queue.length - 1, to),
                        );
                        if (target !== r.index) {
                          await TrackPlayer.move(r.index, target);
                          await refreshQueue();
                        }
                      }).catch(() => toast("Queue operation failed"))
                    }
                  />
                )}
              />
              {renderBackToTop(
                queueShowTop,
                () => scrollListToTop(queueListRef),
                28,
              )}
            </Animated.View>
          )}
        </View>
      </Modal>
    );
  };

  const renderMini = () => {
    if (!current || playerOpen) {
      return null;
    }
    return (
      <Animated.View
        style={[
          styles.mini,
          { transform: [{ translateY: miniSlide }] },
          {
            backgroundColor: t.card,
            borderColor: t.line,
            shadowColor: "#000",
            shadowOpacity: dark ? 0.28 : 0.12,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 4 },
            elevation: 6,
          },
        ]}
        {...miniTouchHandlers}
      >
        <MiniProgress
          durationFallback={current.duration}
          accentColor={t.primary}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open now playing: ${current.title}`}
          onPress={openPlayer}
          style={{
            flexDirection: "row",
            alignItems: "center",
            flex: 1,
            minWidth: 0,
          }}
        >
          <ArtworkImage
            key={`${current.id}-${current.artwork || "noart"}`}
            uri={current.artwork}
            style={styles.miniArt}
            iconSize={20}
            fallbackBg={t.card2}
            iconColor={t.dim}
          />
          <View style={{ flex: 1, minWidth: 0, marginLeft: 10 }}>
            <Text
              numberOfLines={1}
              style={[styles.rowTitle, { color: t.text }]}
            >
              {current.title}
            </Text>
            <Text numberOfLines={1} style={[styles.rowSub, { color: t.dim }]}>
              {current.artist}
            </Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous track"
          onPress={() => previousPressed()}
          style={styles.miniCtrl}
        >
          <Icon name="prev" size={24} color={t.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playing ? "Pause" : "Play"}
          onPress={togglePlay}
          style={({ pressed }) => [
            styles.miniPlay,
            {
              backgroundColor: t.primary,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <Icon
            name={playing ? "pause" : "play"}
            size={24}
            color={t.onPrimary}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next track"
          onPress={() => skipNext()}
          style={styles.miniCtrl}
        >
          <Icon name="next" size={24} color={t.text} />
        </Pressable>
      </Animated.View>
    );
  };

  const SettingRow = ({ label, sub, value, onChange }) => (
    <View style={[styles.settingRow, { borderColor: t.line }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: t.text }]}>{label}</Text>
        {!!sub && <Text style={[styles.rowSub, { color: t.dim }]}>{sub}</Text>}
      </View>
      <Pressable
        onPress={() => onChange(!value)}
        hitSlop={8}
        style={{
          width: 52,
          height: 30,
          borderRadius: 15,
          padding: 3,
          justifyContent: "center",
          backgroundColor: value ? t.primary : dark ? "#3F3F46" : "#D8D2C4",
          borderWidth: 1,
          borderColor: value ? t.primary : t.line,
        }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: value ? "#FFFFFF" : "#FAFAFA",
            alignSelf: value ? "flex-end" : "flex-start",
            shadowColor: "#000",
            shadowOpacity: 0.35,
            shadowRadius: 3,
            elevation: 3,
          }}
        />
      </Pressable>
    </View>
  );

  const renderSettings = () => (
    <Modal
      visible={showSettings}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => setShowSettings(false)}
    >
      <View style={[styles.screen, { backgroundColor: t.bg }]}>
        <View style={styles.header}>
          <Pressable
            onPress={() => setShowSettings(false)}
            style={styles.iconBtn}
          >
            <Icon name="back" size={26} color={t.text} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: t.text }]}>Settings</Text>
        </View>
        <ScrollView
          ref={settingsScrollRef}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        >
          <Text style={[styles.section, { color: t.dim }]}>APPEARANCE</Text>
          <SettingRow
            label="Dark mode"
            sub="Studio black theme"
            value={dark}
            onChange={setDark}
          />
          <AccentPicker
            value={settings.accentColor}
            theme={t}
            onChange={(accentColor) =>
              setSettings((previous) => ({
                ...previous,
                accentColor,
              }))
            }
          />

          <SettingRow
            label="Compact rows"
            value={settings.compact}
            onChange={(v) => setSettings((s) => ({ ...s, compact: v }))}
          />
          <SettingRow
            label="Chroma halo"
            sub="Artwork colours wander behind the player"
            value={settings.gradientBackground !== false}
            onChange={(v) =>
              setSettings((s) => ({ ...s, gradientBackground: v }))
            }
          />
          <Text style={[styles.section, { color: t.dim }]}>PLAYBACK</Text>
          <SettingRow
            label="Autoplay on open"
            sub="Resume playing when the app opens"
            value={settings.autoplay}
            onChange={(v) => setSettings((s) => ({ ...s, autoplay: v }))}
          />
          <SettingRow
            label="Haptics"
            value={settings.haptics}
            onChange={(v) => setSettings((s) => ({ ...s, haptics: v }))}
          />
          <SettingRow
            label="Animated waveform"
            value={settings.visualizer !== "off"}
            onChange={(v) =>
              setSettings((prev) => ({
                ...prev,
                visualizer: v ? "bars" : "off",
              }))
            }
          />
          <Pressable
            style={[styles.settingRow, { borderColor: t.line }]}
            onPress={cycleSpeed}
          >
            <Text style={[styles.rowTitle, { color: t.text, flex: 1 }]}>
              Playback speed
            </Text>
            <Text style={{ color: t.dim }}>{settings.speed}×</Text>
          </Pressable>
          <Pressable
            style={[styles.settingRow, { borderColor: t.line }]}
            onPress={() =>
              setMenu({
                title: "Equalizer preset",
                items: EQ_PRESETS.map((preset) => ({
                  label:
                    `${
                      normalizePreset(settings.eq) === preset.id ? "✓ " : ""
                    }` + preset.label,
                  onPress: () => applyEqualizerPreset(preset.id),
                })),
              })
            }
          >
            <Text style={[styles.rowTitle, { color: t.text, flex: 1 }]}>
              Equalizer preset
            </Text>
            <Text style={{ color: eqBusy ? t.dim : t.primary }}>
              {eqBusy
                ? "Applying..."
                : settings.eq === "custom"
                ? "My Sound"
                : getPresetLabel(settings.eq)}
            </Text>
          </Pressable>
          <View
            onLayout={(e) => {
              studioYRef.current = e.nativeEvent.layout.y;
            }}
          >
            <SoundStudio
              theme={t}
              state={eqState}
              busy={eqBusy || !storageReady}
              sessionAvailable={audioSession?.available === true}
              preset={settings.eq}
              hasCustomProfile={isValidCustomProfile(settings.customEq)}
              onLoad={loadStudio}
              onPreset={selectStudioPreset}
              onBand={changeStudioBand}
              onRestoreCustom={restoreStudioProfile}
              onReset={resetStudio}
            />
          </View>

          <Text style={[styles.section, { color: t.dim }]}>CAST & WIDGET</Text>
          <Pressable
            style={[styles.settingRow, { borderColor: t.line }]}
            onPress={async () => {
              try {
                await KatExtras.showCast();
              } catch (e) {
                toast("Cast not available");
              }
            }}
          >
            <Text style={[styles.rowTitle, { color: t.text, flex: 1 }]}>
              Cast to TV / speaker
            </Text>
            <Icon name="cast" size={22} color={t.dim} />
          </Pressable>
          <Pressable
            style={[styles.settingRow, { borderColor: t.line }]}
            onPress={async () => {
              try {
                const ok = await KatExtras.pinWidget();
                toast(
                  ok
                    ? "Widget pin requested"
                    : "Long-press home screen → Widgets → Aurelia",
                );
              } catch (e) {
                toast("Long-press home screen → Widgets → Aurelia");
              }
            }}
          >
            <Text style={[styles.rowTitle, { color: t.text, flex: 1 }]}>
              Add home-screen widget
            </Text>
            <Icon name="widget" size={22} color={t.dim} />
          </Pressable>
          <Pressable
            style={[styles.settingRow, { borderColor: t.line }]}
            onPress={async () => {
              try {
                Alert.alert("Audio output", await KatExtras.outputDevices());
              } catch (e) {
                toast("Output info unavailable");
              }
            }}
          >
            <Text style={[styles.rowTitle, { color: t.text, flex: 1 }]}>
              Audio output devices
            </Text>
            <Icon name="volume" size={22} color={t.dim} />
          </Pressable>
          {["speaker", "bluetooth", "auto"].map((route) => (
            <Pressable
              key={route}
              style={[styles.settingRow, { borderColor: t.line }]}
              onPress={async () => {
                try {
                  await KatExtras.setOutputRoute(route);
                  toast(
                    route === "auto"
                      ? "Audio output: auto"
                      : `Audio output: ${route}`,
                  );
                } catch (e) {
                  toast(`No ${route} device available`);
                }
              }}
            >
              <Text style={[styles.rowTitle, { color: t.text, flex: 1 }]}>
                {route === "auto"
                  ? "Output: auto (system)"
                  : `Output: ${route}`}
              </Text>
              <Icon name="volume" size={22} color={t.dim} />
            </Pressable>
          ))}
          <Pressable
            style={[styles.settingRow, { borderColor: t.line }]}
            onPress={() =>
              runPlaybackOperation("recover", async () => {
                const q = await TrackPlayer.getQueue().catch(() => []);
                const idx = await TrackPlayer.getActiveTrackIndex().catch(
                  () => null,
                );
                const prog = await TrackPlayer.getProgress().catch(() => ({
                  position: 0,
                }));
                const st = await TrackPlayer.getPlaybackState().catch(
                  () => null,
                );
                if (!q.length || idx === null || idx === undefined) {
                  toast("Nothing to recover");
                  return;
                }
                const wasPlaying =
                  st &&
                  (st.state === State.Playing || st.state === State.Buffering);
                await TrackPlayer.reset();
                await TrackPlayer.add(q);
                await TrackPlayer.skip(idx);
                if (prog.position > 1) {
                  await TrackPlayer.seekTo(prog.position);
                }
                if (wasPlaying) {
                  await TrackPlayer.play().catch(() => {});
                }
                await refreshQueue();
                toast("Playback recovered");
              }).catch(() => toast("Recovery failed"))
            }
          >
            <Text style={[styles.rowTitle, { color: t.text, flex: 1 }]}>
              Recover playback
            </Text>
            <Icon name="volume" size={22} color={t.dim} />
          </Pressable>
          <Text style={[styles.section, { color: t.dim }]}>LIBRARY</Text>
          <Pressable
            style={[styles.settingRow, { borderColor: t.line }]}
            onPress={scan}
          >
            <Text style={[styles.rowTitle, { color: t.text, flex: 1 }]}>
              Rescan library
            </Text>
            <Text style={{ color: t.dim }}>{allTracks.length} songs</Text>
          </Pressable>
          <Pressable
            style={[styles.settingRow, { borderColor: t.line }]}
            onPress={importFiles}
          >
            <Text style={[styles.rowTitle, { color: t.text, flex: 1 }]}>
              Import audio files
            </Text>
            <Icon name="plus" size={22} color={t.dim} />
          </Pressable>
          <Pressable
            style={[styles.settingRow, { borderColor: t.line }]}
            onPress={() => {
              setShowSettings(false);
              setShowStats(true);
            }}
          >
            <Text style={[styles.rowTitle, { color: t.text, flex: 1 }]}>
              Listening stats & library health
            </Text>
            <Icon name="chart" size={22} color={t.dim} />
          </Pressable>
          <Pressable
            style={[styles.settingRow, { borderColor: t.line }]}
            onPress={() =>
              Alert.alert(
                "Clear listening history?",
                "Play counts and recent list will be cleared.",
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Clear",
                    style: "destructive",
                    onPress: () => {
                      setCounts({});
                      setRecent([]);
                      setLastPlayedAt({});
                      toast("History cleared");
                    },
                  },
                ],
              )
            }
          >
            <Text style={[styles.rowTitle, { color: DESTRUCTIVE, flex: 1 }]}>
              Clear listening history
            </Text>
          </Pressable>
          <Text style={[styles.section, { color: t.dim }]}>UPDATES</Text>
          <Pressable
            style={[styles.settingRow, { borderColor: t.line }]}
            onPress={() => checkOta(false)}
          >
            <Text style={[styles.rowTitle, { color: t.text, flex: 1 }]}>
              Check for OTA update
            </Text>
            <Text style={{ color: t.dim }}>
              {otaState && otaState.downloading
                ? "Downloading…"
                : `v${VERSION}`}
            </Text>
          </Pressable>
          <Text style={[styles.section, { color: t.dim }]}>ABOUT</Text>
          <Text style={{ color: t.dim, lineHeight: 21 }}>
            Aurelia v{VERSION} — React Native edition. Fully offline: your
            library, playlists, favourites and stats stay on this phone.
            Internet is used only for Cast streaming to your own TV/speaker on
            your Wi-Fi. No account, no ads.
          </Text>
        </ScrollView>
      </View>
    </Modal>
  );

  const renderStats = () => (
    <ListeningInsights
      visible={showStats}
      theme={t}
      historyRef={listeningHistoryRef}
      tracks={allTracks}
      counts={counts}
      lastPlayedAt={lastPlayedAt}
      stats={stats}
      wrapped={wrappedStats({ history: playHistory, counts, tracksById: byId })}
      storageReady={storageReady}
      onClose={() => setShowStats(false)}
      onPlay={(list, track) => {
        setShowStats(false);
        playTrackIn(list, track);
      }}
    />
  );

  const renderSearch = () => {
    const tabs = (
      <View style={{ flexDirection: "row", marginVertical: 8 }}>
        {["On device", "YouTube Music"].map((label, index) => {
          const selected = searchOnline === (index === 1);
          return (
            <Pressable
              key={label}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setSearchOnline(index === 1)}
              style={{
                flex: 1,
                minHeight: 48,
                alignItems: "center",
                justifyContent: "center",
                borderBottomWidth: 2,
                borderColor: selected ? t.primary : "transparent",
              }}
            >
              <Text
                style={{
                  color: selected ? t.primary : t.dim,
                  fontWeight: "700",
                }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
    if (searchOnline || !searchResults) {
      return (
        <ScrollView
          ref={listRef}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          contentContainerStyle={styles.listPad}
        >
          {pageHeader}
          {tabs}
          {searchOnline ? (
            <OnlineSearchSection
              query={query}
              theme={t}
              onPressTrack={openOnlineTrack}
              onQueueTrack={queueOnlineTrack}
              next={online.upcoming[0]}
              count={online.upcoming.length}
              onStart={() => dispatchOnline({ type: "next" })}
              revision={online.revision}
            />
          ) : (
            <Empty
              title="Search your collection"
              sub="Songs, albums and artists — all offline."
            />
          )}
        </ScrollView>
      );
    }
    return (
      <ScrollView
        ref={listRef}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.listPad}
      >
        {pageHeader}
        {tabs}
        {!!searchResults.albums.length && (
          <Text style={[styles.section, { color: t.dim }]}>ALBUMS</Text>
        )}
        {searchResults.albums.map((g) => (
          <Pressable
            key={g.name}
            onPress={() =>
              setGroup({ type: "Album", name: g.name, list: g.list })
            }
            style={[styles.row, { backgroundColor: t.card }]}
          >
            <View
              style={[
                styles.thumb,
                styles.thumbFallback,
                { backgroundColor: t.card2 },
              ]}
            >
              <Icon name="album" size={22} color={t.dim} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: t.text }]}>{g.name}</Text>
              <Text style={[styles.rowSub, { color: t.dim }]}>
                {g.list.length} songs
              </Text>
            </View>
          </Pressable>
        ))}
        {!!searchResults.artists.length && (
          <Text style={[styles.section, { color: t.dim }]}>ARTISTS</Text>
        )}
        {searchResults.artists.map((g) => (
          <Pressable
            key={g.name}
            onPress={() =>
              setGroup({ type: "Artist", name: g.name, list: g.list })
            }
            style={[styles.row, { backgroundColor: t.card }]}
          >
            <View
              style={[
                styles.thumb,
                styles.thumbFallback,
                { backgroundColor: t.card2 },
              ]}
            >
              <Icon name="artist" size={22} color={t.dim} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: t.text }]}>{g.name}</Text>
              <Text style={[styles.rowSub, { color: t.dim }]}>
                {g.list.length} songs
              </Text>
            </View>
          </Pressable>
        ))}
        <Text style={[styles.section, { color: t.dim }]}>SONGS</Text>
        {searchResults.songs.length ? (
          searchResults.songs.map((x, i) => (
            <TrackRow key={x.id} {...rowProps(x, i, searchResults.songs)} />
          ))
        ) : (
          <Empty
            title="No results"
            sub={`Nothing matches “${query}”.`}
            actionLabel="Clear search"
            onAction={() => setQuery("")}
          />
        )}
      </ScrollView>
    );
  };

  // Masthead + chips + rails live INSIDE the scrolling list (ListHeaderComponent),
  // so the whole page scrolls — not just the track rows.
  const pageHeader = group ? null : (
    <View style={{ marginHorizontal: -14 }}>
      <Text style={[styles.kicker, { color: t.primary }]}>
        {tab === "Search" && searchOnline ? "YOUTUBE MUSIC" : "LOCAL LIBRARY"}
      </Text>
      <Text style={[styles.masthead, { color: t.text }]}>
        {tab === "Library"
          ? "Library"
          : tab === "Playlists"
          ? "Playlists"
          : "Aurelia"}
      </Text>
      {!(tab === "Search" && searchOnline) && (
        <Text style={[styles.mastSub, { color: t.dim }]}>
          {allTracks.length} TRACKS •{" "}
          {fmtDur(
            allTracks.reduce((a, x) => a + (x.duration || 0), 0),
          ).toUpperCase()}{" "}
          ·{" "}
          {fmtSize(
            allTracks.reduce((a, x) => a + (x.size || 0), 0),
          ).toUpperCase()}
        </Text>
      )}
      {tab !== "Search" && !group && allTracks.length > 0 && (
        <View style={styles.shuffleRow}>
          <Pressable
            onPress={() => playList(shuffleArr(allTracks), 0)}
            style={[styles.shufflePill, { backgroundColor: t.primary }]}
          >
            <Icon name="shuffle" size={16} color={t.onPrimary} />
            <Text style={[styles.coralBtnText, { color: t.onPrimary }]}>
              {" "}
              Shuffle all
            </Text>
          </Pressable>
        </View>
      )}

      {(tab === "Search" || searchOpen) && (
        <View
          style={[
            styles.searchBar,
            { backgroundColor: t.input, borderColor: t.line },
          ]}
        >
          <Icon name="search" size={20} color={t.dim} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            autoFocus={tab === "Search"}
            placeholder={
              tab === "Search" && searchOnline
                ? "Search YouTube Music"
                : "Search songs, albums, artists"
            }
            placeholderTextColor={t.dim}
            style={[styles.searchInput, { color: t.text }]}
            returnKeyType="search"
          />
          {!!query && (
            <Pressable onPress={() => setQuery("")}>
              <Icon name="close" size={20} color={t.dim} />
            </Pressable>
          )}
        </View>
      )}

      {tab !== "Search" && !group && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsScroll}
          contentContainerStyle={styles.chips}
        >
          {CHIPS.map((c) => (
            <Pressable
              key={c}
              onPress={() => {
                expandHeader();
                setChip(c);
                setTab(c === "Queue" || c === "Playlists" ? "Library" : "Home");
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: chip === c ? t.accentSoft : t.chip,
                  borderColor: chip === c ? t.primary : t.line,
                },
              ]}
            >
              <Text
                style={{
                  color: chip === c ? t.primary : t.text,
                  fontWeight: "600",
                  fontSize: 13,
                }}
              >
                {c}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {tab === "Home" &&
        chip === "Songs" &&
        !group &&
        !loading &&
        allTracks.length > 0 && (
          <View>
            <View style={styles.railHead}>
              <Text style={[styles.railTitle, { color: t.text }]}>
                Recently added
              </Text>
              <Pressable onPress={() => setChip("Recently added")}>
                <Text style={{ color: t.primary, fontWeight: "700" }}>
                  See all
                </Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.rail}
            >
              {[...allTracks]
                .sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0))
                .slice(0, 12)
                .map((tr) => (
                  <Pressable
                    key={String(tr.id)}
                    onPress={() => playTrackIn(allTracks, tr)}
                    style={styles.card}
                  >
                    <ArtworkImage
                      uri={tr.artwork}
                      style={styles.cardArt}
                      iconSize={34}
                      fallbackBg={t.card2}
                      iconColor={t.dim}
                    />
                    <Text
                      numberOfLines={1}
                      style={[styles.cardTitle, { color: t.text }]}
                    >
                      {tr.album && tr.album !== "<unknown>"
                        ? tr.album
                        : tr.title}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.cardSub, { color: t.dim }]}
                    >
                      {tr.artist && tr.artist !== "<unknown>"
                        ? tr.artist
                        : "Unknown artist"}
                    </Text>
                  </Pressable>
                ))}
            </ScrollView>
            <View style={styles.railHead}>
              <Text style={[styles.railTitle, { color: t.text }]}>Albums</Text>
              <Pressable
                onPress={() => {
                  setChip("Albums");
                  setTab("Library");
                }}
              >
                <Text style={{ color: t.primary, fontWeight: "700" }}>
                  See all
                </Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.rail}
            >
              {groups.Albums.slice(0, 12).map((g) => (
                <Pressable
                  key={g.name}
                  onPress={() =>
                    setGroup({
                      type: "Album",
                      name: g.name,
                      list: sortedTracks(g.list),
                    })
                  }
                  style={styles.card}
                >
                  <ArtworkImage
                    uri={g.list[0] ? g.list[0].artwork : null}
                    style={styles.cardArt}
                    iconSize={34}
                    fallbackBg={t.card2}
                    iconColor={t.dim}
                  />
                  <Text
                    numberOfLines={1}
                    style={[styles.cardTitle, { color: t.text }]}
                  >
                    {g.name}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.cardSub, { color: t.dim }]}
                  >
                    {g.list[0] ? g.list[0].artist : ""} · {g.list.length} tracks
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}
    </View>
  );

  if (!splashDone) {
    // Splash first: home list rendering behind it starved its paints.
    return (
      <View style={[styles.screen, { backgroundColor: "#000000" }]}>
        <SplashKnot onDone={() => setSplashDone(true)} />
      </View>
    );
  }
  return (
    <View style={[styles.screen, { backgroundColor: t.bg }]}>
      <StatusBar
        barStyle={dark ? "light-content" : "dark-content"}
        backgroundColor={t.bg}
      />
      <Animated.View
        style={{
          overflow: "hidden",
          opacity: headerAnim,
          height: headerAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [0, 64],
          }),
          transform: [
            {
              translateY: headerAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [-14, 0],
              }),
            },
          ],
        }}
      >
        <View style={styles.header}>
          <View style={[styles.logo, { backgroundColor: t.primary }]}>
            <Icon name="play" size={20} color={t.onPrimary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.wordmark, { color: t.text }]}>Aurelia</Text>
            <Text
              style={{
                color: t.dim,
                fontSize: 11,
                letterSpacing: 2,
                fontWeight: "700",
              }}
            >
              LOCAL LIBRARY
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setDark(!dark);
              toast(dark ? "Light mode" : "Dark mode");
            }}
            style={styles.iconBtn}
          >
            <Icon name={dark ? "sun" : "moon"} size={24} color={t.text} />
          </Pressable>
          <Pressable
            onPress={() => {
              setTab("Search");
              setSearchOpen(true);
            }}
            style={styles.iconBtn}
          >
            <Icon name="search" size={24} color={t.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add audio"
            onPress={() =>
              Alert.alert("Add audio", "Choose a source", [
                { text: "Cancel", style: "cancel" },
                { text: "Import files", onPress: importFiles },
                {
                  text: "Download from link",
                  onPress: () => setOfflineOpen(true),
                },
              ])
            }
            style={styles.iconBtn}
          >
            <Icon name="plus" size={26} color={t.text} />
          </Pressable>
          <Pressable
            accessibilityLabel="Settings"
            onPress={() => setShowSettings(true)}
            style={styles.iconBtn}
          >
            <Icon name="settings" size={24} color={t.text} />
          </Pressable>
        </View>
      </Animated.View>

      <View style={{ flex: 1 }}>
        {loading ? (
          <View style={{ flex: 1 }}>
            <View style={{ paddingHorizontal: 14 }}>{pageHeader}</View>
            <View style={styles.empty}>
              <ActivityIndicator size="large" color={t.primary} />
              <Text style={{ color: t.dim, marginTop: 12 }}>
                Scanning your library…
              </Text>
            </View>
          </View>
        ) : denied && tab !== "Search" && !imported.length ? (
          <ScrollView contentContainerStyle={styles.listPad}>
            {pageHeader}
            <Empty
              title="Library access needed"
              sub="Allow audio access so Aurelia can find your songs."
              actionLabel="Allow access"
              onAction={scan}
            />
          </ScrollView>
        ) : tab === "Search" && !group ? (
          renderSearch()
        ) : (
          renderCollection()
        )}
      </View>

      {renderBackToTop(
        showBackToTop && !playerOpen,
        () => scrollListToTop(listRef),
        current ? 168 : 96,
      )}
      {!!undo && (
        <View style={[styles.undoBar, { backgroundColor: t.card2 }]}>
          <Text style={{ color: t.text, flex: 1 }} numberOfLines={1}>
            Removed {undo.track.title}
          </Text>
          <Pressable
            onPress={() =>
              runPlaybackOperation("queueEdit", async () => {
                const entry = undoRef.current;

                if (!entry || entry !== undo || Date.now() >= entry.expiresAt) {
                  return;
                }

                const nativeQueue = await TrackPlayer.getQueue();

                if (
                  undoRef.current !== entry ||
                  Date.now() >= entry.expiresAt
                ) {
                  return;
                }

                const insertIndex = Math.max(
                  0,
                  Math.min(entry.index, nativeQueue.length),
                );

                await TrackPlayer.add(
                  entry.track,
                  insertIndex === nativeQueue.length ? undefined : insertIndex,
                );

                if (undoRef.current === entry) {
                  setUndo(null);
                }

                await refreshQueue();
                toast("Track restored");
              }).catch(() => toast("Queue operation failed"))
            }
          >
            <Text style={{ color: t.primary, fontWeight: "700" }}>UNDO</Text>
          </Pressable>
        </View>
      )}

      {renderMini()}

      <BottomNav
        active={tab}
        color={t.text}
        dim={t.dim}
        accentColor={t.primary}
        onSelect={selectTab}
        style={{ backgroundColor: t.bg, borderColor: t.line }}
      />

      {renderPlayer()}

      {managedPlaylist && (
        <PlaylistManager
          key={managedPlaylist.id}
          playlist={managedPlaylist}
          tracks={allTracks}
          byId={byId}
          theme={t}
          onClose={() => setManagedPlaylistId(null)}
          onMove={(trackId, direction) => {
            if (!storageReadyRef.current) return;

            const now = Date.now();

            setPlaylists((previous) => {
              const playlist = previous.find(
                (item) => item.id === managedPlaylistId,
              );

              if (!playlist) return previous;

              const index = playlist.ids.indexOf(trackId);

              if (index < 0) return previous;

              return movePlaylistTrack(
                previous,
                playlist.id,
                trackId,
                index + direction,
                now,
              );
            });
          }}
          onRemove={(ids) => {
            if (!storageReadyRef.current) return;

            const now = Date.now();

            setPlaylists((previous) =>
              removePlaylistTracks(previous, managedPlaylistId, ids, now),
            );
          }}
          onAdd={(ids) => {
            if (!storageReadyRef.current) return;

            const now = Date.now();

            setPlaylists((previous) =>
              addPlaylistTracks(previous, managedPlaylistId, ids, now),
            );
          }}
          onDescription={(description) => {
            if (!storageReadyRef.current) return;

            const now = Date.now();

            setPlaylists((previous) =>
              setPlaylistDescription(
                previous,
                managedPlaylistId,
                description,
                now,
              ),
            );
          }}
        />
      )}
      {renderSettings()}
      {renderStats()}

      <Modal
        visible={!!menu}
        transparent
        animationType="none"
        onRequestClose={() => closeSheet()}
      >
        <Animated.View
          style={[
            styles.scrim,
            {
              backgroundColor: sheetY.interpolate({
                inputRange: [0, 560],
                outputRange: ["rgba(0,0,0,0.55)", "rgba(0,0,0,0)"],
              }),
            },
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => closeSheet()}
          />
          <Animated.View
            style={[
              styles.sheet,
              {
                backgroundColor: t.card,
                borderColor: t.line,
                transform: [{ translateY: sheetY }],
              },
            ]}
          >
            <View {...sheetPan.panHandlers} style={{ paddingBottom: 4 }}>
              <View style={[styles.sheetHandle, { backgroundColor: t.dim }]} />
            </View>
            <View style={styles.sheetHead}>
              <ArtworkImage
                key={(menu && menu.artwork) || "noart"}
                uri={menu ? menu.artwork : null}
                style={styles.sheetArt}
                iconSize={24}
                fallbackBg={t.card2}
                iconColor={t.dim}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  numberOfLines={2}
                  style={[styles.sheetTitle, { color: t.text }]}
                >
                  {menu && menu.title}
                </Text>
                {!!(menu && menu.subtitle) && (
                  <Text
                    numberOfLines={1}
                    style={{ color: t.dim, marginTop: 2 }}
                  >
                    {menu.subtitle}
                  </Text>
                )}
              </View>
              <Pressable
                accessibilityLabel="Close"
                onPress={() => closeSheet()}
                style={styles.iconBtn}
              >
                <Icon name="close" size={20} color={t.dim} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {menu &&
                menu.items.map((item, i) => (
                  <Pressable
                    key={i}
                    onPress={() =>
                      closeSheet(() => setTimeout(item.onPress, 30))
                    }
                    style={({ pressed }) => [
                      styles.sheetItem,
                      { backgroundColor: pressed ? t.card2 : "transparent" },
                    ]}
                  >
                    <View
                      style={[
                        styles.sheetItemIcon,
                        {
                          backgroundColor: item.danger
                            ? "rgba(239,68,68,0.12)"
                            : t.accentSoft,
                          borderColor: t.line,
                        },
                      ]}
                    >
                      <Icon
                        name={item.icon || "play"}
                        size={20}
                        color={item.danger ? DESTRUCTIVE : t.primary}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={{
                          color: item.danger ? DESTRUCTIVE : t.text,
                          fontSize: 16,
                          fontWeight: "600",
                        }}
                      >
                        {item.label}
                      </Text>
                      {!!item.hint && (
                        <Text
                          numberOfLines={1}
                          style={{ color: t.dim, fontSize: 12, marginTop: 1 }}
                        >
                          {item.hint}
                        </Text>
                      )}
                    </View>
                    <Text style={{ color: t.faint, fontSize: 18 }}>›</Text>
                  </Pressable>
                ))}
            </ScrollView>
          </Animated.View>
        </Animated.View>
      </Modal>

      <Modal
        visible={!!prompt}
        transparent
        animationType="fade"
        onRequestClose={() => setPrompt(null)}
      >
        <View style={styles.scrimCenter}>
          <View style={[styles.dialog, { backgroundColor: t.card }]}>
            <Text style={[styles.sheetTitle, { color: t.text }]}>
              {prompt && prompt.title}
            </Text>
            <TextInput
              defaultValue={prompt ? prompt.value : ""}
              autoFocus
              onChangeText={(v) => {
                if (prompt) {
                  prompt.value = v;
                }
              }}
              placeholder="Playlist name"
              placeholderTextColor={t.dim}
              style={[
                styles.promptInput,
                { color: t.text, borderColor: t.line },
              ]}
            />
            <View
              style={{
                flexDirection: "row",
                justifyContent: "flex-end",
                gap: 18,
                marginTop: 16,
              }}
            >
              <Pressable onPress={() => setPrompt(null)}>
                <Text style={{ color: t.dim, fontWeight: "700" }}>CANCEL</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const p = prompt;
                  setPrompt(null);
                  if (p) {
                    p.onSubmit(p.value || "");
                  }
                }}
              >
                <Text style={{ color: t.primary, fontWeight: "700" }}>
                  SAVE
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!details}
        transparent
        animationType="fade"
        onRequestClose={() => setDetails(null)}
      >
        <Pressable style={styles.scrimCenter} onPress={() => setDetails(null)}>
          <View style={[styles.dialog, { backgroundColor: t.card }]}>
            {details && (
              <>
                <Text style={[styles.sheetTitle, { color: t.text }]}>
                  {details.title}
                </Text>
                <Text style={{ color: t.dim, lineHeight: 23 }}>
                  Artist: {details.artist}
                  {"\n"}Album: {details.album}
                  {"\n"}
                  Format: {extOf(details)}
                  {isLossless(details) ? " (lossless)" : ""}
                  {"\n"}
                  Duration: {fmt(details.duration)}
                  {"\n"}Size: {fmtSize(details.size)}
                  {details.year ? `\nYear: ${details.year}` : ""}
                  {details.path ? `\nPath: ${details.path}` : ""}
                </Text>
              </>
            )}
          </View>
        </Pressable>
      </Modal>

      {offlineOpen && (
        <OfflineAudioSheet
          onClose={() => setOfflineOpen(false)}
          onSave={saveOffline}
          accent={t.primary}
          foreground={t.onPrimary}
          preferred={settings.downloadQuality}
          onPreference={(downloadQuality) =>
            setSettings((prev) => ({ ...prev, downloadQuality }))
          }
        />
      )}
      <OfficialOnlinePlayer
        accent={t.primary}
        foreground={t.onPrimary}
        key={online.revision}
        track={online.track}
        queue={online.upcoming}
        hasPrevious={online.previous.length > 0}
        beforeOpen={pauseForOnline}
        library={allTracks}
        onNative={(item) => {
          dispatchOnline({ type: "close" });
          if (item.source === "direct") {
            return streamTrack(item, item.url)
              .then(() => {
                openPlayer();
              })
              .catch(() => {
                toast("Unable to start streaming");
              })
              .finally(() =>
                refreshQueue().catch(() => {
                  toast("Unable to refresh queue");
                })
              );
          }

          return runPlaybackOperation("playOnlineSource", async () => {
            await setupPlayer();
            try {
              const position = (await TrackPlayer.getQueue()).length;
              await TrackPlayer.add(toPlayerTrack(item));
              await TrackPlayer.skip(position);
              await TrackPlayer.play();
              openPlayer();
            } finally {
              await refreshQueue();
            }
          }).catch(() => toast("Could not start this file"));
        }}
        onClose={() => dispatchOnline({ type: "close" })}
        onNext={() => dispatchOnline({ type: "next" })}
        onPrev={() => dispatchOnline({ type: "prev" })}
        onQueue={queueOnlineTrack}
      />
      <Modal
        visible={carMode}
        animationType="fade"
        onRequestClose={() => setCarMode(false)}
      >
        <CarMode
          track={current}
          playing={playing}
          onToggle={togglePlay}
          onNext={() => TrackPlayer.skipToNext().catch(() => {})}
          onPrev={() => TrackPlayer.skipToPrevious().catch(() => {})}
          onClose={() => setCarMode(false)}
        />
      </Modal>
      <Modal
        visible={!!lyrics}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setLyrics(null)}
      >
        <View style={[styles.screen, { backgroundColor: "#050607" }]}>
          <View style={styles.header}>
            <Pressable onPress={() => setLyrics(null)} style={styles.iconBtn}>
              <Icon name="back" size={26} color="#fff" />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text
                numberOfLines={1}
                style={[styles.headerTitle, { color: "#fff" }]}
              >
                {lyrics && lyrics.track.title}
              </Text>
              <Text style={{ color: "#A8B0BD" }}>
                {lyrics && lyrics.track.artist}
              </Text>
            </View>
          </View>
          {lyrics && (
            <LyricsManager
              key={JSON.stringify([
                lyrics.track.id,
                lyrics.track.sourceUri ||
                  lyrics.track.path ||
                  lyrics.track.url ||
                  "",
              ])}
              lyrics={lyrics}
              accent={playerControlAccent}
              onUpdate={(result) => {
                setLyricsState((previous) => {
                  if (!previous || previous.track !== result.track) {
                    return previous;
                  }

                  return result;
                });
              }}
            />
          )}
        </View>
      </Modal>
    </View>
  );
}

// Reusable frosted-glass button: one component for every circular glass
// control in the player (top bar, meta, transport, play). Press feedback
// is a native-driver spring scale, so taps feel fluid everywhere.
const styles = StyleSheet.create({
  playerBody: {
    flex: 1,
    minHeight: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  artistRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 8,
    paddingHorizontal: 8,
  },
  codecBadge: {
    minWidth: 44,
    minHeight: 32,
    flexDirection: "row",
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: 6,
    borderColor: "rgba(216,185,120,0.38)",
    backgroundColor: "rgba(216,185,120,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  codecText: {
    color: "#D8B978",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.7,
  },
  tierBars: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 2,
    marginRight: 7,
  },
  tierDiamond: {
    width: 8,
    height: 8,
    marginRight: 8,
    transform: [{ rotate: "45deg" }],
  },
  playerNav: {
    borderTopWidth: 0,
    borderTopColor: "transparent",
    marginHorizontal: -12,
    paddingHorizontal: 0,
  },
  screen: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 6,
    gap: 4,
  },
  headerTitle: {
    fontSize: 23,
    fontWeight: "700",
    letterSpacing: -0.6,
    flex: 1,
  },
  logo: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: CORAL,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  wordmark: {
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: 3.2,
  },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  kicker: {
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 3.4,
    paddingHorizontal: 16,
    marginTop: 18,
  },
  masthead: {
    fontSize: 36,
    fontWeight: "700",
    letterSpacing: -1.4,
    paddingHorizontal: 16,
    marginTop: 5,
  },
  heroArt: { width: 68, height: 68, borderRadius: 16 },
  heroTitle: { fontSize: 19, fontWeight: "800", marginTop: 3 },

  railHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginTop: 6,
    marginBottom: 10,
  },
  railTitle: {
    fontSize: 21,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  rail: {
    paddingHorizontal: 16,
    paddingBottom: 22,
    gap: 14,
  },
  card: { width: 136 },
  cardArt: {
    width: 136,
    height: 136,
    borderRadius: 12,
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "600",
    letterSpacing: -0.15,
  },
  cardSub: {
    fontSize: 12,
    marginTop: 4,
  },
  mastSub: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.5,
    paddingHorizontal: 16,
    marginTop: 2,
    marginBottom: 8,
  },
  shuffleRow: { flexDirection: "row", paddingHorizontal: 16, marginBottom: 12 },
  shufflePill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 12,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    minHeight: 52,
    fontSize: 16,
    letterSpacing: -0.2,
  },
  chipsScroll: { flexGrow: 0 },
  chips: { paddingHorizontal: 14, paddingBottom: 10, gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: "center",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  chipBtn: { paddingHorizontal: 12, paddingVertical: 8 },
  listPad: { paddingHorizontal: 14, paddingBottom: 24 },
  row: {
    height: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    marginBottom: 2,
  },
  rowNum: { width: 28, fontWeight: "800", fontSize: 13 },
  thumb: { width: 46, height: 46, borderRadius: 10 },
  thumbFallback: {
    backgroundColor: CORAL,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { fontSize: 15, fontWeight: "600" },
  rowSub: { fontSize: 13, marginTop: 2 },
  rowDur: { fontSize: 13, fontVariant: ["tabular-nums"] },
  groupHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  groupTitle: { fontSize: 24, fontWeight: "900" },
  coralBtn: {
    backgroundColor: CORAL,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 999,
    marginTop: 16,
  },
  coralBtnSmall: {
    backgroundColor: CORAL,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
  },
  coralBtnText: { color: "#04120E", fontWeight: "800" },
  empty: { alignItems: "center", justifyContent: "center", padding: 32 },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "800",
    marginTop: 14,
    textAlign: "center",
  },
  emptySub: { marginTop: 6, textAlign: "center", lineHeight: 20 },
  queueActions: {
    flexDirection: "row",
    gap: 22,
    paddingHorizontal: 16,
    paddingBottom: 12,
    marginTop: -4,
  },
  undoBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginHorizontal: 14,
    marginBottom: 8,
    padding: 14,
    borderRadius: 16,
  },
  mini: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 10,
    marginBottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },

  miniCtrl: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },

  miniArt: { width: 52, height: 52, borderRadius: 9 },
  miniPlay: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  bottomNav: {
    height: 68,
    flexDirection: "row",
    borderTopWidth: 1,
    paddingHorizontal: 8,
  },
  navItem: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3 },
  navLabel: { fontSize: 11 },
  player: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 48,
    paddingBottom: 16,
    overflow: "hidden",
  },
  queueSheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "94%",
    backgroundColor: "#000000",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: "#1C1C1C",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
  },
  queueGrabWrap: { alignItems: "center", paddingVertical: 6 },
  queueGrab: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#3A3A3A",
  },
  queueMini: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#1C1C1C",
  },
  queueMiniArt: { width: 44, height: 44, borderRadius: 6 },
  queueMiniTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
  queueMiniArtist: { color: "#9A9A9A", fontSize: 13, marginTop: 2 },
  queueMiniCtrl: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  queueMiniPlay: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  queueHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 14,
    marginBottom: 6,
  },
  queueTitle: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
  queueHandleBar: {
    alignItems: "center",
    paddingTop: 2,
    paddingBottom: 6,
    gap: 1,
  },
  queueHandleText: { color: "#FFFFFF", fontSize: 14, fontWeight: "500" },
  favPop: {
    position: "absolute",
    alignSelf: "center",
    top: "38%",
    zIndex: 5,
  },
  carouselPeek: {
    position: "absolute",
    top: 20,
    backgroundColor: "#141414",
  },
  queueRow: { height: 56, justifyContent: "center" },
  queueRowActions: {
    position: "absolute",
    right: 0,
    top: 14,
    flexDirection: "row",
    gap: 18,
  },
  queueAction: { color: "#BDBDBD", fontSize: 17, fontWeight: "700" },
  queueRowTitle: { color: "#E8E8E8", fontSize: 16 },
  queueRowActive: { color: "#D0021B", fontWeight: "700" },
  queueRowArtist: { color: "#8A8A8A", fontSize: 13, marginTop: 2 },
  glassBtn: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  playerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: -10,
  },
  transportBtn: {
    width: 52,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
  },
  vizOverlay: {
    position: "absolute",
    bottom: 10,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  playerTitle: {
    color: "#FFFFFF",
    fontSize: 27,
    fontWeight: "700",
    letterSpacing: -0.4,
    lineHeight: 34,
    textAlign: "center",
    marginTop: 14,
    paddingHorizontal: 52,
    alignSelf: "stretch",
  },
  playerAppTitle: {
    flex: 1,
    textAlign: "center",
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: 7,
  },
  downloadBadge: {
    position: "absolute",
    right: 0,
    top: 8,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(225,6,0,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  playerActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 2,
    paddingBottom: 8,
  },
  playerAction: {
    alignItems: "center",
    gap: 5,
    minWidth: 60,
    paddingVertical: 4,
  },
  playerActionLabel: { color: "#D8D8D8", fontSize: 13 },
  playerActionAB: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "700",
    height: 24,
  },
  playerArtist: {
    color: "#B3AFA7",
    fontSize: 13,
    letterSpacing: 1.5,
    fontWeight: "500",
    flexShrink: 1,
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    alignSelf: "stretch",
    marginTop: 20,
    paddingHorizontal: 12,
  },
  timeText: {
    color: "#FFFFFF",
    fontSize: 13,
    minWidth: 38,
    fontVariant: ["tabular-nums"],
  },
  transport: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 28,
  },
  playBlock: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 0,
    backgroundColor: "#E10600",
    alignItems: "center",
    justifyContent: "center",
  },
  repeatOne: {
    position: "absolute",
    top: 2,
    right: 4,
    color: BAUHAUS_RED,
    fontSize: 11,
    fontWeight: "900",
  },
  section: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 2,
    marginTop: 22,
    marginBottom: 8,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  statCard: { width: "47%", padding: 16, borderRadius: 16 },
  statValue: { fontSize: 28, fontWeight: "900" },
  scrim: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  scrimCenter: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    padding: 24,
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 22,
    maxHeight: "82%",
  },
  sheetHandle: {
    alignSelf: "center",
    width: 42,
    height: 5,
    borderRadius: 3,
    opacity: 0.45,
    marginBottom: 14,
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 14,
  },
  sheetArt: { width: 52, height: 52, borderRadius: 14 },
  sheetItemIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetTitle: { fontSize: 18, fontWeight: "800", lineHeight: 23 },
  sheetItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    minHeight: 58,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 16,
  },
  dialog: { borderRadius: 20, padding: 20 },
  promptInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 48,
    fontSize: 16,
  },
});
