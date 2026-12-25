import { useEffect, useRef, useState, type RefObject } from "react";
import type { PracticeClock } from "../game/practiceRound";
import type { BeatTiming } from "../game/practiceTempo";
import { createKick, scheduleBeatWindow } from "../audio/metronome";
import kickUrl from "../assets/metronome-kick.wav";

export function useMetronome(
  timing: BeatTiming,
  practiceClockRef: RefObject<PracticeClock | null>,
  resetKey: number,
  active = true,
  getTime?: () => number,
) {
  const audioRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const bufferPromiseRef = useRef<Promise<AudioBuffer> | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [audioReady, setAudioReady] = useState(false);
  const [starting, setStarting] = useState(false);
  const [volume, setVolume] = useState(0.4);
  const [error, setError] = useState("");

  // Both Start and the metronome toggle must initialize audio from a user gesture.
  async function startAudio() {
    setStarting(true);
    setError("");
    let context = audioRef.current;
    try {
      context ??= new AudioContext();
      audioRef.current = context;
      if (!gainRef.current) {
        const gain = context.createGain();
        gain.gain.value = volume;
        gain.connect(context.destination);
        gainRef.current = gain;
      }
      const resumed = context.resume(); // Called from the button's user gesture.
      if (!bufferPromiseRef.current) {
        const decodingContext = context;
        bufferPromiseRef.current = fetch(kickUrl)
          .then((response) => {
            if (!response.ok)
              throw new Error("Kick sample could not be loaded");
            return response.arrayBuffer();
          })
          .then((data) => decodingContext.decodeAudioData(data));
      }
      const [, buffer] = await Promise.all([resumed, bufferPromiseRef.current]);
      if (context.state !== "closed" && audioRef.current === context) {
        bufferRef.current = buffer;
        setAudioReady(true);
      }
    } catch {
      if (audioRef.current === context) {
        bufferPromiseRef.current = null;
        setError("Could not start the metronome. Try turning it on again.");
      }
    } finally {
      if (audioRef.current === context) setStarting(false);
    }
  }

  async function toggle() {
    if (enabled) {
      setEnabled(false);
      void audioRef.current?.suspend().catch(() => {});
      return;
    }
    setEnabled(true);
    await startAudio();
  }

  function changeVolume(value: number) {
    const next = Math.max(0, Math.min(1, value));
    setVolume(next);
    if (gainRef.current && audioRef.current)
      gainRef.current.gain.setTargetAtTime(
        next,
        audioRef.current.currentTime,
        0.015,
      );
  }

  function prepare() {
    if (enabled) void startAudio();
  }

  useEffect(() => {
    const context = audioRef.current;
    const gain = gainRef.current;
    const buffer = bufferRef.current;
    if (!active || !enabled || !audioReady || !context || !gain || !buffer)
      return;
    let cursor: number | null = null;
    let disposed = false;
    const voices = new Set<ReturnType<typeof createKick>>();
    function cancelVoices() {
      for (const voice of voices) {
        voice.source.onended = null;
        voice.source.stop();
        voice.source.disconnect();
        voice.envelope.disconnect();
      }
      voices.clear();
      cursor = null;
    }
    function schedule() {
      if (disposed || document.hidden || context!.state !== "running") return;
      const clock = practiceClockRef.current;
      if (!getTime && !clock) return;
      const time = getTime ? getTime() : clock!.getTime();
      const window = scheduleBeatWindow(time, timing, cursor);
      cursor = window.nextBeat;
      for (const beat of window.beats) {
        const voice = createKick(
          context!,
          gain!,
          buffer!,
          context!.currentTime + beat.time - time,
          beat.accent,
        );
        voices.add(voice);
        voice.source.onended = () => {
          voice.source.disconnect();
          voice.envelope.disconnect();
          voices.delete(voice);
        };
      }
    }
    function visibilityChanged() {
      cancelVoices();
      if (document.hidden) void context!.suspend().catch(() => {});
      else
        void context!
          .resume()
          .then(() => {
            if (!disposed) schedule();
          })
          .catch(() => {
            if (!disposed) {
              setEnabled(false);
              setError("Press Metronome to resume audio.");
            }
          });
    }
    const timer = window.setInterval(schedule, 25);
    document.addEventListener("visibilitychange", visibilityChanged);
    schedule();
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibilityChanged);
      cancelVoices();
    };
  }, [
    enabled,
    audioReady,
    timing,
    resetKey,
    practiceClockRef,
    active,
    getTime,
  ]);

  useEffect(
    () => () => {
      const context = audioRef.current;
      audioRef.current = null;
      gainRef.current = null;
      bufferRef.current = null;
      bufferPromiseRef.current = null;
      if (context && context.state !== "closed")
        void context.close().catch(() => {});
    },
    [],
  );

  return { enabled, starting, volume, error, toggle, changeVolume, prepare };
}
