import Storage from "@react-native-async-storage/async-storage";

const KEY = "@aurelia/yt-bookmarks/v1";
const valid = (id) => typeof id === "string" && /^[a-zA-Z0-9_-]{11}$/.test(id);
let tail = Promise.resolve();

export function validSongs(list) {
  const seen = new Set();
  return list.filter((song) => {
    if (!valid(song?.providerId) || seen.has(song.providerId)) return false;
    seen.add(song.providerId);
    return true;
  });
}

async function read() {
  const raw = await Storage.getItem(KEY);
  const rows = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(rows)) throw new Error("Invalid bookmarks");
  return validSongs(rows).map(({providerId, title, artist, savedAt}) => {
    const fresh = Number.isFinite(savedAt) && Date.now() - savedAt < 28 * 86400000;
    return {
      id: "ytmusic:" + providerId, providerId, source: "ytmusic", playable: false,
      title: fresh && typeof title === "string" ? title : "YouTube link " + providerId,
      artist: fresh && typeof artist === "string" ? artist : "YouTube Music",
      savedAt,
    };
  });
}

export function loadSaved() {
  return tail.then(read);
}

export function toggleSaved(song) {
  const work = tail.then(async () => {
    if (!valid(song?.providerId)) throw new Error("Invalid video");
    const rows = await read();
    const next = rows.filter((r) => r.providerId !== song.providerId);
    if (next.length === rows.length) {
      const {providerId, title, artist} = song;
      next.unshift({id: "ytmusic:" + providerId, providerId, title, artist,
        savedAt: Date.now(), source: "ytmusic", playable: false});
    }
    await Storage.setItem(KEY, JSON.stringify(next));
    return next;
  });
  tail = work.catch(() => {});
  return work;
}
