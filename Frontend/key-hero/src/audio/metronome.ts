import type { BeatTiming } from "../game/practiceTempo";

export function scheduleBeatWindow(
  timeSeconds: number,
  timing: BeatTiming,
  cursor: number | null,
) {
  // Skip elapsed beats; never play a catch-up burst after a delayed timer.
  let nextBeat = Math.max(
    cursor ?? -Infinity,
    Math.ceil(timing.beatAtTime(timeSeconds + 0.015) - 1e-9),
  );
  const beats: { index: number; time: number; accent: boolean }[] = [];
  while (timing.timeAtBeat(nextBeat) <= timeSeconds + 0.12) {
    beats.push({
      index: nextBeat,
      time: timing.timeAtBeat(nextBeat),
      accent: ((nextBeat % 4) + 4) % 4 === 3,
    });
    nextBeat++;
  }
  return { beats, nextBeat };
}

/** Play the supplied kick unchanged, with a stronger gain on accented beats. */
export function createKick(
  context: AudioContext,
  destination: AudioNode,
  buffer: AudioBuffer,
  time: number,
  accent: boolean,
) {
  const source = context.createBufferSource();
  const envelope = context.createGain();
  source.buffer = buffer;
  envelope.gain.setValueAtTime(accent ? 0.9 : 0.6, time);
  source.connect(envelope);
  envelope.connect(destination);
  source.start(time);
  return { source, envelope };
}
