export function createListeningChannel() {
  const listeners = new Set();

  return {
    subscribe(listener) {
      if (typeof listener !== "function") {
        throw new TypeError("Listener must be a function");
      }

      listeners.add(listener);

      return () => listeners.delete(listener);
    },

    publish(sample) {
      for (const listener of [...listeners]) {
        try {
          listener(sample);
        } catch (error) {
          console.warn(
            "[Aurelia] Listening subscriber failed",
            error,
          );
        }
      }
    },

    subscriberCount() {
      return listeners.size;
    },
  };
}

export const listeningChannel = createListeningChannel();
