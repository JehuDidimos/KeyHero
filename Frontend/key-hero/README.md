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

## Session behavior

Both modes begin at Ready. Practice counts four beats at the difficulty's BPM,
then begins its clock at Go and focuses the input. An enabled metronome accents
the fourth count-in beat. Music uses the song's existing preroll.
Restart, difficulty changes, and mode switches return to Ready. Hiding the tab
or switching windows during the practice countdown cancels it.

Lives are displayed only in practice. Correct early/late hits score -5;
good, great, and perfect hits score 20, 35, and 50. Wrong letters and misses
cost 15 points. Practice expires unanswered targets 0.4 seconds after arrival.
