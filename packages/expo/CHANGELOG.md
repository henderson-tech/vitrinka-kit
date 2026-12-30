# @vitrinka/expo

## 0.3.1

- **A note shows the screen it is about.** A plain note took no picture, so it
  landed on the last one, often of another screen. The HUD now pictures the
  screen before the note's sheet covers it; `addNote(text, held)` takes the
  frame from `captureHeldShot()` for a host with a sheet of its own.
- **A screen a tap opened has its own picture.** The tap pictured the screen it
  left, and the navigation right after it fell into the throttle.
- A navigation is pictured once its screen has slid in, and a keyframe carries
  the route it was taken on, not the one a tap had moved to meanwhile.

## 0.3.0

- **An app can drive the recorder itself (`@vitrinka/expo/recorder/host`).**
  For apps that ship it in production on purpose: `configureRecorder({ url,
  token, project, environment })` at runtime instead of a baked
  `EXPO_PUBLIC_VITRINKA_URL`, exported `startSession` and `stopSession`, a
  `RecorderRoot` whose `active` never remounts the app, and a `RecorderPill`
  that is absent while nothing records, takes every string from `labels` and
  hands Stop to the app. Keyframes capture the whole screen, native modals and
  form sheets included. It is outside the env gate and `withRecorderStrip`. See
  [Drive it from your own app](README.md#drive-it-from-your-own-app).
- **The recorder runs without React Native (`@vitrinka/expo/recorder/core`).**
  The same instance behind a `RecorderPlatform` the host supplies, with no
  React, React Native or Expo in its import graph. All native peers are now
  marked optional, so package managers no longer warn when an app that uses
  `/recorder` misses one.
- The address and token may change while recording: the next request uses the
  new ones, and requests still under way to the old address are not captured.
  With a configured server a 401 keeps the recording and its queue. The device
  link still forgets itself on a 401.
- **`maskAllText` keyframes are unreadable on iOS too.** They came out at 96
  points instead of 96 pixels, 288 pixels wide on a 3x iPhone, large enough to
  read, and annotation rects on them were off by the same factor.
- A keyframe still waiting for its upload survives an iOS app update, which
  moves the app's files.
- **The HUD rides the keyboard** from its bottom spots, so a recording can be
  stopped or marked while the app is typed in. `bottomInset` on the host's
  `RecorderPill` keeps it clear of a tab bar, as `topInset` does for a header,
  and `keyboardInset` of an input bar above the keyboard. Its sheets no longer
  let the page show through their text.
- **A keyframe that vanished no longer holds a recording open for ever.** An app
  killed right after uploading a queued keyframe came back waiting for a file
  it had already deleted; nothing behind it was sent and Stop never finished. A
  platform's `upload` answers null for a file that is gone.
- Two starts at once open one session, not two of which one never ends.
- The app's own requests to the server's origin are captured; only the
  recorder's API is left out. A request still in flight when capture is taken
  off is no longer recorded.
- `@vitrinka/expo/recorder` keeps its props, gate and strip.

## 0.2.3

- **Credentials in route paths no longer reach vitrinka (`sanitizeUrl`).**
  The recorder stamped the router's pathname, unredacted, as the `tabHost`
  of every event and the `route` of navigations, taps and keyframes. An
  expo-router app with a `reset-password/[token]` or `invite/[token]` screen
  uploaded the token with every event recorded on it. `VitrinkaRecorderRoot`
  now takes an optional `sanitizeUrl: (url: string) => string`, the same
  contract as `@vitrinka/web` 0.5.3. It rewrites every route and network
  request URL before the redaction engine scrubs it, under `fullFidelity`
  too. A sanitizer that throws or returns a non-string fails closed: the
  recorder keeps only the URL's origin, or `[redacted]` for a bare route,
  and logs one warning. See
  [Credentials in URL paths](README.md#credentials-in-url-paths-sanitizeurl).
- **Routes are redacted.** Every route now passes the same scrub as a URL,
  under the policy in force when the event is recorded, so a workspace's
  value patterns reach routes too. Without a `sanitizeUrl`, a route that
  matches no pattern is recorded as before. A lane (`tabId`) is unchanged.
  In the timeline's Domain view, routes that differ only in a sanitized
  segment now share one lane.
- `hideIdleGripOn` still matches the raw pathname, and the annotate
  composer shows the route the note is filed under.

## 0.2.2

- **The web HUD's design, native.** The right-edge rail, grip and mini tab
  give way to the same shapes as `@vitrinka/web` 0.1.2: a 32pt glass puck at
  idle (tap links or records, long-press for unlink and move), a dot-and-clock
  capsule while recording that a tap unfolds into the tools (frames · sync ·
  pause · note · annotate · more) and that folds back 4s after the last touch.
  Annotate lives in the tray (held open while the mode is on) instead of a
  permanent chip.
- **Move it anywhere.** Drag it to one of six spots, flick it where you want
  it, or push it past a side edge to tuck it into a 6pt tab (`Show recorder`);
  the menu's **Move to** picker is the no-drag alternative. The spot is
  remembered (`vitrinka.recorder.dock`) and respects the safe area.
- Link, note and the menu are bottom sheets riding the keyboard; state
  changes are announced to VoiceOver/TalkBack. No new native dependency (core
  `PanResponder` + `Animated`). Needs `@vitrinka/link` 0.1.2.
- `hideIdleGripOn` still hides the idle puck on the listed routes.

## 0.2.1

- **Link into the right workspace**: an `EXPO_PUBLIC_VITRINKA_URL` addressing
  `/w/<slug>` preselects that workspace on the approve page, and a token
  approved into any other one is discarded instead of stored (it would 401
  on every door and loop back to Link recorder); the rail's link sheet says
  `linked into <x> — this app records into <slug>; link again and pick
  <slug>`. Needs `@vitrinka/link` ≥ 0.1.1.

## 0.2.0

- **Device link replaces the baked token.** The recorder is enabled by
  `EXPO_PUBLIC_VITRINKA_URL` alone; the tester links the device from the pill
  (a short code, "Open vitrinka" for the same-device path — a Netflix-style
  flow via the new `@vitrinka/link`), which mints an ingest-only `vkr_` token
  stored under `vitrinka.recorder.link`. `EXPO_PUBLIC_VITRINKA_TOKEN` remains
  for unattended builds and must now hold an admin-minted `vkr_` recorder key,
  never a workspace token. A 401 from any door forgets the link; "Unlink" in
  the rail does the same on purpose. `withRecorderStrip` / the config plugin
  decide the strip on the URL.
- Recovery refetches a redaction policy whose start-time fetch never settled;
  the recovery fetch is single-flight.
- The captured content type is forwarded to the redaction engine (form and
  multipart bodies get their shape-aware transforms); multipart bodies beyond
  the 64 KiB cap record as an omission marker.
- Annotation rects are scaled with the held frame's own capture scale (blur
  policy); the policy applies at session start without blocking capture.
- Shared `@vitrinka/redact` engine; policy-driven redaction
  (`GET /api/v1/recorder/policy`, fail-closed).
- Packaging: ELv2 LICENSE inside the npm package; publish tags must be
  reachable from main.

## 0.1.0

- Initial release.
