/**
 * What the recorder needs from the device, behind one interface, so everything
 * above it runs on any JavaScript runtime. The React Native implementation is
 * ./expo-platform; a host on another runtime passes its own.
 */
import type { RecorderStorage } from './storage';

export interface RecorderPlatform {
  /** meta.platform, meta.appVersion, meta.recorder and the app id. */
  app: { os: string; id?: string; version?: string; recorder?: string };
  /** The window in points, and pixels per point. */
  window(): { width: number; height: number; scale: number };
  /**
   * A JPEG of what is on screen, as a temp file URI. `size` arrives only under
   * the blur policy: the image must then be exactly that many PIXELS, so
   * its text is unreadable, never the full frame. null = nothing to capture now.
   */
  capture(size?: { width: number; height: number }): Promise<string | null>;
  /**
   * POST a file's bytes. Resolves for every HTTP status, rejects when none came.
   * null = the file is gone, so no retry can ever send it.
   */
  upload(input: {
    url: string;
    headers: Record<string, string>;
    fileUri: string;
  }): Promise<{ status: number; body: string } | null>;
  files: {
    /**
     * Move a temp capture where it survives a restart and a cache purge;
     * returns its URI. The URI is stored and used after a restart, possibly
     * after an app update.
     */
    keep(tmpUri: string, name: string): Promise<string>;
    /** Idempotent. */
    remove(uri: string): Promise<void>;
  };
  /** Durable store used when `configureRecorderStorage()` was not called. */
  storage?: () => RecorderStorage;
}

let current: RecorderPlatform | null = null;

/** Install the platform. Call once, before `installRecorder()` or a start. */
export function configureRecorderPlatform(platform: RecorderPlatform): void {
  current = platform;
}

/** The platform, or null before one is configured. */
export function recorderPlatform(): RecorderPlatform | null {
  return current;
}

export function requirePlatform(): RecorderPlatform {
  if (!current) throw new Error('vitrinka: configureRecorderPlatform() must run first');
  return current;
}
