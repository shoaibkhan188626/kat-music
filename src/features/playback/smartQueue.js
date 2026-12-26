// Smart queue / radio continuation: when the queue runs out, continue with
// related local tracks (same artist first, then album, then favourites /
// most-played), never repeating tracks already in the queue.
function radioContinuation({seed, library, queueIds = [], counts = {}, favourites = new Set(), limit = 20}) {
  if (!seed || !Array.isArray(library)) return [];
  const inQueue = new Set(queueIds.map(String));
  const scored = library
    .filter((t) => String(t.id) !== String(seed.id) && !inQueue.has(String(t.id)))
    .map((t) => {
      let score = 0;
      if (seed.artist && t.artist === seed.artist) score += 50;
      if (seed.album && t.album === seed.album) score += 30;
      if (favourites.has(String(t.id))) score += 10;
      score += Math.min(20, counts[String(t.id)] || 0);
      return {t, score};
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.t);
}
export {radioContinuation};
