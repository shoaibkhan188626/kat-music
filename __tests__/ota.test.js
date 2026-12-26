import { parseManifest, updateDecision } from "../src/features/ota/ota";

describe("OTA manifest + decision", () => {
  const manifest = parseManifest({
    versionCode: 40, versionName: "15.9.0",
    apkUrl: "https://example.com/kat-music-v15.9.0.apk",
    sha256: "ABC", notes: "hi",
  });
  it("parses and lowercases hash", () => {
    expect(manifest.versionCode).toBe(40);
    expect(manifest.sha256).toBe("abc");
  });
  it("rejects junk / non-https", () => {
    expect(parseManifest(null)).toBeNull();
    expect(parseManifest({ versionCode: 1, versionName: "x", apkUrl: "http://x/y.apk" })).toBeNull();
  });
  it("update only when newer", () => {
    expect(updateDecision(39, manifest).update).toBe(true);
    expect(updateDecision(40, manifest).update).toBe(false);
    expect(updateDecision(41, manifest).update).toBe(false);
  });
});
