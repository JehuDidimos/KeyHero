import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type FocusEvent,
  type ChangeEvent,
} from "react";
import type { Difficulty } from "../game/difficulty";
import {
  createMusicRound,
  expireMusicNotes,
  judgeMusicKey,
  releaseMusicKey,
  type MusicRound,
} from "../game/musicRound";
import { rainPacing, resolvePacing } from "../game/rainPacing";
import type { ScheduledBeat } from "../charts/types";
import { useSongPlayback } from "./useSongPlayback";
import {
  judgeTiming,
  type TimingFeedback,
  type TimingJudgment,
} from "../game/timing";

interface MusicSessionOptions {
  difficulty: Difficulty;
  beats: readonly ScheduledBeat[];
  songUrl: string;
  bpm: number;
  durationSeconds: number;
  prerollSeconds: number;
}

export function useMusicSession({
  difficulty,
  beats: songBeats,
  songUrl,
  bpm,
  durationSeconds,
  prerollSeconds,
}: MusicSessionOptions) {
  const [timingFeedback, setTimingFeedback] = useState<TimingFeedback | null>(
    null,
  );
  const pacing = useMemo(
    () => resolvePacing(rainPacing[difficulty.difficultyLevel], bpm),
    [difficulty.difficultyLevel, bpm],
  );
  const [round, setRound] = useState(() =>
    createMusicRound(songBeats, difficulty.alphabetPool),
  );
  const roundRef = useRef(round);
  const inputRef = useRef<HTMLInputElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const targetRowRef = useRef<HTMLDivElement>(null);
  const pressedKeys = useRef(new Map<string, string>());
  const [resumeHint, setResumeHint] = useState("");
  const finishTime = Math.max(
    durationSeconds,
    ...songBeats.map(
      (note) =>
        (note.endTime ?? note.hitTime) +
        Math.max(0.16, pacing.landingGlowDuration),
    ),
  );
  const { status, time, error, getTime, play, pause, reset, retry } =
    useSongPlayback(songUrl, prerollSeconds, finishTime);
  const timeline = useMemo(
    () => ({
      beats: songBeats,
      getTime,
      isHolding: (id: number) =>
        roundRef.current.results[id] === "holding" &&
        Array.from(pressedKeys.current.values()).includes(
          roundRef.current.notes[id].letter,
        ),
    }),
    [getTime, songBeats],
  );
  const [feedback, setFeedback] = useState<{
    id: number;
    correct: boolean;
  } | null>(null);
  const musicPlaying = status === "running" && time >= 0;
  const transition = useCallback(
    (
      next: MusicRound,
      options: { judgment?: TimingJudgment; reset?: boolean } = {},
    ) => {
      const before = roundRef.current;
      roundRef.current = next;
      setRound(next);
      if (options.reset) {
        setTimingFeedback(null);
        setFeedback(null);
        return;
      }
      const judgment =
        options.judgment ?? (next.missed > before.missed ? "miss" : undefined);
      if (judgment)
        setTimingFeedback((previous) => ({
          judgment,
          sequence: (previous?.sequence ?? 0) + 1,
        }));
      if (next.correct + next.wrong > before.correct + before.wrong)
        setFeedback({
          id: next.correct + next.wrong,
          correct: next.correct > before.correct,
        });
    },
    [],
  );
  useEffect(() => {
    if (musicPlaying) inputRef.current?.focus();
  }, [musicPlaying]);

  useEffect(() => {
    if (status !== "running" && status !== "ended") return;
    let frame = 0;
    function tick() {
      const current = roundRef.current;
      const next = expireMusicNotes(current, getTime());
      if (next !== current) transition(next);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [status, getTime, transition]);

  const keyUp = useCallback(
    (event: KeyboardEvent) => {
      const key = pressedKeys.current.get(event.code || event.key);
      pressedKeys.current.delete(event.code || event.key);
      if (key && status === "running")
        transition(releaseMusicKey(roundRef.current, key, getTime()));
    },
    [status, getTime, transition],
  );
  useEffect(() => {
    // Pausing freezes a hold; its key must be pressed again before resume.
    if (status === "paused" || status === "ready") pressedKeys.current.clear();
    window.addEventListener("keyup", keyUp);
    return () => window.removeEventListener("keyup", keyUp);
  }, [status, keyUp]);

  function restart() {
    reset();
    pressedKeys.current.clear();
    setResumeHint("");
    const next = createMusicRound(songBeats, difficulty.alphabetPool);
    transition(next, { reset: true });
  }

  function resume() {
    const current = roundRef.current;
    const note = current.notes[current.nextIndex];
    if (
      current.results[current.nextIndex] === "holding" &&
      !Array.from(pressedKeys.current.values()).includes(note.letter)
    ) {
      setResumeHint(`Hold ${note.letter.toUpperCase()}, then press Resume.`);
      inputRef.current?.focus();
      return;
    }
    setResumeHint("");
    void play();
  }

  function keyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    const key = event.key.toLowerCase();
    if (
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.nativeEvent.isComposing ||
      !/^[a-z0-9]$/.test(key)
    )
      return;
    event.preventDefault();
    if (event.repeat || pressedKeys.current.has(event.code || event.key))
      return;
    pressedKeys.current.set(event.code || event.key, key);
    const position = getTime();
    if (status !== "running" || position < 0) return;
    const before = roundRef.current;
    const prepared = expireMusicNotes(before, position);
    const note = prepared.notes[prepared.nextIndex];
    const judgment =
      note && prepared.results[prepared.nextIndex] === "pending"
        ? judgeTiming(position, note.hitTime)
        : undefined;
    const next = judgeMusicKey(prepared, key, position);
    transition(next, { judgment });
  }
  function start() {
    void play();
  }
  function clearInput(event: ChangeEvent<HTMLInputElement>) {
    event.currentTarget.value = "";
  }
  function blur(event: FocusEvent<HTMLInputElement>) {
    // Let a playback control receive its click before changing transport state.
    if (!(
      event.relatedTarget instanceof Node &&
      controlsRef.current?.contains(event.relatedTarget)
    ))
      pause();
  }
  return {
    round,
    timingFeedback,
    feedback,
    resumeHint,
    status,
    time,
    error,
    retry,
    inputRef,
    controlsRef,
    targetRowRef,
    timeline,
    musicPlaying,
    start,
    pause,
    resume,
    restart,
    keyDown,
    keyUp,
    blur,
    clearInput,
  };
}
