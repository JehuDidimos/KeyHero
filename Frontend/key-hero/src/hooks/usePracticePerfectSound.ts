import perfectUrl from "../assets/arcade-jingle-C.mp3";
import { usePracticeCueSound } from "./usePracticeCueSound";

interface PracticePerfectSoundOptions {
  perfectHits: number;
  roundId: number;
}

const perfectCueVolume = 0.1;

export function usePracticePerfectSound({
  perfectHits,
  roundId,
}: PracticePerfectSoundOptions) {
  return usePracticeCueSound({
    resolvedCount: perfectHits,
    roundId,
    sampleUrl: perfectUrl,
    volume: perfectCueVolume,
    playbackMode: "restart",
  });
}
