# Points

`src/game/scoring.ts` owns the shared rules:

| Result | Points |
| --- | ---: |
| Correct, early or late | -5 |
| Correct, good | +20 |
| Correct, great | +35 |
| Correct, perfect | +50 |
| Wrong attempt, unanswered miss, or failed hold | -15 |

Both round models store `points`, beginning at zero. Negative totals are allowed.
Restart, mode and difficulty resets create a fresh round. Accuracy remains based
on correct/wrong/missed counts, independently of points. `SessionStats` displays
the round's point total. `TimingComponent` only presents timing feedback.

Practice computes a timing judgment per input character using its scheduled
arrival and captured press time. Correct letters use that grade for scoring and feedback.
Wrong letters always display miss (-15 points); correct letters display their
timing grade. Batched input scores each character and displays the final result.
If batched input reaches a new character without a scheduled arrival yet, it
receives the minimum correct-input grade (early, -5), never a fabricated perfect.
Stale expiry IDs cannot penalize an already consumed practice letter.

The practice round also tracks `perfectHits`, the subset of correct results
judged perfect. This cumulative count drives the perfect audio cue independently
of the last displayed feedback. It resets with the round and does not change scoring.

## Practice lives

`src/game/practiceRound.ts` owns `startingPracticeLives` (6) and the pure
`practiceLifePenalty(correct, judgment)` rule. Lives belong to the round, alongside
points, and both update in `resolvePractice` from the same resolved result.

| Practice result | Points | Lives lost |
| --- | ---: | ---: |
| Unanswered target or wrong letter | -15 | 2 |
| Correct letter, early or late | -5 | 1 |
| Correct letter, good/great/perfect | Existing reward | 0 |

A wrong letter loses two lives total, even with early or late timing. Each
processed character in batched input applies its own penalty. Duplicate or stale expiry IDs
cannot deduct lives for a target that has already been resolved.

`PracticeSession` passes `round.lives` to `SessionStats`; the display does not own
state or apply deductions. Restart and difficulty changes create a new round with
six lives. Lives clamp at zero and end the round. `resolvePractice` retains the
fatal result and stops processing: trailing batched input and remaining expired
targets do not change points, counters, or the queue. Calls against an already
finished round return the same object.

`usePracticeSession` derives `isGameOver` from remaining lives. Input, expiry,
clock, tempo progression, animation, and metronome scheduling stop at Game Over.
The final points remain visible. `SessionStartOverlay` reuses the existing cover
and button styles to announce Game Over and focus Play again. Replay resets the
round, creates fresh target IDs, and enters the normal countdown while preserving
difficulty and metronome preferences. Music is unchanged.

## Music scoring

Music retains its existing ±160 ms acceptance window. An out-of-window or extra
keypress counts as a wrong attempt (-15) even if its character matches. If the
note later goes unanswered it also incurs its own miss penalty; those are separate
events. An on-time wrong character resolves the note and is not penalized again
at expiry. Repeated held keydown events remain ignored by the input handler.

Holds remember the initial timing reward without awarding it immediately. A
successful hold pays once at its endpoint. Early release clears that pending
reward and deducts 15 once; subsequent expiry does not penalize the hold again.

