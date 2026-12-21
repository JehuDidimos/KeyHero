import type { Difficulty } from "./interfaces/Interfaces";
import { difficulties } from "./interfaces/difficulties";
import "./styles/DifficultyControls.css";

interface DifficultyControlsProps {
  difficulty: Difficulty;
  onDifficultyChange: (difficulty: Difficulty) => void;
}

export default function DifficultyControls({ difficulty, onDifficultyChange }: DifficultyControlsProps) {
  return (
    <div className="difficulty-controls" role="group" aria-label="Difficulty">
      {difficulties.map((option) => (
        <button
          key={option.difficultyLevel}
          type="button"
          aria-pressed={difficulty.difficultyLevel === option.difficultyLevel}
          onClick={() => onDifficultyChange(option)}
        >
          {option.difficultyLevel}
        </button>
      ))}
    </div>
  );
}
