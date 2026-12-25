import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(
  new URL("../src/game/rainPacing.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext },
});
const {
  sampleFall,
  rainPacing,
  resolvePacing,
  travelBeats,
  nextPracticeSpawn,
} = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);
const pacing = {
  travelDuration: 2,
  spawnInterval: 1,
  landingGlowDuration: 0.2,
};

test("a tap lands on its beat and has no tail at any point", () => {
  assert.equal(sampleFall(2.99, 5, pacing).visible, false);
  assert.equal(sampleFall(3, 5, pacing).progress, 0);
  assert.equal(sampleFall(4, 5, pacing).progress, 0.5);
  assert.equal(sampleFall(5, 5, pacing).progress, 1);
  for (const time of [2, 3, 4, 5, 5.1, 6])
    assert.equal(sampleFall(time, 5, pacing).tailRemaining, 0);
});

test("a hold's tail represents its duration and feeds into the target until endTime", () => {
  assert.equal(sampleFall(4, 5, pacing, 7, 400).tailRemaining, 400);
  assert.equal(sampleFall(5, 5, pacing, 7, 400, true).landingGlow, 1);
  assert.equal(sampleFall(5, 5, pacing, 7, 400, false).landingGlow, 0);
  assert.equal(sampleFall(6, 5, pacing, 7, 400).tailRemaining, 200);
  assert.equal(sampleFall(6, 5, pacing, 7, 400).progress, 1);
  assert.equal(sampleFall(7, 5, pacing, 7, 400).tailRemaining, 0);
  assert.equal(sampleFall(7.21, 5, pacing, 7, 400).visible, false);
});

test("hold length scales with the viewport and travel duration without changing release time", () => {
  assert.equal(sampleFall(6, 5, pacing, 7, 800).tailRemaining, 400);
  assert.equal(
    sampleFall(6, 5, { ...pacing, travelDuration: 4 }, 7, 800).tailRemaining,
    200,
  );
  assert.equal(sampleFall(7, 5, pacing, 7, 800).tailRemaining, 0);
});

test("backward seeking restores a hold tail and paused sampling does not consume it", () => {
  const halfway = sampleFall(6, 5, pacing, 7, 400);
  sampleFall(100, 5, pacing, 7, 400);
  assert.deepEqual(sampleFall(6, 5, pacing, 7, 400), halfway);
  assert.equal(sampleFall(4, 5, pacing, 7, 400).tailRemaining, 400);
});

test("all BLUE slots are taps with zero tails, including at arrival", async () => {
  const map = JSON.parse(
    await readFile(new URL("../src/charts/blue.json", import.meta.url), "utf8"),
  );
  assert.equal(map.version, 2);
  for (const beat of map.beats) {
    assert.equal(beat.endTime, undefined);
    for (const time of [beat.hitTime - 1, beat.hitTime, beat.hitTime + 0.1]) {
      assert.equal(
        sampleFall(time, beat.hitTime, pacing, beat.endTime, 600).tailRemaining,
        0,
      );
    }
  }
});

test("harder difficulties have shorter travel times and practice spawn intervals", () => {
  const levels = Object.values(rainPacing).map((settings) =>
    resolvePacing(settings),
  );
  for (let i = 1; i < levels.length; i++) {
    assert.ok(levels[i].travelDuration < levels[i - 1].travelDuration);
    assert.ok(levels[i].spawnInterval < levels[i - 1].spawnInterval);
  }
});

test("default beat configuration uses whole beats for metronome-aligned practice pacing", () => {
  const expected = {
    easy: [8 / 3, 4 / 3],
    medium: [2.4, 1.2],
    hard: [24 / 11, 12 / 11],
    extreme: [2, 1],
  };
  for (const [level, values] of Object.entries(expected)) {
    const actual = resolvePacing(rainPacing[level]);
    assert.ok(Math.abs(actual.travelDuration - values[0]) < 1e-12);
    assert.ok(Math.abs(actual.spawnInterval - values[1]) < 1e-12);
    assert.equal(actual.landingGlowDuration, 0.2);
  }
});

test("late replenishment snaps onto the practice grid instead of shifting the beat phase", () => {
  for (const settings of Object.values(rainPacing)) {
    const resolved = resolvePacing(settings);
    const spawn = nextPracticeSpawn(7.123, 2, resolved.spawnInterval);
    const arrival = spawn + resolved.travelDuration;
    assert.ok(spawn >= 7.123);
    assert.ok(
      Math.abs(
        arrival / (60 / settings.bpm) -
          Math.round(arrival / (60 / settings.bpm)),
      ) < 1e-9,
    );
  }
  assert.equal(nextPracticeSpawn(0, 0, 1.5), 0);
  assert.equal(nextPracticeSpawn(0.1, 3, 1.5), 3);
});

test("BPM converts beats to seconds; doubling BPM halves travel and spawn durations", () => {
  const settings = { bpm: 120, spawnEveryBeats: 2 };
  assert.deepEqual(resolvePacing(settings), {
    travelDuration: 2,
    spawnInterval: 1,
    landingGlowDuration: 0.2,
  });
  assert.deepEqual(resolvePacing(settings, 60), {
    travelDuration: 4,
    spawnInterval: 2,
    landingGlowDuration: 0.2,
  });
});

test("song base BPM changes travel speed without moving a scheduled note's arrival", () => {
  const songPacing = resolvePacing(rainPacing.medium, 142);
  const hitTime = 10.880282;
  assert.ok(Math.abs(songPacing.travelDuration - (4 * 60) / 142) < 1e-12);
  assert.equal(sampleFall(hitTime, hitTime, songPacing).progress, 1);
  assert.ok(
    Math.abs(
      sampleFall(hitTime - songPacing.travelDuration / 2, hitTime, songPacing)
        .progress - 0.5,
    ) < 1e-12,
  );
});

test("invalid BPM and beat settings are rejected", () => {
  for (const bpm of [0, -1, NaN, Infinity])
    assert.throws(() => resolvePacing(rainPacing.easy, bpm), /BPM/);
  for (const value of [0, -1, NaN, Infinity]) {
    assert.throws(
      () => resolvePacing({ bpm: value, spawnEveryBeats: 1 }),
      /BPM/,
    );
    assert.throws(
      () => resolvePacing({ bpm: 120, spawnEveryBeats: value }),
      /Beat/,
    );
  }
});

test("every difficulty travels four beats and keeps the configured two-beat spawn spacing", () => {
  assert.equal(travelBeats, 4);
  for (const settings of Object.values(rainPacing)) {
    const pacing = resolvePacing(settings);
    assert.ok(
      Math.abs(pacing.travelDuration / (60 / settings.bpm) - 4) < 1e-12,
    );
    assert.equal(settings.spawnEveryBeats, 2);
  }
});

test("song BPM overrides practice difficulty tempo consistently", () => {
  const values = Object.values(rainPacing).map((settings) =>
    resolvePacing(settings, 142),
  );
  assert.ok(
    values.every((value) => value.travelDuration === values[0].travelDuration),
  );
  assert.ok(Math.abs(values[0].travelDuration - 240 / 142) < 1e-12);
});
