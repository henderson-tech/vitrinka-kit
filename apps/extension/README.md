# Vitrinka Journey Recorder (browser extension)

Records manual-testing journeys — screenshots, clicks, API calls (full bodies
via CDP), console errors, rrweb DOM stream, quick notes — into vitrinka as a
live session that projects onto a journey board with the tab-lanes timeline
sidebar. Decisions: `docs/specs/2026-07-24-journey-recorder-decisions.md`.

## Install (dev)

1. `chrome://extensions` → Developer mode → **Load unpacked** → `apps/extension/`.
2. Open the extension's **Settings** (or right-click the icon → Options): set
   the vitrinka base URL (`https://app.vitrinka.ai`, or a local
   `http://127.0.0.1:8896`) and press **Link this browser** — vitrinka shows
   a code, you approve it in a signed-in tab (or scan the QR with a phone),
   and the browser receives an ingest-only `vkr_` recorder token pinned to
   the workspace you picked (recorder decisions 2026-09-21 D5; the same
   device-code dance as `vitrinka login` and the in-app recorders). Under
   For an account that records into several workspaces, press **Sign in as
   you** instead: the same approval (kind `app`) gives the browser the
   person's own `vkp_` sign-in, whose writes the server attributes to the
   person rather than their agent (vt-3357). No token is ever pasted. With no
   workspace pinned under **Advanced**, each recording then resolves its
   workspace from the tab's host across every workspace the owner belongs to
   (`GET /api/v1/recorder/resolve`) — a fixit tab records into fixit, an
   example-platform tab into example-platform. A host two workspaces both
   claim asks you to pin one there. A token stored before sign-in existed, or
   taken from the CLI, keeps working until replaced; Settings names it as
   reading as your agent.
3. In vitrinka, give the project its domain rules
   (`PUT /api/v1/projects/{project}/settings`), e.g.
   `{"domains":[{"pattern":"*.fixit.dev.example-host.test","environment":"development"}]}` —
   the popup shows which project/environment the current tab resolves to.

Loading `apps/extension/` straight from the checkout is the dev flow; testers
install the released folder via `vitrinka setup extension setup` (see `INSTALL.md`).

### Devbox verification

The root `devbox.yaml` runs `apps/extension/e2e/fixture.ts` on the kit app's
`web` port: a synthetic form and recorder API, not a source-directory server.
Use the current address from `devbox url` for both the page and the recorder
base URL, with workspace `qa` and a dummy token — never production credentials.
The fixture keeps recordings in memory; `/__qa/state` exposes captured events,
chunks, `/shot` uploads and each `attachment` event beside its upload, and
`POST /__qa/mode` with `{"mode":"strict"}` or `{"mode":"failed"}` exercises
text masking or policy failure, `{"mode":"legacy"}` a policy answer without
`attachments` (an older server: no paperclip) — any other answered policy
carries `attachments: true` (`default` restores the default policy). A packaged store archive is available only at
`/__qa/store.zip`; unknown paths return 404.

`devbox run --no-up test` runs the build, typecheck and unit gates without
starting the fixture. Extension packaging (`apps/extension/dist.sh`) needs
`zip` and `unzip`, declared under `system_packages.apt` in the recipe. A guest
missing those tools needs the Devbox-reported provisioning fix, not a raw
package installation. Browser verification additionally needs a Chrome
session that permits this extension; an installation acknowledgement alone
is not evidence that its service worker or capture ran.

## Updates (how the popup can install one)

An unpacked extension never auto-updates, but Chrome re-reads the whole folder
on `chrome.runtime.reload()` — so an update is "swap the files, then reload".
The extension cannot write its own folder, so the `vitrinka` CLI does it, reached
over a native-messaging host (`in.vitrinka.updater` → `vitrinka setup extension host`,
4-byte-length + JSON frames on stdio). Three commands: `config` hands the
extension this machine's base URL, workspace and token, `check` compares the
folder on disk against the marketplace, `update` downloads + checksum-verifies
+ swaps.

Two things to know before touching any of it:

- **`manifest.json` pins `key`.** An unpacked extension's id is otherwise a hash
  of its install path, and the host manifest's `allowed_origins` must name one
  fixed id — so the key is what makes the pair line up on every machine. It is
  a public key; nothing there is secret. Changing it changes the id, which
  orphans every installed copy's `chrome.storage.local`.
  `TestExtHostManifestAndShim` asserts the host manifest still names
  `lidjccailicbgjdfaplpgmbmmecehlfo`, and `TestExtShimNamesALiveCommand`
  asserts the shim execs a command the CLI actually resolves — a shim naming a
  moved command dies before reading its first frame, which the popup reports
  only as "Native host has exited".
