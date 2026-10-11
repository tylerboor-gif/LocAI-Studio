# LocAI Studio — Plan v5.4.0
**Base:** v5.3.2.2 (green across the board). **Two parts:** a short correction gate,
then Tiered Memory and the capabilities it unlocks.

---

## 0. The standing rule, promoted

Going into `Project_handoff` §1 and `LocAI_START_HERE.md` §0 as a **lifecycle
rule**, not a note:

> **Any change to how a model behaves — its settings, its tools, its calls, its
> rails, its prompts — is applied to every surface where that model is offered,
> in the same build. Chat, Code, Projects, Compare, Roundtable, and the Hub when
> it exists. The change is not finished when the reported symptom stops; it is
> finished when the grid has been walked and written down as "N of N".**
>
> A capability that reaches one surface and not its siblings is the single most
> expensive class of bug in this project's history. It has cost, at minimum:
> v5.3.1's Gemini tools, v5.3.2's Claude and Gemini project senders, v5.3.2.1's
> provider-key cast, and every rail audit that was done against a screenshot
> instead of a matrix.

Also promoted, because it is the same rule one level down: **a dialect adapter,
a shared rail section, or a provider mapping lives in one place.** Four inline
provider maps in one file is what produced four separate bug reports.

---

## PART ONE — THE CORRECTION GATE

Six items, four with traced mechanisms. Do this first; it is small and Tiered
Memory rests on the Projects surface being sound.

### A — Compare's prompt row *(item 1)*
Mockup approved in chat. One question per full-width row, five answers beneath,
older rounds collapsing to the question alone. Replaces the per-pane label that
repeats the same prompt five times across the row.

**Watch:** the panes are a five-column grid; the row must span it without
becoming a sixth column. Collapse state is per round, held with the history.

### B — The work-log CSS never applied *(item 2, and it is worse than reported)*
**Root cause.** v5.3.2.1 added rules scoped to `.wlog-full` — and **nothing emits
that class.** `WorkLogPanel` renders `wlog-head`, `wlog-glyph`, `wlog-who`,
`wlog-title`, `wlog-meta`, `wlog-list`, `wlog-row`. There is no `wlog-full`.

So the account-page fix was inert too. Ty reported the Roundtable rail because
that is where he happened to look; the account pages have the same crush.

**Fix:** emit the class. `WorkLogCard` (the account surface) renders
`className="wlog wlog-full"`; the rail's `WorkLogPanel` keeps `wlog` alone. Then
verify by looking, not by grepping the stylesheet — that is what produced this.

### C — Clear entries *(item 3)*
A per-file **Clear entries** action in the Memory pane that empties the body and
leaves the provenance header. Distinct from Delete, which removes the file.
Stamped as a write (`cmd: 'cleared'`) so the history shows who emptied it and
when — a memory that can be silently blanked is worse than one that cannot be.

Confirm-once, because it is destructive and cheap to fat-finger.

### D — The API Console, on every account tab *(item 4)*
Misread on my side: `components/ApiConsole.tsx` already exists — the read-only
GET console on xAI's account page. Ty wants **that**, per provider, not the
catalog readout I added.

**Fix:** mount `ApiConsole` on all five account pages with per-provider defaults
(base URL and a small endpoint menu — `/v1/models`, balance/limits where the
provider has one, files where it applies). And **remove the bare
`CatalogReadoutCard`**, which renders as unwrapped text and looks broken on every
page; fold its one genuinely useful line — *known to this build, not on your key*
— into the console's `/v1/models` result.

### E — The composer pill's click target *(item 5)*
Only the `textarea` receives the click; the pill's padding is dead. Fix by
focusing the textarea from the wrapper's click handler and making the wrapper the
focus ring owner. **All composers**, per §0 — Chat, Code, Projects, Compare,
Roundtable.

### F — Projects scrolls only after it overflows *(item 6)*
**Root cause, and it is the classic one.** `ProjectWorkspace:783` sets
`flex: 1; overflowY: auto` on the transcript, and its parent at `:762` sets
`flex: 1; minWidth: 0` — **with no `minHeight: 0`**. A flex child's default
`min-height: auto` refuses to shrink below its content, so the column grows past
the viewport instead of the transcript scrolling inside it.

**Fix:** `minHeight: 0` on the parent column. Then check every other scrolling
transcript for the same omission — Compare's panes and the Roundtable both have
the same nesting.

---

## PART TWO — TIERED MEMORY

