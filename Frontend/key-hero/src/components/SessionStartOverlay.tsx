import "./styles/SessionStartOverlay.css";

interface StartOverlayProps {
  phase: "ready" | "countdown" | "playing";
  countdown?: number | null;
  onStart: () => void;
  loading?: boolean;
  disabled?: boolean;
}

type SessionStartOverlayProps =
  | StartOverlayProps
  | {
      phase: "gameOver";
      onPlayAgain: () => void;
    };

export default function SessionStartOverlay(props: SessionStartOverlayProps) {
  if (props.phase === "gameOver") {
    return (
      <div className="session-start-overlay">
        <div role="status" aria-live="polite" aria-atomic="true">
          <strong>Game Over</strong>
        </div>
        <button type="button" onClick={props.onPlayAgain} autoFocus>
          Play again
        </button>
      </div>
    );
  }
  const {
    phase,
    countdown,
    onStart,
    loading = false,
    disabled = false,
  } = props;
  if (phase === "playing" && countdown !== 0) return null;
  return (
    <div
      className={`session-start-overlay${phase === "playing" ? " session-start-go" : ""}`}
    >
      {phase === "ready" ? (
        <>
          <span>Ready when you are</span>
          <button
            type="button"
            onClick={onStart}
            disabled={loading || disabled}
          >
            {loading ? "Loading…" : "Start"}
          </button>
        </>
      ) : (
        <div role="status" aria-live="polite" aria-atomic="true">
          <strong>{countdown === 0 ? "Go" : countdown}</strong>
          <span>{countdown === 0 ? "" : "get ready"}</span>
        </div>
      )}
    </div>
  );
}
