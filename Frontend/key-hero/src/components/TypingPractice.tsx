import { useEffect, useRef, useState } from "react";
import type { Difficulty } from "../Interfaces/Interfaces";
import LetterFallSpace from "./LetterFallSpace";
import DifficultyControls from "./DifficultyControls";
import { defaultDifficulty } from "./difficulties";
import "./TypingPractice.css";
import MusicPractice from "./MusicPractice";

  function createRound(difficultyPool: string, count: number, firstLetterId = 0) {
    const aplhabetSelection = Array.from(
      { length: count },
      () =>
        difficultyPool[
          Math.floor(Math.random() * difficultyPool.length)
        ],
    );

    return {
      letters: aplhabetSelection,
      firstLetterId
    };
  }

export default function TypingPractice() {
  const [mode, setMode] = useState<"practice" | "music">("practice");
  return (
    <main className="typing-practice">
      <header className="practice-header">
        <div className="brand"><span className="brand-mark" aria-hidden="true">k<span>h</span></span><div><h1>keyhero</h1><p>find your flow</p></div></div>
        <span className="header-note">a little deeper with every keystroke</span>
      </header>
      <div className="mode-controls" role="group" aria-label="Game mode">
        <button type="button" aria-pressed={mode === "practice"} onClick={() => setMode("practice")}>Practice</button>
        <button type="button" aria-pressed={mode === "music"} onClick={() => setMode("music")}>Music</button>
      </div>
      {mode === "practice" ? <PracticeSession /> : <MusicPractice />}
    </main>
  );
}

function PracticeSession() {
  const [difficulty, setDifficulty] = useState(defaultDifficulty);
  const [round, setRound] = useState(() => createRound(defaultDifficulty.alphabetPool, 1));
  const lettersRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const attemptedCount = wrongCount + correctCount;
  const accuracy = attemptedCount ? Math.round(correctCount / attemptedCount * 100) : 100;
  const [lastCorrect, setLastCorrect] = useState<boolean | null>(null);
  const composingRef = useRef(false);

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
          firstLetterId: current.firstLetterId,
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
    let finalKeyCorrect = false;
    for (const key of keys) {
      finalKeyCorrect = key === letters[0];
      if (finalKeyCorrect) correct += 1;
      letters.shift();

      letters.push(difficulty.alphabetPool[Math.floor(Math.random() * difficulty.alphabetPool.length)]);
    }
    setCorrectCount((previous) => previous + correct);
    setLastCorrect(finalKeyCorrect);
    setWrongCount((previous) => previous + keys.length - correct);
    setRound({ letters, firstLetterId: round.firstLetterId + keys.length });
  }

  function handleDifficultyChange(difficultySelection: Difficulty){
    setDifficulty(difficultySelection)
    setRound(createRound(difficultySelection.alphabetPool, round.letters.length, round.firstLetterId + round.letters.length))
    setWrongCount(0);
    setCorrectCount(0);
    setLastCorrect(null);
    inputRef.current?.focus();
  }

  function restart() {
    setRound(createRound(difficulty.alphabetPool, round.letters.length, round.firstLetterId + round.letters.length));
    inputRef.current?.focus();
    setWrongCount(0);
    setCorrectCount(0);
    setLastCorrect(null);
  }

  return (
    <>
      <div className="practice-toolbar">
      <span className="mode-label"><span aria-hidden="true">↓</span> letter rain</span>
      <DifficultyControls difficulty={difficulty} onDifficultyChange={handleDifficultyChange} />
      </div>
      <section className="practice-area" aria-label="Typing practice">
      <div className="watermark" aria-hidden="true"><span>LET IT FLOW</span><span>↓</span></div>
      {lastCorrect !== null && <span key={attemptedCount} className={`attempt-feedback ${lastCorrect ? "is-correct" : "is-wrong"}`} aria-hidden="true" />}

      <LetterFallSpace letterArray={round.letters} firstLetterId={round.firstLetterId} difficulty={difficulty.difficultyLevel} />
      
      <div className="letter-queue" ref={lettersRef}>
        {round.letters.map((letter, index) => {
          return (
            <span
              key={round.firstLetterId + index}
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
      <div className="stats" id="typing-result" role="status">
        <div><strong>{correctCount}</strong><span>correct</span></div>
        <div><strong>{wrongCount}</strong><span>wrong</span></div>
        <div><strong>{accuracy}<small>%</small></strong><span>accuracy</span></div>
        <span className="visually-hidden">{attemptedCount} attempted</span>
      </div>
      <button type="button" onClick={restart}>
        <span aria-hidden="true">↻</span> new letters
      </button>
      </footer>
      <div className="bottom-note"><span>stay present. keep typing.</span><span>type to begin · tab to navigate</span></div>
    </>
  );
}
