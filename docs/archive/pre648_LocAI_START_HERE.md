## v6.3.1 — 10 September 2026

Current build is 6.3.1, based on the complete user-supplied smoke-tested v6.3 release. Read V6_3_1_HANDOFF.md, V6_3_1_TEST_RESULTS.txt and RESUME-v6.3.1.md. No old source/checkpoint reconstruction was used.

## v6.3.0 update — 10 September 2026

v6.3 is the xAI-first Generative Workflows release. Result Sets, Edit Sessions, and Reference Sets are relationships over the existing local Gallery/archive—not new asset databases. Video **Continue** sends the whole clip to xAI's extension endpoint; **Bridge** pins start/end frames; **Capture Frame** is local extraction. Local media remains authoritative and xAI Files is optional expiring cache only. Read `V6_3_HANDOFF.md`, `V6_3_CONTRACT_AMENDMENTS.md`, and `V6_3_PROVIDER_TRUTH.md` before generative work.

The build rule is serializer first, paid smoke later. Deterministic wire tests prove LocAI's request shape only; they do not prove entitlement or provider runtime acceptance.

---

## v6.2.1 update — 9 September 2026

Current build: **v6.2.1**. Read [V6_2_1_HANDOFF.md](V6_2_1_HANDOFF.md) first for scope, passed checks and Ty-owned remaining smokes. Complete source and compiled output are packaged; no Git workflow is required. User preferences: candid plain-language collaboration, preserve KeepAlive, treat obsolete absolutes as amendable guidance, and save work between build stages.

---

# LocAI Studio — START HERE


## §0A — v6.2 request/spend lifecycle

The lifecycle rule now includes the **billable request boundary**. A visible Send/Run can legitimately fan out into multiple provider requests. Every underlying inference attempt must be traceable, every explicit hard ceiling must be enforced there, and unknown billing state remains unknown rather than `$0`.

**Cost-conscious, not inhibitive:** ordinary requests run without confirmation dialogs. The user is interrupted only when an explicit hard ceiling/approval contract cannot be honored.

**Context truth is post-adapter truth:** “Full”, “Recent”, file mode, memory use and continuation limits are only true if the final provider payload honors them. Silent downstream truncation is a bug.

**Local reads are allowed; local does not mean token-free:** reading IndexedDB/project files is a $0 local operation, but returning that content to a cloud model can add billable input tokens.

**Contract conflicts are expected to be surfaced, not obeyed blindly.** See `V6_2_CONTRACT_AMENDMENTS.md`.

---

## §0 — THE LIFECYCLE / PARITY RULE (v5.4.0 · amended v6.2)

**Any change to a shared model capability or cross-surface invariant must be audited on every relevant surface in the same build.** Walk Chat, Code, Projects, Compare, Roundtable, Hub, and provider-native generative surfaces that actually expose the affected capability.

**Parity does not mean homogenization.** Providers, models and surfaces have genuinely different schemas/capabilities. The requirement is: same shared invariant where the semantics apply; otherwise an explicit, documented exception grounded in the provider/model/surface contract. Do not bolt an unsupported control onto a surface merely to make the matrix look symmetric.

The change is not finished when the reported symptom stops. It is finished when the **relevant surface × provider grid** has been walked and each cell is recorded as **implemented / not applicable / intentionally different (reason)**.

This is the most expensive class of bug in this project's history. It has cost,
at minimum:

- **v5.3.1** — Gemini tools reached Compare and the Roundtable without the schema
  adapter that makes them legal, so every Gemini tool call 400'd on three
  surfaces at once.
- **v5.3.2** — the Claude and Gemini *project* senders silently dropped the tools
  the workspace handed them. One was reported; the other had never worked and
  nobody knew.
- **v5.3.2.1** — one provider-key cast produced four separate bug reports.
- Every rail audit done against a screenshot instead of a matrix.

