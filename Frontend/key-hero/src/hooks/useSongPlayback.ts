import { useCallback, useEffect, useRef, useState } from "react";

type PlaybackStatus =
  "loading" | "ready" | "starting" | "running" | "paused" | "ended" | "error";

/** A scheduled Web Audio source and the letters share AudioContext.currentTime. */
export function useSongPlayback(
  url: string,
  preroll: number,
  finishTime: number,
) {
  const transport = useRef<{
    context: AudioContext | null;
    buffer: AudioBuffer | null;
    source: AudioBufferSourceNode | null;
    origin: number;
    status: PlaybackStatus;
  }>({
    context: null,
    buffer: null,
    source: null,
    origin: 0,
    status: "loading",
  });
  const [status, setStatus] = useState<PlaybackStatus>("loading");
  const [time, setTime] = useState(-preroll);
  const [error, setError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const playAttempt = useRef(0);

  const getTime = useCallback(() => {
    const state = transport.current;
    if (state.status === "ended") return finishTime;
    if (
      state.status === "running" ||
      state.status === "paused" ||
      (state.status === "starting" && state.source)
    ) {
      return Math.min(
        finishTime,
        (state.context?.currentTime ?? 0) - state.origin,
      );
    }
    return -preroll;
  }, [finishTime, preroll]);

  const pause = useCallback(() => {
    const state = transport.current;
    if (!["running", "starting"].includes(state.status) || !state.context)
      return;
    playAttempt.current++;
    // An interrupted count-in must be started again deliberately.
    if (!state.source || getTime() < 0) {
      state.source?.stop();
      state.source = null;
      state.status = "ready";
      void state.context.suspend().catch(() => {});
      setStatus("ready");
      setTime(-preroll);
      return;
    }
    state.status = "paused";
    void state.context.suspend().catch(() => {});
    setStatus("paused");
    setTime(getTime());
  }, [getTime, preroll]);

  useEffect(() => {
    let disposed = false;
    const abort = new AbortController();
    let context: AudioContext | null = null;
    async function load() {
      try {
        context = new AudioContext();
        transport.current = {
          context,
          buffer: null,
          source: null,
          origin: 0,
          status: "loading",
        };
        const response = await fetch(url, { signal: abort.signal });
        if (!response.ok) throw new Error("Audio could not be loaded.");
        const buffer = await context.decodeAudioData(
          await response.arrayBuffer(),
        );
        if (disposed) return;
        transport.current.buffer = buffer;
        transport.current.status = "ready";
        setStatus("ready");
      } catch {
        if (!disposed) {
          transport.current.status = "error";
          setStatus("error");
          setError(
            "Could not load the song. Check the connection and try again.",
          );
        }
      }
    }
    void load();
    return () => {
      disposed = true;
      abort.abort();
      transport.current.source?.stop();
      if (context && context.state !== "closed") void context.close();
    };
  }, [url, loadAttempt]);

  useEffect(() => {
    let frame = 0;
    let previousUpdate = 0;
    function tick(now: number) {
      const state = transport.current;
      if (state.status === "running") {
        const position = getTime();
        if (position >= finishTime) {
          state.status = "ended";
          void state.context?.suspend();
          setStatus("ended");
          setTime(finishTime);
        } else if (now - previousUpdate >= 100) {
          setTime(position);
          previousUpdate = now;
        }
      }
      frame = requestAnimationFrame(tick);
    }
    const onVisibility = () => {
      if (document.hidden) pause();
    };
    const onBlur = () => pause();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
    };
  }, [finishTime, getTime, pause]);

  async function play() {
    const state = transport.current;
    if (
      !state.context ||
      !state.buffer ||
      !["ready", "paused"].includes(state.status)
    )
      return;
    const resume = state.status === "paused";
    const attempt = ++playAttempt.current;
    state.status = "starting";
    setStatus("starting");
    setError("");
    try {
      // Resume inside the user's click; source scheduling provides a silent count-in.
      await state.context.resume();
      if (state !== transport.current || state.context.state === "closed")
        return;
      if (attempt !== playAttempt.current) return;
      if (state.status !== "starting") {
        void state.context.suspend().catch(() => {});
        return;
      }
      if (document.hidden || !document.hasFocus()) {
        pause();
        return;
      }
      if (!resume) {
        const source = state.context.createBufferSource();
        source.buffer = state.buffer;
        source.connect(state.context.destination);
        state.origin = state.context.currentTime + preroll;
        source.start(state.origin);
        state.source = source;
      }
      state.status = "running";
      setStatus("running");
    } catch {
      if (state !== transport.current || attempt !== playAttempt.current)
        return;
      state.status = resume ? "paused" : "ready";
      setStatus(state.status);
      setError("Audio could not start. Press play to try again.");
    }
  }

  function reset() {
    playAttempt.current++;
    const state = transport.current;
    state.source?.stop();
    state.source = null;
    state.status = state.buffer ? "ready" : state.status;
    setStatus(state.status);
    setTime(-preroll);
    setError("");
  }

  function retry() {
    setError("");
    setStatus("loading");
    setLoadAttempt((attempt) => attempt + 1);
  }

  return { status, time, error, getTime, play, pause, reset, retry };
}
