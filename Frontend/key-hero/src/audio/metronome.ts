export function scheduleBeatWindow(
  time: number,
  bpm: number,
  cursor: number | null,
) {
  if (!Number.isFinite(bpm) || bpm <= 0)
    throw new Error("BPM must be positive and finite");
  const period = 60 / bpm;
  // Skip elapsed beats; never play a catch-up burst after a delayed timer.
  let nextBeat = Math.max(
    cursor ?? -Infinity,
    Math.ceil((time + 0.015) / period),
  );
  const beats: { index: number; time: number; accent: boolean }[] = [];
  while (nextBeat * period <= time + 0.12) {
    beats.push({
      index: nextBeat,
      time: nextBeat * period,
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
