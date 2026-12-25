import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  ActivityIndicator,
  Alert,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";

import AsyncStorage from
  "@react-native-async-storage/async-storage";

import DocumentPicker from
  "react-native-document-picker";

import RNFS from "react-native-fs";

import SynchronizedLyrics from
  "./SynchronizedLyrics";

import {
  createLyricsStore,
  MAX_LYRICS_LENGTH,
  validateLyricsText,
} from "../features/lyrics/lyricsStore";

import {
  loadLocalLyrics,
} from "../features/lyrics/lyricsRepository";

export const lyricsStore =
  createLyricsStore(AsyncStorage);

function Action({
  label,
  onPress,
  disabled,
  accent,
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 48,
        paddingHorizontal: 12,
        justifyContent: "center",
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Text style={{
        color: accent,
        fontSize: 13,
        fontWeight: "600",
      }}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function LyricsManager({
  lyrics,
  accent = "#D8B978",
  onUpdate,
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  const track = lyrics?.track;

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  const saved =
    lyrics?.origin === "imported" ||
    lyrics?.origin === "edited";

  const run = async operation => {
    if (!track || busyRef.current) return;

    busyRef.current = true;
    setBusy(true);

    try {
      await operation();
    } catch (error) {
      if (
        mountedRef.current &&
        !DocumentPicker.isCancel(error)
      ) {
        Alert.alert(
          "Lyrics",
          error?.message || "Unable to update lyrics",
        );
      }
    } finally {
      busyRef.current = false;

      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const publish = result => {
    if (mountedRef.current) {
      onUpdate({
        track,
        ...result,
        loading: false,
      });
    }
  };

  const importLyrics = () => run(async () => {
    const result = await DocumentPicker.pick({
      type: [DocumentPicker.types.allFiles],
      allowMultiSelection: false,
      copyTo: "cachesDirectory",
    });

    const file = result[0];

    if (!file) return;

    const uri = file.fileCopyUri;

    if (!uri || !uri.startsWith("file://")) {
      throw new Error("Unable to access selected file");
    }

    const path = decodeURIComponent(
      uri.replace(/^file:\/\//, ""),
    );

    try {
      if (!/\.(lrc|txt)$/i.test(file.name || "")) {
        throw new Error("Select an LRC or TXT file");
      }

      const stat = await RNFS.stat(path);
      const size = Number(stat.size);

      if (
        !Number.isFinite(size) ||
        size < 0 ||
        size > MAX_LYRICS_LENGTH * 4
      ) {
        throw new Error("Lyrics file is too large");
      }

      const raw = await RNFS.readFile(path, "utf8");

      const text = validateLyricsText(raw);

      if (!mountedRef.current) return;

      const savedLyrics = await lyricsStore.save(
        track,
        text,
        "imported",
      );

      publish(savedLyrics);
    } finally {
      await RNFS.unlink(path).catch(() => {});
    }
  });

  const saveDraft = () => run(async () => {
    const result = await lyricsStore.save(
      track,
      draft,
      "edited",
    );

    if (mountedRef.current) {
      setEditing(false);
      publish(result);
    }
  });

  const removeSaved = () => {
    Alert.alert(
      "Remove saved lyrics?",
      "The original lyrics file will not be deleted.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            if (!mountedRef.current) return;

            run(async () => {
              await lyricsStore.remove(track);

              const fallback = await loadLocalLyrics(
                RNFS,
                track,
              );

              publish(fallback);
            });
          },
        },
      ],
    );
  };

  if (lyrics?.loading) {
    return (
      <SynchronizedLyrics
        lyrics={lyrics}
        accent={accent}
      />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{
        paddingHorizontal: 12,
        borderBottomWidth: 1,
        borderBottomColor: "#292929",
      }}>
        <Text style={{
          color: "#A8B0BD",
          fontSize: 11,
          letterSpacing: 1,
          paddingHorizontal: 12,
          paddingTop: 10,
        }}>
          {saved
            ? "SAVED OFFLINE"
            : lyrics?.origin === "sidecar"
              ? "LOCAL LYRICS FILE"
              : "LOCAL LYRICS"}
        </Text>

        <View style={{
          flexDirection: "row",
          flexWrap: "wrap",
        }}>
          {!editing ? (
            <>
              <Action
                label="Import"
                accent={accent}
                disabled={busy}
                onPress={importLyrics}
              />

              <Action
                label="Edit lyrics"
                accent={accent}
                disabled={busy}
                onPress={() => {
                  setDraft(
                    lyrics?.raw || lyrics?.text || "",
                  );

                  setEditing(true);
                }}
              />

              {saved && (
                <Action
                  label="Remove saved"
                  accent="#E88A80"
                  disabled={busy}
                  onPress={removeSaved}
                />
              )}
            </>
          ) : (
            <>
              <Action
                label="Save lyrics"
                accent={accent}
                disabled={busy}
                onPress={saveDraft}
              />

              <Action
                label="Cancel"
                accent="#A8B0BD"
                disabled={busy}
                onPress={() => setEditing(false)}
              />
            </>
          )}

          {busy && (
            <ActivityIndicator
              color={accent}
              style={{ marginHorizontal: 12 }}
            />
          )}
        </View>
      </View>

      {editing ? (
        <View style={{
          flex: 1,
          padding: 18,
        }}>
          <Text style={{
            color: "#A8B0BD",
            fontSize: 12,
            lineHeight: 18,
            marginBottom: 12,
          }}>
            Use [mm:ss.xx] before each line for
            synchronized lyrics, or enter plain text.
          </Text>

          <TextInput
            accessibilityLabel="Lyrics editor"
            multiline
            editable={!busy}
            value={draft}
            onChangeText={setDraft}
            maxLength={MAX_LYRICS_LENGTH}
            placeholder="Enter lyrics..."
            placeholderTextColor="#777777"
            textAlignVertical="top"
            style={{
              flex: 1,
              color: "#FAFAFA",
              backgroundColor: "#171717",
              borderColor: "#333333",
              borderWidth: 1,
              borderRadius: 12,
              padding: 16,
              fontSize: 16,
              lineHeight: 25,
            }}
          />

          <Text style={{
            color: "#A8B0BD",
            fontSize: 11,
            textAlign: "right",
            marginTop: 8,
          }}>
            {draft.length} / {MAX_LYRICS_LENGTH}
          </Text>
        </View>
      ) : (
        <SynchronizedLyrics
          lyrics={lyrics}
          accent={accent}
        />
      )}
    </View>
  );
}
