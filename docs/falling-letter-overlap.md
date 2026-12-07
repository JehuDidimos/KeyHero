---
title: Falling Letter Overlap — CSS and React Learning Guide
aliases:
  - KeyHero Falling Letter
tags:
  - onboarding
  - keyhero
  - css
  - react
  - accessibility
created: 2026-12-07
type: learning-note
---

# Falling Letter Overlap

> [!abstract] The result
> While the practice input has focus, the brown falling letter occupies the first queued letter's position. The queued target becomes invisible but keeps its layout space, so the remaining letters stay in place.

Related: [[responsive-typing-practice|Responsive Typing Practice]] · [[hidden-typing-input|Hidden Typing Input]]

## Where the implementation lives

- [TypingPractice.css](../Frontend/key-hero/src/components/TypingPractice.css): container sizing, positioning, translation, and visibility.
- [TypingPractice.tsx](../Frontend/key-hero/src/components/TypingPractice.tsx): the falling letter, queue, and shared React state.

## Start with the geometry

The first queued letter is centered horizontally within the practice area. The falling space is a sibling immediately above the queue. We need the falling letter's center to match the target's center and its top edge to reach the queue's top edge.

The solution follows three steps:

1. Give the falling space the remaining vertical room above the queue.
2. Position the falling letter at that space's top center and translate it down by the space's full height.
3. Hide the original target without removing its slot from the queue.

> [!note] Positioning is not animation
> The current code places the letter at its landing position immediately. It does not animate a fall: there are no keyframes, transition, or timer in this change.

## Why the earlier styles missed the target

The earlier `container-type: size` was on `.practice-area`, while `.letter-fall-space` occupied only `80%` of that area's height. Consequently, `100cqh` measured the practice area rather than the smaller falling space. A hardcoded `16px` correction could not reliably reconcile those two coordinate systems.

Without an eligible ancestor size container, `cqh` falls back to the small viewport height. Merely setting an ancestor's `height` does not make it a query container.

We first aligned the falling letter immediately above the target with:

```css
transform: translate(-50%, calc(100cqh - 100%));
```

Subtracting the letter's own height makes its bottom meet the falling space's bottom. To overlap the queued target instead, we removed that subtraction:

```css
transform: translate(-50%, 100cqh);
```

Now the falling letter's top meets the falling space's bottom, which is also the queue's top.

## HTML structure and React state

This abbreviated JSX shows the relevant structure; the input's existing event handlers and accessible descriptions remain in the component:

```tsx
<section className="practice-area" aria-label="Typing practice">
  <div className="letter-fall-space" aria-hidden="true">
    <p className="falling-letter">{round.letters[0]}</p>
  </div>

  <div className="letter-queue" ref={lettersRef}>
    {round.letters.map((letter, index) => (
      <span
        key={index}
        aria-label={letter}
        className={index === 0
          ? "practice-letter target-letter"
          : "practice-letter"}
      >
        {letter}
      </span>
    ))}
  </div>

  {/* Existing practice input and descriptions follow here. */}
</section>
```

Both displayed copies come from the same `round.letters` state: the falling letter reads index `0`, and the first mapped queue item also reads index `0`. When `consumeInput` updates the round, React renders both from the new state. No second piece of state or synchronization effect is needed.

The falling-letter markup already existed. The markup adjustment was adding `aria-hidden="true"` to its wrapper because it duplicates the target. The existing input's `aria-describedby` still references `typing-target`, whose visually hidden text identifies the current letter. `aria-hidden` affects accessibility exposure; CSS controls visual hiding separately.

## Let flexbox allocate the falling space

```css
.practice-area:focus-within {
  height: 50vh;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}

.letter-fall-space {
  display: none;
}

.practice-area:focus-within .letter-fall-space {
  display: block;
  position: relative;
  flex: 1 1 0;
  min-height: 0;
  container-type: size;
}

.letter-queue {
  display: flex;
  flex-shrink: 0;
}
```

`flex-direction: column` stacks the falling space and queue vertically. `flex: 1 1 0` lets the falling space consume the available room; `flex-shrink: 0` keeps the queue from being compressed. The transparent input and visually hidden descriptions are absolutely positioned, so they do not consume flex layout space.

