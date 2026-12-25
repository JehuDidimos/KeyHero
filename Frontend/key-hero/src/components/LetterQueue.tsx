import type { Ref } from "react";
import "./styles/LetterQueue.css";

interface LetterQueueProps {
  items: readonly { id: number; letter: string; result?: string }[];
  ref?: Ref<HTMLDivElement>;
  labelLetters?: boolean;
}

export default function LetterQueue({
  items,
  ref,
  labelLetters = false,
}: LetterQueueProps) {
  return (
    <div className="letter-queue" ref={ref}>
      {items.length ? (
        items.map((item, index) => (
          <span
            key={item.id}
            aria-label={labelLetters ? item.letter : undefined}
            className={[
              "practice-letter",
              index === 0 ? "target-letter" : "",
              item.result ? `music-note-${item.result}` : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {item.letter}
          </span>
        ))
      ) : (
        <span className="practice-letter" aria-hidden="true">
          ·
        </span>
      )}
    </div>
  );
}