**The same rule one level down:** a dialect adapter, a shared rail section, or a
provider mapping lives in **one place**. Four inline provider maps in one file is
what produced four separate bug reports.


### Two clauses added in v5.4.1

**When a tool's description changes how a model should work, every system prompt
that describes that work changes in the same build.** Three texts reach a project
turn — the core prompt, the project's instruction, and the tool description — and
none of them wins. They are all sent and the model picks. Two of them disagreeing
is not a precedence question, it is a bug.

**A tool's description and its parameter schema are one artifact.** v5.4.0 named
four memory commands in prose and left them out of the enum, so the wire refused
every one of them and an entire release's design never executed.

**A per-provider table is filled for every provider, or it is not done.** Four of
five entries is the signature of a table extended without walking it.


### One clause added in v5.4.1.1

**After any change, open the other end.** Six fixes failed to land in v5.4.1 and
both failure modes were the same shape: a child fixed without its container
(panes told to scroll inside a flex row with no height), and a writer moved
without its reader (the sticky note written to a session key while the panel
still read the page key). Name the other end — who reads what you just wrote,
what contains what you just sized — and look at it. Walking the grid is not
enough on its own.


### Three clauses added in v6.0

**Standing consent is visible, scoped and stoppable.** The Hub approves a plan
once; the banner, the Stop, the ceilings and the ledger are what make that
safe. No other surface inherits it.

**One project store.** `utils/projectStore.ts` is the single writer for
`chatproj:all`. Chats carry a provider; files and memory are shared.

**No colour literal outside `00-tokens.css`.** The theme is tokens.

### Two clauses added in v5.5.1

**Every write is a card, and the card is proven by reading the call path.**
`apply_patch` was documented as approved for three builds and never was on the
Projects path. `write_file`, `edit_file`, `apply_patch` and `memory compact`
all go through `runClientTool → requestToolApproval`.

**A sender names its dependencies.** Senders and the tool executor are
factories in `utils/senders.ts` / `utils/runAppTool.ts` with typed deps. New
transports go there; App.tsx composes.

### One clause added in v5.4.1.2

**Before calling a fix done, count the call sites.** grep for the *pattern*, not
the symptom. Three of v5.4.1.1's remaining failures were second or third
instances of something already fixed once — the tool-output guarantee reached two
of three transports, the account-page unwrap reached one of two pages, and the
memory tool was withheld from the one provider a stale condition still named.


### One clause added in v5.5.0.1

**Where a registry decides what exists, it decides what is read.** Three of
v5.5.0's failures were one shape: a list typed out by hand that a new capability
never joined — the tool panel's eight-key `enabled` map, the tool-capable model
list matching `/^gpt-5/`, and the page CSS Roundtable got and Projects did not.
Pass the registry, not a copy of its keys; match families, not versions.


### One clause added in v5.5.0.2

**Spread the registry; never list its keys. Match model families, not versions.**
Four instances in three builds, four different files: the rail's `enabled` map,
the Projects send options, `TOOL_CAPABLE`, and `temperatureFor`. Each was fixed
in isolation and the *shape* survived, so it kept happening somewhere else.

---

**App version: 5.2.8.2** · **Date: 3 Sep 2026**
**Companions:** `LocAI_ARCHITECTURE.md` · `LocAI_CODEMAP.md` · `LocAI_CONTRACTS.md` · `LocAI_HISTORY.md`

This is the entry protocol. Read it before writing code.

---

## 0 · The documentation rule (new in 4.8.4)

**Living docs have unversioned filenames.** The version is stamped inside, at
the top, and a build **overwrites** the file rather than adding a new one.

This is not a style preference. Between v4.3 and v4.8.3.3 the project
accumulated **thirty** markdown and text files — ten architecture docs, seven
master handoffs, seven project handoffs, three build plans — because every build
created `..._v4_8_3_1.md` instead of updating `....md`. Two of those files were
byte-identical to each other. No new session could tell which was current.

There are now five, and there should stay five:

