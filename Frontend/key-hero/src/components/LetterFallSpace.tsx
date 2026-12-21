import type { DifficultyLevels } from "./interfaces/Interfaces";
import FallingLetter from "./FallingLetter";
import { rainPacing, type LetterTimeline } from "./interfaces/rainPacing";
import { useLetterRain } from "./interfaces/useLetterRain";
import "./styles/LetterFallSpace.css";
import type { RefObject } from "react";
import type { PracticeClock } from "./interfaces/practiceRound";

interface LetterFallSpaceProps {
  letterArray: string[];
  firstLetterId: number;
  difficulty: DifficultyLevels;
  timeline?: LetterTimeline;
  slotOffset?: number;
  onPracticeExpired?: (ids: readonly number[]) => void;
  practiceClock?: RefObject<PracticeClock | null>;
}

export default function LetterFallSpace({ letterArray, firstLetterId, difficulty, timeline, slotOffset = 0, onPracticeExpired, practiceClock }: LetterFallSpaceProps) {
  const containerRef = useLetterRain(firstLetterId, letterArray.length, rainPacing[difficulty], timeline, onPracticeExpired, practiceClock);

  return (
    <div className={`letter-fall-space${!timeline && onPracticeExpired ? " practice-fall-space" : ""}`} ref={containerRef} aria-hidden="true">
      {letterArray.map((letter, index) => (
        <FallingLetter key={firstLetterId + index} letter={letter} id={firstLetterId + index} slotOffset={index === 0 ? slotOffset : 0} />
      ))}
    </div>
  );
}
