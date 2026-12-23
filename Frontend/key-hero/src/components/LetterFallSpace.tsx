import type { DifficultyLevels } from "./interfaces/Interfaces";
import FallingLetter from "./FallingLetter";
import { rainPacing, resolvePacing, type LetterTimeline } from "./interfaces/rainPacing";
import { useLetterRain } from "./interfaces/useLetterRain";
import "./styles/LetterFallSpace.css";
import { useMemo, type RefObject } from "react";
import type { PracticeClock } from "./interfaces/practiceRound";

interface LetterFallSpaceProps {
  letterArray: string[];
  firstLetterId: number;
  difficulty: DifficultyLevels;
  bpm?: number;
  running?: boolean;
  timeline?: LetterTimeline;
  slotOffset?: number;
  onPracticeExpired?: (ids: readonly number[]) => void;
  practiceClock?: RefObject<PracticeClock | null>;
}

export default function LetterFallSpace({ letterArray, firstLetterId, difficulty, bpm, timeline, slotOffset = 0, onPracticeExpired, practiceClock, running = true }: LetterFallSpaceProps) {
  const pacing = useMemo(() => resolvePacing(rainPacing[difficulty], bpm), [difficulty, bpm]);
  const containerRef = useLetterRain(firstLetterId, letterArray.length, pacing, timeline, onPracticeExpired, practiceClock, running);

  return (
    <div className={`letter-fall-space${!timeline && onPracticeExpired ? " practice-fall-space" : ""}`} ref={containerRef} aria-hidden="true">
      {letterArray.map((letter, index) => (
        <FallingLetter key={firstLetterId + index} letter={letter} id={firstLetterId + index} slotOffset={index === 0 ? slotOffset : 0} />
      ))}
    </div>
  );
}
