const shuffleArr = (a) => {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};

function toPlayerTrack(track) {
  return {
    id: String(track.id),
    url: track.url,
    title: track.title,
    artist: track.artist,
    album: track.album,
    artwork: track.artwork,
    duration: track.duration,
  };
}

function clampQueueIndex(index, length) {
  const requested = Number(index);

  if (
    !Number.isFinite(requested) ||
    !Number.isInteger(length) ||
    length <= 0
  ) {
    return 0;
  }

  return Math.max(
    0,
    Math.min(Math.trunc(requested), length - 1),
  );
}

export {
  shuffleArr,
  toPlayerTrack,
  clampQueueIndex,
};
