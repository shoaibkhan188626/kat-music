export function normalizeAudioSession(value) {
  const sessionId = value?.sessionId;
  const generation = value?.generation;

  const available =
    value?.available === true &&
    Number.isSafeInteger(sessionId) &&
    sessionId > 0 &&
    Number.isSafeInteger(generation) &&
    generation >= 0 &&
    value?.scope === "playback-session";

  return {
    available,
    sessionId: available ? sessionId : 0,
    generation:
      Number.isSafeInteger(generation) && generation >= 0
        ? generation
        : 0,
    scope: available ? "playback-session" : "unavailable",
  };
}

export async function readAudioSession(nativeModule) {
  if (
    typeof nativeModule?.getAudioSessionState !== "function"
  ) {
    return normalizeAudioSession(null);
  }

  try {
    return normalizeAudioSession(
      await nativeModule.getAudioSessionState(),
    );
  } catch (error) {
    console.warn("[Aurelia] Audio session unavailable", error);
    return normalizeAudioSession(null);
  }
}

export function sameAudioSession(first, second) {
  const a = normalizeAudioSession(first);
  const b = normalizeAudioSession(second);

  return (
    a.available &&
    b.available &&
    a.sessionId === b.sessionId &&
    a.generation === b.generation
  );
}