import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("./src/components/interfaces/rainPacing.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { sampleFall, rainPacing } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
const pacing = { travelDuration: 2, spawnInterval: 1, landingGlowDuration: 0.2 };

test("a tap lands on its beat and has no tail at any point", () => {
  assert.equal(sampleFall(2.99, 5, pacing).visible, false);
  assert.equal(sampleFall(3, 5, pacing).progress, 0);
  assert.equal(sampleFall(4, 5, pacing).progress, 0.5);
  assert.equal(sampleFall(5, 5, pacing).progress, 1);
  for (const time of [2, 3, 4, 5, 5.1, 6]) assert.equal(sampleFall(time, 5, pacing).tailRemaining, 0);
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
  assert.equal(sampleFall(6, 5, { ...pacing, travelDuration: 4 }, 7, 800).tailRemaining, 200);
  assert.equal(sampleFall(7, 5, pacing, 7, 800).tailRemaining, 0);
});

test("backward seeking restores a hold tail and paused sampling does not consume it", () => {
  const halfway = sampleFall(6, 5, pacing, 7, 400);
  sampleFall(100, 5, pacing, 7, 400);
  assert.deepEqual(sampleFall(6, 5, pacing, 7, 400), halfway);
  assert.equal(sampleFall(4, 5, pacing, 7, 400).tailRemaining, 400);
});

test("all BLUE slots are taps with zero tails, including at arrival", async () => {
  const map = JSON.parse(await readFile(new URL("./src/beatmaps/blue.json", import.meta.url), "utf8"));
  assert.equal(map.version, 2);
  for (const beat of map.beats) {
    assert.equal(beat.endTime, undefined);
    for (const time of [beat.hitTime - 1, beat.hitTime, beat.hitTime + 0.1]) {
      assert.equal(sampleFall(time, beat.hitTime, pacing, beat.endTime, 600).tailRemaining, 0);
    }
  }
});

test("harder difficulties have shorter travel times and practice spawn intervals", () => {
  const levels = Object.values(rainPacing);
  for (let i = 1; i < levels.length; i++) {
    assert.ok(levels[i].travelDuration < levels[i - 1].travelDuration);
    assert.ok(levels[i].spawnInterval < levels[i - 1].spawnInterval);
  }
});
