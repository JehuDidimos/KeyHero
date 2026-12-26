import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { loadRuleModule } from "../scripts/load-typescript.mjs";

const {
  createPracticeRound,
  resolvePractice,
  expiredPracticeIds,
  samplePracticeExit,
  startingPracticeLives,
  practiceLifePenalty,
} = await loadRuleModule("practiceRound");
const start = () => ({
  ...createPracticeRound("a", 3, 10),
  letters: ["a", "s", "d"],
});

test("the exit starts at the target, moves halfway in 0.2s, and finishes at the 0.4s deadline", () => {
  assert.deepEqual(samplePracticeExit(5, 5, 300, 360), {
    y: 300,
    visible: true,
  });
  const halfway = samplePracticeExit(5.2, 5, 300, 360);
  assert.ok(Math.abs(halfway.y - 330) < 1e-9);
  assert.equal(halfway.visible, true);
  assert.deepEqual(samplePracticeExit(5.4, 5, 300, 360), {
    y: 360,
    visible: false,
  });
  assert.deepEqual(expiredPracticeIds(5.4, [{ id: 10, hitTime: 5 }]), [10]);
});

test("resizing changes exit distance but preserves deadline and normalized progress", () => {
  for (const [target, bottom] of [
    [200, 260],
    [400, 500],
    [150, 190],
  ]) {
    assert.ok(
      Math.abs(
        samplePracticeExit(5.2, 5, target, bottom).y - (target + bottom) / 2,
      ) < 1e-9,
    );
    assert.deepEqual(samplePracticeExit(5.4, 5, target, bottom), {
      y: bottom,
      visible: false,
    });
  }
});

test("delayed frames finish the exit without overshoot", () => {
  assert.deepEqual(samplePracticeExit(10, 5, 300, 360), {
    y: 360,
    visible: false,
  });
});

test("an unanswered target expires only at arrival plus the grace period", () => {
  const beats = [
    { id: 10, hitTime: 5 },
    { id: 11, hitTime: 6 },
  ];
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
  assert.equal(fresh.lives, startingPracticeLives);
  assert.equal(resolvePractice(fresh, [10, 11, 12], [], "f"), fresh);
});

test("practice starts with six lives and uses explicit penalties for each result", () => {
  assert.equal(startingPracticeLives, 6);
  assert.equal(createPracticeRound("a", 1).lives, startingPracticeLives);
  for (const [judgment, penalty] of [
    ["early", 1],
    ["late", 1],
    ["good", 0],
    ["great", 0],
    ["perfect", 0],
    ["miss", 2],
  ]) {
    assert.equal(practiceLifePenalty(true, judgment), penalty);
    assert.equal(
      practiceLifePenalty(false, judgment),
      2,
      "wrong letters never stack timing and failure penalties",
    );
  }
});

test("correct practice input updates lives and points from the same timing grade", () => {
  for (const [judgment, points, penalty] of [
    ["early", -5, 1],
    ["late", -5, 1],
    ["good", 20, 0],
    ["great", 35, 0],
    ["perfect", 50, 0],
  ]) {
    const initial = start();
    const next = resolvePractice(initial, [], ["a"], "f", [judgment]);
    assert.equal(next.points, points);
    assert.equal(next.lives, startingPracticeLives - penalty);
    assert.equal(next.correct, 1);
    assert.equal(next.perfectHits, judgment === "perfect" ? 1 : 0);
    assert.equal(
      initial.lives,
      startingPracticeLives,
      "resolution does not mutate the original round",
    );
  }
});

test("wrong input loses exactly two lives and fifteen points at every timing grade", () => {
  for (const judgment of ["early", "late", "good", "great", "perfect"]) {
    const next = resolvePractice(start(), [], ["z"], "f", [judgment]);
    assert.equal(next.points, -15);
    assert.equal(next.lives, startingPracticeLives - 2);
    assert.equal(next.wrong, 1);
    assert.equal(next.missed, 0);
  }
});

test("expiry and mixed batched input each deduct lives once for their own results", () => {
  const next = resolvePractice(start(), [10], ["s", "z", "f"], "f", [
    "perfect",
    "early",
    "late",
  ]);
  assert.equal(next.missed, 1);
  assert.equal(next.correct, 2);
  assert.equal(next.wrong, 1);
  assert.equal(next.firstLetterId, 14);
  assert.equal(next.points, 15);
  assert.equal(next.lives, 1);
  assert.equal(resolvePractice(next, [10, 11, 12, 13], [], "f"), next);
});

