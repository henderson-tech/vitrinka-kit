# Surface: standalone — self-contained interactive documents

Author a **self-contained artifact** in Vitrinka. Each push to the same project, branch and key updates its working page. A published documentation edition keeps the text it had when published.
pin: e2e/artifact-refresh.spec.ts#an ordinary reload after a push shows the new revision; unchanged assets stay cacheable

Capturing UI work in progress is the `publish` skill; how the page is composed is `docs {topic: "guide:composing-documents"}`, read before step 2; delegation to `vitrinka:vitrinka-publisher` per "Every surface" in `../SKILL.md`.

## Official documentation

1. Find the manual by its existing link or title. Reuse its card and source
   files. For a new manual run `vitrinka board artifact init --slug handbook --mode documentation --title "Handbook"`.
   In the app, choose **Artifacts → New artifact → Documentation**.
2. Edit the scaffold's `doc.json`. Keep `payload.type` as `documentation`,
   use `direction: "guide"` and `typeset: "swiss"`, and keep section IDs stable.
   Show one working example first, then defaults, limits and recovery steps.
   Check them against the app build the manual describes.
3. Use the push and visual checks below. Keep the original branch on later
   pushes with `--branch`. Open the returned `docCard` and review the saved
   text. Stop at this draft unless the user requested publication.
4. Read `vitrinka board artifact versions <docCard> --json`. Check for an
   existing release and compare the reviewed fingerprint. Publish once with
   `vitrinka board artifact versions publish <docCard> <release> --revision <revision> --app-revision <commit>`.
   Use the app's actual commit or build digest. Omit `--app-revision` only
   when Git HEAD is the build you checked. If the page changed, read it again.
5. Check both links in the publication receipt. Give readers `latestUrl` for the current edition
   and `url` for the pinned release. Each edition covers one page. Publish
   linked pages separately and use their pinned URLs for a fixed reference.
   Preserve existing permissions. For an explicitly requested guest link use
   `vitrinka board share <board> --card <id> --edition <release>` or
   `--edition latest`. Review the public content, including untagged blocks,
   before sharing. Anyone with that link can read it until it expires.

The MCP equivalents and recovery steps are in `docs {topic:"guide:composing-documents"}`.

## Workflow

