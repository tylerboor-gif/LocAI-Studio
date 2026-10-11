## v6.2.1 update — 9 September 2026

v6.2.1 adds the optional local Ollama Scribe worker, with isolated execution, bounded input/output, no tools/writes/cloud fallback and mandatory result review. Single-worker free planning is reachable from the UI. Further resource scheduling and live performance tuning remain follow-up work; see [handoff](V6_2_1_HANDOFF.md).

---

# LocAI Studio — The Hub, phased
**Assumes:** v5.4.0 smoke green. **Constraint:** builds are expensive, so every
phase has to ship something usable even if the next one never happens.

---

## The strategy in one line

**Prove each new capability on a surface that already exists, then build the Hub
last — when it is mostly assembling parts that already work.**

Building the Hub space first would mean debugging a new UI and a new capability
at the same time, with no way to tell which one is broken. That is the expensive
version. Repo reading gets proven in Projects. Parallel agents get proven in the
Roundtable. By the time the Hub exists, it is a new arrangement of things you
have already tested — which is the cheap build, and the one most likely to work
first time.

---

## What is already built

Worth listing, because it changes how much is left. None of this needs
rebuilding for the Hub:

| Piece | Does |
|:--|:--|
| `toolApproval.ts` + `ApprovalHost` | The approval card, scoped to whoever asked. Works on any surface. |
| `toolBridge.ts` | One path from "a model asked" to "the app did it" — sandbox rule, card, work log, provenance. |
| `toolLoop.ts` | The continuation machinery for xAI and GPT. |
| `workLog` cursors | Several streams logging at once without racing. |
| `attention.ts` | Already has `blocked` and `ceiling` as reasons. |
| Tiered memory | `resolveScope` already accepts a `run:` tier for sub-agents. |
| Per-file provenance | Parallel writes stopped overwriting each other in v5.3.2.2. |
| `chargeTurn` | The dollar ceiling, enforced on every hop. |
| Roundtable | Multi-seat, per-seat tools, a builder role, five stances, spend cap. |
| `BUILDER_TOOLS` | `list_files` / `read_file` / `write_file`, one seat only. |
| `apply_patch` | Registered, gated, wired on the request side — switched off. |

**What is genuinely missing:** parallel execution, a job model, repo access,
write-back, and the Hub's own screens.

---

## Phase 1 — LocAI can read its own code *(v5.5.0)*

No Hub UI at all. Everything here lands in **Projects**, where you can test it
today.

**1. The `App.tsx` seam.** Overdue, and now blocking. `senders.ts` and
`runAppTool.ts` come out of a 4,700-line file. The orchestrator in Phase 2 cannot
live at line 4,800 of the same file.

**2. Repo read.** `server/` gains three endpoints; the tool layer gets
`repo_list`, `repo_search`, `repo_read`.
- **Search before read, always.** A repo is bigger than any context window.
  `repo_search` returns file, line and match; `repo_read` takes a line range.
- **Allowlist, not blocklist**: `src/`, `server/`, `docs/`, `scripts/`, root
  configs. Everything else is invisible rather than refused, so there is nothing
  to go looking for.
- **Path checks at the server**, with a test. This is the one place in the app
  where a path bug leaks files.
- **Off by default, per space**, with the rail saying plainly what it does.
- The digest mechanism from v5.4.0 applies unchanged: read a file once, write a
  digest, do not read it again until its hash changes.

**3. Write-back.** Projects gains a builder switch — *this chat may write to
project files* — off by default, every write showing a diff on the approval card.
Then `apply_patch` is switched on, with the project file store as its working
directory.

**4. `memory compact`.** Lessons and notes accrete; a scope with sixty entries is
a manifest nobody reads. `compact` proposes a merge and shows the diff. Cheap to
build now that the manifest exists, and it needs to exist before the Hub starts
writing lessons automatically.

