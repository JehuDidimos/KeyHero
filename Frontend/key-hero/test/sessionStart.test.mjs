import assert from "node:assert/strict";
import test from "node:test";
import { loadRuleModule } from "../scripts/load-typescript.mjs";

const { sampleCountIn } = await loadRuleModule("sessionStart");
const { rainPacing } = await loadRuleModule("rainPacing");
const { scheduleBeatWindow } = await loadRuleModule("metronome");
const { createPracticeTempo } = await loadRuleModule("practiceTempo");

test("every difficulty counts four beats at its own BPM and reaches zero at Go", () => {
  for (const { bpm } of Object.values(rainPacing)) {
    const origin = 1080;
    const beatMs = 60000 / bpm;
    assert.equal(sampleCountIn(origin - 80, origin, bpm).remaining, 4);
    for (let beat = 0; beat < 4; beat++) {
      assert.equal(
        sampleCountIn(origin + (beat + 0.1) * beatMs, origin, bpm).remaining,
        4 - beat,
      );
    }
    const go = sampleCountIn(origin + beatMs * 4, origin, bpm);
    assert.ok(Math.abs(go.time) < 1e-10);
    assert.equal(go.remaining, 0);
    assert.equal(sampleCountIn(origin + beatMs * 5, origin, bpm).remaining, 0);
  }
});

test("the metronome counts in four kicks, accents the fourth, and continues through Go", () => {
  let cursor = null;
  const beats = [];
  for (let now = 0; now < 2200; now += 25) {
    const time = sampleCountIn(now, 80, 120).time;
    const result = scheduleBeatWindow(time, createPracticeTempo(120), cursor);
    cursor = result.nextBeat;
    beats.push(...result.beats);
  }
  assert.deepEqual(
    beats.map(({ index }) => index),
    [-4, -3, -2, -1, 0],
  );
  assert.deepEqual(
    beats.filter(({ accent }) => accent).map(({ index }) => index),
    [-1],
  );
});
