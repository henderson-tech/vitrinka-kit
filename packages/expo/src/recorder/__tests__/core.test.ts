/**
 * `@vitrinka/expo/recorder/core` as a runtime without React Native or Expo sees
 * it: bundled with nothing but our own two packages resolvable, then run in a
 * bare context (no `process`, no `require`). Every test gets a fresh instance
 * with the REAL transport, on a clock its timers advance.
 */
import { beforeAll, describe, expect, it } from 'bun:test';
import { createContext, runInContext } from 'node:vm';

type Core = typeof import('../core');

const OWN = /^@vitrinka\/(link|redact)$/;
let bundle = '';

beforeAll(async () => {
  const out = await Bun.build({
    entrypoints: [`${import.meta.dir}/../core.ts`],
    format: 'cjs',
    target: 'browser',
    plugins: [
      {
        name: 'only-our-own-packages',
        setup(build) {
          build.onResolve({ filter: /^[^./]/ }, ({ path }) => {
            if (!OWN.test(path)) throw new Error(`the core reaches ${path}`);
            return undefined;
          });
        },
      },
    ],
  });
  bundle = await out.outputs[0].text();
});

interface Sent {
  method: string;
  url: string;
  auth: string | undefined;
  body: Record<string, unknown>;
}

function world() {
  let now = Date.now();
  const timers = new Map<number, ReturnType<typeof setTimeout> | null>();
  /** The delay of every timeout ever armed. */
  const armed: number[] = [];
  let ids = 0;
  class Clock extends Date {
    constructor(at?: string | number) {
      super(at ?? now);
    }
    static now() {
      return now;
    }
  }
  const sent: Sent[] = [];
  const server = { status: 200 };
  class Xhr {
    open() {}
    send() {}
    setRequestHeader() {}
  }
  const logged: unknown[][] = [];
  const g = {
    module: { exports: {} as Core },
    Date: Clock,
    Response,
    TextDecoder,
    XMLHttpRequest: Xhr,
    console: { log() {}, warn: (...a: unknown[]) => void logged.push(a), error: (...a: unknown[]) => void logged.push(a) },
    setTimeout(fn: () => void, ms = 0) {
      const id = ++ids;
      armed.push(ms);
      timers.set(
        id,
        setTimeout(() => {
          timers.delete(id);
          now += ms;
          fn();
        }, 0),
      );
      return id;
    },
    clearTimeout(id: number) {
      clearTimeout(timers.get(id) ?? undefined);
      timers.delete(id);
    },
    setInterval: () => (timers.set(++ids, null), ids), // held, never fired
    clearInterval: (id: number) => void timers.delete(id),
    async fetch(url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) {
      const { method = 'GET', headers, body } = init;
      sent.push({ method, url, auth: headers?.authorization, body: body ? JSON.parse(body) : {} });
      if (server.status !== 200) return new Response('no', { status: server.status });
      return Response.json(
        method === 'POST' && url.endsWith('/sessions')
          ? { id: 's1', project: 'p', environment: 'e', title: 'T' }
          : { board: { url: 'https://v.test/b/1' } },
      );
    },
  };
  runInContext(bundle, createContext(g));
  const core = g.module.exports;
  const kept: string[] = [];
  const stored = new Map<string, string>();
  const configure = (over: Partial<import('../platform').RecorderPlatform> = {}) => {
    core.configureRecorderPlatform({
      app: { os: 'ios', id: 'dev.host', version: '1.2.3', recorder: 'host/1' },
      window: () => ({ width: 390, height: 844, scale: 3 }),
      capture: async () => '/tmp/a.jpg',
      upload: async () => ({ status: server.status, body: '{"blobKey":"b"}' }),
      files: {
        keep: async (_tmp, name) => (kept.push(name), `/kept/${name}`),
        remove: async () => undefined,
      },
      ...over,
    });
    core.configureRecorderStorage({
      getString: (k) => stored.get(k),
      set: (k, v) => void stored.set(k, v),
      remove: (k) => void stored.delete(k),
    });
  };
  const events = () =>
    sent.filter((r) => r.url.endsWith('/events')).flatMap((r) => r.body.events as { seq: number; kind: string }[]);
  return { g, core, configure, sent, events, server, kept, timers, armed };
}

