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
const { createPracticeTempo } = await loadRuleModule("practiceTempo");
const { initializePracticeSchedule } = await loadRuleModule("practiceSchedule");
const { createPracticeRound } = await loadRuleModule("practiceRound");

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
    .replace(
      'import kickUrl from "../assets/metronome-kick.wav";',
      'const kickUrl = "test-kick.wav";',
    )
    .replace('"../audio/metronome"', JSON.stringify(dataUrl(transpile(rules))));
  const { useMetronome } = await import(dataUrl(runnable));
  const contexts = [];
  let fetchCalls = 0;
  const sample = await readFile(
    new URL("../src/assets/metronome-kick.wav", import.meta.url),
  );
  const decodedBuffer = { duration: 1 };
  class MockAudioContext {
    state = "suspended";
    gain = { gain: { value: 0 }, connect() {} };
    resumeCalls = 0;
    decodeCalls = 0;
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
    async decodeAudioData(data) {
      this.decodeCalls++;
      assert.equal(data.byteLength, sample.byteLength);
      return decodedBuffer;
    }
  }
  const original = globalThis.AudioContext;
  const originalFetch = globalThis.fetch;
  globalThis.AudioContext = MockAudioContext;
  globalThis.fetch = async (url) => {
    fetchCalls++;
    assert.equal(url, "test-kick.wav");
    return {
      ok: true,
      arrayBuffer: async () =>
        sample.buffer.slice(
          sample.byteOffset,
          sample.byteOffset + sample.byteLength,
        ),
    };
  };
  try {
    let metronome;
    function Probe() {
      metronome = useMetronome(
        createPracticeTempo(120),
        { current: null },
        0,
        false,
      );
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
    await new Promise(setImmediate);
    assert.equal(contexts.length, 1);
    assert.equal(contexts[0].resumeCalls, 1);
    assert.equal(contexts[0].gain.gain.value, metronome.volume);
    metronome.prepare();
    await new Promise(setImmediate);
    assert.equal(contexts.length, 1, "subsequent starts reuse the context");
    assert.equal(contexts[0].resumeCalls, 2);
    assert.equal(
      fetchCalls,
      1,
      "the bundled sample is loaded once per context",
    );
    assert.equal(
      contexts[0].decodeCalls,
      1,
      "subsequent starts reuse the decoded sample",
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (original === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = original;
  }
});

test("120 BPM schedules half-second beats, with accents only on each fourth beat", () => {
  let cursor = null;
  const beats = [];
  for (let time = 0; time < 4; time += 0.025) {
    const window = scheduleBeatWindow(time, createPracticeTempo(120), cursor);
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
  const window = scheduleBeatWindow(5.4, createPracticeTempo(120), 1);
  assert.deepEqual(
    window.beats.map((beat) => beat.time),
    [5.5],
  );
  assert.equal(window.nextBeat, 12);
});

test("resume or restart can establish a new cursor from the shared practice clock", () => {
  assert.equal(
    scheduleBeatWindow(0, createPracticeTempo(120), null).nextBeat,
    1,
  );
  assert.deepEqual(
    scheduleBeatWindow(0.9, createPracticeTempo(120), null).beats.map(
      (beat) => beat.time,
    ),
    [1],
  );
  assert.deepEqual(
    scheduleBeatWindow(0.9, createPracticeTempo(60), null).beats.map(
      (beat) => beat.time,
    ),
    [1],
  );
  assert.throws(
    () => scheduleBeatWindow(Infinity, createPracticeTempo(120), null),
    /finite/,
  );
});

test("metronome beats and target arrivals stay aligned across increases and the cap", () => {
  const timing = createPracticeTempo(100);
  const schedule = initializePracticeSchedule(createPracticeRound("a", 600), {
    tempo: timing,
    spawnEveryBeats: 2,
  });
  const beats = [];
  let cursor = null;
  for (let milliseconds = -2480; milliseconds <= 500000; milliseconds += 25) {
    const result = scheduleBeatWindow(milliseconds / 1000, timing, cursor);
    cursor = result.nextBeat;
    beats.push(...result.beats);
  }
  assert.equal(beats[0].index, -4);
  const byIndex = new Map(beats.map((beat) => [beat.index, beat]));
  assert.equal(byIndex.size, beats.length, "beats are scheduled once");
  for (let index = 1; index < beats.length; index++) {
    assert.equal(
      beats[index].index,
      beats[index - 1].index + 1,
      "tempo changes do not skip beats",
    );
    assert.ok(
      beats[index].time - beats[index - 1].time >= 1 / 3 - 1e-9,
      "beats never exceed 180 BPM",
    );
  }
  for (const beat of beats)
    assert.equal(beat.accent, ((beat.index % 4) + 4) % 4 === 3);
  for (const target of schedule.targets) {
    assert.equal(byIndex.get(target.hitBeat).time, target.hitTimeSeconds);
  }
  assert.ok(Math.abs(beats.at(-1).time - beats.at(-2).time - 1 / 3) < 1e-9);
});

test("delayed metronome scheduling skips old beats after a tempo increase", () => {
  const timing = createPracticeTempo(100);
  const initial = scheduleBeatWindow(9.9, timing, null);
  for (const timeSeconds of [20.3, 399.9, 410]) {
    const delayed = scheduleBeatWindow(timeSeconds, timing, initial.nextBeat);
    assert.ok(delayed.beats.length <= 1, "no catch-up burst is replayed");
    for (const beat of delayed.beats)
      assert.ok(beat.time >= timeSeconds + 0.015 - 1e-9);
  }
});

test("kick playback uses the full supplied buffer at the scheduled time and accents only its gain", () => {
  const buffer = { duration: 1 };
  const destination = {};
  function sampleKick(accent) {
    const gain = [],
      events = [];
    const source = {
      connect() {},
      start: (time) => events.push(["start", time]),
      stop: (time) => events.push(["stop", time]),
    };
    const envelope = {
      gain: { setValueAtTime: (...args) => gain.push(args) },
      connect: (node) => assert.equal(node, destination),
    };
    const voice = createKick(
      { createBufferSource: () => source, createGain: () => envelope },
      destination,
      buffer,
      2,
      accent,
    );
    return { voice, gain, events };
  }
  const regular = sampleKick(false),
    accent = sampleKick(true);
  assert.equal(regular.voice.source.buffer, buffer);
  assert.equal(accent.voice.source.buffer, buffer);
  assert.ok(accent.gain[0][0] > regular.gain[0][0]);
  assert.deepEqual(
    regular.events,
    [["start", 2]],
    "the sample ends naturally without truncation",
  );
  assert.equal(
    regular.voice.source.playbackRate,
    undefined,
    "no pitch or playback-rate adjustment is applied",
  );
});
