export const DEFAULT_ACCENT = "#D8B978";

export function normalizeHex(value) {
  if (typeof value !== "string") {
    return null;
  }

  const hex = value.trim().replace(/^#/, "");

  if (/^[0-9a-f]{3}$/i.test(hex)) {
    return "#" + hex.split("").map(x => x + x).join("").toUpperCase();
  }

  if (/^[0-9a-f]{6}$/i.test(hex)) {
    return "#" + hex.toUpperCase();
  }

  return null;
}

const clamp = (value, min, max) =>
  Math.max(min, Math.min(max, value));

export function hexToRgb(value) {
  const hex = normalizeHex(value) || DEFAULT_ACCENT;

  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

export function hexToHsv(value) {
  const rgb = hexToRgb(value);
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;

  if (delta) {
    if (max === r) {
      h = ((g - b) / delta) % 6;
    } else if (max === g) {
      h = (b - r) / delta + 2;
    } else {
      h = (r - g) / delta + 4;
    }
  }

  return {
    h: (h * 60 + 360) % 360,
    s: max ? delta / max : 0,
    v: max,
  };
}

export function hsvToHex(h, s, v) {
  h = Number.isFinite(h) ? ((h % 360) + 360) % 360 : 0;
  s = Number.isFinite(s) ? clamp(s, 0, 1) : 0;
  v = Number.isFinite(v) ? clamp(v, 0, 1) : 0;

  const c = v * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = v - c;

  let rgb;

  if (h < 60) rgb = [c, x, 0];
  else if (h < 120) rgb = [x, c, 0];
  else if (h < 180) rgb = [0, c, x];
  else if (h < 240) rgb = [0, x, c];
  else if (h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];

  return "#" + rgb.map(
    channel => Math.round((channel + m) * 255)
      .toString(16)
      .padStart(2, "0"),
  ).join("").toUpperCase();
}

export function alphaColor(value, alpha) {
  const { r, g, b } = hexToRgb(value);

  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1)})`;
}

export function luminance(value) {
  const { r, g, b } = hexToRgb(value);

  const channels = [r, g, b].map(channel => {
    const x = channel / 255;

    return x <= 0.04045
      ? x / 12.92
      : Math.pow((x + 0.055) / 1.055, 2.4);
  });

  return (
    channels[0] * 0.2126 +
    channels[1] * 0.7152 +
    channels[2] * 0.0722
  );
}

export function contrastRatio(a, b) {
  const x = luminance(a);
  const y = luminance(b);

  return (Math.max(x, y) + 0.05) /
    (Math.min(x, y) + 0.05);
}

export function contrastText(background) {
  return contrastRatio(background, "#000000") >=
    contrastRatio(background, "#FFFFFF")
    ? "#000000"
    : "#FFFFFF";
}

export function readableAccent(value, background) {
  const original = normalizeHex(value) || DEFAULT_ACCENT;

  if (contrastRatio(original, background) >= 4.5) {
    return original;
  }

  const hsv = hexToHsv(original);
  const target = luminance(background) < 0.18 ? 1 : 0;

  for (let i = 1; i <= 20; i++) {
    const fraction = i / 20;

    const candidate = hsvToHex(
      hsv.h,
      target === 1 ? hsv.s * (1 - fraction) : hsv.s,
      hsv.v + (target - hsv.v) * fraction,
    );

    if (contrastRatio(candidate, background) >= 4.5) {
      return candidate;
    }
  }

  return contrastText(background);
}

export function createAccentTheme(base, selected) {
  const accent = normalizeHex(selected);

  if (!accent) {
    return {
      ...base,
      accentSoft: alphaColor(base.primary, 0.12),
      accentBorder: alphaColor(base.primary, 0.35),
    };
  }

  const primary = readableAccent(accent, base.bg);

  return {
    ...base,
    primary,
    onPrimary: contrastText(primary),
    accentSoft: alphaColor(primary, 0.12),
    accentBorder: alphaColor(primary, 0.35),
  };
}