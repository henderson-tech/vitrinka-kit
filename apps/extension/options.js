import { vtHeaders } from "./wire.js";
import { accountState, appLabel, browserName, deviceFlow, osName } from "./signin.js";

const $ = (id) => document.getElementById(id);
const send = (msg) => new Promise((res) => chrome.runtime.sendMessage(msg, res));
// Status line = manifest icon (check / circle-x) + words. The words can carry
// CLI/server strings, so they land as a text node — only the icon is markup.
const status = (el, icon, text, cls) => {
  el.textContent = "";
  if (icon) el.insertAdjacentHTML("beforeend", VT_ICONS.html(icon) + " ");
  el.append(text);
  el.className = cls || "";
};

chrome.storage.local.get(["base", "workspace"]).then(({ base = "", workspace = "" }) => {
  $("base").value = base;
  $("workspace").value = workspace;
});

// The stored credential, said in words. No token is ever shown or typed here:
// a person signs in (or links a recorder) through the approval page, so a
// personal token never has to be copied into a field. A token stored before
// sign-in existed, or taken from the CLI, keeps working until replaced — but
// the CLI's token is the one agents use, so it is named for what it reads as.
async function renderAccount() {
  const { token = "", tokenKind = "", workspace = "" } =
    await chrome.storage.local.get(["token", "tokenKind", "workspace"]);
  const el = $("account");
  const state = accountState({ token, tokenKind });
  const where = workspace ? ` · ${workspace}` : "";
  if (state === "none") status(el, null, "Not signed in — link this browser or sign in", "");
  else if (state === "recorder") status(el, "check", `Linked as a recorder${where}`, "ok");
  else if (state === "app") status(el, "check", `Signed in as you${where}`, "ok");
  else status(el, null, "Using a token from the vitrinka CLI or set by hand — what it records reads as your agent. Sign in so it reads as you.", "bad");
  $("signout").hidden = state === "none";
}
renderAccount();
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && ("token" in changes || "tokenKind" in changes || "workspace" in changes)) renderAccount();
});

// The background seeds empty settings from the CLI on first run; this is the
// override for a machine whose saved settings have gone stale — the CLI's copy
// is the one `vitrinka login` refreshes. Its token is stored as the CLI's, so
// the account line keeps nudging toward a sign-in of this browser's own.
$("fromCli").onclick = async () => {
  const st = $("status");
  st.textContent = "asking the vitrinka CLI…";
  st.className = "";
  const r = await send({ type: "vt-ext-config" });
  if (!r || !r.ok) {
    status(st, "circle-x", r && r.absent
      ? "no vitrinka CLI registered on this machine — run: vitrinka setup extension setup"
      : (r && r.error) || "the CLI did not answer", "bad");
    return;
  }
  const patch = {};
  if (r.base) patch.base = $("base").value = String(r.base).replace(/\/$/, "");
  if (r.workspace) patch.workspace = $("workspace").value = r.workspace;
  if (r.token) Object.assign(patch, { token: String(r.token), tokenKind: "cli" });
  await chrome.storage.local.set(patch);
  // An older CLI answers without a workspace. Say so rather than leaving the
  // field blank and letting the first call fail with workspace_required.
  status(st, "check",
    !r.token ? "base URL filled; the CLI has no token (run: vitrinka login) — or sign in above"
      : !r.workspace ? "filled, but the CLI named no workspace — type one, then Save & test"
        : "filled from the CLI — hit Save & test",
    r.token && r.workspace ? "ok" : "bad");
};