/** Let queued promises and zero-delay timers run. */
const settle = () => new Promise((r) => setTimeout(r, 30));

describe('recorder core on a bare runtime', () => {
  it('answers and remembers the route before anything is configured', async () => {
    const { core, configure, sent } = world();
    core.recordRoute({ pathname: '/settings', lane: 'settings' });
    core.recordTouch({ x: 1, y: 2 });
    core.recordAppState('background');
    expect(core.recorderStatus()).toEqual({ recording: false });
    expect(core.hasStoredRecording()).toBe(false);
    expect(() => core.installRecorder()).toThrow(/configureRecorderPlatform/);
    configure();
    await expect(core.startSession()).rejects.toThrow(/configureRecorder\(\)/);
    core.configureRecorder({ url: 'https://h.test' });
    await core.startSession();
    core.recordAppState('background');
    await settle();
    expect(sent.find((r) => r.url.endsWith('/events'))?.body.events).toMatchObject([
      { kind: 'nav', tabId: 'settings', tabHost: '/settings' },
    ]);
  });

  it('uninstall restores fetch, XHR and console and leaves no timer, with a recording still stored', async () => {
    const { g, core, configure, timers, armed } = world();
    configure();
    core.configureRecorder({ url: 'https://h.test' });
    const { open, send, setRequestHeader } = g.XMLHttpRequest.prototype;
    const before = { fetch: g.fetch, warn: g.console.warn, error: g.console.error };
    const uninstall = core.installRecorder();
    expect(core.installRecorder()).toBe(uninstall);
    await core.startSession({ idleStopMs: 60_000 });
    expect(g.fetch).not.toBe(before.fetch);
    expect(g.console.warn).not.toBe(before.warn);
    expect(g.XMLHttpRequest.prototype.send).not.toBe(send);
    core.recordTouch({ x: 1, y: 2 }); // debounced persist and flush timers, a capture in flight
    uninstall();
    uninstall();
    armed.length = 0;
    await settle();
    expect({ fetch: g.fetch, warn: g.console.warn, error: g.console.error }).toEqual(before);
    expect(g.XMLHttpRequest.prototype).toMatchObject({ open, send, setRequestHeader });
    expect(timers.size).toBe(0);
    expect(armed).toEqual([]); // the capture that finished meanwhile re-armed no flush or persist
    expect(core.hasStoredRecording()).toBe(true);
  });

  it('runs where fetch and XHR do not exist', () => {
    const { g, core, configure } = world();
    configure();
    Object.assign(g, { fetch: undefined, XMLHttpRequest: undefined });
    core.installRecorder()();
    expect(g.fetch).toBeUndefined();
  });
});

