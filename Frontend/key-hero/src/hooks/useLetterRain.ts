import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { sampleFall, type RainPacing } from "../game/rainPacing";
import type { LetterTimeline } from "../charts/types";
import { samplePracticeExit } from "../game/practiceRound";

interface AnimatedLetter {
  id: number;
  element: HTMLElement;
  hitTime: number;
  endTime?: number;
}

export function useLetterRain(
  firstLetterId: number,
  count: number,
  pacing: RainPacing,
  timeline: LetterTimeline,
  targetRowRef: RefObject<HTMLDivElement | null>,
  practice = false,
  running = true,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const letters = useRef(new Map<number, AnimatedLetter>());

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const children = Array.from(container.children) as HTMLElement[];
    const beats = new Map(timeline?.beats.map((beat) => [beat.id, beat]));
    const next = new Map<number, AnimatedLetter>();
    for (const element of children) {
      const id = Number(element.dataset.letterId);
      const hitTime = beats.get(id)?.hitTime;
      element.style.visibility = "hidden";
      // A letter without a scheduled beat stays hidden in beatmap mode.
      if (hitTime !== undefined && Number.isFinite(hitTime))
        next.set(id, { id, element, hitTime, endTime: beats.get(id)?.endTime });
    }
    letters.current = next;
  }, [firstLetterId, count, pacing, timeline]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let geometry: {
      letter: AnimatedLetter;
      start: number;
      end: number;
      bottom: number;
    }[] = [];
    function measure() {
      if (!container) return;
      const target = targetRowRef.current?.firstElementChild;
      const targetRect = target?.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const area = container.parentElement;
      const areaRect = area?.getBoundingClientRect();
      const bottom =
        area && areaRect
          ? areaRect.top +
            area.clientTop +
            area.clientHeight -
            containerRect.top
          : container.clientHeight;
      if (practice)
        container.style.setProperty(
          "--practice-bottom-clip",
          `${container.clientHeight - bottom}px`,
        );
      geometry = Array.from(letters.current.values(), (letter) => {
        const height = letter.element.offsetHeight;
        return {
          letter,
          start: -height,
          bottom,
          // Align glyph centers with the actual target row.
          end: targetRect
            ? targetRect.top +
              targetRect.height / 2 -
              containerRect.top -
              height / 2
            : container.clientHeight,
        };
      });
    }
    measure();
    let frame = 0;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    const queue = targetRowRef.current;
    if (queue) observer.observe(queue);
    if (container.parentElement) observer.observe(container.parentElement);

    function tick() {
      const songTime = timeline.getTime();
      for (const { letter, start, end, bottom } of geometry) {
        const state = sampleFall(
          songTime,
          letter.hitTime,
          pacing,
          letter.endTime,
          end - start,
          timeline?.isHolding?.(letter.id),
        );
        const exit =
          practice && songTime >= letter.hitTime
            ? samplePracticeExit(songTime, letter.hitTime, end, bottom)
            : null;
        letter.element.style.visibility =
          running && (exit ? exit.visible : state.visible)
            ? "visible"
            : "hidden";
        letter.element.style.transform = `translateY(${exit ? exit.y : start + state.progress * (end - start)}px)`;
        letter.element.style.setProperty(
          "--tail-length",
          `${state.tailRemaining}px`,
        );
        letter.element.style.setProperty(
          "--landing-glow",
          String(state.landingGlow),
        );
      }
      frame = requestAnimationFrame(tick);
    }

    function updateVisibility() {
      cancelAnimationFrame(frame);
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
  }, [firstLetterId, count, pacing, timeline, targetRowRef, practice, running]);

  return containerRef;
}
