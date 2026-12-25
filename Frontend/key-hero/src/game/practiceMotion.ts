import type { PracticeTarget } from "./practiceSchedule";
import type { BeatTiming } from "./practiceTempo";

/** Visual sampling never changes the scheduler's target or deadline. */
export function samplePracticeFall(
  timeSeconds: number,
  target: PracticeTarget,
  tempo: BeatTiming,
  landingGlowDuration: number,
) {
  const currentBeat = tempo.beatAtTime(timeSeconds);
  const secondsSinceHit = timeSeconds - target.hitTimeSeconds;
  return {
    progress: Math.max(
      0,
      Math.min(
        1,
        (currentBeat - target.spawnBeat) / (target.hitBeat - target.spawnBeat),
      ),
    ),
    visible:
      currentBeat >= target.spawnBeat &&
      timeSeconds < target.hitTimeSeconds + landingGlowDuration,
    tailRemaining: 0,
    landingGlow:
      secondsSinceHit >= 0
        ? Math.max(0, 1 - secondsSinceHit / landingGlowDuration)
        : 0,
  };
}
