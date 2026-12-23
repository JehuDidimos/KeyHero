import { useEffect, useMemo, useRef, useState } from "react";
import type { Difficulty } from "./interfaces/Interfaces";
import songUrl from "../assets/blue.ogg";
import beatmap from "../beatmaps/blue.json";
import DifficultyControls from "./DifficultyControls";
import { defaultDifficulty } from "./interfaces/difficulties";
import LetterFallSpace from "./LetterFallSpace";
import { createMusicRound, expireMusicNotes, judgeMusicKey, releaseMusicKey } from "./interfaces/musicRound";
import { rainPacing, resolvePacing, type ScheduledBeat } from "./interfaces/rainPacing";
import { useSongPlayback } from "./interfaces/useSongPlayback";
import TimingComponent from "./TimingComponent";
import LetterQueue from "./LetterQueue";
import PracticeArea from "./PracticeArea";
import SessionStats from "./SessionStats";
import TypingInput from "./TypingInput";
import SessionStartOverlay from "./SessionStartOverlay";
import "./styles/MusicPractice.css";
import { judgeTiming, type TimingFeedback } from "./interfaces/timing";

const songBeats: readonly ScheduledBeat[] = beatmap.beats;

function formatTime(seconds: number) {
  const whole = Math.floor(Math.max(0, seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export default function MusicPractice() {
  const [difficulty, setDifficulty] = useState(defaultDifficulty);
  return <>
    <div className="practice-toolbar">
      <span className="mode-label">♫ music · {beatmap.title}</span>
      <DifficultyControls difficulty={difficulty} onDifficultyChange={setDifficulty} />
    </div>
    <MusicSession key={difficulty.difficultyLevel} difficulty={difficulty} />
  </>;
}

function MusicSession({ difficulty }: { difficulty: Difficulty }) {
  const [timingFeedback, setTimingFeedback] = useState<TimingFeedback | null>(null);
  const pacing = useMemo(() => resolvePacing(rainPacing[difficulty.difficultyLevel], beatmap.bpm), [difficulty.difficultyLevel]);
  const [round, setRound] = useState(() => createMusicRound(songBeats, difficulty.alphabetPool));
  const roundRef = useRef(round);
  const inputRef = useRef<HTMLInputElement>(null);
  const pressedKeys = useRef(new Map<string, string>());
  const [resumeHint, setResumeHint] = useState("");
  const finishTime = Math.max(beatmap.durationSeconds, ...songBeats.map((note) =>
    (note.endTime ?? note.hitTime) + Math.max(0.16, pacing.landingGlowDuration)));
  const { status, time, error, getTime, play, pause, reset, retry } = useSongPlayback(
    songUrl, beatmap.recommendedPrerollSeconds, finishTime,
  );
  const timeline = useMemo(() => ({ beats: songBeats, getTime,
    isHolding: (id: number) => roundRef.current.results[id] === "holding" &&
      Array.from(pressedKeys.current.values()).includes(roundRef.current.notes[id].letter),
  }), [getTime]);
  const [feedback, setFeedback] = useState<{ id: number; correct: boolean } | null>(null);
  const musicPlaying = status === "running" && time >= 0;
  useEffect(() => {
    if (musicPlaying) inputRef.current?.focus();
  }, [musicPlaying]);

  useEffect(() => {
    if (status !== "running" && status !== "ended") return;
    let frame = 0;
    function tick() {
      const current = roundRef.current;
      const next = expireMusicNotes(current, getTime());
      if (next !== current) {
        roundRef.current = next; setRound(next);
        if (next.missed > current.missed) setTimingFeedback((previous) => ({ judgment: "miss", sequence: (previous?.sequence ?? 0) + 1 }));
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [status, getTime]);

  useEffect(() => {
    // Pausing freezes an active hold, but requires its key to be pressed again before resume.
    if (status === "paused" || status === "ready") pressedKeys.current.clear();
    function keyUp(event: KeyboardEvent) {
      const key = pressedKeys.current.get(event.code || event.key);
      pressedKeys.current.delete(event.code || event.key);
      if (!key || status !== "running") return;
      const before = roundRef.current;
      const next = releaseMusicKey(before, key, getTime());
      if (next !== before) {
        roundRef.current = next; setRound(next);
        if (next.missed > before.missed) setTimingFeedback((previous) => ({ judgment: "miss", sequence: (previous?.sequence ?? 0) + 1 }));
        if (next.wrong > before.wrong) setFeedback({ id: next.correct + next.wrong, correct: false });
      }
    }
    window.addEventListener("keyup", keyUp);
    return () => window.removeEventListener("keyup", keyUp);
  }, [status, getTime]);

  function restart() {
    setTimingFeedback(null);
    reset();
    pressedKeys.current.clear();
    setResumeHint("");
    const next = createMusicRound(songBeats, difficulty.alphabetPool);
    roundRef.current = next;
    setRound(next);
    setFeedback(null);
  }

  function togglePlayback() {
    if (status === "running") pause();
    else {
      const current = roundRef.current;
      const note = current.notes[current.nextIndex];
      if (current.results[current.nextIndex] === "holding" && !Array.from(pressedKeys.current.values()).includes(note.letter)) {
        setResumeHint(`Hold ${note.letter.toUpperCase()}, then press Resume.`);
        inputRef.current?.focus();
        return;
      }
      setResumeHint("");
      void play();
    }
  }

  // Active holds keep their target slot until endTime; retain recent landing effects.
  const renderStart = Math.max(0, round.nextIndex - 4);
  const renderEnd = Math.min(round.notes.length, round.nextIndex + 16);
  const upcoming = round.notes.slice(round.nextIndex, renderEnd);
  const countingIn = status === "running" && time < 0;
  const showStart = ["loading", "ready", "starting", "error"].includes(status);
  const countdown = countingIn ? Math.ceil(-time) : musicPlaying && time < 0.25 ? 0 : null;

  return <>
    <div className="music-player">
      <div className="song-details"><strong>{beatmap.title} {beatmap.subtitle}</strong><span>{beatmap.artist} · {beatmap.bpm} BPM · {round.notes.length} letters</span></div>
      <div className="music-actions">
        <span className="song-position">{formatTime(time)} / {formatTime(beatmap.durationSeconds)}</span>
        {status === "error" && <button type="button" onClick={retry}>Retry loading</button>}
        {(musicPlaying || status === "paused") &&
          <button type="button" onClick={togglePlayback}>{status === "paused" ? "Resume" : "Pause"}</button>}
        <button type="button" onClick={restart} disabled={["loading", "starting", "error"].includes(status)}>Restart song</button>
      </div>
    </div>
    {error && <p className="music-error" role="alert">{error}</p>}
    <TimingComponent feedback={timingFeedback} />
    <PracticeArea label="Music typing practice" className="music-area" watermarkHidden={false}
      watermark={{ left: "TYPE ON THE BEAT", right: `${round.nextIndex} / ${round.notes.length}` }} feedback={feedback}>
      <LetterFallSpace
        letterArray={round.notes.slice(renderStart, renderEnd).map((note) => note.letter)}
        firstLetterId={renderStart}
        slotOffset={renderStart - round.nextIndex}
        difficulty={difficulty.difficultyLevel}
        bpm={beatmap.bpm}
        timeline={timeline}
      />
      <LetterQueue items={upcoming.map((note) => ({ id: note.id, letter: note.letter, result: round.results[note.id] }))} />
      <TypingInput ref={inputRef} label="Music typing input" describedBy="music-instructions"
        disabled={!musicPlaying && status !== "paused"}
        onKeyDown={(event) => {
          const key = event.key.toLowerCase();
          if (event.ctrlKey || event.altKey || event.metaKey || event.nativeEvent.isComposing || !/^[a-z0-9]$/.test(key)) return;
          event.preventDefault();
          if (event.repeat || pressedKeys.current.has(event.code || event.key)) return;
          pressedKeys.current.set(event.code || event.key, key);
          const position = getTime();
          if (status !== "running" || position < 0) return;
          const before = roundRef.current;
          const prepared = expireMusicNotes(before, position);
          const note = prepared.notes[prepared.nextIndex];
          if (note && prepared.results[prepared.nextIndex] === "pending") {
            const judgment = judgeTiming(position, note.hitTime);
            setTimingFeedback((previous) => ({ judgment, sequence: (previous?.sequence ?? 0) + 1 }));
          } else if (prepared.missed > before.missed) {
            setTimingFeedback((previous) => ({ judgment: "miss", sequence: (previous?.sequence ?? 0) + 1 }));
          }
          const next = judgeMusicKey(prepared, key, position);
          roundRef.current = next; setRound(next);
          if (next.correct + next.wrong > before.correct + before.wrong) {
            setFeedback({ id: next.correct + next.wrong, correct: next.correct > before.correct });
          }
        }}
        onChange={(event) => { event.currentTarget.value = ""; }}
        onBlur={(event) => {
          // Playback buttons must receive their click before changing playback state.
          if (!(event.relatedTarget instanceof Element && event.relatedTarget.closest(".music-actions"))) pause();
        }} />
      <SessionStartOverlay phase={showStart ? "ready" : countingIn ? "countdown" : "playing"}
        countdown={countdown} onStart={() => { void play(); }}
        loading={status === "loading" || status === "starting"} disabled={status === "error"} />
      <div className="music-status" role="status">
        {status === "paused" ? <><strong>Paused</strong><span>{resumeHint || "resume when you’re ready"}</span></> :
          status === "ended" ? <><strong>Song complete</strong><span>restart for a fresh set of letters</span></> : null}
      </div>
    </PracticeArea>
    <p className="music-instructions" id="music-instructions">Tap letters without tails. For a tail, hold the key until the tail finishes. Timing window: ±160 ms. Missed letters advance automatically.</p>
    <footer className="practice-footer">
      <SessionStats label="Music results" correct={round.correct} wrong={round.wrong} missed={round.missed} points={round.points} />
    </footer>
    <div className="bottom-note"><span>listen. breathe. find your rhythm.</span><span>changing difficulty starts a new song round</span></div>
  </>;
}
