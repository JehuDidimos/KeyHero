import type { DifficultyLevels } from "./Interfaces";

export interface RainPacing {
  travelDuration: number; // Seconds from entry to target.
  spawnInterval: number; // Practice fallback only.
  landingGlowDuration: number; // Cosmetic feedback after a tap or hold ends.
}

export interface BeatPacing {
  bpm: number;
  spawnEveryBeats: number; // Practice only; music uses authored note timestamps.
}

export const travelBeats = 4;

// Whole beats align practice arrivals with metronome kicks at every difficulty.
export const rainPacing: Record<DifficultyLevels, BeatPacing> = {
  easy: { bpm: 80, spawnEveryBeats: 2 },
  medium: { bpm: 100, spawnEveryBeats: 2 },
  hard: { bpm: 120, spawnEveryBeats: 2 },
  extreme: { bpm: 150, spawnEveryBeats: 2 },
};

export function nextPracticeSpawn(time: number, nextSpawn: number, interval: number) {
  return Math.max(0, Math.ceil(Math.max(time, nextSpawn) / interval - 1e-9) * interval);
}

/** Convert configuration once; animation, audio and judgments continue using seconds. */
export function resolvePacing(settings: BeatPacing, bpm = settings.bpm): RainPacing {
  if (!Number.isFinite(bpm) || bpm <= 0) throw new Error("BPM must be a positive finite number");
  if (!Number.isFinite(settings.spawnEveryBeats) || settings.spawnEveryBeats <= 0) {
    throw new Error("Beat durations must be positive finite numbers");
  }
  const secondsPerBeat = 60 / bpm;
  return {
    travelDuration: travelBeats * secondsPerBeat,
    spawnInterval: settings.spawnEveryBeats * secondsPerBeat,
    landingGlowDuration: 0.2,
  };
}

export interface ScheduledBeat {
  id: number; // Stable letter ID.
  hitTime: number; // Seconds on the playback clock.
  endTime?: number; // Present only for holds; must be later than hitTime.
}

export interface LetterTimeline {
  beats: readonly ScheduledBeat[];
  // Caller owns pause, seek, restart and any audio/visual offset.
  getTime: () => number; // e.g. () => audio.currentTime
  isHolding?: (id: number) => boolean;
}

/** Absolute sampling supports seeking, pauses and skipped frames without drift. */
export function sampleFall(time: number, hitTime: number, pacing: RainPacing, endTime?: number, distance = 0, holding = false) {
  const spawnTime = hitTime - pacing.travelDuration;
  const holdEnd = endTime ?? hitTime;
  const remainingHold = Math.max(0, holdEnd - Math.max(time, hitTime));
  const glow = Math.max(0, Math.min(1, 1 - (time - holdEnd) / pacing.landingGlowDuration));
  return {
    progress: time >= hitTime ? 1 : Math.max(0, Math.min(1, (time - spawnTime) / pacing.travelDuration)),
    visible: time >= spawnTime && time < holdEnd + pacing.landingGlowDuration,
    tailRemaining: remainingHold * distance / pacing.travelDuration,
    landingGlow: time >= hitTime ? (time < holdEnd ? Number(holding) : glow) : 0,
  };
}
