/**
 * Screenshot keyframes — the platform's `capture()`, throttled like the extension's
 * captureVisibleTab path. Direct upload keeps the allocated seq; a failed
 * upload persists the JPEG to disk and rides the pending queue, gap-filling
 * the stream on a later retry.
 */

import { eventRoute, pixelPolicy } from './redact';

import { uploadShot } from '../api';
import { recorderPlatform, requirePlatform } from '../platform';
import {
  countShot,
  getState,
  isSessionLive,
  nextSeq,
  persistShotFile,
  pushRawEvent,
  queuePendingShot,
  scheduleFlush,
  trackCapture,
} from '../queue';
import { notify } from '../state';

const SHOT_THROTTLE_MS = 700;
const PAINT_MS = 80;
/** A pushed screen is still sliding in when its navigation is reported. */
const SCREEN_ARRIVES_MS = 420;
/** How soon a navigation asks again while a slow capture is under way. */
const SHOT_RETRY_MS = 100;

/**
 * Downscale width used when the workspace policy demands pixel masking
 * (`maskAllText` ⇒ pixelPolicy 'blur'). Screenshots carry real rendered text
 * — there is no DOM to mask — so the frame is captured at a resolution where
 * text is unreadable while layout, color and navigation state survive.
 */
const BLUR_WIDTH = 96;

/**
 * Capture sizing for the active redaction rules: normal captures pass no size
 * (full fidelity of the frame); under 'blur' the output is resized to
 * BLUR_WIDTH keeping the window's aspect ratio.
 */
function blurSize(): { width: number; height: number } | undefined {
  if (pixelPolicy() !== 'blur') return undefined;
  const { width, height } = requirePlatform().window();
  const aspect = width > 0 && height > 0 ? height / width : 2;
  return { width: BLUR_WIDTH, height: Math.max(1, Math.round(BLUR_WIDTH * aspect)) };
}

/**
 * Captured-image pixels per view POINT for a capture taken right now: screen
 * density normally, BLUR_WIDTH / window width under 'blur'. Annotation rects
 * must convert with THIS scale — a blurred frame is only BLUR_WIDTH px wide,
 * so density-scaled coordinates would land far outside the image.
 */
function captureScale(): number {
  const { width, scale } = requirePlatform().window();
  if (pixelPolicy() !== 'blur') return scale;
  return width > 0 ? BLUR_WIDTH / width : 1;
}

/** Let the frame that triggered the capture (a transition, a ripple) paint first. */
function painted(ms = PAINT_MS): Promise<void> {
  return new Promise((res) => {
    const settle = () => setTimeout(res, ms);
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(settle);
    else settle();
  });
}

/** Release a temp capture we are not going to send. */
function discardTmp(uri: string): void {
  void requirePlatform()
    .files.remove(uri)
    .catch(() => undefined);
}

let lastShot = 0;
let inFlight: Promise<void> | null = null;
/** The screen a throttled navigation arrived on, still owed its picture. */
let owed: ReturnType<typeof setTimeout> | null = null;

/** Stop drops what is owed: taken after the last drain, it would reach nobody. */
export function clearOwed(): void {
  if (owed) clearTimeout(owed);
  owed = null;
}

/** Test-only: clear the throttle so consecutive cases each get a capture. */
export function __resetShotThrottleForTests(): void {
  lastShot = 0;
  inFlight = null;
  clearOwed();
}

/**
 * Start a keyframe capture. The in-flight promise is published to the queue
 * layer so Stop can settle it before draining: the tap on Stop itself starts a
 * screenshot which allocates its seq ~80ms later, i.e. after the drain snapshot
 * — the session would be PATCHed done with that seq missing.
 */
