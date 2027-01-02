---
name: artifact
description: "Author or update Vitrinka artifacts, guides, reports, diagrams and repository pages. Publish official documentation tied to an app release and share its latest or pinned edition. Ask people to approve a client edition and send its link. Size a scope of work as a breakdown with man-days and prices, and send it as an offer. Use publish for UI captures."
metadata:
  vitrinka-contract: "2026-09-15"
---

# artifact

Modes: `artifact [standalone|page|diagram|docs|review]`. Everything authored lands here; everything captured (screenshots, journeys, walkthroughs) is the `publish` skill.

## Pick the surface

- For an official manual, use `standalone` with `--mode documentation`. Find the existing artifact first. A push saves the draft. Publishing an edition is a separate action. Follow “Official documentation” in `references/standalone.md`.
- `standalone` (the default): one composed document pushed as `doc.json`, at its own address: a report, a status, release notes, a guide, an analysis; read `references/standalone.md`.
- `page`: a markdown document card on a board, repo-file-backable; read `references/pages.md`.
- `diagram`: ONE architecture diagram card, laid out by the server, refreshable from repo truth; read `references/diagram.md`.
- `docs` builds a collection of linked diagrams and repository pages. Read `references/docs.md` for this board workflow.
- `review`: tasks a client answers by link: `create {kind:"review"}` with `items`, then `kind:"review_release"`.
- A document to share goes `standalone`; prose beside other cards or mirroring a repo file goes `page`; "how does X fit together" goes `diagram`; "document this repo" goes `docs`.
- The runtime shelf for a hand-composed `index.html`: `references/runtime.md`.

## Ask when the request does not say what the document is

- The reading is clear when the request names it (a status, release notes, a guide, a decision record), when a task or board in context fixes it, or when the material is one thing (a change set, a meeting, a benchmark): compose, never ask.
- Otherwise ask ONCE, before the first block and before any delegation, in one batch through the host's question tool (`AskUserQuestion`; in a T3 Code thread its question tool): never as a line of prose, never one question a turn.
- Every question arrives with its answers: the options are candidates read from the request, the repo and the project, the best fit first and marked recommended; the person's own wording stays open. Never a blank "what would you like?".
- Ask only what is still open, four questions at most:
  - **What it is**: the two to four rows of the composing guide's readings table that fit the material, each labelled in the reader's words ("A how-to guide", "An announcement", "A status report"); the description says what the reader gets and the page it brings, the page being the one the project's theme sets for that `type` (`get {kind: "document_theme", project}`). Where the tool shows a preview, each option's is its first screen in outline: the hero, then the block it opens on.
  - **What it is about**: subjects found in the repo and the project, each by its real name (the last release, a change set, a page under `docs/`, the task in context); never "the project".
  - **Who reads it**: `public`, `technical` or `internal`; it sets `audience` and the voice.
  - **Where it lives**, only when the surface is open: its own address, a page on a board, a docs board.
- A request for several documents is asked once for all of them: "what it is" takes several picks.
- An answer is the pick: say the `type`, `direction` and `typeset` it set in one line, then compose; never ask again for that document.
- No question tool, or running as a subagent: pick the best fit, compose, and name the pick and its two nearest alternatives in the hand-back.

## Compose the page before filling it

