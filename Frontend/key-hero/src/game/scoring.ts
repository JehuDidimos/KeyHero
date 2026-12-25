import type { TimingJudgment } from "./timing";

export const timingPoints = {
  early: -5,
  late: -5,
  good: 20,
  great: 35,
  perfect: 50,
  miss: -15,
};
export const mistakePenalty = -15;

export function scoreAttempt(
  correct: boolean,
  judgment: TimingJudgment,
): number {
  return !correct || judgment === "miss"
    ? mistakePenalty
    : timingPoints[judgment];
}
