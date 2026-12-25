import { scoreAttempt } from "./scoring";
import type { TimingJudgment } from "./timing";

export const practiceGracePeriod = 0.4;

/** Glyph top reaches the bottom crop at exactly the same instant as its deadline. */
export function samplePracticeExit(
  time: number,
  hitTime: number,
  targetY: number,
  bottomY: number,
) {
  const progress = Math.max(
    0,
    Math.min(1, (time - hitTime) / practiceGracePeriod),
  );
  return {
    y: targetY + (Math.max(targetY, bottomY) - targetY) * progress,
    visible: time < hitTime + practiceGracePeriod,
  };
}

export function expiredPracticeIds(
  time: number,
  beats: Iterable<{ id: number; hitTime: number }>,
): number[] {
  return Array.from(beats)
    .filter((beat) => time >= beat.hitTime + practiceGracePeriod)
    .map((beat) => beat.id);
}

export interface PracticeClock {
  getExpiredIds: () => number[];
  getTime: () => number;
  getHitTime: (id: number) => number | undefined;
}

export interface PracticeRound {
  letters: string[];
  firstLetterId: number;
  correct: number;
  wrong: number;
  missed: number;
  points: number;
  lastCorrect: boolean | null;
}

export function createPracticeRound(
  pool: string,
  count: number,
  firstLetterId = 0,
): PracticeRound {
  return {
    letters: Array.from(
      { length: count },
      () => pool[Math.floor(Math.random() * pool.length)],
    ),
    firstLetterId,
    correct: 0,
    wrong: 0,
    missed: 0,
    points: 0,
    lastCorrect: null,
  };
}

/** Resolve by stable ID so a delayed expiry cannot consume an already typed letter. */
export function resolvePractice(
  round: PracticeRound,
  expiredIds: readonly number[],
  keys: readonly string[],
  pool: string,
  judgments: readonly Exclude<TimingJudgment, "miss">[] = [],
): PracticeRound {
  const expired = new Set(expiredIds);
  let missed = 0;
  while (
    missed < round.letters.length &&
    expired.has(round.firstLetterId + missed)
  )
    missed++;
  if (missed === 0 && keys.length === 0) return round;
  const letters = [...round.letters];
  const append = () =>
    letters.push(pool[Math.floor(Math.random() * pool.length)]);
  for (let i = 0; i < missed; i++) {
    letters.shift();
    append();
  }
  let correct = 0;
  let points = round.points + missed * scoreAttempt(false, "miss");
  let lastCorrect = missed ? null : round.lastCorrect;
  for (const [index, key] of keys.entries()) {
    lastCorrect = key === letters[0];
    correct += Number(lastCorrect);
    points += scoreAttempt(lastCorrect, judgments[index] ?? "early");
    letters.shift();
    append();
  }
  return {
    letters,
    firstLetterId: round.firstLetterId + missed + keys.length,
    correct: round.correct + correct,
    wrong: round.wrong + keys.length - correct,
    missed: round.missed + missed,
    points,
    lastCorrect,
  };
}
