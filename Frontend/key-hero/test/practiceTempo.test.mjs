import assert from "node:assert/strict";
import test from "node:test";
import { loadRuleModule } from "../scripts/load-typescript.mjs";

const { createPracticeTempo } = await loadRuleModule("practiceTempo");
const { rainPacing } = await loadRuleModule("rainPacing");
const near = (actual, expected) =>
  assert.ok(
    Math.abs(actual - expected) < 1e-9,
    `${actual} should equal ${expected}`,
  );

test("practice gains two BPM every ten seconds and remains at 180", () => {
  const tempo = createPracticeTempo(100);
  for (const [seconds, bpm] of [
    [-20, 100],
    [0, 100],
    [9.999, 100],
    [10, 102],
    [19.999, 102],
    [20, 104],
    [399.999, 178],
    [400, 180],
    [401, 180],
    [3600, 180],
  ]) {
    assert.equal(tempo.bpmAtTime(seconds), bpm);
  }
});

test("beat positions remain continuous and count-in uses the starting BPM", () => {
  const tempo = createPracticeTempo(100);
  near(tempo.beatAtTime(-2.4), -4);
  near(tempo.timeAtBeat(-4), -2.4);
  near(tempo.beatAtTime(0), 0);
  near(tempo.beatAtTime(10), 100 / 6);
  near(tempo.beatAtTime(20), 100 / 6 + 17);
  near(tempo.beatAtTime(10) - tempo.beatAtTime(10 - 1e-6), (100 / 60) * 1e-6);
  near(tempo.beatAtTime(10 + 1e-6) - tempo.beatAtTime(10), (102 / 60) * 1e-6);
});

test("beat/time conversions round-trip across every difficulty's increases and cap", () => {
  for (const { bpm } of Object.values(rainPacing)) {
    const tempo = createPracticeTempo(bpm);
    const capTimeSeconds = Math.ceil((180 - bpm) / 2) * 10;
    for (let time = -10; time <= capTimeSeconds + 100; time += 0.37) {
      near(tempo.timeAtBeat(tempo.beatAtTime(time)), time);
      assert.ok(tempo.bpmAtTime(time) <= 180);
    }
    near(
      tempo.timeAtBeat(tempo.beatAtTime(capTimeSeconds) + 300),
      capTimeSeconds + 100,
    );
  }
});

test("non-divisible starting BPM reaches the cap without exceeding it", () => {
  const tempo = createPracticeTempo(179);
  assert.equal(tempo.bpmAtTime(9.999), 179);
  assert.equal(tempo.bpmAtTime(10), 180);
  assert.equal(createPracticeTempo(200).bpmAtTime(0), 180);
});

test("invalid starting tempos and nonfinite positions are rejected", () => {
  for (const bpm of [0, -1, NaN, Infinity])
    assert.throws(() => createPracticeTempo(bpm), /BPM/);
  const tempo = createPracticeTempo(100);
  for (const value of [NaN, Infinity, -Infinity]) {
    assert.throws(() => tempo.bpmAtTime(value), /finite/);
    assert.throws(() => tempo.beatAtTime(value), /finite/);
    assert.throws(() => tempo.timeAtBeat(value), /finite/);
  }
});
