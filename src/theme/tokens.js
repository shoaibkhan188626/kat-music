import { Dimensions } from "react-native";

const CORAL = "#7CE7C1"; // Aurelia mint accent — component sheet token --accent
const GOLD_SOFT = "rgba(124,231,193,0.12)";
const DESTRUCTIVE = "#EF4444";
const VERSION = "15.8.0";
// Bauhaus player (v15.8.0): true black, pure geometry, one red accent.
// No blurred-artwork backdrop, no glass, no decoration.
const PLAYER_SHADE = "#000000";
const BAUHAUS_RED = "#E2001A";
const PLAYER_H = Dimensions.get("window").height;
const PLAYER_W = Dimensions.get("window").width;
const DIAL_SIZE = Math.min(PLAYER_W - 74, Math.max(230, PLAYER_H * 0.375), 340);
// Label, icon and accent colour for the bottom navigation.
const NAV = [
  ["Home", "home", "#F2C200"],
  ["Library", "library", "#3B6BF0"],
  ["Search", "search", "#E2001A"],
  ["Playlists", "playlist", "#F2C200"],
];

// shadcn/ui tokens (zinc): background / card / primary / muted / border, radius 0.625rem
// Aurelia / Obsidian tokens from the three HTML designs (code.html, DeepSeek, kat-music.html)
const THEMES = {
  dark: {
    bg: "#050607",
    card: "#0E1014",
    card2: "#151920",
    text: "#F5F7FA",
    dim: "#A8B0BD",
    faint: "#6F7887",
    line: "rgba(255,255,255,0.08)",
    chip: "#151920",
    input: "#0E1014",
    primary: "#7CE7C1",
    onPrimary: "#04120E",
  },
  light: {
    bg: "#F4F1EB",
    card: "#FFFDF8",
    card2: "#EDE6DA",
    text: "#171512",
    dim: "#6E675C",
    faint: "#9A917F",
    line: "rgba(23,21,18,0.10)",
    chip: "#EDE6DA",
    input: "#FFFDF8",
    primary: "#0B7A5C",
    onPrimary: "#FFFFFF",
  },
};

export { CORAL, GOLD_SOFT, DESTRUCTIVE, VERSION, PLAYER_SHADE, BAUHAUS_RED, PLAYER_H, PLAYER_W, DIAL_SIZE, NAV, THEMES };
