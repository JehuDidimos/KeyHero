import { useEffect, useMemo, useRef, useState } from "react";
import type { Difficulty } from "../Interfaces/Interfaces";
import songUrl from "../assets/blue.ogg";
import beatmap from "../beatmaps/blue.json";
import DifficultyControls from "./DifficultyControls";
import { defaultDifficulty } from "./difficulties";
import LetterFallSpace from "./LetterFallSpace";
import { createMusicRound, expireMusicNotes, judgeMusicKey, releaseMusicKey } from "./musicRound";
import { rainPacing, type ScheduledBeat } from "./rainPacing";
import { useSongPlayback } from "./useSongPlayback";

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
  const pacing = rainPacing[difficulty.difficultyLevel];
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

  useEffect(() => {
    if (status !== "running" && status !== "ended") return;
    let frame = 0;
    function tick() {
      const current = roundRef.current;
      const next = expireMusicNotes(current, getTime());
      if (next !== current) { roundRef.current = next; setRound(next); }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [status, getTime]);

  useEffect(() => {
    // Pausing freezes an active hold, but requires its key to be pressed again before resume.
    if (status === "paused") pressedKeys.current.clear();
    function keyUp(event: KeyboardEvent) {
      const key = pressedKeys.current.get(event.code || event.key);
      pressedKeys.current.delete(event.code || event.key);
      if (!key || status !== "running") return;
      const before = roundRef.current;
      const next = releaseMusicKey(before, key, getTime());
      if (next !== before) {
        roundRef.current = next; setRound(next);
        if (next.wrong > before.wrong) setFeedback({ id: next.correct + next.wrong, correct: false });
      }
    }
    window.addEventListener("keyup", keyUp);
    return () => window.removeEventListener("keyup", keyUp);
  }, [status, getTime]);

  function restart() {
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
      void play(); inputRef.current?.focus();
    }
  }

  // Active holds keep their target slot until endTime; retain recent landing effects.
  const renderStart = Math.max(0, round.nextIndex - 4);
  const renderEnd = Math.min(round.notes.length, round.nextIndex + 16);
  const upcoming = round.notes.slice(round.nextIndex, renderEnd);
  const attempts = round.correct + round.wrong + round.missed;
  const accuracy = attempts ? Math.round(round.correct / attempts * 100) : 100;
  const countdown = Math.ceil(Math.max(0, -time));
  const playbackLabel = status === "loading" ? "Loading song…" : status === "starting" ? "Starting…" : status === "ended" ? "Song complete" : status === "running" ? "Pause" : status === "paused" ? "Resume" : "Start song";

  return <>
    <div className="music-player">
      <div className="song-details"><strong>{beatmap.title} {beatmap.subtitle}</strong><span>{beatmap.artist} · {beatmap.bpm} BPM · {round.notes.length} letters</span></div>
      <div className="music-actions">
        <span className="song-position">{formatTime(time)} / {formatTime(beatmap.durationSeconds)}</span>
        {status === "error" ? <button type="button" onClick={retry}>Retry loading</button> :
          <button type="button" onClick={togglePlayback} disabled={["loading", "starting", "ended"].includes(status)}>{playbackLabel}</button>}
        <button type="button" onClick={restart} disabled={["loading", "starting", "error"].includes(status)}>Restart song</button>
      </div>
    </div>
    {error && <p className="music-error" role="alert">{error}</p>}
    <section className="practice-area music-area" aria-label="Music typing practice">
      <div className="watermark"><span>TYPE ON THE BEAT</span><span>{round.nextIndex} / {round.notes.length}</span></div>
      {feedback && <span key={feedback.id} className={`attempt-feedback ${feedback.correct ? "is-correct" : "is-wrong"}`} aria-hidden="true" />}
      <LetterFallSpace
        letterArray={round.notes.slice(renderStart, renderEnd).map((note) => note.letter)}
        firstLetterId={renderStart}
        slotOffset={renderStart - round.nextIndex}
        difficulty={difficulty.difficultyLevel}
        timeline={timeline}
      />
      <div className="letter-queue">
        {upcoming.length ? upcoming.map((note, index) => <span key={note.id}
          className={`practice-letter ${index === 0 ? "target-letter" : ""} music-note-${round.results[note.id]}`}>{note.letter}</span>) :
          <span className="practice-letter" aria-hidden="true">·</span>}
      </div>
      <input className="practice-input" ref={inputRef} type="text" aria-label="Music typing input"
        aria-describedby="music-instructions" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
        onKeyDown={(event) => {
          const key = event.key.toLowerCase();
          if (event.ctrlKey || event.altKey || event.metaKey || event.nativeEvent.isComposing || !/^[a-z0-9]$/.test(key)) return;
          event.preventDefault();
          if (event.repeat || pressedKeys.current.has(event.code || event.key)) return;
          pressedKeys.current.set(event.code || event.key, key);
          const position = getTime();
          if (status !== "running" || position < 0) return;
          const before = roundRef.current;
          const next = judgeMusicKey(before, key, position);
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
      <div className="music-status" role="status">
        {status === "running" && time < 0 ? <><strong>{countdown}</strong><span>get ready</span></> :
          status === "paused" ? <><strong>Paused</strong><span>{resumeHint || "resume when you’re ready"}</span></> :
          status === "ended" ? <><strong>Song complete</strong><span>restart for a fresh set of letters</span></> :
          status === "ready" ? <><strong>Find the beat</strong><span>start the song to begin</span></> : null}
      </div>
    </section>
    <p className="music-instructions" id="music-instructions">Tap letters without tails. For a tail, hold the key until the tail finishes. Timing window: ±160 ms. Missed letters advance automatically.</p>
    <footer className="practice-footer">
      <div className="stats" role="status" aria-label="Music results">
        <div><strong>{round.correct}</strong><span>correct</span></div>
        <div><strong>{round.wrong}</strong><span>wrong</span></div>
        <div><strong>{round.missed}</strong><span>missed</span></div>
        <div><strong>{accuracy}<small>%</small></strong><span>accuracy</span></div>
      </div>
    </footer>
    <div className="bottom-note"><span>listen. breathe. find your rhythm.</span><span>changing difficulty starts a new song round</span></div>
  </>;
}