// Device-code dance (recorder decisions 2026-09-21 D5, app sign-in vt-3357):
// the same handshake the CLI and the in-app recorders use. Start → show the
// code, the approve link and the server-rendered QR → poll the claim → store
// the credential in the one slot the worker reads. Nothing here needs the CLI.
//   link   → kind "recorder": an ingest-only vkr_ token pinned to the
//            workspace the approver picked.
//   signin → kind "app": the person's own vkp_ sign-in; the server attributes
//            what it writes to the person, never to their agent.
let flowAbort = null;
async function runFlow(kind) {
  const base = $("base").value.trim().replace(/\/$/, "");
  const st = $("linkStatus");
  if (!base) {
    status(st, "circle-x", "type the base URL first", "bad");
    return;
  }
  try { new URL(base); } catch {
    status(st, "circle-x", "the base URL is not a URL — e.g. https://app.vitrinka.ai", "bad");
    return;
  }
  if (flowAbort) flowAbort.abort();
  const ac = new AbortController();
  flowAbort = ac;
  status(st, null, "asking vitrinka for a code…", "");
  const label = kind === "app"
    ? appLabel(navigator.userAgent, !!navigator.brave)
    : `${browserName(navigator.userAgent, !!navigator.brave)} on ${osName(navigator.userAgent)} · extension`;
  const r = await deviceFlow({
    base, kind, label, signal: ac.signal,
    onCode: ({ userCode, verifyUrl, qrUrl }) => {
      $("linkCode").textContent = userCode;
      $("linkOpen").href = verifyUrl;
      $("linkQr").src = qrUrl;
      $("linkBox").hidden = false;
      status(st, null, "waiting for approval…", "");
    },
  });
  // A newer flow (or Sign out) took over: its UI is not this flow's to touch.
  if (flowAbort !== ac) return;
  flowAbort = null;
  $("linkBox").hidden = true;
  if (!r.ok) {
    if (r.reason === "aborted") {
      status(st, null, "cancelled", "");
      return;
    }
    if (r.reason === "start") status(st, "circle-x", `could not start: ${r.message}`, "bad");
    else if (r.reason === "expired") status(st, "circle-x", `code expired — ${kind === "app" ? "sign in" : "link"} again`, "bad");
    else status(st, "circle-x", r.message || "failed", "bad");
    return;
  }
  const { claim } = r;
  if (kind === "app") {
    // The workspace field stays as typed: a personal sign-in acts in every
    // workspace its owner belongs to, and a pinned one still narrows it.
    await chrome.storage.local.set({ base, token: claim.token, tokenKind: "app" });
    status(st, "check", "signed in — what this browser records reads as you", "ok");
  } else {
    await chrome.storage.local.set({ base, workspace: claim.workspace || "", token: claim.token, tokenKind: "recorder" });
    $("workspace").value = claim.workspace || "";
    status(st, "check", `linked — records into ${claim.workspace || "your workspace"}`, "ok");
  }
}
$("link").onclick = () => runFlow("recorder");
$("signin").onclick = () => runFlow("app");
$("linkCancel").onclick = () => { if (flowAbort) flowAbort.abort(); };

// Sign out forgets the credential on this browser only; the token itself is
// revoked under vitrinka Settings → Access tokens.
$("signout").onclick = async () => {
  const inFlight = flowAbort;
  flowAbort = null;
  if (inFlight) inFlight.abort();
  $("linkBox").hidden = true;
  // The marker keeps the background from seeding the CLI's token back.
  await chrome.storage.local.remove("token");
  await chrome.storage.local.set({ tokenKind: "signedOut" });
  status($("linkStatus"), "check", "signed out on this browser — revoke the token under vitrinka Settings → Access tokens", "ok");
};

$("save").onclick = async () => {
  const base = $("base").value.trim().replace(/\/$/, "");
  const workspace = $("workspace").value.trim();
  await chrome.storage.local.set({ base, workspace });
  const { token = "" } = await chrome.storage.local.get("token");
  const st = $("status");
  st.textContent = "testing…";
  st.className = "";
  try {
    const headers = vtHeaders(token, workspace);
    const res = await fetch(`${base}/api/v1/version`, { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    status(st, "check", `connected (${(await res.json()).cli || "ok"})`, "ok");
  } catch (e) {
    status(st, "circle-x", String(e.message || e), "bad");
  }
};

// ---------------------------------------------------------------------------
// Recorder data (recorder-live D9). Nothing is dropped to make room (D8), so
// usage needs a visible home: per-session rows, an automatic sweep of what the
// SERVER says is finished, and a manual clear-all for everything else.

const fmtBytes = (n) => {
  if (!n) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n < 10 && i ? n.toFixed(1) : Math.round(n)} ${u[i]}`;
};

function row(label, value, live) {
  const el = document.createElement("div");
  el.className = "r" + (label === "total" ? " total" : "");
  const l = document.createElement("span");
  l.textContent = label;
  if (live) l.className = "live";
  const v = document.createElement("span");
  v.textContent = value;
  el.append(l, v);
  return el;
}

async function renderStorage() {
  const [stats, { rec }] = await Promise.all([
    send({ type: "vt-storage" }),
    chrome.storage.local.get("rec"),
  ]);
  const box = $("rows");
  box.textContent = "";
  if (!stats || !stats.count) {
    box.append(row("nothing queued", "0 B"));
    return;
  }
  for (const [sessionId, s] of Object.entries(stats.bySession)) {
    const live = rec && String(rec.sessionId) === String(sessionId);
    box.append(row(`session #${sessionId}${live ? " · recording" : ""}`,
      `${s.count} item(s) · ${fmtBytes(s.bytes)}`, live));
  }
  box.append(row("total", `${stats.count} item(s) · ${fmtBytes(stats.bytes)}`));
}

$("reap").onclick = async () => {
  const st = $("dataStatus");
  st.textContent = "checking with vitrinka…";
  st.className = "";
  const r = await send({ type: "vt-reap" });
  if (r && r.ok) status(st, "check", "finished sessions cleared", "ok");
  else status(st, "circle-x", (r && r.error) || "failed", "bad");
  renderStorage();
};

$("clear").onclick = async () => {
  if (!confirm("Delete every queued recording still held on this machine?")) return;
  const st = $("dataStatus");
  const r = await send({ type: "vt-clear-all" });
  if (r && r.ok) status(st, "check", "cleared", "ok");
  else status(st, "circle-x", (r && r.error) || "failed", "bad");
  renderStorage();
};

renderStorage();