test("duplicate and stale expiry IDs cannot deduct lives for resolved targets", () => {
  const typed = resolvePractice(start(), [], ["z"], "f", ["early"]);
  assert.equal(typed.lives, startingPracticeLives - 2);
  assert.equal(resolvePractice(typed, [10, 10], [], "f"), typed);
  const expired = resolvePractice(start(), [10, 10, 11, 11], [], "f");
  assert.equal(expired.missed, 2);
  assert.equal(expired.lives, startingPracticeLives - 4);
  assert.equal(expired.points, -30);
  assert.equal(resolvePractice(expired, [10, 11], [], "f"), expired);
});

test("zero lives preserves the fatal result and ignores further input and expiry", () => {
  const initial = { ...start(), lives: 1 };
  const failed = resolvePractice(initial, [], ["z"], "f", ["perfect"]);
  assert.equal(failed.lives, 0);
  assert.equal(failed.points, -15);
  const expired = resolvePractice(failed, [11], [], "f");
  assert.equal(expired, failed);
  const correct = resolvePractice(expired, [], ["d"], "f", ["perfect"]);
  assert.equal(correct, failed);
  assert.equal(correct.points, -15);
  assert.equal(correct.firstLetterId, 11);
  const fresh = createPracticeRound(
    "f",
    3,
    correct.firstLetterId + correct.letters.length,
  );
  assert.equal(fresh.lives, startingPracticeLives);
  assert.equal(fresh.points, 0);
});

test("batched input stops immediately after a wrong letter exhausts lives", () => {
  const initial = { ...start(), lives: 3 };
  const next = resolvePractice(initial, [], ["a", "z", "d"], "f", [
    "early",
    "perfect",
    "perfect",
  ]);
  assert.equal(next.lives, 0);
  assert.equal(next.points, -20);
  assert.equal(next.correct, 1);
  assert.equal(next.wrong, 1);
  assert.equal(next.firstLetterId, 12);
  assert.deepEqual(next.letters, ["d", "f", "f"]);
  assert.equal(next.lastCorrect, false);
});

test("a fatal early or late correct hit ignores trailing input and keeps its own result", () => {
  for (const judgment of ["early", "late"]) {
    const next = resolvePractice(
      { ...start(), lives: 1 },
      [],
      ["a", "s"],
      "f",
      [judgment, "perfect"],
    );
    assert.equal(next.lives, 0);
    assert.equal(next.points, -5);
    assert.equal(next.correct, 1);
    assert.equal(next.wrong, 0);
    assert.equal(next.firstLetterId, 11);
    assert.equal(next.lastCorrect, true);
  }
});

test("fatal delayed expiry ignores remaining expired targets and all accompanying input", () => {
  const next = resolvePractice(
    { ...start(), lives: 3 },
    [10, 11, 12],
    ["d"],
    "f",
    ["perfect"],
  );
  assert.equal(next.lives, 0);
  assert.equal(next.missed, 2);
  assert.equal(next.correct + next.wrong, 0);
  assert.equal(next.points, -30);
  assert.equal(next.firstLetterId, 12);
  assert.deepEqual(next.letters, ["d", "f", "f"]);
  assert.equal(next.lastCorrect, null);
});

test("a no-op returns the same round without generating replacement letters", () => {
  const initial = start();
  const random = mock.method(Math, "random", () => {
    throw new Error("No-op must not generate letters");
  });
  try {
    assert.equal(resolvePractice(initial, [], [], "f"), initial);
    assert.equal(resolvePractice(initial, [9, 11, 12, 999], [], "f"), initial);
    assert.equal(random.mock.callCount(), 0);
  } finally {
    random.mock.restore();
  }
});

