import missUrl from "../assets/miss-letter.mp3";
import { usePracticeCueSound } from "./usePracticeCueSound";

interface PracticeMissSoundOptions {
  resolvedMissCount: number;
  roundId: number;
}

const missCueVolume = 0.1;

export function usePracticeMissSound({
  resolvedMissCount,
  roundId,
}: PracticeMissSoundOptions) {
  return usePracticeCueSound({
    resolvedCount: resolvedMissCount,
    roundId,
    sampleUrl: missUrl,
    volume: missCueVolume,
    playbackMode: "sequence",
  });
}
