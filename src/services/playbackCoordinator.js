let tail = Promise.resolve();
let pending = 0;

export function runPlaybackOperation(name, operation) {
  pending += 1;

  const result = tail.then(async () => {
    try {
      return await operation();
    } catch (error) {
      console.warn(`[Aurelia] Playback operation failed: ${name}`, error);
      throw error;
    } finally {
      pending -= 1;
    }
  });

  tail = result.catch(() => undefined);

  return result;
}

export function isPlaybackBusy() {
  return pending > 0;
}

export function waitForPlaybackIdle() {
  return tail;
}