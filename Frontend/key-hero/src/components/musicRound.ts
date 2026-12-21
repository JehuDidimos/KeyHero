import type { ScheduledBeat } from "./rainPacing";

export const musicHitWindow = 0.16; // Seconds early or late.

export interface MusicNote extends ScheduledBeat {
  letter: string;
}

export interface MusicRound {
  notes: MusicNote[];
  results: ("pending" | "holding" | "hit" | "wrong" | "missed")[];
  nextIndex: number;
  correct: number;
  wrong: number;
  missed: number;
}

export function createMusicRound(beats: readonly ScheduledBeat[], pool: string): MusicRound {
  if (!pool.length) throw new Error("A character pool is required");
  beats.forEach((beat, index) => {
    if (beat.id !== index || !Number.isFinite(beat.hitTime) || beat.hitTime < 0 ||
      (beat.endTime !== undefined && (!Number.isFinite(beat.endTime) || beat.endTime <= beat.hitTime))) {
      throw new Error("Invalid beat ID or timing");
    }
    const previous = beats[index - 1];
    if (previous && (beat.hitTime <= previous.hitTime || beat.hitTime < (previous.endTime ?? previous.hitTime))) {
      throw new Error("Notes must be ordered and cannot overlap holds");
    }
  });
  return {
    notes: beats.map((beat) => ({ ...beat, letter: pool[Math.floor(Math.random() * pool.length)] })),
    results: beats.map(() => "pending"),
    nextIndex: 0, correct: 0, wrong: 0, missed: 0,
  };
}

/** Input never changes the schedule; even a resolved note keeps its slot until expiry. */
export function expireMusicNotes(round: MusicRound, time: number): MusicRound {
  let nextIndex = round.nextIndex;
  const results = [...round.results];
  let missed = round.missed;
  let correct = round.correct;
  while (nextIndex < round.notes.length) {
    const note = round.notes[nextIndex];
    if (results[nextIndex] === "holding" && time >= note.endTime!) {
      results[nextIndex] = "hit"; correct++;
    } else if (results[nextIndex] === "pending" && (time > note.hitTime + musicHitWindow || (note.endTime !== undefined && time >= note.endTime))) {
      results[nextIndex] = "missed"; missed++;
    }
    const expired = note.endTime !== undefined ? time >= note.endTime : time > note.hitTime + musicHitWindow;
    if (!expired) break;
    nextIndex++;
  }
  if (nextIndex === round.nextIndex && missed === round.missed && correct === round.correct) return round;
  return { ...round, results, nextIndex, missed, correct };
}

export function judgeMusicKey(round: MusicRound, key: string, time: number): MusicRound {
  const current = expireMusicNotes(round, time);
  const index = current.nextIndex;
  const note = current.notes[index];
  if (!note) return current;
  if (current.results[index] !== "pending" || Math.abs(time - note.hitTime) > musicHitWindow) {
    return { ...current, wrong: current.wrong + 1 };
  }
  const correct = key === note.letter;
  const results = [...current.results];
  results[index] = correct ? (note.endTime !== undefined ? "holding" : "hit") : "wrong";
  return { ...current, results, correct: current.correct + Number(correct && note.endTime === undefined), wrong: current.wrong + Number(!correct) };
}

/** A hold scores once at its end; releasing its own key early fails it once. */
export function releaseMusicKey(round: MusicRound, key: string, time: number): MusicRound {
  const current = expireMusicNotes(round, time);
  const index = current.nextIndex;
  if (current.results[index] !== "holding" || current.notes[index]?.letter !== key) return current;
  const results = [...current.results];
  results[index] = "wrong";
  return { ...current, results, wrong: current.wrong + 1 };
}