| File | Contents | Lifecycle |
|:--|:--|:--|
| `LocAI_START_HERE.md` | This file: protocol, current state, earmarks | Overwrite each build |
| `LocAI_ARCHITECTURE.md` | System design, stack, traps, performance budget | Overwrite when architecture moves |
| `LocAI_CODEMAP.md` | Where code lives; hot paths per symptom | Overwrite when files move |
| `LocAI_CONTRACTS.md` | The do-not-break list | Amend in place |
| `LocAI_HISTORY.md` | Release history + the corrections ledger | **Append only** |

Per-build `docs/Project_handoff_vX.Y.Z.txt` lives **inside the package only** and
is not a project file. Everything superseded goes to `docs/archive/`.

---

## 1 · Hard truth

**Markdown cannot replace the repo.** You cannot ship a correct patch from docs
alone. These files give you the rules, the traps, and a file map so you request
the right one to three source files instead of the whole tree. They do not give
you implementation bodies, and they are not a substitute for `npm run build` and
Ty's smoke test.

**Working pattern:**

1. Read START_HERE + CONTRACTS, and CODEMAP for the feature area.
2. Name the files you will touch. Ask Ty for them or extract from the package.
3. Edit surgically, anchored tightly. One well-aimed change set beats five
   speculative ones.
4. Gate with `npm run build`. Bump `APP_VERSION` in `src/types.ts` **and**
   `package.json`. Update these docs. Package.

---

## 2 · Product thesis

> **One library, every model, cloud or local.**

- **The spine** is the provider-neutral **IndexedDB archive** (`meta:`, `thumb:`,
  `prev:`, `out:`, `coll:`). It is the permanent record. The in-memory `history`
  array is a capped working set, not the archive.
- **Spaces:** `xai` · `gpt` · `gemini` · `kimi` · `claude` · `compare` · `forge` · `comfy`.
  The UI spells the last one **unComfy** (lowercase u); the `SpaceId` stays `comfy`.
- **Local-first and private** is non-negotiable. The app never probes the disk.
  Every model list, folder and path comes from a backend or from remembered user
  input.
- **No Tailwind, no PostCSS, no component library.** `src/styles/*.css` behind
  an import manifest, plus inline `style={{ }}`, with CSS custom properties as
  the token layer. All three were re-examined and re-rejected at v5.0 with
  reasons recorded in `LocAI_ARCHITECTURE.md`.

**Stack:** React **19.1** + TypeScript + Vite. (Docs before 4.8.4 said React 18.
`package.json` has said 19.1 for some time; the docs were wrong.)

---

## 3 · Who you are working with

Ty is a product manager, not a developer. He reports **reproducible symptoms,
not proposed solutions**, and runs control tests unprompted. Treat his
observations as high-quality evidence — twice they broke open bugs that had been
misdiagnosed for multiple builds.

- **Lead with the answer, then the mechanism**, in prose.
- **Own mistakes in one or two sentences, then move to the fix.** No spiralling,
  no defeatism, never "this is impossible".
- **Root cause over workaround.** He will reject a patch three times to get one.
- **Never build only for his setup.** His single most important standing rule.
- **Credit-conscious.** He tracks usage actively. Batch edits. Don't re-read
  files needlessly. Gate and save as you go — builds have hit usage limits
  mid-flight.
- **"If all this seems feasible, without breaking the UI, build vX"** = assess,
  build the whole list, then package.
- **"Not building yet"** = discuss only. Respect it literally.
- **"Ear mark that"** = next scope, not this build.
- B1, B2… / F1, F2… are his numbering. Answer in the same numbering.

Priority order: root causes → honesty → local-first → layman accessibility →
design consistency → credit efficiency → feature breadth.

---

## §A21–A23 (v6.1) — cost at the button, repository through the launcher, outputs leave

- **A21.** Every paid control in the Hub is labelled with a list-price estimate
  computed by `utils/hubCost.ts` before it is pressed. Never ask a model for a
  cost. Actuals replace estimates; keep the ratio.