- **`version.js` is shared** by the worker and the popup so both answer "is
  there an update?" identically; the CLI's `compareVersions` is pinned against
  it by the same test. Anything added to the folder must also be listed in
  `dist.sh`, or the release ships an extension that dies on first import —
  `TestDistShipsEverySourceFile` fails the build instead of letting that ship.
- **`wire.js` is the ONE place a request's credentials are built.** A `vkp_`
  token acts in every workspace its owner belongs to, so the base URL alone is
  not an address: `X-Vitrinka-Workspace` names the tenant and the server
  answers `401 workspace_required` without it. A browser WebSocket carries
  neither header, so the pair socket gets BOTH stamped by the session
  declarativeNetRequest rule — add a header to one path and you must add it to
  the other. The workspace a call names is the LIVE SESSION's (`rec.workspace`,
  pinned at start from the host lookup or the options page) over the options
  page's global default — `activeWorkspace()` in `background.js` is the one
  reading; never read `workspace` straight from config on a session path.
- **The HUD and the ONE recorder codec are `@vitrinka/web`'s, never written
  here.** `vendor/vitrinka-hud.iife.js` is the package's `build/hud.iife.js`
  (`globalThis.VitrinkaHud.mount`) and `vendor/vitrinka-one.iife.js` its
  `build/one.iife.js` (`globalThis.VitrinkaOne`, the claim on `<html>` and the
  `vitrinka:hello` / `command` / `ack` events a page recorder speaks), both
  pinned in `vendor/vitrinka-hud.pin.json` and written only by
  `go run ./tools/vendor-hud` (bump: edit the pin's `version`, run it, commit
  the pin and the bundles; `-check` in CI, `TestVendoredBundlesMatchPin`
  offline). The extension adds only its chrome side: `content.js` claims a
  captured document under the recording's `generation` (or yields to a page
  recorder that holds it), `one.js` is the endpoint registered in every other
  http(s) tab while it records, and `background.js` owns the Start probe, the
  command relay and the endpoints' lifecycle. `content.js`
  supplies its `HudController` — a thin adapter over the worker's messages
  (`vt-status`/`vt-paused`/`vt-health` paint the recording; `vt-hud*` carry
  the account, prefs and recents `background.js` keeps in
  `chrome.storage.local`). The HUD's sheet portals into the topmost open
  dialog itself, so a page's focus trap or a native modal never steals the
  textarea. A pill or sheet change ships from the kit, then a pin bump here.
  The pair panel is the one surface the HUD has no seat for: it keeps its own
  small shadow host in `content.js`, just inside the HUD's spot.
- **A session id is a number per base AND workspace.** The options page can
  switch either, and `#12` exists on two servers and in two workspaces of
  one, so whatever outlives the live recording names its scope beside the id:
  a recent is `(base, workspace, sessionId)` and the HUD lists only the
  current scope's; the board wait (`awaiting.scope`) and a queued tail
  (`queueScope:<id>`) are asked only of their own base, in their own
  workspace (`api(…, { base })` refuses a read whose base moved). Never match
  a stored session by id alone, and never send the token to an entry's base
  unless it is the configured one. Recents from before 0.9.1 named no base
  and are dropped. The IndexedDB queue itself is still keyed
  `[sessionId, seq]`, so Start/Continue refuse an id whose other-scope tail
  is still queued (`refuseForeignTail`) rather than mix the two.
- **Stored read-modify-writes run on a `serialized()` chain** (`withLock` for
  `rec`, `withRecents`, `withPrefs`): every `chrome.storage.local`
  get→await→set that two messages can reach at once needs one, or the
  slower writer restores what the other just changed. A decision two state
  reads feed belongs under the lock their writers share: a `queueScope`
  marker is written with its `rec` and pruned under `withLock`. A request
  checked against a credential is sent with that same settings read
  (`api(…, { cred })`), since Settings relinks by writing storage directly.

Without the host (no CLI on the machine) every path above degrades to the old
manual banner — download, unzip over the folder, ↻.

## Use

- **Start** from the popup on any tab whose host matches a project rule. Other
  tabs on the same project's domains join the session automatically (multi-tab
  journeys: admin + web side by side).
- **With a page's own recorder it is ONE recorder**
  (`docs/specs/2026-10-12-extension-page-recorder-one-decisions.md`): a page
  can embed `@vitrinka/web`'s recorder (example-app.client.example, FixIt web) while this
  extension is installed. The first to start leads; the other hides its pill
  and becomes a remote — the page recorder's pause, stop and note act on the
  extension's recording, the popup's Pause / Stop act on a page's — and a
  second Start anywhere is refused with where the recording lives. The
  `Alt+Shift+A/N/P` commands reach the active tab's recorder whether or not
  the extension records, because Chrome hands a bound command chord to the
  worker and never to the page.
