---
title: Hidden Typing Input — Interaction and Accessibility Guide
aliases:
  - KeyHero Hidden Input
tags:
  - onboarding
  - keyhero
  - react
  - css
  - accessibility
created: 2026-10-29
type: learning-note
---

# Hidden Typing Input

> [!abstract] The idea in one sentence
> Use a native input to receive text, a custom display to present the exercise, and visible focus feedback to connect the two.

**Project:** KeyHero · **Audience:** new frontend hires · **Topics:** focus, browser input, composition, accessibility, React state

Related note: [[responsive-typing-practice|Responsive Typing Practice]]

This guide explains the changes that keep KeyHero's input visually hidden while making the practice area easier to enter, leave, and understand. It also explains why accepting text is different from listening for physical key presses.

## Reading map

- [[#Define the interaction before styling|1. Define the interaction]]
- [[#Hide the appearance while preserving the control|2. Build the input overlay]]
- [[#Treat focus as user-controlled state|3. Manage focus]]
- [[#Receive committed text rather than scoring keydown|4. Process text]]
- [[#Wait for composition to finish|5. Handle composition]]
- [[#Explain the control to assistive technology|6. Provide semantics]]
- [[#Verify behavior at several layers|7. Verify the change]]

---

## Define the interaction before styling

The visual goal is to show the target letters without a conventional textbox underneath them. That creates several behavioral requirements:

- Clicking or tapping the letters should activate practice.
- Users should see whether the area is ready to accept input.
- Tab and Shift+Tab should move between controls normally.
- Restarting or choosing a difficulty should return users to practice.
- Each accepted letter or number should advance the queue and update the score.
- Text still being composed should not be scored prematurely.

The previous implementation set the input width to zero, kept it read-only, and scored `keydown` events. A blur handler immediately focused the input again unless the destination was the restart button.

That approach served the initial desktop interaction, but a zero-width control offered almost no pointer target, and automatic refocusing interfered with reaching other controls.

> [!info] Concept: separate appearance from behavior
> Removing a textbox's visible border does not remove the need for a usable interaction target, focus feedback, or an accessible name.

> [!tip] Apply this elsewhere
> Before replacing a native control's appearance, list the browser behaviors you still need. Custom checkboxes, search boxes, and upload controls benefit from the same exercise.

## Where the changes live

- [TypingPractice.tsx](../Frontend/key-hero/src/components/TypingPractice.tsx): text consumption, composition handlers, accessible descriptions, and deliberate focus changes.
- [TypingPractice.css](../Frontend/key-hero/src/components/TypingPractice.css): transparent overlay, focus outline, inactive hint, and visually hidden descriptions.

The responsive queue measurement remains separate from this work. The related layout note describes an earlier implementation; its visible-input styling and deferred focus issues are historical context rather than the current behavior.

## Hide the appearance while preserving the control

The practice section establishes a positioning context. Its input covers that section:

```css
.practice-area {
  position: relative;
}

.practice-input {
  position: absolute;
  inset: 0;
  z-index: 1;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: text;
  font-size: 16px;
}
```

`position: absolute` removes the input from normal layout, so it no longer contributes an invisible row of height. `inset: 0` anchors it to the practice area. Its dimensions provide a useful pointer target over the displayed letters and hint.

`opacity: 0` hides the input's pixels while retaining focus and pointer interaction. Using `display: none`, `visibility: hidden`, or an input with `type="hidden"` would not preserve this interactive text-entry control.

The 16-pixel font size helps avoid focus-triggered zoom in some mobile browser configurations; this is a device-check item rather than a universal guarantee.

> [!warning] An overlay owns its pointer surface
> Future links or buttons placed beneath this input could become unclickable. Keep interactive controls outside the covered region, or redesign the overlay boundaries when adding them.

> [!info] Concept: positioning context and hit testing
> An element's visible pixels and the region that receives pointer events are related but distinct. Transparency does not make an element stop receiving clicks.

## Treat focus as user-controlled state

The old blur handler was removed. Leaving practice now leaves focus at the user's chosen destination. The component no longer needs a ref to identify the restart button as a special exception.

Focus is still moved deliberately after restart and difficulty selection:

```tsx
inputRef.current?.focus();
```

These actions start a fresh exercise, so returning to the typing area supports the next task. The existing `autoFocus` remains for initial entry.

> [!note] A deliberate tradeoff
> Returning focus after difficulty selection speeds up practice, but also moves keyboard users away from the difficulty controls. Revisit that choice if users need to compare or repeatedly adjust settings. Initial autofocus also deserves review if this screen later contains introductory content or navigation users should encounter first.

### Show readiness through CSS

```css
.practice-area:focus-within {
  outline: 2px solid currentColor;
  outline-offset: -2px;
  border-radius: 0.5rem;
}

.practice-area:focus-within .target-letter {
  text-decoration: underline;
  text-underline-offset: 0.25rem;
}

.practice-area:focus-within .practice-hint {
  visibility: hidden;
}
```

The target remains bold in either state. Its underline and the area outline appear when practice has focus. Otherwise, the hint reads “Click or tap to resume typing.”

The hint uses `visibility: hidden` when active so its space remains reserved. Removing it from layout would change the section's height every time focus moved.

No React focus state is required: `:focus-within` already describes the relationship between the section and its focused descendant.

> [!tip] Apply this elsewhere
> Use browser state selectors when they express the visual condition directly. Add React state when application behavior needs information that CSS cannot represent.

## Receive committed text rather than scoring keydown

The input is now editable and uncontrolled: it has neither `readOnly` nor a controlled `value=""`. The browser holds temporary text, while React holds the durable exercise state.

The change handler passes that temporary value to `consumeInput`, except during composition:

```tsx
onChange={(event) => {
  if (!composingRef.current) consumeInput(event.currentTarget);
}}
```

The consumer normalizes and filters the received text, then clears the temporary buffer:

```tsx
const keys = input.value.toLowerCase().match(/[a-z0-9]/g) ?? [];
input.value = "";
if (keys.length === 0) return;
```

Only ASCII letters and digits count. Uppercase letters become lowercase. Spaces, punctuation, and other characters do not advance the queue or affect the score.

### Process a batch consistently

One input event can contain multiple characters. The handler copies the current queue and processes each accepted character against the next target:

```tsx
const letters = [...round.letters];
let correct = 0;

for (const key of keys) {
  if (key === letters[0]) correct += 1;
  letters.shift();
  letters.push(
    difficulty.alphabetPool[
      Math.floor(Math.random() * difficulty.alphabetPool.length)
    ],
  );
}

setCorrectCount((previous) => previous + correct);
setWrongCount((previous) => previous + keys.length - correct);
setRound({ letters });
```

Mutating `letters` is safe here because it is a new local array. Mutating `round.letters` directly would change React's existing state object.

Random replacement letters are generated in the event handler, outside React state updater functions. Counter updates use their previous values, while the queue is replaced once after the batch is processed.

For a queue beginning `[a, s, d]`, input text `AS` counts as two correct attempts. Both characters advance the queue, leaving `d` as the next target. Incorrect accepted characters also advance it, preserving the existing drill rules.

`onKeyDown` remains only to prevent repeated single-character key events from inserting text when a physical key is held down. It no longer scores attempts, and it does not intercept Tab.

> [!important] Changed input policy
> Pasted letters and digits now count as attempts too, because they arrive through the same text-input path. This implementation is suitable for practice; a scored competition would need an explicit paste policy and further review. The repeat guard also does not guarantee identical behavior across virtual keyboards.

> [!info] Concept: events have different meanings
> A key event describes keyboard activity. A text change describes resulting text. Choose the event that matches the information the feature needs.

## Wait for composition to finish

Some input methods build text through several intermediate versions. Scoring each version could count unfinished text or count the same intended entry multiple times.

The component tracks this temporary input lifecycle with a ref:

```tsx
const composingRef = useRef(false);

// Input props:
onCompositionStart={() => {
  composingRef.current = true;
}}
onCompositionEnd={(event) => {
  composingRef.current = false;
  consumeInput(event.currentTarget);
}}
```

During composition, `onChange` leaves the browser's buffer alone. At composition end, the consumer processes the completed buffer and clears it. The ref persists across renders without causing a render each time its value changes.

> [!warning] Composition handling is not full language support
> The final text still passes through the ASCII letter-and-digit filter. This change respects the composition lifecycle; it does not expand the exercise's alphabet. Browser-specific event ordering still needs real-device verification.

The input also disables autocomplete, autocapitalization, autocorrection, and spellcheck where browsers honor those settings. These settings help preserve deliberate drill input, but should be checked on supported devices.

## Explain the control to assistive technology

The input now has a stable name and two descriptions:

```tsx
aria-label="Typing practice input"
aria-describedby="typing-instructions typing-target"
```

The instructions explain what to type and how to leave. The target description supplies the current letter as text. Both remain in the accessibility tree through the `.visually-hidden` utility, which clips their visual presentation instead of removing them.

The pointer hint has `aria-hidden="true"`, since the separate instructions provide keyboard-appropriate guidance. The existing score remains a status region.

> [!note] Semantics require listening tests
> Changing a description does not guarantee a screen reader will announce every new target. The score status may also become noisy at typing speed. The implementation provides a semantic foundation; screen-reader testing must determine whether a different announcement strategy is needed.

> [!tip] Apply this elsewhere
> Give a control a stable name, instructions that explain its operation, and feedback that communicates results. Avoid relying on a disappearing placeholder as its only explanation.

## Verify behavior at several layers

The implementation passed:

- `npm run build`: TypeScript compilation and production bundling.
- `npm run lint`: configured static code checks.
- `git diff --check`: whitespace checks for tracked changes.

These checks do not establish browser interaction, mobile compatibility, or screen-reader usability. No browser or device verification was performed for this change.

### Manual verification checklist

- [ ] Click the letters and the hint; both should activate practice.
- [ ] Confirm the active outline and underline appear, then disappear on blur.
- [ ] Tab and Shift+Tab through the input, difficulty controls, and restart button.
- [ ] Verify restart and difficulty selection reset scores and return focus to practice.
- [ ] Type correct and incorrect letters; each accepted character should advance once.
- [ ] Hold a physical key; repeated events should not add attempts.
- [ ] Paste several letters and confirm the documented batch behavior.
- [ ] Enter punctuation and spaces; they should not affect attempts.
- [ ] Try a mobile keyboard and an input method with composition; check for missing or duplicate attempts.
- [ ] Use a screen reader to inspect the name, instructions, target feedback, and score announcements.
- [ ] Test zoom and narrow screens for clipping, layout movement, and usable focus indication.

## Practice exercises

1. Explain why `opacity: 0` works for the overlay but `display: none` would break entry.
2. Add a help button conceptually inside the practice section. Predict how the overlay would affect clicks and propose a layout that keeps both controls usable.
3. Trace a three-character input batch with one wrong letter. Predict the queue and counters before running it.
4. Decide whether paste should count in practice mode and in competition mode. Write the expected behavior before choosing an event handler.
5. Design feedback for a screen-reader user who needs the next target after every attempt. Identify what requires testing rather than assuming that adding a live region will solve it.

> [!success] Carry this forward
> Preserve native text entry, let users control focus, communicate readiness visibly, and verify input behavior on the devices and assistive technologies your product supports.
