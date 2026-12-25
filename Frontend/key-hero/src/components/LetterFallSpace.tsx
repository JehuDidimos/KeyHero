import type { DifficultyLevels } from "../game/difficulty";
import FallingLetter from "./FallingLetter";
import { rainPacing, resolvePacing } from "../game/rainPacing";
import type { LetterTimeline } from "../charts/types";
import type { PracticeTimeline } from "../game/practiceSchedule";
import { useLetterRain } from "../hooks/useLetterRain";
import "./styles/LetterFallSpace.css";
import { useMemo, type RefObject } from "react";

interface LetterFallSpaceProps {
  letterArray: string[];
  firstLetterId: number;
  difficulty: DifficultyLevels;
  bpm?: number;
  running?: boolean;
  timeline: LetterTimeline | PracticeTimeline;
  targetRowRef: RefObject<HTMLDivElement | null>;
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
  running = true,
}: LetterFallSpaceProps) {
  const practice = "targets" in timeline;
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