**What you can do at the end of Phase 1:** open a project, point a model at the
codebase, and have it read, reason and hand you diffs you approve. That is
self-healing without a Hub — one model instead of a crew.

---

## Phase 2 — More than one agent at a time *(v5.6.0)*

Still no new space. This lands in the **Roundtable**, which already has seats,
per-seat tools, stances and a builder.

**1. A parallel mode.** Today seats speak in turn. Add a mode where they run at
once. Everything needed is in place: per-stream work-log cursors, scoped approval
hosts, per-file memory provenance. This is the highest-risk piece in the whole
plan and it lands on a surface you already know how to test.

**2. The job model.** A `Job` is a brief, a plan, a crew, a ceiling, a status and
a ledger. Headless — no screens yet. Roundtable sessions become the first jobs.

**3. The orchestrator.** One module: decompose a brief into steps, assign steps to
seats, run what can run in parallel, hold what is blocked, stop at the ceiling.
Uses `toolLoop`, `ApprovalHost` and `runClientTool` as they are.

**4. Run-tier memory.** Each seat gets `run:<jobId>:<seat>` scratch, from
`resolveScope`, which already accepts it.

**What you can do at the end of Phase 2:** give a Roundtable a brief and watch
three models work it at the same time, with one builder writing and everything
metered.

---

## Phase 3 — The Hub *(v5.7.0)*

Now it is mostly screens over working parts.

**1. The space.** Nav entry, its own tint, its own account tab — same as every
other space, per the sidebar rule.

**2. Three pages**, the ones we mocked:
- **Teams** — the crew builder. Seats, roles, models, tool arrays read from the
  registry, stance presets from the Roundtable, and a cost estimate.
- **Board** — the job in flight. Roster as timeline lanes, cost on the lane that
  earned it, the approval that is blocking, and the per-minute cost of idle seats.
- **Ledger** — the closed job. Spend by seat, what it bought, what was avoidable.

**3. Cumulative spend as the headline** on every page, with the ceiling beside it.

**4. Crews persist** as presets, alongside the Roundtable's stances.

---

## Phase 4 — Self-heal *(v5.8.0)*

The thing this was all for.

**1. Instruments.** The server runs `tsc`, `eslint` and `grep` on request and
returns the output. Agents get the results *and* the source.

**2. Diagnose mode.** A findings model — severity, file, owner, status, proposed
patch — and the board renders it.

**3. Sweep mode.** The surface × provider grid, executable. Change one thing and
the crew proves it landed everywhere that provider is offered. This is the rule
from `START_HERE` §0 turned into a program.

**4. Lessons.** At job close, waste is named and written to memory at the right
tier — with the honest caveat that a lesson is a claim, not a fact, and lives in
the Memory pane where you can delete it.

**Two things that are not optional, from the start:**
- **The verify gate.** No patch applies until `tsc -b` passes on the result.
- **The exclusion list.** `hub/`, `toolApproval.ts` and `server/` config are
  readable and never writable. An agent that can edit its own supervision is a
  different product.

---

## If you only get one build

Do **Phase 1**. It is the only phase whose value does not depend on the ones
after it: a model that can read your codebase and hand you approved diffs is
useful on its own, in Projects, with no Hub at all. It also front-loads the two
riskiest pieces — repo access and file writes — where a single model is easy to
watch.

Phase 2 is the one to protect budget for after that, because parallel execution
is the piece most likely to surprise us, and the Roundtable is the cheapest place
to find out.

---

## Sequencing risk, honestly

- **Phase 1's repo access is the security-shaped work.** It gets a test, not a
  smoke check.
- **Phase 2's parallelism is the correctness-shaped work.** Two agents writing
  memory at once was already a bug once; the fix is in, and this is where it gets
  proven.
- **Phase 3 is layout.** Low risk, and the mockups are done.
- **Phase 4 is judgement.** An agent proposing a wrong fix confidently is the
  failure mode, which is why the verify gate and the plan-approval step matter
  more than anything else in it.
