import {formatBadge, qualityTier} from "../src/utils/formatters";

describe("formatBadge", () => {
  it("MP3 shows derived bitrate and size", () => {
    // 8.4 MB over 210s ~= 320 kbps
    const track = {path: "/music/a.mp3", size: 8400000, duration: 210};
    expect(formatBadge(track)).toBe("MP3 \u2022 320 kbps \u2022 8.0 MB");
  });
  it("FLAC shows bit depth / sample rate when present", () => {
    const track = {
      path: "/music/a.flac", size: 30000000, duration: 240,
      bitDepth: 16, sampleRate: 44100,
    };
    expect(formatBadge(track)).toBe("FLAC \u2022 16-bit / 44.1 kHz \u2022 28.6 MB");
  });
  it("FLAC hides unknown depth/rate", () => {
    const track = {path: "/music/a.flac", size: 30000000, duration: 240};
    expect(formatBadge(track)).toBe("FLAC \u2022 28.6 MB");
  });
  it("hides size/bitrate when unknown", () => {
    expect(formatBadge({path: "/music/a.mp3"})).toBe("MP3");
    expect(formatBadge(null)).toBe("");
  });
});

describe("qualityTier", () => {
  const mp3 = kbps => ({
    path: "/music/a.mp3",
    duration: 200,
    size: (kbps * 1000 * 200) / 8,
  });
  it("maps lossy kbps to tiers", () => {
    expect(qualityTier(mp3(128))).toMatchObject({id: "128", bars: 1, diamond: false});
    expect(qualityTier(mp3(192))).toMatchObject({id: "192", bars: 2});
    expect(qualityTier(mp3(256))).toMatchObject({id: "256", bars: 3});
    expect(qualityTier(mp3(320))).toMatchObject({id: "320", bars: 4});
  });
  it("tier colours", () => {
    expect(qualityTier(mp3(128)).color).toBe("#C0C6CE");
    expect(qualityTier(mp3(192)).color).toBe("#EAB308");
    expect(qualityTier(mp3(256)).color).toBe("#3B82F6");
    expect(qualityTier(mp3(320)).color).toBe("#E63A1E");
  });
  it("FLAC is emerald diamond", () => {
    expect(qualityTier({path: "/music/a.flac", size: 1, duration: 1}))
      .toMatchObject({id: "lossless", color: "#10B981", bars: 4, diamond: true});
  });
  it("unknown when no size/duration", () => {
    expect(qualityTier({path: "/music/a.mp3"}).id).toBe("unknown");
    expect(qualityTier(null).id).toBe("unknown");
  });
});
