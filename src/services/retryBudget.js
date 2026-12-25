export function createRetryBudget(
  maxAttempts = 3,
  baseDelayMs = 500,
) {
  let activeKey = null;
  let attempts = 0;

  function select(key) {
    if (key !== activeKey) {
      activeKey = key;
      attempts = 0;
    }
  }

  return {
    canAttempt(key) {
      select(key);
      return attempts < maxAttempts;
    },

    begin(key) {
      select(key);

      if (attempts >= maxAttempts) {
        return false;
      }

      attempts += 1;
      return true;
    },

    nextDelay(key) {
      select(key);

      if (attempts >= maxAttempts) {
        return null;
      }

      return baseDelayMs *
        Math.pow(2, Math.max(0, attempts - 1));
    },

    reset() {
      activeKey = null;
      attempts = 0;
    },
  };
}
