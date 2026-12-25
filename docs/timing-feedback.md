# Timing feedback

`TimingComponent` receives the latest `{ judgment, sequence }` feedback from the
practice/music session. It does not own a timer or change gameplay scores. A fresh
sequence identifies repeated identical judgments for rendering and live feedback.
Restart, difficulty changes, and mode changes reset the display to Timing.

`timing.ts` computes signed error as `(pressedTime - hitTime) * 1000`. Absolute
errors up to 30/75/120 ms produce perfect/great/good respectively (inclusive).
Beyond those bands the sign produces early or late. `timingWindowsMs` holds the
adjustable thresholds. All inputs use audio/practice seconds, not wall-clock dates
or falling glyph positions. Practice physical keydown captures the timestamp;
composition and input-only events use their receipt time. For batched practice
input, each processed character is scored individually and the final resolved character determines
the displayed feedback.

Practice exposes current time and letter arrival times through `PracticeClock`.
`usePracticeClock` reads elapsed visible practice time from a monotonic origin,
independently of rendering, and freezes while the tab is hidden. Expired IDs are resolved before
input so timing belongs to the current target rather than a missed predecessor.
Unanswered expiry displays miss. Its existing 0.4-second grace period remains.

Practice feedback follows the resolved round's `lastCorrect` result. A wrong
letter displays miss (-15 points), even when pressed at perfect timing. A correct
letter displays its timing grade and corresponding points. This decision stays
in `usePracticeSession`; the timing component only renders the supplied judgment.
Repeated wrong attempts increment the feedback sequence to trigger a fresh
animation. Ignored input produces no new feedback.

At zero lives the round stops immediately, including in the middle of a batch.
Feedback describes the fatal input's grade, ignoring trailing characters. If
expiry exhausts lives before delayed input is judged, final feedback is miss and
the input is ignored. The final feedback stays visible until reset or replay.

Music uses the authoritative playback clock directly on keydown. Missed notes
display miss; repeated/held keydown events are ignored. The existing ±160 ms
music acceptance window is unchanged. Early/late feedback does not turn an
out-of-window key into a hit. Holds display onset timing when pressed; hold
completion and early-release accuracy remain separate from the onset grade.

Music continues to treat letter accuracy and timing independently: an incorrect
character may display perfect timing while still incrementing wrong. The round's
shared scoring rules use these grades only for correct letters; wrong letters
always cost 15 points.
See `scoring.md` for rewards, penalties and hold completion rules.
