import { travelBeats } from "./rainPacing";
import { practiceGracePeriod, type PracticeRound } from "./practiceRound";
import type { BeatTiming } from "./practiceTempo";

export interface PracticeTarget {
  readonly id: number;
  readonly letter: string;
  readonly spawnBeat: number;
  readonly hitBeat: number;
  readonly hitTimeSeconds: number;
}

export interface PracticeSchedule {
  readonly targets: readonly PracticeTarget[];
  readonly nextSpawnBeat: number;
}

export interface PracticeScheduling {
  readonly tempo: BeatTiming;
  readonly spawnEveryBeats: number;
}

export interface PracticeTimeline {
  readonly targets: readonly PracticeTarget[];
  readonly tempo: BeatTiming;
  readonly getTime: () => number;
}

export function initializePracticeSchedule(
  round: PracticeRound,
  scheduling: PracticeScheduling,
): PracticeSchedule {
  return replenishPracticeSchedule(
    { targets: [], nextSpawnBeat: 0 },
    round,
    0,
    scheduling,
  );
}

/** Retain deadlines by ID; viewport growth only adds new targets on the beat grid. */
export function replenishPracticeSchedule(
  schedule: PracticeSchedule,
  round: PracticeRound,
  timeSeconds: number,
  { tempo, spawnEveryBeats }: PracticeScheduling,
): PracticeSchedule {
  if (!Number.isFinite(spawnEveryBeats) || spawnEveryBeats <= 0) {
    throw new Error("Spawn spacing must be positive and finite");
  }
  const previous = new Map(
    schedule.targets.map((target) => [target.id, target]),
  );
  let nextSpawnBeat = schedule.nextSpawnBeat;
  const currentBeat = tempo.beatAtTime(timeSeconds);
  const targets = round.letters.map((letter, index) => {
    const id = round.firstLetterId + index;
    const existing = previous.get(id);
    if (existing) return existing;
    const earliestSpawnBeat = Math.max(0, currentBeat, nextSpawnBeat);
    // Round up to the spawn grid, tolerating conversion noise at exact beats.
    const spawnBeat =
      Math.ceil(earliestSpawnBeat / spawnEveryBeats - 1e-9) * spawnEveryBeats;
    const hitBeat = spawnBeat + travelBeats;
    nextSpawnBeat = spawnBeat + spawnEveryBeats;
    return {
      id,
      letter,
      spawnBeat,
      hitBeat,
      hitTimeSeconds: tempo.timeAtBeat(hitBeat),
    };
  });
  return { targets, nextSpawnBeat };
}

export function expiredPracticeTargets(
  schedule: PracticeSchedule,
  time: number,
): number[] {
  return schedule.targets
    .filter((target) => time >= target.hitTimeSeconds + practiceGracePeriod)
    .map((target) => target.id);
}
