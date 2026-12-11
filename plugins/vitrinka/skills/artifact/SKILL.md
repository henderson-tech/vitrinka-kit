---
name: artifact
description: "Use to author on vitrinka: an artifact, report, status, release notes, guide, documentation, decision record, page, diagram or docs board ('vitrinka this', 'write this up', 'document this repo'). Capturing UI work is publish."
metadata:
  vitrinka-contract: "2026-09-15"
---

# artifact

Modes: `artifact [standalone|page|diagram|docs|review]`. Everything authored lands here; everything captured (screenshots, journeys, walkthroughs) is the `publish` skill.

## Pick the surface

- `standalone` (the default): one composed document pushed as `doc.json`, at its own address: a report, a status, release notes, a guide, an analysis; read `references/standalone.md`.
- `page`: a markdown document card on a board, repo-file-backable; read `references/pages.md`.
- `diagram`: ONE architecture diagram card, laid out by the server, refreshable from repo truth; read `references/diagram.md`.
- `docs`: a repo's living documentation board (diagrams, pages, deep links); read `references/docs.md`.
- `review`: tasks a client answers by link: `create {kind:"review"}` with `items`, then `kind:"review_release"`.
- A document to share goes `standalone`; prose beside other cards or mirroring a repo file goes `page`; "how does X fit together" goes `diagram`; "document this repo" goes `docs`.
- The runtime shelf for a hand-composed `index.html`: `references/runtime.md`.

## Compose the page before filling it

- How a page is composed: `docs {topic: "guide:composing-documents"}` (CLI `vitrinka docs guide:composing-documents`); read it before the first block of any document.
- Write the reader's one takeaway as a sentence first; it becomes the title or the `verdict`.
- Set `type`, `direction` and `typeset` on every document, each picked for the reading; never leave them out and never pick by habit.
- `type` is what the document is: `documentation`, `status_meeting`, `report`, `decision_record` or `release_notes`; it brings the project's theme and the template `document-<type>` (`get_templates {name}`).
- `direction` is the design: `release` for something shipped, `status` for a steering report, `dossier` for an audit or a decision, `terminal` for a benchmark, `gallery` for screens, `editorial` for a written report.
- `typeset` is the voice: `gallery` for release notes and showcases, `editorial` for reports and decision logs, `swiss` for specifications, `bookish` for long reads, `hyperlegible`, `house`.
- Two documents of different kinds that come out looking alike were both picked by habit; `terminal` and `dossier` are designs for a benchmark and an audit, never the neutral choice.
- The hero is the document's own fields (`kicker`, `title`, `accent`, `intro`, up to four `chips`), never a first section.
- Open on the result (a `stat` row, the `verdict`, the `callout` asking a decision, one `gallery`), never on a section named Introduction, Context or Overview.
- A section's `title` states its claim as a sentence; a section has one lead block and three sentences of prose at most; seven sections at most, more is a page under `pages/`.
- Pick each block by the content's shape, from the library: `docs {family: "element", domain}` over `report`, `meeting`, `pm`, `data`, `content`, then that domain's guide (`guide:documents-report`, `guide:documents-meeting`, `guide:documents-pm`, `guide:documents-data`, `guide:documents-content`); every kind's page opens with USE WHEN and NOT WHEN.
- A number that is the point is a block (`stat`, `kpi`, `chart` with `viz: "compare"`, `gauge`, `slope`, `treemap`, `meter`), never a clause in a sentence.
- Several screens of one thing are ONE `gallery` (bento for three to six with one `span: "large"`), never a stack of figures.
- The same lead block three sections running reads as a formatted file: break a run of section, prose, table first.
- A tone is stated meaning (`good`, `warn`, `bad`), never inferred from a sign.
- Tag what only some readers need with `audience` (`public`, `technical`, `internal`); one document serves the client and the team.
- Read `render.png` after the push and judge the first screen as a page: the title, the takeaway and one strong block stand on it.

## Live documents

