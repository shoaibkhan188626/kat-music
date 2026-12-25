export const MAX_PLAYLIST_NAME = 80;
export const MAX_PLAYLIST_DESCRIPTION = 500;

export function normalizePlaylistName(value) {
  if (typeof value !== "string") return "";

  return value.trim().replace(/\s+/g, " ");
}

export function normalizeTrackIds(values) {
  if (!Array.isArray(values)) return [];

  return [...new Set(
    values
      .filter(value =>
        typeof value === "string" ||
        (typeof value === "number" &&
          Number.isFinite(value)),
      )
      .map(String)
      .filter(value => value.trim().length > 0),
  )];
}

export function validatePlaylistName(
  value,
  playlists = [],
  excludedId = null,
) {
  const name = normalizePlaylistName(value);

  if (!name) {
    return {
      valid: false,
      error: "Enter a playlist name",
    };
  }

  if (name.length > MAX_PLAYLIST_NAME) {
    return {
      valid: false,
      error: "Playlist name is too long",
    };
  }

  const duplicate = playlists.some(playlist =>
    String(playlist.id) !== String(excludedId) &&
    normalizePlaylistName(playlist.name)
      .toLowerCase() === name.toLowerCase(),
  );

  if (duplicate) {
    return {
      valid: false,
      error: "A playlist with this name already exists",
    };
  }

  return { valid: true, name };
}

export function migratePlaylists(values) {
  if (!Array.isArray(values)) return [];

  const usedIds = new Set();
  const result = [];

  for (const item of values) {
    if (
      !item ||
      typeof item !== "object" ||
      item.id == null
    ) {
      continue;
    }

    const id = String(item.id);

    if (!id.trim() || usedIds.has(id)) {
      continue;
    }

    usedIds.add(id);

    result.push({
      ...item,
      id,
      name: normalizePlaylistName(item.name) ||
        "Untitled playlist",
      ids: normalizeTrackIds(item.ids),
      description:
        typeof item.description === "string"
          ? item.description.slice(
              0,
              MAX_PLAYLIST_DESCRIPTION,
            )
          : "",
      createdAt:
        Number.isFinite(item.createdAt)
          ? item.createdAt
          : null,
      updatedAt:
        Number.isFinite(item.updatedAt)
          ? item.updatedAt
          : null,
      version: 1,
    });
  }

  return result;
}

let sequence = 0;

export function createPlaylistRecord(
  playlists,
  value,
  ids = [],
  now = Date.now(),
) {
  const validation = validatePlaylistName(
    value,
    playlists,
  );

  if (!validation.valid) {
    throw new Error(validation.error);
  }

  let id;

  do {
    sequence += 1;
    id = `playlist-${now}-${sequence}`;
  } while (
    playlists.some(item => String(item.id) === id)
  );

  return {
    id,
    name: validation.name,
    description: "",
    ids: normalizeTrackIds(ids),
    createdAt: now,
    updatedAt: now,
    version: 1,
  };
}

function updatePlaylist(
  playlists,
  id,
  operation,
  now,
) {
  let changed = false;

  const result = playlists.map(item => {
    if (String(item.id) !== String(id)) {
      return item;
    }

    const next = operation(item);

    if (next === item) return item;

    changed = true;

    return {
      ...next,
      updatedAt: now,
    };
  });

  return changed ? result : playlists;
}

export function renamePlaylist(
  playlists,
  id,
  value,
  now = Date.now(),
) {
  const validation = validatePlaylistName(
    value,
    playlists,
    id,
  );

  if (!validation.valid) {
    throw new Error(validation.error);
  }

  return updatePlaylist(
    playlists,
    id,
    item => item.name === validation.name
      ? item
      : { ...item, name: validation.name },
    now,
  );
}

export function addPlaylistTracks(
  playlists,
  id,
  ids,
  now = Date.now(),
) {
  return updatePlaylist(
    playlists,
    id,
    item => {
      const next = normalizeTrackIds([
        ...item.ids,
        ...normalizeTrackIds(ids),
      ]);

      return next.length === item.ids.length &&
        next.every((value, index) =>
          value === item.ids[index],
        )
        ? item
        : { ...item, ids: next };
    },
    now,
  );
}

export function removePlaylistTracks(
  playlists,
  id,
  ids,
  now = Date.now(),
) {
  const removed = new Set(normalizeTrackIds(ids));

  return updatePlaylist(
    playlists,
    id,
    item => {
      const next = item.ids.filter(
        trackId => !removed.has(trackId),
      );

      return next.length === item.ids.length
        ? item
        : { ...item, ids: next };
    },
    now,
  );
}

export function movePlaylistTrack(
  playlists,
  id,
  trackId,
  targetIndex,
  now = Date.now(),
) {
  if (!Number.isInteger(targetIndex)) {
    return playlists;
  }

  return updatePlaylist(
    playlists,
    id,
    item => {
      const from = item.ids.indexOf(
        String(trackId),
      );

      if (from < 0) return item;

      const to = Math.max(
        0,
        Math.min(
          item.ids.length - 1,
          targetIndex,
        ),
      );

      if (from === to) return item;

      const next = [...item.ids];
      const [track] = next.splice(from, 1);

      next.splice(to, 0, track);

      return { ...item, ids: next };
    },
    now,
  );
}

export function setPlaylistDescription(
  playlists,
  id,
  value,
  now = Date.now(),
) {
  if (typeof value !== "string") {
    throw new Error("Invalid playlist description");
  }

  const description = value.trim();

  if (
    description.length >
    MAX_PLAYLIST_DESCRIPTION
  ) {
    throw new Error("Playlist description is too long");
  }

  return updatePlaylist(
    playlists,
    id,
    item => item.description === description
      ? item
      : { ...item, description },
    now,
  );
}
