export async function collectImportedMetadata(
  tracks,
  dependencies,
  isCancelled = () => false,
) {
  const updates = [];

  for (const track of tracks) {
    if (isCancelled()) break;

    if (
      !track?.path ||
      track.id == null ||
      track.metadataVersion === 1
    ) {
      continue;
    }

    try {
      const exists = await dependencies.exists(
        track.path,
      );

      if (isCancelled()) break;
      if (!exists) continue;

      const metadata = await dependencies.readMetadata(
        track.path,
      );

      if (isCancelled()) break;

      if (
        !metadata ||
        typeof metadata !== "object"
      ) {
        continue;
      }

      updates.push({
        id: String(track.id),
        path: track.path,
        metadata,
      });
    } catch (error) {
      dependencies.onError?.(track, error);
    }
  }

  return updates;
}

export function mergeImportedMetadata(
  tracks,
  updates,
) {
  if (!updates.length) return tracks;

  const index = new Map();

  for (const update of updates) {
    index.set(
      JSON.stringify([update.id, update.path]),
      update.metadata,
    );
  }

  let changed = false;

  const result = tracks.map(track => {
    if (track.metadataVersion === 1) {
      return track;
    }

    const metadata = index.get(
      JSON.stringify([
        String(track.id),
        track.path,
      ]),
    );

    if (!metadata) return track;

    changed = true;

    return {
      ...track,

      title: metadata.title || track.title,
      artist: metadata.artist || track.artist,
      album: metadata.album || track.album,
      artwork: metadata.artwork || track.artwork,

      duration:
        Number.isFinite(metadata.duration) &&
        metadata.duration > 0
          ? metadata.duration
          : track.duration,

      size:
        Number.isFinite(metadata.size) &&
        metadata.size > 0
          ? metadata.size
          : track.size,

      mime: metadata.mime || track.mime,

      metadataVersion: 1,
    };
  });

  return changed ? result : tracks;
}
