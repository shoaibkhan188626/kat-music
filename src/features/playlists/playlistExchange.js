export const MAX_PLAYLIST_FILE_BYTES = 2 * 1024 * 1024;

function cleanLine(value) {
  return String(value ?? "")
    .replace(/[\r\n\u0000]/g, " ")
    .trim();
}

export function safePlaylistFilename(name) {
  const cleaned = cleanLine(name)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/^\.+|[. ]+$/g, "")
    .slice(0, 80);

  return `${cleaned || "Playlist"}.m3u8`;
}

export function exportM3U8(name, tracks) {
  const lines = [
    "#EXTM3U",
    `#PLAYLIST:${cleanLine(name)}`,
  ];

  let exported = 0;

  for (const track of tracks) {
    const path = cleanLine(track?.path || track?.url);

    if (
      !path ||
      path.startsWith("#") ||
      /^(https?|content):\/\//i.test(path)
    ) {
      continue;
    }

    const duration = Number(track.duration);

    const seconds = Number.isFinite(duration) &&
      duration > 0
      ? Math.round(duration)
      : -1;

    const artist = cleanLine(track.artist);
    const title = cleanLine(track.title);

    lines.push(
      `#EXTINF:${seconds},${artist} - ${title}`,
      path,
    );

    exported += 1;
  }

  return {
    body: lines.join("\n") + "\n",
    exported,
    skipped: tracks.length - exported,
  };
}

export function parseM3U(input) {
  if (typeof input !== "string") {
    throw new Error("Invalid playlist file");
  }

  if (input.length > MAX_PLAYLIST_FILE_BYTES) {
    throw new Error("Playlist file is too large");
  }

  let name = "";
  const entries = [];

  for (const raw of input
    .replace(/^\uFEFF/, "")
    .split(/\r\n|\n|\r/)) {

    const line = raw.trim();

    if (!line) continue;

    if (/^#PLAYLIST:/i.test(line)) {
      name = line.slice(10).trim();
      continue;
    }

    if (line.startsWith("#")) continue;

    entries.push(line);
  }

  return { name, entries };
}

function normalizePath(value) {
  if (typeof value !== "string") return "";

  let path = value.trim();

  if (/^file:\/\//i.test(path)) {
    path = path.replace(/^file:\/\//i, "");

    try {
      path = decodeURIComponent(path);
    } catch (_) {}
  }

  return path.replace(/\\/g, "/");
}

function basename(path) {
  return path.slice(path.lastIndexOf("/") + 1);
}

function addIndex(index, key, track) {
  if (!key) return;

  const previous = index.get(key);

  if (!previous) {
    index.set(key, [track]);
    return;
  }

  if (!previous.some(item =>
    String(item.id) === String(track.id),
  )) {
    previous.push(track);
  }
}

export function matchPlaylistEntries(entries, tracks) {
  const exact = new Map();
  const filenames = new Map();

  for (const track of tracks) {
    if (track?.id == null) continue;

    const paths = [
      track.path,
      track.url,
      track.sourceUri,
    ].map(normalizePath).filter(Boolean);

    for (const path of paths) {
      addIndex(exact, path, track);

      addIndex(
        filenames,
        basename(path).toLowerCase(),
        track,
      );
    }
  }

  const ids = [];
  const missing = [];
  const ambiguous = [];
  const unsupported = [];
  const used = new Set();

  let duplicates = 0;

  for (const entry of entries) {
    const path = normalizePath(entry);

    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(path) &&
        !/^content:\/\//i.test(path)) {
      unsupported.push(entry);
      continue;
    }

    const candidates =
      exact.get(path) ||
      filenames.get(basename(path).toLowerCase()) ||
      [];

    if (candidates.length === 0) {
      missing.push(entry);
      continue;
    }

    if (candidates.length !== 1) {
      ambiguous.push(entry);
      continue;
    }

    const id = String(candidates[0].id);

    if (used.has(id)) {
      duplicates += 1;
      continue;
    }

    used.add(id);
    ids.push(id);
  }

  return {
    ids,
    missing,
    ambiguous,
    unsupported,
    duplicates,
  };
}

export function availablePlaylistName(
  requested,
  playlists,
) {
  const base = cleanLine(requested)
    .replace(/\s+/g, " ")
    .slice(0, 80) || "Imported playlist";

  const used = new Set(
    playlists.map(item =>
      cleanLine(item.name)
        .replace(/\s+/g, " ")
        .toLowerCase(),
    ),
  );

  let name = base;
  let suffix = 2;

  while (used.has(name.toLowerCase())) {
    const tail = ` (${suffix++})`;

    name = base.slice(0, 80 - tail.length) + tail;
  }

  return name;
}
