# Practice deadlines

Practice advances on valid letter/number input immediately, whether correct or
incorrect. An unanswered letter also advances automatically 0.4 seconds after
its scheduled arrival at the target. `practiceGracePeriod` in `practiceRound.ts`
controls this allowance. Misses have a separate counter and count toward accuracy.

`usePracticeSession` owns target IDs, letters, deadlines, and expiry. The pure
`game/practiceSchedule.ts` module initializes and replenishes that schedule.
Targets retain their spawn and arrival beats and a fixed arrival time from
`practiceTempo.ts`, including future tempo increases. Expiry remains arrival
plus 0.4 seconds at every BPM.
`usePracticeClock` supplies visible practice time independently of animation.
Input checks that same schedule before judging a key, and both
paths resolve against the latest round by stable letter ID. Stale expiry events
cannot consume an already answered letter. Delayed frames expire all passed
targets still in the visible queue without changing the remaining arrival times.

The practice clock pauses while the tab is hidden. Restart and difficulty changes
clear the results, reset the controller clock, and initialize a fresh schedule.
Resize adds enough targets for the viewport without retiming existing IDs.
`useLetterRain` only samples visual positions using an explicit target row ref.
Consuming the
entire queue through typing or misses does not implicitly reset the clock.

After reaching the target, an unanswered practice glyph continues down to the
typing area's bottom over that same 0.4-second allowance. Its top reaches the
bottom crop exactly at expiry, so it is fully out of view when the queue advances.
The measured target-to-bottom distance determines exit speed across screen sizes.
Typing during the allowance still resolves the letter and advances immediately.
Music mode and hold timing are unchanged.