1. **Scaffold**: `vitrinka board artifact init --slug <slug> --kind <report|analysis> --title "<Human title>"` → `.vitrinka/artifacts/<slug>/` with an editable `index.html` (import map: `react`, `htm`, `kit-3`, `zipstore-1`; the load-bearing theme contract) and a `doc.json` skeleton that renders through kit-3's `<Doc>`. From this session's screenshot set instead: `vitrinka board artifact create --slug <slug> [--select 1,3-5]`.
2. **Fill** — data-first by default: author only `doc.json`, never open `index.html`; the push validates every element server-side and the kit owns every visual decision. An architecture diagram is a first-class element: `{kind:"diagram", payload:{title, caption?, …}}` carrying the exact board diagram-card semantics (lanes/groups/nodes/edges, no coordinates — vocabulary: `diagram.md`, this directory), ≤12 per doc; the server lays it out and scores it at push, and the diagram paints LIVE through the one React painter — there are no stored SVG stamps; never author `geo` or `render` (a stale `render` copied from an older doc is dropped at push).
   pin: e2e/render-audit.spec.ts#the pushed document paints its diagram live, loads figures eagerly and keeps section edges aligned
   Iterate from your AUTHORED doc.json, never by re-pushing the stored stamped bytes (stamped geo/metrics count against the 2 MiB authored cap). Compose components only when the document needs behavior or a block that doesn't exist: edit `index.html`, replacing or surrounding `<Doc>` with kit-3 components in htm.
   **Layout and nesting are elements, not markup**: `{kind:"columns", payload:{ratio?, cols:[{elements}]}}` is the ONE horizontal grammar (2–3 columns, collapses when narrow — a score strip beside its verdict, a meter beside its chart; never prose); `{kind:"ref", payload:{card|page|section, mode?: link|preview|embed}}` points at another document card — `page` names a sibling page slug inside the same push; the server resolves it and stamps `target` (never author `target`) — or, with `section`, at a section of THIS document. A `timeline` takes `axis: spine|time` (spine default; `time` needs parseable `when` dates and falls back to spine).
   **Links are first-class — a claim without a reachable proof is half-written.** Every section is an anchor: author `id` (`^[a-z0-9][a-z0-9-]{0,63}$`) or let the push derive it from the label (`"02 · Pricing"` → `02-pricing`, collisions `-2`, `-3` in document order); `/a/<card>#<id>` deep-links into the document and `{kind:"ref", payload:{section:"<id>", label?}}` cross-references it in place (a missing id rejects the push naming the ids that exist). A table cell carries a link as `{v, href, tone?}` and renders inline markup like prose (`**bold**`, `` `code` ``, `[text](url)`); a target anywhere is `https://…`, `mailto:`, `#<section-id>`, `/path` or a source alias. **Cite code without typing URLs**: declare each repository once in `payload.sources` (`{"example-app": {"repo": "client/example-app-service", "ref": "client/feat/example-app-pricing"}}`) and write `example-app:config/application.yaml#L3-L9` as any link target — the push expands it to the canonical GitHub URL and, when the deployment holds a GitHub credential, verifies the path exists at that ref (a miss fails the push naming the link; without a credential the envelope warns that links went unverified). An undeclared alias is an error, which is also what keeps stray schemes out.
   pin: e2e/render-audit.spec.ts#links are first-class: section anchors, in-document refs, cell links and expanded source aliases
   **Pictures are compositions, numbers are comparisons, one document serves every reader.** Several screens of one feature are ONE `gallery` element (`layout: bento|carousel|masonry|grid`, `items` like figures, `span:"large"` picks the bento hero, `tall` for phone shots) — never a stack of full-width figures: bento for 3–6, carousel for many or a phone set, masonry when nothing may crop. A before → after measurement is a `chart` with `viz:"compare"` and a declared `better: lower|higher` (the change chip's tone follows it — still never the sign); when one chart mixes metrics, an item's own `unit` overrides `data.unit` for its row and each unit gets its own bar scale. Tag an element `audience: [public|technical|internal]` (beside `kind` and `payload`) when only those readers need it (untagged = everyone): the viewer's Audience switch and every export (PDF, HTML, Email, Word) cut by it, so the PR provenance and the QA notes ride the same document as the customer copy. A table row takes the same tag as `{cells: {…}, audience: [...]}` beside plain keyed rows — one table, never a split one. The hero is the payload's own fields — `accent` (the title phrase the display type leans into), `intro` (the lede), `chips`, `accentColor` — and `==text==` marks the one phrase a reader must not miss. Shapes: `docs element:gallery`, `element:chart`, `artifact:docjson`.
   pin: internal/ingest/doccard_test.go#TestBuildDocElementReleaseVocabulary
3. **Look up, don't recall.** Every shape table, prop list, chart form and component palette lives in the deploy's own docs layer — the `docs` MCP tool, or `vitrinka docs <topic>` (`vitrinka docs` for the index). Topics: `docjson` (the doc element and its children), `charts` (the viz language), `scaffold`, `theme`, `shelf` (the vendored runtime; `runtime.md` beside this file is the import cheat sheet), `design`, `gotchas`, plus one per kit component and one per element kind (`element:chart`, `element:table`, …). Validation is **strict canonical**: fields the contract doesn't name reject the push (no silent pruning).
   pin: e2e/artifact-theme.spec.ts#a doc.json that breaks the contract is rejected at push with the exact message
4. **Push**: `vitrinka board push --root .vitrinka/artifacts/<slug> --title "<Human title>"`. On an artifact pushed before, pull first (`vitrinka board pull --root .vitrinka/artifacts/<slug>`), so the folder holds what was edited on its page.
5. **Verify, then iterate**: read the push's diagnostics AND `render.png` beside the artifact. A render error (`render.console`, blank `render.root`) is unfinished work even though the push succeeded: fix and re-push (same key → same URL). doc.json mistakes reject with exact machine-readable diagnostics; mechanical typos are autofixed at preflight (`fixed:` lines, `--no-fix` disables). Diagnostics carry `see` pointers into the docs layer — follow them. Diagram elements report through the same envelope: composition findings arrive `payload.elements[i]`-prefixed with verified `fixes` (measured deltas) — apply at most one diagnosed fix per round, ≤2 rounds, report leftovers truthfully (the quality loop, `diagram.md`).
   pin: internal/docspec/autofix_test.go#TestAutofixEnumNearMisses
   pin: e2e/render-audit.spec.ts#the push's render.png paints every diagram and picture below the first screen

- **A deleted artifact refuses its push** (`artifact_deleted`, 409): a person deleted it, and re-running a push must never undo that. Report the refusal with the page link it names; only when the user asks for the artifact back, re-run with `--revive` (the same page and address return). Never pick a new key to get around it.
  pin: internal/web/artifact_delete_test.go#TestArtifactDelete_RetiresTheArtifactAndRevivesOnAsk

## Laws that stay in force while composing

- **Compose kit blocks first; never re-implement a kit block.** Bespoke markup only for what no block expresses.
- **The theme contract in `<head>` is load-bearing**: bespoke markup styles with the tokens (`--bg/--surface/--ink/--muted/--rule/--accent`; Tailwind arbitrary values read them: `text-[var(--muted)]`) — never hardcode a palette, never delete the block.
  pin: e2e/artifact-theme.spec.ts#semantic artifact themes natively in both directions and decodes entities
- **htm renders HTML entities literally** — write `→`, `·`, `—`, never `&rarr;` (preflight decodes them outside code/html blocks).
  pin: internal/docspec/autofix_test.go#TestAutofixDecodesEntitiesExceptCodeAndHTML
- **Tone is explicit meaning, never sign-inference.** A number only colors when you state its meaning (`tone: good|warn|bad|neutral`) — +79% frame time is *bad* despite the plus sign.
  pin: e2e/artifact-theme.spec.ts#presentation blocks: top-level rhythm, explicit tones, charts, meter, compare
- **A finding must carry its proof**: `status`, `cause`, `summary`, `evidence` — the exact log, file, query or check.
- **A repo `DESIGN.md` is the style authority** (tokens + prose brief; discovered and sent with every artifact push — `design: <path>` in the narration; resolution is server-side: repo ▸ workspace DESIGN (read-only on disk at `.vitrinka/settings/workspace/DESIGN.md`) ▸ kit presets; explicit `meta.direction`/`meta.accentColor` always win). Pick `meta.direction` deliberately — `editorial · dossier · terminal · gallery · release · status` are six identities (`release`: release notes as a product page; `status`: a steering report with solid status cells). Give it a **voice** with `meta.typeset` — `house · editorial · bookish · swiss · gallery · hyperlegible`, each four faces (Heading · Body · Data · Code): editorial for reports and decision logs, bookish for long reads, swiss for specifications, gallery for showcases and release notes, hyperlegible when legibility comes first; every document on a board takes the board's (`set_board_meta {slug, typeset}`) unless it names its own, and a reader's pick still wins on their screen.
  pin: e2e/artifact-design.spec.ts#stamped DESIGN tokens apply as defaults: direction, density, accent
  pin: e2e/artifact-design.spec.ts#explicit doc.json meta beats the DESIGN layer
- **Never drive Playwright/Chrome to "check it renders"** — the viewer is login-gated and the push's own render already saw the page. Where no `render.png` came back, say so in the hand-back; never fetch the page yourself. **The link goes in your final summary, always.**
- The artifact appears on its project's home under the **Artifacts** tab (and on the project's artifacts board), labeled by title — pick a real `--title`. The project slug comes from the committed repo-root `vitrinka.config.json`; `--project` only overrides.
  pin: e2e/artifact-theme.spec.ts#artifacts list under the project's Artifacts tab, apart from the journey versions