### 1. What this is actually for

Not "more memory." The goal Ty stated: **a model working a long project should be
able to record what it has worked out and stop paying to rediscover it.**
Revelations, lessons, strategies, and — the expensive one — *what is in a file it
already read.*

That last point is the whole economic case. A project with twelve documents at
359 KB costs a full re-read every time context is rebuilt. If the model can write
"CODEMAP.md lists components and utils; the tables start at line 40; it does not
yet include ApprovalHost or toolLoop" into scope memory, the next turn spends
thirty tokens instead of thirty thousand.

### 2. The three tiers

| Tier | Path | Lives for | Holds |
|:--|:--|:--|:--|
| **Core** | `/memories/core/…` | Forever | What is true across every conversation. Today's per-provider files and `Shared_Memories.md` become this, unchanged. |
| **Scope** | `/memories/scope/<id>/…` | The project or roundtable | Findings, strategies, decisions, and **file digests**. `<id>` is `proj:<projectId>` or `rt:<sessionId>`. |
| **Working** | `/memories/run/<runId>/…` | One run | Scratch. Discarded at run end unless promoted. Where a sub-agent thinks out loud without polluting the project. |

**Reads cascade outward; writes land inward.** A model in a project sees scope
first, then core; the narrower tier wins on conflict, because specific context
should beat general. A write goes to the narrowest tier the model has.

**Core writes need no permission**, per Ty. Memory is already sandboxed under
rule 8b — no spend, no archive, no network, fully visible and erasable — and that
is what earns it a card-free path. Provenance carries `tier` and, when something
graduates, `promotedFrom`, so the Memory pane can show *"written in project
LocAI, promoted to core by Claude."* The audit is the control, not a prompt.

### 3. The spend design — this is the important half

**The central decision: memory bodies are not injected. Only the manifest is.**

Today the whole store rides every turn that opens it — Ty's own Memory pane
reports the cost in tokens, which is the tell. Tiered memory would make that
strictly worse, because there is more of it. So it inverts:

- Every turn carries a **manifest** — one line per entry: name, tier, one-sentence
  summary, size, last written, and a staleness flag. A forty-entry store is ~400
  tokens.
- **Bodies come through the tool**, on demand, by name. The model reads what the
  manifest tells it is relevant.

That single change turns memory from a per-turn tax into a lookup.

**Five further curbs, in order of value:**

1. **File digests with source hashes.** A digest entry records the file id and a
   hash of its content. When the file changes, the manifest marks the digest
   **stale** — so the model re-reads *that one file*, not all twelve. This is the
   mechanism that makes long project work affordable.
2. **`memory search`.** A grep across the tier returning matching lines with their
   entry names. Finding a fact should not require reading the entries that do not
   contain it.
3. **A per-turn memory read budget**, in the rail beside the dollar ceiling. The
   manifest is always free; bodies draw on the budget; exceeding it returns "you
   have read your budget for this turn" rather than silently truncating.
4. **Compaction, explicit.** Scope memory accretes. A `memory compact` command
   merges duplicates and supersedes older entries, run when asked, showing a diff
   before it applies. Never automatic — an automatic rewrite of the model's own
   notes is a rewrite of evidence.
5. **Summaries are written by the writer, not generated.** The one-line summary in
   the manifest is supplied at write time by the model doing the writing. No extra
   model call, ever, to describe memory.

### 4. The tool surface

`memory` gains commands rather than a second tool, so `toolBridge`'s single path,
rule 8b and the provenance stamp all continue to apply unchanged:

| Command | Does |
|:--|:--|
| `manifest` | The index for every tier in view. Free, injected each turn. |
| `view <name>` | One entry's body. Draws on the read budget. |
| `search <query>` | Matching lines with entry names. |
| `write <name> <text> --summary` | Into the narrowest tier by default. |
| `digest <fileId> <text>` | A file digest with its source hash. |
| `promote <name>` | Scope → core, stamped `promotedFrom`. |
| `compact` | Proposes a merge; shows the diff. |

**Path resolution is a function, not a convention.** `resolveScope(surface)` turns
"I am in project X" into a read order and one write target. Every surface asks it;
none constructs a path. Sub-agents get their own `run:` scope from the same
function, which is how the Hub inherits this for free.

### 5. Surfaces, in Ty's order

**Projects first, all five providers**, because `ProjectWorkspace` is one
component — the proof of concept lands everywhere at once, which is the point.
Then **Roundtable**, where the scope is the session and every seat shares it: that
is the first real test of several models reading each other's notes, and it is
the shape the Hub needs.