test("expiry stops at the first unexpired target and cannot expire new replacements", () => {
  const partial = resolvePractice(start(), [10, 12, 999], [], "f");
  assert.equal(partial.missed, 1);
  assert.equal(partial.firstLetterId, 11);
  assert.deepEqual(partial.letters, ["s", "d", "f"]);
  assert.equal(partial.lastCorrect, null);
  assert.equal(resolvePractice(partial, [12], [], "f"), partial);
  const full = resolvePractice(start(), [10, 11, 12, 13, 14], [], "f");
  assert.equal(full.missed, 3);
  assert.equal(full.firstLetterId, 13);
  assert.deepEqual(full.letters, ["f", "f", "f"]);
});

test("oversized input batches preserve replacement order, scoring, and the original round", () => {
  const initial = {
    ...createPracticeRound("a", 3, 10),
    letters: ["a", "b", "c"],
  };
  const original = structuredClone(initial);
  // Expiry draws d, then each input draws a, b, c, d, a, b in that order.
  const draws = [0.9, 0.1, 0.3, 0.6, 0.8, 0, 0.4];
  let drawIndex = 0;
  const random = mock.method(Math, "random", () => {
    assert.ok(
      drawIndex < draws.length,
      "exactly one replacement per resolved target",
    );
    return draws[drawIndex++];
  });
  try {
    const next = resolvePractice(
      initial,
      [10],
      ["b", "z", "d", "a", "b", "c"],
      "abcd",
      ["perfect", "early", "late", "good", "great", "perfect"],
    );
    assert.equal(random.mock.callCount(), 7);
    assert.deepEqual(next.letters, ["d", "a", "b"]);
    assert.equal(next.firstLetterId, 17);
    assert.equal(next.correct, 5);
    assert.equal(next.wrong, 1);
    assert.equal(next.missed, 1);
    assert.equal(next.points, 120);
    assert.equal(next.lives, 1);
    assert.equal(next.lastCorrect, true);
    assert.deepEqual(initial, original);
    assert.notEqual(next.letters, initial.letters);
  } finally {
    random.mock.restore();
  }
});

test("an initially empty queue still replenishes and resolves subsequent batched input", () => {
  const next = resolvePractice(
    createPracticeRound("a", 0, 5),
    [],
    ["z", "a", "z"],
    "a",
    ["perfect", "good", "early"],
  );
  assert.deepEqual(next.letters, ["a"]);
  assert.equal(next.firstLetterId, 8);
  assert.equal(next.correct, 1);
  assert.equal(next.wrong, 2);
  assert.equal(next.points, -10);
  assert.equal(next.lives, 2);
  assert.equal(next.lastCorrect, false);
});

test("only correct perfect hits increment the round's perfect counter", () => {
  const initial = start();
  assert.equal(initial.perfectHits, 0);
  const next = resolvePractice(initial, [], ["a", "z", "d"], "f", [
    "perfect",
    "perfect",
    "great",
  ]);
  assert.equal(next.correct, 2);
  assert.equal(next.wrong, 1);
  assert.equal(next.perfectHits, 1);
  assert.equal(initial.perfectHits, 0);
  const another = resolvePractice(next, [], ["f"], "f", ["perfect"]);
  assert.equal(another.perfectHits, 2);
  assert.equal(
    resolvePractice(another, [another.firstLetterId], [], "f").perfectHits,
    2,
  );
});

test("perfects count individually in a batch, including before a final wrong letter", () => {
  const next = resolvePractice(start(), [], ["a", "s", "z"], "f", [
    "perfect",
    "perfect",
    "perfect",
  ]);
  assert.equal(next.perfectHits, 2);
  assert.equal(next.lastCorrect, false);
  assert.equal(next.points, 85);
});

test("perfects after fatal input or expiry are ignored and new rounds reset the count", () => {
  const fatal = resolvePractice(
    { ...start(), lives: 2 },
    [],
    ["a", "z", "d"],
    "f",
    ["perfect", "perfect", "perfect"],
  );
  assert.equal(fatal.perfectHits, 1);
  assert.equal(fatal.correct, 1);
  assert.equal(fatal.lives, 0);
  assert.equal(resolvePractice(fatal, [], ["d"], "f", ["perfect"]), fatal);
  const expired = resolvePractice({ ...start(), lives: 1 }, [10], ["s"], "f", [
    "perfect",
  ]);
  assert.equal(expired.perfectHits, 0);
  const fresh = createPracticeRound(
    "a",
    3,
    fatal.firstLetterId + fatal.letters.length,
  );
  assert.equal(fresh.perfectHits, 0);
});
