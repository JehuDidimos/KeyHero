import "./styles/ModeControls.css";

export type GameMode = "practice" | "music";

export default function ModeControls({
  mode,
  onChange,
}: {
  mode: GameMode;
  onChange: (mode: GameMode) => void;
}) {
  return (
    <div className="mode-controls" role="group" aria-label="Game mode">
      <button
        type="button"
        aria-pressed={mode === "practice"}
        onClick={() => onChange("practice")}
      >
        Practice
      </button>
      <button
        type="button"
        aria-pressed={mode === "music"}
        onClick={() => onChange("music")}
      >
        Music
      </button>
    </div>
  );
}