- **A22.** The repository is reached only through `scripts/dev-local.mjs`
  `/repo/*`. Allowlist and never-write list are server-side. A crew's repo
  write queues for the user and is verified (`tsc -b`) before it counts. The
  user has the same access (RepoBrowser on every Account tab); every
  overwrite/delete is backed up to `.hub-backups` first.
- **A23.** Every file a model writes must be downloadable where it is shown
  (row, card, whole project as zip).

## §A24–A27 (v6.1.1)

- **A24.** A tool that returns PART of something states what it is part of and
  how to get the rest. Never let a model summarise a slice it thinks is whole.
- **A25.** A hang is worse than an error. Every stream read races an idle timer.
- **A26.** An approved patch either compiles or never happened: back up, write,
  verify, roll back, hand the error to whoever proposed it.
- **A27.** Write-back belongs in a root the app is not running from. This source
  is watched by Vite; roots the user adds are not.

## §A28–A31 (v6.1.2)

- **A28.** State the remedy where you state the limitation, by tool name. A
  prompt that says "treat this as unread" and stops is complete and wrong.
- **A29.** A zero and an unknown are different numbers. Never let an unpriced
  model read as free.
- **A30.** An estimate that reads low is worse than none: count reasoning tokens
  and tool rounds, and show a range.
- **A31.** Five mounts of one component is the surface grid in miniature. Where
  mounts differ only by provider, that difference is a table.

## 4 · Shipped as of 5.0.0 — do not re-do

**v5.2.8.2 (3 Sep 2026)** — GPT hop 2 stays on Responses with live rail config. Approval cards dismiss. Studio top-bar bounce is wired to `.studio-dest`. `TurnPulse` stays through tool hops. `snapRail` + `toolsFor(provider, model)` on Chat, Code, Projects, Roundtable and Compare. Claude clay `--accent`. Generate image **stays** on Claude/Kimi (borrowed xAI Imagine). Haiku 4.5 + Gemini Flash-Lite are grunt-work models. Codex is a **model**, not a tool. Fable 5.1 is first-class (always-on thinking, computer/browser, $10/$50).

**v5.2.8.1 (3 Sep 2026)** — identity is `providerName(speaker)`, never `!!apiBase`. GPT/xAI memory goes through `toolBridge`. `InterleavedTurn` is the one tool/text renderer. 502s retry once with honest copy. Kimi may use Responses (completions fallback). Computer/browser use is HITL screenshot-or-skip. Spend chips say `est.` / `usage not returned` instead of a confident $0.00.

**Welcome doors + Account fill (v5.2.0)**
- Welcome is seven destination cards, a branding banner, and sixteen random
  stills. No centre composer. Field amp is Welcome-only (`u_ambient` is 0 on
  working screens). Account pages fill the main column; spend is session-row
  then all-time-row on every tab.

**The Living Surface (v5.0 — the current milestone)**
- **The honeycomb is a hex distance field in one WebGL2 fragment shader**, on
  one full-bleed canvas behind the whole app including Welcome. The old
  `HoneycombLayer.tsx` was a single `<path>` in a `<pattern>` with no per-tile
  identity — nothing could ever have been animated per tile. Swirl, expand,
  subdivide and ripple are domain warps on the sample coordinate, so tile count
  is free. Deleted, not deprecated.
- **Three tiers with automatic, ANNOUNCED demotion.** WebGL2 → Canvas2D →
  static. Demotes on capability, reduced motion, a frame-time watchdog
  (persisted), or a local generation holding the GPU (not persisted). The tier
  and its reason are always visible in Diagnostics.
- **Panes are glass**, with no `backdrop-filter` anywhere in the recipe. C11a.7
  is amended from an opacity ceiling to a **measured legibility floor**.
