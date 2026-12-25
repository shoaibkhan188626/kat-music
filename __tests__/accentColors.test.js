import {
  normalizeHex,
  hexToRgb,
  hexToHsv,
  hsvToHex,
  alphaColor,
  contrastRatio,
  contrastText,
  readableAccent,
  createAccentTheme,
} from "../src/theme/colors";

describe("Aurelia accent colour engine", () => {
  test("normalizes six digit HEX", () => {
    expect(normalizeHex("d8b978")).toBe("#D8B978");
  });

  test("expands shorthand HEX", () => {
    expect(normalizeHex("#abc")).toBe("#AABBCC");
  });

  test("rejects invalid colour input", () => {
    expect(normalizeHex("red")).toBeNull();
    expect(normalizeHex("#GGGGGG")).toBeNull();
    expect(normalizeHex(null)).toBeNull();
  });

  test("converts HEX to RGB", () => {
    expect(hexToRgb("#FF8000")).toEqual({
      r: 255, g: 128, b: 0,
    });
  });

  test("converts primary HSV colours", () => {
    expect(hsvToHex(0, 1, 1)).toBe("#FF0000");
    expect(hsvToHex(120, 1, 1)).toBe("#00FF00");
    expect(hsvToHex(240, 1, 1)).toBe("#0000FF");
  });

  test("round trips HEX through HSV", () => {
    for (const color of [
      "#D8B978", "#7CE7C1", "#000000", "#FFFFFF",
    ]) {
      const { h, s, v } = hexToHsv(color);
      expect(hsvToHex(h, s, v)).toBe(color);
    }
  });

  test("clamps HSV values", () => {
    expect(hsvToHex(360, 2, 2)).toBe("#FF0000");
  });

  test("creates transparent accent colours", () => {
    expect(alphaColor("#FF0000", 0.12))
      .toBe("rgba(255,0,0,0.12)");
  });

  test("chooses contrasting button text", () => {
    expect(contrastText("#FFFFFF")).toBe("#000000");
    expect(contrastText("#000000")).toBe("#FFFFFF");
  });

  test("calculates black and white contrast", () => {
    expect(contrastRatio("#000000", "#FFFFFF"))
      .toBeCloseTo(21);
  });

  test("makes dark accents readable on dark backgrounds", () => {
    const color = readableAccent("#111111", "#090909");

    expect(contrastRatio(color, "#090909"))
      .toBeGreaterThanOrEqual(4.5);
  });

  test("makes pale accents readable on light backgrounds", () => {
    const color = readableAccent("#FFFF00", "#FFFFFF");

    expect(contrastRatio(color, "#FFFFFF"))
      .toBeGreaterThanOrEqual(4.5);
  });

  test("preserves the default theme without custom selection", () => {
    const base = {
      bg: "#090909",
      primary: "#D8B978",
      onPrimary: "#000000",
    };

    expect(createAccentTheme(base, null).primary)
      .toBe("#D8B978");
  });

  test("creates a custom theme without mutating the original", () => {
    const base = Object.freeze({
      bg: "#090909",
      primary: "#D8B978",
      onPrimary: "#000000",
    });

    const theme = createAccentTheme(base, "#7CE7C1");

    expect(theme.primary).toBe("#7CE7C1");
    expect(base.primary).toBe("#D8B978");
    expect(theme.accentSoft).toBeDefined();
  });
});