export type SessionPhase = "ready" | "countdown" | "playing";
export const countInBeats = 4;

/** The clock is negative during the count-in and reaches zero at Go. */
export function sampleCountIn(nowMs: number, originMs: number, bpm: number) {
  const beatSeconds = 60 / bpm;
  const time = (nowMs - originMs) / 1000 - countInBeats * beatSeconds;
  return {
    time,
    remaining: Math.min(
      countInBeats,
      Math.max(0, Math.ceil(-time / beatSeconds)),
    ),
  };
}
