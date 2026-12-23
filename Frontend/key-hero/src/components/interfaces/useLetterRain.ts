import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { nextPracticeSpawn, sampleFall, type LetterTimeline, type RainPacing } from "./rainPacing";
import { expiredPracticeIds, samplePracticeExit, type PracticeClock } from "./practiceRound";

interface AnimatedLetter {
  id: number;
  element: HTMLElement;
  hitTime: number;
  endTime?: number;
}

export function useLetterRain(firstLetterId: number, count: number, pacing: RainPacing, timeline?: LetterTimeline,
  onPracticeExpired?: (ids: readonly number[]) => void, practiceClockRef?: RefObject<PracticeClock | null>, running = true) {
  const containerRef = useRef<HTMLDivElement>(null);
  const letters = useRef(new Map<number, AnimatedLetter>());
  const clock = useRef({ elapsed: 0, nextSpawn: 0 });
  const lastSampleTime = useRef<number | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const previous = letters.current;
    const children = Array.from(container.children) as HTMLElement[];
    // Only silent practice resets when a new round replaces every letter.
    if (!timeline && !onPracticeExpired && !children.some((element) => previous.has(Number(element.dataset.letterId)))) {
      clock.current = { elapsed: 0, nextSpawn: 0 };
    }
    const beats = new Map(timeline?.beats.map((beat) => [beat.id, beat]));
    const next = new Map<number, AnimatedLetter>();
    for (const element of children) {
      const id = Number(element.dataset.letterId);
      let hitTime = timeline ? beats.get(id)?.hitTime : previous.get(id)?.hitTime;
      if (hitTime === undefined && !timeline) {
        const spawnTime = nextPracticeSpawn(clock.current.elapsed, clock.current.nextSpawn, pacing.spawnInterval);
        clock.current.nextSpawn = spawnTime + pacing.spawnInterval;
        hitTime = spawnTime + pacing.travelDuration;
      }
      element.style.visibility = "hidden";
      // A letter without a scheduled beat stays hidden in beatmap mode.
      if (hitTime !== undefined && Number.isFinite(hitTime)) next.set(id, { id, element, hitTime, endTime: beats.get(id)?.endTime });
    }
    letters.current = next;
    if (practiceClockRef && !timeline) {
      const getTime = () => clock.current.elapsed + (!running || lastSampleTime.current === null || document.hidden ? 0 :
        Math.max(0, (performance.now() - lastSampleTime.current) / 1000));
      practiceClockRef.current = {
        getTime,
        getHitTime: (id) => letters.current.get(id)?.hitTime,
        getExpiredIds: () => expiredPracticeIds(getTime(), letters.current.values()),
      };
    }
  }, [firstLetterId, count, pacing, timeline, onPracticeExpired, practiceClockRef, running]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let geometry: { letter: AnimatedLetter; start: number; end: number; bottom: number }[] = [];
    function measure() {
      if (!container) return;
      const target = container.parentElement?.querySelector<HTMLElement>(".letter-queue > :first-child");
      const targetRect = target?.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const area = container.parentElement;
      const areaRect = area?.getBoundingClientRect();
      const bottom = area && areaRect ? areaRect.top + area.clientTop + area.clientHeight - containerRect.top : container.clientHeight;
      if (!timeline && onPracticeExpired) container.style.setProperty("--practice-bottom-clip", `${container.clientHeight - bottom}px`);
      geometry = Array.from(letters.current.values(), (letter) => {
        const height = letter.element.offsetHeight;
        return {
          letter,
          start: -height,
          bottom,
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
    if (container.parentElement) observer.observe(container.parentElement);

    function tick(time: number) {
      if (!timeline && running && previousTime !== null) clock.current.elapsed += (time - previousTime) / 1000;
      previousTime = time;
      lastSampleTime.current = time;
      const songTime = timeline ? timeline.getTime() : clock.current.elapsed;
      for (const { letter, start, end, bottom } of geometry) {
        const state = sampleFall(songTime, letter.hitTime, pacing, letter.endTime, end - start, timeline?.isHolding?.(letter.id));
        const exit = !timeline && onPracticeExpired && songTime >= letter.hitTime
          ? samplePracticeExit(songTime, letter.hitTime, end, bottom) : null;
        letter.element.style.visibility = running && (exit ? exit.visible : state.visible) ? "visible" : "hidden";
        letter.element.style.transform = `translateY(${exit ? exit.y : start + state.progress * (end - start)}px)`;
        letter.element.style.setProperty("--tail-length", `${state.tailRemaining}px`);
        letter.element.style.setProperty("--landing-glow", String(state.landingGlow));
      }
      if (!timeline && running && onPracticeExpired) {
        const expired = expiredPracticeIds(songTime, letters.current.values());
        if (expired.length) onPracticeExpired(expired);
      }
      frame = requestAnimationFrame(tick);
    }

    function settlePracticeClock() {
      if (!timeline && running && lastSampleTime.current !== null) {
        clock.current.elapsed += Math.max(0, (performance.now() - lastSampleTime.current) / 1000);
      }
      lastSampleTime.current = null;
    }

    function updateVisibility() {
      cancelAnimationFrame(frame);
      settlePracticeClock();
      previousTime = null;
      lastSampleTime.current = null;
      // External playback is sampled afresh on return, including time spent hidden.
      if (!document.hidden) frame = requestAnimationFrame(tick);
    }
    document.addEventListener("visibilitychange", updateVisibility);
    updateVisibility();
    return () => {
      cancelAnimationFrame(frame);
      settlePracticeClock();
      observer.disconnect();
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, [firstLetterId, count, pacing, timeline, onPracticeExpired, running]);

  return containerRef;
}
