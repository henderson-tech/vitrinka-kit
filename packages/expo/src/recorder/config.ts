/**
 * Where the recorder sends, and as whom. One module-level instance, read at the
 * moment of each request, so a host may change the address mid-recording.
 *
 * Two sources: `configureRecorder()` (the host's word, wins) and the values a
 * build bakes for the env-gated entry (./expo-defaults). They differ in what a
 * 401 means. A baked build authenticates with a device link (or an unattended
 * build's key), and a 401 says that credential is dead. A configured host
 * renews its own address or token, so there a 401 only says "not with this
 * one": nothing is forgotten or dropped, and the next attempt uses whatever
 * the host has configured by then.
 */
import { setSanitizeUrl } from './capture/redact';

export interface RecorderConfig {
  /**
   * Base address of the server; may carry a path (`https://host/api/x/<token>`).
   * The recorder appends `/api/v1/…`.
   */
  url: string;
  /** Sent as the bearer. Omit it when the address itself authenticates. */
  token?: string;
  /** Records into this project instead of the one the app id maps to. */
  project?: string;
  /** Server lane; omitted, the server's app-id rule decides. */
  environment?: string;
  /** Rewrites every captured route and request URL before redaction. */
  sanitizeUrl?: (url: string) => string;
}

interface ActiveConfig {
  url: string;
  token: string;
  project: string;
  environment: string;
  /** False for the values a build baked. */
  byHost: boolean;
}

const NONE: ActiveConfig = { url: '', token: '', project: '', environment: '', byHost: false };

let active: ActiveConfig = NONE;

/**
 * Every address used so far, newest last. A request can outlive the address it
 * was sent to, and it is still the recorder's own traffic.
 */
const ownBases: string[] = [];
const OWN_BASES_KEPT = 64;

function activate(next: ActiveConfig): void {
  active = { ...next, url: next.url.replace(/\/+$/, '') };
  if (!active.url) return;
  for (const base of new Set([active.url, normalized(active.url)])) {
    if (!ownBases.includes(base)) ownBases.push(base);
  }
  while (ownBases.length > OWN_BASES_KEPT) ownBases.shift();
}

/** As a `Request` spells it: the host in lower case, no default port. A bare runtime has no `URL`. */
function normalized(url: string): string {
  const [, scheme = '', host = '', rest = ''] = /^(https?):\/\/([^/?#]*)(.*)$/i.exec(url) ?? [];
  if (!scheme) return url;
  const secure = scheme.toLowerCase() === 'https';
  return `${secure ? 'https' : 'http'}://${host.toLowerCase().replace(secure ? /:443$/ : /:80$/, '')}${rest}`;
}

/**
 * Point the recorder at a server. Each call is the WHOLE configuration: a field
 * left out is unset, not kept. Call it again at any time, also mid-recording;
 * the next request uses the new values.
 */
export function configureRecorder(config: RecorderConfig): void {
  activate({
    url: config.url,
    token: config.token ?? '',
    project: config.project ?? '',
    environment: config.environment ?? '',
    byHost: true,
  });
  setSanitizeUrl(config.sanitizeUrl);
}

/** The env-gated entry's baked values; never overrides a host's own. */
export function bakeRecorderConfig(config: { url: string; token: string }): void {
  if (active === NONE) activate({ ...NONE, ...config });
}

export function recorderConfig(): Readonly<ActiveConfig> {
  return active;
}

/**
 * Is `url` one of the recorder's own requests, to any address it has used? Only
 * its API is: the app may have other business on the same origin, or on a host
 * whose name merely begins the same.
 */
export function isOwnUrl(url: string): boolean {
  return ownBases.some((base) => url.startsWith(`${base}/api/v1/`));
}

/** A 401 under a host's configuration: retry, the host renews its credential. */
export function awaitsNewCredential(status: number): boolean {
  return status === 401 && active.byHost;
}

/** Test-only. */
export function __resetConfigForTests(): void {
  active = NONE;
  ownBases.length = 0;
}
