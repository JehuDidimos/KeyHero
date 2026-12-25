import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import type { Difficulty } from "../game/difficulty";
import { defaultDifficulty } from "../game/difficulty";
import {
  createPracticeRound as createRound,
  resolvePractice,
  type PracticeClock,
} from "../game/practiceRound";
import { judgeTiming, type TimingFeedback } from "../game/timing";
import { rainPacing, resolvePacing } from "../game/rainPacing";
import { useSessionStart } from "./useSessionStart";

import {
  initializePracticeSchedule,
  replenishPracticeSchedule,
  expiredPracticeTargets,
} from "../game/practiceSchedule";
import { usePracticeClock } from "./usePracticeClock";

export function usePracticeSession() {
  const [timingFeedback, setTimingFeedback] = useState<TimingFeedback | null>(
    null,
  );
  const pressTimeRef = useRef<number | null>(null);
  const [difficulty, setDifficulty] = useState(defaultDifficulty);
  const [round, setRound] = useState(() =>
    createRound(defaultDifficulty.alphabetPool, 1),
  );
  const lettersRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const roundRef = useRef(round);
  const practiceClock = useRef<PracticeClock | null>(null);
  const [animationRound, setAnimationRound] = useState(0);
  const startFlow = useSessionStart(
    rainPacing[difficulty.difficultyLevel].bpm,
    inputRef,
  );
  const { phaseRef, getCountInTime } = startFlow;
  const { getTime: getPracticeTime, reset: resetClock } = usePracticeClock(
    startFlow.phase === "playing",
  );
  const pacing = useMemo(
    () => resolvePacing(rainPacing[difficulty.difficultyLevel]),
    [difficulty.difficultyLevel],
  );
  const [schedule, setSchedule] = useState(() =>
    initializePracticeSchedule(round, pacing),
  );
  const scheduleRef = useRef(schedule);
  const commitRound = useCallback(
    (next: typeof round) => {
      const nextSchedule = replenishPracticeSchedule(
        scheduleRef.current,
        next,
        getPracticeTime(),
        pacing,
      );
      scheduleRef.current = nextSchedule;
      setSchedule(nextSchedule);
      roundRef.current = next;
      setRound(next);
    },
    [getPracticeTime, pacing],
  );
  useEffect(() => {
    practiceClock.current = {
      getTime: getPracticeTime,
      getHitTime: (id) =>
        scheduleRef.current.targets.find((target) => target.id === id)
          ?.hitTimeSeconds,
      getExpiredIds: () =>
        expiredPracticeTargets(scheduleRef.current, getPracticeTime()),
    };
  }, [getPracticeTime]);
  const timeline = useMemo(
    () => ({
      beats: schedule.targets.map((target) => ({
        id: target.id,
        hitTime: target.hitTimeSeconds,
      })),
      getTime: getPracticeTime,
    }),
    [schedule, getPracticeTime],
  );
  const getMetronomeTime = useCallback(
    () =>
      phaseRef.current === "countdown"
        ? getCountInTime()
        : (practiceClock.current?.getTime() ?? 0),
    [phaseRef, getCountInTime],
  );
  const onPracticeExpired = useCallback(
    (ids: readonly number[]) => {
      if (phaseRef.current !== "playing") return;
      const current = roundRef.current;
      const next = resolvePractice(current, ids, [], difficulty.alphabetPool);
      if (next !== current) {
        commitRound(next);
        if (next.missed > current.missed)
          setTimingFeedback((previous) => ({
            judgment: "miss",
            sequence: (previous?.sequence ?? 0) + 1,
          }));
      }
    },
    [difficulty.alphabetPool, phaseRef, commitRound],
  );
  useEffect(() => {
    if (startFlow.phase !== "playing") return;
    let frame = 0;
    const tick = () => {
      onPracticeExpired(
        expiredPracticeTargets(scheduleRef.current, getPracticeTime()),
      );
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [startFlow.phase, onPracticeExpired, getPracticeTime]);
  const composingRef = useRef(false);

  useEffect(() => {
    const container = lettersRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      const cell = container.firstElementChild;
      if (!cell) return;
      const cellWidth = cell.getBoundingClientRect().width;
      if (cellWidth === 0) return;
      const count = Math.max(1, Math.floor(container.clientWidth / cellWidth));
      const extraLetters = createRound(difficulty.alphabetPool, count).letters;

      const current = roundRef.current;
      if (current.letters.length < count) {
        const next = {
          ...current,
          letters: [
            ...current.letters,
            ...extraLetters.slice(0, count - current.letters.length),
          ],
        };
        commitRound(next);
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [difficulty.alphabetPool, commitRound]);

  function consumeInput(input: HTMLInputElement) {
    const clock = practiceClock.current;
    const pressedTime = pressTimeRef.current ?? clock?.getTime();
    pressTimeRef.current = null;
    const keys = input.value.toLowerCase().match(/[a-z0-9]/g) ?? [];
    input.value = "";
    if (phaseRef.current !== "playing") return;
    if (keys.length === 0) return;

    const current = roundRef.current;
    const prepared = resolvePractice(
      current,
      clock?.getExpiredIds() ?? [],
      [],
      difficulty.alphabetPool,
    );
    const judgments = keys.map((_, index) => {
      const hitTime = clock?.getHitTime(prepared.firstLetterId + index);
      return hitTime !== undefined && pressedTime !== undefined
        ? judgeTiming(pressedTime, hitTime)
        : ("early" as const);
    });
    const next = resolvePractice(
      prepared,
      [],
      keys,
      difficulty.alphabetPool,
      judgments,
    );
    const judgment = judgments[judgments.length - 1];
    setTimingFeedback((previous) => ({
      judgment,
      sequence: (previous?.sequence ?? 0) + 1,
    }));
    commitRound(next);
  }

  function resetRound(selection: Difficulty) {
    startFlow.reset();
    composingRef.current = false;
    setTimingFeedback(null);
    pressTimeRef.current = null;
    const current = roundRef.current;
    const next = createRound(
      selection.alphabetPool,
      current.letters.length,
      current.firstLetterId + current.letters.length,
    );
    roundRef.current = next;
    resetClock();
    const freshSchedule = initializePracticeSchedule(
      next,
      resolvePacing(rainPacing[selection.difficultyLevel]),
    );
    scheduleRef.current = freshSchedule;
    setSchedule(freshSchedule);
    setRound(next);
    setAnimationRound((value) => value + 1);
  }

  function handleDifficultyChange(selection: Difficulty) {
    setDifficulty(selection);
    resetRound(selection);
  }

  function restart() {
    resetRound(difficulty);
  }

  const inputHandlers: ComponentProps<"input"> = {
    onKeyDown: (event) => {
      if (phaseRef.current !== "playing") {
        event.preventDefault();
        return;
      }
      if (
        !event.repeat &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey &&
        !event.nativeEvent.isComposing &&
        /^[a-z0-9]$/i.test(event.key)
      ) {
        pressTimeRef.current = practiceClock.current?.getTime() ?? null;
      }
      if (
        event.repeat &&
        event.key.length === 1 &&
        !event.nativeEvent.isComposing
      ) {
        event.preventDefault();
      }
    },
    onChange: (event) => {
      if (!composingRef.current) consumeInput(event.currentTarget);
    },
    onCompositionStart: () => {
      composingRef.current = true;
    },
    onCompositionEnd: (event) => {
      composingRef.current = false;
      consumeInput(event.currentTarget);
    },
  };
  return {
    difficulty,
    round,
    timingFeedback,
    lettersRef,
    inputRef,
    practiceClock,
    animationRound,
    timeline,
    handleDifficultyChange,
    restart,
    inputHandlers,
    startFlow,
    getMetronomeTime,
  };
}
