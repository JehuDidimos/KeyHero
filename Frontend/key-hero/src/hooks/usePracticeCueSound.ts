import { useCallback, useEffect, useRef } from "react";

/** Sample, volume, and playback mode stay fixed for each mounted cue wrapper. */
interface PracticeCueSoundOptions {
  resolvedCount: number;
  roundId: number;
  sampleUrl: string;
  volume: number;
  playbackMode: "sequence" | "restart";
}

/** Audio observes resolved outcomes; it never judges input or changes the round. */
export function usePracticeCueSound({
  resolvedCount,
  roundId,
  sampleUrl,
  volume,
  playbackMode,
}: PracticeCueSoundOptions) {
  const audioRef = useRef<{
    context: AudioContext | null;
    gain: GainNode | null;
    buffer: AudioBuffer | null;
    loading: Promise<AudioBuffer> | null;
    sources: Set<AudioBufferSourceNode>;
  }>({
    context: null,
    gain: null,
    buffer: null,
    loading: null,
    sources: new Set(),
  });
  const roundPlaybackRef = useRef({
    id: roundId,
    observedCount: resolvedCount,
    pendingCount: 0,
    nextPlaybackTime: 0,
  });

  const stopSources = useCallback(() => {
    for (const source of audioRef.current.sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    audioRef.current.sources.clear();
  }, []);

  const playPendingCues = useCallback(() => {
    const { context, gain, buffer, sources } = audioRef.current;
    if (
      !context ||
      !gain ||
      !buffer ||
      context.state !== "running" ||
      roundPlaybackRef.current.pendingCount === 0
    )
      return;
    try {
      if (playbackMode === "restart") {
        stopSources();
        // Reward feedback stays immediate: a batch retriggers once, not later.
        roundPlaybackRef.current.pendingCount = 1;
        roundPlaybackRef.current.nextPlaybackTime = context.currentTime;
      }
      while (roundPlaybackRef.current.pendingCount > 0) {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(gain);
        source.onended = () => {
          source.disconnect();
          sources.delete(source);
        };
        const startTime = Math.max(
          context.currentTime,
          roundPlaybackRef.current.nextPlaybackTime,
        );
        try {
          source.start(startTime);
        } catch (error) {
          source.disconnect();
          throw error;
        }
        sources.add(source);
        roundPlaybackRef.current.nextPlaybackTime = startTime + buffer.duration;
        roundPlaybackRef.current.pendingCount--;
      }
    } catch {
      // Optional feedback must never interrupt gameplay or retry old events.
      roundPlaybackRef.current.pendingCount = 0;
      roundPlaybackRef.current.nextPlaybackTime = 0;
      stopSources();
    }
  }, [playbackMode, stopSources]);

  const prepare = useCallback(async () => {
    let context = audioRef.current.context;
    try {
      context ??= new AudioContext();
      audioRef.current.context = context;
      if (!audioRef.current.gain) {
        const gain = context.createGain();
        gain.gain.value = volume;
        gain.connect(context.destination);
        audioRef.current.gain = gain;
      }
      const resumed = context.resume(); // Invoked inside Start / Play again.
      if (!audioRef.current.loading) {
        const decodingContext = context;
        audioRef.current.loading = fetch(sampleUrl)
          .then((response) => {
            if (!response.ok) throw new Error("Cue sample could not be loaded");
            return response.arrayBuffer();
          })
          .then((data) => decodingContext.decodeAudioData(data));
      }
      const [, buffer] = await Promise.all([resumed, audioRef.current.loading]);
      if (audioRef.current.context !== context || context.state === "closed")
        return;
      audioRef.current.buffer = buffer;
      // Reset clears old-round pending cues, even if decoding finishes later.
      playPendingCues();
    } catch {
      if (audioRef.current.context === context) {
        audioRef.current.loading = null;
        roundPlaybackRef.current.pendingCount = 0;
      }
    }
  }, [playPendingCues, sampleUrl, volume]);

  useEffect(() => {
    if (roundPlaybackRef.current.id !== roundId) {
      stopSources();
      roundPlaybackRef.current = {
        id: roundId,
        observedCount: resolvedCount,
        pendingCount: 0,
        nextPlaybackTime: 0,
      };
      return;
    }
    const newEventCount = Math.max(
      0,
      resolvedCount - roundPlaybackRef.current.observedCount,
    );
    roundPlaybackRef.current.observedCount = resolvedCount;
    roundPlaybackRef.current.pendingCount += newEventCount;
    playPendingCues();
  }, [resolvedCount, roundId, playPendingCues, stopSources]);

  useEffect(
    () => () => {
      stopSources();
      roundPlaybackRef.current.pendingCount = 0;
      const context = audioRef.current.context;
      audioRef.current.context = null;
      audioRef.current.gain?.disconnect();
      audioRef.current.gain = null;
      audioRef.current.buffer = null;
      audioRef.current.loading = null;
      if (context && context.state !== "closed")
        void context.close().catch(() => {});
    },
    [stopSources],
  );

  return { prepare };
}
