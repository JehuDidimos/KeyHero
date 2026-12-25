import type { ComponentProps } from "react";
import "./styles/TypingInput.css";

interface TypingInputProps extends Omit<
  ComponentProps<"input">,
  "aria-label" | "aria-describedby"
> {
  label: string;
  describedBy: string;
}

/** Modes provide their own handlers, including composition and hold behavior. */
export default function TypingInput({
  label,
  describedBy,
  ...props
}: TypingInputProps) {
  return (
    <input
      className="practice-input"
      type="text"
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      {...props}
      aria-label={label}
      aria-describedby={describedBy}
    />
  );
}
