/**
 * The recorder without a client — `@vitrinka/expo/recorder/core`.
 *
 * No React, React Native or Expo anywhere in its import graph (a test walks
 * it), so it bundles and runs on any JavaScript runtime. The host says where to
 * send (`configureRecorder`), what the device can do
 * (`configureRecorderPlatform`) and where to keep things
 * (`configureRecorderStorage`), then installs it and drives it. State is the
 * module-level instance every other entry of this package shares.
 */
import { requirePlatform } from './platform';
import { getState, health, type RecorderHealthState, resumeTimers } from './queue';
import {
  elapsedOf,
  startSession as start,
  type StartOptions,
  stopSession as stop,
} from './session';
import { annotateState } from './state';
import { getRecorderStorage } from './storage';

export { captureHeldShot, type HeldShot } from './capture/shot';
export { configureRecorder, type RecorderConfig } from './config';
export { installRecorder, recordAppState, recordRoute, recordTouch } from './install';
export { configureRecorderPlatform, type RecorderPlatform } from './platform';
export type { RecorderHealthState } from './queue';
export {
  addAnnotation,
  addNote,
  cornersToRect,
  type StartOptions,
  togglePause,
  type ViewRect,
} from './session';
export { setAnnotating, subscribe as subscribeRecorder } from './state';
export { configureRecorderStorage, type RecorderStorage } from './storage';

export type RecorderStatus =
  | { recording: false }
  | {
      recording: true;
      sessionId: string;
      title: string;
      paused: boolean;
      /** The server will not take this recording any more; Stop ends it locally. */
      dead: boolean;
      deadReason: string;
      elapsedMs: number;
      shots: number;
      queued: number;
      /** The server confirmed it holds everything captured so far. */
      synced: boolean;
      health: RecorderHealthState;
    };

/** A recording is stored on this device: running now, or left by a restart. */
export function hasStoredRecording(): boolean {
  return getState() !== null;
}

/**
 * A new object on every call, and `elapsedMs` moves by itself: read it on
 * `subscribeRecorder` and on your own one-second tick for the clock.
 */
export function recorderStatus(): RecorderStatus {
  const rec = getState();
  if (!rec) return { recording: false };
  const h = health();
  return {
    recording: true,
    sessionId: rec.sessionId,
    title: rec.title,
    paused: rec.paused,
    dead: Boolean(rec.dead),
    deadReason: h.deadReason,
    elapsedMs: elapsedOf(rec),
    shots: rec.shots,
    queued: h.queued,
    synced: h.synced,
    health: h.state,
  };
}

let starting: Promise<RecorderStatus> | null = null;

/** Start a recording. Rejects while one is stored; a start under way is joined. */
export function startSession(opts: StartOptions = {}): Promise<RecorderStatus> {
  starting ??= startOnce(opts).finally(() => {
    starting = null;
  });
  return starting;
}

async function startOnce(opts: StartOptions): Promise<RecorderStatus> {
  // Everything local first: past the create, a failure orphans a server session.
  requirePlatform();
  getRecorderStorage();
  if (getState()) throw new Error('vitrinka: a recording is already running');
  resumeTimers();
  await start(opts);
  return recorderStatus();
}

/**
 * Drain, then close the recording. null = nothing was recording. Rejects, with
 * everything kept on the device, when the server cannot be reached: stop again
 * once online. Rejects too when the server had already refused the recording;
 * that one is over (`hasStoredRecording()` is false).
 */
export async function stopSession(): Promise<{ boardUrl?: string; sessionId: string } | null> {
  const sessionId = getState()?.sessionId;
  if (!sessionId) return null;
  const boardUrl = (await stop())?.board?.url;
  return boardUrl ? { sessionId, boardUrl } : { sessionId };
}

/** Annotate mode (the region marquee) is on. */
export function annotating(): boolean {
  return annotateState.active;
}
