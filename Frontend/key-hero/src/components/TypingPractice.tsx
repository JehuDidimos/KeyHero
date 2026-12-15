import { useEffect, useRef, useState } from "react";
import type { Difficulty } from "../Interfaces/Interfaces";
import LetterFallSpace from "./LetterFallSpace";
import type { LetterFallSpaceReset } from "./LetterFallSpace";
import "./TypingPractice.css";

const easy: Difficulty = {
  difficultyLevel: "easy",
  alphabetPool: "asdfjkl",
};
const medium: Difficulty = {
  difficultyLevel: "medium",
  alphabetPool: "asdfghjklqweruiop",
};
const hard: Difficulty = {
  difficultyLevel: "hard",
  alphabetPool: "abcdefghijklmnopqrstuvwxyz",
};
const extreme: Difficulty = {
  difficultyLevel: "extreme",
  alphabetPool: "abcdefghijklmnopqrstuvwxyz1234567890",
};

  function createRound(difficultyPool: string, count: number) {
    const aplhabetSelection = Array.from(
      { length: count },
      () =>
        difficultyPool[
          Math.floor(Math.random() * difficultyPool.length)
        ],
    );

    return {
      letters: aplhabetSelection
    };
  }

export default function TypingPractice() {
  const [difficulty, setDifficulty] = useState(medium);
  const [round, setRound] = useState(() => createRound(medium.alphabetPool, 1));
  const lettersRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const attemptedCount = wrongCount + correctCount;
  const composingRef = useRef(false);
  const letterFallSpaceRef = useRef<LetterFallSpaceReset>(null);

  useEffect(() => {
    const container = lettersRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      const cell = container.firstElementChild;
      if (!cell) return;
      const cellWidth = cell.getBoundingClientRect().width;
      if (cellWidth === 0) return;
      const count = Math.max(1, Math.floor(container.clientWidth / cellWidth));
      const extraLetters = createRound(difficulty.alphabetPool, count).letters;

      setRound((current) => {
        if (current.letters.length >= count) return current;
        return {
          letters:[...current.letters, ...extraLetters.slice(0, count - current.letters.length)],
        };
      });
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [difficulty.alphabetPool]);

  function consumeInput(input: HTMLInputElement) {
    const keys = input.value.toLowerCase().match(/[a-z0-9]/g) ?? [];
    input.value = "";
    if (keys.length === 0) return;

    const letters = [...round.letters];
    let correct = 0;
    for (const key of keys) {
      if (key === letters[0]) correct += 1;
      letters.shift();
      letterFallSpaceRef.current?.resetFallingLetters();
      letters.push(difficulty.alphabetPool[Math.floor(Math.random() * difficulty.alphabetPool.length)]);
    }
    setCorrectCount((previous) => previous + correct);
    setWrongCount((previous) => previous + keys.length - correct);
    setRound({ letters });
  }

  function updateDifficuly(difficultySelection: Difficulty){
    setDifficulty(difficultySelection)
    setRound(createRound(difficultySelection.alphabetPool, round.letters.length))
    setWrongCount(0);
    setCorrectCount(0);
    inputRef.current?.focus();
  }


  function restart() {
    setRound(createRound(difficulty.alphabetPool, round.letters.length));
    inputRef.current?.focus();
    setWrongCount(0);
    setCorrectCount(0);
  }

  function dropLetter(){
    //letterFallSpaceRef.current?.resetFallingLetters();
  }

  return (
    <main className="typing-practice">
      <header className="practice-header">
      <div className="difficulty-controls" role="group" aria-label="Difficulty">
        <button type="button" onClick={dropLetter}>Remove falling letter</button>
        <button type="button" onClick={() => updateDifficuly(easy)}>
          Easy
        </button>{" "}
        <button type="button" onClick={() => updateDifficuly(medium)}>
          Medium
        </button>{" "}
        <button type="button" onClick={() => updateDifficuly(hard)}>
          Hard
        </button>{" "}
        <button type="button" onClick={() => updateDifficuly(extreme)}>
          Extreme
        </button>
      </div>
      <h1>Typing practice {difficulty.difficultyLevel}</h1>
      </header>
      <section className="practice-area" aria-label="Typing practice">

      <LetterFallSpace ref={letterFallSpaceRef} letterArray={round.letters} />
      
      <div className="letter-queue" ref={lettersRef}>
        {round.letters.map((letter, index) => {
          return (
            <span
              key={index}
              aria-label={`${letter}`}
              className={index === 0 ? "practice-letter target-letter" : "practice-letter"}
            >
              {letter}
            </span>
          );
        })}
      </div>
        <input
          className="practice-input"
          ref={inputRef}
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onKeyDown={(event) => {
            if (event.repeat && event.key.length === 1 && !event.nativeEvent.isComposing) {
              event.preventDefault();
            }
          }}
          onChange={(event) => {
            if (!composingRef.current) consumeInput(event.currentTarget);
          }}
          onCompositionStart={() => { composingRef.current = true; }}
          onCompositionEnd={(event) => {
            composingRef.current = false;
            consumeInput(event.currentTarget);
          }}
          aria-label="Typing practice input"
          aria-describedby="typing-instructions typing-target"
          autoFocus
        />
        <p id="typing-instructions" className="visually-hidden">
          Type the underlined letter. Letters and numbers count as attempts.
          Use Tab to leave the typing area.
        </p>
        <p id="typing-target" className="visually-hidden">
          Current letter: {round.letters[0]}
        </p>
      </section>
      <footer className="practice-footer">
      <p id="typing-result" role="status">
        {correctCount} correct / {wrongCount} wrong / {attemptedCount}{" "}
        attempted
      </p>
      <button type="button" onClick={restart}>
        New letters
      </button>
      </footer>
    </main>
  );
}
