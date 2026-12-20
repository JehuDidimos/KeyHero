import { useState, type CSSProperties } from "react";
import "./LetterFallSpace.css";

interface LetterFallSpaceProp {
  letterArray: string[];
  firstLetterId: number;
}

function FallingLetter({ letter, index }: { letter: string; index: number }) {
  // Keep the original delay as earlier letters are consumed.
  const [delay] = useState(() => index * 2000);

  return (
    <p
      className="falling-letter"
      style={{ "--fall-delay": `${delay}ms` } as CSSProperties}
    >
      <span className="falling-letter-glyph">{letter}</span>
    </p>
  );
}

export default function LetterFallSpace({ letterArray, firstLetterId }: LetterFallSpaceProp) {
  return (
    <div className="letter-fall-space" aria-hidden="true">
      {letterArray.map((letter, index) => (
        <FallingLetter key={firstLetterId + index} letter={letter} index={index} />
      ))}
    </div>
  );
}