`toolBridge` already carries a cursor per stream, so concurrent seat writes are
attributed correctly. The v5.3.2.2 per-file provenance and serialised stamps mean
parallel writes no longer overwrite each other — **that fix was a prerequisite for
this and it is already in.**

### 6. The repo, read-only

Ty is right that self-diagnosis needs the model to see the code. Angles, honestly:

**It has to be the server.** The browser cannot read the disk; `server/` already
runs locally and proxies the providers. It gains three endpoints, and the tool
layer gets `repo_list`, `repo_search`, `repo_read`.

**Search before read, always.** A repo is far larger than any context. `repo_search`
(ripgrep-shaped: pattern, path glob, max hits) returns file+line+match.
`repo_read` takes a **line range**, never a whole file by default. The same digest
mechanism applies: a model that has read `api.ts` writes a digest and does not
read it again until its hash changes.

**An allowlist, not a denylist.** Only `src/`, `server/`, `docs/`, `scripts/` and
the root config files. Everything else is invisible — not refused, invisible, so
there is nothing to probe. `.env`, keys, `node_modules`, `.git`, `dist` and the
archive are outside the allowlist by construction rather than by rule.

**Path safety at the server, not the caller.** Resolve, then verify the resolved
path is inside the root. Reject symlinks that escape. This is the one place in
LocAI where a path bug is a file-disclosure bug, so it gets a test.

**Off by default, per space, with a visible indicator.** It is the largest
capability increase this app has ever had and the rail should say so plainly.

**The exclusion list from the Hub design starts now**, not later: `server/` config,
`toolApproval.ts` and anything under a future `hub/` are readable but **never
writable**. A model that can edit its own supervision is a different product.

### 7. Write-back — the last piece

Reading is half. Ty's goal is "hand it the same list and get corrected files
back", which needs writes:

- **Projects gains a builder**, matching Roundtable's. A per-project switch: *this
  chat may write to project files.* Off by default, writes through the approval
  card showing a diff. That is the proof of concept Ty named as missing.
- **Then `apply_patch` is switched on.** It has been registered, gated and wired
  on the request side since v5.3.2 and deliberately not offered, because nothing
  could answer an `apply_patch_call`. The project file store is its working
  directory; the approval card shows the V4A diff; `apply_patch_call_output`
  answers `completed` or `failed` with a reason the model recovers from.

**Computer and browser use** do facilitate this, and they are the fallback rather
than the path: they let a model drive the UI when there is no API for something.
For editing files, a structured diff through an approval card is better than a
model clicking — it is reviewable, revertible and cheap.

### 8. Sequencing

| Gate | Work | Why here |
|:--|:--|:--|
| **1** | Part One, A–F | Small; Projects must be sound underneath. |
| **2** | The store: tiers, `resolveScope`, manifest, migration | No UI. Core files become `core/` in place. |
| **3** | The tool: manifest / view / search / write / digest / promote | Contract before surface. |
| **4** | Projects × 5, then Roundtable | One component, five spaces. |
| **5** | Read budget + Memory pane per tier + compaction | Make the spend visible before it grows. |
| **6** | Repo read: server endpoints, allowlist, path tests, tools | Off by default. |
| **7** | Projects builder + `apply_patch` execution | Write-back. |
| **8** | Docs, walk the grid, package | |

**Gates 2–5 are one shippable release.** 6 and 7 are a second, because repo access
and file writes are a different risk class and should not arrive in the same build
as a storage migration.

### 9. What I would want decided before Gate 2

Three things, each cheap now and expensive later:

- **Does scope memory survive deleting a project?** I would keep it, orphaned and
  visible in the Memory pane, because the notes usually outlive the chat.
- **Do Compare's panes get scope memory?** I would say no — Compare exists to show
  five models answering the *same* prompt with the *same* context, and per-pane
  memory breaks that. Core only, as today.
- **Does the manifest cross tiers in the roundtable?** Five seats sharing one scope
  means one seat can read another's notes. That is the point, and it is also how a
  wrong conclusion propagates. I would show the writer's name on every manifest
  line so a seat can weigh whose note it is reading.

---

## 10. Still owed, unchanged

1. `App.tsx` seam (`utils/senders.ts`, `utils/runAppTool.ts`) — overdue.
2. Bundle chunking past Releases.
3. Lint: 174 findings, counted and unfixed.