- How a page is composed: `docs {topic: "guide:composing-documents"}` (CLI `vitrinka docs guide:composing-documents`); read it before the first block of any document.
- Write the reader's one takeaway as a sentence first; it becomes the title or the `verdict`.
- Set `type`, `direction` and `typeset` on every document, each picked for the reading; never leave them out and never pick by habit.
- `type` is what the document is: `documentation`, `status_meeting`, `meeting`, `report`, `decision_record` or `release_notes`; it brings the project's theme and the template `document-<type>` (`get_templates {name}`).
- `direction` is the design: `press` for an announcement or a case study, `guide` for a how-to or documentation, `release` for release notes, `status` for a steering report, `dossier` for an audit or a decision, `terminal` for a benchmark, `gallery` for screens, `editorial` for a written report.
- `press` is an article (`intro` as the standfirst, the document's `cover`, one `quote`); `guide` is chapters a reader jumps to, with `steps`, `code` `tabs` and closing `tiles`: the composing guide has both.
- `typeset` is the voice: `gallery` for release notes and showcases, `editorial` for reports and decision logs, `swiss` for specifications, `bookish` for long reads, `hyperlegible`, `house`.
- `terminal` and `dossier` are designs for a benchmark and an audit, never the neutral choice.
- The hero is the document's own fields (`kicker`, `title`, `accent`, `intro`, up to four `chips`), never a first section.
- Open on the result (a `stat` row, the `verdict`, the `question` asking a decision, one `gallery`), never on a section named Introduction, Context or Overview.
- A section's `title` states its claim as a sentence; a section has one lead block and three sentences of prose at most; seven sections at most, more is a page under `pages/`.
- Pick each block by the content's shape, from the library: `docs {family: "element", domain}` over `report`, `meeting`, `pm`, `data`, `content`, then that domain's guide (`guide:documents-report`, `guide:documents-meeting`, `guide:documents-pm`, `guide:documents-data`, `guide:documents-content`); every kind's page opens with USE WHEN and NOT WHEN.
- A number that is the point is a block (`stat`, `kpi`, a `chart`, `meter`), never a clause in a sentence.
- Several screens of one thing are ONE `gallery` (bento for three to six with one `span: "large"`), never a stack of figures.
- A tone is stated meaning (`good`, `warn`, `bad`), never inferred from a sign.
- What the team has to decide is a `question` block each (options, the reason in `hint`, yours `recommended`), never a table of open questions: they answer in the document and the answers reach you.
- What each person fills in for themselves (a request, a sign-up, feedback from clients) is a document of `type: "form"` made of `question` blocks (template `document-form`): every send is a row in a table on its board, `list {kind: "form_answer", card}` reads them and `update {kind: "form_answer", id, task: {}}` makes a task of one.
- Tag what only some readers need with `audience` (`public`, `technical`, `internal`); one document serves the client and the team.
- Read `render.png` after the push and judge the first screen as a page: the title, the takeaway and one strong block stand on it.

## Live documents

- A block that lists tasks, milestones, phases or owners is bound, never typed: send `items: []` (a table `rows: []`) with the envelope `source {kind, ref}`, `kind` one of `initiative`, `budget`, `epic`, `view`, `sprint`, `release`, `project`, `people`; the server fills it as the document lands. A `budget` block stays internal until its `audience` names `public`.
- A bound table keeps its author's columns and needs one keyed `task`.
- A member who opens the draft sees each source's current values over the stored ones. `read_element {id, view: "current"}` lists the rows that differ, old and new, and writes nothing.
- `refresh {card, blocks?, revision}` accepts them (reloads bound blocks and marks what moved); `refresh {card, blocks: [path], row}` writes one row to its task, or files a new task when the row names none.
- A `meeting` block's `source` says where a typed action is filed; it is never filled or reloaded.
- A task written as a key in prose or as a `task_refs` item resolves live per reader, beside its state as of the document; never author `asOf`, `mark`, `target`, `inlineRefs` or `closed`.
- To make a document public on purpose: `refresh {card, closed: true}`, then `share_board {board, cardId, scope: "document", audience: "public"}`. Never for a client: they get an edition link (next line).
- A client gets one approved edition, never the working text: `get {kind: "edition_preview", id}` answers their copy and any block older than its source (`refresh` it first); `create {kind: "edition_review", id, people, reason, clientRef}` asks people to approve it; `create {kind: "edition_link", id, edition, clientRef, recipients?, comments?}` sends an approved edition; `delete {kind: "edition_link", id, edition, link}` stops a link and keeps its record; `get {kind: "document_file", id, edition, format}` or `vitrinka board artifact export <id> --edition <n>` saves it as PDF or Word. To walk a client through it on a call, give the person `presentUrl` (on `edition_preview` for the working text, on each edition): it opens the client's copy full screen. A later edition is a new approval and a new link; no link follows it. An edition a privacy withdrawal took words off lists `withdrawn` and answers 410 `edition_withdrawn`: send a newer edition or ask for a new approval.
- A client only reads an edition unless its link has `comments: true`; pass it only when the user asked for the client's comments, and change it with `update {kind: "edition_link", id, edition, link, comments}`. What they write carries `edition` on the thread, `carriedTo` names later editions that still hold the quoted words, and your reply there goes to the client.
- Only a person approves, in their own browser, whatever token you hold: ask (`people` takes `me`, an e-mail, an @handle or a name; everyone named must approve; clients read the `reason`), give them the request's `url`, and never report a document as approved before `get {kind: "edition_review", id}` answers `state: "approved"`. An edit during the review keeps it open and asks every earlier yes again; `returned` carries what to change. `update` changes who is asked, `delete` withdraws.
- Where the client is a recorded organization, hand the edition over instead of sending a link: `create {kind: "handover", org, card, edition, dryRun: true}` names who will read it, the same call without `dryRun` gives it, and they find it in their portal. `list {kind: "handover", card}` answers `give.allowed` and what stands; `delete {kind: "handover", id}` withdraws. A Drive file goes the same way with `project`, `item` and `version`. Giving is a person's act: do it only when the user asked for it.
- To collect comments on one saved version, add `mode: "annotate", version: N` to a document link. Omit version to follow changes.
- A project's look is its document theme: `get {kind: "document_theme", project}`; `update` replaces it and takes `dryRun`; a document overrides it only with a reason.
- In a bound checkout the theme and the workspace DESIGN are on disk, read-only and kept in step by the session hook: `.vitrinka/settings/project/DOCUMENT.md`, `.vitrinka/settings/workspace/DESIGN.md`; read them there, never edit them.
- Change one with `vitrinka settings put <kind> <file>` (`--check` validates only) or `update {kind: "settings_file", file: "<kind>"}`; a refusal answers the validator's finding and the corrected call; the contract is `docs {topic: "guide:settings-files"}`.
- A theme, a DESIGN, a logo or a vocabulary you write waits for the person responsible: the reply's `waitsFor` names them. Say so, give them the change's `url`, and never report the setting as changed. Accepting is a person's in the app.
- The words a project settled are its `VOCABULARY.json` (`.vitrinka/settings/{workspace,project}/`): use them as they stand; a word only this document needs goes under `vocabulary` in its payload.
- A set of pages read together is a space: pages of a docs board; `create {kind: "space_version"}` names a moment of it.
- A pushed folder and its page are two copies people both edit. Before you edit a folder that was pushed before, run `vitrinka board pull --root <dir>`: it brings the page's edits into `doc.json` and `pages/*.json` beside the folder's own. `get {kind: "set", project, branch, selector, view: "pages"}` lists the pages with who last wrote them; `file: "pages/<slug>.json"` reads one as its folder holds it.
- A push merges by block and keeps what was edited on the page. `push_clash` means both changed one block and nothing was pushed: read both texts, write the block as it should read in the folder, then push with `--take <clash id>=folder`. Never pass a bare `--take folder` over a person's words unless they said so. Keep `.vitrinka-base.json` with the folder; it records what the two last shared. A block somebody is typing in stays theirs: the push lands everything else and lists it in `held` with the person and your words for it. Tell your person, and push the same folder again once `read_element` names nobody there; never rewrite the block another way.
- A document keeps every version of its text (each push, each editing sitting; people editing together share one, an agent's edits are its own). Before a restore read who wrote what is newer (`since`) and pass its `revision` as `expectedRevision`: `list` · `get` · `update {kind: "artifact_version", id}` by its card id or URL; `block` restores one change alone. The contract is `docs {topic: "board:doc"}`.
- An artifact of several pages has one history, one entry per act: `list` · `get` · `update {kind: "artifact_history", id}` reads every page at a moment and brings them all back together, only over the `revision` you read; `pause: true` does it while people edit, and only when your person asked for it, since it stops everybody's typing for a few seconds. `list {kind: "used_in", id}` answers what links to it: read it before a rename or a removal.
- A page whose file you delete leaves the page list and keeps its address and history. To rename one, move its file and add `"renamedFrom": "<old-slug>"`. Read `pageChanges` in the push's answer: `newerEdits` on a page left out means it was edited since your folder last held it, so tell the person; `kept` names pages your folder never held, which a pull brings; `unsure` carries the field to add.

## Breakdowns and offers

- A scope of work to size and price is a `breakdown` block, never a hand-made table; its doors, op shapes and refusals are in `docs {topic: "guide:breakdowns"}` (CLI `vitrinka docs guide:breakdowns`).
- Write its lines with `update {kind: "breakdown", ops}`, never `edit_element` paths; send `was` with every change, since a `set` without it overwrites what a teammate just wrote.
- An answer in an estimating round is your person's own number: ask them for it, and never look for anybody else's, AI's included, before the reveal.
- An offer reaches a client: `create {kind: "offer"}` is a dry run, and its `next` (`dryRun: false` with the `expectTotal` you read) goes only after a person said to send it at that price. Money the server leaves out is never worked out or guessed.
- The client's code and the client's yes are theirs alone; a yes given on paper or by phone is recorded with the name and lines your person tells you.

## Every surface

- Doors in this order: the vitrinka MCP tools, then the `vitrinka` CLI for pushes and imports (`board push`, `board artifact`, `board diagram`); an operation neither exposes has no door: say so and stop.
- Read each shape in `docs` (alias `artifact_docs`; CLI `vitrinka docs <topic>`), never recall; retired shapes and unnamed fields are rejected.
- A renderer failure keeps its semantic source and is reported as a defect, never replaced by a raster or base64 figure or a hand-grown rectangle.
- Edit an element by reference: `read_element {id}` (outline, revision, JSON Pointer paths, `terms`: the settled terms the document uses, kept as they are; `{id, paths:[...]}` for values), then `edit_element {id, revision, edits:[{op, path, value}]}` (`replace`, `add` with `-` appending, `remove` without value). A document somebody else pushed takes it too, on your person's right.
- Where a point in one document is explained, proved or continued elsewhere, draw it: `create {kind: "connection", card, place, targets}` leads from its words, section or item to one place or more, on any board; `list {kind: "connection", card}` reads what leads out of and into it.
- A document lives on one board and is shown live on others: a `ref` card with `mode: "embed"` shows it, never a copy. `update {kind: "document_home", card, board}` moves its home under the same address, and is what a `needs_home` refusal asks for before a board goes to the trash. A move that changes who can see it answers `needs_confirm` with who gains and who loses, and so does its `undo`: show the person both, and send it with `confirmAccess: true` only once they said yes, never on your own.
- Edits apply in order; indexes hold only for the revision read; a 409 means re-read and reconcile, never blindly retry.
- Edit a pushed card through a file, never retype it: `vitrinka board cards get <board> <id> --field src --out f`, edit, `vitrinka board cards patch <board> <id> --set-file src=f --expect-revision <rev>`; artifact markup is `--set-file html=<file>`.
- Write plain URLs, `[label](url)` or task keys (`vt-12`) in prose; the reader gets a chip with the target's title as far as that reader may see it.
- Use only server-returned links. For a published edition give `latestUrl` first, then `url` with its release and fingerprints. For a draft use the push receipt's `docCard`. Use a board's `url` for the board. Preserve the workspace prefix.
- The link goes in the final summary as `[<title>](<url>)`, exactly as returned.
- A board link grants the whole board: never mint one where drafts or private cards sit beside the document; `scope: "document"` confines it to the doc card.
- A document that belongs to a task in context: `add_task_ref {id, kind: "board", ref: "<slug>"}` once, no `cardId`.
- Compose-heavy authoring (a standalone `doc.json`, a docs-board narrative) may run in a background subagent — on Claude Code via Agent `subagent_type: "vitrinka:vitrinka-publisher"`, on other hosts with a subagent tool via `references/publisher.md` — briefed with this skill's base directory, the surface's reference, the takeaway sentence and the reading picked for it; with no subagent tool, work inline and say so.
- Apply each `writebacks` item the publisher returns: validate `ref` as a safe repo-relative path in the active worktree, replace it with the complete `md`, commit and push it, then `refresh {card, source, rev}`.
- Never drive a browser to check a render: the push's own `render.png` saw the page; where none came back, say so.
- After a docs board wrap-up arm the listener per the `listen` skill; a standalone artifact has nothing to listen to unless it holds `question` blocks: then arm it on the document's board and drain `wait_for_work {card}` (contract: `docs {topic: "guide:composing-documents"}` § 11).
- Auth is `vitrinka auth login`; never print the token.
- On a bound task finish with `work handoff`.
