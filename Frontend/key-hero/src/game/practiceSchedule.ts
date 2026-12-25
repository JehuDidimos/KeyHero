import { nextPracticeSpawn, type RainPacing } from "./rainPacing";
import { practiceGracePeriod, type PracticeRound } from "./practiceRound";

export interface PracticeTarget {
  id: number;
  letter: string;
  hitTimeSeconds: number;
}

export interface PracticeSchedule {
  targets: readonly PracticeTarget[];
  nextSpawnSeconds: number;
}

export function initializePracticeSchedule(
  round: PracticeRound,
  pacing: RainPacing,
): PracticeSchedule {
  return replenishPracticeSchedule(
    { targets: [], nextSpawnSeconds: 0 },
    round,
    0,
    pacing,
  );
}

/** Retain deadlines by ID; viewport growth only adds new targets on the beat grid. */
export function replenishPracticeSchedule(
  schedule: PracticeSchedule,
  round: PracticeRound,
  time: number,
  pacing: RainPacing,
): PracticeSchedule {
  const previous = new Map(
    schedule.targets.map((target) => [target.id, target]),
  );
  let nextSpawnSeconds = schedule.nextSpawnSeconds;
  const targets = round.letters.map((letter, index) => {
    const id = round.firstLetterId + index;
    const existing = previous.get(id);
    if (existing) return existing;
    const spawn = nextPracticeSpawn(
      time,
      nextSpawnSeconds,
      pacing.spawnInterval,
    );
    nextSpawnSeconds = spawn + pacing.spawnInterval;
    return { id, letter, hitTimeSeconds: spawn + pacing.travelDuration };
  });
  return { targets, nextSpawnSeconds };
}

export function expiredPracticeTargets(
  schedule: PracticeSchedule,
  time: number,
): number[] {
  return schedule.targets
    .filter((target) => time >= target.hitTimeSeconds + practiceGracePeriod)
    .map((target) => target.id);
}
