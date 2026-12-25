import type { ReactNode } from "react";
import "./styles/PracticeArea.css";

interface PracticeAreaProps {
  label: string;
  className?: string;
  watermark: { left: string; right: string };
  watermarkHidden?: boolean;
  feedback: { id: number; correct: boolean } | null;
  children: ReactNode;
}

export default function PracticeArea({
  label,
  className = "",
  watermark,
  watermarkHidden = true,
  feedback,
  children,
}: PracticeAreaProps) {
  // Keep the fall space and letter queue as direct siblings: animation measures the queue.
  return (
    <section
      className={`practice-area${className ? ` ${className}` : ""}`}
      aria-label={label}
    >
      <div className="watermark" aria-hidden={watermarkHidden || undefined}>
        <span>{watermark.left}</span>
        <span>{watermark.right}</span>
      </div>
      {feedback && (
        <span
          key={feedback.id}
          className={`attempt-feedback ${feedback.correct ? "is-correct" : "is-wrong"}`}
          aria-hidden="true"
        />
      )}
      {children}
    </section>
  );
}
