# Beatmap-driven letter animation

`LetterFallSpace` accepts an optional `LetterTimeline` from `rainPacing.ts`.
All times are seconds. Each beat ID must match the corresponding rendered letter
ID (`firstLetterId + index`). Letters remain randomly selected by the round
generator; the beatmap supplies arrival times, not characters.

```tsx
const timeline: LetterTimeline = {
  beats: [
    { id: 0, hitTime: 3 },
    { id: 1, hitTime: 3.5, endTime: 5 },
    { id: 2, hitTime: 6 },
  ],
  getTime: () => audio.currentTime,
};

<LetterFallSpace
  letterArray={["a", "s", "d"]}
  firstLetterId={0}
  difficulty="medium"
  timeline={timeline}
/>
```

Keep the timeline object stable between unrelated renders (for example, with
`useMemo`). Replace it when the schedule changes. Return a finite playback
position from `getTime`; an audio/visual calibration offset can be applied there.
The playback controller owns pausing, seeking and restarting the song.

## Animation behavior

- Spawn time is `hitTime - travelDuration`. Before that time the letter is hidden.
- Fall progress is sampled directly from the playback position on each frame.
  At `hitTime`, the falling glyph's center aligns vertically with the target row.
- Resizing changes the travel distance, not the scheduled arrival time.
- Taps have no tail. Holds specify an optional absolute `endTime` and keep their
  glyph at the target until then. Tail length is remaining hold duration times
  travel speed (`travelDistance / travelDuration`); it reaches zero at `endTime`.
- `LetterTimeline.isHolding(id)` supplies live keyboard state for the hold glow.
  A short cosmetic landing glow fades after the tap/hold endpoint, independently
  of hold duration. Once that glow finishes the falling glyph is hidden.
- Seeking backward restores earlier fall, tail and glow states. A paused playback
  clock freezes all three. After a hidden tab returns, the animation reads the
  latest playback position instead of continuing an independent clock.
- Missing beat IDs stay hidden. Removing one letter does not retime other beats.

`rainPacing` controls travel duration, practice spawn interval and cosmetic landing
glow duration. The beatmap alone determines whether a note has a tail and when
that tail ends; there is no fixed decorative tail length or burn duration.
To show a complete fall for early beats, playback needs a count-in or beats whose
hit times are at least the travel duration. Otherwise they start partway down.

## Existing practice mode

Without `timeline`, the hook creates a silent, regularly spaced schedule using
the difficulty's spawn interval. Existing letters retain their arrival times as
the typing queue advances. Newly appended letters are scheduled after the existing
ones; replacing the entire round resets this practice clock. Hidden tabs pause it.

`TypingPractice` offers Practice and Music modes. Practice keeps its input-driven
queue and silent schedule. Music uses `MusicPractice`, the BLUE (Short ver.) map, and
`useSongPlayback` to supply an authoritative Web Audio clock. It retains recently
expired falling letters until their landing effects finish. `slotOffset` positions
these letters to the left of the current target without changing their timestamps.

## Music playback and judgments

- Start song schedules a decoded audio source after a 5-second silent count-in.
  The clock is negative during the count-in and zero when the recording starts.
- Pause suspends the audio context, freezing both audio and animation. Resume
  continues the same scheduled source, including a partially completed count-in.
  An active hold stays unresolved during pause; re-press its letter before Resume
  if necessary. Physical key state is cleared on pause so a lost keyup cannot
  silently earn a successful hold.
- Hiding the tab or leaving the browser window pauses the song automatically.
- Restart stops the old source, resets the clock and scores, and generates fresh
  letters. A difficulty change also starts a fresh music session. Switching back
  to Practice unmounts the music session and stops/closes its audio context.
- Each beat has one randomly selected character. A matching keydown within ±160 ms
  scores a tap immediately or starts a hold. A hold scores only after its key stays
  down through `endTime`; an early keyup fails it. An on-time incorrect key resolves
  that note as wrong. Keyup is tracked at the window level even over controls.
  Out-of-window and duplicate keys count as wrong attempts without consuming a
  future note. Unanswered notes count as missed once their window closes.
- The target queue advances after the tap's timing window or the hold's endTime;
  a successful early hit does not shift the rest of the chart. Hold end times must
  precede or equal the next note's start; overlapping schedules are rejected.
- Difficulty changes the character pool and travel duration. All difficulties
  currently use all 274 note timestamps from the same song map.
- The final tail is allowed to finish before the session displays Song complete.

Playback uses a decoded audio buffer so scheduling and animation share
`AudioContext.currentTime`. Audio must load before Start song is enabled. Loading
and playback failures show a retry action/message. No autoplay occurs on mode
selection. The converted Beat Saber map preserves its authored note timing and
tempo changes; timestamps were checked against the supplied BPMInfo sample regions.

## Validation

Run `npm test`, `npm run build`, and `npm run lint` in `Frontend/key-hero`.
The timing tests cover irregular beats, spawn/arrival boundaries, tail completion,
and backward/forward seeking without incremental animation state. Music round
tests cover hit judgments, early and duplicate inputs, automatic misses, stable
beat IDs/times, hold completion/early release, malformed/overlapping holds, and
chart completion. A regression test samples every BLUE note to confirm zero tails.
