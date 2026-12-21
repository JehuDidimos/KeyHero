import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("./src/components/interfaces/practiceRound.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { createPracticeRound, resolvePractice, expiredPracticeIds, samplePracticeExit } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
const start = () => ({ ...createPracticeRound("a", 3, 10), letters: ["a", "s", "d"] });

test("the exit starts at the target, moves halfway in 0.2s, and finishes at the 0.4s deadline", () => {
  assert.deepEqual(samplePracticeExit(5, 5, 300, 360), { y: 300, visible: true });
  const halfway = samplePracticeExit(5.2, 5, 300, 360);
  assert.ok(Math.abs(halfway.y - 330) < 1e-9);
  assert.equal(halfway.visible, true);
  assert.deepEqual(samplePracticeExit(5.4, 5, 300, 360), { y: 360, visible: false });
  assert.deepEqual(expiredPracticeIds(5.4, [{ id: 10, hitTime: 5 }]), [10]);
});

test("resizing changes exit distance but preserves deadline and normalized progress", () => {
  for (const [target, bottom] of [[200, 260], [400, 500], [150, 190]]) {
    assert.ok(Math.abs(samplePracticeExit(5.2, 5, target, bottom).y - (target + bottom) / 2) < 1e-9);
    assert.deepEqual(samplePracticeExit(5.4, 5, target, bottom), { y: bottom, visible: false });
  }
});

test("delayed frames finish the exit without overshoot", () => {
  assert.deepEqual(samplePracticeExit(10, 5, 300, 360), { y: 360, visible: false });
});

test("an unanswered target expires only at arrival plus the grace period", () => {
  const beats = [{ id: 10, hitTime: 5 }, { id: 11, hitTime: 6 }];
  assert.deepEqual(expiredPracticeIds(5.399, beats), []);
  assert.deepEqual(expiredPracticeIds(5.4, beats), [10]);
  assert.deepEqual(expiredPracticeIds(6.4, beats), [10, 11]);
});

test("a timeout advances the queue, replenishes it and increments only missed", () => {
  const next = resolvePractice(start(), [10], [], "f");
  assert.deepEqual(next.letters, ["s", "d", "f"]);
  assert.equal(next.firstLetterId, 11);
  assert.equal(next.missed, 1);
  assert.equal(next.correct, 0);
  assert.equal(next.wrong, 0);
});

test("both correct and incorrect input advance immediately", () => {
  const correct = resolvePractice(start(), [], ["a"], "f");
  const wrong = resolvePractice(start(), [], ["z"], "f");
  assert.equal(correct.correct, 1);
  assert.equal(wrong.wrong, 1);
  assert.equal(correct.firstLetterId, 11);
  assert.equal(wrong.firstLetterId, 11);
  assert.equal(wrong.missed, 0);
});

test("a timeout arriving after a keypress cannot resolve that ID twice", () => {
  const typed = resolvePractice(start(), [], ["a"], "f");
  assert.equal(resolvePractice(typed, [10], [], "f"), typed);
});

test("input after expiry first catches up then judges the new target", () => {
  const next = resolvePractice(start(), [10], ["s"], "f");
  assert.equal(next.firstLetterId, 12);
  assert.equal(next.missed, 1);
  assert.equal(next.correct, 1);
  assert.deepEqual(next.letters, ["d", "f", "f"]);
});

test("a delayed frame catches up every expired visible target exactly once", () => {
  const next = resolvePractice(start(), [10, 11, 12], [], "f");
  assert.equal(next.firstLetterId, 13);
  assert.equal(next.missed, 3);
  assert.deepEqual(next.letters, ["f", "f", "f"]);
  assert.equal(resolvePractice(next, [10, 11, 12], [], "f"), next);
});

test("restarting resets results and stale expiry IDs cannot affect the new round", () => {
  const fresh = createPracticeRound("f", 3, 13);
  assert.equal(fresh.correct + fresh.wrong + fresh.missed, 0);
  assert.equal(resolvePractice(fresh, [10, 11, 12], [], "f"), fresh);
});
