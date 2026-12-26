// Karaoke line highlight: given synced lines [{timeMs, text}] and position,
// return active index and 0..1 progress through that line.
function activeLine(lines, positionMs) {
  if (!Array.isArray(lines) || !lines.length) return {index: -1, progress: 0};
  let index = -1;
  for (let i = 0; i < lines.length; i++) {
    if (positionMs >= lines[i].timeMs) index = i; else break;
  }
  if (index < 0) return {index: -1, progress: 0};
  const start = lines[index].timeMs;
  const end = index + 1 < lines.length ? lines[index + 1].timeMs : start + 4000;
  const progress = end > start ? Math.max(0, Math.min(1, (positionMs - start) / (end - start))) : 1;
  return {index, progress};
}
export {activeLine};
