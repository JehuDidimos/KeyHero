# Practice tempo progression and four-beat travel

Configure `src/game/rainPacing.ts`. `travelBeats` is a single
shared constant set to 4. Each difficulty specifies its starting practice `bpm` and
`spawnEveryBeats`. Current spawn spacing preserves the user's two-beat setting:

| Difficulty | Starting BPM | Travel beats | Spawn every beats | Initial travel seconds | Initial spawn seconds |
| --- | ---: | ---: | ---: | ---: | ---: |
| easy | 90 | 4 | 2 | 2.667 | 1.333 |
| medium | 100 | 4 | 2 | 2.4 | 1.2 |
| hard | 110 | 4 | 2 | 2.182 | 1.091 |
| extreme | 120 | 4 | 2 | 2 | 1 |

`game/practiceTempo.ts` owns `practiceTempoProgression`: increase by 2 BPM every
10 seconds of active play, capped at 180 BPM. Its immutable per-round timeline
exposes `bpmAtTime`, `beatAtTime`, and `timeAtBeat`. Each tempo segment starts at
the accumulated beat position of the previous segment, preserving beat phase.
Negative positions represent the count-in at the starting BPM. Go is time zero;
countdown and hidden-tab time do not contribute to progression. Points and
accuracy are independent of tempo.

`usePracticeSession` coordinates the timeline with `usePracticeClock`. The
existing frame loop samples current BPM and updates the display state only when
its value changes. The metronome receives the stable `BeatTiming` interface,
not changing BPM values, so increases do not restart its timer or cursor.
Changing difficulty resets the round,
deadlines and animation, and the metronome cancels queued kicks and rejoins the
new clock. The difficulty-owning session stays mounted, preserving the selected
difficulty and metronome preferences. There is no global practice BPM or BPM prop
on `PracticeSession`; edit each difficulty's configuration instead.

`practiceSchedule.ts` tracks `nextSpawnBeat`. New targets snap to the two-beat
spawn grid and arrive four beats later. Targets store `spawnBeat`, `hitBeat`, and
an absolute `hitTimeSeconds` calculated from the timeline. Future increases are
already included in that deadline, including when the viewport queues targets
far ahead. Replenishment and resize retain existing target objects and deadlines.

`practiceMotion.ts` samples visual progress in beats. `useLetterRain` applies
that sample to measured geometry without assigning deadlines. Music retains the
existing seconds-based `sampleFall` and `resolvePacing` behavior. Landing glow
duration remains 0.2 seconds.

Music continues to use its song's base BPM (142 for BLUE), so travel takes four
song beats at every difficulty. Authored arrival and hold-end timestamps remain
unchanged, as do audio playback speed and chart conversion's tempo handling.

The 0.4-second practice exit/deadline, timing judgment windows, hold duration and
points rules remain independent of the BPM configuration. Hold tails scale with
resolved falling speed while preserving their scheduled start and end times.

Pure tempo, scheduling, and metronome tests cover transition boundaries, phase,
the cap, target/beat alignment, and delayed scheduling. Mounted tests cover Go,
hidden time, display changes, reset behavior, resize, and keeping audio resources
alive across tempo increases. All tests remain under `Frontend/key-hero/test`.
