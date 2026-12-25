import { Dimensions } from "react-native";

const CORAL = "#D8B978"; // Aurelia champagne gold
const GOLD_SOFT = "rgba(216,185,120,0.12)";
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
    bg: "#090909",
    card: "#121212",
    card2: "#1C1C1C",
    text: "#F5F2EB",
    dim: "#B3AFA7",
    faint: "#96928A",
    line: "rgba(255,255,255,0.09)",
    chip: "#1C1C1C",
    input: "#151515",
    primary: "#D8B978",
    onPrimary: "#171209",
  },
  light: {
    bg: "#F5F2EB",
    card: "#FFFDF8",
    card2: "#EAE4D8",
    text: "#1B1915",
    dim: "#686258",
    faint: "#756D60",
    line: "rgba(27,25,21,0.12)",
    chip: "#EAE4D8",
    input: "#FFFDF8",
    primary: "#79571F",
    onPrimary: "#FFFFFF",
  },
};

export { CORAL, GOLD_SOFT, DESTRUCTIVE, VERSION, PLAYER_SHADE, BAUHAUS_RED, PLAYER_H, PLAYER_W, DIAL_SIZE, NAV, THEMES };
