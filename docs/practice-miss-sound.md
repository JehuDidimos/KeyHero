# Practice feedback audio

`src/hooks/usePracticeMissSound.ts` observes `round.wrong + round.missed` and the
existing `animationRound` reset key. It does not judge input or change gameplay.
Each increase schedules one cue per newly resolved miss, including wrong letters,
unanswered expiry, and the final Game Over miss. Correct early/late hits and
ignored input do not increment this count. A mixed batch still plays its misses
when its final displayed timing grade belongs to a correct character.

`PracticeSession` calls both cue wrappers' `prepare()` from Start and Play again.
The shared `usePracticeCueSound` hook creates
and resumes its own AudioContext from that user gesture, loads the bundled
`src/assets/miss-letter.mp3`, and caches its decoded buffer. Metronome controls
and volume apply only to the metronome; miss playback remains independent.
No system-volume settings are changed.

`usePracticeMissSound` supplies the miss sample, gain 0.1, and sequential playback.
`usePracticePerfectSound` supplies `arcade-jingle-C.mp3`, gain 0.1, and immediate
restart playback. These settings stay fixed for each mounted wrapper. The shared
hook caches one gain node per context and connects every source through it.

Perfect playback observes `round.perfectHits`, incremented only for correct
perfect results actually processed by `resolvePractice`. It survives mixed-batch
feedback changes, ignores input after Game Over, and resets with the round.
A new perfect stops the previous jingle and starts immediately. Multiple perfects
in one batch (or while decoding) trigger one jingle, preventing an audio backlog.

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

`test/practiceCueSound.test.mjs` tests resource lifetime, both playback policies, count
deduplication, delayed decoding, and failures under React StrictMode.
`test/sessions.test.mjs` covers actual practice results, the metronome-off case,
mixed and fatal batches, and the production Game Over/replay interface.