- The **HUD** is the same pill the in-app recorder shows (`@vitrinka/web` 0.5.0):
  rec dot · timer · sync chip · pause · note · annotate · ■ stop · ⋯, at one of
  eight spots or tucked into an edge. Shortcuts: `Alt+Shift+A` annotate (click
  an element OR drag any region, note, Enter sends, ⇧Enter newline, Esc / ✕ /
  click outside cancels), `Alt+Shift+N` note, `Alt+Shift+P` pause,
  `Alt+Shift+S` stop. The ⋯ menu names the account (`GET /api/v1/recorder/me`,
  `vkr_` tokens only, 8 s cap; a `vkp_`/`vks_` token reads `API token ·
  <workspace>`, a failed read the cached account or `Linked device`), lists this
  browser's last five recordings on the current server and workspace with
  their boards, and sets the size and the technical details (user prefs; on the
  device for a key build, a non-recorder token or a server without the route;
  edits apply in order, one PATCH at a time). The sheet's corner grip resizes
  it, and that size (`sheetW`/`sheetH`) is a pref too, sent in a PATCH of its
  own. A server before it answers 422, and the size then stays on the device.
- **The sync chip is the health answer** (recorder-live D4/D5): `synced` once the server
  confirms it holds everything captured, `sending N` while a backlog drains,
  `offline · N` when vitrinka is unreachable, `ended` when the session was closed or deleted
  server-side. Only trouble unfolds a second line; the popup carries the full
  picture (queued items, bytes on disk, last sync, server-confirmed seq).
- **Crosshair annotations become real board annotations** on the exact frame you
  snapped — open, assigned to claude, dispatchable through the normal
  annotation work wire.
- **A snap picks its destination before it is sent**: the popover's `board` /
  `task` pair decides whether the observation stays an annotation or is ALSO
  filed as an intake draft on the project, carrying refs back to the board and
  the session. Picking is composing — only ↑ Send commits, and the choice
  resets to `board` on every snap. A draft is never auto-accepted; triage is a
  reviewer's call.
- **A note or a snap can carry images** — a reference of how it should be
  (`docs/specs/2026-10-09-recorder-attachments-decisions.md`): paste, drop or
  pick up to four on the HUD's paperclip, which shows only while the
  recording's policy answer says `attachments: true` (absent on an older
  server, `false` when the workspace switched them off). The HUD re-encodes
  each image (EXIF/GPS gone, ≤ 2560 px); `content.js` hands them to the worker
  as data URLs, which queues each as a durable `attachment` item whose seq is
  drawn before its note's (images and note in one IndexedDB transaction, only
  into the recording the message arrived in), uploads its bytes through
  `POST /sessions/{id}/shot?seq=N` like a screenshot, and lists the seqs on the
  note (`attachments: [seqs]`). The board shows them as the tester's own thread
  message under that note. They are the tester's deliberate upload, so
  `maskAllText` never blurs them — the workspace switch is the lever.
- **Continue a journey**: the popup lists the project's recent finished
  sessions — Continue reopens one, the event stream resumes from its last
  sequence, and stop appends the new steps to the SAME set + board.
- **The board is live** (D10): a recording session is projected as you work, so
  it is there to open mid-test — screenshots wired by your clicks, notes and
  failed requests folded into shot meta, the timeline inspector (filters ·
  search · per-step network detail) on the left.
- **Stop** closes the session, showing the real upload drain rather than a
  frozen button; closing the popup is safe, the worker finishes either way.
  Reaching the board is a **separate act** (D3): the popup grows an
  `⧉ Open board` row and a notification fires when the server has finished
  building it. Stopping never hijacks a tab. Stopped from the pill, the HUD
  asks first (Stop & save?), then says **Saving…** and **Building board**
  while the server builds the board (30–60 s), turning into **Board ready ·
  Open board** with the server's link once the worker's board wait (D11)
  names it; offline, it keeps the session and offers Retry.
  **Done** dismisses it; it rests as a Start button on that tab until the page goes.

## What gets captured

