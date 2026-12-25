export const practiceTempoProgression = Object.freeze({
  increaseEverySeconds: 5,
  increaseByBpm: 4,
  maximumBpm: 200,
});

/** The metronome needs beat timing, without knowing the progression policy. */
export interface BeatTiming {
  beatAtTime(timeSeconds: number): number;
  timeAtBeat(beatPosition: number): number;
}

export interface PracticeTempo extends BeatTiming {
  bpmAtTime(timeSeconds: number): number;
}

interface TempoSegment {
  startTimeSeconds: number;
  startBeat: number;
  bpm: number;
}

function requireFinite(value: number) {
  if (!Number.isFinite(value))
    throw new Error("Tempo positions must be finite");
}

/** Immutable per-round timeline. Negative positions are the fixed-tempo count-in. */
export function createPracticeTempo(startingBpm: number): PracticeTempo {
  if (!Number.isFinite(startingBpm) || startingBpm <= 0) {
    throw new Error("Starting BPM must be positive and finite");
  }
  const { increaseEverySeconds, increaseByBpm, maximumBpm } =
    practiceTempoProgression;
  const segments: TempoSegment[] = [
    {
      startTimeSeconds: 0,
      startBeat: 0,
      bpm: Math.min(startingBpm, maximumBpm),
    },
  ];
  while (segments.at(-1)!.bpm < maximumBpm) {
    const previous = segments.at(-1)!;
    segments.push({
      startTimeSeconds: previous.startTimeSeconds + increaseEverySeconds,
      // Integrate each segment; multiplying all elapsed time by the new BPM
      // would move existing beats whenever tempo changes.
      startBeat:
        previous.startBeat + (increaseEverySeconds * previous.bpm) / 60,
      bpm: Math.min(previous.bpm + increaseByBpm, maximumBpm),
    });
  }

  function segmentAtTime(timeSeconds: number) {
    requireFinite(timeSeconds);
    const index = Math.max(0, Math.floor(timeSeconds / increaseEverySeconds));
    return segments[Math.min(index, segments.length - 1)];
  }

  return {
    bpmAtTime: (timeSeconds) => segmentAtTime(timeSeconds).bpm,
    beatAtTime(timeSeconds) {
      const segment = segmentAtTime(timeSeconds);
      return (
        segment.startBeat +
        ((timeSeconds - segment.startTimeSeconds) * segment.bpm) / 60
      );
    },
    timeAtBeat(beatPosition) {
      requireFinite(beatPosition);
      const segment =
        segments.findLast((candidate) => candidate.startBeat <= beatPosition) ??
        segments[0];
      return (
        segment.startTimeSeconds +
        ((beatPosition - segment.startBeat) * 60) / segment.bpm
      );
    },
  };
}
