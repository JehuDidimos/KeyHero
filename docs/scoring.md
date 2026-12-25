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

Music retains its existing ±160 ms acceptance window. An out-of-window or extra
keypress counts as a wrong attempt (-15) even if its character matches. If the
note later goes unanswered it also incurs its own miss penalty; those are separate
events. An on-time wrong character resolves the note and is not penalized again
at expiry. Repeated held keydown events remain ignored by the input handler.

Holds remember the initial timing reward without awarding it immediately. A
successful hold pays once at its endpoint. Early release clears that pending
reward and deducts 15 once; subsequent expiry does not penalize the hold again.

