import {
  useEffect,
  useState,
} from "react";

import {
  AccessibilityInfo,
} from "react-native";

let current = true;
let nativeSubscription = null;
let generation = 0;

const listeners = new Set();

function publish(value) {
  const next = value === true;

  if (next === current) return;

  current = next;

  for (const listener of [...listeners]) {
    listener(current);
  }
}

function subscribe(listener) {
  listeners.add(listener);

  if (!nativeSubscription) {
    const expected = ++generation;
    let receivedEvent = false;

    nativeSubscription =
      AccessibilityInfo.addEventListener(
        "reduceMotionChanged",
        value => {
          if (expected !== generation) return;

          receivedEvent = true;
          publish(value);
        },
      );

    AccessibilityInfo.isReduceMotionEnabled()
      .then(value => {
        if (
          expected === generation &&
          !receivedEvent
        ) {
          publish(value);
        }
      })
      .catch(() => {
        // Prefer reduced motion if the query fails.
      });
  }

  listener(current);

  return () => {
    listeners.delete(listener);

    if (!listeners.size) {
      generation += 1;

      nativeSubscription?.remove();
      nativeSubscription = null;

      current = true;
    }
  };
}

export default function useReducedMotion() {
  const [reduced, setReduced] = useState(current);

  useEffect(
    () => subscribe(setReduced),
    [],
  );

  return reduced;
}