- **`.app-backdrop-light` is deleted, and that was the most important fix in
  the build.** It was tinting every generated image, thumbnail and lightbox in
  the app, in the current space's colour, following the cursor. Note the
  mechanism: `isolation: isolate` on the media does NOT stop an ancestor blend
  layer. Removing the layer is the only fix; glass is what made it possible.
- **The sidebar has a travelling marker and press physics**, all in CSS, gated
  on `--sf-motion`. `nav.ts` untouched, every affordance preserved.
- **One pointer owner still** (`surface/pointerBus.ts`), now carrying velocity
  and dwell.

### Shipped as of 4.10.0 — do not re-do

**Reference Builder (v4.10 — the current milestone)**
- A Reference **is** a Collection with a `reference` block attached
  (`utils/collections.ts`), not a parallel object. Any collection can be built
  into a reference; "rebuild" is opening the same collection in the Builder
  again. Chips already show it — no second chip system was added.
- **Local by default.** A reference's images are sent as base64 with every
  generation, exactly like Reference → Video always worked. Uploading to xAI
  (`file_id` reuse) is a **per-reference, opt-in toggle, off by default**.
  Turning it off deletes the uploaded copies after one confirmation.
- **The contact sheet is free.** Built on canvas, no network call, saved to the
  Gallery as a normal entry (Ty: spend-tracked honestly at $0, filterable,
  shown in the default view — not hidden). Rebuilding **replaces** the sheet
  rather than accumulating a new one, and renders at whatever aspect the
  reference last actually generated at (`ReferenceSpec.lastAspect`).
- **Voices**: fetched from `GET /v1/tts/voices` — never hardcoded — with local
  blurbs merged in. Up to 3 per reference (per-model limit; 1.0 supports none).
  Preview plays through one reused `<audio>` element.
- **`reference_audios` is omitted from the request body entirely when no voice
  is selected** — not sent as `[]`. Verified byte-for-byte with a mocked
  `fetch`, not just typechecked. This is the guarantee that adding voices to
  Text → Video / Image → Video changed nothing for anyone who ignores them.
- **Files tab** is now the viewer for what you *chose* to upload — empty and
  self-explaining until a reference's toggle is turned on.
- **Gallery**: a built reference's chip carries a `◈` badge and an "Open in
  Builder" action; a "References" filter shows entries used *as* a reference
  image (not sheets — those are their own Mode option).
- **`CollectionDef` now lives in exactly one module.** It was independently
  declared four times (Gallery, CollectionPicker, ReferencePicker, and a
  `chatArchive.ts` copy found while wiring this) — that drift is why chip
  reorder never reached the reference/collection pickers. Fixed at the root.

**The app backdrop (v4.10.2)**
- ONE fixed layer, `components/AppBackdrop.tsx`, behind the whole app: base
  wash + drifting aurora + a cursor light. It **is** the background —
  `.sidebar` and `.main-content` used to paint opaque `var(--bg)` over the
  shell, so anything behind them was invisible by construction.
- `z-index: -1` and mounted **last**, both deliberate. Lifting shell children
  to `z-index: 1` would give the topbar/sidebar/main/rail each a new stacking
  context and re-home every fixed overlay inside them; mounting first would
  shift `.app-shell > *:nth-child(2)`/`(4)`, which style the sidebar and place
  the rail in the grid.
- Reads `--wl-mx`/`--wl-my`, the pointer variables App.tsx already writes for
  the honeycomb. **One pointer listener in the app** — the Gallery's own
  `--wx`/`--wy` tracker was retired with it.
- Its palette is `--bd-*`, NOT `--space-tint`: xAI's and Compare's space tints
  are grey on purpose (the honeycomb wants them neutral), which is why every
  previous tint attempt was imperceptible. Compare carries all four provider
  colours at once.
- Light mode gets a **higher** strength than dark. A tint at 12% over
  near-white is absent, not subtle.

