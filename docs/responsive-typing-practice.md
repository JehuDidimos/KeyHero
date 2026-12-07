---
title: Responsive Typing Practice — Implementation Guide
aliases:
  - KeyHero Responsive Layout
tags:
  - onboarding
  - keyhero
  - react
  - css
  - responsive-design
created: 2026-10-29
type: learning-note
---

# Responsive Typing Practice

> [!abstract] The idea in one sentence
> Let CSS determine the available space, measure that space with a browser observer, and resize the letter queue without losing the user's current target.

**Project:** KeyHero · **Audience:** new frontend hires · **Topics:** React state, CSS layout, browser measurements

This guide explains the reasoning behind the responsive layout added to KeyHero's typing practice screen. Read it alongside the implementation, then use the exercises at the end to apply the same ideas elsewhere.

## Reading map

- [[#Start with behavior, then choose tools|1. Define the behavior]]
- [[#Give CSS and React distinct responsibilities|2. Assign responsibilities]]
- [[#Center the practice area without hard-coded coordinates|3. Build the layout]]
- [[#Anchor the first letter, not the whole queue|4. Understand the geometry]]
- [[#Measure the actual available space|5. Measure capacity]]
- [[#Resize without replacing the user's work|6. Preserve progress]]
- [[#Effects should own external subscriptions|7. Manage subscriptions]]
- [[#What was verified, and what remains to check|8. Verify the result]]

---

## Start with behavior, then choose tools

The requested behavior was specific:

- Place the practice area around the vertical center of the screen.
- Place the first target letter at the horizontal center.
- Extend upcoming letters toward the right edge, with a small margin.
- Adjust the number of letters to the available width.
- Preserve the current target when resizing.
- Center the input beneath the target, with controls above and results below.

Previously, the page used normal document flow near the top-left corner, with a fixed queue of 20 letters and inline presentation styles. Simply centering the entire letter row would not satisfy the request: the target would move left as the queue grew. The anchor had to be the first letter, not the row's midpoint.

> [!info] Concept: requirements as invariants.
> An invariant is a property that must remain true as other things change. Here, resizing must change queue capacity without changing the current target or score.

> [!tip] Apply this elsewhere
> Before coding a responsive interface, identify what can change and what must remain stable. This helps distinguish a layout adjustment from a user action that changes application state.

## Where the changes live

- [TypingPractice.tsx](../Frontend/key-hero/src/components/TypingPractice.tsx): queue generation, DOM measurement, resize subscription, and layout structure.
- [TypingPractice.css](../Frontend/key-hero/src/components/TypingPractice.css): positioning, sizing, spacing, and overflow behavior.
- [index.css](../Frontend/key-hero/src/index.css): removal of the body's default application margin.

`Interfaces.ts` was not changed for this layout work. Its existing difficulty type continues to constrain the selected difficulty and its character pool.

## Give CSS and React distinct responsibilities

```text
CSS lays out the queue
        ↓
ResizeObserver reports its size
        ↓
JavaScript calculates the number of whole cells
        ↓
React preserves, trims, or extends the queue
        ↓
The browser renders the updated letters
```

CSS determines where the queue appears and how much space it receives. React determines how many actual letters belong in that space.

A CSS-only solution could hide excess letters, but would retain a fixed-size queue behind the scenes. A JavaScript-only solution could calculate every position, but would duplicate work the browser's layout engine already performs. The implementation instead measures the space CSS actually produced.

> [!info] Concept: separation of concerns.
> Each layer owns the decision it is best equipped to make.

> [!tip] Apply this elsewhere
> Let CSS arrange content. Use JavaScript measurement when the available layout space must affect application data or behavior.

## Center the practice area without hard-coded coordinates

The main container uses:

```css
min-height: 100svh;
display: grid;
grid-template-rows: 1fr auto 1fr;
```

The middle row holds the letters and input. The equal flexible rows above and below place that middle area around the viewport's vertical center. The header aligns to the bottom of its row; the footer aligns to the top of its row, keeping controls near the practice area.

The JSX expresses those three regions explicitly. This is an abbreviated structural example; the implementation contains the controls and rendering logic inside each region:

```tsx
<main className="typing-practice">
  <header className="practice-header">
    {/* Difficulty controls and heading */}
  </header>

  <section className="practice-area" aria-label="Typing practice">
    <div className="letter-queue" ref={lettersRef}>
      {/* Target and upcoming letters */}
    </div>
    <input className="practice-input" ref={inputRef} />
  </section>

  <footer className="practice-footer">
    {/* Scores and restart button */}
  </footer>
</main>
```

`100svh` uses the small viewport height, providing a stable baseline on mobile browsers with expanding browser controls. `min-height`, rather than a fixed height, allows the page to grow when content needs more room. On very short screens, content can take priority over exact vertical centering.

The body margin changed from `24px` to `0`, so page-wide calculations are based on the viewport rather than an inset body. Spacing now belongs to the layout's header, footer, and edge variables. This is a global stylesheet change; revisit its impact if other screens are added.

> [!info] Concept: constraint-based layout.
> Describe relationships between regions instead of guessing pixel offsets for each screen size.

> [!tip] Apply this elsewhere
> Prefer layout rules that adapt naturally to content and viewport changes over absolute top/left coordinates.

## Anchor the first letter, not the whole queue

Every letter occupies a fixed-width cell:

```css
--letter-width: 2rem;
--edge-space: 1rem;
```

The queue is positioned using:

```css
margin-left: calc(50% - var(--letter-width) / 2);
width: calc(50% + var(--letter-width) / 2 - var(--edge-space));
```

Suppose the available page width is `W`, the cell width is `C`, and the edge margin is `E`:

1. The queue starts at `W / 2 - C / 2`.
2. The first cell's center is therefore exactly `W / 2`.
3. The queue's width is `W / 2 + C / 2 - E`.
4. Adding its start and width places its right edge at `W - E`.

The cell is centered precisely; the visual shape of an individual glyph may not be perfectly symmetrical within it.

Each cell uses `flex: 0 0 var(--letter-width)`, so Flexbox cannot shrink it to squeeze extra characters into the row. The queue stays on one line and clips overflow. Whole-cell fitting can leave less than one cell of extra blank space at the right edge; stretching the spacing to remove that gap would change the chosen fixed-spacing behavior.

```css
.letter-queue {
  display: flex;
  overflow: hidden;
  white-space: nowrap;
  font-family: monospace;
  font-size: 2rem;
}

.practice-letter {
  /* grow: 0 | shrink: 0 | basis: the fixed cell width */
  flex: 0 0 var(--letter-width);
  text-align: center;
}

.target-letter {
  text-decoration: underline;
  text-underline-offset: 0.25rem;
}
```

> [!example] Work through the geometry
> For a page width of **1,000px**, a cell width of **32px**, and an edge margin of **16px**:
> - Queue start: `500 - 16 = 484px`
> - Target cell center: `484 + 16 = 500px`
> - Queue width: `500 + 16 - 16 = 500px`
> - Right edge: `484 + 500 = 984px`
>
> The target remains centered while the queue stops 16px before the right edge.

The input uses a capped responsive width and automatic horizontal margins:

```css
width: min(20rem, calc(100% - 2rem));
margin: 1.5rem auto 0;
box-sizing: border-box;
```

`border-box` includes padding and borders in that width, preventing an apparently safe input width from overflowing after padding is added.

> [!info] Concept: coordinate systems and the CSS box model.
> Centering an element's left edge differs from centering the element itself.

> [!tip] Apply this elsewhere
> Write down the geometry when a particular child must align with a page landmark. A short equation can prevent repeated visual guesswork.

## Measure the actual available space

A ref provides access to the queue's DOM element. A `ResizeObserver` watches its size, and the callback measures the first cell:

```ts
const cellWidth = cell.getBoundingClientRect().width;
const count = Math.max(1, Math.floor(container.clientWidth / cellWidth));
```

For example, a 320-pixel queue with 32-pixel cells fits 10 letters. A 175-pixel queue fits 5 complete letters. Flooring avoids deliberately creating a partially visible final cell. The minimum of one keeps a target available, though an extremely narrow container may still clip that cell.

Measuring rendered cells avoids hard-coding a JavaScript assumption that `2rem` always means 32 pixels. The queue currently has no padding or border; changing those requires checking whether `clientWidth` still represents the intended usable space.

Watching the element instead of only the window also handles container changes, such as an application side panel opening without a window resize.

The ref is the bridge from the React component to the rendered DOM:

```tsx
const lettersRef = useRef<HTMLDivElement>(null);

// React attaches the DOM element to lettersRef.current after mounting.
<div className="letter-queue" ref={lettersRef}>
  {/* Rendered letter cells */}
</div>
```

> [!note] Why use a ref here?
> A ref holds the DOM handle without introducing another piece of render state. Reading the element's dimensions is an imperative browser operation; the resulting queue still belongs in React state.

> [!info] Concept: observe the closest source of truth.
> Viewport width is an indirect estimate; the rendered container is the space the feature actually has.

> [!tip] Apply this elsewhere
> For container-dependent interfaces, measure the container rather than assuming it occupies a fixed fraction of the browser window.

## Resize without replacing the user's work

The resize update has three branches:

- Same capacity: return the existing state object.
- Smaller capacity: retain the first `count` letters.
- Larger capacity: retain all existing letters and append enough new letters to fill the space.

For example, shrinking `[a, s, d, f, j]` to three cells produces `[a, s, d]`. Growing it back to five preserves those three and generates two new letters. The discarded `f` and `j` are not restored.

Here is the state transition used by the observer. `count` and `extraLetters` are calculated before entering this updater:

```tsx
setRound((current) => {
  // Same capacity: preserve object identity and existing letters.
  if (current.letters.length === count) return current;

  return {
    letters: current.letters.length > count
      // Less room: remove letters only from the far end.
      ? current.letters.slice(0, count)
      // More room: keep the prefix, then fill the new slots.
      : [
          ...current.letters,
          ...extraLetters.slice(0, count - current.letters.length),
        ],
  };
});
```

> [!important] The invariant
> Resizing changes **capacity**, not **progress**. The first letter and the score must survive a resize. A restart or difficulty change is a separate user action with different semantics.

Resizing never increments counters or invokes the full practice reset. Restarting and changing difficulty intentionally generate a new queue using its current length, so they do not revert to a fixed count of 20.

> [!info] Concept: state continuity and immutable updates.
> Preserve the meaningful prefix while replacing only the portion affected by the change.

> [!tip] Apply this elsewhere
> Treat resizing as a presentation change. Preserve selection, progress, and user-entered data unless requirements explicitly say otherwise.

## Use functional updates for asynchronous callbacks

The observer uses `setRound(current => ...)` because a resize notification can occur after typing has already advanced the queue. Reading only the queue captured when the effect was installed could restore older letters.

Returning `current` when the count is unchanged also preserves object identity, allowing React to skip an unnecessary state-driven update.

Random candidate letters are generated before the updater runs. The updater itself only slices and combines arrays. React can invoke updater functions more than once in development; keeping randomness outside makes the updater deterministic for the same inputs.

The current implementation generates a candidate batch even when no growth is needed, and may generate more candidates than it appends. That is a small, bounded cost here. For expensive generation, redesign this boundary rather than moving nondeterministic work into the updater.

```tsx
// Generate candidates once for this observer notification.
const extraLetters = createRound(difficulty.alphabetPool, count).letters;

// This transformation can be evaluated again with the same inputs.
setRound((current) => {
  if (current.letters.length === count) return current;

  return {
    letters: current.letters.length > count
      ? current.letters.slice(0, count)
      : [...current.letters, ...extraLetters.slice(0, count - current.letters.length)],
  };
});
```

> [!warning] Do not confuse immutability with purity
> Returning a new array avoids mutation. But an updater that calls `Math.random()`, sends a request, or changes an external variable still has nondeterministic behavior or side effects. Both properties matter.

> [!info] Concept: closures, functional state updates, and updater purity.
> A callback's captured values and the latest application state are not always the same thing.

> [!tip] Apply this elsewhere
> When a delayed callback transforms existing state, use a functional update and keep the transformation free of side effects.

## Effects should own external subscriptions

The resize effect depends on `difficulty.alphabetPool`, because its callback uses that pool to generate new letters. When the pool changes, React cleans up the old observer and installs one using the new pool. Cleanup also runs when the component unmounts:

```ts
observer.observe(container);
return () => observer.disconnect();
```

This effect has a different purpose from the previously removed difficulty-reset effect. An observer is an external browser subscription that needs synchronization and cleanup. Restarting practice in response to a button click belongs in an event handler.

This condensed excerpt shows the complete subscription lifecycle. `resizeQueue` stands for the measurement and update logic shown above, rather than a separate function in the current source:

```tsx
useEffect(() => {
  const container = lettersRef.current;
  if (!container) return;

  const resizeQueue = () => {
    const cell = container.firstElementChild;
    if (!cell) return;

    const cellWidth = cell.getBoundingClientRect().width;
    if (cellWidth === 0) return;

    const count = Math.max(1, Math.floor(container.clientWidth / cellWidth));
    const extraLetters = createRound(difficulty.alphabetPool, count).letters;

    setRound((current) => {
      if (current.letters.length === count) return current;
      return {
        letters: current.letters.length > count
          ? current.letters.slice(0, count)
          : [...current.letters, ...extraLetters.slice(0, count - current.letters.length)],
      };
    });
  };

  const observer = new ResizeObserver(resizeQueue);
  observer.observe(container);

  // Runs before replacing this subscription and when unmounting.
  return () => observer.disconnect();
}, [difficulty.alphabetPool]);
```

> [!tip] Read the dependency as a sentence
> “This subscription must be replaced when the character pool changes, because its callback generates letters from that pool.”

> [!info] Concept: resource lifecycle.
> Setup and cleanup form a pair, and dependencies describe what makes a subscription outdated.

> [!tip] Apply this elsewhere
> Use effects to synchronize with external systems. Handle explicit user actions in event handlers when possible.

## Initialize data only when needed

The queue starts with one letter through a lazy initializer:

```ts
useState(() => createRound(medium.alphabetPool, 1));
```

Compare the two forms:

```tsx
// Eager: createRound executes during every render;
// React ignores the new initial value after initialization.
useState(createRound(medium.alphabetPool, 1));

// Lazy: React invokes the function when initializing state.
useState(() => createRound(medium.alphabetPool, 1));
```

The first rendered cell supplies a measurable width. Once the observer reports the container's size, the queue expands to fit. Passing a function avoids generating a discarded round during every render. React may still invoke an initializer twice in development Strict Mode.

Because measurement happens after rendering, an initial one-letter frame is possible. If that becomes visibly distracting, evaluate a pre-paint measurement strategy and its rendering cost rather than assuming the current approach guarantees no flash.

> [!tip] Apply this elsewhere
> Initialize the minimum valid state, then enrich it with information that only exists after the DOM is laid out.

## What was verified, and what remains to check

During implementation:

- Production build and lint both passed.
- Browser inspection confirmed the centered target and input, the rightward queue, and correct typing progression at the inspected viewport.
- A lightweight mocked-hook check exercised capacity changes, prefix preservation while shrinking and growing, typing progression, and difficulty resets.

That mocked check did not run a real browser layout engine. It does not establish mobile rendering or real `ResizeObserver` scheduling correctness. A useful follow-up is a browser test that resizes the viewport and checks target position, queue length, preserved prefix, score stability, and absence of horizontal scrolling.

The existing focus-on-blur behavior and missing explicit input label were intentionally deferred by the user. This layout change does not resolve them. Also consider browser zoom and root font-size changes: observing only the queue container may miss a cell-width change if the container's own size remains unchanged.

> [!info] Concept: layered verification.
> Compilation, lint, state-transition checks, and browser checks catch different classes of problems.

> [!tip] Apply this elsewhere
> State exactly what each check proves. A successful build cannot prove alignment, and a screenshot cannot prove state preservation during resizing.

## Apply the lessons to another project

Try these exercises before extending this component:

1. Change the cell width to `2.5rem`. Predict the new queue capacity, then verify it. Which parts adapt through CSS and measurement?
2. Sketch a carousel whose selected item must stay centered while upcoming items extend right. Identify which geometry can be reused.
3. Design a responsive search-results page. If resizing reduces visible results, what state must survive: filters, selection, pagination, or scroll position?
4. Write a browser test that types one correct character, shrinks the viewport, and confirms that the next target and score remain unchanged.

The central lesson is to connect visual requirements to explicit invariants, let the browser determine layout, and update only the application state that the layout change actually requires.

---

## Review checklist

Use this before submitting a similar change:

- [ ] I can explain what remains stable when the viewport changes.
- [ ] CSS owns positioning; JavaScript measures only what behavior needs.
- [ ] The measured dimensions represent usable space, including any padding or borders.
- [ ] Delayed callbacks transform the latest state rather than an old captured snapshot.
- [ ] State updaters are immutable and free of side effects.
- [ ] Browser subscriptions have cleanup and accurate dependencies.
- [ ] Initial data generation does not run needlessly on every render.
- [ ] I tested state transitions as well as visual appearance.
- [ ] My verification notes distinguish observed behavior from assumptions.

> [!success] Carry this forward
> **Define invariants → assign responsibilities → measure real constraints → preserve meaningful state → verify each layer.**
>
> This sequence applies to carousels, responsive dashboards, editors, virtualized lists, and other interfaces where layout changes must preserve user progress.

