export function createListeningSession(
  id = null,
  position = null,
  sampledAt = null,
  playing = false,
) {
  return {
    id,
    position,
    sampledAt,
    playing,
    listened: 0,
    elapsedSeconds: 0,
    counted: false,
  };
}

export function qualifiedPlayThreshold(duration) {
  const seconds = Number(duration);

  return Number.isFinite(seconds) && seconds > 0
    ? Math.min(30, seconds * 0.5)
    : 30;
}

export function sampleListening(session, sample) {
  const empty = {
    session,
    qualified: false,
    listenedSeconds: 0,
    elapsedSeconds: 0,
  };

  if (
    !sample ||
    sample.id == null ||
    !Number.isFinite(sample.position) ||
    sample.position < 0 ||
    !Number.isFinite(sample.now)
  ) {
    return empty;
  }

  const id = String(sample.id);
  const position = sample.position;
  const playing = sample.playing === true;

  if (
    session.id !== id ||
    session.position === null ||
    session.sampledAt === null
  ) {
    return {
      ...empty,
      session: createListeningSession(
        id,
        position,
        sample.now,
        playing,
      ),
    };
  }

  const next = {
    ...session,
    position,
    sampledAt: sample.now,
    playing,
  };

  const elapsed =
    (sample.now - session.sampledAt) / 1000;

  const delta = position - session.position;

  const requestedRate = Number(sample.rate);

  const rate =
    Number.isFinite(requestedRate) &&
    requestedRate > 0 &&
    requestedRate <= 4
      ? requestedRate
      : 1;

  // Discard long sampling gaps and discontinuities.
  if (
    !playing ||
    !session.playing ||
    elapsed <= 0 ||
    elapsed > 5 ||
    delta <= 0 ||
    delta > elapsed * rate + 0.5
  ) {
    return {
      ...empty,
      session: next,
    };
  }

  const listenedSeconds = Math.min(
    delta,
    elapsed * rate,
  );

  const elapsedSeconds = Math.min(
    elapsed,
    listenedSeconds / rate,
  );

  next.listened += listenedSeconds;
  next.elapsedSeconds += elapsedSeconds;

  const qualified =
    !next.counted &&
    next.listened >= qualifiedPlayThreshold(
      sample.duration,
    );

  if (qualified) {
    next.counted = true;
  }

  return {
    session: next,
    qualified,
    listenedSeconds,
    elapsedSeconds,
  };
}

export function rankListeningTracks(
  tracks,
  counts,
  lastPlayedAt = {},
  limit = 10,
) {
  const unique = new Map();

  for (const track of tracks || []) {
    if (track?.id == null) continue;

    const id = String(track.id);
    const plays = Number(counts?.[id]);

    if (
      !unique.has(id) &&
      Number.isFinite(plays) &&
      plays > 0
    ) {
      unique.set(id, {
        track,
        plays: Math.floor(plays),
        lastPlayedAt:
          Number(lastPlayedAt[id]) || 0,
      });
    }
  }

  return [...unique.values()]
    .sort((a, b) =>
      b.plays - a.plays ||
      b.lastPlayedAt - a.lastPlayedAt,
    )
    .slice(0, Math.max(0, limit));
}

export function rankListeningArtists(
  tracks,
  counts,
  limit = 10,
) {
  const artists = new Map();
  const seen = new Set();

  for (const track of tracks || []) {
    if (track?.id == null) continue;

    const id = String(track.id);

    if (seen.has(id)) continue;

    seen.add(id);

    const plays = Number(counts?.[id]);

    if (!Number.isFinite(plays) || plays <= 0) {
      continue;
    }

    const name =
      String(track.artist || "").trim() ||
      "Unknown artist";

    const key = name.toLowerCase();

    const entry = artists.get(key) || {
      name,
      plays: 0,
      tracks: 0,
    };

    entry.plays += Math.floor(plays);
    entry.tracks += 1;

    artists.set(key, entry);
  }

  return [...artists.values()]
    .sort((a, b) =>
      b.plays - a.plays ||
      a.name.localeCompare(b.name),
    )
    .slice(0, Math.max(0, limit));
}
