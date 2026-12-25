import {
  extOf,
  isLossless,
} from "../src/utils/formatters";

describe("Extended audio format detection", () => {
  test("uses MIME when the path has no extension", () => {
    expect(extOf({
      path: "/music/12345",
      mime: "audio/flac",
    })).toBe("FLAC");
  });

  test("uses the audio URL when path is unavailable", () => {
    expect(extOf({
      url: "file:///music/song.opus",
    })).toBe("OPUS");
  });

  test("ignores URI query strings and fragments", () => {
    expect(extOf({
      url: "file:///music/song.flac?version=1#track",
    })).toBe("FLAC");
  });

  test("decodes encoded file extensions", () => {
    expect(extOf({
      url: "file:///music/song%2Eflac",
    })).toBe("FLAC");
  });

  test("normalizes MIME case and parameters", () => {
    expect(extOf({
      mime: "Audio/FLAC; charset=binary",
    })).toBe("FLAC");
  });

  test("recognizes additional file extension aliases", () => {
    expect(extOf({ path: "song.aif" })).toBe("AIFF");
    expect(extOf({ path: "song.wave" })).toBe("WAV");
    expect(extOf({ path: "song.oga" })).toBe("OGG");
    expect(extOf({ path: "book.m4b" })).toBe("M4B");
  });

  test("recognizes additional MIME types", () => {
    expect(extOf({ mime: "audio/opus" })).toBe("OPUS");
    expect(extOf({ mime: "audio/aac" })).toBe("AAC");
    expect(extOf({ mime: "audio/x-aiff" })).toBe("AIFF");
  });

  test("recognizes explicit ALAC metadata in M4A containers", () => {
    const track = {
      path: "song.m4a",
      mime: "audio/alac",
    };

    expect(extOf(track)).toBe("ALAC");
    expect(isLossless(track)).toBe(true);
  });

  test("does not assume every M4A file is lossless", () => {
    expect(isLossless({
      path: "song.m4a",
    })).toBe(false);
  });

  test("does not mistake directory names for audio formats", () => {
    expect(extOf({
      path: "/music/flac collection/unknown",
    })).toBe("AUDIO");
  });

  test("handles missing or malformed metadata", () => {
    expect(extOf(null)).toBe("AUDIO");
    expect(extOf({})).toBe("AUDIO");
    expect(extOf({ path: "%invalid.mp3" })).toBe("MP3");
  });

  test("rejects inherited object properties as formats", () => {
    expect(extOf({
      path: "song.constructor",
    })).toBe("AUDIO");

    expect(extOf({
      mime: "__proto__",
    })).toBe("AUDIO");
  });
});