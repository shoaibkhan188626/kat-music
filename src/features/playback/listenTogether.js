// Listen together (local share MVP): encode a queue as a shareable code the
// other phone can paste to rebuild the same queue from its own library /
// online ids. No server, no fake sync.
function encodeQueueCode(tracks) {
  const payload = (tracks || []).map((t) => ({id: String(t.id), title: t.title || "", artist: t.artist || ""}));
  const json = JSON.stringify({v: 1, tracks: payload});
  const b64 = globalThis.btoa ? globalThis.btoa(unescape(encodeURIComponent(json))) : Buffer.from(json, "utf8").toString("base64");
  return "KAT1." + b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodeQueueCode(code) {
  if (!code || !String(code).startsWith("KAT1.")) return null;
  try {
    let b64 = String(code).slice(5).replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const json = globalThis.atob ? decodeURIComponent(escape(globalThis.atob(b64))) : Buffer.from(b64, "base64").toString("utf8");
    const parsed = JSON.parse(json);
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.tracks)) return null;
    return parsed.tracks.filter((t) => t && t.id);
  } catch (e) { return null; }
}
export {encodeQueueCode, decodeQueueCode};
