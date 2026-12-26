import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";

import {
  useActiveTrack,
  useProgress,
} from "react-native-track-player";

import {
  findActiveLyric,
} from "../features/lyrics/lyricsEngine";
import { activeLine } from "../features/lyrics/karaoke";

export default function SynchronizedLyrics({
  lyrics,
  accent = "#D8B978",
}) {
  const activeTrack = useActiveTrack();
  const progress = useProgress(250);

  const scrollRef = useRef(null);
  const layoutsRef = useRef({});

  const [following, setFollowing] = useState(true);

  const trackId = lyrics?.track?.id;

  const matches =
    trackId != null &&
    activeTrack?.id != null &&
    String(trackId) === String(activeTrack.id);

  const lines = lyrics?.lines || [];

  const activeIndex = matches
    ? findActiveLyric(
        lines,
        progress.position * 1000,
      )
    : -1;

  useEffect(() => {
    layoutsRef.current = {};
    setFollowing(true);

    scrollRef.current?.scrollTo({
      y: 0,
      animated: false,
    });
  }, [trackId, lyrics?.source]);

  useEffect(() => {
    if (!following || activeIndex < 0) {
      return;
    }

    const y = layoutsRef.current[activeIndex];

    if (Number.isFinite(y)) {
      scrollRef.current?.scrollTo({
        y: Math.max(0, y - 100),
        animated: true,
      });
    }
  }, [activeIndex, following]);

  if (lyrics?.loading) {
    return (
      <View style={{ padding: 32 }}>
        <ActivityIndicator color={accent} />
        <Text style={{
          color: "#A8B0BD",
          textAlign: "center",
          marginTop: 12,
        }}>
          Loading local lyrics
        </Text>
      </View>
    );
  }

  if (lyrics?.type !== "synchronized") {
    return (
      <ScrollView
        contentContainerStyle={{
          padding: 22,
          paddingBottom: 60,
        }}
      >
        <Text style={{
          color: "#FAFAFA",
          fontSize: 19,
          lineHeight: 30,
        }}>
          {lyrics?.text ||
            lyrics?.error ||
            "No lyrics file found.\n\nPlace a .lrc or .txt file with the same name next to the song."}
        </Text>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{
        paddingHorizontal: 22,
        paddingVertical: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
      }}>
        <Text style={{
          color: accent,
          fontSize: 11,
          letterSpacing: 1.5,
          fontWeight: "700",
        }}>
          {matches
            ? "KARAOKE · SYNCHRONIZED LYRICS"
            : "LYRICS PREVIEW"}
        </Text>

        {matches && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{
              selected: following,
            }}
            onPress={() => setFollowing(value => !value)}
            style={{
              minHeight: 48,
              justifyContent: "center",
            }}
          >
            <Text style={{ color: accent }}>
              {following ? "Following" : "Follow lyrics"}
            </Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        ref={scrollRef}
        onScrollBeginDrag={() => setFollowing(false)}
        contentContainerStyle={{
          paddingHorizontal: 22,
          paddingBottom: 240,
        }}
      >
        {lines.map((line, index) => {
          const selected = index === activeIndex;

          return (
            <View
              key={`${line.timeMs}:${index}`}
              onLayout={event => {
                layoutsRef.current[index] =
                  event.nativeEvent.layout.y;
              }}
              style={{ paddingVertical: 14 }}
            >
              <Text
                accessibilityState={{ selected }}
                style={{
                  color: selected
                    ? accent
                    : "#A8B0BD",

                  fontSize: selected ? 26 : 21,
                  lineHeight: selected ? 36 : 30,
                  fontWeight: selected ? "700" : "500",
                  opacity: selected ? 1 : 0.7,
                }}
              >
                {line.text || " "}
              </Text>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}
