# Difficulty BPM and four-beat travel

Configure `src/components/interfaces/rainPacing.ts`. `travelBeats` is a single
shared constant set to 4. Each difficulty specifies its practice `bpm` and
`spawnEveryBeats`. Current spawn spacing preserves the user's two-beat setting:

| Difficulty | BPM | Travel beats | Spawn every beats | Travel seconds | Spawn seconds |
| --- | ---: | ---: | ---: | ---: | ---: |
| easy | 80 | 4 | 2 | 3 | 1.5 |
| medium | 100 | 4 | 2 | 2.4 | 1.2 |
| hard | 120 | 4 | 2 | 2 | 1 |
| extreme | 150 | 4 | 2 | 1.6 | 0.8 |

`resolvePacing(settings)` defaults to the difficulty's BPM and converts beats to
seconds using `60 / bpm`. Passing a second BPM argument explicitly overrides the
practice tempo for music. Invalid tempos and spawn beat counts are rejected.
The returned `RainPacing` keeps animation calculations in seconds and landing
glow duration fixed at 0.2 seconds. Resolved settings are memoized.

Practice derives BPM from its selected difficulty and passes it to the animation,
metronome scheduler and metronome controls. Changing difficulty resets the round,
deadlines and animation, and the metronome cancels queued kicks and rejoins the
new clock. The difficulty-owning session stays mounted, preserving the selected
difficulty and metronome preferences. There is no global practice BPM or BPM prop
on `PracticeSession`; edit each difficulty's configuration instead.

New practice spawns snap to the interval grid after delayed replenishment rather
than drifting. With whole-beat spawn counts and four-beat travel, letter arrivals
align with metronome beats at every configured tempo.

Music continues to use its song's base BPM (142 for BLUE), so travel takes four
song beats at every difficulty. Authored arrival and hold-end timestamps remain
unchanged, as do audio playback speed and chart conversion's tempo handling.

The 0.4-second practice exit/deadline, timing judgment windows, hold duration and
points rules remain independent of the BPM configuration. Hold tails scale with
resolved falling speed while preserving their scheduled start and end times.