export function shoot(reason: 'nav' | 'touch' | 'start'): Promise<void> {
  const rec = getState();
  if (!rec || rec.paused || rec.dead || !recorderPlatform()) return Promise.resolve();
  const now = Date.now();
  const wait = lastShot + SHOT_THROTTLE_MS - now;
  if (wait > 0 || inFlight) {
    // The tap that opens a screen pictures the one it leaves, so the navigation
    // right after it lands in the throttle. Dropped, the new screen would have
    // no picture until its own first tap, and notes about it would show the old one.
    if (reason === 'nav') {
      clearOwed();
      const session = rec.sessionId;
      owed = setTimeout(() => {
        owed = null;
        if (isSessionLive(session)) void shoot('nav');
      }, Math.max(wait, SHOT_RETRY_MS));
    }
    return Promise.resolve();
  }
  clearOwed();
  lastShot = now;
  const run = trackCapture(doShoot(reason)).finally(() => {
    inFlight = null;
  });
  inFlight = run;
  return run;
}

/**
 * A keyframe frozen at annotate drag-release, or as a note opens, waiting for its note. The frame
 * is captured (and its seq allocated) IMMEDIATELY — before the composer or
 * keyboard can appear — so the annotation rect refers to exactly the pixels
 * the tester circled. `commit(noteTs)` emits it with ts = noteTs + 1ms: the
 * projection walks events by (ts, seq), so the annotate-note lands just before
 * THIS shot and its rect binds to this frame (pendingAnnots in vitrinka's
 * handlers_session_project.go). `discard` releases the temp JPEG; the seq gap
 * it leaves behind is fine (the ingest contract tolerates gaps).
 */
export interface HeldShot {
  /**
   * Captured-image pixels per view POINT for THIS frame (screen density, or
   * BLUR_WIDTH/window-width when the frame was captured blurred). Annotation
   * rects convert view points to image pixels with this scale.
   */
  scale: number;
  /** The screen's route as the picture was asked for; the note about it carries the same. */
  route: { tabId: string; tabHost: string };
  /**
   * An annotation's rect binds to the frame after it; a plain note belongs to the
   * frame before it. Both are emitted at the note's moment, so no keyframe taken
   * while the composer was open can come between.
   */
  commit(noteTs: string, place?: 'after' | 'before'): void;
  discard(): void;
}

/**
 * Capture and hold a keyframe for the annotate flow. Bypasses the throttle —
 * a deliberate annotation always deserves its own frame. Returns null when
 * there is no live unpaused session or the capture fails.
 */
export async function captureHeldShot(): Promise<HeldShot | null> {
  const rec = getState();
  if (!rec || rec.paused || rec.dead || !recorderPlatform()) return null;
  const origin = rec.sessionId;
  let tmpUri: string;
  let frameScale = 1;
  let route = eventRoute();
  try {
    await painted(); // the marquee's final frame
    if (!isSessionLive(origin) || getState()?.paused) return null;
    // Freeze the scale at capture time — a policy flip between the capture
    // and the note commit must not desync rect space from the pixels.
    frameScale = captureScale();
    route = eventRoute();
    const captured = await requirePlatform().capture(blurSize());
    if (captured === null) return null;
    tmpUri = captured;
  } catch (e) {
    console.warn('vitrinka: annotate capture failed', e);
    return null;
  }
  if (!isSessionLive(origin)) {
    discardTmp(tmpUri);
    return null;
  }
  // Allocate the seq NOW: it must predate any seq the note (or unrelated
  // captures) allocate while the composer is open.
  const seq = nextSeq();
  if (seq === null) {
    discardTmp(tmpUri);
    return null;
  }
  let settled = false;
  return {
    scale: frameScale,
    route,
    commit: (noteTs, place = 'after') => {
      if (settled) return;
      settled = true;
      // 'after' is 1ms later: past the annotation, ahead of anything else. 'before'
      // is the same instant with the lower seq, and events are read by (ts, seq).
      const ts = place === 'before' ? noteTs : new Date(Date.parse(noteTs) + 1).toISOString();
      const reason = place === 'before' ? 'note' : 'annotate';
      void trackCapture(commitHeldShot(origin, seq, tmpUri, route, ts, reason));
    },
    discard: () => {
      if (settled) return;
      settled = true;
      discardTmp(tmpUri);
    },
  };
}

