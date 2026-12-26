import DifficultyControls from "./DifficultyControls";
import LetterFallSpace from "./LetterFallSpace";
import LetterQueue from "./LetterQueue";
import PracticeArea from "./PracticeArea";
import SessionStats from "./SessionStats";
import TimingComponent from "./TimingComponent";
import TypingInput from "./TypingInput";
import { usePracticeSession } from "../hooks/usePracticeSession";
import MetronomeControls from "./MetronomeControls";
import { useMetronome } from "../hooks/useMetronome";
import { usePracticeMissSound } from "../hooks/usePracticeMissSound";
import { usePracticePerfectSound } from "../hooks/usePracticePerfectSound";
import SessionStartOverlay from "./SessionStartOverlay";

export default function PracticeSession() {
  const {
    difficulty,
    bpm,
    tempo,
    round,
    isGameOver,
    isPlaying,
    timingFeedback,
    lettersRef,
    inputRef,
    practiceClock,
    animationRound,
    timeline,
    handleDifficultyChange,
    restart,
    playAgain,
    inputHandlers,
    startFlow,
    getMetronomeTime,
  } = usePracticeSession();
  const missSound = usePracticeMissSound({
    resolvedMissCount: round.wrong + round.missed,
    roundId: animationRound,
  });
  const perfectSound = usePracticePerfectSound({
    perfectHits: round.perfectHits,
    roundId: animationRound,
  });
  const metronome = useMetronome(
    tempo,
    practiceClock,
    animationRound,
    startFlow.phase === "countdown" || isPlaying,
    getMetronomeTime,
  );
  return (
    <>
      <div className="practice-toolbar">
        <span className="mode-label">
          <span aria-hidden="true">↓</span> letter rain
        </span>
        <DifficultyControls
          difficulty={difficulty}
          onDifficultyChange={handleDifficultyChange}
        />
      </div>
      <MetronomeControls
        bpm={bpm}
        enabled={metronome.enabled}
        starting={metronome.starting}
        volume={metronome.volume}
        error={metronome.error}
        onToggle={() => {
          void metronome.toggle();
        }}
        onVolumeChange={metronome.changeVolume}
      />
      <TimingComponent feedback={timingFeedback} />
      <PracticeArea
        label="Typing practice"
        watermark={{ left: "LET IT FLOW", right: "↓" }}
        feedback={
          round.lastCorrect === null
            ? null
            : { id: round.correct + round.wrong, correct: round.lastCorrect }
        }
      >
        <LetterFallSpace
          key={animationRound}
          letterArray={round.letters}
          firstLetterId={round.firstLetterId}
          difficulty={difficulty.difficultyLevel}
          running={isPlaying}
          timeline={timeline}
          targetRowRef={lettersRef}
        />
        <LetterQueue
          ref={lettersRef}
          labelLetters
          items={round.letters.map((letter, index) => ({
            id: round.firstLetterId + index,
            letter,
          }))}
        />
        <TypingInput
          ref={inputRef}
          label="Typing practice input"
          describedBy="typing-instructions typing-target"
          disabled={!isPlaying}
          {...inputHandlers}
        />
        {isGameOver ? (
          <SessionStartOverlay
            phase="gameOver"
            onPlayAgain={() => {
              metronome.prepare();
              void missSound.prepare();
              void perfectSound.prepare();
              playAgain();
            }}
          />
        ) : (
          <SessionStartOverlay
            phase={startFlow.phase}
            countdown={startFlow.countdown}
            onStart={() => {
              metronome.prepare();
              void missSound.prepare();
              void perfectSound.prepare();
              startFlow.start();
            }}
          />
        )}
        <p id="typing-instructions" className="visually-hidden">
          Type the underlined letter. Letters and numbers count as attempts.
          Unanswered letters advance automatically 0.4 seconds after arrival.
          Use Tab to leave the typing area.
        </p>
        <p id="typing-target" className="visually-hidden">
          Current letter: {round.letters[0]}
        </p>
      </PracticeArea>
      <footer className="practice-footer">
        <SessionStats
          id="typing-result"
          correct={round.correct}
          wrong={round.wrong}
          missed={round.missed}
          points={round.points}
          announceAttempts
          lives={round.lives}
        />
        <button type="button" onClick={restart}>
          <span aria-hidden="true">↻</span> new letters
        </button>
      </footer>
      <div className="bottom-note">
        <span>stay present. keep typing.</span>
        <span>click Start to begin · tab to navigate</span>
      </div>
    </>
  );
}
