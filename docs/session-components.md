# Session components

`TypingPractice` owns page layout and mode selection. `GameHeader` and
`ModeControls` render the shared header and accessible mode buttons. Switching
modes still unmounts the previous session.

`PracticeSession` renders interval practice. `usePracticeSession` owns its round,
refs, responsive queue sizing, deadline callbacks, input/composition handling,
timing feedback, and restart/difficulty resets. Pure rules remain in
`practiceRound.ts` and `timing.ts`. Music keeps its own controller and audio/hold
handling in `MusicPractice` and `useSongPlayback`.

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
  section used by animation geometry queries.

Each extracted UI component imports its own stylesheet. Page-level layout,
toolbar/footer layout, global button defaults and accessibility utilities remain
in `TypingPractice.css`. Music-specific presentation lives in `MusicPractice.css`.

Source stylesheets are collected in `src/components/styles`. Plain TypeScript
source files (types, rules and hooks) are collected in `src/components/interfaces`.
TSX components stay in `src/components`; root TSX entry files stay in `src`.
The project-root `vite.config.ts` remains the Vite build configuration.

Run `npm test`, `npm run build` and `npm run lint` in `Frontend/key-hero`.
Shared-component rendering checks protect the animation's DOM contract, input
attributes, queue states and stats. Existing rule tests cover timing, misses,
queue progression, holds and resets. Interactive focus and playback still need
an in-browser check when browser access is available.
