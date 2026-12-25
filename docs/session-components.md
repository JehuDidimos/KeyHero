# Session components

`TypingPractice` owns page layout and mode selection. `GameHeader` and
`ModeControls` render the shared header and accessible mode buttons. Switching
modes still unmounts the previous session.

`PracticeSession` renders interval practice. `usePracticeSession` owns its round,
refs, responsive queue sizing, deadline callbacks, input/composition handling,
timing feedback, and restart/difficulty resets. Pure rules remain in
`game/practiceRound.ts`, `game/practiceSchedule.ts`, and `game/timing.ts`.
`game/practiceTempo.ts` owns progression and beat/time conversions, while
`game/practiceMotion.ts` samples visual travel. The controller supplies one
per-round tempo timeline to scheduling, animation, and metronome playback.
`usePracticeSession` derives game-over state from zero lives and stops activity;
startup and countdown remain in `useSessionStart`. `SessionStartOverlay` has a
specific Game Over view with an accessible announcement and a focused Play again
button. Its replay callback reuses the controller's reset and countdown actions.
`usePracticeClock` owns visible practice time; animation only samples deadlines.
Music round state, expiry, pressed keys, hold recovery, feedback, and named actions
live in `useMusicSession`. `useSongPlayback` owns transport; `MusicPractice`
composes UI and computes layout. An explicit controls ref governs focus handling.

Both modes use:

- `SessionStats`: correct, wrong, missed and shared accuracy calculation. Misses
  count toward accuracy; attempted keystrokes remain correct plus wrong.
- `LetterQueue`: stable letter IDs, target highlighting, optional result classes,
  accessible practice labels, and the empty music placeholder. Its ref is attached
  directly to `.letter-queue` for practice sizing.
- `TypingInput`: shared browser/accessibility settings and input ref. Each mode
  supplies its own handlers, preserving practice composition support and music
  keydown/keyup hold behavior.
- `PracticeArea`: section, watermark and feedback flash. It renders children
  directly so `.letter-fall-space` and `.letter-queue` remain siblings under the
  section used by animation geometry measurements. An explicit row ref supplies
  the landing target without CSS queries.

Each extracted UI component imports its own stylesheet. Page-level layout,
toolbar/footer layout remain in `TypingPractice.css`. Global tokens, button
defaults, and accessibility utilities live in `src/styles/index.css`.
Music-specific presentation lives in `MusicPractice.css`.

Component stylesheets are collected in `src/components/styles`. Plain TypeScript
rules live in `src/game`, controllers in `src/hooks`, metronome utilities in
`src/audio`, and beatmaps and chart types in `src/charts`.
TSX components stay in `src/components`; root TSX entry files stay in `src`.
The project-root `vite.config.ts` remains the Vite build configuration.

Run `npm test`, `npm run build` and `npm run lint` in `Frontend/key-hero`.
Shared-component rendering checks protect the animation's DOM contract, input
attributes, queue states and stats. Existing rule tests cover timing, misses,
queue progression, holds and resets. Mounted tests exercise controllers, focus,
countdown transitions, resize, and unmount cleanup with mocked browser/audio APIs.
Real audio output and rendering still benefit from an in-browser check.
