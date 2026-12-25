import {
  useCallback,
  useLayoutEffect,
  useRef,
} from "react";

export default function useStableEvent(handler) {
  const handlerRef = useRef(handler);

  useLayoutEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  return useCallback(
    (...args) => handlerRef.current(...args),
    [],
  );
}
