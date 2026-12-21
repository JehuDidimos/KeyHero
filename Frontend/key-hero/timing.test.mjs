import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

async function loadModule(name) {
  const source = await readFile(new URL(`./src/components/interfaces/${name}.ts`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}
const { judgeTiming } = await loadModule("timing");
const { createPracticeRound, resolvePractice } = await loadModule("practiceRound");
const { createMusicRound, judgeMusicKey } = await loadModule("musicRound");

test("perfect, great and good use inclusive symmetric millisecond boundaries", () => {
  for (const sign of [-1, 1]) {
    for (const [ms, label] of [[0, "perfect"], [30, "perfect"], [30.001, "great"], [75, "great"], [75.001, "good"], [120, "good"]]) {
      assert.equal(judgeTiming(10 + sign * ms / 1000, 10), label);
    }
  }
});

test("outside the quality bands the sign determines early or late", () => {
  assert.equal(judgeTiming(9.879, 10), "early");
  assert.equal(judgeTiming(10.121, 10), "late");
  assert.equal(judgeTiming(5, 10), "early");
  assert.equal(judgeTiming(10.399, 10), "late");
});

test("a wrong letter can have perfect timing without earning correct-letter credit", () => {
  assert.equal(judgeTiming(10, 10), "perfect");
  const practice = resolvePractice(createPracticeRound("a", 1), [], ["z"], "a");
  const music = judgeMusicKey(createMusicRound([{ id: 0, hitTime: 10 }], "a"), "z", 10);
  assert.equal(practice.correct, 0);
  assert.equal(practice.wrong, 1);
  assert.equal(music.correct, 0);
  assert.equal(music.wrong, 1);
});

test("timing feedback does not expand the music acceptance window", () => {
  const beats = [{ id: 0, hitTime: 10 }];
  assert.equal(judgeTiming(9.8, 10), "early");
  const early = judgeMusicKey(createMusicRound(beats, "a"), "a", 9.8);
  assert.equal(early.correct, 0);
  assert.equal(early.results[0], "pending");
  assert.equal(judgeMusicKey(createMusicRound(beats, "a"), "a", 10.12).correct, 1);
});

test("invalid clocks cannot produce misleading grades", () => {
  assert.throws(() => judgeTiming(NaN, 10), /finite/);
  assert.throws(() => judgeTiming(10, Infinity), /finite/);
});
