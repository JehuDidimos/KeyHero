# Practice kick metronome

Practice includes an optional metronome button and volume slider. The metronome is
enabled by default, and audio starts only after the user's click. Default volume is 40%; the
control changes only the metronome's gain, never system volume.

`useMetronome` reads `PracticeClock.getTime()` to schedule each beat. A 25 ms
look-ahead timer schedules Web Audio buffer sources up to 120 ms ahead; the audio
clock, rather than timer callbacks, determines when sound starts. Enabling midway
through a round joins the next beat without resetting letters or scores.

The controller supplies a stable `BeatTiming` interface with `beatAtTime` and
`timeAtBeat`. Practice adds 2 BPM every 10 seconds of active time up to 180 BPM;
the shared timeline incorporates each increase without restarting beat phase.
Changing the displayed BPM does not recreate the audio scheduler, cancel voices,
or reload the kick. The count-in uses negative positions at the starting BPM.

Each sound plays the supplied one-second stereo WAV in
`src/assets/metronome-kick.wav`. The bundled sample is loaded and decoded once per
audio context, then reused for each beat. Beats 4, 8, 12, etc. are accented with
a stronger gain; pitch, duration, and the original sample remain unchanged.
The existing error control allows retrying if loading or decoding fails.

Restarting/changing difficulty cancels scheduled sounds and rejoins the reset
practice clock. Hiding the tab cancels scheduled kicks and suspends audio; showing
it resumes on the paused practice timeline. Turning the toggle off cancels active
and scheduled voices; leaving Practice closes the audio context. Delayed timers
skip elapsed beats instead of producing a catch-up burst.

Whole-beat practice travel and spawn settings, plus grid-aligned replenishment,
make letter arrivals coincide with kicks. Music mode does not use this metronome.
Timing windows, miss deadlines, points and song playback rate are unchanged.
