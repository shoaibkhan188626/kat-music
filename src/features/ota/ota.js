// Kat Music OTA (P0): changes ship as APK updates, not store releases.
// Flow: app fetches ota/manifest.json from the repo's main branch,
// compares versionCode, downloads the APK, verifies SHA-256, then hands
// it to Android's installer (user taps Update; Android allows no silent
// install for sideloaded apps). Rollback = install the previous APK from
// the same manifest history / GitHub release; data survives because the
// signing key and package never change.
export const OTA_MANIFEST_URL =
  "https://raw.githubusercontent.com/shoaibkhan188626/kat-music/main/ota/manifest.json";

export function parseManifest(json) {
  if (!json || typeof json !== "object") return null;
  const versionCode = Number(json.versionCode);
  if (!Number.isFinite(versionCode) || !json.versionName || !json.apkUrl) return null;
  if (!/^https:\/\//.test(String(json.apkUrl))) return null;
  return {
    versionCode,
    versionName: String(json.versionName),
    apkUrl: String(json.apkUrl),
    sha256: json.sha256 ? String(json.sha256).toLowerCase() : null,
    notes: json.notes ? String(json.notes) : "",
    minVersionCode: Number(json.minVersionCode) || 0,
  };
}

export function updateDecision(currentVersionCode, manifest) {
  if (!manifest) return { update: false, reason: "no-manifest" };
  const current = Number(currentVersionCode) || 0;
  if (manifest.versionCode <= current) return { update: false, reason: "up-to-date" };
  return {
    update: true,
    forced: current < manifest.minVersionCode,
    manifest,
  };
}

export async function fetchManifest({ fetchImpl, url = OTA_MANIFEST_URL } = {}) {
  const doFetch = fetchImpl || globalThis.fetch;
  const res = await doFetch(url, { headers: { "Cache-Control": "no-cache" } });
  if (!res.ok) throw new Error(`OTA manifest failed (${res.status})`);
  return parseManifest(await res.json());
}
