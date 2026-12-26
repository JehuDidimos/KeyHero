import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { act, createElement as h, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Window } from "happy-dom";
import { loadMountedModule } from "../scripts/load-mounted.mjs";

const { usePracticeMissSound } = await loadMountedModule(
  "hooks/usePracticeMissSound.ts",
);
let browser, root, host, sound, contexts, originals, fetchCalls;

class AudioContextStub {
  currentTime = 10;
  state = "suspended";
  destination = {};
  sources = [];
  decodeCalls = 0;
  buffer = { duration: 0.25 };
  constructor() {
    contexts.push(this);
  }
  async resume() {
    this.state = "running";
  }
  async close() {
    this.state = "closed";
  }
  async decodeAudioData() {
    this.decodeCalls++;
    if (this.state === "closed") throw new Error("Context closed");
    return this.buffer;
  }
  createBufferSource() {
    const source = {
      stopped: false,
      disconnected: false,
      connect() {},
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
}

beforeEach(() => {
  browser = new Window();
  contexts = [];
  fetchCalls = 0;
  originals = new Map();
  const globals = {
    window: browser,
    document: browser.document,
    Node: browser.Node,
    HTMLElement: browser.HTMLElement,
    AudioContext: AudioContextStub,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (url) => {
      fetchCalls++;
      assert.ok(url.endsWith("/miss-letter.mp3"));
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    },
  };
  for (const [name, value] of Object.entries(globals)) {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, {
      configurable: true,
      writable: true,
      value,
    });
  }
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

function Probe({ count, roundId, gameOver = false }) {
  sound = usePracticeMissSound({ resolvedMissCount: count, roundId });
  return h("output", null, gameOver ? "Game Over" : "Playing");
}

async function render(count = 0, roundId = 0, gameOver = false) {
  await act(async () =>
    root.render(h(StrictMode, null, h(Probe, { count, roundId, gameOver }))),
  );
}

test("miss audio initializes from prepare and reuses the MP3 buffer", async () => {
  await render();
  assert.equal(contexts.length, 0);
  assert.equal(fetchCalls, 0);
  await act(async () => sound.prepare());
  await act(async () => sound.prepare());
  assert.equal(contexts.length, 1);
  assert.equal(fetchCalls, 1);
  assert.equal(contexts[0].decodeCalls, 1);
  assert.equal(contexts[0].sources.length, 0);
});

test("each new miss schedules one cue without overlaps or duplicate rerender playback", async () => {
  await render();
  await act(async () => sound.prepare());
  await render(1);
  await render(3);
  await render(3);
  const context = contexts[0];
  assert.equal(context.sources.length, 3);
  assert.deepEqual(
    context.sources.map((source) => source.startTime),
    [10, 10.25, 10.5],
  );
  for (const source of context.sources)
    assert.equal(source.buffer, context.buffer);
});

test("a new round cancels old cues and resets playback time without reloading", async () => {
  await render();
  await act(async () => sound.prepare());
  await render(3);
  const context = contexts[0];
  const oldSources = [...context.sources];
  await render(0, 1);
  for (const source of oldSources) {
    assert.equal(source.stopped, true);
    assert.equal(source.disconnected, true);
    assert.equal(source.onended, null);
  }
  await act(async () => sound.prepare());
  await render(1, 1);
  assert.equal(
    context.sources.at(-1).startTime,
    10,
    "a new round does not inherit the old scheduling cursor",
  );
  assert.equal(context.decodeCalls, 1);
  assert.equal(fetchCalls, 1);
});

test("fatal miss cues finish naturally through Game Over", async () => {
  await render();
  await act(async () => sound.prepare());
  await render(3, 0, true);
  const sources = contexts[0].sources;
  assert.equal(sources.length, 3);
  await render(3, 0, true);
  for (const source of sources) {
    assert.equal(source.stopped, false);
    await act(async () => source.onended());
    assert.equal(source.disconnected, true);
  }
  await act(async () => root.render(h("div", null, "music mode")));
  assert.equal(contexts[0].state, "closed");
  assert.ok(
    sources.every((source) => !source.stopped),
    "naturally ended voices have already been released",
  );
});

test("misses during decoding play once when their current-round buffer is ready", async () => {
  let finishDecode;
  const decode = mock.method(
    AudioContextStub.prototype,
    "decodeAudioData",
    function () {
      return new Promise((resolve) => {
        finishDecode = () => resolve(this.buffer);
      });
    },
  );
  await render();
  let pendingPrepare;
  await act(async () => {
    pendingPrepare = sound.prepare();
  });
  await render(2);
  assert.equal(contexts[0].sources.length, 0);
  await act(async () => {
    finishDecode();
    await pendingPrepare;
  });
  assert.equal(contexts[0].sources.length, 2);
  await render(2);
  assert.equal(contexts[0].sources.length, 2);
  assert.equal(decode.mock.callCount(), 1);
});

test("late decoding cannot resurrect pending cues from a reset round", async () => {
  let finishDecode;
  mock.method(AudioContextStub.prototype, "decodeAudioData", function () {
    return new Promise((resolve) => {
      finishDecode = () => resolve(this.buffer);
    });
  });
  await render();
  let pendingPrepare;
  await act(async () => {
    pendingPrepare = sound.prepare();
  });
  await render(2);
  await render(0, 1);
  await act(async () => {
    finishDecode();
    await pendingPrepare;
  });
  assert.equal(contexts[0].sources.length, 0);
  await render(1, 1);
  assert.equal(contexts[0].sources.length, 1);
  assert.equal(fetchCalls, 1);
});

test("unmount closes audio, cancels queued sources, and ignores late loading", async () => {
  await render();
  await act(async () => sound.prepare());
  await render(2);
  await act(async () => root.render(h("div", null, "music mode")));
  assert.equal(contexts[0].state, "closed");
  assert.ok(
    contexts[0].sources.every(
      (source) => source.stopped && source.disconnected,
    ),
  );

  let finishFetch;
  mock.method(
    globalThis,
    "fetch",
    () =>
      new Promise((resolve) => {
        finishFetch = resolve;
      }),
  );
  await render();
  let pendingPrepare;
  await act(async () => {
    pendingPrepare = sound.prepare();
  });
  await render(1);
  await act(async () => root.render(h("div", null, "music mode")));
  await act(async () => {
    finishFetch({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    await pendingPrepare;
  });
  assert.equal(contexts[1].state, "closed");
  assert.equal(contexts[1].sources.length, 0);
});

test("failed loading is nonblocking and retries on the next prepare", async () => {
  const fetchMock = mock.method(globalThis, "fetch", async () => ({
    ok: false,
  }));
  await render();
  await act(async () => sound.prepare());
  await render(1);
  assert.equal(contexts[0].sources.length, 0);
  await render(0, 1);
  fetchMock.mock.mockImplementation(async () => ({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(8),
  }));
  await act(async () => sound.prepare());
  await render(1, 1);
  assert.equal(contexts[0].sources.length, 1);
  assert.equal(fetchMock.mock.callCount(), 2);
});