**Gallery (v4.9)**
- Virtualised (no `Load more`), spine navigation, per-facet filter counts,
  drag-reorder collection chips, density slider, maintenance in the rail,
  deep-link focus through the row model. See `LocAI_HISTORY.md` for detail —
  this file only tracks what's *current*, not the full history.

**Compare / shell / archive (v4.8.x)**
- Rail-portal settings pattern (gated on `active`, C3), Welcome's whole-archive
  strip, the dead `uiMode === 'ty'` branches removed. See `LocAI_HISTORY.md`.

**Gate**
- `npm run build` (`tsc -b && vite build`) is green and is **the** gate.
  `npx vite build` alone does not typecheck and must not be used as a gate.

### Earmarked, not shipped

> **v5.5.1:** the living roadmap is PART F of `docs/LocAI_Master_Handoff.txt` —
> every earmark, checked against the code, ordered by priority. The list below
> is the pre-v5.5.1 record and is kept for provenance only.


1. **Gallery, second pass.** *Partly shipped in 5.2.2* — the archive bus, the
   semantic-index scan and the two-search-boxes bug are fixed, and Ty has smoked
   the 5.2.0 debt. **Still open:** chip overflow above ~15 collections; the
   lightbox is still the pre-v4.9 detail overlay; thumbnail cleanup and orphan
   media, which Ty has explicitly deprioritised (his backups are redundant).
2. **B6 — orphaned files.** `pages/Projects.tsx`, `pages/RepairImage.tsx`,
   `components/CardMarquee.tsx`, `components/ImageOptions.tsx`,
   `components/ModelSelector.tsx`, `utils/imageCapabilities.ts`. Still deferred.
3. **B7 — bundle.** One large JS chunk plus the ONNX wasm asset (~23 MB) that
   the local embedder pulls in. Code splitting still earmarked; semantic
   search's Test button now proves the wasm path actually embeds.
4. ~~**Roundtable settings → rail.**~~ **Shipped in 5.2.2.** Per-seat
   temperature / max tokens / effort plus a how-to panel, portalled from
   `RoundtableWorkspace` and gated on `active` (C3). The roundtable PANEL was
   left exactly as it was, per Ty. `showRail` now includes `compare-projects`;
   the column is only reserved when the rail is pinned.
5. **`<IMAGE_n>` prompt tokens.** Documented by xAI, contradictorily (the image
   example is 1-based; the audio section implies 0-based for images). **Not
   used anywhere in this codebase.** The Reference Builder's prompt helper
   inserts plain language instead ("the subject from reference 1"), which Ty
   verified works with a real generation. If tokens are ever adopted, exactly
   one function changes: `referenceSpec.referencePhrase`.
6. **Own-audio voice references.** Documented by xAI as trusted-partner-only,
   on request. Not built, not stubbed — an unusable control is worse than none.
7. ~~**xAI's Collections API.**~~ **Struck by Ty, 31 Aug 2026.** Not deferred —
   decided. A reference is local-first data and a server-side collection is the
   opposite posture. Do not re-propose it.
8. **Custom (cloned) voices in `reference_audios`.** The account's
   `/v1/custom-voices` endpoint works and is empty (verified 18 Aug 2026,
   cap 30). Whether a cloned `voice_id` is *accepted* by `reference_audios` is
   untested — the Reference Builder's voice picker merges any custom voices in
   regardless (they are real ids), but nobody has confirmed the server side.
9. ~~**Interact work-log.**~~ **Shipped in 5.2.2.** `utils/workLog.ts` plus
   `components/WorkLogPanel.tsx`, in the rail, never in message content. It is
   the substrate the orchestration work reports into.
10. **Unify remaining Account key-management forms.** Density and spend rows
    now share a class; the key-paste forms themselves still differ per tab.
11. **Gemini's Interactions API.** *New, 5.2.2.* `generateContent` is now
    formally LEGACY (Interactions went GA 22 Jun 2026) but Google states it stays
    fully supported and keeps receiving mainline models. LocAI is on
    `generateContent` and is not at risk. The cost of staying is that agentic
    features — server-side state via `previous_interaction_id`, typed execution
    steps, background runs — land on Interactions only. Verified, not scheduled.
