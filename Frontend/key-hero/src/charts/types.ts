export interface ScheduledBeat {
  id: number;
  hitTime: number; // Seconds on the playback clock.
  endTime?: number; // Holds only; must be later than hitTime.
}

export interface LetterTimeline {
  beats: readonly ScheduledBeat[];
  // The controller owns pause, seek, restart, and audio/visual offsets.
  getTime: () => number;
  isHolding?: (id: number) => boolean;
}
