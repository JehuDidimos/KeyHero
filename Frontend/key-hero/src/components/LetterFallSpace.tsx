import type { DifficultyLevels } from "../Interfaces/Interfaces";
import FallingLetter from "./FallingLetter";
import { rainPacing, type LetterTimeline } from "./rainPacing";
import { useLetterRain } from "./useLetterRain";
import "./LetterFallSpace.css";

interface LetterFallSpaceProps {
  letterArray: string[];
  firstLetterId: number;
  difficulty: DifficultyLevels;
  timeline?: LetterTimeline;
  slotOffset?: number;
}

export default function LetterFallSpace({ letterArray, firstLetterId, difficulty, timeline, slotOffset = 0 }: LetterFallSpaceProps) {
  const containerRef = useLetterRain(firstLetterId, letterArray.length, rainPacing[difficulty], timeline);

  return (
    <div className="letter-fall-space" ref={containerRef} aria-hidden="true">
      {letterArray.map((letter, index) => (
        <FallingLetter key={firstLetterId + index} letter={letter} id={firstLetterId + index} slotOffset={index === 0 ? slotOffset : 0} />
      ))}
    </div>
  );
}