/** Upload + emit a held keyframe. Same retry discipline as doShoot. */
async function commitHeldShot(
  origin: string,
  seq: number,
  tmpUri: string,
  route: { tabId: string; tabHost: string },
  ts: string,
  reason: 'annotate' | 'note',
): Promise<void> {
  if (!isSessionLive(origin)) return void discardTmp(tmpUri);
  countShot();
  notify();
  const payload = { route: route.tabHost, reason };
  try {
    const up = await uploadShot(origin, seq, tmpUri);
    if (!isSessionLive(origin)) return void discardTmp(tmpUri);
    pushRawEvent({
      seq,
      ts,
      tabId: route.tabId,
      tabHost: route.tabHost,
      kind: 'shot',
      blobKey: up.blobKey,
      payload,
    });
    // Blob delivered — the temp JPEG must not outlive the commit (one leaked
    // file per annotation otherwise).
    discardTmp(tmpUri);
  } catch (e) {
    console.warn('vitrinka: annotate shot upload failed — queued for retry', e);
    const fileUri = await persistShotFile(tmpUri, origin, seq);
    await queuePendingShot({
      seq,
      ts,
      tabId: route.tabId,
      tabHost: route.tabHost,
      sessionId: origin,
      payload,
      fileUri,
    });
    scheduleFlush();
  }
}

async function doShoot(reason: 'nav' | 'touch' | 'start'): Promise<void> {
  const rec = getState();
  if (!rec) return;
  // The session this keyframe belongs to. Every await below is a point where
  // Stop may have completed (its capture wait is deadline-bounded since
  // and a NEW session may have started: without re-checking, a slow
  // capture allocated a seq from session B, uploaded under session A's id, and
  // pushed the event into B's stream.
  const origin = rec.sessionId;
  try {
    await painted(reason === 'nav' ? SCREEN_ARRIVES_MS : PAINT_MS);
    // Paused while it waited: what is on screen now is not to be recorded.
    if (!isSessionLive(origin) || getState()?.paused) return;
    // The picture's own route: a tap may move on while it is taken.
    const route = eventRoute();
    // From here on a temp JPEG exists on disk, so every early return must clean
    // it up — an abandoned keyframe otherwise leaks a file per capture that
    // outlived its session.
    const tmpUri = await requirePlatform().capture(blurSize());
    if (tmpUri === null) return;
    // Allocate the seq only while the ORIGIN session is still current.
    if (!isSessionLive(origin)) return void discardTmp(tmpUri);
    const seq = nextSeq();
    if (seq === null) return void discardTmp(tmpUri);
    countShot();
    notify();
    const ts = new Date().toISOString();
    const payload = { route: route.tabHost, reason };
    try {
      const up = await uploadShot(origin, seq, tmpUri);
      // The blob is already on the server; without its pointer event it is
      // unreferenced, which the server's own retention handles. Locally we still
      // release the temp file rather than leaking it.
      if (!isSessionLive(origin)) return void discardTmp(tmpUri);
      pushRawEvent({
        seq,
        ts,
        tabId: route.tabId,
        tabHost: route.tabHost,
        kind: 'shot',
        blobKey: up.blobKey,
        payload,
      });
      // Delivered — release the temp file on the success path too (it used to
      // linger for the life of the process, one JPEG per keyframe).
      discardTmp(tmpUri);
    } catch (e) {
      // Not lost: the JPEG rides the disk-backed pending queue and retries
      // ahead of the next flushes, keeping its allocated seq.
      console.warn('vitrinka: shot upload failed — queued for retry', e);
      const fileUri = await persistShotFile(tmpUri, origin, seq);
      // Still bound to `origin`: the pending drain drops items whose session
      // is gone, which is the correct outcome for a keyframe that outlived it.
      await queuePendingShot({
        seq,
        ts,
        tabId: route.tabId,
        tabHost: route.tabHost,
        sessionId: origin,
        payload,
        fileUri,
      });
      scheduleFlush();
    }
  } catch (e) {
    console.warn('vitrinka: capture failed', e);
  }
}