12. **xAI tool-invocation billing in the ledger.** *New, 5.2.2.* xAI bills
    server-side tools PER CALL on top of tokens: web and X search $5/1K, code
    execution $5/1K, file attachments $10/1K, collections search $2.50/1K;
    remote MCP invocations are free (tokens only). `costs.ts` counts tokens
    only, so an agentic run under-reports. Verified against docs.x.ai, 30 Aug
    2026.
13. **Orchestration mode.** *New, 5.2.2, and Ty's next major.* Anthropic
    publishes the whole pattern as composed primitives — a `Workflow` tool whose
    description carries standing consent, parallel subagent loops, a
    `report_findings` structured return, an adversarial verification wave, a
    content-addressed journal for resumability, and hard caps on concurrent and
    total subagents. Everything needed is in the browser already; the work log
    and the approval broker shipped in 5.2.2 are its reporting and consent
    surfaces.

---

## 4a · Platforms

The **app** is cross-platform: it is a browser application and nothing in `src/`
branches on the operating system. Only the **dev launcher** was Mac-only.

| | macOS | Windows |
|:--|:--|:--|
| Start | `npm run dev` | `npm run dev:win` |
| Script | `scripts/dev-local.mjs` | `scripts/dev-local-win.mjs` |
| Starts a local backend | Yes (ComfyUI :8188 by default, or Forge :7860) | **No — UI only** |
| Vite origin | `http://localhost:5173` | `http://localhost:5173` |
| Docs | `docs/README.txt` | `docs/README_WINDOWS.txt` |

Two files, not one with a platform switch: the Mac one works and must not
regress, and the Windows one cannot be tested from here. `dev-local.mjs` would
throw `ENOENT` on Windows before the UI appeared — it spawns `npx` with
`shell: false` (Windows needs `npx.cmd`), launches `./webui.sh`, and shuts down
with a negative-PID group kill.

**`npm run dev` is the local launcher.** Do not retarget it at a hosted preview
port. IndexedDB is origin-scoped: `localhost:5173` is where the Gallery lives.
`localhost:8080` (or anything else) is a blank archive, not a lost one.

**With no local backend installed, on either platform,** the app boots normally
and marks Forge and unComfy "offline" in the sidebar. Nothing is locked; the
launcher says where to set the path and starts the UI anyway.

## 5 · Build, run, gate

```bash
cd LocAI-studio_v4.10.0
npm ci --ignore-scripts
npm run dev        # Ty's smoke
npm run build      # THE GATE — tsc -b && vite build, must be clean
```

**Always smoke after shell / Welcome / Compare / keep-alive edits:**

1. Exit Welcome by every route (Exit, Launch, sidebar) → a real page, never blank.
2. Touch the feature you changed.
3. Confirm the rail is not empty and the glass composers still render.

---

## 6 · Blast-radius checklist

| If you touch… | Also verify… |
|:--|:--|
| `App.tsx` navigate / studioWelcome | Exit Welcome by all three routes |
| `App.tsx` login return | Hook count identical on Login and studio (C2.9) |
| Any `estimateCost` caller | Identifier is in scope; page is keep-alive-safe |
| Anything that portals | It is gated on **visible**, not merely mounted |
| `StudioRailHost` children | `hasPanel` for that page |
| `WelcomeLauncher` / ArchiveCard | Hover Redo reachable; card vs Redo dual path |
| `comfy.ts` LoRA graph | `LoraLoader` vs `LoraLoaderModelOnly` inputs |
| `costs.ts` signature | Every caller in `src/pages/*` |
| `utils/collections.ts` (`CollectionDef`, `sortCollections`) | Every consumer — Gallery, CollectionPicker, ReferencePicker, Reference Builder, `chatArchive.ts` — reads the SAME module. Do not let a sixth copy start |
| Global CSS | All spaces; CSS order is load-bearing |