- **A semantic push also mints/updates a `doc` card** on the project's artifacts board (keyed by project/branch/slug) and the response carries its solo `element:` URL (`/a/<card>`) beside the set URL. Hand back what the push prints (field names: `../../publish/references/wire-fields.md`). The stored doc.json and the card carry the same payload. A legacy `{meta, blocks}` doc.json still pushes for one release (the server converts it and warns); the CLI's preflight rewrites the file to the element on push.
  pin: e2e/render-audit.spec.ts#a fully canonical document mints its doc card and the solo view paints every block, nested diagram included
- **Every push that changes a document's text is a version of it**, and so is every editing sitting in its page; a push of the same text adds none. The page says which version it shows and lists them. Recover an earlier push by the card id (the `<id>` of `/a/<id>`, or that URL): `list {kind: "artifact_version", id}`, `get {kind: "artifact_version", id, version, compare: "current"}`, `update {kind: "artifact_version", id, restore: <version>}` (a new version, nothing erased); CLI `vitrinka board artifact versions <id|url>`. A version made before this was kept has no text.
  pin: internal/web/handlers_doc_versions_test.go#TestDocVersionsListPushesAndSittings
  pin: internal/web/handlers_doc_versions_test.go#TestDocVersionRestore
- **The pages of an artifact share one history**: one push is one entry, whatever pages it wrote. `list {kind: "artifact_history", id}` with any page's card id; `get` with an `entry` answers every page as it was then and whose newer text bringing them back would replace; `update {restore: <entry>, expectedRevision}` brings them all back or none. CLI `vitrinka board artifact history <id|url>`.
  pin: internal/web/handlers_artifact_history_test.go#TestArtifactHistoryTimeline
  pin: internal/web/handlers_artifact_history_test.go#TestRestoreEveryPage
