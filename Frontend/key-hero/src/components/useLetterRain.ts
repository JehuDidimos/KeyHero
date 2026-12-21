import { useEffect, useLayoutEffect, useRef } from "react";
import { sampleFall, type LetterTimeline, type RainPacing } from "./rainPacing";

interface AnimatedLetter {
  id: number;
  element: HTMLElement;
  hitTime: number;
  endTime?: number;
}

export function useLetterRain(firstLetterId: number, count: number, pacing: RainPacing, timeline?: LetterTimeline) {
  const containerRef = useRef<HTMLDivElement>(null);
  const letters = useRef(new Map<number, AnimatedLetter>());
  const clock = useRef({ elapsed: 0, nextSpawn: 0 });

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const previous = letters.current;
    const children = Array.from(container.children) as HTMLElement[];
    // Only silent practice resets when a new round replaces every letter.
    if (!timeline && !children.some((element) => previous.has(Number(element.dataset.letterId)))) {
      clock.current = { elapsed: 0, nextSpawn: 0 };
    }
    const beats = new Map(timeline?.beats.map((beat) => [beat.id, beat]));
    const next = new Map<number, AnimatedLetter>();
    for (const element of children) {
      const id = Number(element.dataset.letterId);
      let hitTime = timeline ? beats.get(id)?.hitTime : previous.get(id)?.hitTime;
      if (hitTime === undefined && !timeline) {
        const spawnTime = Math.max(clock.current.elapsed, clock.current.nextSpawn);
        clock.current.nextSpawn = spawnTime + pacing.spawnInterval;
        hitTime = spawnTime + pacing.travelDuration;
      }
      element.style.visibility = "hidden";
      // A letter without a scheduled beat stays hidden in beatmap mode.
      if (hitTime !== undefined && Number.isFinite(hitTime)) next.set(id, { id, element, hitTime, endTime: beats.get(id)?.endTime });
    }
    letters.current = next;
  }, [firstLetterId, count, pacing, timeline]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let geometry: { letter: AnimatedLetter; start: number; end: number }[] = [];
    function measure() {
      if (!container) return;
      const target = container.parentElement?.querySelector<HTMLElement>(".letter-queue > :first-child");
      const targetRect = target?.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      geometry = Array.from(letters.current.values(), (letter) => {
        const height = letter.element.offsetHeight;
        return {
          letter,
          start: -height,
          // Align glyph centers with the actual target row.
          end: targetRect ? targetRect.top + targetRect.height / 2 - containerRect.top - height / 2 : container.clientHeight,
        };
      });
    }
    measure();
    let previousTime: number | null = null;
    let frame = 0;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    const queue = container.parentElement?.querySelector(".letter-queue");
    if (queue) observer.observe(queue);

    function tick(time: number) {
      if (!timeline && previousTime !== null) clock.current.elapsed += (time - previousTime) / 1000;
      previousTime = time;
      const songTime = timeline ? timeline.getTime() : clock.current.elapsed;
      for (const { letter, start, end } of geometry) {
        const state = sampleFall(songTime, letter.hitTime, pacing, letter.endTime, end - start, timeline?.isHolding?.(letter.id));
        letter.element.style.visibility = state.visible ? "visible" : "hidden";
        letter.element.style.transform = `translateY(${start + state.progress * (end - start)}px)`;
        letter.element.style.setProperty("--tail-length", `${state.tailRemaining}px`);
        letter.element.style.setProperty("--landing-glow", String(state.landingGlow));
      }
      frame = requestAnimationFrame(tick);
    }

    function updateVisibility() {
      cancelAnimationFrame(frame);
      previousTime = null;
      // External playback is sampled afresh on return, including time spent hidden.
      if (!document.hidden) frame = requestAnimationFrame(tick);
    }
    document.addEventListener("visibilitychange", updateVisibility);
    updateVisibility();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, [firstLetterId, count, pacing, timeline]);

  return containerRef;
}
