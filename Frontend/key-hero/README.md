# KeyHero

Rhythm typing practice built with React, TypeScript, and Vite.

From `Frontend/key-hero`, run `npm ci`, then `npm run dev`.
Validate changes with `npm test`, `npm run lint`, and `npm run build`.
Use `npm run format` to format and `npm run format:check` to verify formatting.

## Module ownership

- `src/components`: shared and mode-specific UI; component styles stay in `components/styles`.
- `src/game`: pure round models, scheduling, timing, scoring, and difficulty definitions. New gameplay rules belong here and can be tested without a browser.
- `src/hooks`: React controllers and browser integration. Controllers coordinate rules, clocks, and playback; renderers sample their schedules.
- `src/audio`: metronome utilities. Song transport remains in `useSongPlayback`.
- `src/charts`: beatmaps and chart data.
- `src/styles`: global defaults and accessibility utilities.

Tests live in `test/`. Rule tests use Node's built-in runner and `scripts/load-typescript.mjs` to load the actual TypeScript modules. Mounted interaction tests use a simulated browser with the same test runner.

Practice timing has explicit owners:

| Module                                                              | Responsibility                                                       |
| ------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `game/practiceTempo.ts`                                             | Progression policy and continuous beat/time conversion               |
| `game/practiceSchedule.ts`                                          | Immutable target IDs, spawn/arrival beats, and expiry identification |
| `game/practiceMotion.ts`                                            | Pure visual sampling from scheduled targets                          |
| `hooks/usePracticeClock.ts`                                         | Active elapsed practice time                                         |
| `hooks/usePracticeSession.ts`                                       | Round coordination, current BPM, and resets                          |
| `hooks/useMetronome.ts`                                             | Sample loading, audio resources, and scheduled beat playback         |
| `hooks/usePracticeCueSound.ts`                                      | Shared cue loading, gain routing, playback, and round cleanup        |
| `hooks/usePracticeMissSound.ts`, `hooks/usePracticePerfectSound.ts` | Fixed sample, volume, and playback policy for each result            |
| `hooks/useLetterRain.ts`                                            | Layout measurements and applying sampled visual positions            |
| `components/PracticeSession.tsx`                                    | UI composition and BPM display                                       |

## Session behavior

Both modes begin at Ready. Practice counts four beats at the difficulty's BPM,
then begins its clock at Go and focuses the input. An enabled metronome accents
the fourth count-in beat. Music uses the song's existing preroll.
Restart, difficulty changes, and mode switches return to Ready. Hiding the tab
or switching windows during the practice countdown cancels it.

Practice starts at 90/100/110/120 BPM for easy/medium/hard/extreme. From Go,
tempo increases by 2 BPM every 10 seconds of active play, up to 180 BPM.
Countdown and hidden-tab time do not count. Restart and difficulty changes reset
progression. Points and accuracy do not influence tempo.

Edit starting tempos in `game/rainPacing.ts` and progression settings in
`game/practiceTempo.ts`. One per-round tempo timeline determines target deadlines,
animation progress, and metronome beats. Future tempo changes are accounted for
when a target is scheduled; resizing or displaying a new BPM never retimes it.
Music keeps its authored chart timing and playback speed.

Practice starts with six lives. Correct early/late hits cost 5 points and one
life; good, great, and perfect hits score 20, 35, and 50 with no life loss.
Wrong letters and unanswered misses cost 15 points and two lives total. Practice
expires unanswered targets 0.4 seconds after arrival. Reaching zero lives stops
the round and displays Game Over with a Play again button. The final score stays
visible. Play again restores six lives, clears results, resets tempo and targets,
and starts the normal countdown, preserving difficulty and metronome preferences.
Restart and difficulty changes return to Ready. The practice round rules own
deductions and the terminal boundary; stats display the round's remaining lives.

Wrong letters and unanswered targets play the bundled `miss-letter.mp3` cue,
including the final Game Over miss. Correct early/late hits produce no miss cue.
Miss playback works with the metronome off. Multiple misses are scheduled one
after another without overlapping; replay, restart, difficulty changes, and
mode switches cancel the previous round's cues. Audio failures do not block play.

Correct perfect hits play `arcade-jingle-C.mp3`, independently of the metronome.
Each new perfect restarts the jingle immediately; several perfects in one input
batch trigger it once. Wrong letters never trigger the jingle, even at perfect
timing. Each cue wrapper sets its own gain (currently 0.1) and shares playback
and cleanup through `usePracticeCueSound`.
