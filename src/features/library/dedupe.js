// Unified offline+online library dedupe: same recording in both libraries
// shows once, local copy wins (playable offline). Match on normalised
// title+artist, duration within 3s when both known.
const norm = (s) => String(s || "").toLowerCase().replace(/\(.*?\)|\[.*?\]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
function isSameRecording(a, b) {
  if (norm(a.title) !== norm(b.title) || norm(a.artist) !== norm(b.artist)) return false;
  if (a.duration && b.duration) return Math.abs(a.duration - b.duration) <= 3;
  return true;
}
function dedupeUnified(local, online) {
  const out = [...(local || [])];
  (online || []).forEach((o) => {
    if (!out.some((l) => isSameRecording(l, o))) out.push(o);
  });
  return out;
}
export {dedupeUnified, isSameRecording};
