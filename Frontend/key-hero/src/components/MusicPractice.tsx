import { useState } from "react";
import type { Difficulty } from "../game/difficulty";
import songUrl from "../assets/blue.ogg";
import beatmap from "../charts/blue.json";
import DifficultyControls from "./DifficultyControls";
import { defaultDifficulty } from "../game/difficulty";
import LetterFallSpace from "./LetterFallSpace";
import type { ScheduledBeat } from "../charts/types";
import { useMusicSession } from "../hooks/useMusicSession";
import TimingComponent from "./TimingComponent";
import LetterQueue from "./LetterQueue";
import PracticeArea from "./PracticeArea";
import SessionStats from "./SessionStats";
import TypingInput from "./TypingInput";
import SessionStartOverlay from "./SessionStartOverlay";
import "./styles/MusicPractice.css";

const songBeats: readonly ScheduledBeat[] = beatmap.beats;

function formatTime(seconds: number) {
  const whole = Math.floor(Math.max(0, seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export default function MusicPractice() {
  const [difficulty, setDifficulty] = useState(defaultDifficulty);
  return (
    <>
      <div className="practice-toolbar">
        <span className="mode-label">♫ music · {beatmap.title}</span>
        <DifficultyControls
          difficulty={difficulty}
          onDifficultyChange={setDifficulty}
        />
      </div>
      <MusicSession key={difficulty.difficultyLevel} difficulty={difficulty} />
    </>
  );
}

function MusicSession({ difficulty }: { difficulty: Difficulty }) {
  const {
    round,
    timingFeedback,
    feedback,
    resumeHint,
    status,
    time,
    error,
    retry,
    inputRef,
    controlsRef,
    targetRowRef,
    timeline,
    musicPlaying,
    start,
    pause,
    resume,
    restart,
    keyDown,
    blur,
    clearInput,
  } = useMusicSession({
    difficulty,
    beats: songBeats,
    songUrl,
    bpm: beatmap.bpm,
    durationSeconds: beatmap.durationSeconds,
    prerollSeconds: beatmap.recommendedPrerollSeconds,
  });
  // Active holds keep their target slot until endTime; retain recent landing effects.
  const renderStart = Math.max(0, round.nextIndex - 4);
  const renderEnd = Math.min(round.notes.length, round.nextIndex + 16);
  const upcoming = round.notes.slice(round.nextIndex, renderEnd);
  const countingIn = status === "running" && time < 0;
  const showStart = ["loading", "ready", "starting", "error"].includes(status);
  const countdown = countingIn
    ? Math.ceil(-time)
    : musicPlaying && time < 0.25
      ? 0
      : null;

  return (
    <>
      <div className="music-player">
        <div className="song-details">
          <strong>
            {beatmap.title} {beatmap.subtitle}
          </strong>
          <span>
            {beatmap.artist} · {beatmap.bpm} BPM · {round.notes.length} letters
          </span>
        </div>
        <div className="music-actions" ref={controlsRef}>
          <span className="song-position">
            {formatTime(time)} / {formatTime(beatmap.durationSeconds)}
          </span>
          {status === "error" && (
            <button type="button" onClick={retry}>
              Retry loading
            </button>
          )}
          {(musicPlaying || status === "paused") && (
            <button
              type="button"
              onClick={status === "paused" ? resume : pause}
            >
              {status === "paused" ? "Resume" : "Pause"}
            </button>
          )}
          <button
            type="button"
            onClick={restart}
            disabled={["loading", "starting", "error"].includes(status)}
          >
            Restart song
          </button>
        </div>
      </div>
      {error && (
        <p className="music-error" role="alert">
          {error}
        </p>
      )}
      <TimingComponent feedback={timingFeedback} />
      <PracticeArea
        label="Music typing practice"
        className="music-area"
        watermarkHidden={false}
        watermark={{
          left: "TYPE ON THE BEAT",
          right: `${round.nextIndex} / ${round.notes.length}`,
        }}
        feedback={feedback}
      >
        <LetterFallSpace
          letterArray={round.notes
            .slice(renderStart, renderEnd)
            .map((note) => note.letter)}
          firstLetterId={renderStart}
          slotOffset={renderStart - round.nextIndex}
          difficulty={difficulty.difficultyLevel}
          bpm={beatmap.bpm}
          timeline={timeline}
          targetRowRef={targetRowRef}
        />
        <LetterQueue
          ref={targetRowRef}
          items={upcoming.map((note) => ({
            id: note.id,
            letter: note.letter,
            result: round.results[note.id],
          }))}
        />
        <TypingInput
          ref={inputRef}
          label="Music typing input"
          describedBy="music-instructions"
          disabled={!musicPlaying && status !== "paused"}
          onKeyDown={keyDown}
          onChange={clearInput}
          onBlur={blur}
        />
        <SessionStartOverlay
          phase={showStart ? "ready" : countingIn ? "countdown" : "playing"}
          countdown={countdown}
          onStart={start}
          loading={status === "loading" || status === "starting"}
          disabled={status === "error"}
        />
        <div className="music-status" role="status">
          {status === "paused" ? (
            <>
              <strong>Paused</strong>
              <span>{resumeHint || "resume when you’re ready"}</span>
            </>
          ) : status === "ended" ? (
            <>
              <strong>Song complete</strong>
              <span>restart for a fresh set of letters</span>
            </>
          ) : null}
        </div>
      </PracticeArea>
      <p className="music-instructions" id="music-instructions">
        Tap letters without tails. For a tail, hold the key until the tail
        finishes. Timing window: ±160 ms. Missed letters advance automatically.
      </p>
      <footer className="practice-footer">
        <SessionStats
          label="Music results"
          correct={round.correct}
          wrong={round.wrong}
          missed={round.missed}
          points={round.points}
        />
      </footer>
      <div className="bottom-note">
        <span>listen. breathe. find your rhythm.</span>
        <span>changing difficulty starts a new song round</span>
      </div>
    </>
  );
}
