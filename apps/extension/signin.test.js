import { expect, test } from "bun:test";
import { accountState, appLabel, approvalUrl, deviceFlow, qrUrl } from "./signin.js";

// A scripted server: the start answer, then one claim answer per poll.
function server({ start = {}, claims = [], startStatus = 200 } = {}) {
  const calls = [];
  let i = 0;
  const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  const fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), headers: init.headers });
    if (url.endsWith("/api/v1/cli/auth")) {
      return reply(startStatus, { device_code: "dev-1", user_code: "ABCD-EFGH", kind: "app",
        verify_path: "/cli-auth?code=ABCD-EFGH", qr_path: "/cli-auth/qr?code=ABCD-EFGH",
        interval: 2, expires_in: 600, ...start });
    }
    const next = claims[i++];
    if (next instanceof Error) throw next;
    return reply(...(next || [202, { status: "pending" }]));
  };
  return { fetch, calls };
}

// A clock the sleeps advance, so expiry is tested without waiting.
function clock() {
  let t = 1_000;
  return { now: () => t, sleep: async (ms) => { t += ms; } };
}

test("the app sign-in starts kind app, polls past pending and a dropped poll, and returns the token", async () => {
  const srv = server({ claims: [[202, { status: "pending" }], new Error("offline"), [200, { token: "vkp_me", kind: "app" }]] });
  const c = clock();
  let shown;
  const r = await deviceFlow({ base: "https://app.example/w/x", kind: "app", label: "Chrome extension on macOS",
    fetch: srv.fetch, ...c, onCode: (code) => { shown = code; } });
  expect(r).toEqual({ ok: true, claim: { token: "vkp_me", kind: "app" } });
  expect(srv.calls[0].url).toBe("https://app.example/api/v1/cli/auth");
  expect(srv.calls[0].body).toEqual({ kind: "app", label: "Chrome extension on macOS" });
  expect(srv.calls.slice(1).every((x) => x.url === "https://app.example/api/v1/cli/auth/claim"
    && x.body.device_code === "dev-1")).toBe(true);
  // The claim door refuses a relayed bearer: the dance never sends one.
  expect(srv.calls.every((x) => !("authorization" in x.headers))).toBe(true);
  expect(shown).toEqual({ userCode: "ABCD-EFGH", verifyUrl: "https://app.example/cli-auth?code=ABCD-EFGH",
    qrUrl: "https://app.example/cli-auth/qr?code=ABCD-EFGH" });
});

test("a 404 claim is an expired code, and polling stops at expires_in", async () => {
  expect(await deviceFlow({ base: "https://a.example", kind: "app", label: "l",
    fetch: server({ claims: [[404, { error: "unknown or expired login request" }]] }).fetch, ...clock() }))
    .toEqual({ ok: false, reason: "expired" });

  const srv = server({ start: { expires_in: 10, interval: 2 } }); // pending forever
  expect(await deviceFlow({ base: "https://a.example", kind: "app", label: "l", fetch: srv.fetch, ...clock() }))
    .toEqual({ ok: false, reason: "expired" });
  expect(srv.calls.length - 1).toBe(5); // 10 s at 2 s a poll
});

test("a refused start and an unexpected claim status are failures with a reason", async () => {
  const start = await deviceFlow({ base: "https://a.example", kind: "app", label: "l",
    fetch: server({ startStatus: 503 }).fetch, ...clock() });
  expect(start).toEqual({ ok: false, reason: "start", message: "HTTP 503" });
  const claim = await deviceFlow({ base: "https://a.example", kind: "app", label: "l",
    fetch: server({ claims: [[500, { error: "claim failed" }]] }).fetch, ...clock() });
  expect(claim).toEqual({ ok: false, reason: "http", message: "HTTP 500" });
});

test("an abort ends the poll as aborted", async () => {
  const ac = new AbortController();
  const c = clock();
  const r = await deviceFlow({ base: "https://a.example", kind: "app", label: "l", fetch: server().fetch,
    now: c.now, signal: ac.signal, sleep: async (ms) => { c.sleep(ms); ac.abort(); } });
  expect(r).toEqual({ ok: false, reason: "aborted" });
});

test("the approval page prefers the server's absolute URL, and only an http(s) one", () => {
  expect(approvalUrl("https://a.example", { verify_url: "https://public.example/cli-auth?code=X", verify_path: "/cli-auth?code=X" }))
    .toBe("https://public.example/cli-auth?code=X");
  expect(approvalUrl("https://a.example", { verify_url: "javascript:alert(1)", verify_path: "/cli-auth?code=X" }))
    .toBe("https://a.example/cli-auth?code=X");
});

test("the stored credential is named for what it reads as", () => {
  expect(accountState({})).toBe("none");
  expect(accountState({ token: "vkr_x" })).toBe("recorder");
  expect(accountState({ token: "vkp_x", tokenKind: "app" })).toBe("app");
  // A token from before sign-in, or the CLI's, keeps working but reads as the agent.
  expect(accountState({ token: "vkp_x" })).toBe("other");
  expect(accountState({ token: "vkp_x", tokenKind: "cli" })).toBe("other");
});

test("the sign-in is labelled by browser and platform", () => {
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  expect(appLabel(mac)).toBe("Chrome extension on macOS");
  expect(appLabel(mac + " Edg/131.0.0.0")).toBe("Edge extension on macOS");
  expect(appLabel(mac, true)).toBe("Brave extension on macOS");
});

// A path from the server is joined to the configured origin and must stay on
// it: "@evil.example/x" or "//evil.example/x" would otherwise read as another
// host once parsed, so either falls back to the origin's own page (vt-3357).
test("a verify or QR path that would leave the configured origin is never used", async () => {
  for (const path of ["@evil.example/cli-auth", "//evil.example/cli-auth", "evil.example", ".evil.example/x"]) {
    expect(approvalUrl("https://a.example", { verify_path: path })).toBe("https://a.example/cli-auth");
    expect(qrUrl("https://a.example", { qr_path: path })).toBe("");
  }
  expect(qrUrl("https://a.example", { qr_path: "/cli-auth/qr?code=X" })).toBe("https://a.example/cli-auth/qr?code=X");
  expect(qrUrl("https://a.example", {})).toBe("");
});
