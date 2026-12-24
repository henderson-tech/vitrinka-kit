// signin.js — the device-code dance the options page runs, in ONE place for
// both of its doors: "Link this browser" (kind "recorder": an ingest-only vkr_
// token pinned to one workspace) and "Sign in as you" (kind "app": the
// person's own vkp_ sign-in, whose writes the server attributes to the person,
// never to their agent). Same handshake as `vitrinka login`: start → show the
// code and the approval page → poll the claim until approved or expired.
// Pure over its injected fetch/sleep/clock so the poll is unit-tested.

// The claim door answers 202 while the approver has not acted, 404 once the
// code is unknown or expired, and 200 with the credential exactly once
// (internal/auth/cliauth.go cliClaim). It refuses a relayed bearer, so the
// dance never sends one.
export async function deviceFlow({
  base, kind, label, onCode,
  fetch: f = globalThis.fetch,
  sleep = (ms, signal) => new Promise((r) => {
    const t = setTimeout(r, ms);
    if (signal) signal.addEventListener("abort", () => { clearTimeout(t); r(); }, { once: true });
  }),
  now = Date.now,
  signal,
}) {
  const origin = new URL(base).origin;
  let start;
  try {
    const res = await f(`${origin}/api/v1/cli/auth`, {
      method: "POST", headers: { "content-type": "application/json" }, signal,
      body: JSON.stringify({ kind, label }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    start = await res.json();
  } catch (e) {
    if (signal && signal.aborted) return { ok: false, reason: "aborted" };
    return { ok: false, reason: "start", message: String((e && e.message) || e) };
  }
  if (onCode) {
    onCode({
      userCode: start.user_code,
      verifyUrl: approvalUrl(origin, start),
      qrUrl: qrUrl(origin, start),
    });
  }
  const interval = Math.max(2, Number(start.interval) || 2) * 1000;
  const deadline = now() + (Number(start.expires_in) || 600) * 1000;
  while (!(signal && signal.aborted) && now() < deadline) {
    await sleep(interval, signal);
    if (signal && signal.aborted) break;
    let res;
    try {
      res = await f(`${origin}/api/v1/cli/auth/claim`, {
        method: "POST", headers: { "content-type": "application/json" }, signal,
        body: JSON.stringify({ device_code: start.device_code }),
      });
    } catch {
      continue; // a dropped poll is retried until the deadline
    }
    if (res.status === 202) continue;
    if (res.status === 404) return { ok: false, reason: "expired" };
    if (!res.ok) return { ok: false, reason: "http", message: `HTTP ${res.status}` };
    const claim = await res.json();
    if (!claim || !claim.token) return { ok: false, reason: "http", message: "the server approved but sent no token" };
    return { ok: true, claim };
  }
  return signal && signal.aborted ? { ok: false, reason: "aborted" } : { ok: false, reason: "expired" };
}

// The page the person approves on: the server's absolute verify_url when it
// knows its own public base (it may differ from an internal base this browser
// was given, and it is the server that mints the credential), else the
// configured origin + verify_path, held to that origin. Only an http(s) URL is
// opened; anything else falls back to the origin's own page.
export function approvalUrl(origin, start) {
  const abs = start && start.verify_url;
  if (abs && /^https?:\/\//i.test(abs)) return abs;
  return onOrigin(origin, start && start.verify_path) || origin + "/cli-auth";
}

// The QR image of the approval page, on the configured origin or none.
export function qrUrl(origin, start) {
  return onOrigin(origin, start && start.qr_path);
}

// origin + a server path, only when the joined URL still parses to that
// origin: "@host/x" or "//host/x" would otherwise send the person to another
// host. "" for anything else.
function onOrigin(origin, path) {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return "";
  try {
    const url = new URL(origin + path);
    return url.origin === origin ? url.href : "";
  } catch {
    return "";
  }
}

// What the stored credential is, for the options page and the HUD:
//   none     — nothing stored
//   recorder — a vkr_ ingest-only recorder token (device link or admin key)
//   app      — this browser's own sign-in (writes read as the person)
//   other    — a vkp_/vks_ token pasted before sign-in existed or taken from
//              the vitrinka CLI: it keeps working, but a CLI token is the one
//              agents use, so what it records reads as the person's agent.
export function accountState({ token = "", tokenKind = "" } = {}) {
  if (!token) return "none";
  if (/^vkr_/.test(token)) return "recorder";
  if (tokenKind === "app") return "app";
  return "other";
}

// The sign-in's label on the approval page and under Settings → Access tokens.
export function appLabel(ua = "", brave = false) {
  return `${browserName(ua, brave)} extension on ${osName(ua)}`;
}

export function browserName(ua = "", brave = false) {
  if (/Edg\//.test(ua)) return "Edge";
  if (/OPR\//.test(ua)) return "Opera";
  if (/Brave/.test(ua) || brave) return "Brave";
  if (/Chrome\//.test(ua)) return "Chrome";
  return "Browser";
}

export function osName(ua = "") {
  if (/Mac OS X/.test(ua)) return "macOS";
  if (/Windows/.test(ua)) return "Windows";
  if (/Android/.test(ua)) return "Android";
  if (/Linux/.test(ua)) return "Linux";
  return "this device";
}
