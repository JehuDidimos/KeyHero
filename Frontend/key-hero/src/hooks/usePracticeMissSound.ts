import { useCallback, useEffect, useRef } from "react";
import missUrl from "../assets/miss-letter.mp3";

interface PracticeMissSoundOptions {
  resolvedMissCount: number;
  roundId: number;
}

/** Audio observes resolved outcomes; it never judges input or changes the round. */
export function usePracticeMissSound({
  resolvedMissCount,
  roundId,
}: PracticeMissSoundOptions) {
  const audioRef = useRef<{
    context: AudioContext | null;
    buffer: AudioBuffer | null;
    loading: Promise<AudioBuffer> | null;
    sources: Set<AudioBufferSourceNode>;
  }>({ context: null, buffer: null, loading: null, sources: new Set() });
  const roundPlaybackRef = useRef({
    id: roundId,
    observedMissCount: resolvedMissCount,
    pendingMissCount: 0,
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

  const playPendingMisses = useCallback(() => {
    const { context, buffer, sources } = audioRef.current;
    if (!context || !buffer || context.state !== "running") return;
    try {
        let gain = context.createGain();
        gain.gain.value = 0.1;
        gain.connect(context.destination);
      while (roundPlaybackRef.current.pendingMissCount > 0) {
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
        roundPlaybackRef.current.pendingMissCount--;
      }
    } catch {
      // Optional feedback must never interrupt gameplay or retry old misses.
      roundPlaybackRef.current.pendingMissCount = 0;
      roundPlaybackRef.current.nextPlaybackTime = 0;
      stopSources();
    }
  }, [stopSources]);

  const prepare = useCallback(async () => {
    let context = audioRef.current.context;
    try {
      context ??= new AudioContext();
      audioRef.current.context = context;
      const resumed = context.resume(); // Invoked inside Start / Play again.
      if (!audioRef.current.loading) {
        const decodingContext = context;
        audioRef.current.loading = fetch(missUrl)
          .then((response) => {
            if (!response.ok)
              throw new Error("Miss sample could not be loaded");
            return response.arrayBuffer();
          })
          .then((data) => decodingContext.decodeAudioData(data));
      }
      const [, buffer] = await Promise.all([resumed, audioRef.current.loading]);
      if (audioRef.current.context !== context || context.state === "closed")
        return;
      audioRef.current.buffer = buffer;
      // Reset clears old-round pending cues, even if decoding finishes later.
      playPendingMisses();
    } catch {
      if (audioRef.current.context === context) {
        audioRef.current.loading = null;
        roundPlaybackRef.current.pendingMissCount = 0;
      }
    }
  }, [playPendingMisses]);

  useEffect(() => {
    if (roundPlaybackRef.current.id !== roundId) {
      stopSources();
      roundPlaybackRef.current = {
        id: roundId,
        observedMissCount: resolvedMissCount,
        pendingMissCount: 0,
        nextPlaybackTime: 0,
      };
      return;
    }
    const newMissCount = Math.max(
      0,
      resolvedMissCount - roundPlaybackRef.current.observedMissCount,
    );
    roundPlaybackRef.current.observedMissCount = resolvedMissCount;
    roundPlaybackRef.current.pendingMissCount += newMissCount;
    playPendingMisses();
  }, [resolvedMissCount, roundId, playPendingMisses, stopSources]);

  useEffect(
    () => () => {
      stopSources();
      roundPlaybackRef.current.pendingMissCount = 0;
      const context = audioRef.current.context;
      audioRef.current.context = null;
      audioRef.current.buffer = null;
      audioRef.current.loading = null;
      if (context && context.state !== "closed")
        void context.close().catch(() => {});
    },
    [stopSources],
  );

  return { prepare };
}
