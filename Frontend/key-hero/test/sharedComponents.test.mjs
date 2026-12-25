import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
async function loadComponent(name) {
  const source = await readFile(
    new URL(`../src/components/${name}.tsx`, import.meta.url),
    "utf8",
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
  });
  const runnable = outputText
    .replace(/^import ["']\.\/.*\.css["'];?\s*$/gm, "")
    .replaceAll(
      '"react/jsx-runtime"',
      JSON.stringify(pathToFileURL(require.resolve("react/jsx-runtime")).href),
    );
  return (
    await import(
      `data:text/javascript;base64,${Buffer.from(runnable).toString("base64")}`
    )
  ).default;
}
const [
  SessionStats,
  LetterQueue,
  TypingInput,
  PracticeArea,
  ModeControls,
  SessionStartOverlay,
] = await Promise.all(
  [
    "SessionStats",
    "LetterQueue",
    "TypingInput",
    "PracticeArea",
    "ModeControls",
    "SessionStartOverlay",
  ].map(loadComponent),
);

test("shared stats count misses in accuracy but not in attempted keystrokes", () => {
  const html = renderToStaticMarkup(
    createElement(SessionStats, {
      correct: 3,
      wrong: 1,
      missed: 2,
      points: -15,
      announceAttempts: true,
    }),
  );
  assert.match(html, /50<small>%/);
  assert.match(html, /4 attempted/);
  assert.match(html, /<strong>-15<\/strong><span>Points<\/span>/);
  assert.match(html, /role="status"/);
  assert.doesNotMatch(html, /<span>Lives<\/span>/);
  assert.match(
    renderToStaticMarkup(
      createElement(SessionStats, {
        correct: 0,
        wrong: 0,
        missed: 0,
        points: 0,
        lives: 6,
      }),
    ),
    /<strong>6<\/strong><span>Lives<\/span>/,
  );
  assert.match(
    renderToStaticMarkup(
      createElement(SessionStats, {
        correct: 0,
        wrong: 0,
        missed: 0,
        points: 0,
      }),
    ),
    /100<small>%/,
  );
});

test("the playfield preserves direct animation and queue siblings and music result classes", () => {
  const queue = createElement(LetterQueue, {
    items: [
      { id: 10, letter: "a", result: "holding" },
      { id: 11, letter: "s" },
    ],
  });
  const html = renderToStaticMarkup(
    createElement(
      PracticeArea,
      {
        label: "Music typing practice",
        className: "music-area",
        watermark: { left: "TYPE", right: "1 / 2" },
        feedback: { id: 1, correct: false },
      },
      createElement("div", { className: "letter-fall-space" }),
      queue,
    ),
  );
  assert.match(html, /class="practice-area music-area"/);
  assert.match(
    html,
    /<div class="letter-fall-space"><\/div><div class="letter-queue">/,
  );
  assert.match(
    html,
    /class="practice-letter target-letter music-note-holding">a/,
  );
  assert.match(html, /attempt-feedback is-wrong/);
});

test("the queue preserves accessible practice labels and an empty music target", () => {
  const practice = renderToStaticMarkup(
    createElement(LetterQueue, {
      labelLetters: true,
      items: [{ id: 4, letter: "d" }],
    }),
  );
  assert.match(practice, /aria-label="d"/);
  const empty = renderToStaticMarkup(createElement(LetterQueue, { items: [] }));
  assert.match(empty, /class="practice-letter" aria-hidden="true">·/);
});

test("the input retains accessibility and browser typing settings without another wrapper", () => {
  const html = renderToStaticMarkup(
    createElement(TypingInput, {
      label: "Typing practice input",
      describedBy: "typing-instructions typing-target",
      autoFocus: true,
    }),
  );
  assert.match(html, /^<input /);
  assert.match(html, /aria-label="Typing practice input"/);
  assert.match(html, /aria-describedby="typing-instructions typing-target"/);
  assert.match(html, /autoComplete="off"/i);
  assert.match(html, /spellCheck="false"/i);
  assert.match(html, /autofocus=""/i);
});

test("mode controls expose the selected mode", () => {
  const html = renderToStaticMarkup(
    createElement(ModeControls, { mode: "music", onChange: () => {} }),
  );
  assert.match(html, /aria-label="Game mode"/);
  assert.match(html, /aria-pressed="false">Practice/);
  assert.match(html, /aria-pressed="true">Music/);
});

test("the start overlay presents an accessible button and blocks loading starts", () => {
  const render = (props) =>
    renderToStaticMarkup(
      createElement(SessionStartOverlay, {
        phase: "ready",
        onStart() {},
        ...props,
      }),
    );
  assert.match(render({}), /<button type="button">Start<\/button>/);
  assert.match(render({ loading: true }), /disabled="">Loading…/);
  assert.match(render({ disabled: true }), /disabled="">Start/);
  assert.match(
    render({ phase: "countdown", countdown: 4 }),
    /role="status".*<strong>4<\/strong>/,
  );
  assert.match(
    render({ phase: "playing", countdown: 0 }),
    /session-start-go.*<strong>Go<\/strong>/,
  );
  assert.equal(render({ phase: "playing", countdown: null }), "");
});

test("the typing input can be disabled without autofocus before Go", () => {
  const html = renderToStaticMarkup(
    createElement(TypingInput, { label: "Practice", disabled: true }),
  );
  assert.match(html, /disabled=""/);
  assert.doesNotMatch(html, /autofocus/i);
});

test("the existing session overlay announces Game Over and offers a focused replay button", () => {
  const html = renderToStaticMarkup(
    createElement(SessionStartOverlay, { phase: "gameOver", onPlayAgain() {} }),
  );
  assert.match(html, /session-start-overlay/);
  assert.match(
    html,
    /role="status".*aria-live="polite".*<strong>Game Over<\/strong>/,
  );
  assert.match(html, /<button type="button" autofocus="">Play again<\/button>/);
  assert.doesNotMatch(html, /session-start-go/);
});
