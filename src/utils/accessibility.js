export const MIN_TOUCH_TARGET = 48;

export function trackAccessibilityLabel(
  track,
  {
    isCurrent = false,
    isFav = false,
  } = {},
) {
  const title =
    String(track?.title || "").trim() ||
    "Untitled track";

  const artist =
    String(track?.artist || "").trim() ||
    "Unknown artist";

  const album =
    String(track?.album || "").trim();

  const parts = [title, artist];

  if (album) parts.push(album);

  if (isCurrent) {
    parts.push("Current track");
  }

  if (isFav) {
    parts.push("Favourite");
  }

  return parts.join(", ");
}

export function progressAccessibilityValue(
  position,
  duration,
) {
  if (
    !Number.isFinite(position) ||
    !Number.isFinite(duration) ||
    duration <= 0
  ) {
    return {
      min: 0,
      max: 100,
      now: 0,
      text: "Progress unavailable",
    };
  }

  const percent = Math.round(
    Math.max(
      0,
      Math.min(1, position / duration),
    ) * 100,
  );

  return {
    min: 0,
    max: 100,
    now: percent,
    text: `${percent}% complete`,
  };
}

export function adjustBrightnessValue(
  value,
  direction,
  step = 0.05,
) {
  const current = Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : 0;

  const increment =
    Number.isFinite(step) && step > 0
      ? step
      : 0.05;

  if (
    direction !== "increment" &&
    direction !== "decrement"
  ) {
    return current;
  }

  const next = current + (
    direction === "increment"
      ? increment
      : -increment
  );

  return Math.round(
    Math.max(0, Math.min(1, next)) * 10000,
  ) / 10000;
}

export function iconAccessibilityLabel(icon) {
  const labels = {
    play: "Play",
    pause: "Pause",
    next: "Next track",
    prev: "Previous track",
    previous: "Previous track",
    back: "Go back",
    close: "Close",
    shuffle: "Shuffle",
    repeat: "Repeat",
    repeat1: "Repeat current track",
    heart: "Favourite",
    queue: "Playback queue",
    dots: "More options",
    search: "Search",
    settings: "Settings",
    timer: "Sleep timer",
    lyrics: "Lyrics",
    eq: "Equalizer",
  };

  if (
    typeof icon === "string" &&
    Object.prototype.hasOwnProperty.call(
      labels,
      icon,
    )
  ) {
    return labels[icon];
  }

  return typeof icon === "string" && icon.trim()
    ? icon.replace(/[-_]/g, " ")
    : "Music control";
}
