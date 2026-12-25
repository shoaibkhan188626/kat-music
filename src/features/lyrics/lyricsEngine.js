export function parseLyrics(input) {
  const source = typeof input === "string"
    ? input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")
    : "";

  const entries = [];
  const plain = [];
  const metadata = {};

  let offsetMs = 0;
  let order = 0;

  for (const raw of source.split("\n")) {
    const line = raw.trim();

    const tag = line.match(
      /^\[([a-zA-Z]+):([^\]]*)\]$/,
    );

    if (tag) {
      const key = tag[1].toLowerCase();
      const value = tag[2].trim();

      metadata[key] = value;

      if (
        key === "offset" &&
        /^[+-]?\d+$/.test(value)
      ) {
        const parsed = Number(value);

        if (Number.isSafeInteger(parsed)) {
          offsetMs = parsed;
        }
      }

      continue;
    }

    const timestamps = [
      ...line.matchAll(
        /\[(\d+):([0-5]\d)(?:[.:](\d{1,3}))?\]/g,
      ),
    ];

    if (timestamps.length === 0) {
      plain.push(line);
      continue;
    }

    const text = line.replace(
      /\[(\d+):([0-5]\d)(?:[.:](\d{1,3}))?\]/g,
      "",
    ).trim();

    for (const match of timestamps) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);

      const fraction = Number(
        (match[3] || "").padEnd(3, "0"),
      );

      const timeMs =
        minutes * 60000 +
        seconds * 1000 +
        fraction;

      if (!Number.isSafeInteger(timeMs)) {
        continue;
      }

      entries.push({
        timeMs,
        text,
        order: order++,
      });
    }
  }

  const sorted = entries
    .map(entry => ({
      ...entry,
      timeMs: Math.max(0, entry.timeMs + offsetMs),
    }))
    .sort((a, b) =>
      a.timeMs - b.timeMs || a.order - b.order,
    );

  const lines = [];

  for (const entry of sorted) {
    const previous = lines[lines.length - 1];

    if (previous?.timeMs === entry.timeMs) {
      if (
        entry.text &&
        !previous.text.split("\n").includes(entry.text)
      ) {
        previous.text = previous.text
          ? `${previous.text}\n${entry.text}`
          : entry.text;
      }

      continue;
    }

    lines.push({
      timeMs: entry.timeMs,
      text: entry.text,
    });
  }

  return {
    type: lines.length
      ? "synchronized"
      : plain.join("\n").trim()
        ? "plain"
        : "empty",

    metadata,

    offsetMs,

    lines,

    text: lines.length
      ? lines.map(line => line.text).join("\n")
      : plain.join("\n").trim(),
  };
}

export function findActiveLyric(lines, positionMs) {
  if (
    !Array.isArray(lines) ||
    !Number.isFinite(positionMs) ||
    positionMs < 0
  ) {
    return -1;
  }

  let low = 0;
  let high = lines.length - 1;
  let result = -1;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);

    if (lines[middle].timeMs <= positionMs) {
      result = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }

  return result;
}

export function getLyricsCandidates(path) {
  if (
    typeof path !== "string" ||
    !path.trim() ||
    /^content:\/\//i.test(path)
  ) {
    return [];
  }

  const local = path.replace(/^file:\/\//i, "");

  const separator = Math.max(
    local.lastIndexOf("/"),
    local.lastIndexOf("\\"),
  );

  const dot = local.lastIndexOf(".");

  const base = dot > separator + 1
    ? local.slice(0, dot)
    : local;

  return [
    `${base}.lrc`,
    `${base}.txt`,
  ].filter(candidate => candidate !== local);
}
