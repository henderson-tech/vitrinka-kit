/**
 * Turning capture on and off, and what a client reports while it is on. The
 * React Native roots and every other host drive the recorder through these.
 */
import { patchConsole } from './capture/console';
import { patchNetwork } from './capture/net';
import { eventRoute, redactText } from './capture/redact';
import { shoot } from './capture/shot';
import { requirePlatform } from './platform';
import {
  armReconcile,
  flush,
  getState,
  haltTimers,
  persistNow,
  pushEvent,
  reconcile,
  resumeTimers,
  scheduleFlush,
} from './queue';
import { armIdleStop, disarmIdleStop, recoverRedactionPolicy } from './session';
import { setCurrentRoute } from './state';
import { getRecorderStorage } from './storage';

const LABEL_CAP = 120;

let uninstall: (() => void) | null = null;

/**
 * Patch fetch and XHR (each only if present) and console, and resume a stored
 * recording: drain its queue, re-apply its redaction policy, reconcile with the
 * server, watch its idle stop. Configure the server, platform and storage first.
 *
 * Returns the uninstall, which restores every patch and stops every timer; a
 * recording still running stays stored and resumes with the next install.
 * Idempotent both ways.
 */
export function installRecorder(): () => void {
  if (uninstall) return uninstall;
  // Both throw when missing: here, not later from a timer.
  requirePlatform();
  getRecorderStorage();
  resumeTimers();
  const restore = [patchNetwork(), patchConsole()];
  // An app restart mid-outage keeps the durable tail — kick a drain. A
  // recording recovered from storage also needs its reconcile poll re-armed
  // (intervals do not survive a JS reload).
  scheduleFlush();
  if (getState()) {
    // A JS reload dropped the in-memory rule set — re-apply the session's
    // policy before anything captures, and re-FETCH it if the start-time
    // fetch never settled (its promise died with the old runtime).
    recoverRedactionPolicy();
    armReconcile();
  }
  armIdleStop();
  const undo = (): void => {
    if (uninstall !== undo) return;
    uninstall = null;
    for (const fn of restore) fn();
    disarmIdleStop();
    haltTimers();
  };
  uninstall = undo;
  return undo;
}

/** The app navigated. Remembered while idle, so a recording starts on the right route. */
export function recordRoute(route: { pathname: string; lane?: string }): void {
  setCurrentRoute(route.pathname, route.lane ?? 'root');
  const r = eventRoute();
  pushEvent('nav', { route: r.tabHost }, r);
  void shoot('nav');
}

/** The person touched the screen at `x`,`y` (points); `text` labels what they touched. */
export function recordTouch(touch: { x: number; y: number; text?: string }): void {
  const text = redactText(touch.text)?.slice(0, LABEL_CAP);
  const r = eventRoute();
  pushEvent(
    'click',
    {
      x: Math.round(touch.x),
      y: Math.round(touch.y),
      route: r.tabHost,
      ...(text ? { text } : {}),
    },
    r,
  );
  void shoot('touch');
}

/**
 * Backgrounding is the moment before an OS kill: force the debounced buffer to
 * disk so the tail is never only in memory.
 *
 * 'inactive' gets the DISK write only. On iOS it fires for every Control
 * Center pull, notification banner, incoming call and app-switcher peek, so
 * kicking a network upload there would fire constantly during normal use. Only
 * a real 'background' transition uploads.
 */
export function recordAppState(state: 'active' | 'inactive' | 'background'): void {
  if (!getState()) return;
  if (state === 'active') {
    // Timers are suspended in the background: catch the queue and the
    // server-truth poll up as soon as the tester returns.
    void flush();
    void reconcile();
    return;
  }
  persistNow();
  if (state === 'background') void flush();
}
