import React, { useState } from "react";

import {
  Modal,
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  Alert,
} from "react-native";

function Action({ label, onPress, theme, disabled = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 48,
        justifyContent: "center",
        paddingHorizontal: 12,
        opacity: disabled ? 0.35 : 1,
      }}
    >
      <Text style={{
        color: theme.primary,
        fontWeight: "600",
        fontSize: 13,
      }}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function PlaylistManager({
  playlist,
  tracks,
  byId,
  theme,
  onClose,
  onMove,
  onRemove,
  onAdd,
  onDescription,
}) {
  const [selected, setSelected] = useState([]);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [description, setDescription] = useState(
    playlist.description || "",
  );

  const ids = playlist.ids;
  const membership = new Set(ids);
  const selection = new Set(selected);

  const search = query.trim().toLowerCase();

  const rows = adding
    ? tracks
        .filter(track => !membership.has(String(track.id)))
        .filter(track =>
          `${track.title || ""} ${track.artist || ""}`
            .toLowerCase()
            .includes(search),
        )
        .map(track => ({
          id: String(track.id),
          track,
        }))
    : ids.map(id => ({
        id,
        track: byId[id],
      }));

  const toggle = id => {
    setSelected(previous =>
      previous.includes(id)
        ? previous.filter(value => value !== id)
        : [...previous, id],
    );
  };

  const changeMode = () => {
    setSelected([]);
    setQuery("");
    setAdding(value => !value);
  };

  const applySelection = () => {
    if (!selected.length) return;

    if (adding) {
      onAdd(selected);
      setSelected([]);
      setAdding(false);
      return;
    }

    Alert.alert(
      "Remove selected tracks?",
      "Audio files will not be deleted.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            onRemove(selected);
            setSelected([]);
          },
        },
      ],
    );
  };

  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={{
        flex: 1,
        backgroundColor: theme.bg,
        paddingTop: 24,
      }}>
        <View style={{
          paddingHorizontal: 20,
          paddingBottom: 16,
        }}>
          <View style={{
            flexDirection: "row",
            alignItems: "center",
          }}>
            <View style={{ flex: 1 }}>
              <Text style={{
                color: theme.primary,
                fontSize: 11,
                letterSpacing: 2,
                fontWeight: "700",
              }}>
                PLAYLIST STUDIO
              </Text>

              <Text
                numberOfLines={2}
                style={{
                  color: theme.text,
                  fontSize: 28,
                  fontWeight: "700",
                  marginTop: 8,
                }}
              >
                {playlist.name}
              </Text>

              <Text style={{
                color: theme.dim,
                marginTop: 4,
              }}>
                {ids.length} tracks
              </Text>
            </View>

            <Action
              label="Done"
              theme={theme}
              onPress={onClose}
            />
          </View>

          {!adding && (
            <>
              <TextInput
                accessibilityLabel="Playlist description"
                value={description}
                onChangeText={setDescription}
                maxLength={500}
                multiline
                placeholder="Add a description..."
                placeholderTextColor={theme.dim}
                style={{
                  backgroundColor: theme.card,
                  color: theme.text,
                  borderRadius: 14,
                  padding: 14,
                  marginTop: 16,
                  minHeight: 64,
                  textAlignVertical: "top",
                }}
              />

              <Action
                label="Save description"
                theme={theme}
                disabled={
                  description.trim() ===
                  (playlist.description || "")
                }
                onPress={() => onDescription(description)}
              />
            </>
          )}

          <View style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
          }}>
            <Action
              label={adding ? "Back to playlist" : "Add songs"}
              theme={theme}
              onPress={changeMode}
            />

            <Action
              label="Select all"
              theme={theme}
              disabled={!rows.length}
              onPress={() => setSelected(rows.map(row => row.id))}
            />

            <Action
              label="Clear"
              theme={theme}
              disabled={!selected.length}
              onPress={() => setSelected([])}
            />

            <Action
              label={`${adding ? "Add" : "Remove"} (${selected.length})`}
              theme={theme}
              disabled={!selected.length}
              onPress={applySelection}
            />
          </View>

          {adding && (
            <TextInput
              accessibilityLabel="Search available songs"
              value={query}
              onChangeText={setQuery}
              placeholder="Search songs or artists"
              placeholderTextColor={theme.dim}
              style={{
                color: theme.text,
                backgroundColor: theme.card,
                borderRadius: 12,
                padding: 14,
              }}
            />
          )}
        </View>

        <FlatList
          data={rows}
          keyExtractor={item => item.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: 32,
          }}
          ListEmptyComponent={
            <Text style={{
              color: theme.dim,
              textAlign: "center",
              padding: 30,
            }}>
              {adding
                ? "No matching songs available"
                : "This playlist is empty"}
            </Text>
          }
          renderItem={({ item, index }) => (
            <View style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: theme.card,
              borderRadius: 14,
              marginBottom: 6,
              minHeight: 68,
              paddingHorizontal: 8,
            }}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={
                  item.track?.title || "Unavailable track"
                }
                accessibilityState={{
                  checked: selection.has(item.id),
                }}
                onPress={() => toggle(item.id)}
                style={{
                  width: 48,
                  height: 48,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <View style={{
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: theme.primary,
                  backgroundColor: selection.has(item.id)
                    ? theme.primary
                    : "transparent",
                }} />
              </Pressable>

              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    color: theme.text,
                    fontWeight: "600",
                    fontSize: 14,
                  }}
                >
                  {item.track?.title || "Unavailable track"}
                </Text>

                <Text
                  numberOfLines={1}
                  style={{
                    color: theme.dim,
                    fontSize: 12,
                    marginTop: 4,
                  }}
                >
                  {item.track?.artist || item.id}
                </Text>
              </View>

              {!adding && (
                <>
                  <Action
                    label="Up"
                    theme={theme}
                    disabled={index === 0}
                    onPress={() => onMove(item.id, -1)}
                  />

                  <Action
                    label="Down"
                    theme={theme}
                    disabled={index === ids.length - 1}
                    onPress={() => onMove(item.id, 1)}
                  />
                </>
              )}
            </View>
          )}
        />
      </View>
    </Modal>
  );
}
