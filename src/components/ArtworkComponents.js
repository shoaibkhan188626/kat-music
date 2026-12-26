import React, { useEffect, useState } from "react";
import { Image, View, StyleSheet } from "react-native";
import Icon from "../icons";
import AmberArtwork from "./AmberArtwork";
import { CORAL } from "../theme/tokens";

// Artwork with a real fallback: MediaStore hands back an albumart URI even
// when no art exists, which rendered as blank black cards (Recently added).
const ArtworkImage = React.memo(
  ({
    uri,
    style,
    iconSize = 22,
    fallbackBg = "#151920",
    iconColor = "#A8B0BD",
    icon = "album",
  }) => {
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      setFailed(false);
    }, [uri]);
    if (!uri || failed) {
      const flat = StyleSheet.flatten(style) || {};
      if (typeof flat.width === "number" && typeof flat.height === "number") {
        return (
          <View style={[style, { overflow: "hidden" }]}>
            <AmberArtwork size={Math.max(flat.width, flat.height)} />
          </View>
        );
      }
      return (
        <View
          style={[style, styles.thumbFallback, { backgroundColor: fallbackBg }]}
        >
          <Icon name={icon} size={iconSize} color={iconColor} />
        </View>
      );
    }
    return (
      <Image
        source={{ uri }}
        fadeDuration={0}
        onError={() => setFailed(true)}
        style={style}
      />
    );
  },
);

// Circular album artwork for the Bauhaus dial.
const BauhausArtwork = React.memo(({ uri, size }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [uri]);
  const circle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    overflow: "hidden",
  };
  if (!uri || failed) {
    return (
      <View style={circle}>
        <AmberArtwork size={size} />
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      fadeDuration={0}
      resizeMode="cover"
      onError={() => setFailed(true)}
      style={circle}
    />
  );
});

const styles = StyleSheet.create({
  thumbFallback: {
    backgroundColor: CORAL,
    alignItems: "center",
    justifyContent: "center",
  },
});

export { ArtworkImage, BauhausArtwork };
