import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import { createHash } from "node:crypto";
import { beatToSeconds } from "./scripts/convert-beat-saber.mjs";

const source = await readFile(new URL("./src/components/interfaces/musicRound.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { createMusicRound, expireMusicNotes, judgeMusicKey, releaseMusicKey } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
const beats = [{ id: 0, hitTime: 1 }, { id: 1, hitTime: 1.38 }, { id: 2, hitTime: 2.5 }];

test("random letters retain the beatmap IDs and irregular arrival times", () => {
  const round = createMusicRound(beats, "asdf");
  assert.deepEqual(round.notes.map(({ id, hitTime }) => ({ id, hitTime })), beats);
  assert.ok(round.notes.every(({ letter }) => "asdf".includes(letter)));
});

test("an on-time hit resolves a note without advancing or retiming the queue", () => {
  const round = createMusicRound(beats, "a");
  const hit = judgeMusicKey(round, "a", 1.05);
  assert.equal(hit.correct, 1);
  assert.equal(hit.nextIndex, 0);
  assert.equal(hit.results[0], "hit");
  assert.equal(hit.notes, round.notes);
  const advanced = expireMusicNotes(hit, 1.17);
  assert.equal(advanced.nextIndex, 1);
  assert.equal(advanced.missed, 0);
});

test("early input cannot consume a future beat; expired notes count as misses once", () => {
  let round = judgeMusicKey(createMusicRound(beats, "a"), "a", 0.5);
  assert.equal(round.wrong, 1);
  assert.equal(round.results[0], "pending");
  round = expireMusicNotes(round, 2);
  assert.equal(round.nextIndex, 2);
  assert.equal(round.missed, 2);
  assert.equal(expireMusicNotes(round, 2), round);
  assert.equal(round.notes[2].hitTime, 2.5);
});

test("wrong and duplicate keys cannot score a note twice", () => {
  let round = judgeMusicKey(createMusicRound(beats, "a"), "s", 1);
  round = judgeMusicKey(round, "a", 1.01);
  assert.equal(round.correct, 0);
  assert.equal(round.wrong, 2);
  assert.equal(round.results[0], "wrong");
  assert.equal(expireMusicNotes(round, 1.2).missed, 0);
});

test("a skipped frame expires all passed notes and a finished chart ignores input", () => {
  const done = expireMusicNotes(createMusicRound(beats, "a"), 10);
  assert.equal(done.missed, 3);
  assert.equal(done.nextIndex, 3);
  assert.equal(judgeMusicKey(done, "a", 10), done);
});

test("the supplied song map has sorted, contiguous IDs and in-bounds times", async () => {
  const map = JSON.parse(await readFile(new URL("./src/beatmaps/blue.json", import.meta.url), "utf8"));
  assert.equal(map.beats.length, 274);
  for (let i = 0; i < map.beats.length; i++) {
    assert.equal(map.beats[i].id, i);
    assert.ok(map.beats[i].hitTime >= 0 && map.beats[i].hitTime < map.durationSeconds);
    if (i) assert.ok(map.beats[i].hitTime > map.beats[i - 1].hitTime);
  }
  assert.equal(map.beats[0].hitTime, 10.880282);
  assert.equal(map.beats.at(-1).hitTime, 122.455775);
  assert.ok(map.source.maxBpmInfoTimingErrorSeconds < 0.00001);
  const audio = await readFile(new URL(map.audio, new URL("./src/beatmaps/", import.meta.url)));
  assert.equal(audio.toString("ascii", 0, 4), "OggS");
  assert.equal(createHash("sha256").update(audio).digest("hex"), map.audioSha256);
});

test("Beat Saber conversion integrates the brief BPM adjustment before the first note", () => {
  const events = [{ b: 0, m: 142 }, { b: 25.749645, m: 100000 }, { b: 26, m: 142 }];
  const firstNote = 25.749645 * 60 / 142 + (26 - 25.749645) * 60 / 100000;
  assert.ok(Math.abs(beatToSeconds(26, events, 142) - firstNote) < 1e-10);
  assert.ok(Math.abs(beatToSeconds(26.688, events, 142) - (firstNote + 0.688 * 60 / 142)) < 1e-10);
  assert.ok(Math.abs(beatToSeconds(26, events, 142) - 26 * 60 / 142) > 0.1);
  assert.equal(beatToSeconds(0, events, 142), 0);
  assert.throws(() => beatToSeconds(1, [{ b: 0, m: 0 }], 142), /Invalid BPM/);
});

const holds = [{ id: 0, hitTime: 1, endTime: 3 }, { id: 1, hitTime: 3.5 }];

test("a hold scores only after being held to its end and keeps the target slot", () => {
  let round = judgeMusicKey(createMusicRound(holds, "a"), "a", 1);
  assert.equal(round.results[0], "holding");
  assert.equal(round.correct, 0);
  round = expireMusicNotes(round, 2.9);
  assert.equal(round.nextIndex, 0);
  assert.equal(round.results[0], "holding");
  round = releaseMusicKey(round, "a", 3);
  assert.equal(round.correct, 1);
  assert.equal(round.nextIndex, 1);
  assert.equal(round.results[0], "hit");
  assert.equal(expireMusicNotes(round, 3), round);
});

test("early release fails a hold once and cannot be rescued by pressing again", () => {
  let round = judgeMusicKey(createMusicRound(holds, "a"), "a", 1);
  round = releaseMusicKey(round, "a", 2);
  assert.equal(round.results[0], "wrong");
  assert.equal(round.wrong, 1);
  assert.equal(releaseMusicKey(round, "a", 2.1), round);
  round = judgeMusicKey(round, "a", 2.2);
  assert.equal(expireMusicNotes(round, 3).correct, 0);
  assert.equal(expireMusicNotes(round, 3).missed, 0);
});

test("unrelated key releases do not break holds; missed holds count once", () => {
  const holding = judgeMusicKey(createMusicRound(holds, "a"), "a", 1);
  assert.equal(releaseMusicKey(holding, "s", 2), holding);
  const missed = expireMusicNotes(createMusicRound(holds, "a"), 2);
  assert.equal(missed.missed, 1);
  assert.equal(missed.nextIndex, 0);
  assert.equal(expireMusicNotes(missed, 3).missed, 1);
});

test("short holds that are never pressed still count as missed", () => {
  const round = createMusicRound([{ id: 0, hitTime: 1, endTime: 1.05 }], "a");
  const ended = expireMusicNotes(round, 1.05);
  assert.equal(ended.missed, 1);
  assert.equal(ended.nextIndex, 1);
});

test("malformed hold durations and overlapping note schedules are rejected", () => {
  for (const endTime of [0.5, 1, NaN, Infinity]) {
    assert.throws(() => createMusicRound([{ id: 0, hitTime: 1, endTime }], "a"), /Invalid/);
  }
  assert.throws(() => createMusicRound([{ id: 0, hitTime: 1, endTime: 3 }, { id: 1, hitTime: 2 }], "a"), /overlap/);
  assert.throws(() => createMusicRound([{ id: 1, hitTime: 1 }], "a"), /Invalid/);
});
