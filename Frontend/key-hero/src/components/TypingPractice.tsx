import { useState } from "react";
import GameHeader from "./GameHeader";
import ModeControls, { type GameMode } from "./ModeControls";
import MusicPractice from "./MusicPractice";
import PracticeSession from "./PracticeSession";
import "./styles/TypingPractice.css";

export default function TypingPractice() {
  const [mode, setMode] = useState<GameMode>("practice");
  return (
    <main className="typing-practice">
      <GameHeader />
      <ModeControls mode={mode} onChange={setMode} />
      {mode === "practice" ? <PracticeSession /> : <MusicPractice />}
    </main>
  );
}