describe('a host-configured server', () => {
  it('sends the project and lane, and follows an address that changes mid-recording without ever capturing its own traffic', async () => {
    const w = world();
    const { g, core, configure, sent, events } = w;
    let release = () => {};
    const slow = new Promise<void>((r) => {
      release = r;
    });
    configure({
      // A platform that uploads through fetch, after reading the file.
      upload: async ({ url, headers }) => {
        await slow;
        const res = await g.fetch(url, { method: 'POST', headers });
        return { status: res.status, body: await res.text() };
      },
    });
    core.configureRecorder({ url: 'https://h.test/api/x/tok-1/', project: 'vorkee', environment: 'prod' });
    core.installRecorder();
    await core.startSession({ title: 'T' });
    expect(sent.find((r) => r.method === 'POST')).toMatchObject({
      url: 'https://h.test/api/x/tok-1/api/v1/sessions',
      auth: undefined, // the address authenticates; no empty bearer
      body: { app: 'dev.host', project: 'vorkee', environment: 'prod', meta: { recorder: 'host/1', platform: 'ios', appVersion: '1.2.3' } },
    });
    core.recordTouch({ x: 1, y: 2, text: 'Save' });
    await settle(); // the keyframe's upload is parked, addressed to tok-1
    core.configureRecorder({ url: 'https://h.test/api/x/tok-2', project: 'vorkee' });
    release();
    await g.fetch('https://app.test/data');
    await settle();
    const { sessionId, boardUrl } = (await core.stopSession()) ?? {};
    expect({ sessionId, boardUrl }).toEqual({ sessionId: 's1', boardUrl: 'https://v.test/b/1' });
    expect(sent.some((r) => r.url.includes('tok-1/api/v1/sessions/s1/shot'))).toBe(true);
    expect(sent.at(-1)).toMatchObject({ method: 'PATCH', url: 'https://h.test/api/x/tok-2/api/v1/sessions/s1' });
    const net = events().filter((e) => e.kind === 'net') as unknown as { payload: { url: string } }[];
    expect(net.map((e) => e.payload.url)).toEqual(['https://app.test/data']);
    expect(core.hasStoredRecording()).toBe(false);
  });

  it("captures the app's own requests to the server's origin and to a longer host", async () => {
    const { g, core, configure, events } = world();
    configure();
    core.configureRecorder({ url: 'https://h.test' });
    core.installRecorder();
    await core.startSession();
    await g.fetch('https://h.test/app/data');
    await g.fetch('https://h.test.au/data');
    await settle();
    await core.stopSession();
    const net = events().filter((e) => e.kind === 'net') as unknown as { payload: { url: string } }[];
    expect(net.map((e) => e.payload.url)).toEqual(['https://h.test/app/data', 'https://h.test.au/data']);
  });

  it('knows its own requests by the address a Request makes of the configured one', async () => {
    const { g, core, configure, events } = world();
    configure();
    core.configureRecorder({ url: 'https://H.test:443/api/x/tok-1' });
    core.installRecorder();
    await core.startSession();
    await g.fetch('https://h.test/api/x/tok-1/api/v1/sessions/s1/shot?seq=1', { method: 'POST' });
    await settle();
    await core.stopSession();
    expect(events().filter((e) => e.kind === 'net')).toEqual([]);
  });

  it('a kept keyframe whose file is gone does not hold up the rest, or Stop', async () => {
    const { core, configure } = world();
    let answer: 'offline' | 'gone' = 'offline';
    configure({
      upload: async () => {
        if (answer === 'offline') throw new Error('offline');
        return null;
      },
    });
    core.configureRecorder({ url: 'https://h.test' });
    core.installRecorder();
    await core.startSession();
    core.recordTouch({ x: 1, y: 2 });
    await settle(); // queued for a retry
    answer = 'gone';
    await core.stopSession();
    expect(core.hasStoredRecording()).toBe(false);
  });

  it('a 401 drops nothing: queue, keyframe and recording wait for the next token', async () => {
    const { core, configure, sent, events, server, kept } = world();
    configure();
    core.configureRecorder({ url: 'https://h.test', token: 'old' });
    core.installRecorder();
    await core.startSession();
    server.status = 401;
    core.recordTouch({ x: 1, y: 2 });
    await settle();
    // Named for its session: seqs start over in the next one, whose frame a late clean-up must not hit.
    expect(kept).toEqual(['pend-s1-3.jpg']);
    expect(core.recorderStatus()).toMatchObject({ recording: true, dead: false, queued: 3, health: 'offline' });
    await expect(core.stopSession()).rejects.toThrow(/3 item\(s\) kept/);
    expect(core.recorderStatus()).toMatchObject({ recording: true, paused: true, queued: 3 });
    server.status = 200;
    core.configureRecorder({ url: 'https://h.test', token: 'new' });
    sent.length = 0;
    expect(await core.stopSession()).toMatchObject({ sessionId: 's1' });
    expect(new Set(events().map((e) => e.seq))).toEqual(new Set([1, 2, 3]));
    expect(sent.every((r) => r.auth === 'Bearer new')).toBe(true);
  });

  it('joins concurrent starts and refuses one over a stored recording', async () => {
    const { core, configure, sent } = world();
    configure();
    core.configureRecorder({ url: 'https://h.test' });
    await Promise.all([core.startSession(), core.startSession()]);
    expect(sent.filter((r) => r.url.endsWith('/sessions'))).toHaveLength(1);
    await expect(core.startSession()).rejects.toThrow(/already running/);
  });
});
