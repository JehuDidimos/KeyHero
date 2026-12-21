import type { DifficultyLevels } from "../Interfaces/Interfaces";

export interface RainPacing {
  travelDuration: number; // Seconds from entry to target.
  spawnInterval: number; // Practice fallback only.
  landingGlowDuration: number; // Cosmetic feedback after a tap or hold ends.
}

export const rainPacing: Record<DifficultyLevels, RainPacing> = {
  easy: { travelDuration: 5, spawnInterval: 2.2, landingGlowDuration: 0.2 },
  medium: { travelDuration: 4, spawnInterval: 1.6, landingGlowDuration: 0.2 },
  hard: { travelDuration: 3, spawnInterval: 1.1, landingGlowDuration: 0.2 },
  extreme: { travelDuration: 2.2, spawnInterval: 0.75, landingGlowDuration: 0.2 },
};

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
    progress: Math.max(0, Math.min(1, (time - spawnTime) / pacing.travelDuration)),
    visible: time >= spawnTime && time < holdEnd + pacing.landingGlowDuration,
    tailRemaining: remainingHold * distance / pacing.travelDuration,
    landingGlow: time >= hitTime ? (time < holdEnd ? Number(holding) : glow) : 0,
  };
}
