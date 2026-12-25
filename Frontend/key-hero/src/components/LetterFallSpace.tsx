import type { DifficultyLevels } from "../game/difficulty";
import FallingLetter from "./FallingLetter";
import { rainPacing, resolvePacing } from "../game/rainPacing";
import type { LetterTimeline } from "../charts/types";
import { useLetterRain } from "../hooks/useLetterRain";
import "./styles/LetterFallSpace.css";
import { useMemo, type RefObject } from "react";

interface LetterFallSpaceProps {
  letterArray: string[];
  firstLetterId: number;
  difficulty: DifficultyLevels;
  bpm?: number;
  running?: boolean;
  timeline: LetterTimeline;
  targetRowRef: RefObject<HTMLDivElement | null>;
  practice?: boolean;
  slotOffset?: number;
}

export default function LetterFallSpace({
  letterArray,
  firstLetterId,
  difficulty,
  bpm,
  timeline,
  slotOffset = 0,
  targetRowRef,
  practice,
  running = true,
}: LetterFallSpaceProps) {
  const pacing = useMemo(
    () => resolvePacing(rainPacing[difficulty], bpm),
    [difficulty, bpm],
  );
  const containerRef = useLetterRain(
    firstLetterId,
    letterArray.length,
    pacing,
    timeline,
    targetRowRef,
    practice,
    running,
  );

  return (
    <div
      className={`letter-fall-space${practice ? " practice-fall-space" : ""}`}
      ref={containerRef}
      aria-hidden="true"
    >
      {letterArray.map((letter, index) => (
        <FallingLetter
          key={firstLetterId + index}
          letter={letter}
          id={firstLetterId + index}
          slotOffset={index === 0 ? slotOffset : 0}
        />
      ))}
    </div>
  );
}
