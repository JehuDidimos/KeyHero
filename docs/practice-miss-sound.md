# Practice miss audio

`src/hooks/usePracticeMissSound.ts` observes `round.wrong + round.missed` and the
existing `animationRound` reset key. It does not judge input or change gameplay.
Each increase schedules one cue per newly resolved miss, including wrong letters,
unanswered expiry, and the final Game Over miss. Correct early/late hits and
ignored input do not increment this count. A mixed batch still plays its misses
when its final displayed timing grade belongs to a correct character.

`PracticeSession` calls `prepare()` from Start and Play again. The hook creates
and resumes its own AudioContext from that user gesture, loads the bundled
`src/assets/miss-letter.mp3`, and caches its decoded buffer. Metronome controls
and volume apply only to the metronome; miss playback remains independent.
No system-volume settings are changed.

A `nextPlaybackTime` cursor schedules each source after the previous sample's
duration, avoiding overlapping cues without another timer or queue class.
Observed counts are recorded before playback, preventing duplicate cues on
rerender. Pending misses can wait for decoding, but are scoped to the round.
Loading and playback errors are caught so gameplay continues; a later prepare
can retry loading.

Game Over leaves committed miss cues running so the final result remains audible.
Restart, difficulty changes, and replay cancel old sources, clear pending cues,
and reset the scheduling cursor. A late load cannot restore old-round cues.
Unmount cancels sources and closes the owned context. Natural source completion
disconnects and releases each voice. Music mode is unchanged.

`test/practiceMissSound.test.mjs` tests resource lifetime, scheduling, count
deduplication, delayed decoding, and failures under React StrictMode.
`test/sessions.test.mjs` covers actual practice results, the metronome-off case,
mixed and fatal batches, and the production Game Over/replay interface.