**Destructive edits:** anchor tightly, never span unread regions. An index-range
splice once deleted two whole page renders. When removing dead code, prove each
removal unreachable and re-run `npm run build` between removals — 4.8.4's
excision cascaded through six further declarations, each surfaced by the
compiler rather than by luck.

---

*Next: `LocAI_ARCHITECTURE.md` (how the system is built) · `LocAI_CODEMAP.md`
(where the code is) · `LocAI_CONTRACTS.md` (what you must not break).*

---

## v6.4.0 — Projects Foundation (addendum)

Read `docs/V6_4_HANDOFF.md` first. New modules: `src/utils/projectModel.ts` (provenance, spend,
source authority and manifest, conversation index and `read_project_chat`, artifacts, context
description — pure functions called directly by the workspace), `src/components/ProjectPanels.tsx`
(Project Home, spend chip, context inspector), `src/components/DurationControl.tsx`, and
`src/styles/17-projects-foundation.css` (last in the style manifest). Memory authority and the read
boundary live in `src/utils/memoryTool.ts` (`resolveScope`, `readable`, `applyModelAuthority`,
`setMemoryAuthority`). Contract changes: `docs/V6_4_CONTRACT_AMENDMENTS.md`. Tests:
`tests/v64-contracts.tsx` via `npm run test:v64`.

---

## v6.4.1 — provider access foundation (addendum)

Read `docs/V6_4_1_HANDOFF.md` first. Global destinations live in `src/globalNavigation.ts`;
`StudioTopBar` and `StudioSidebar` consume that registry. Provider availability and safe local credential
mapping live in `src/utils/providerConnections.ts`; `src/pages/Connections.tsx` is the central UI. The
Kimi/Responses function normalizer is `src/utils/responseTools.ts` and is consumed by `utils/api.ts`.

Project turn evidence is stored on `ProjectMessage.workLog`; remembered navigation uses
`ChatProject.lastActiveChatId`. Hub stale-plan and blocked-run state live in `utils/hub.ts` and render in
`HubWorkspace.tsx`. `npm run test:v64` runs the preserved 26-test `tests/v64-contracts.tsx` suite and
then the eight v6.4.1 touched-path contracts. `npm run test:regression` runs the 12 older offline groups.
Both use declared project-local dependencies through `scripts/run-bundled-test.mjs`; neither requires
an external `/tmp` QA installation.

Scope, spend and architecture guidance is a set of **default engineering guardrails, not immutable
laws**. When current provider truth or implementation forces a narrow exception, document the evidence,
make the smallest safe change and amend the affected truth document.

---

## v6.4.2 — provider capability and evidence pass

Read `docs/V6_4_2_HANDOFF.md` first, then `docs/V6_4_2_KNOWN_LIMITATIONS.md`. New-provider connection,
profile, roster and adapter truth lives in `src/utils/providerConnections.ts`,
`src/utils/modelProfile.ts`, `src/utils/providerProfiles.ts` and the provider adapters. Collaboration
dispatch is centralized in `src/utils/senders.ts`.

Models & Roles is `src/components/HubAccount.tsx`; Lessons Learned is
`src/components/HubGlobalLedger.tsx`; deterministic ranking is `src/utils/recommendations.ts`.
`npm run test:v642` is the focused zero-network contract gate. No paid or browser smoke is part of the
builder validation.

---

## v6.4.6 — current handoff

Read `docs/V6_4_6_HANDOFF.md`, then `docs/V6_4_6_KNOWN_LIMITATIONS.md` and `docs/V6_4_6_OWNER_SMOKE.md`. Hub lifecycle/preflight and task evidence live in `src/utils/hub.ts`; original/structured/Deep Work document state lives in `src/utils/documentSources.ts`. `npm run test:v646` is the focused deterministic gate. Optional semantic indexing and all paid/browser smoke are explicitly outside the builder session.
