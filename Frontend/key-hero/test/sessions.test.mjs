import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { createElement as h, act } from "react";
import { createRoot } from "react-dom/client";
import { Window } from "happy-dom";
import { loadMountedModule } from "../scripts/load-mounted.mjs";

const { useMusicSession } = await loadMountedModule("hooks/useMusicSession.ts");
const { usePracticeSession } = await loadMountedModule(
  "hooks/usePracticeSession.ts",
);
const { default: LetterFallSpace } = await loadMountedModule(
  "components/LetterFallSpace.tsx",
);
const { default: TimingComponent } = await loadMountedModule(
  "components/TimingComponent.tsx",
);
const { default: SessionStats } = await loadMountedModule(
  "components/SessionStats.tsx",
);
const { default: SessionStartOverlay } = await loadMountedModule(
  "components/SessionStartOverlay.tsx",
);
const { default: PracticeSession } = await loadMountedModule(
  "components/PracticeSession.tsx",
);
const { rainPacing } = await loadMountedModule("game/rainPacing.ts");
const { useMetronome } = await loadMountedModule("hooks/useMetronome.ts");
const { usePracticeMissSound } = await loadMountedModule(
  "hooks/usePracticeMissSound.ts",
);
const { usePracticePerfectSound } = await loadMountedModule(
  "hooks/usePracticePerfectSound.ts",
);
const { createPracticeTempo } = await loadMountedModule(
  "game/practiceTempo.ts",
);
const { initializePracticeSchedule } = await loadMountedModule(
  "game/practiceSchedule.ts",
);

let browser, root, host, now, frames, nextFrame, contexts, observers, originals;
let session;

class ResizeObserverStub {
  constructor(callback) {
    this.callback = callback;
    this.targets = new Set();
    observers.add(this);
  }
  observe(target) {
    this.targets.add(target);
  }
  disconnect() {
    observers.delete(this);
  }
}

class AudioContextStub {
  currentTime = 0;
  state = "suspended";
  destination = {};
  sources = [];
  gains = [];
  decodeCalls = 0;
  constructor() {
    contexts.push(this);
  }
  async decodeAudioData(data) {
    this.decodeCalls++;
    this.assetUrl = data.assetUrl;
    return { duration: 20, assetUrl: data.assetUrl };
  }
  async resume() {
    this.state = "running";
  }
  async suspend() {
    this.state = "suspended";
  }
  async close() {
    this.state = "closed";
  }
  createBufferSource() {
    const source = {
      stopped: false,
      connect(destination) {
        this.destination = destination;
      },
      disconnect() {
        this.disconnected = true;
      },
      start(time) {
        this.startTime = time;
      },
      stop() {
        this.stopped = true;
      },
    };
    this.sources.push(source);
    return source;
  }
  createGain() {
    const gain = {
      gain: { value: 0, setValueAtTime() {}, setTargetAtTime() {} },
      connect(destination) {
        this.destination = destination;
      },
      disconnect() {
        this.disconnected = true;
      },
    };
    this.gains.push(gain);
    return gain;
  }
}

function audioResponse(url) {
  return {
    ok: true,
    arrayBuffer: async () =>
      Object.assign(new ArrayBuffer(0), { assetUrl: url }),
  };
}

function audioContextFor(assetName) {
  const context = contexts.find((candidate) =>
    candidate.assetUrl?.endsWith(`/${assetName}`),
  );
  assert.ok(context, `expected audio prepared for ${assetName}`);
  return context;
}

