import {
  MIN_TOUCH_TARGET,
  trackAccessibilityLabel,
  progressAccessibilityValue,
  adjustBrightnessValue,
  iconAccessibilityLabel,
} from "../src/utils/accessibility";

test("defines a 48dp minimum touch target", () => {
  expect(MIN_TOUCH_TARGET).toBe(48);
});

test("describes track metadata", () => {
  expect(trackAccessibilityLabel({
    title: "Song",
    artist: "Artist",
    album: "Album",
  })).toBe("Song, Artist, Album");
});

test("describes the current track", () => {
  expect(trackAccessibilityLabel({
    title: "Song",
    artist: "Artist",
  }, {
    isCurrent: true,
  })).toContain("Current track");
});

test("describes favourite tracks", () => {
  expect(trackAccessibilityLabel({
    title: "Song",
  }, {
    isFav: true,
  })).toContain("Favourite");
});

test("handles missing metadata", () => {
  expect(trackAccessibilityLabel(null))
    .toBe("Untitled track, Unknown artist");
});

test("handles blank metadata", () => {
  expect(trackAccessibilityLabel({
    title: " ",
    artist: "",
    album: " ",
  })).toBe("Untitled track, Unknown artist");
});

test("calculates accessible playback progress", () => {
  expect(progressAccessibilityValue(30, 120))
    .toEqual({
      min: 0,
      max: 100,
      now: 25,
      text: "25% complete",
    });
});

test("clamps progress above duration", () => {
  expect(progressAccessibilityValue(200, 100).now)
    .toBe(100);
});

test("clamps negative progress", () => {
  expect(progressAccessibilityValue(-10, 100).now)
    .toBe(0);
});

test("handles unavailable duration", () => {
  expect(progressAccessibilityValue(20, 0).text)
    .toBe("Progress unavailable");
});

test("handles invalid playback position", () => {
  expect(progressAccessibilityValue(NaN, 100).now)
    .toBe(0);
});

test("increments brightness", () => {
  expect(adjustBrightnessValue(
    0.5, "increment",
  )).toBe(0.55);
});

test("decrements brightness", () => {
  expect(adjustBrightnessValue(
    0.5, "decrement",
  )).toBe(0.45);
});

test("clamps maximum brightness", () => {
  expect(adjustBrightnessValue(
    0.99, "increment",
  )).toBe(1);
});

test("clamps minimum brightness", () => {
  expect(adjustBrightnessValue(
    0.01, "decrement",
  )).toBe(0);
});

test("ignores unsupported brightness actions", () => {
  expect(adjustBrightnessValue(
    0.5, "unknown",
  )).toBe(0.5);
});

test("handles invalid brightness values", () => {
  expect(adjustBrightnessValue(
    NaN, "increment",
  )).toBe(0.05);
});

test("supports custom brightness steps", () => {
  expect(adjustBrightnessValue(
    0.5, "increment", 0.1,
  )).toBe(0.6);
});

test("describes playback controls", () => {
  expect(iconAccessibilityLabel("play")).toBe("Play");
  expect(iconAccessibilityLabel("pause")).toBe("Pause");
  expect(iconAccessibilityLabel("next")).toBe("Next track");
});

test("provides fallback icon labels", () => {
  expect(iconAccessibilityLabel("custom-control"))
    .toBe("custom control");

  expect(iconAccessibilityLabel(null))
    .toBe("Music control");
});

test("handles reserved object property names", () => {
  expect(iconAccessibilityLabel("__proto__"))
    .toBe("  proto  ");
});
