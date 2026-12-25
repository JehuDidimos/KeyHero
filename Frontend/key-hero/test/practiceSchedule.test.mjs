import assert from "node:assert/strict";
import test from "node:test";
import { loadRuleModule } from "../scripts/load-typescript.mjs";

const {
  initializePracticeSchedule,
  replenishPracticeSchedule,
  expiredPracticeTargets,
} = await loadRuleModule("practiceSchedule");
const { createPracticeRound, resolvePractice } =
  await loadRuleModule("practiceRound");
const { resolvePacing, rainPacing, sampleFall } =
  await loadRuleModule("rainPacing");
const pacing = resolvePacing(rainPacing.medium);

test("viewport growth retains target objects and deadlines; shrink never retimes targets", () => {
  const round = createPracticeRound("a", 2);
  const schedule = initializePracticeSchedule(round, pacing);
  const grown = replenishPracticeSchedule(
    schedule,
    { ...round, letters: ["a", "a", "a", "a"] },
    0.7,
    pacing,
  );
  assert.equal(grown.targets[0], schedule.targets[0]);
  assert.equal(grown.targets[1], schedule.targets[1]);
  assert.equal(
    grown.targets[2].hitTimeSeconds,
    pacing.travelDuration + 2 * pacing.spawnInterval,
  );
  const shrunk = replenishPracticeSchedule(grown, round, 100, pacing);
  assert.deepEqual(shrunk.targets, schedule.targets);
});

test("delayed expiry and input resolve each target once while replenishment stays on the beat grid", () => {
  const round = createPracticeRound("a", 3);
  const schedule = initializePracticeSchedule(round, pacing);
  const now = schedule.targets[1].hitTimeSeconds + 0.4;
  const expired = expiredPracticeTargets(schedule, now);
  const next = resolvePractice(round, expired, ["a"], "a", ["perfect"]);
  assert.equal(next.missed, 2);
  assert.equal(next.correct, 1);
  assert.equal(resolvePractice(next, expired, [], "a"), next);
  const replenished = replenishPracticeSchedule(schedule, next, now, pacing);
  assert.equal(replenished.targets[0].id, 3);
  assert.ok(
    replenished.targets[0].hitTimeSeconds >= now + pacing.travelDuration,
  );
  assert.ok(
    Math.abs(
      (replenished.targets[0].hitTimeSeconds - pacing.travelDuration) /
        pacing.spawnInterval -
        Math.round(
          (replenished.targets[0].hitTimeSeconds - pacing.travelDuration) /
            pacing.spawnInterval,
        ),
    ) < 1e-9,
  );
});

test("restart creates a fresh schedule whose IDs reject old expiry results", () => {
  const round = createPracticeRound("a", 3);
  const old = initializePracticeSchedule(round, pacing);
  const restarted = createPracticeRound(
    "a",
    3,
    round.firstLetterId + round.letters.length,
  );
  const fresh = initializePracticeSchedule(restarted, pacing);
  assert.equal(fresh.targets[0].hitTimeSeconds, pacing.travelDuration);
  assert.equal(
    resolvePractice(restarted, expiredPracticeTargets(old, 100), [], "a"),
    restarted,
  );
});

test("sampling different rendering geometry cannot change scheduled deadlines or expiry", () => {
  const schedule = initializePracticeSchedule(
    createPracticeRound("a", 2),
    pacing,
  );
  const before = structuredClone(schedule);
  const target = schedule.targets[0];
  for (const distance of [0, 240, 1024]) {
    sampleFall(
      target.hitTimeSeconds,
      target.hitTimeSeconds,
      pacing,
      undefined,
      distance,
    );
  }
  assert.deepEqual(schedule, before);
  assert.deepEqual(
    expiredPracticeTargets(schedule, target.hitTimeSeconds + 0.399),
    [],
  );
  assert.deepEqual(
    expiredPracticeTargets(schedule, target.hitTimeSeconds + 0.4),
    [target.id],
  );
});
