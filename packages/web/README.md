# @vitrinka/web

The vitrinka toolkit for React DOM apps — today, the **journey recorder**:
record a manual-testing session straight from the app under test into a
vitrinka board. The web sibling of [`@vitrinka/expo`](../expo) and of the
browser extension: same wire protocol, same redaction engine, no extension
to install.

What a session carries: the **rrweb DOM stream** (the keyframe — no
screenshots), **clicks** (selector, text, rect), **navigation**, **network**
(fetch + XHR, headers + bodies redacted), **console errors**, and the
**notes and annotations** you type in the pill. Everything is redacted by
[`@vitrinka/redact`](../redact) before it is buffered; the full contract is
[`docs/PROTOCOL.md`](../../docs/PROTOCOL.md). Idle, the pill can also send
the last minute as a bug report ([Report a bug](#report-a-bug)).

The same engine has a second face for the people who use your app:
**[Report a problem](#report-a-problem-vitrinkawebreport)** — a drop
resting on the screen's edge and one card: "What went wrong?", optional marks drawn on the page,
files, and the last minutes attached under your project's capture profile.
No React needed; it also ships as one file vitrinka serves.

## Install

```bash
bun add @vitrinka/web rrweb
# or: npm i @vitrinka/web rrweb
```

Peer deps: `react` ≥ 18, `react-dom` ≥ 18, `rrweb` ^2.

## Mount (Next.js app router)

```tsx
// app/layout.tsx
import { VitrinkaRecorderRoot, VitrinkaRecorderPill } from '@vitrinka/web/recorder';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <VitrinkaRecorderRoot
          url={process.env.NEXT_PUBLIC_VITRINKA_URL}
          recorderKey={process.env.NEXT_PUBLIC_VITRINKA_KEY}
          appVersion={process.env.NEXT_PUBLIC_APP_VERSION}
        >
          {children}
          <VitrinkaRecorderPill />
        </VitrinkaRecorderRoot>
      </body>
    </html>
  );
}
```

`VitrinkaRecorderRoot` installs the capture lanes; `VitrinkaRecorderPill`
renders the HUD into its own shadow host on `<html>` (top layer, never inside
your DOM). **When `url` is empty the root renders its children and starts
nothing** — a build without the URL carries an inert recorder.

**No key is needed.** Dev/preview builds set only `NEXT_PUBLIC_VITRINKA_URL`;
testers **link their device from the pill**: the pill shows **Link
recorder**, the sheet shows a short code, **Open vitrinka** (approve on this
device) and a QR (scan from your phone); once approved the server mints an
ingest-only `vkr_` token, stored in `localStorage` under
`vitrinka.recorder.link`, and recording starts. A `url` addressing
`/w/<slug>` preselects that workspace on the approve page; a token approved
into another workspace is discarded and the sheet says which one to pick.
**Unlink** in the ⋯ menu forgets it — so does a 401 from the server. `recorderKey` (an admin-minted
`vkr_` key) is for CI, e2e and unattended builds only; when passed it wins
over the link. The prop is `recorderKey`, not `key`: React reserves `key`
and never delivers it to a component.

Navigation is observed through `history.pushState` / `replaceState` /
`popstate`, which covers Next, React Router and friends. A router that
navigates without History can feed its pathname instead:

```tsx
import { usePathname } from 'next/navigation';
import { useRecorderRoute } from '@vitrinka/web/recorder';

function RouteFeed() {
  useRecorderRoute(usePathname());
  return null;
}
```

Vite and plain React work the same way — pass `url` / `recorderKey` from
`import.meta.env` (the `NEXT_PUBLIC_*` fallback only applies where a
bundler inlines `process.env`).

One origin serving several apps by path (`/portal/`, `/designer/`, …)
can file each app's sessions into its own project: pass `project` per app.
Without it, the host's project rule decides; a recorder key's project pin
always wins, and a different `project` is refused.

### Credentials in URL paths (`sanitizeUrl`)

The redaction engine scrubs secrets in query strings and fragments
(`?token=…`, `#access_token=…`), but it cannot know which path segments of
your routes are credentials. A reset link at `/reset-password/<token>` or a
guest cart at `/cart/<id>/<token>` would otherwise reach vitrinka in every
navigation, click, note and bug report. Name them with `sanitizeUrl`:

```tsx
// Each rule rewrites a path segment that IS a credential into a placeholder.
const SECRET_PATHS: [RegExp, string][] = [
  [/\/(reset-password|set-password|invite|activation)\/[^/?#]+/g, '/$1/:token'],
  [/\/cart\/([^/?#]+)\/[^/?#]+/g, '/cart/$1/:cartToken'],
  [/\/verify-email\/[^/?#]+\/[^/?#]+/g, '/verify-email/:id/:hash'],
];
const sanitizeUrl = (url: string) => SECRET_PATHS.reduce((u, [rx, to]) => u.replace(rx, to), url);

<VitrinkaRecorderRoot url={…} sanitizeUrl={sanitizeUrl}>
```

- **Coverage:** it runs on every URL and route the recorder captures:
  - navigation `url` and `route`, including the page a session starts on;
  - the `route` of clicks, notes and annotations;
  - network request URLs;
  - the page URL on each rrweb full snapshot;
  - a bug report's navigation and note.
- **Input:** it receives each string as captured: an absolute page URL, a
  request URL as your code passed it (often relative), or a bare path. Match
  on path segments, not on a URL you parse.
- **Order:** it runs first. The query/fragment scrub and your workspace's
  patterns still apply to what it returns, and routes now pass them too.
- **`fullFidelity`:** it applies even under a `fullFidelity` policy. It is
  your statement about your own URLs, not a workspace redaction rule.
- **Failure:** it fails closed. If it throws or returns a non-string, the
  recorder keeps only the URL's origin (or `[redacted]` when there is none),
  never the raw value. It logs one `vitrinka:` warning per sanitizer, saying
  whether it threw or returned a non-string, and nothing of the thrown value
  (its message or name may quote the URL).
- **Not covered:** free text and the DOM stay under the workspace policy:
  request and response headers and bodies, console lines (a router error
  that quotes the path, say), and the page's own text and links. Add a policy
  pattern for a token shape that shows up in text. If a page renders a
  credential as visible text or in a link, mark that element `.rr-block`.

### Env vars

| Var | What |
|---|---|
| `NEXT_PUBLIC_VITRINKA_URL` | Your vitrinka server, e.g. `https://app.vitrinka.ai` |
| `NEXT_PUBLIC_VITRINKA_KEY` | Optional — CI / unattended only. A **`vkr_` recorder key** minted in vitrinka under Settings → project → Recorder keys: project-pinned, origin-allowlisted, valid only on the session routes — never a `vkp_`/`vks_` API key. Testers link instead. |
| `VITRINKA_RECORDER_LANE` | The build's lane for the guard below (`development`, `preview`, …) |

### The build guard

A production build must never ship the recorder by accident. Wrap your Next
config:

```js
// next.config.js
const { withVitrinkaRecorder } = require('@vitrinka/web/next');
module.exports = withVitrinkaRecorder({ /* your config */ });
```

`next build` (`NODE_ENV=production`) then **refuses** when a baked
`NEXT_PUBLIC_VITRINKA_KEY` is set and `VITRINKA_RECORDER_LANE` is not one of
the allowed lanes — the URL alone is allowed everywhere (dev/preview builds
set only the URL; testers link from the pill; a key is for CI) (default `development`, `preview`; override with
`allowedLanes`, and the var names with `laneVar` / `keyVar`). Unset the key
for the production lane, or set the lane on the preview one. The config is
returned unchanged otherwise.

## Using the pill

Idle, the HUD is a 28px glass puck: a hollow ring until the device is linked
(**Link recorder**), a red record dot once it is (**Start recording** — the
session title is `document.title`, or the `title` prop; **Starting…** while it
boots); the label and a ⋯ slide out on hover or focus. The first time on a
site a small hint says what Start does (**Start** · **Got it**). Recording, it
rests as a dot + timer capsule (**Recorder controls**) that unfolds into the
tools on hover, focus or tap and folds back 2.5s after you leave (a tooltip
names each tool and its shortcut). The dot's ring is the sync state; while the
tools are out, a float above the pill says what reached vitrinka — `on
vitrinka` (or `sending N`) · actions · frames · notes · pages:

| Control | Shortcut | What |
|---|---|---|
| ≣ History | | this recording's notes and annotations, newest first, in the board's annotation-island layout: open one to see its versions, **Save edit** (sent as a new note that `replaces` it), or **reference** it from a new note |
| ⏸ Pause / ▶ Resume | ⌥⇧P (Alt⇧P) | freezes the clock and capture (a note written while paused is still sent) |
| ✎ Note | ⌥⇧N | the note sheet — Enter sends, ⇧Enter newline, Esc / ✕ / click-outside cancel. A cancelled draft (and its images) parks as a small drop on the pill: hover shows its first line, a click resumes it. The clock says **queued**, then **Saved** once the server has the note. Images: see [Attach images](#attach-images) |
| ⌖ Annotate | ⌥⇧A | click or tap an element, or drag a region (a finger too). While annotating, the page gets no press, move or hover, does not scroll, and selects no text. Then describe it; the sheet names what you picked (its size and route; a crop only from a host that can show pixels outside the page — `HudController.captureRegion` — which neither recorder does, since the HUD's shadow root is open to the page) with **Reselect**. Everything lands on the board |
| ■ Stop | ⌥⇧S | the pill asks **Stop & save?** (Esc / **Keep recording** cancels), shows **Saving…** with progress while the tail drains, then **Building board · k/n** while the server builds it, then **Board ready · Open board** until **Done** (a failed build says so, with **Retry**) |
| ⋯ | | the linked account · **Report a bug** (below) · **Open this board** · **Recent** (this device's last five recordings, each linked to its board) · **Report a problem** (idle, with `onReportFace`: the way back from [Report a problem](#report-a-problem-vitrinkawebreport)'s face switch) · **Go to vitrinka** · **Size** S/M/L · **Technical details** · **Position** · **Unlink this device** (asks first) |

Move it anywhere: drag the puck or capsule and it lands on one of eight
spots (a 3×3 grid without the centre). A flick lands where it is thrown.
Push it past a side edge and it tucks into a 6px tab (**Show recorder**
brings it back). At middle left and middle right the recording pill stands
up into a vertical bar. Arrow keys on the focused handle and **Position** do
the same without a drag; the spot is remembered per site. Tooltips, the
menu and sheets (≤ 288px at M) open toward the middle of the page from
wherever the HUD sits: sideways from a vertical one. They flip and shift so
they never leave the viewport. On a phone, sheets are a bottom sheet above
the keyboard and the link sheet drops the QR.

The sync state is honest: `on vitrinka` means the server confirmed it holds
everything captured. A backlog reads `sending N` (an amber ring). An outage
reads `offline · N` (nothing is dropped; the tail is kept in `localStorage`).
A session the server closed reads `ended` (a red ring). A one-line detail
also unfolds for an outage or an ended session. Stop drains first and refuses while the server
is unreachable: the pill says so and offers **Retry**.

**Size** and **Technical details** are user preferences. For a linked device
they are stored in vitrinka (`GET`/`PATCH /api/v1/recorder/me`), so they follow
the user, and are cached on the device for an instant first paint and for
offline use. A key build, or a server without the route, keeps them on the
device only. Technical details shows events captured, queue and pending
chunks, the last sync and its state, the server's seq, the session id and
the recorder version.

The note, annotate and bug-report sheet is 440 px wide at every HUD size,
and its text box grows with what you type up to 20 rows, then scrolls. Drag
the grip on the sheet's free corner (the one away from the pill) to change
the width and the height: a dragged height is kept as the box's minimum, and
a longer draft still grows past it up to the room it has. On a phone the
sheet spans the screen, so its grip changes the height alone. With the grip focused, the arrow keys move it 16 px
(Shift: 64 px), and Enter or a double-click restores the default. The size is a
preference too (`sheetW`, `sheetH` in CSS px, 0 = the default). It is sent
in a PATCH of its own when you let go. A server that predates it answers 422,
and the size then stays on the device while size and details still sync.

The sheet stays associated with the topmost open dialog when one exists,
so a Radix focus trap or a `<dialog>.showModal()` never fights it. Its own
manual popover paints in the browser's top layer: the report button, card
and recorder sheets keep their window positions even when the dialog is
transformed or clips its content. Nothing you do on the pill reaches the
page (a "close on outside click" never fires because of the recorder).

## With the Vitrinka extension

A tester's browser may also run the Vitrinka extension. The two are one
recorder: whichever starts first leads, and the other becomes its remote.
While the extension records (this tab or another), the pill hides and this
recorder captures nothing; its shortcuts and `__vitrinkaRecorder` act on the
extension's recording. While the pill records, the extension relays its
⌥⇧A/N/P to the pill. A Start pressed while the other side leads is refused
before anything is created, and the pill says why until you dismiss it. A
recording resumed after a reload into a browser the extension leads waits,
capturing nothing, and resumes when the extension stops. The session lands
where the leader is configured.

They coordinate through two attributes on `<html>`: `data-vitrinka-page`
(this recorder is mounted) and `data-vitrinka-lead` (who records), plus
`vitrinka:*` window events. The page writes them from an effect, after
hydration. The protocol is `src/recorder/one.ts`; `@vitrinka/web/one.iife.js`
is the same code for the extension.

## Report a bug

**Report a bug** (⋯ menu) files what led up to a bug — no recording needed.

**The last minute.** While the pill is mounted and idle on a device that can
record (a recorder key or a linked device), it keeps the page's last minute
**in memory**: the rrweb DOM stream as 30-second checkout windows (a clip
covers the last 30–60 s and always opens on a full snapshot), plus the
click, navigation, console and network events since the oldest window
opened. Caps: 4 MiB of serialized rrweb, 20 000 rrweb events, 500 lane
events; over a cap the oldest window goes, and a window being recorded
that alone outgrows it restarts from a fresh snapshot. It runs the recording's own
redaction (masked inputs, your workspace policy — fetched once when the
buffer starts — scrubbed URLs, click text that never reads a value). Nothing
of it is written to storage or sent until you press Send; a reload, an
unlink or a recording start discards it.

**The report.** The sheet freezes the last minute as it opens (when that
holds no full snapshot — a window over a cap was dropped — it takes one of
the current screen first), asks what
went wrong (required) and offers **Mark on screen** — annotate mode's
element pick or region drag. Send files one short session under the pill's
credential: title `Bug report: <first line>`, `meta.kind: "report"` and
`meta.devicePixelRatio`; the buffered events with their original
timestamps; the rrweb windows as chunks; any images you attached; your
description as an annotation with `task: true` (the marked region, else the
whole viewport); then done.
vitrinka renders stills from the clip, pins the annotation on the board and
files it as an intake draft. The pill says **Sending…**, then **Sent · Open
board** (it is in Recents too); a failure offers **Retry**, which resumes
the same report. During a recording, Report adds that task annotation to
the running session instead.

**Turning it off.** A host that cannot accept even in-memory capture passes
`flightRecorder={false}`:

```tsx
<VitrinkaRecorderRoot url={…} flightRecorder={false}>
```

Then nothing is captured until a recording starts, and Report a bug is
offered only during one.

## Report a problem (`@vitrinka/web/report`)

The report face of the same engine, for the people using your app: a quiet
drop on a side edge of the screen and ONE card. Its header
says who is reporting (the account chip) and holds the ⋯ menu; its body
takes the reporter's word for it — **Bug · Suggestion · Question · Other**,
optional, sent as `type`, a hint for your team's triage — and **What went
wrong?**, then one numbered note line per mark and the attached files; its
foot holds 📎, **Show us where** and **Send**. The card keeps one size from
drafting through sending, an error and the thanks, so Send is always in
view. The minutes before are attached under your project's **capture
profile** (set in vitrinka; see [`docs/PROTOCOL.md`](../../docs/PROTOCOL.md)
§ Report a problem). You need the project's report key (`vkb_…`).

**The drop.** The launcher is a slim ink tab, 12 px thick, resting flush on the right edge, a
little below the middle — the edge is the flat surface it sits on, with a
concave meniscus foot above and below where they meet, all one seamless
shape. Hovered or focused it grows its name (**Report a problem** /
**Nahlásit problém** / **Nahlásiť problém**) and swells into the full drop; its hit area reaches 24 px from the edge. Click, hold and move
it and it comes off the wall as a free pill that follows the pointer
anywhere, stretching the way it moves; let go, it lands on the nearer side
edge — left or right — at that height, regrows its feet there and settles.
From the keyboard, Alt+↑/↓ moves it along the edge and Alt+←/→ to the other
one. Its side and place are remembered per site (`vitrinka.report.edge`,
`{"side":"right","at":0.62}`; the 0.12.0 number still reads as the right
edge). It never moves on its own, and under reduced motion it neither
swells, stretches, glides nor wobbles. It keeps clear of your top bar and
bottom bars (`edgeInsets`, default 80 px top and 136 px bottom). Theme it
with `--vr-drop-fill` and `--vr-drop-ink` on the HUD host.
`launcher: 'corner'` (attribute `launcher="corner"`) keeps the large button
in a corner instead.

**The drop becomes the card.** Pressed, the drop grows into the card — one
surface springing from the drop's box to the card's beside it, toward the
middle of the page, centred on it — and the card's content fades in as it
lands; closing runs it back into the drop. Switching views inside the card
(sending, the thanks, settings, the lists) cross-fades at the card's one
size. With the drop hidden (`button: false`, `setButton(false)`) the card
fades up in place, or rises as a sheet on a phone. Reduced motion swaps
them at once.

**On a phone** (520 px wide or less) the card is a bottom sheet across the
width, pinned to the visual viewport: when the on-screen keyboard opens, the
sheet's bottom edge, with Send, sits on top of the keyboard and its height
shrinks to what is left — on iOS Safari and Android Chrome alike — and it
keeps clear of the notch and the home indicator. A host that hides the drop
on phones and opens the card from its own control (`setButton(false)` and
`openSelector`) gets the same sheet.

**Marking.** **Show us where** puts a glass bar at the top of the page —
"Mark where the problem is", a segmented **Box · Circle · Arrow · Cover**
(Box picked) and **Cancel** — and you box, circle, point at or cover parts
of the page. **Cover** blanks what is under it in everything the report
sends, and the bar says so while it is picked ("Cover what the team
shouldn’t see"). A coach on the card’s edge facing the page — above it, or
beside it when there is no room — shows the picked shape’s gesture ("click,
hold and move") until the reporter presses **Got it, don’t show again**;
**Settings → Marking tips** brings it back (`vitrinka.report.coach`). A mark carries a pin on the page (its number and ✕) and a line in
the card for its note; a press on the number puts the caret there, and a
note on a mark is enough to send. The card stays where it rested and moves
only when a mark lands under it, to the corner that covers the least of
the marks. Esc or **Show us where** again ends marking and keeps the
marks; **Cancel** drops this pass's marks, asking first (**Discard 2
marks?**); ⌘Z / Ctrl+Z removes the newest when no field has the caret.
From the keyboard, Enter places a mark, arrows move it, Shift+arrows
resize it and Enter sets it.

**Script tag** — vitrinka serves the single-file build; `base` defaults to
the origin it came from:

```html
<script type="module" src="https://vitrinka.example/vendor/report-widget-1.mjs"></script>
<vitrinka-report key="vkb_…" locale="cs"></vitrinka-report>
```

**npm** (rrweb, a peer dependency, loads lazily — only when the profile
records the page):

```ts
import { mountReport } from '@vitrinka/web/report';

const report = mountReport({
  key: 'vkb_…',
  base: 'https://vitrinka.example',
  locale: 'cs',                 // default: the browser's language
  capture: { windowSec: 120 },  // optional: narrow the project's profile, never widen it
});
report.open();                  // or the button, or the reporter's own shortcut
```

**React** — mount once, follow the app's language live (a switch never
loses the draft or the marks):

```tsx
import { useEffect, useRef } from 'react';
import { mountReport, type ReportHandle } from '@vitrinka/web/report';

function ReportAProblem({ locale, token }: { locale: string; token?: string }) {
  const report = useRef<ReportHandle | null>(null);
  useEffect(() => {
    report.current = mountReport({ key: process.env.NEXT_PUBLIC_VITRINKA_REPORT_KEY!, base: 'https://vitrinka.example' });
    return () => report.current?.unmount();
  }, []);
  useEffect(() => report.current?.setLocale(locale), [locale]);
  useEffect(() => report.current?.identify(token ? { token } : null), [token]);
  return null;
}
```

| Option / attribute | |
|---|---|
| `key` | the project's `vkb_` report key (required) |
| `base` | vitrinka's origin (the script tag defaults to where it was served from) |
| `locale` | `cs` · `en` · `sk`; live as an attribute, and through `setLocale()` |
| `button` | `false` hides the launcher: open the card from your own control; live as an attribute, and through `setButton()` |
| `launcher` | `edge` (default) — the drop on a side edge (right until the reporter moves it) — or `corner`, the large button in a corner; live as an attribute |
| `edgeInsets` | `{top, bottom}` in px the drop keeps clear of (your top bar, bottom bars); default `{top: 80, bottom: 136}` (npm only) |
| `open-selector` / `openSelector` | a CSS selector of your control(s) that open the card |
| `face` | `report` (default) or `recorder` — the recorder pill on the same engine (npm only; it takes a `vkr_` key or the device link). A linked member also switches in place: **The face switch** below |
| `capture` | narrow the capture profile: `{storage: 'memory', windowSec, maxBytes, classes}` |
| `identity` | as `identify()` below |
| `context` | as `setContext()` below: **Context** |
| `appVersion`, `sanitizeUrl` | as on the recorder |

The handle (and the element) has `open()`, `close()`, `identify()`,
`setContext()`, `setLocale()` and `face`, the face on screen (`recorder` while a member has
switched to the pill); the handle also has `setButton()` (hide the launcher
while your own modal is up) and `unmount()`s. For the tag from npm, call
`defineReportElement()` once. Closing the card hands focus back to whatever
had it when the card opened (your control, the field the shortcut fired in),
else to the button: call `open()` once your control holds focus again — after
a menu that opened it has handed focus back to its trigger.

**Who reports.** Vouch for your signed-in user with a token your SERVER
signs — never in the browser — over `{sub, email, name?, iat, exp, aud:
"<workspace>/<project>"}`, HS256 with the project's host secret (shown once
in the project's settings), `exp` at most 24 h after `iat`:

```ts
// server-side, e.g. a route your app calls after sign-in
import { createHmac } from 'node:crypto';

const b64 = (v: string | Buffer) => Buffer.from(v).toString('base64url');
export function reporterToken(user: { id: string; email: string; name?: string }): string {
  const now = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64(JSON.stringify({ sub: user.id, email: user.email, name: user.name, iat: now, exp: now + 3600, aud: 'acme/example-platform' }));
  const sig = b64(createHmac('sha256', process.env.VITRINKA_REPORT_HOST_SECRET!).update(`${head}.${body}`).digest());
  return `${head}.${body}.${sig}`;
}
```

```ts
report.identify({ token });                 // filed directly, as that reporter
report.identify({ email, name });           // a pending reporter: held until approved
report.identify(null);                      // anonymous: held until approved
```

`identify` from `@vitrinka/web/report` names the reporter for every widget
on the page; a widget's own `identify()` wins (`null` makes that widget
anonymous, `undefined` hands it back to the page-wide one). Identity lives
in memory only; pass it on every load.

**Context.** Tell vitrinka where a report came from: a small map the report
carries as `context`, at most 8 keys of `[a-z0-9_]` (1 to 32 characters),
each value a string of 1 to 100 characters or `{id, label?}` (an id of 1 to
100 characters, a label of at most 100). Values, ids and labels are trimmed
before they are counted, and the trimmed text is sent, so a whitespace-only
value is dropped. The key `environment` also sets the
filed task's environment, over the project's host rule.

```ts
import { mountReport, type ReportContext } from '@vitrinka/web/report';

const report = mountReport({ key: 'vkb_…', context: { environment: 'demo' } });
const context: ReportContext = { environment: 'demo', organization: { id: 'org_42', label: 'Acme' } };
report.setContext(context);                 // replaces the whole map for the next report
report.setContext(null);                    // clears it ({} too): nothing is sent
```

What you pass here is claimed. Put the same map in your signed token's `ctx`
claim to have it verified: for a key in both, the signed value wins. An
invalid key or value is dropped from what is sent and warned about once in
the console, naming the key and the limit; nothing is thrown.

**The account and the menu.** The header's chip shows the reporter's
initials and first name — the person your token names (the name as
vitrinka returns it) or the email you asserted — else **?**. It opens the
account popover: who, and how ("Signed in by this app", or that the team
checks an anonymous report first); the member link below; and **Open the
report portal** when the project has one bound. The ⋯ menu holds **My
reports**, **Recent recordings** and **Record** (a linked member, npm
only), **Settings**, and **Open vitrinka** (a member) or **Open the report
portal**. A list opens inside the card with ← back.

**My reports** depends on who reports:

- **A token your server signed**: vitrinka's list. The widget trades the
  token once for a short-lived reporter session (`POST
  /api/v1/report/session`, renewed when it lapses) and reads `GET
  /api/v1/report/mine` with it (header `X-Vitrinka-Reporter`): each report
  with its step — Received, Planned, In progress, Fixed, Done — linked to
  its page. The `vkb_` key alone reads nothing. When the browser also holds
  a member link for the widget's `base` (below), the trade proves it too,
  and the list is what vitrinka returns for the two: the reporter's
  reports and the member's.
- **An asserted email, or anonymous**: this browser's own sends — the last
  20 for this vitrinka and this site, filed or "Waiting for approval",
  marked "Sent from this browser" (`localStorage`). A signed reporter gets
  the same on a vitrinka without the session door.

**The member link.** A vitrinka member testing your app links their
account from the account popover with the pill's flow: a short code,
**Open vitrinka** (approve on this device) and a QR. Approval mints this
browser's own `vkr_` token, kept where the pill keeps its link
(`vitrinka.recorder.link`, with the `base` it was minted on), so linking
here links the pill on this site and **Unlink** forgets it for both.
Reporters never need it: your token vouches for them. Every report sent
from a linked browser proves the link (`memberToken` in the body, your
`vkb_` key still the bearer), so the member co-owns it and finds it in My
reports. A link vitrinka refuses never stops the report: one revoked, or
whose person is no longer a member, is forgotten.

**The face switch** (npm entry only). A browser holding a member link for
the widget's `base` gets **Record** and **Recent recordings** in the ⋯
menu. **Record** swaps Report a problem for the recorder pill in place,
recording on the member's link, never your `vkb_` key; the idle pill's ⋯
menu then offers **Report a problem**, which swaps back. Your own opener
does the same: `open()` or your `open-selector` control swaps back (the
pick, as the pill's row remembers it) and opens the card; while the pill
records, or starts to, it leaves the pill on screen and warns once in the console,
since leaving would strand the session. **Record** waits,
and says so, while the card holds a report not sent yet — words, a mark,
a picked type, a file — since the swap would lose it. The pick is
remembered per browser and origin (`vitrinka.report.face`); a member who
never picked starts on the pill when their vitrinka display mode is dev
(`displayMode` from `/api/v1/recorder/me`, learned when the card opens).
`report-widget.mjs` carries no pill, so the script tag offers neither.
Your own pill takes the same way back with `onReportFace` on
`VitrinkaRecorderPill` (or `mountRecorderHud`).

**Beside the recorder.** One page runs one capture: when the recorder face
(`VitrinkaRecorderRoot`) is mounted it owns it, and Report a problem sends
its reports without a capture of its own — mount one face per page (pick it
by your app's mode, or with `face`).

**Attachments.** 📎 picks files; pasting or dropping a file onto the card
adds it (pasted text stays text). They line up above the foot, each with a
remove ✕, and the card keeps its size. Each file is checked against the
project's caps — `attachments` in `GET /api/v1/report-config`: bytes per
file, files per report and the types, by default 10 MiB, 5, and images,
PDF and text — before anything is sent, and one that breaks a cap is
refused at once, the line naming the cap. The files ride their own leg
(`POST /api/v1/reports/{id}/attachment?name=`) before the replay; **Try
again** sends only those that did not land, and a file the server refuses
for good is left out while the report still files.

**Where it sits.** Drag the button to any corner (it snaps to the nearest)
or press Alt+arrow while it has focus; the corner is remembered per site
(`vitrinka.report.dock`), and the card opens beside the button — above it
at the bottom, below it at the top. **Settings** (⋯) holds the shortcut
below, **Size** — Small · Medium · Large, one scale for the button, the
card and the marking bar (`vitrinka.report.size`) — **Marking tips**, and **Technical
details** for a support conversation: version, capture window, whether
capture runs, the buffer and its cap, the server.

**The shortcut.** ⌥⇧A on a Mac, Alt+Shift+A elsewhere — the recorder
pill’s annotate chord, so "flag it here" is one key in either face. A
reporter records another in **Settings** by pressing it (a modifier other
than Shift is required, Esc cancels) or removes it, and a removed shortcut
stays removed. It is kept in `localStorage`
(`vitrinka.recorder.report.keybind`; `off` once removed).

**Typing stays in the widget.** A key typed into a field of the card, a
mark's line or a pill sheet never reaches your page's shortcuts — even one
bound in the capture phase on `window` or `document`, which runs before the
widget's own shield and, through shadow retargeting, sees the widget's
host element as `event.target`, never the field, so its "ignore keys while
typing" check cannot work. One `window` capture listener stops those keys;
the text still lands, and Enter, Esc, Tab and chords that do not edit text
pass. Its limit: a `window` capture listener your page registered before
the widget mounted still runs first — read `event.composedPath()[0]`
there, not `event.target`.

**What the reporter sees after Send**: "Thank you" ("Děkujeme",
"Ďakujeme") and nothing more to read — **See your report** when the server
returns the report's page, and **Close**; a report held for approval (an
asserted or anonymous reporter) shows the same thanks. A failed send keeps every word; **Try again** resumes
the same report. A request nothing answers counts as failed: each call
gets 30 s, an upload 30 s plus its bytes at 32 KiB/s, so the card never
stays on Sending.

## Attach images

A note, an annotation and a bug report can carry reference images — "how
it should be" beside what it does. In the sheet: the **Attach image**
paperclip beside Send picks them, pasting an image into the text box adds
it (a text paste stays a text paste), and dropping image files onto the
sheet adds them (it highlights while you drag). They line up as thumbnails
above the footer, each with a **Remove** ×. Up to 4 per note; a note with
images may have no text, a bug report still needs its description. Like
the text, the images survive a cancel until the next send.

Each image is re-encoded in the browser before it is stored or sent: WebP
at 0.85 (JPEG where the browser cannot write WebP, PNG when JPEG would lose
transparency), long edge ≤ 2560 px, ≤ 12 MiB, the first frame of an
animated one. EXIF and GPS metadata never leave the device. A file that is
not an image, or one still too large, is refused with the reason in the
sheet's footer.

The paperclip shows only when your vitrinka server answers
`attachments: true` to the policy read (`GET /api/v1/recorder/policy`): a
server before attachments leaves it out, and a workspace can switch
attachments off. On the board, each note's images become your own thread
message under it — image tiles and the lightbox. Images are not masked by a
`maskAllText` policy: they are your deliberate upload, not captured screen.
What goes over the wire: [`docs/PROTOCOL.md`](../../docs/PROTOCOL.md#attached-images-web-hud).

## Driving it from code

`window.__vitrinkaRecorder` — for agents and tests:

```ts
await __vitrinkaRecorder.start({ title: 'checkout', tags: ['ai'] });
__vitrinkaRecorder.note('price flashes on hover');
const { boardUrl } = await __vitrinkaRecorder.stop();
__vitrinkaRecorder.status(); // { recording, leader, sessionId, elapsedMs, queued, synced, … }
```

While the extension leads, `status()` says `leader: 'extension'` and
`following: 'extension'`, and `pause`, `stop` and `note` act on its
recording. `start()` rejects with a `RecorderBusyError` (`code:
'recorder_busy'`, exported from `@vitrinka/web/recorder`).

## The HUD on its own (`@vitrinka/web/hud`)

The HUD is driven only through a `HudController`. The in-page recorder is one
implementation; another host (the browser extension) mounts the same HUD with
its own:

```ts
import { mountRecorderHud, type HudController } from '@vitrinka/web/hud';

const unmount = mountRecorderHud(controller, { title: () => document.title });
```

`onReportFace` in the options adds **Report a problem** to the idle ⋯
menu and is called when it is picked (`VitrinkaRecorderPill` takes the same
prop).

`HudController` is a snapshot plus actions:

- `getSnapshot()` returns the same object until something changes;
  `subscribe(fn)` calls back after a change. The snapshot holds `linked`,
  `canUnlink`, `annotating`, `recording` (session, clock, sync), `account`,
  `prefs`, `recents`, `workspaceUrl`, `version` and, optionally,
  `canReport` and `canAttach`.
- Actions: `start`, `togglePause`, `stop` (resolves `{boardUrl?}`, rejects
  while the server is unreachable), `note`, `annotate`, `setAnnotating`,
  `link`, `unlink`, `getMe`, `setPrefs` and `refreshRecents`; optionally
  `holdReport` and `report` — without them the menu has no **Report a bug**.
- With `canAttach: true` the sheets take images: `note(text, attachments)`,
  `annotate({…, attachments})` and `report({…, attachments})` hand over
  `HudAttachment`s (`{name, blob, w, h}`) the HUD has already re-encoded —
  png, webp or jpeg, ≤ 2560 px, ≤ 12 MiB. Uploading them is the host's job.
- One recorder with the page's own: `following: 'page' | 'extension'` in
  the snapshot hides the HUD as the leader's remote (sheets and annotate
  mode close, the drafts survive, no shortcut is bound). Optionally,
  `onRemoteStop(run)` registers the HUD's Stop flow for a remote stop (no
  second confirm), and `faceChanged(face)` reports the pill's inline flow
  face so the host can hold its claim while **Saved** shows.

The full contract is in `src/recorder/hud/controller.ts`.

Without a bundler, `@vitrinka/web/hud.iife.js` (`build/hud.iife.js`) is the
same mount as one self-contained script with React bundled in:

```html
<script src="hud.iife.js"></script>
<script>const unmount = VitrinkaHud.mount(controller);</script>
```

`@vitrinka/web/one.iife.js` is the page↔extension protocol the same way
(`globalThis.VitrinkaOne`, no React, about 5 KB).

## What is captured, exactly

| Lane | Event `kind` | Payload |
|---|---|---|
| rrweb | `rrweb` | `{count}` + `blobKey` — the batch itself is uploaded as a chunk; inputs always masked, all text under a `maskAllText` policy; the page URL each full snapshot carries is scrubbed of query/fragment secrets; images recorded by URL, never inlined (inlining would alter the page's own `<img>`) |
| clicks | `click` | `{selector, text, rect, route}` — `text` is never a form field's value, and empty at, inside or around `.rr-mask` / `.rr-block` and under `maskAllText` |
| navigation | `nav` | `{url, route, spa}` — `url` scrubbed of query/fragment secrets, the start URL included; `route` passes the value patterns |
| network | `net` | `{method, url, status, ms, reqHeaders, resHeaders, reqBody, resBody, via}` — redacted, capped at 64 KiB per body; the recorder's own uploads are never recorded |
| console | `console` | `{level: 'error', text}` |
| notes | `note` | `{text, route}`; annotations add `{rect, selector, annotate: true, task?}`; a note with images adds `attachments: [seq…]` |
| images | `attachment` | `{name, mime, bytes, w, h}` + `blobKey` — the image itself is uploaded to `/shot?seq=N` first; its seq sits just below its note's |

Every `url` and `route` above, and the rrweb page URL, passes your
[`sanitizeUrl`](#credentials-in-url-paths-sanitizeurl) first when you pass one.

Data goes to your vitrinka server only. Details, the redaction rules and the
policy fetch: [`docs/PROTOCOL.md`](../../docs/PROTOCOL.md).

The HUD itself never enters a recording. Every surface sits under one 0×0
shadow host carrying rrweb's block attribute. rrweb 2 always leaves a
placeholder for a blocked node; this one is empty, so the replay shows no
box. The HUD's clicks, its requests to your server and its `vitrinka:` logs
are not captured.

## Storage

The undelivered tail lives in `localStorage` (a recording survives a reload
of its tab). Where that is unavailable (private mode, a storage-disabled
profile) the recorder falls back to memory and says so once; plug your own
synchronous driver with `configureRecorderStorage()` before mounting.

The session record is shared by every tab of the app: a tab opened during
a recording joins it, and a Start, pause or Stop in one tab reaches the
others through the driver's optional `watch(key, onChange)` (the
`localStorage` driver implements it with the `storage` event).

Event and rrweb-chunk sequence numbers are allocated under a cross-tab
Web Lock, or an IndexedDB transaction on hosts without Web Locks. A
browser can deliver another tab's `localStorage` writes after that
transaction has handed over, so on that lane each holder leaves a fence in
`localStorage` (`vitrinka.recorder.lock.seq`) and in IndexedDB, and the
next one waits until it reads that fence. Stop waits for these allocations
before draining. A custom driver shared across documents must implement
`withLock(name, run)` and run the synchronous callback exclusively across
them, with every earlier holder's writes readable; a document-local driver
needs no lock.
A driver that shares an origin with the package's own (e.g. one that
re-keys a single entry) passes the package's `withRecorderLock` from
`@vitrinka/web/recorder`, so both number events under the same lock.
Shared drivers also implement `keys()` to coordinate Stop: each mounted tab
ships its last rrweb batch and drains its captures before acknowledging.
An undelivered sibling tail refuses Stop and stays queued for retry.
Accepted captures are journaled before waiting for a lock, preserving their
timestamps and allocated seq through a reload. Other tabs can drain the same
journal safely; it is deleted after the server acknowledges the event.
Leaving a tab is not a delivery acknowledgement. A fully journaled departed
tail can be recovered by the remaining tab; a memory-only tail keeps Stop
blocked. Returning from the browser's back-forward cache re-registers the tab.
Pending allocations have a 16 MiB byte budget, 20,000-event count limit and
200-chunk limit; overflow drops the oldest capture with a warning and health
failure, matching the queue's existing bounded retry behavior.

Attached images are too big for `localStorage`: their bytes wait in an
IndexedDB blob journal (`vitrinka.recorder.blobs`) while the queue keeps
their metadata. A note and its images take one allocation, so a reload — or
another tab finishing a closed tab's tail — uploads each queued image to
`/shot` before its `attachment` event is delivered. Stop waits for them as
it waits for the rest of the tail. The bytes leave the journal once the
server acknowledged the image's event, or when its session ends. Without
IndexedDB the images still upload from the open tab; only the reload
guarantee is lost, and the recorder says so. The queue holds at most
64 MiB (200 images) across notes: past that the oldest image is dropped
with a console warning, and its note lands without it.

## Development

```bash
bun run --filter '@vitrinka/redact' build   # the workspace dep resolves through build/
bun run --filter '@vitrinka/web' typecheck
bun run --filter '@vitrinka/web' test       # bun test src
bun run test:e2e:web                        # one headless Chromium spec (packages/web/e2e)
```

A release is a tag: bump `version` here (and `RECORDER_VERSION` in
`src/recorder/session.ts`), merge, then `git tag web-vX.Y.Z && git push
origin web-vX.Y.Z`.
