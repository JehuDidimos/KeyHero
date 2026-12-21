import assert from "node:assert/strict";
import test from "node:test";
import { loadRuleModule } from "./scripts/load-typescript.mjs";

const { scheduleBeatWindow, createKick } = await loadRuleModule("metronome");

test("120 BPM schedules half-second beats, with accents only on each fourth beat", () => {
  let cursor = null;
  const beats = [];
  for (let time = 0; time < 4; time += 0.025) {
    const window = scheduleBeatWindow(time, 120, cursor);
    beats.push(...window.beats);
    cursor = window.nextBeat;
  }
  assert.equal(new Set(beats.map((beat) => beat.index)).size, beats.length);
  for (const beat of beats) assert.equal(beat.time, beat.index * 0.5);
  assert.deepEqual(beats.filter((beat) => beat.accent).map((beat) => beat.index), [3, 7]);
});

test("a delayed scheduler skips old beats without replaying a burst", () => {
  const window = scheduleBeatWindow(10.4, 120, 1);
  assert.deepEqual(window.beats.map((beat) => beat.time), [10.5]);
  assert.equal(window.nextBeat, 22);
});

test("resume or restart can establish a new cursor from the shared practice clock", () => {
  assert.equal(scheduleBeatWindow(0, 120, null).nextBeat, 1);
  assert.deepEqual(scheduleBeatWindow(0.9, 120, null).beats.map((beat) => beat.time), [1]);
  assert.deepEqual(scheduleBeatWindow(0.9, 60, null).beats.map((beat) => beat.time), [1]);
  assert.throws(() => scheduleBeatWindow(0, 0, null), /BPM/);
});

test("kick synthesis uses a short pitch sweep and gives the accent a stronger envelope", () => {
  function synth(accent) {
    const frequency = [], gain = [], events = [];
    const parameter = (log) => ({ setValueAtTime: (...args) => log.push(args), exponentialRampToValueAtTime: (...args) => log.push(args) });
    const oscillator = { frequency: parameter(frequency), connect() {}, start: (time) => events.push(["start", time]), stop: (time) => events.push(["stop", time]) };
    const envelope = { gain: parameter(gain), connect() {} };
    createKick({ createOscillator: () => oscillator, createGain: () => envelope }, {}, 2, accent);
    return { oscillator, frequency, gain, events };
  }
  const regular = synth(false), accent = synth(true);
  assert.equal(regular.oscillator.type, "sine");
  assert.ok(regular.frequency[0][0] > regular.frequency[1][0]);
  assert.ok(accent.gain[1][0] > regular.gain[1][0]);
  assert.deepEqual(regular.events, [["start", 2], ["stop", 2.2]]);
  assert.equal(regular.gain.at(-1)[0], 0.001);
});
