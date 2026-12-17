# The vitrinka runtime shelf — built-in libraries for no-build artifacts

The server vendors a pinned, immutable library set at `/vendor/…` so an
artifact (full `html` document or a scaffolded report) uses real libraries
WITHOUT bundling, CDNs, or hand-rolled code. Everything is CORS-enabled and
CSP-compatible (artifact iframes are opaque-origin — `/vendor/*` answers
`Access-Control-Allow-Origin: *`; no cookies or same-origin capabilities).
**Verify against the deployed server, not memory**: `docs {topic:"shelf"}`
(CLI `vitrinka docs shelf`) names exactly this deploy's shelf. Pinned
library versions have no door yet — import by the names below and trust the
shelf topic.
pin: internal/web/vendor_test.go#TestVendorRoute

## Import map names (defined by every artifact scaffold)

| Name | What |
|---|---|
| `react`, `react-dom/client`, `htm` | React 19 singletons + htm tagged templates |
| `zipstore-1` | client-side zip builder (download-all) |

## Direct-import bundles (relative-path internals, no map entry needed)

| Import | What |
|---|---|
| `/vendor/recharts.mjs` | **Recharts 2** — `LineChart, BarChart, AreaChart, PieChart, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, …`. Write it exactly like upstream Recharts. |
| `/vendor/tanstack-table.mjs` | **TanStack Table 8** (headless) — `useReactTable, getCoreRowModel, getSortedRowModel, flexRender, …`; style rows with Tailwind utilities. |
| `/vendor/motion.mjs` | **motion/react 12** — `motion, AnimatePresence, useAnimate, …`. |
| `/vendor/hljs.mjs` (+ `<link rel="stylesheet" href="/vendor/hljs.css">`) | highlight.js common build (~40 grammars), theme-aware light/dark: `hljs.highlightElement(el)` / `hljs.highlight(code, {language})`. |
| `/vendor/katex.mjs` (+ `<link rel="stylesheet" href="/vendor/katex.css">`) | KaTeX with fonts inlined: `katex.render("c = \\sqrt{a^2+b^2}", el)`. |
| `/vendor/apiref-1.mjs` | OpenAPI reference renderer: `ApiRefBody({spec})` React component + `parseSpec(spec)`; the same renderer the board's `api` card uses. |
| `/vendor/xyflow-react.mjs` (+ its css) | React Flow 12 for node/edge canvases. |
| `/vendor/uplot.mjs` | uPlot canvas engine (huge series; chart cards use it). |

## Fonts

An artifact's text renders only in fonts that travel with it, live and in
its server still alike: any OS font or generic (`system-ui`,
`-apple-system`, `Helvetica`, `sans-serif`, `Menlo`, `Georgia`, …) is drawn
in the bundled Inter / JetBrains Mono / Source Serif 4 by category, MathML
in Noto Sans Math; emoji stay the OS's, and so do scripts beyond Latin,
Greek and Cyrillic. A custom face counts only when it travels with the
document (`@font-face` with a `data:`/`blob:` src, or from `/vendor`) — a
remote or relative src is replaced.

## Task keys

A task key written as text (`VOK-12`, `vt-12`) reads as that task's link in
the artifact view for every member who may open it, in the page's own type
and colour; a click opens the task over the document. Write the key, never
a hand-built task URL; a key inside a link, `<code>`, a button or editable
text stays text.

## Choosing the right tool

- **Chart on a BOARD** → `chart` card (`line/area/bars/pie/donut/scatter/heatmap/…`,
  ~100-300 tokens, server-faced; `docs {topic:"element:chart"}`). **Chart
  INSIDE an artifact** → the kit's Chart first, Recharts only when it can't.
- **UI mockup** → the `mockup` card, or a tw4 artifact with raw utilities;
  **UI with real controls** (forms, tabs, dialogs, tables) → hand-rolled on
  Tailwind utilities (kit-1/kit-2 are retired).
- **API documentation** → the `api` CARD (whole OpenAPI JSON as
  `payload.spec` — the publish skill's `references/card-kinds.md`); `apiref-1.mjs` directly only inside a
  larger artifact page.
- tw4 (`body` + `runtime:"tw4"`) artifacts are static markup — no `<script>`
  runs. Anything needing the libraries above ships as a full `html` document
  with the scaffold import map (`vitrinka board artifact init` writes it).

Immutability contract: `/vendor` files are pinned + immutable-cached except
the mutable engines on the server's no-cache list (`board-1`, `kit-3`, the
editors — they improve every published artifact retroactively per deploy);
other first-party modules version by filename (`apiref-1`,
`tanstack-table`) — behavior changes ship as new files, published artifacts
keep importing what they were born with.
pin: internal/web/vendor_test.go#TestVendorRoute
