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

/** A short falling-pitch sine pulse produces a kick without loading a sample. */
export function createKick(
  context: AudioContext,
  destination: AudioNode,
  time: number,
  accent: boolean,
) {
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(accent ? 160 : 130, time);
  oscillator.frequency.exponentialRampToValueAtTime(
    accent ? 52 : 46,
    time + 0.08,
  );
  envelope.gain.setValueAtTime(0.001, time);
  envelope.gain.exponentialRampToValueAtTime(accent ? 0.9 : 0.6, time + 0.004);
  envelope.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
  oscillator.connect(envelope);
  envelope.connect(destination);
  oscillator.start(time);
  oscillator.stop(time + 0.2);
  return { oscillator, envelope };
}