- A block that lists tasks, milestones, phases or owners is bound, never typed: send `items: []` (a table `rows: []`) with the envelope `source {kind, ref}`, `kind` one of `initiative`, `epic`, `view`, `sprint`, `release`, `project`, `people`; the server fills it as the document lands.
- A bound table keeps its author's columns and needs one keyed `task`.
- `refresh {card, blocks?, revision}` reloads bound blocks and marks what moved; `refresh {card, blocks: [path], row}` writes one row to its task, or files a new task when the row names none.
- A `meeting` block's `source` says where a typed action is filed; it is never filled or reloaded.
- A task written as a key in prose or as a `task_refs` item resolves live per reader, beside its state as of the document; never author `asOf`, `mark`, `target`, `inlineRefs` or `closed`.
- Before a document goes outside: `refresh {card, closed: true}`, then `share_board {board, cardId, scope: "document", audience: "public"}`.
- A project's look is its document theme: `get {kind: "document_theme", project}`; `update` replaces it and takes `dryRun`; a document overrides it only with a reason.
- In a bound checkout the theme and the workspace DESIGN are on disk, read-only and kept in step by the session hook: `.vitrinka/settings/project/DOCUMENT.md`, `.vitrinka/settings/workspace/DESIGN.md`; read them there, never edit them.
- Change one with `vitrinka settings put <kind> <file>` (`--check` validates only) or `update {kind: "settings_file", file: "<kind>"}`; a refusal answers the validator's finding and the corrected call; the contract is `docs {topic: "guide:settings-files"}`.
- A set of pages read together is a space: pages of a docs board; `create {kind: "space_version"}` names a moment of it.

## Every surface

- Doors in this order: the vitrinka MCP tools, then the `vitrinka` CLI for pushes and imports (`board push`, `board artifact`, `board diagram`); an operation neither exposes has no door: say so and stop.
- Read each shape in `docs` (alias `artifact_docs`; CLI `vitrinka docs <topic>`), never recall; retired shapes and unnamed fields are rejected.
- A renderer failure keeps its semantic source and is reported as a defect, never replaced by a raster or base64 figure or a hand-grown rectangle.
- Edit an element by reference: `read_element {id}` (outline, revision, JSON Pointer paths; `{id, paths:[...]}` for values), then `edit_element {id, revision, edits:[{op, path, value}]}` (`replace`, `add` with `-` appending, `remove` without value).
- Edits apply in order; indexes hold only for the revision read; a 409 means re-read and reconcile, never blindly retry.
- Edit a pushed card through a file, never retype it: `vitrinka board cards get <board> <id> --field src --out f`, edit, `vitrinka board cards patch <board> <id> --set-file src=f --expect-revision <rev>`; artifact markup is `--set-file html=<file>`.
- Write plain URLs, `[label](url)` or task keys (`vt-12`) in prose; the reader gets a chip with the target's title as far as that reader may see it.
- Hand back the server-returned URL only: a standalone artifact's is the `/a/<id>` address `vitrinka board push` prints; a board's `url` carries `/w/<workspace>`; never compose one.
- The link goes in the final summary as `[<title>](<url>)`, exactly as returned.
- A board link grants the whole board: never mint one where drafts or private cards sit beside the document; `scope: "document"` confines it to the doc card.
- A document that belongs to a task in context: `add_task_ref {id, kind: "board", ref: "<slug>"}` once, no `cardId`.
- Compose-heavy authoring (a standalone `doc.json`, a docs-board narrative) may run in Agent `subagent_type: "vitrinka:vitrinka-publisher"`, briefed with this skill's base directory, the surface's reference and the takeaway sentence; no Agent tool (Codex): work inline and say so.
- Apply each `writebacks` item the publisher returns: validate `ref` as a safe repo-relative path in the active worktree, replace it with the complete `md`, commit and push it, then `refresh {card, source, rev}`.
- Never drive a browser to check a render: the push's own `render.png` saw the page; where none came back, say so.
- After a docs board wrap-up arm the listener per the `listen` skill; a standalone artifact has nothing to listen to.
- Auth is `vitrinka auth login`; never print the token.
- On a bound task finish with `work handoff`.
