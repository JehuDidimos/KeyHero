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
const { createPracticeTempo } = await loadRuleModule("practiceTempo");
const { samplePracticeFall } = await loadRuleModule("practiceMotion");
const tempo = createPracticeTempo(100);
const scheduling = { tempo, spawnEveryBeats: 2 };

test("viewport growth retains target objects and deadlines; shrink never retimes targets", () => {
  const round = createPracticeRound("a", 2);
  const schedule = initializePracticeSchedule(round, scheduling);
  const grown = replenishPracticeSchedule(
    schedule,
    { ...round, letters: ["a", "a", "a", "a"] },
    0.7,
    scheduling,
  );
  assert.equal(grown.targets[0], schedule.targets[0]);
  assert.equal(grown.targets[1], schedule.targets[1]);
  assert.equal(grown.targets[2].hitTimeSeconds, 4.8);
  const shrunk = replenishPracticeSchedule(grown, round, 100, scheduling);
  assert.deepEqual(shrunk.targets, schedule.targets);
});

test("delayed expiry and input resolve each target once while replenishment stays on the beat grid", () => {
  const round = createPracticeRound("a", 3);
  const schedule = initializePracticeSchedule(round, scheduling);
  const now = schedule.targets[1].hitTimeSeconds + 0.4;
  const expired = expiredPracticeTargets(schedule, now);
  const next = resolvePractice(round, expired, ["a"], "a", ["perfect"]);
  assert.equal(next.missed, 2);
  assert.equal(next.correct, 1);
  assert.equal(resolvePractice(next, expired, [], "a"), next);
  const replenished = replenishPracticeSchedule(
    schedule,
    next,
    now,
    scheduling,
  );
  assert.equal(replenished.targets[0].id, 3);
  assert.ok(replenished.targets[0].spawnBeat >= tempo.beatAtTime(now));
  assert.ok(
    replenished.targets.every(
      (target) =>
        target.spawnBeat % 2 === 0 && target.hitBeat - target.spawnBeat === 4,
    ),
  );
});

test("restart creates a fresh schedule whose IDs reject old expiry results", () => {
  const round = createPracticeRound("a", 3);
  const old = initializePracticeSchedule(round, scheduling);
  const restarted = createPracticeRound(
    "a",
    3,
    round.firstLetterId + round.letters.length,
  );
  const fresh = initializePracticeSchedule(restarted, scheduling);
  assert.equal(fresh.targets[0].hitTimeSeconds, 2.4);
  assert.equal(
    resolvePractice(restarted, expiredPracticeTargets(old, 100), [], "a"),
    restarted,
  );
});

test("sampling different rendering geometry cannot change scheduled deadlines or expiry", () => {
  const schedule = initializePracticeSchedule(
    createPracticeRound("a", 2),
    scheduling,
  );
  const before = structuredClone(schedule);
  const target = schedule.targets[0];
  for (const distance of [0, 240, 1024]) {
    const sample = samplePracticeFall(
      target.hitTimeSeconds,
      target,
      tempo,
      0.2,
    );
    assert.equal(sample.progress * distance, distance);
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

test("targets scheduled ahead of a tempo increase retain their deadlines during late replenishment", () => {
  const round = createPracticeRound("a", 12);
  const schedule = initializePracticeSchedule(round, scheduling);
  const crossing = schedule.targets[7];
  assert.equal(crossing.spawnBeat, 14);
  assert.equal(crossing.hitBeat, 18);
  assert.ok(crossing.hitTimeSeconds > 10);
  assert.ok(
    crossing.hitTimeSeconds < 10.8,
    "the deadline already includes the faster tempo after ten seconds",
  );
  const grown = replenishPracticeSchedule(
    schedule,
    { ...round, letters: [...round.letters, "a"] },
    10.1,
    scheduling,
  );
  for (let index = 0; index < schedule.targets.length; index++)
    assert.equal(grown.targets[index], schedule.targets[index]);
  assert.equal(
    expiredPracticeTargets(grown, crossing.hitTimeSeconds + 0.399).includes(
      crossing.id,
    ),
    false,
  );
  assert.equal(
    expiredPracticeTargets(grown, crossing.hitTimeSeconds + 0.4).includes(
      crossing.id,
    ),
    true,
  );
});

test("practice motion follows beat progress continuously through tempo changes", () => {
  const schedule = initializePracticeSchedule(
    createPracticeRound("a", 12),
    scheduling,
  );
  const target = schedule.targets[7];
  const before = structuredClone(target);
  const sample = (time) => samplePracticeFall(time, target, tempo, 0.2);
  assert.equal(
    sample(tempo.timeAtBeat(target.spawnBeat) - 0.01).visible,
    false,
  );
  assert.equal(sample(tempo.timeAtBeat(target.spawnBeat)).progress, 0);
  assert.equal(sample(tempo.timeAtBeat(target.spawnBeat + 2)).progress, 0.5);
  assert.ok(
    Math.abs(sample(10.000001).progress - sample(9.999999).progress) < 0.00001,
  );
  assert.equal(sample(target.hitTimeSeconds).progress, 1);
  assert.equal(sample(target.hitTimeSeconds).landingGlow, 1);
  assert.equal(sample(target.hitTimeSeconds + 0.21).landingGlow, 0);
  assert.equal(sample(target.hitTimeSeconds).tailRemaining, 0);
  assert.deepEqual(target, before);
});

test("late replenishment stays on the beat grid at the 180 BPM cap", () => {
  const round = createPracticeRound("a", 3);
  const initial = initializePracticeSchedule(round, scheduling);
  const next = { ...round, firstLetterId: 100 };
  const schedule = replenishPracticeSchedule(initial, next, 1000, scheduling);
  assert.equal(tempo.bpmAtTime(1000), 180);
  assert.ok(schedule.targets[0].spawnBeat >= tempo.beatAtTime(1000));
  assert.ok(
    Math.abs(
      schedule.targets[1].hitTimeSeconds -
        schedule.targets[0].hitTimeSeconds -
        2 / 3,
    ) < 1e-9,
  );
  assert.ok(
    Math.abs(
      schedule.targets[0].hitTimeSeconds -
        tempo.timeAtBeat(schedule.targets[0].spawnBeat) -
        4 / 3,
    ) < 1e-9,
  );
});

test("invalid spawn spacing is rejected", () => {
  for (const spawnEveryBeats of [0, -1, Infinity, NaN])
    assert.throws(
      () =>
        initializePracticeSchedule(createPracticeRound("a", 1), {
          tempo,
          spawnEveryBeats,
        }),
      /spacing/,
    );
});
