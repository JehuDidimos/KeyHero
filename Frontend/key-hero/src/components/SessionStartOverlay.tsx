import "./styles/SessionStartOverlay.css";

interface SessionStartOverlayProps {
  phase: "ready" | "countdown" | "playing";
  countdown?: number | null;
  onStart: () => void;
  loading?: boolean;
  disabled?: boolean;
}

export default function SessionStartOverlay({
  phase,
  countdown,
  onStart,
  loading = false,
  disabled = false,
}: SessionStartOverlayProps) {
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