`box-sizing: border-box` includes the practice area's padding in its `50vh` height. `min-height: 0` lets the falling flex item shrink when space is limited.

`container-type: size` makes the falling space eligible for height-based container units. Size containment means its content cannot determine its size; here, flexbox supplies the height instead.

`:focus-within` matches when the section or any descendant has focus. The existing native input triggers this selector. That lets CSS switch between the active and inactive layouts without adding React focus state.

## Align both copies using the same measurements

The existing practice root defines `--letter-width: 2rem` and `text-align: center`. These rules use those shared values:

```css
.falling-letter {
  position: absolute;
  top: 0;
  left: 50%;
  width: var(--letter-width);
  margin: 0;
  font-family: monospace;
  font-size: 2rem;
  line-height: 1.5;
  font-weight: bold;
  color: brown;
  transform: translate(-50%, 100cqh);
  text-decoration: underline;
  text-underline-offset: 0.25rem;
}

.letter-queue {
  margin-left: calc(50% - var(--letter-width) / 2);
  font-family: monospace;
  font-size: 2rem;
  line-height: 1.5;
}

.practice-letter {
  flex: 0 0 var(--letter-width);
  text-align: center;
}

.target-letter {
  font-weight: bold;
}
```

These are relevant excerpts, not a replacement for the full stylesheet.

`position: relative` on the falling space establishes the containing block for the absolutely positioned letter. `top: 0` and `left: 50%` place its top-left corner at the space's top center. Absolute positioning removes the letter from normal flow, so it does not push the queue down.

The two translation values use different reference sizes:

- `-50%` uses the falling letter's own width, moving it left by half its width to center it.
- `100cqh` uses the nearest eligible ancestor container's height, moving it down by the falling space's full height.

The queue's left margin places its first cell half a cell-width to the left of the same horizontal center. Both copies therefore have the same horizontal center. Matching their font, size, weight, and line height aligns their glyphs vertically when their boxes overlap. `margin: 0` removes the paragraph element's default margins.

> [!tip] Translate changes appearance, not normal flow
> The letter can render beyond the falling space into the queue's position without reserving another row. The falling space currently allows visible overflow; adding `overflow: hidden` to it would clip the translated letter.

## Hide the queued target while keeping its slot

```css
.practice-area:focus-within .target-letter {
  visibility: hidden;
}
```

`visibility: hidden` preserves the target's width and height. Using `display: none` would remove its flex cell, shift the next letter into its slot, and affect the queue's first-child measurement.

The queued target is explicitly hidden; the effect does not rely on an opaque background or a higher `z-index` covering it. The falling letter receives the underline previously applied to the queued target, preserving the visual cue for the letter to type.

When focus leaves practice, this hiding rule stops matching. The queue target reappears, and the falling space returns to `display: none`.

The transparent input keeps its existing `z-index: 1` so it remains the interaction surface over the exercise. Its `opacity: 0` hides its appearance while preserving focus and text input behavior.

## Check the behavior

The implementation passed `npm run build` and `npm run lint` after the initial alignment change. The final overlap adjustment also passed `npm run build`. Those checks verify compilation and code rules; they do not prove visual alignment. No browser visual verification was recorded for these changes.

Use this manual checklist when reviewing or extending the layout:

- [ ] Focus the practice input: only the brown, underlined copy is visible in the first queue slot.
- [ ] Type several letters: the falling copy follows the current target and the next queued letters keep their positions.
- [ ] Tab out: the falling space disappears and the queued target becomes visible.
- [ ] Change difficulty or select New letters: focus returns to practice and the target remains aligned.
- [ ] Resize the window and test browser zoom: both copies continue using the same center and font metrics.
- [ ] Check a short viewport: the queue and target remain usable with the `50vh` practice height.

> [!question] Practice exercise
> Change the Y translation back to `calc(100cqh - 100%)`. Predict which edges will meet before refreshing. Then compare the result with `100cqh` and explain why the percentage and container unit refer to different boxes.