- **Multi-page artifacts are a `pages/` directory, one push**: `pages/<slug>.json` beside `doc.json` — each a full doc element (same validator, same diagram stamping, slug = lowercase/digits/hyphens ≤64). The root and any page point at a sibling with `{kind:"ref", payload:{page:"<slug>", mode?: link|preview|embed}}`; `vitrinka board push` sends the whole directory, preflights every page, and refuses a `page` with no file — the server rejects the same, naming the path (`pages/rizika.json:payload.elements[2].payload.page`). One push mints the root AND one `doc` card per page on the artifacts board (keyed by set + slug so a re-push updates the same cards), rewrites page refs into card refs, stamps each ref's `target` and draws the `ref` wires — `arrange {mode:"graph"}` lays the tree out and the solo view's set map walks it. The response adds `pages: [{slug, url, cardId}]` (`--json` too); the CLI prints one `page <slug>: <url>` line each. Cycles are fine. Hand back the root URL plus the page lines.
- **The page list follows the folder.** A page whose file you deleted leaves the list; its address, text and history stay, and it returns with the next push that has the file. A page your folder never held, added or brought back elsewhere, stays: `vitrinka board pull` writes its file. To rename a page, move its file and add `"renamedFrom": "<old-slug>"` at the top level of the new one (beside `kind`), so its address and history go on; an unchanged text under a new slug is recognised without it. The answer names it all: `pageChanges: {left, renamed, back, kept, unsure}`, one CLI line each. Report a `left` page with `newerEdits`: it was edited since your folder last held it, and that text is no longer among the pages; the warning names the command that brings it back. A pull moves the file of a page renamed elsewhere, and says which of your files stand outside the list. An `unsure` line carries the exact field that settles it.
  pin: internal/web/artifact_pages_test.go#TestAPushThatLeavesAPageOut
  pin: internal/web/artifact_pages_test.go#TestAPushThatRenamesAPage
  pin: internal/web/push_page_list_test.go#TestPushLeavesOutAPageEditedSince
  pin: internal/web/push_page_list_test.go#TestOlderFolderKeepsWhatWasBroughtBack
  pin: artifact_folder_test.go#TestArtifactFolderFollowsThePageList
- **Read a set's structure in one call**: `get {kind:"set_map", id}` with ANY page's card id answers the whole set from its home — pages in reading order (each once, cross-board pages included) with depth, parent, words, minutes and chapter titles, plus `truncated` when a cap cut it. Pages the caller cannot open are left out and never counted, so a missing page may be hidden, not unpushed; read one page's content with `read_element`.
  pin: internal/web/push_pages_test.go#TestPushPages_MintsCardsRewritesRefsAndWires

Everything else — block shapes, meta fields, chart data forms, the runtime shelf, sandbox and offline gotchas — is `vitrinka docs`, not this file.
