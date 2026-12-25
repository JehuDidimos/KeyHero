import { useCallback, useEffect, useRef } from "react";

/** A visible, playing practice session advances independently of its renderer. */
export function usePracticeClock(running: boolean) {
  const elapsed = useRef(0);
  const origin = useRef<number | null>(null);
  const getTime = useCallback(
    () =>
      elapsed.current +
      (origin.current === null
        ? 0
        : Math.max(0, performance.now() - origin.current) / 1000),
    [],
  );
  const reset = useCallback(() => {
    elapsed.current = 0;
    origin.current = null;
  }, []);
  useEffect(() => {
    function settle() {
      elapsed.current = getTime();
      origin.current = null;
    }
    function update() {
      settle();
      if (running && !document.hidden) origin.current = performance.now();
    }
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      settle();
      document.removeEventListener("visibilitychange", update);
    };
  }, [running, getTime]);
  return { getTime, reset };
}
