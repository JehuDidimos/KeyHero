export type TimingJudgment =
  "early" | "good" | "great" | "perfect" | "late" | "miss";

export interface TimingFeedback {
  judgment: TimingJudgment;
  sequence: number;
}

export const timingWindowsMs = { perfect: 30, great: 75, good: 120 };

/** Timing alone: the typed character's correctness is judged separately. */
export function judgeTiming(
  pressedTime: number,
  hitTime: number,
): Exclude<TimingJudgment, "miss"> {
  if (!Number.isFinite(pressedTime) || !Number.isFinite(hitTime))
    throw new Error("Timing requires finite playback timestamps");
  const offset = (pressedTime - hitTime) * 1000;
  const distance = Math.abs(offset);
  // Account for floating point rounding when seconds are converted to milliseconds.
  if (distance <= timingWindowsMs.perfect + 1e-7) return "perfect";
  if (distance <= timingWindowsMs.great + 1e-7) return "great";
  if (distance <= timingWindowsMs.good + 1e-7) return "good";
  return offset < 0 ? "early" : "late";
}
