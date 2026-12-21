# Practice kick metronome

Practice includes an optional metronome button and volume slider. Audio is off
initially, and starts only after the user's click. Default volume is 20%; the
control changes only the metronome's gain, never system volume.

`useMetronome` reads `PracticeClock.getTime()` to schedule each beat. A 25 ms
look-ahead timer schedules Web Audio oscillators up to 120 ms ahead; the audio
clock, rather than timer callbacks, determines when sound starts. Enabling midway
through a round joins the next beat without resetting letters or scores.

Each sound is a synthesized kick: a sine oscillator sweeps rapidly down to bass
frequencies with a short attack and decay. Beats 4, 8, 12, etc. are accented with
a stronger envelope and slightly higher pitch. No samples/downloads are needed.

Restarting/changing difficulty cancels scheduled sounds and rejoins the reset
practice clock. Hiding the tab cancels scheduled kicks and suspends audio; showing
it resumes on the paused practice timeline. Turning the toggle off cancels active
and scheduled voices; leaving Practice closes the audio context. Delayed timers
skip elapsed beats instead of producing a catch-up burst.

Whole-beat practice travel and spawn settings, plus grid-aligned replenishment,
make letter arrivals coincide with kicks. Music mode does not use this metronome.
Timing windows, miss deadlines, points and song playback rate are unchanged.
