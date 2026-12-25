import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { loadRuleModule } from "../scripts/load-typescript.mjs";

const { scheduleBeatWindow, createKick } = await loadRuleModule("metronome");

test("Start initializes a default-enabled metronome without an off/on toggle", async () => {
  const require = createRequire(import.meta.url);
  const source = await readFile(
    new URL("../src/hooks/useMetronome.ts", import.meta.url),
    "utf8",
  );
  const rules = await readFile(
    new URL("../src/audio/metronome.ts", import.meta.url),
    "utf8",
  );
  const transpile = (text) =>
    ts.transpileModule(text, {
      compilerOptions: { module: ts.ModuleKind.ESNext },
    }).outputText;
  const dataUrl = (text) =>
    `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`;
  const runnable = transpile(source)
    .replace(
      '"react"',
      JSON.stringify(pathToFileURL(require.resolve("react")).href),
    )
    .replace('"../audio/metronome"', JSON.stringify(dataUrl(transpile(rules))));
  const { useMetronome } = await import(dataUrl(runnable));
  const contexts = [];
  class MockAudioContext {
    state = "suspended";
    gain = { gain: { value: 0 }, connect() {} };
    resumeCalls = 0;
    constructor() {
      contexts.push(this);
    }
    createGain() {
      return this.gain;
    }
    async resume() {
      this.resumeCalls++;
      this.state = "running";
    }
  }
  const original = globalThis.AudioContext;
  globalThis.AudioContext = MockAudioContext;
  try {
    let metronome;
    function Probe() {
      metronome = useMetronome(120, { current: null }, 0, false);
      return null;
    }
    renderToStaticMarkup(createElement(Probe));
    assert.equal(metronome.enabled, true);
    assert.equal(
      contexts.length,
      0,
      "no audio is initialized before a user gesture",
    );
    metronome.prepare();
    await Promise.resolve();
    assert.equal(contexts.length, 1);
    assert.equal(contexts[0].resumeCalls, 1);
    assert.equal(contexts[0].gain.gain.value, metronome.volume);
    metronome.prepare();
    await Promise.resolve();
    assert.equal(contexts.length, 1, "subsequent starts reuse the context");
    assert.equal(contexts[0].resumeCalls, 2);
  } finally {
    if (original === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = original;
  }
});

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
  assert.deepEqual(
    beats.filter((beat) => beat.accent).map((beat) => beat.index),
    [3, 7],
  );
});

test("a delayed scheduler skips old beats without replaying a burst", () => {
  const window = scheduleBeatWindow(10.4, 120, 1);
  assert.deepEqual(
    window.beats.map((beat) => beat.time),
    [10.5],
  );
  assert.equal(window.nextBeat, 22);
});

test("resume or restart can establish a new cursor from the shared practice clock", () => {
  assert.equal(scheduleBeatWindow(0, 120, null).nextBeat, 1);
  assert.deepEqual(
    scheduleBeatWindow(0.9, 120, null).beats.map((beat) => beat.time),
    [1],
  );
  assert.deepEqual(
    scheduleBeatWindow(0.9, 60, null).beats.map((beat) => beat.time),
    [1],
  );
  assert.throws(() => scheduleBeatWindow(0, 0, null), /BPM/);
});

test("kick synthesis uses a short pitch sweep and gives the accent a stronger envelope", () => {
  function synth(accent) {
    const frequency = [],
      gain = [],
      events = [];
    const parameter = (log) => ({
      setValueAtTime: (...args) => log.push(args),
      exponentialRampToValueAtTime: (...args) => log.push(args),
    });
    const oscillator = {
      frequency: parameter(frequency),
      connect() {},
      start: (time) => events.push(["start", time]),
      stop: (time) => events.push(["stop", time]),
    };
    const envelope = { gain: parameter(gain), connect() {} };
    createKick(
      { createOscillator: () => oscillator, createGain: () => envelope },
      {},
      2,
      accent,
    );
    return { oscillator, frequency, gain, events };
  }
  const regular = synth(false),
    accent = synth(true);
  assert.equal(regular.oscillator.type, "sine");
  assert.ok(regular.frequency[0][0] > regular.frequency[1][0]);
  assert.ok(accent.gain[1][0] > regular.gain[1][0]);
  assert.deepEqual(regular.events, [
    ["start", 2],
    ["stop", 2.2],
  ]);
  assert.equal(regular.gain.at(-1)[0], 0.001);
});
