import assert from "node:assert/strict";
import test from "node:test";
import { loadRuleModule } from "../scripts/load-typescript.mjs";

const { scoreAttempt } = await loadRuleModule("scoring");
const { createPracticeRound, resolvePractice } =
  await loadRuleModule("practiceRound");
const { createMusicRound, judgeMusicKey, expireMusicNotes, releaseMusicKey } =
  await loadRuleModule("musicRound");
const rewards = [
  ["early", -5],
  ["late", -5],
  ["good", 20],
  ["great", 35],
  ["perfect", 50],
];

test("all reward tiers require the correct letter; misses and wrong letters cost 15", () => {
  for (const [judgment, points] of rewards) {
    assert.equal(scoreAttempt(true, judgment), points);
    assert.equal(scoreAttempt(false, judgment), -15);
  }
  assert.equal(scoreAttempt(true, "miss"), -15);
  assert.equal(scoreAttempt(false, "miss"), -15);
});

test("practice applies each letter's own timing reward, including batched input", () => {
  const state = createPracticeRound("a", 5);
  const next = resolvePractice(
    state,
    [],
    ["a", "a", "a", "a", "a"],
    "a",
    rewards.map(([judgment]) => judgment),
  );
  assert.equal(next.points, 95);
  assert.equal(next.correct, 5);
  assert.equal(state.points, 0);
});

test("practice allows negative scores and expiry cannot penalize an answered ID twice", () => {
  let state = resolvePractice(createPracticeRound("a", 2), [], ["z"], "a", [
    "perfect",
  ]);
  assert.equal(state.points, -15);
  assert.equal(resolvePractice(state, [0], [], "a"), state);
  state = resolvePractice(state, [1], [], "a");
  assert.equal(state.points, -30);
  assert.equal(resolvePractice(state, [1], [], "a"), state);
});

test("each music timing band yields its specified tap reward", () => {
  for (const [offset, points] of [
    [-0.14, -5],
    [0.14, -5],
    [0.1, 20],
    [0.06, 35],
    [0, 50],
  ]) {
    const initial = createMusicRound([{ id: 0, hitTime: 1 }], "a");
    const hit = judgeMusicKey(initial, "a", 1 + offset);
    assert.equal(hit.points, points);
    const finished = expireMusicNotes(hit, 2);
    assert.equal(finished.points, points);
    assert.equal(expireMusicNotes(finished, 3), finished);
  }
});

test("wrong music notes and unanswered notes each receive one resolution penalty", () => {
  const initial = createMusicRound([{ id: 0, hitTime: 1 }], "a");
  const wrong = judgeMusicKey(initial, "z", 1);
  assert.equal(wrong.points, -15);
  assert.equal(expireMusicNotes(wrong, 2).points, -15);
  const missed = expireMusicNotes(initial, 2);
  assert.equal(missed.points, -15);
  assert.equal(expireMusicNotes(missed, 3), missed);
});

test("a successful hold pays its initial timing reward once, at completion", () => {
  const initial = createMusicRound([{ id: 0, hitTime: 1, endTime: 3 }], "a");
  const holding = judgeMusicKey(initial, "a", 1.06);
  assert.equal(holding.points, 0);
  assert.equal(holding.pendingHoldPoints[0], 35);
  assert.equal(expireMusicNotes(holding, 2).points, 0);
  const done = releaseMusicKey(holding, "a", 3);
  assert.equal(done.points, 35);
  assert.equal(done.pendingHoldPoints[0], null);
  assert.equal(releaseMusicKey(done, "a", 4), done);
});

test("early release discards the pending reward and penalizes only once", () => {
  const holding = judgeMusicKey(
    createMusicRound([{ id: 0, hitTime: 1, endTime: 3 }], "a"),
    "a",
    1,
  );
  const failed = releaseMusicKey(holding, "a", 2);
  assert.equal(failed.points, -15);
  assert.equal(failed.pendingHoldPoints[0], null);
  assert.equal(releaseMusicKey(failed, "a", 2.1), failed);
  assert.equal(expireMusicNotes(failed, 4).points, -15);
});

test("new rounds reset score and out-of-window input never earns a timing reward", () => {
  assert.equal(createPracticeRound("a", 2).points, 0);
  const initial = createMusicRound([{ id: 0, hitTime: 1 }], "a");
  assert.equal(initial.points, 0);
  const early = judgeMusicKey(initial, "a", 0.5);
  assert.equal(early.points, -15);
  assert.equal(early.results[0], "pending");
});
