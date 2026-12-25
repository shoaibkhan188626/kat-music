export function normalizeRuntimeError(error) {
  try {
    if (typeof error === "string") {
      return {
        name: "Error",
        message: error.slice(0, 500),
      };
    }

    return {
      name: String(error?.name || "Error").slice(0, 80),
      message: String(
        error?.message || "Unknown runtime error",
      ).slice(0, 500),
    };
  } catch {
    return {
      name: "Error",
      message: "Unknown runtime error",
    };
  }
}

export function createRuntimeDiagnostics({
  capacity = 50,
  now = Date.now,
  logger = () => {},
} = {}) {
  const limit = Number.isSafeInteger(capacity)
    ? Math.max(1, Math.min(200, capacity))
    : 50;

  let entries = [];
  let sequence = 0;

  function report(scope, error) {
    const normalized = normalizeRuntimeError(error);

    const entry = {
      id: ++sequence,
      timestamp: now(),
      scope: String(scope || "runtime").slice(0, 80),
      ...normalized,
    };

    entries.push(entry);

    if (entries.length > limit) {
      entries = entries.slice(-limit);
    }

    try {
      logger({ ...entry });
    } catch {
      // Diagnostics must never break the application.
    }

    return { ...entry };
  }

  return {
    report,

    snapshot() {
      return entries.map(entry => ({ ...entry }));
    },

    clear() {
      entries = [];
    },
  };
}

export const runtimeDiagnostics =
  createRuntimeDiagnostics({
    logger(entry) {
      console.warn(
        `[Aurelia] ${entry.scope}: ${entry.message}`,
      );
    },
  });
