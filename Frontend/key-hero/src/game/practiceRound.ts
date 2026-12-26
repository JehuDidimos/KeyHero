import { scoreAttempt } from "./scoring";
import type { TimingJudgment } from "./timing";

export const practiceGracePeriod = 0.4;
export const startingPracticeLives = 6;

/** A failed attempt loses two lives total, regardless of its timing grade. */
export function practiceLifePenalty(
  correct: boolean,
  judgment: TimingJudgment,
): number {
  if (!correct || judgment === "miss") return 2;
  if (judgment === "early" || judgment === "late") return 1;
  return 0;
}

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
  perfectHits: number;
  wrong: number;
  missed: number;
  points: number;
  lives: number;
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
    perfectHits: 0,
    wrong: 0,
    missed: 0,
    points: 0,
    lives: startingPracticeLives,
    lastCorrect: null,
  };
}

/** Only a consecutive expired prefix can advance the current queue. */
function countExpiredTargets(
  round: PracticeRound,
  expiredIds: readonly number[],
): number {
  const expired = new Set(expiredIds);
  let expiredTargetCount = 0;
  while (
    expiredTargetCount < round.letters.length &&
    expired.has(round.firstLetterId + expiredTargetCount)
  )
    expiredTargetCount++;
  return expiredTargetCount;
}

/** Resolve by stable ID so a delayed expiry cannot consume an already typed letter. */
export function resolvePractice(
  round: PracticeRound,
  expiredIds: readonly number[],
  keys: readonly string[],
  pool: string,
  judgments: readonly Exclude<TimingJudgment, "miss">[] = [],
): PracticeRound {
  if (round.lives <= 0) return round;
  // Resolve the fatal expiry, but leave later targets untouched.
  const expiredTargetCount = Math.min(
    countExpiredTargets(round, expiredIds),
    Math.ceil(round.lives / practiceLifePenalty(false, "miss")),
  );
  if (expiredTargetCount === 0 && keys.length === 0) return round;

  const letters = [...round.letters];
  const appendReplacement = () =>
    letters.push(pool[Math.floor(Math.random() * pool.length)]);
  for (let i = 0; i < expiredTargetCount; i++) appendReplacement();
  let points = round.points + expiredTargetCount * scoreAttempt(false, "miss");
  let lives =
    round.lives - expiredTargetCount * practiceLifePenalty(false, "miss");
  let lastCorrect = expiredTargetCount ? null : round.lastCorrect;

  // Read through the queue without shifting it. Append after each resolution so
  // batches longer than the original queue see replacements in the same order.
  let nextLetterIndex = expiredTargetCount;
  let correctInputCount = 0;
  let perfectInputCount = 0;
  let resolvedInputCount = 0;
  for (const [index, key] of keys.entries()) {
    if (lives <= 0) break;
    const isCorrect = key === letters[nextLetterIndex];
    const judgment = judgments[index] ?? "early";
    correctInputCount += Number(isCorrect);
    if (isCorrect && judgment === "perfect") perfectInputCount++;
    points += scoreAttempt(isCorrect, judgment);
    lives -= practiceLifePenalty(isCorrect, judgment);
    lastCorrect = isCorrect;
    resolvedInputCount++;
    // An empty queue has no letter to consume until the first replacement.
    nextLetterIndex = Math.min(nextLetterIndex + 1, letters.length);
    appendReplacement();
  }

  return {
    letters: letters.slice(nextLetterIndex),
    firstLetterId:
      round.firstLetterId + expiredTargetCount + resolvedInputCount,
    correct: round.correct + correctInputCount,
    perfectHits: round.perfectHits + perfectInputCount,
    wrong: round.wrong + resolvedInputCount - correctInputCount,
    missed: round.missed + expiredTargetCount,
    points,
    lives: Math.max(0, lives),
    lastCorrect,
  };
}
