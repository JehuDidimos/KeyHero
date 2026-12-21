# Beatmaps

Music mode uses `blue.json`: **BLUE (Short ver.) — Billie Eilish**, converted
from Hezzzzz's Easy Standard Beat Saber chart (`EasyStandard.dat`, v3.3.0).
It contains 274 letter slots and references `../assets/blue.ogg` (2:07.266).
The source `10_BLUE.egg` is already Ogg Vorbis; it was copied unchanged with an
`.ogg` extension for browser playback. No re-encoding or audio trimming occurred.

Each `beats` entry contains a contiguous `id` and a `hitTime` in seconds from the
audio start. KeyHero assigns random letters to these slots when a round starts.
Beat Saber positions, saber colors, directions and lighting are not imported.

## Version 2: taps and holds

```json
{
  "version": 2,
  "title": "Example",
  "audio": "../assets/example.ogg",
  "durationSeconds": 30,
  "recommendedPrerollSeconds": 5,
  "beats": [
    { "id": 0, "hitTime": 5 },
    { "id": 1, "hitTime": 6, "endTime": 8 },
    { "id": 2, "hitTime": 9 }
  ]
}
```

No `endTime` means a tap, with no tail. `endTime` means hold that slot's random
letter from `hitTime` until `endTime`. Times are absolute audio seconds. A hold's
end must be finite and later than its start. IDs start at zero and are contiguous;
notes must have strictly increasing start times. A note cannot begin before the
previous hold ends; overlapping holds/chords are currently rejected.

The tail length is remaining hold time multiplied by the falling speed. It feeds
into the target until `endTime` and therefore scales with viewport size. A hold
keeps its target slot until it ends. Pressing the correct key within ±160 ms starts
the hold; releasing it before the end fails it. Keeping it pressed through the
end scores it once. Holding beyond the endpoint has no extra penalty, but a new
note needs a fresh press. Keyboard auto-repeat never creates additional attempts.

Pause freezes the hold clock. Re-press the held letter before clicking Resume if
its key was released during the pause. Leaving the typing area/browser pauses the
song to prevent unobserved key releases from scoring a hold.

**All 274 BLUE notes are taps**, so BLUE shows no tails. The importer does not
invent hold durations from gaps or Beat Saber arcs. Legacy tap-only schedules
without `endTime` continue to work. Interval-based practice also uses tap notes.

## Timing conversion

The chart's base tempo is 142 BPM. It briefly changes to 100,000 BPM at beat
25.749645 and returns to 142 BPM at beat 26. Conversion integrates every tempo
section; applying `beat * 60 / 142` throughout would misalign the chart.

The first note is at 10.880282 seconds and the last at 122.455775 seconds.
The musical intro is preserved. Music mode retains its 5-second count-in before
the recording begins. Do not shift the note times independently of the audio.

Converted times were independently checked against all corresponding
`BPMInfo.dat` beat-to-sample regions; the maximum difference is under 0.01 ms.
The Ogg sample rate and final sample position match BPMInfo's 44,100 Hz and
5,612,436 samples. `audioSha256` identifies the exact audio bytes used.
These are timing/data checks, not a listening-based playtest.

## Rebuild from the original download

Run from `Frontend/key-hero`:

```powershell
node scripts/convert-beat-saber.mjs 'C:\Users\jehud\Downloads\3cee0 (BLUE - Hezzzzz)'
```

The converter reads `Info.dat`, `BPMInfo.dat`, `EasyStandard.dat`, and the matching
audio. It writes `src/beatmaps/blue.json` and `src/assets/blue.ogg`, leaving the
downloaded source files unchanged. Simultaneous color notes, if present, become
one slot per unique beat; this chart has none.

`MusicPractice` imports the audio through Vite and supplies `blue.json`'s beats
to the shared playback timeline. Practice mode keeps its silent interval schedule.
