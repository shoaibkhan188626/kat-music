import {
  normalizeAudioSession,
  readAudioSession,
  sameAudioSession,
} from "../src/services/audioSession";

const session = {
  available: true,
  sessionId: 42,
  generation: 1,
  scope: "playback-session",
};

describe("Dedicated audio sessions", () => {
  test("accepts a valid dedicated session", () => {
    expect(normalizeAudioSession(session)).toEqual(session);
  });

  test("rejects global output session zero", () => {
    expect(normalizeAudioSession({
      ...session,
      sessionId: 0,
    }).available).toBe(false);
  });

  test("rejects global output scope", () => {
    expect(normalizeAudioSession({
      ...session,
      scope: "global-output",
    }).available).toBe(false);
  });

  test("rejects negative session identifiers", () => {
    expect(normalizeAudioSession({
      ...session,
      sessionId: -1,
    }).available).toBe(false);
  });

  test("rejects invalid session identifiers", () => {
    for (const id of [NaN, Infinity, "42", 1.5]) {
      expect(normalizeAudioSession({
        ...session,
        sessionId: id,
      }).available).toBe(false);
    }
  });

  test("rejects invalid generations", () => {
    expect(normalizeAudioSession({
      ...session,
      generation: -1,
    }).available).toBe(false);
  });

  test("handles unavailable sessions", () => {
    expect(normalizeAudioSession(null).available).toBe(false);

    expect(normalizeAudioSession({
      ...session,
      available: false,
    }).available).toBe(false);
  });

  test("identifies the same session generation", () => {
    expect(sameAudioSession(session, { ...session }))
      .toBe(true);
  });

  test("detects changed session identifiers", () => {
    expect(sameAudioSession(session, {
      ...session,
      sessionId: 43,
    })).toBe(false);
  });

  test("detects recycled session identifiers", () => {
    expect(sameAudioSession(session, {
      ...session,
      generation: 2,
    })).toBe(false);
  });

  test("handles missing native support", async () => {
    const result = await readAudioSession(null);

    expect(result.available).toBe(false);
  });

  test("reads native session information", async () => {
    const native = {
      getAudioSessionState: jest.fn()
        .mockResolvedValue(session),
    };

    await expect(readAudioSession(native))
      .resolves.toEqual(session);
  });

  test("handles native failures safely", async () => {
    const native = {
      getAudioSessionState: jest.fn()
        .mockRejectedValue(new Error("Unavailable")),
    };

    const result = await readAudioSession(native);

    expect(result.available).toBe(false);
  });

  test("never treats unavailable sessions as identical", () => {
    expect(sameAudioSession(null, null)).toBe(false);
  });
});