| what | how | notes |
|------|-----|-------|
| screenshots | `captureVisibleTab` on click/nav/snap, throttled | active tab only; background tabs catch up on tab-switch |
| clicks | content script (capture phase) | selector, text, element rect in image px |
| navigation | `webNavigation` (full + SPA history) | no page-world patching needed |
| network | `chrome.debugger` CDP, XHR/fetch/document + worker/SW targets | req+resp bodies redacted BEFORE the 64 KiB cap, headers capped 8 KiB/side with auth values scrubbed; oversized multipart bodies omitted; WS connections logged (frames NOT captured yet); degrades gracefully when DevTools holds the tab |
| DOM stream | rrweb (vendored record bundle, `collectFonts` on, `inlineImages` off, the recorder's own `[data-vitrinka-recorder]` surfaces blocked) | input values masked by default; uploaded as chunks; failed uploads retry from a disk-backed queue; watched via the board's session Watch mode (scrub replay); images stay hotlinked — inlining makes rrweb re-fetch the live page's images in CORS mode and breaks presigned ones (pinned by `TestRecorderNeverInlinesImages`). The trade: sessions from 0.7.0 on replay an image only while its URL still resolves, so a presigned photo renders blank once its signature expires (FixIt: 1 h); pre-0.7.0 sessions carry their images inlined |
| console errors | CDP `Runtime` (page world, incl. uncaught exceptions) | |
| notes / snaps | HUD | crosshair = element pick OR region drag + note + forced screenshot → board annotation (the composer names the pick's size and route — never its pixels: the HUD's shadow root is open to the page); each accepted note carries a client id; the worker keeps History across tabs, reloads and worker wakes in append-only IndexedDB records until Stop, committed atomically with the capture queue, and the HUD edits (`replaces`) and references (`refs`) those notes |

Capture is **redacted by default** via the shared
[`@vitrinka/redact`](https://github.com/henderson-tech/vitrinka-kit/tree/main/packages/redact)
engine (`vendor/redact.js`, generated from Kit's `packages/redact/src/index.ts`): auth-bearing header values, sensitive
JSON/form/multipart body keys, URL query/fragment secrets, and console text
are scrubbed before storage, and rrweb records with input values masked.
Click labels respect that masking and `.rr-mask` / `.rr-block` regions.
At session start the extension fetches your workspace's redaction policy
(`GET /api/v1/recorder/policy`), which can add extra rules or `maskAllText`.
Until the policy settles, all DOM text is masked and screenshots wait or
are dropped; transient failures keep this strict mode and retry. A confirmed
absent policy uses the built-in defaults — never capture-everything.
Self-hosted deployments can opt back into full-fidelity capture server-side.
Under `maskAllText`, screenshots are reduced to 96px wide (layout visible,
text unreadable); a frame that cannot be downscaled is dropped, never stored
raw. The vitrinka server re-applies the same redaction at ingest as a backstop.
Even so: record only against environments you own.

### Source and generation

The product repo `vitrinka` owns canonical `apps/extension`; its
`tools/export-kit` exports every tracked extension file into `vitrinka-kit`,
including the vendor and focused tests. The shared engine is authored in Kit,
never in the vendored file: in a Kit worktree run
`bun run --filter @vitrinka/redact build:vendor`, then copy
`packages/redact/dist/redact.vendor.js` to the product worktree's
`apps/extension/vendor/redact.js`. Kit's generation gate checks those bytes.
Stage new extension files in the product worktree before exporting (the
exporter reads `git ls-files`), then from that worktree run
`go run ./tools/export-kit -kit <kit-worktree> -only extension`;
add `-check` to check extension-only drift without touching plugin output.
`bun run test:extension` runs the content and worker policy/capture tests.

## Known limits

- `chrome.debugger` shows Chrome's "is debugging this browser" banner while
  recording (the D2 tradeoff) and cannot attach while DevTools is open on the
  same tab — recording continues without network capture.
- The capture queue is **IndexedDB** (`db.js`) and the small hot state
  (config, session) is `chrome.storage.local` — SW restarts AND full browser
  restarts keep the undelivered tail, which drains on the next launch. Only
  requests mid-flight across a SW restart lose their response body.
- **Nothing is ever dropped to make room** (D8): the queue grows for as long as
  vitrinka is unreachable and the HUD turns loud instead. Space is reclaimed by
  reaping sessions the SERVER reports as done/deleted/gone — a live recording
  is never touched — and Settings shows per-session usage with a manual clear.
- `vendor/rrweb-record.min.js` is `@rrweb/record@2.1.1` (`dist/record.umd.min.cjs`),
  vendored verbatim. UMD global is the module object (`rrwebRecord.record`);
  content.js adapts to both shapes. The version pins the server's replay bundle
  `internal/web/static/vendor/rrweb-replay-2.js` — bump them together, and bump
  the replay bundle's `-N` suffix when you do: `/vendor` is immutable-cached for
  a year, so replacing its bytes under the same name strands every returning
  viewer on the old replayer (see the vendor README's `-1` → `-2` note).
