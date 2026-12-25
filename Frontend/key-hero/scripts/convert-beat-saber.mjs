import { createHash } from "node:crypto";
import { readFile, writeFile, copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** Integrate each tempo section; a single beat * 60 / baseBpm is insufficient. */
export function beatToSeconds(beat, bpmEvents, baseBpm) {
  let seconds = 0,
    previousBeat = 0,
    bpm = baseBpm;
  for (const event of [...bpmEvents].sort((a, b) => a.b - b.b)) {
    if (
      !Number.isFinite(event.b) ||
      event.b < 0 ||
      !Number.isFinite(event.m) ||
      event.m <= 0
    )
      throw new Error("Invalid BPM event");
    if (event.b > beat) break;
    seconds += ((event.b - previousBeat) * 60) / bpm;
    previousBeat = event.b;
    bpm = event.m;
  }
  return seconds + ((beat - previousBeat) * 60) / bpm;
}

export async function convertSong(sourceFolder, projectFolder) {
  const readJson = async (name) =>
    JSON.parse(
      (await readFile(path.join(sourceFolder, name), "utf8")).replace(
        /^\uFEFF/,
        "",
      ),
    );
  const info = await readJson("Info.dat");
  const bpmInfo = await readJson("BPMInfo.dat");
  const chartInfo = info._difficultyBeatmapSets
    .find((set) => set._beatmapCharacteristicName === "Standard")
    ?._difficultyBeatmaps.find((chart) => chart._difficulty === "Easy");
  if (!chartInfo) throw new Error("No Easy Standard chart found");
  const chart = await readJson(chartInfo._beatmapFilename);
  if (chart.version !== "3.3.0" || !Array.isArray(chart.colorNotes))
    throw new Error("Expected a v3.3.0 color-note chart");
  if (info._songTimeOffset !== 0)
    throw new Error("Nonzero song offsets need explicit handling");
  const audio = await readFile(path.join(sourceFolder, info._songFilename));
  if (
    audio.toString("ascii", 0, 4) !== "OggS" ||
    audio.toString("ascii", 29, 35) !== "vorbis"
  )
    throw new Error("Expected Ogg Vorbis audio");
  const sampleRate = audio.readUInt32LE(40);
  // Read the Ogg page granules to verify the duration without re-encoding audio.
  let cursor = 0,
    sampleCount = 0;
  while (cursor < audio.length) {
    if (audio.toString("ascii", cursor, cursor + 4) !== "OggS")
      throw new Error("Invalid Ogg page");
    const granule = Number(audio.readBigInt64LE(cursor + 6));
    sampleCount = Math.max(sampleCount, granule);
    const segmentCount = audio[cursor + 26];
    let bodySize = 0;
    for (let i = 0; i < segmentCount; i++) bodySize += audio[cursor + 27 + i];
    cursor += 27 + segmentCount + bodySize;
  }
  if (
    sampleRate !== bpmInfo._songFrequency ||
    sampleCount !== bpmInfo._songSampleCount
  )
    throw new Error("Audio does not match BPMInfo duration");
  const duration = sampleCount / sampleRate;
  const sourceBeats = [...new Set(chart.colorNotes.map((note) => note.b))].sort(
    (a, b) => a - b,
  );
  let maxTimingError = 0;
  const beats = sourceBeats.map((beat, id) => {
    if (!Number.isFinite(beat) || beat < 0)
      throw new Error("Invalid note beat");
    const time = beatToSeconds(beat, chart.bpmEvents, info._beatsPerMinute);
    if (time < 0 || time >= duration)
      throw new Error("Note outside audio duration");
    // Independent check against the supplied beat-to-sample regions.
    const region = bpmInfo._regions.find(
      (r) => beat >= r._startBeat && beat <= r._endBeat,
    );
    if (!region) throw new Error("No BPMInfo region for note");
    const fraction =
      (beat - region._startBeat) / (region._endBeat - region._startBeat);
    const sampleTime =
      (region._startSampleIndex +
        fraction * (region._endSampleIndex - region._startSampleIndex)) /
      sampleRate;
    maxTimingError = Math.max(maxTimingError, Math.abs(time - sampleTime));
    return { id, hitTime: Number(time.toFixed(6)) };
  });
  if (maxTimingError > 0.002)
    throw new Error("Chart timing differs from BPMInfo by more than 2 ms");
  const map = {
    version: 2,
    title: info._songName,
    subtitle: info._songSubName,
    artist: info._songAuthorName,
    mapper: info._levelAuthorName,
    difficulty: chartInfo._difficulty,
    audio: "../assets/blue.ogg",
    audioSha256: createHash("sha256").update(audio).digest("hex"),
    durationSeconds: Number(duration.toFixed(6)),
    bpm: info._beatsPerMinute,
    offsetSeconds: 0,
    recommendedPrerollSeconds: 5,
    source: {
      format: "Beat Saber 3.3.0",
      chart: chartInfo._beatmapFilename,
      audio: info._songFilename,
      noteCount: chart.colorNotes.length,
      bpmEvents: chart.bpmEvents,
      maxBpmInfoTimingErrorSeconds: Number(maxTimingError.toFixed(9)),
      conversion:
        "Unique color-note start beats integrated over BPM changes; no letters assigned. Audio copied unchanged as Ogg Vorbis.",
    },
    beats,
  };
  await mkdir(path.join(projectFolder, "src/charts"), { recursive: true });
  await copyFile(
    path.join(sourceFolder, info._songFilename),
    path.join(projectFolder, "src/assets/blue.ogg"),
  );
  await writeFile(
    path.join(projectFolder, "src/charts/blue.json"),
    JSON.stringify(map, null, 2) + "\n",
  );
  return {
    notes: beats.length,
    duration,
    first: beats[0],
    last: beats.at(-1),
    maxTimingError,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  if (!process.argv[2])
    throw new Error(
      "Usage: node scripts/convert-beat-saber.mjs <source folder>",
    );
  console.log(await convertSong(path.resolve(process.argv[2]), process.cwd()));
}