beforeEach(() => {
  browser = new Window();
  now = 0;
  nextFrame = 0;
  frames = new Map();
  contexts = [];
  observers = new Set();
  originals = new Map();
  const globals = {
    window: browser,
    document: browser.document,
    Node: browser.Node,
    Element: browser.Element,
    HTMLElement: browser.HTMLElement,
    HTMLInputElement: browser.HTMLInputElement,
    ResizeObserver: ResizeObserverStub,
    AudioContext: AudioContextStub,
    requestAnimationFrame: (callback) => {
      const id = ++nextFrame;
      frames.set(id, callback);
      return id;
    },
    cancelAnimationFrame: (id) => frames.delete(id),
    fetch: async (url) => audioResponse(url),
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  for (const [name, value] of Object.entries(globals)) {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, {
      configurable: true,
      writable: true,
      value,
    });
  }
  Object.defineProperty(document, "hidden", {
    configurable: true,
    value: false,
  });
  document.hasFocus = () => true;
  mock.method(performance, "now", () => now);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  mock.restoreAll();
  await browser.happyDOM.close();
  for (const [name, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});

async function step(milliseconds) {
  await act(async () => {
    now += milliseconds;
    for (const context of contexts)
      if (context.state === "running")
        context.currentTime += milliseconds / 1000;
    for (const [id, callback] of [...frames]) {
      if (frames.delete(id)) callback(now);
    }
  });
}

async function key(type, key = "a", repeat = false) {
  await act(async () =>
    host.querySelector("input").dispatchEvent(
      new browser.KeyboardEvent(type, {
        key,
        code: `Key${key.toUpperCase()}`,
        repeat,
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
}

async function click(action) {
  await act(async () =>
    host.querySelector(`[data-action="${action}"]`).click(),
  );
}

async function mountMusic(
  beats = [
    { id: 0, hitTime: 1 },
    { id: 1, hitTime: 2 },
  ],
) {
  const options = {
    difficulty: { difficultyLevel: "medium", alphabetPool: "a" },
    beats,
    songUrl: "test-song",
    bpm: 120,
    durationSeconds: 8,
    prerollSeconds: 0,
  };
  function Harness() {
    session = useMusicSession(options);
    return h(
      "div",
      null,
      h("input", {
        ref: session.inputRef,
        onKeyDown: session.keyDown,
        onBlur: session.blur,
      }),
      h(
        "div",
        { ref: session.controlsRef },
        ...["start", "pause", "resume", "restart"].map((action) =>
          h(
            "button",
            { key: action, "data-action": action, onClick: session[action] },
            action,
          ),
        ),
      ),
      h("output", null, session.status),
    );
  }
  await act(async () => root.render(h(Harness)));
  assert.equal(session.status, "ready");
}

test("mounted music start and restart reset transport, score, and feedback", async () => {
  await mountMusic();
  await click("start");
  assert.equal(session.status, "running");
  await step(1000);
  await key("keydown");
  assert.equal(session.round.correct, 1);
  assert.equal(session.round.points, 50);
  assert.equal(session.timingFeedback.judgment, "perfect");
  await click("restart");
  assert.equal(session.status, "ready");
  assert.equal(session.round.points, 0);
  assert.equal(session.feedback, null);
  assert.equal(session.timingFeedback, null);
  assert.ok(contexts[0].sources[0].stopped);
  await click("start");
  await step(1000);
  await key("keydown");
  assert.equal(session.round.correct, 1);
});

test("mounted music ignores key repeats and requires release before the next tap", async () => {
  await mountMusic();
  await click("start");
  await step(1000);
  await key("keydown");
  await step(1000);
  const before = session.round;
  await key("keydown", "a", true);
  await key("keydown");
  assert.equal(session.round, before);
  await key("keyup");
  await key("keydown");
  assert.equal(session.round.correct, 2);
  assert.equal(session.round.points, 100);
});

test("mounted early hold release fails once and discards its pending reward", async () => {
  await mountMusic([{ id: 0, hitTime: 1, endTime: 3 }]);
  await click("start");
  await step(1000);
  await key("keydown");
  assert.equal(session.round.results[0], "holding");
  await step(500);
  await key("keyup");
  assert.equal(session.round.wrong, 1);
  assert.equal(session.round.points, -15);
  assert.equal(session.feedback.correct, false);
  await key("keyup");
  await step(2500);
  assert.equal(session.round.wrong, 1);
  assert.equal(session.round.points, -15);
});

test("mounted pause freezes holds and resume requires recovering the held key", async () => {
  await mountMusic([{ id: 0, hitTime: 1, endTime: 3 }]);
  await click("start");
  await step(1000);
  await key("keydown");
  await click("pause");
  await key("keyup");
  await step(5000);
  assert.equal(session.timeline.getTime(), 1);
  assert.equal(session.round.results[0], "holding");
  await click("resume");
  assert.equal(session.status, "paused");
  assert.match(session.resumeHint, /Hold A/);
  await key("keydown");
  await click("resume");
  assert.equal(session.status, "running");
  await step(2000);
  assert.equal(session.round.correct, 1);
  assert.equal(session.round.points, 50);
});

test("mode switch unmount stops music, cancels frames, and removes key listeners", async () => {
  await mountMusic([{ id: 0, hitTime: 1, endTime: 3 }]);
  await click("start");
  await step(1000);
  await key("keydown");
  const before = session.round;
  await act(async () => root.render(h("div", null, "practice mode")));
  assert.equal(contexts[0].state, "closed");
  assert.ok(contexts[0].sources[0].stopped);
  assert.equal(frames.size, 0);
  await act(async () =>
    window.dispatchEvent(
      new browser.KeyboardEvent("keyup", { key: "a", code: "KeyA" }),
    ),
  );
  await step(5000);
  assert.equal(session.round, before);
});

test("explicit controls ref preserves button focus while leaving the field pauses music", async () => {
  await mountMusic();
  await click("start");
  await step(1000);
  await act(async () => host.querySelector('[data-action="pause"]').focus());
  assert.equal(session.status, "running");
  await act(async () => {
    session.inputRef.current.focus();
    session.inputRef.current.blur();
  });
  assert.equal(session.status, "paused");
});

async function mountPractice() {
  function Harness() {
    const practice = usePracticeSession();
    const missSound = usePracticeMissSound({
      resolvedMissCount: practice.round.wrong + practice.round.missed,
      roundId: practice.animationRound,
    });
    const perfectSound = usePracticePerfectSound({
      perfectHits: practice.round.perfectHits,
      roundId: practice.animationRound,
    });
    const metronome = useMetronome(
      practice.tempo,
      practice.practiceClock,
      practice.animationRound,
      practice.startFlow.phase === "countdown" || practice.isPlaying,
      practice.getMetronomeTime,
    );
    session = { ...practice, metronome, missSound, perfectSound };
    return h(
      "div",
      null,
      h("output", { "data-bpm": true }, session.bpm),
      h(TimingComponent, { feedback: session.timingFeedback }),
      h(SessionStats, { ...session.round, label: "Practice results" }),
      h("input", {
        ref: session.inputRef,
        ...session.inputHandlers,
        disabled: !session.isPlaying,
      }),
      h(
        "div",
        { ref: session.lettersRef },
        ...session.round.letters.map((letter, index) =>
          h("span", { key: index }, letter),
        ),
      ),
      h(
        SessionStartOverlay,
        session.isGameOver
          ? {
              phase: "gameOver",
              onPlayAgain: () => {
                metronome.prepare();
                void missSound.prepare();
                void perfectSound.prepare();
                practice.playAgain();
              },
            }
          : {
              phase: session.startFlow.phase,
              countdown: session.startFlow.countdown,
              onStart: () => {
                metronome.prepare();
                void missSound.prepare();
                void perfectSound.prepare();
                practice.startFlow.start();
              },
            },
      ),
    );
  }
  await act(async () => root.render(h(Harness)));
}

test("mounted countdown blocks input, reaches Go, and starts a fresh practice clock", async () => {
  await mountPractice();
  const initial = session.round;
  await key("keydown");
  assert.equal(session.round, initial);
  assert.equal(session.practiceClock.current.getTime(), 0);
  await act(async () => session.startFlow.start());
  assert.equal(session.startFlow.phase, "countdown");
  assert.equal(session.startFlow.countdown, 4);
  const countInMilliseconds =
    80 + ((4 * 60) / rainPacing[session.difficulty.difficultyLevel].bpm) * 1000;
  await step(countInMilliseconds - 1);
  assert.equal(session.startFlow.phase, "countdown");
  await step(1);
  assert.equal(session.startFlow.phase, "playing");
  assert.equal(document.activeElement, session.inputRef.current);
  assert.equal(session.practiceClock.current.getTime(), 0);
  await step(250);
  assert.equal(session.practiceClock.current.getTime(), 0.25);
  assert.equal(session.startFlow.countdown, 0);
  await act(async () => session.restart());
  assert.equal(session.startFlow.phase, "ready");
  assert.equal(session.practiceClock.current.getTime(), 0);
  assert.ok(session.round.firstLetterId > initial.firstLetterId);
});

test("mounted practice expiry and resize share a schedule without retiming existing IDs", async () => {
  await mountPractice();
  const original = session.timeline.targets[0];
  const queue = session.lettersRef.current;
  Object.defineProperty(queue, "clientWidth", {
    configurable: true,
    value: 200,
  });
  queue.firstElementChild.getBoundingClientRect = () => ({ width: 40 });
  await act(async () => {
    for (const observer of observers) observer.callback();
  });
  assert.equal(session.round.letters.length, 5);
  assert.equal(session.timeline.targets[0], original);
  await act(async () => session.startFlow.start());
  await step(
    80 + ((4 * 60) / rainPacing[session.difficulty.difficultyLevel].bpm) * 1000,
  );
  await step((original.hitTimeSeconds + 0.4) * 1000);
  assert.equal(session.round.missed, 1);
  assertPracticeFeedback("miss", -15);
  const next = session.round;
  await step(0);
  assert.equal(session.round, next);
  assert.ok(
    Math.abs(
      session.timeline.targets[0].hitTimeSeconds -
        original.hitTimeSeconds -
        (2 * 60) / rainPacing[session.difficulty.difficultyLevel].bpm,
    ) < 1e-9,
  );
});

test("mounted renderer changes layout and samples positions without changing deadlines", async () => {
  const beats = [{ id: 0, hitTime: 2 }];
  const timeline = { beats, getTime: () => 1 };
  const targetRowRef = { current: null };
  function Render({ bpm }) {
    return h(
      "div",
      null,
      h(LetterFallSpace, {
        letterArray: ["a"],
        firstLetterId: 0,
        difficulty: "medium",
        timeline,
        targetRowRef,
        bpm,
      }),
      h("div", { ref: targetRowRef }, h("span", null, "a")),
    );
  }
  await act(async () => root.render(h(Render, { bpm: 120 })));
  const glyph = host.querySelector("[data-letter-id]");
  Object.defineProperty(glyph, "offsetHeight", {
    configurable: true,
    value: 20,
  });
  targetRowRef.current.firstElementChild.getBoundingClientRect = () => ({
    top: 200,
    height: 40,
  });
  await act(async () => {
    for (const observer of observers) observer.callback();
  });
  await step(16);
  const originalTransform =
    host.querySelector("[data-letter-id]").style.transform;
  await act(async () => root.render(h(Render, { bpm: 240 })));
  await act(async () => {
    for (const observer of observers) observer.callback();
  });
  await step(16);
  assert.deepEqual(beats, [{ id: 0, hitTime: 2 }]);
  assert.notEqual(
    host.querySelector("[data-letter-id]").style.transform,
    originalTransform,
  );
  assert.equal(observers.size, 1);
});

test("sample metronome loads once, schedules buffer voices, and cancels them on toggle and unmount", async () => {
  let schedule;
  mock.method(window, "setInterval", (callback) => {
    schedule = callback;
    return 1;
  });
  mock.method(window, "clearInterval", () => {});
  const fetchMock = mock.method(globalThis, "fetch", async () => ({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(0),
  }));
  const clock = { current: { getTime: () => now / 1000 } };
  const timing = createPracticeTempo(120);
  function Harness() {
    session = useMetronome(timing, clock, 0);
    return null;
  }
  await act(async () => root.render(h(Harness)));
  await act(async () => session.prepare());
  assert.equal(session.error, "");
  assert.equal(fetchMock.mock.callCount(), 1);
  now = 900;
  await act(async () => schedule());
  const firstVoice = contexts[0].sources[0];
  assert.ok(firstVoice.buffer, "beats use the decoded WAV buffer");
  await act(async () => session.toggle());
  assert.ok(firstVoice.stopped);
  assert.ok(firstVoice.disconnected);
  await act(async () => session.toggle());
  assert.equal(fetchMock.mock.callCount(), 1);
  const lastVoice = contexts[0].sources.at(-1);
  await act(async () => root.render(h("div", null, "music mode")));
  assert.equal(contexts[0].state, "closed");
  assert.ok(lastVoice.stopped);
});

test("sample metronome reports load failure and retries when enabled again", async () => {
  const fetchMock = mock.method(globalThis, "fetch", async () => ({
    ok: false,
  }));
  const clock = { current: { getTime: () => 0 } };
  const timing = createPracticeTempo(120);
  function Harness() {
    session = useMetronome(timing, clock, 0, false);
    return null;
  }
  await act(async () => root.render(h(Harness)));
  await act(async () => session.prepare());
  assert.match(session.error, /Could not start/);
  assert.equal(session.starting, false);
  fetchMock.mock.mockImplementation(async () => ({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(0),
  }));
  await act(async () => session.toggle());
  await act(async () => session.toggle());
  assert.equal(session.error, "");
  assert.equal(fetchMock.mock.callCount(), 2);
});

async function beginPractice() {
  const startingBpm = session.bpm;
  await act(async () => session.startFlow.start());
  // Cross Go even when a previous round left the test clock at a fractional ms.
  await step(80 + (4 * 60000) / startingBpm + 1);
  assert.equal(session.startFlow.phase, "playing");
  assert.equal(session.practiceClock.current.getTime(), 0);
}

async function setHidden(hidden) {
  await act(async () => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: hidden,
    });
    document.dispatchEvent(new browser.Event("visibilitychange"));
  });
}

// Tempo tests keep the player alive while advancing active practice time.
async function playPracticeFor(milliseconds) {
  const endTime = session.practiceClock.current.getTime() + milliseconds / 1000;
  while (session.timeline.targets[0].hitTimeSeconds <= endTime) {
    const target = session.timeline.targets[0];
    await step(
      (target.hitTimeSeconds - session.practiceClock.current.getTime()) * 1000,
    );
    await practiceInput(target.letter);
  }
  await step((endTime - session.practiceClock.current.getTime()) * 1000);
}

test("practice increases displayed BPM at active-time boundaries while preserving scheduled targets", async () => {
  await mountPractice();
  const baseBpm = session.bpm;
  const tempo = session.tempo;
  const queue = session.lettersRef.current;
  Object.defineProperty(queue, "clientWidth", {
    configurable: true,
    value: 480,
  });
  queue.firstElementChild.getBoundingClientRect = () => ({ width: 40 });
  await act(async () => {
    for (const observer of observers) observer.callback();
  });
  const crossing = session.timeline.targets[7];
  await beginPractice();
  assert.equal(
    session.bpm,
    baseBpm,
    "countdown does not contribute to progression",
  );
  await playPracticeFor(9999);
  assert.equal(session.bpm, baseBpm);
  await step(1);
  assert.equal(session.bpm, baseBpm + 2);
  assert.equal(
    host.querySelector("[data-bpm]").textContent,
    String(baseBpm + 2),
  );
  assert.equal(
    session.tempo,
    tempo,
    "display changes reuse the per-round timeline",
  );
  assert.equal(
    session.timeline.targets.find((target) => target.id === crossing.id),
    crossing,
  );
  const currentTime = session.practiceClock.current.getTime();
  assert.equal(session.getMetronomeTime(), currentTime);
  assert.equal(session.timeline.getTime(), currentTime);
});

test("hidden time freezes practice progression and restart and difficulty changes reset tempo", async () => {
  await mountPractice();
  const baseBpm = session.bpm;
  await beginPractice();
  await playPracticeFor(9000);
  await setHidden(true);
  await step(60000);
  assert.equal(session.practiceClock.current.getTime(), 9);
  assert.equal(session.bpm, baseBpm);
  await setHidden(false);
  await playPracticeFor(1000);
  assert.equal(session.bpm, baseBpm + 2);
  const oldTempo = session.tempo;
  const lastTargetId = session.timeline.targets.at(-1).id;
  await act(async () => session.restart());
  assert.equal(session.bpm, baseBpm);
  assert.equal(session.practiceClock.current.getTime(), 0);
  assert.notEqual(session.tempo, oldTempo);
  assert.ok(session.timeline.targets[0].id > lastTargetId);
  await beginPractice();
  await playPracticeFor(20000);
  assert.equal(session.bpm, baseBpm + 4);
  await act(async () =>
    session.handleDifficultyChange({
      difficultyLevel: "hard",
      alphabetPool: "a",
    }),
  );
  assert.equal(session.startFlow.phase, "ready");
  assert.equal(session.bpm, rainPacing.hard.bpm);
  assert.equal(session.practiceClock.current.getTime(), 0);
  assert.equal(
    session.timeline.targets[0].hitTimeSeconds,
    240 / rainPacing.hard.bpm,
  );
});

test("a cancelled count-in leaves progression at the starting BPM", async () => {
  await mountPractice();
  const baseBpm = session.bpm;
  await act(async () => session.startFlow.start());
  await step(1000);
  await setHidden(true);
  await step(60000);
  assert.equal(session.startFlow.phase, "ready");
  assert.equal(session.bpm, baseBpm);
  await setHidden(false);
  await beginPractice();
  await playPracticeFor(9999);
  assert.equal(session.bpm, baseBpm);
  await step(1);
  assert.equal(session.bpm, baseBpm + 2);
});

test("practice remains at 180 BPM through delayed frames and continued play", async () => {
  await mountPractice();
  const capTimeSeconds = Math.ceil((180 - session.bpm) / 2) * 10;
  await beginPractice();
  await playPracticeFor(capTimeSeconds * 1000);
  assert.equal(session.bpm, 180);
  await playPracticeFor(60000);
  assert.equal(session.bpm, 180);
  assert.equal(host.querySelector("[data-bpm]").textContent, "180");
});

test("tempo increases preserve the metronome timer, decoded sample, and scheduled voices", async () => {
  const schedules = [];
  mock.method(window, "setInterval", (callback) => {
    schedules.push(callback);
    return schedules.length;
  });
  mock.method(window, "clearInterval", () => {});
  const fetchMock = mock.method(globalThis, "fetch", async () => ({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(0),
  }));
  await mountPractice();
  await act(async () => session.metronome.prepare());
  await beginPractice();
  const context = contexts[0];
  await playPracticeFor(9999);
  await act(async () => schedules.at(-1)());
  const beforeBoundaryVoices = [...context.sources];
  const timerCount = schedules.length;
  await step(1);
  assert.equal(session.bpm, 102);
  assert.equal(
    schedules.length,
    timerCount,
    "BPM display updates do not recreate the scheduler",
  );
  assert.equal(fetchMock.mock.callCount(), 1);
  for (const voice of beforeBoundaryVoices) assert.equal(voice.stopped, false);
});

test("practice rendering and resize sample beat progress without retiming targets", async () => {
  const tempo = createPracticeTempo(100);
  const schedule = initializePracticeSchedule(
    { letters: Array(12).fill("a"), firstLetterId: 0 },
    { tempo, spawnEveryBeats: 2 },
  );
  const target = schedule.targets[7];
  const deadline = target.hitTimeSeconds;
  let timeSeconds = 9.999;
  const timeline = { targets: [target], tempo, getTime: () => timeSeconds };
  const targetRowRef = { current: null };
  function Harness() {
    return h(
      "div",
      null,
      h(LetterFallSpace, {
        letterArray: [target.letter],
        firstLetterId: target.id,
        difficulty: "medium",
        timeline,
        targetRowRef,
      }),
      h("div", { ref: targetRowRef }, h("span", null, "a")),
    );
  }
  await act(async () => root.render(h(Harness)));
  const glyph = host.querySelector("[data-letter-id]");
  Object.defineProperty(glyph, "offsetHeight", {
    configurable: true,
    value: 20,
  });
  let rowTop = 200;
  targetRowRef.current.firstElementChild.getBoundingClientRect = () => ({
    top: rowTop,
    height: 40,
  });
  await act(async () => {
    for (const observer of observers) observer.callback();
  });
  await step(0);
  const before = glyph.style.transform;
  rowTop = 400;
  timeSeconds = 10.001;
  await act(async () => {
    for (const observer of observers) observer.callback();
  });
  await step(0);
  assert.notEqual(glyph.style.transform, before);
  assert.equal(target.hitTimeSeconds, deadline);
  timeSeconds = deadline;
  await step(0);
  assert.equal(glyph.style.transform, "translateY(410px)");
  assert.equal(target.hitTimeSeconds, deadline);
});

// Drive the mounted controller's change handler directly to represent single
// characters and batched paste consistently in the simulated browser.
async function practiceInput(value, delayMilliseconds = 0) {
  await act(async () => {
    now += delayMilliseconds;
    const input = session.inputRef.current;
    input.value = value;
    session.inputHandlers.onChange({ currentTarget: input });
  });
}

function wrongPracticeLetter(letter) {
  return letter === "a" ? "z" : "a";
}

function assertPracticeFeedback(judgment, points) {
  assert.equal(session.timingFeedback.judgment, judgment);
  const indicator = host.querySelector(".timing-indicator");
  assert.equal(indicator.dataset.judgment, judgment);
  assert.equal(indicator.textContent, `${judgment} ${points}pts`);
}

for (const [offsetSeconds, judgment, points] of [
  [-0.2, "early", -5],
  [0, "perfect", 50],
  [0.06, "great", 35],
  [0.1, "good", 20],
  [0.2, "late", -5],
]) {
  test(`wrong practice letter with ${judgment} timing displays Miss and deducts 15`, async () => {
    await mountPractice();
    await beginPractice();
    const target = session.timeline.targets[0];
    await step((target.hitTimeSeconds + offsetSeconds) * 1000);
    await practiceInput(wrongPracticeLetter(target.letter));
    assert.equal(session.round.correct, 0);
    assert.equal(session.round.wrong, 1);
    assert.equal(session.round.missed, 0);
    assert.equal(session.round.points, -15);
    assert.equal(session.round.lives, 4);
    assertPracticeFeedback("miss", -15);
  });

  test(`correct practice letter retains its ${judgment} grade and ${points} points`, async () => {
    await mountPractice();
    await beginPractice();
    const target = session.timeline.targets[0];
    await step((target.hitTimeSeconds + offsetSeconds) * 1000);
    await practiceInput(target.letter);
    assert.equal(session.round.correct, 1);
    assert.equal(session.round.wrong, 0);
    assert.equal(session.round.missed, 0);
    assert.equal(session.round.points, points);
    assert.equal(session.round.lives, points < 0 ? 5 : 6);
    assertPracticeFeedback(judgment, points);
  });
}

async function resizePracticeQueue(count) {
  const queue = session.lettersRef.current;
  Object.defineProperty(queue, "clientWidth", {
    configurable: true,
    value: count * 40,
  });
  queue.firstElementChild.getBoundingClientRect = () => ({ width: 40 });
  await act(async () => {
    for (const observer of observers) observer.callback();
  });
}

for (const finalCorrect of [false, true]) {
  test(`batched practice input scores both characters and displays the final ${finalCorrect ? "correct" : "incorrect"} result`, async () => {
    await mountPractice();
    await resizePracticeQueue(2);
    await beginPractice();
    const [first, second] = session.timeline.targets;
    await step(first.hitTimeSeconds * 1000);
    const input = finalCorrect
      ? wrongPracticeLetter(first.letter) + second.letter
      : first.letter + wrongPracticeLetter(second.letter);
    await practiceInput(input);
    assert.equal(session.round.correct, 1);
    assert.equal(session.round.wrong, 1);
    assert.equal(session.round.missed, 0);
    assert.equal(session.round.firstLetterId, first.id + 2);
    assert.equal(session.round.points, finalCorrect ? -20 : 35);
    assert.equal(session.round.lives, finalCorrect ? 3 : 4);
    assertPracticeFeedback(
      finalCorrect ? "early" : "miss",
      finalCorrect ? -5 : -15,
    );
  });
}

for (const correct of [false, true]) {
  test(`delayed ${correct ? "correct" : "incorrect"} practice input resolves expiry first and reports the current attempt once`, async () => {
    await mountPractice();
    await resizePracticeQueue(2);
    await beginPractice();
    const [first, second] = session.timeline.targets;
    // Advance the clock without running animation frames, so input must catch up.
    await practiceInput(
      correct ? second.letter : wrongPracticeLetter(second.letter),
      second.hitTimeSeconds * 1000,
    );
    assert.equal(session.round.missed, 1);
    assert.equal(session.round.correct, Number(correct));
    assert.equal(session.round.wrong, Number(!correct));
    assert.equal(session.round.firstLetterId, first.id + 2);
    assert.equal(session.round.points, correct ? 35 : -30);
    assert.equal(session.round.lives, correct ? 4 : 2);
    assertPracticeFeedback(correct ? "perfect" : "miss", correct ? 50 : -15);
    const resolved = session.round;
    const feedback = session.timingFeedback;
    await step(0);
    assert.equal(session.round, resolved);
    assert.equal(session.timingFeedback, feedback);
  });
}

test("repeated wrong practice attempts trigger fresh Miss animations", async () => {
  await mountPractice();
  await beginPractice();
  const first = session.timeline.targets[0];
  await step(first.hitTimeSeconds * 1000);
  await practiceInput(wrongPracticeLetter(first.letter));
  const sequence = session.timingFeedback.sequence;
  const firstAnimation = host.querySelector(".timing-indicator span");
  const second = session.timeline.targets[0];
  await step(
    (second.hitTimeSeconds - session.practiceClock.current.getTime()) * 1000,
  );
  await practiceInput(wrongPracticeLetter(second.letter));
  assert.equal(session.round.wrong, 2);
  assert.equal(session.round.points, -30);
  assert.equal(session.round.lives, 2);
  assertPracticeFeedback("miss", -15);
  assert.equal(session.timingFeedback.sequence, sequence + 1);
  assert.notEqual(host.querySelector(".timing-indicator span"), firstAnimation);
});

test("practice ignores ready, countdown, noncharacter, and repeated-key events without new feedback", async () => {
  await mountPractice();
  const initial = session.round;
  await practiceInput("a");
  assert.equal(session.round, initial);
  assert.equal(session.timingFeedback, null);
  await act(async () => session.startFlow.start());
  await practiceInput("a");
  assert.equal(session.round, initial);
  assert.equal(session.timingFeedback, null);
  await step(80 + (4 * 60000) / session.bpm);
  const target = session.timeline.targets[0];
  await step(target.hitTimeSeconds * 1000);
  await practiceInput(wrongPracticeLetter(target.letter));
  const resolved = session.round;
  const feedback = session.timingFeedback;
  await practiceInput("!?");
  await key("keydown", "a", true);
  assert.equal(session.round, resolved);
  assert.equal(session.timingFeedback, feedback);
});

test("practice stats preserve the final score at zero lives and reset for a new round", async () => {
  await mountPractice();
  function assertStats(lives, points) {
    assert.equal(session.round.lives, lives);
    assert.equal(session.round.points, points);
    const values = host
      .querySelector('[aria-label="Practice results"]')
      .querySelectorAll("strong");
    assert.equal(values[0].textContent, String(lives));
    assert.equal(values[values.length - 1].textContent, String(points));
  }
  async function advanceToTarget(offsetSeconds = 0) {
    const target = session.timeline.targets[0];
    await step(
      (target.hitTimeSeconds +
        offsetSeconds -
        session.practiceClock.current.getTime()) *
        1000,
    );
    return target;
  }
  assertStats(6, 0);
  await beginPractice();
  await practiceInput(session.round.letters[0]); // Correct but early.
  assertStats(5, -5);
  await practiceInput(wrongPracticeLetter(session.round.letters[0]));
  assertStats(3, -20); // Wrong and early costs two lives, not three.
  await advanceToTarget(0.4); // Unanswered expiry.
  assertStats(1, -35);
  const late = await advanceToTarget(0.2);
  await practiceInput(late.letter);
  assertStats(0, -40);
  const finished = session.round;
  await step(5000);
  await practiceInput(session.round.letters[0]);
  assertStats(0, -40);
  assert.equal(session.round, finished);
  assert.equal(session.isGameOver, true);
  assert.equal(session.isPlaying, false);
  await act(async () => session.restart());
  assertStats(6, 0);
  await beginPractice();
  await practiceInput(wrongPracticeLetter(session.round.letters[0]));
  assertStats(4, -15);
  await act(async () =>
    session.handleDifficultyChange({
      difficultyLevel: "hard",
      alphabetPool: "a",
    }),
  );
  assertStats(6, 0);
  assert.equal(session.startFlow.phase, "ready");
});

async function mountSingleLetterPractice() {
  await mountPractice();
  await act(async () =>
    session.handleDifficultyChange({
      ...session.difficulty,
      alphabetPool: "a",
    }),
  );
  await beginPractice();
}

for (const outcome of ["wrong", "early", "late"]) {
  test(`fatal ${outcome} input displays Game Over and freezes the finished round`, async () => {
    await mountSingleLetterPractice();
    if (outcome === "wrong") await practiceInput("zzzz");
    else if (outcome === "early") await practiceInput("aaaaaaa");
    else {
      for (let attempt = 0; attempt < 6; attempt++) {
        const target = session.timeline.targets[0];
        await step(
          (target.hitTimeSeconds +
            0.2 -
            session.practiceClock.current.getTime()) *
            1000,
        );
        await practiceInput("a");
      }
    }
    assert.equal(session.isGameOver, true);
    assert.equal(session.isPlaying, false);
    assert.equal(session.round.lives, 0);
    assert.equal(session.round.points, outcome === "wrong" ? -45 : -30);
    assert.equal(
      session.round.correct + session.round.wrong,
      outcome === "wrong" ? 3 : 6,
    );
    assertPracticeFeedback(
      outcome === "wrong" ? "miss" : outcome,
      outcome === "wrong" ? -15 : -5,
    );
    assert.equal(session.inputRef.current.disabled, true);
    const replay = [...host.querySelectorAll("button")].find(
      (button) => button.textContent === "Play again",
    );
    assert.ok(replay);
    assert.equal(document.activeElement, replay);
    assert.match(host.textContent, /Game Over/);
    const round = session.round;
    const timeline = session.timeline;
    const feedback = session.timingFeedback;
    const bpm = session.bpm;
    const frozenTime = session.practiceClock.current.getTime();
    assert.equal(frames.size, 0);
    await practiceInput("a");
    await key("keydown", "a");
    await resizePracticeQueue(20);
    await setHidden(true);
    await step(30000);
    await setHidden(false);
    await step(30000);
    assert.equal(session.round, round);
    assert.equal(session.timeline, timeline);
    assert.equal(session.timingFeedback, feedback);
    assert.equal(session.practiceClock.current.getTime(), frozenTime);
    assert.equal(session.bpm, bpm);
    assert.equal(frames.size, 0);
  });
}

test("fatal expiry blocks delayed input and preserves Miss as the final feedback", async () => {
  await mountSingleLetterPractice();
  await resizePracticeQueue(4);
  const initialId = session.round.firstLetterId;
  const last = session.timeline.targets[3];
  await practiceInput(last.letter, last.hitTimeSeconds * 1000);
  assert.equal(session.round.missed, 3);
  assert.equal(session.round.correct + session.round.wrong, 0);
  assert.equal(session.round.firstLetterId, initialId + 3);
  assert.equal(session.round.points, -45);
  assert.equal(session.isGameOver, true);
  assertPracticeFeedback("miss", -15);
});

test("feedback uses the fatal input's timing rather than ignored trailing characters", async () => {
  await mountSingleLetterPractice();
  await resizePracticeQueue(2);
  await practiceInput("aaaaa");
  assert.equal(session.round.lives, 1);
  const target = session.timeline.targets[0];
  await step(
    (target.hitTimeSeconds + 0.2 - session.practiceClock.current.getTime()) *
      1000,
  );
  const initialId = session.round.firstLetterId;
  await practiceInput("az");
  assert.equal(session.isGameOver, true);
  assert.equal(session.round.correct, 6);
  assert.equal(session.round.wrong, 0);
  assert.equal(session.round.firstLetterId, initialId + 1);
  assertPracticeFeedback("late", -5);
});

test("same-event input and a stale frame cannot update a newly finished round", async () => {
  await mountSingleLetterPractice();
  const pendingFrame = [...frames.values()][0];
  await act(async () => {
    const input = session.inputRef.current;
    input.value = "zzzz";
    session.inputHandlers.onChange({ currentTarget: input });
    input.value = "a";
    session.inputHandlers.onChange({ currentTarget: input });
    pendingFrame(now);
  });
  assert.equal(session.round.wrong, 3);
  assert.equal(session.round.correct, 0);
  assert.equal(session.round.points, -45);
  assert.equal(session.isGameOver, true);
  assert.equal(frames.size, 0);
});

test("Play again resets once, preserves preferences, and enters a fresh countdown", async () => {
  await mountPractice();
  const difficulty = session.difficulty;
  const startingBpm = session.bpm;
  await act(async () => {
    session.metronome.changeVolume(0.25);
    await session.metronome.toggle();
  });
  await beginPractice();
  await step(6000);
  for (let attempt = 0; attempt < 2; attempt++)
    await practiceInput(wrongPracticeLetter(session.round.letters[0]));
  assert.equal(session.isGameOver, true);
  const oldMaximumId =
    session.round.firstLetterId + session.round.letters.length - 1;
  const oldAnimationRound = session.animationRound;
  const replay = [...host.querySelectorAll("button")].find(
    (button) => button.textContent === "Play again",
  );
  await act(async () => {
    replay.click();
    replay.click();
  });
  assert.equal(session.isGameOver, false);
  assert.equal(session.startFlow.phase, "countdown");
  assert.equal(session.startFlow.countdown, 4);
  assert.equal(session.animationRound, oldAnimationRound + 1);
  assert.equal(session.round.lives, 6);
  assert.equal(session.round.points, 0);
  assert.equal(
    session.round.correct + session.round.wrong + session.round.missed,
    0,
  );
  assert.equal(session.timingFeedback, null);
  assert.equal(session.bpm, startingBpm);
  assert.equal(session.difficulty, difficulty);
  assert.equal(session.metronome.enabled, false);
  assert.equal(session.metronome.volume, 0.25);
  assert.equal(session.practiceClock.current.getTime(), 0);
  assert.ok(session.timeline.targets[0].id > oldMaximumId);
  const fresh = session.round;
  await practiceInput("a");
  assert.equal(session.round, fresh);
  await step(80 + (4 * 60000) / startingBpm + 1);
  assert.equal(session.isPlaying, true);
  assert.equal(session.inputRef.current.disabled, false);
  assert.equal(document.activeElement, session.inputRef.current);
  assert.equal(session.practiceClock.current.getTime(), 0);
  await act(async () => session.playAgain());
  assert.equal(
    session.round,
    fresh,
    "a stale replay action cannot reset an active round",
  );
});

test("practice UI stops animation and metronome, plays the fatal miss, and reuses audio on replay", async () => {
  const fetchMock = mock.method(globalThis, "fetch", async (url) =>
    audioResponse(url),
  );
  await act(async () => root.render(h(PracticeSession)));
  const start = [...host.querySelectorAll("button")].find(
    (button) => button.textContent === "Start",
  );
  await act(async () => start.click());
  await step(80 + (4 * 60000) / rainPacing.medium.bpm + 1);
  for (let tick = 0; tick < 3; tick++) await step(4000);
  assert.match(host.textContent, /Game Over/);
  const input = host.querySelector("input[type=text]");
  assert.equal(input.disabled, true);
  const stats = host.querySelector("#typing-result").querySelectorAll("strong");
  assert.equal(stats[0].textContent, "0");
  assert.equal(stats[stats.length - 1].textContent, "-45");
  assert.equal(frames.size, 0);
  const context = audioContextFor("metronome-kick.mp3");
  assert.ok(context.sources.length > 0);
  assert.ok(
    context.sources.every((source) => source.stopped && source.disconnected),
  );
  const missContext = audioContextFor("miss-letter.mp3");
  const perfectContext = audioContextFor("arcade-jingle-C.mp3");
  assert.equal(
    perfectContext.sources.length,
    0,
    "expiry cannot play the perfect jingle",
  );
  assert.equal(missContext.sources.length, 3);
  assert.ok(
    missContext.sources.every((source) => !source.stopped),
    "Game Over permits the final miss cues to finish",
  );
  const replay = [...host.querySelectorAll("button")].find(
    (button) => button.textContent === "Play again",
  );
  assert.equal(document.activeElement, replay);
  await act(async () => replay.click());
  assert.ok(
    missContext.sources.every(
      (source) => source.stopped && source.disconnected,
    ),
    "replay cancels the previous round's cues",
  );
  assert.equal(input.disabled, true);
  assert.doesNotMatch(host.textContent, /Game Over/);
  assert.equal(host.querySelector("#typing-result strong").textContent, "6");
  await step(80 + (4 * 60000) / rainPacing.medium.bpm + 1);
  assert.equal(input.disabled, false);
  assert.equal(document.activeElement, input);
  assert.equal(contexts.length, 3);
  assert.equal(fetchMock.mock.callCount(), 3);
});

test("practice miss audio works with the metronome off and ignores correct timing grades", async () => {
  await mountSingleLetterPractice();
  await act(async () => {
    await session.metronome.toggle();
    await session.missSound.prepare();
  });
  assert.equal(session.metronome.enabled, false);
  const context = contexts[0];
  await practiceInput("a"); // Correct early: no miss cue.
  const perfect = session.timeline.targets[0];
  await step(
    (perfect.hitTimeSeconds - session.practiceClock.current.getTime()) * 1000,
  );
  await practiceInput("a");
  const late = session.timeline.targets[0];
  await step(
    (late.hitTimeSeconds + 0.2 - session.practiceClock.current.getTime()) *
      1000,
  );
  await practiceInput("a");
  assert.equal(context.sources.length, 0);
  assert.equal(session.round.lives, 4);
  await practiceInput("z");
  assert.equal(context.sources.length, 1);
  const expiring = session.timeline.targets[0];
  await step(
    (expiring.hitTimeSeconds +
      0.401 -
      session.practiceClock.current.getTime()) *
      1000,
  );
  assert.equal(session.isGameOver, true);
  assert.equal(context.sources.length, 2);
  assert.ok(context.sources.every((source) => !source.stopped));
  await practiceInput("z");
  await act(async () => session.metronome.changeVolume(0.5));
  assert.equal(
    context.sources.length,
    2,
    "ignored input and rerenders cannot replay a miss",
  );
  assert.equal(
    contexts.length,
    1,
    "miss playback does not depend on metronome initialization",
  );
});

test("mixed and fatal batches play one cue for each resolved miss", async () => {
  await mountSingleLetterPractice();
  await resizePracticeQueue(2);
  await act(async () => session.missSound.prepare());
  await step(session.timeline.targets[0].hitTimeSeconds * 1000);
  await practiceInput("za");
  assertPracticeFeedback("early", -5);
  assert.equal(
    contexts[0].sources.length,
    1,
    "a miss is audible even if the last character is correct",
  );
  await practiceInput("zzza");
  assert.equal(session.isGameOver, true);
  assert.equal(session.round.wrong, 3);
  assert.equal(
    contexts[0].sources.length,
    3,
    "characters ignored after the fatal result produce no cue",
  );
});

test("delayed fatal expiry plays each resolved miss and ignores the accompanying input", async () => {
  await mountSingleLetterPractice();
  await resizePracticeQueue(4);
  await act(async () => session.missSound.prepare());
  const last = session.timeline.targets[3];
  await practiceInput("z", last.hitTimeSeconds * 1000);
  assert.equal(session.round.missed, 3);
  assert.equal(session.round.wrong, 0);
  assert.equal(contexts[0].sources.length, 3);
  await step(0);
  assert.equal(contexts[0].sources.length, 3);
});

test("only correct perfect hits retrigger the jingle, independently of the metronome", async () => {
  await mountSingleLetterPractice();
  await act(async () => {
    await session.metronome.toggle();
    await session.perfectSound.prepare();
  });
  const context = audioContextFor("arcade-jingle-C.mp3");
  async function hitAt(offsetSeconds, letter = "a") {
    const target = session.timeline.targets[0];
    await step(
      (target.hitTimeSeconds +
        offsetSeconds -
        session.practiceClock.current.getTime()) *
        1000,
    );
    await practiceInput(letter);
  }
  await practiceInput("a"); // Early, not perfect.
  await hitAt(0.06); // Great.
  await hitAt(0.1); // Good.
  await hitAt(0.2); // Late.
  assert.equal(session.round.perfectHits, 0);
  assert.equal(context.sources.length, 0);
  await hitAt(0);
  assert.equal(session.round.perfectHits, 1);
  assert.equal(context.sources.length, 1);
  const first = context.sources[0];
  assert.equal(first.startTime, context.currentTime);
  await hitAt(0);
  assert.equal(session.round.perfectHits, 2);
  assert.equal(first.stopped, true);
  assert.equal(context.sources[1].startTime, context.currentTime);
  await hitAt(0, "z"); // Wrong despite perfect timing.
  assert.equal(session.round.perfectHits, 2);
  assert.equal(context.sources.length, 2);
  const expiring = session.timeline.targets[0];
  await step(
    (expiring.hitTimeSeconds +
      0.401 -
      session.practiceClock.current.getTime()) *
      1000,
  );
  assert.equal(session.isGameOver, true);
  await practiceInput("a");
  assert.equal(context.sources.length, 2);
  assert.equal(contexts.length, 1);
  assert.equal(session.metronome.enabled, false);
});

test("a perfect followed by a wrong letter in one batch plays both effects", async () => {
  await mountSingleLetterPractice();
  await resizePracticeQueue(2);
  await act(async () => {
    await Promise.all([
      session.missSound.prepare(),
      session.perfectSound.prepare(),
    ]);
  });
  await step(session.timeline.targets[0].hitTimeSeconds * 1000);
  await practiceInput("az");
  assertPracticeFeedback("miss", -15);
  assert.equal(session.round.perfectHits, 1);
  const perfectContext = audioContextFor("arcade-jingle-C.mp3");
  const missContext = audioContextFor("miss-letter.mp3");
  assert.equal(perfectContext.sources.length, 1);
  assert.equal(missContext.sources.length, 1);
  await practiceInput("zza");
  assert.equal(session.isGameOver, true);
  assert.equal(session.round.perfectHits, 1);
  assert.equal(perfectContext.sources.length, 1);
  assert.equal(missContext.sources.length, 3);
});

test("perfect playback resets and releases resources through restart, difficulty, and mode changes", async () => {
  const fetchMock = mock.method(globalThis, "fetch", async (url) =>
    audioResponse(url),
  );
  await mountSingleLetterPractice();
  await act(async () => session.perfectSound.prepare());
  const context = audioContextFor("arcade-jingle-C.mp3");
  await step(session.timeline.targets[0].hitTimeSeconds * 1000);
  await practiceInput("a");
  const first = context.sources[0];
  await act(async () => session.restart());
  assert.equal(first.stopped, true);
  assert.equal(session.round.perfectHits, 0);
  await beginPractice();
  await act(async () => session.perfectSound.prepare());
  await step(session.timeline.targets[0].hitTimeSeconds * 1000);
  await practiceInput("a");
  assert.equal(context.sources.length, 2);
  assert.equal(context.sources[1].startTime, context.currentTime);
  assert.equal(context.decodeCalls, 1);
  assert.equal(fetchMock.mock.callCount(), 1);
  await act(async () =>
    session.handleDifficultyChange({
      difficultyLevel: "hard",
      alphabetPool: "a",
    }),
  );
  assert.equal(context.sources[1].stopped, true);
  assert.equal(session.round.perfectHits, 0);
  await act(async () => root.render(h("div", null, "music mode")));
  assert.equal(context.state, "closed");
  assert.equal(context.gains[0].disconnected, true);
});
