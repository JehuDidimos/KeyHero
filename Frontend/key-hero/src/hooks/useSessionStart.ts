import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  countInBeats,
  sampleCountIn,
  type SessionPhase,
} from "../game/sessionStart";

export function useSessionStart(
  bpm: number,
  inputRef: RefObject<HTMLInputElement | null>,
) {
  const [phase, setPhase] = useState<SessionPhase>("ready");
  const phaseRef = useRef<SessionPhase>("ready");
  const originRef = useRef(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const reset = useCallback(() => {
    phaseRef.current = "ready";
    setPhase("ready");
    setCountdown(null);
  }, []);
  const start = useCallback(() => {
    if (phaseRef.current !== "ready" || document.hidden) return;
    // A small scheduling lead lets the first optional kick be queued in advance.
    originRef.current = performance.now() + 80;
    phaseRef.current = "countdown";
    setPhase("countdown");
    setCountdown(countInBeats);
  }, []);
  const getCountInTime = useCallback(
    () => sampleCountIn(performance.now(), originRef.current, bpm).time,
    [bpm],
  );

  useEffect(() => {
    const cancelIfCounting = () => {
      if (phaseRef.current === "countdown") reset();
    };
    const onVisibility = () => {
      if (document.hidden) cancelIfCounting();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", cancelIfCounting);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", cancelIfCounting);
    };
  }, [reset]);

  useEffect(() => {
    if (phase !== "countdown") return;
    let frame = 0;
    function tick() {
      if (phaseRef.current !== "countdown") return;
      const sample = sampleCountIn(performance.now(), originRef.current, bpm);
      setCountdown(sample.remaining);
      if (sample.time >= 0) {
        phaseRef.current = "playing";
        setPhase("playing");
      } else frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase, bpm]);

  useEffect(() => {
    if (phase !== "playing") return;
    inputRef.current?.focus();
    const timer = window.setTimeout(() => setCountdown(null), 250);
    return () => window.clearTimeout(timer);
  }, [phase, inputRef]);

  return { phase, phaseRef, countdown, start, reset, getCountInTime };
}
