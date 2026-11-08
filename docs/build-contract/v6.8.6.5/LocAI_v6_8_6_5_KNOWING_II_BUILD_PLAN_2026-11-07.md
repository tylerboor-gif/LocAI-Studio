# LocAI v6.8.6.5 — Knowing II: Integrity and the Shelf

**Builder:** Cloude (Claude Code) · **Owner:** Ty · **Planner:** Claude (claude.ai), from Astra's roadmap · **Written:** 2026-11-07
**Base:** `main` after the v6.8.6.4 merge. Pin the merged SHA in `RESUME.md` before Gate 1. macOS 26 stays the target.
**Reference documents** (in `docs/build-contract/v6.8.6.5/`):
- `AUDIT_FINDINGS_v6_8_6_5.md`: Astra's full finding cards for everything this build touches, including mechanism, candidate fix, reproduction and evidence. **Work from these, not from finding titles.**
- `LocAI_v6_8_6_5_Knowing_II_Integrity_Shelf_and_Roadmap.md`: Astra's roadmap and the R64-01 to R64-07 findings from her v6.8.6.4 review.

**Precedence:** `docs/HOUSE_RULES.md`, then this plan, then the two reference documents. Where this plan simplifies Astra's wording, her acceptance cases still define "done."

## Why this build exists

LocAI's shared memory, search and document plumbing has leaks that every model inherits. Saves can report success when they failed. Search data can go stale. Citations can point at the wrong line. Summaries can claim to cover text they never saw. Content from private sources can ride along into later cloud requests.

Adding a Shelf of personal documents on top of that would multiply those problems. So this build repairs the plumbing for **every** surface first, then adds a small Shelf on top.

When it's done, Ty should be able to:
- trust that a saved memory or document edit is really saved, or be told plainly that it wasn't;
- see, for TAI, Chat and Projects, what a model was actually given and what was left out;
- know that Mail and other private-source content stays under its restrictions, even after being summarized;
- keep talking to TAI smoothly while indexing runs in the background;
- point TAI at a folder of his own documents, preview what will be indexed, ask questions, and open citations that land on the right text.

## How to work

- **Push at every gate.** Commit, push, and update `RESUME.md` at the end of every gate. Don't stop at a gate unless it says OWNER CHECKPOINT, or you need something only Ty can do on the Mac.
- **Follow the builder test budget in `docs/TESTING.md`.** It's in force for this whole build:
  - Run the quick lane while you work.
  - Escalations are noted in `RESUME.md`, not acted on.
  - Ty triggers the single milestone run at the end.
  - Read the verdict, not the logs.
  - Re-run one file per failure.
- **Fixtures, not real data.** Every integrity, privacy and Shelf check uses synthetic fixtures. No real mail, no real documents and no paid provider calls are needed until Owner Checkpoint B.
- **Probe kit stages:** add `knowing-a` (Checkpoint A) and `knowing-b` (Checkpoint B). Each owner checkpoint ends with a valid exact-SHA receipt.
- **If the plan and the code disagree,** take the safer reading, write it under "Questions for Ty" in `RESUME.md`, and keep going.
- **Bonus fixes** are allowed only if they're on a path you're already changing, are small and reversible, and get a focused check. Everything else becomes a tracked follow-up.
- **Plain English for Ty.** Anything he runs or decides gets a copy-paste command and one sentence about what it does.

## Gate 1 — Baseline, findings ledger, and one cleanup

**1a. Findings ledger.** For every card in `AUDIT_FINDINGS_v6_8_6_5.md` and every R64 item, check it against the merged v6.8.6.4 code. Record the result in `docs/build-contract/v6.8.6.5/FINDINGS_LEDGER.md`: one row each, marked **applies**, **partly fixed**, **already fixed** or **not applicable**, with the file and line that shows it.
- v6.8.6.4 already improved TAI05, TAI10, TAI11 and D03/D04, and parts of TAI06–09. Credit what landed; fix only what remains.
- Nothing is marked fixed from its title alone.

**1b. Remove "Background presence."** Its job has been taken over by the v6.8.6.3 trigger system.
- **What it does today:** the launcher's background layer (`scripts/tai-native/background.mjs`) only watches the calendar and queues reminders that appear in Test Lab. Calendar-relative triggers (Gate G, `src/utils/tai/triggers/`) now cover that, and deliver to the remote page, TAI's next conversation and Mac notifications.
- **Its UI overclaims.** The switch says it "keeps TAI's brain warm," and the background layer doesn't do that. That violates house rule 4.
- **Remove:**
  - the Background presence switch and its reminders list in `TaiAlwaysOnPanel.tsx`;
  - the launcher's `/tai/background/*` endpoints and the background layer;
  - the `always-on` acceptance check in `acceptance.ts`;
  - the tests that only exist for it.
- **Keep** `AmbientListeningSetting`. It lives in the same file and is still used by `TaiAppHost.tsx`. Move it to its own file if that's cleaner.
- **Test removals:** tests that cover only Background presence may be retired with the reason "feature removed" (Ty's authorization for those specific tests is recorded here, 2026-11-07). Tests that also cover ambient listening, triggers or the rail get rewritten, not deleted.
- **Migration notice:** if Ty's saved state has Background presence on, show a one-time notice: "Background presence was replaced by calendar triggers. Create one under What TAI can do › Triggers (for example, 10 minutes before each event)." Don't silently create a trigger.
- **One isolated commit.**

**1c. Probe stage `knowing-a` skeleton,** so later gates can add their checks to it.

## Gate 2 — One identity for every source

Define the shared shape that the rest of the build uses. This gate is mostly design plus types, with a careful migration path. It's the hardest thinking in the build, so take your time here.

**Every source gets:**
- a stable ID;
- an exact content revision (a digest);
- where it came from, including parent revisions for derived content;
- an opaque location reference;
- extractor and chunker versions;
- its current permission state and the policy revision behind it;
- a lifecycle state.

**Every chunk and every search vector names** its source revision, its exact range, and the embedding backend, model and dimensions that produced it.

Rules:
- **Inventory first.** List what exists today: app memory, TAI memory, browser IndexedDB stores, embeddings, document extraction, provider packing and source permissions. Define shared types at those boundaries. Don't merge all the storage into one store in this build.
- **Old records are honestly "legacy, unverified."** Never invent provenance for them.
- **Same bytes, different permissions, stay separate sources.** Identical content doesn't merge two differently governed sources.
- **Backups before migrations.** If any stored data changes shape, B01–B04 (restore integrity) must be fixed first, so a restore reports exactly what was written and what failed. Migration has to be resumable and has to keep a recoverable copy of the old store. No automatic whole-library reindex.

**Done when:** synthetic fixtures cover a repeated migration, an interrupted migration, duplicate content under different permissions, an unavailable old source, and a policy change. Each has an explicit, tested outcome.

## Gate 3 — Memory, search and documents tell the truth

Fix M01–M03, E01–E03 and DOC04–DOC06 wherever the Gate 1 ledger says they still apply. Also fix M04–M08 where these paths reuse them. Use Astra's cards for mechanism and reproduction.

- **Approvals are tied to the exact content approved.** A stale approval is refused (M01).
- **Edits can't silently overwrite each other.** Use compare-and-swap or transactions, and surface conflicts (M02).
- **A failed save never reports success,** including when an in-memory fallback kicks in (M03).
- **Search data is separated** by backend, model, dimensions, source revision and extractor version. Incompatible or stale vectors are never ranked together. Switching search engines doesn't throw away reusable work (E01–E02).
- **Duplicate indexing work is merged.** Cancelled or stale jobs can't publish over newer ones. A new index is built fully before it replaces the old one (E03).
- **Previews, extracted text, revision hashes and line locations all describe the same revision.** Citations resolve to the text actually supplied (DOC04–06).
- **File types the Shelf will read** (text, Markdown, PDF and DOCX through existing extraction) get size, count, parse-time and cancellation limits. Archives stay **excluded** in this build, so DOC02/DOC03 are recorded as not-enabled rather than fixed. If the existing PDF viewer is reused, fix DOC01's cleanup.

**Done when** Astra's acceptance cases pass on fixtures. They cover:
- a parallel edit while indexing;
- an edit after approval;
- a backend switch;
- a failed IndexedDB write;
- duplicate names and moved files;
- a change near the end of a large file;
- an old citation;
- a restart during publication.

## Gate 4 — What the model saw, and privacy that follows the data

**4a. Coverage tells the truth.** Fix R64-01 through R64-03, plus the worker-side packing part of R64-06:
- **Hybrid summary:** it only claims the spans it actually received (R64-01).
- **Apple catch-up:** only the spans it supplied are marked seen (R64-02).
- **Repeated native compaction:** it merges the previous summary instead of dropping it (R64-03).
- **Qwen worker:** its final token-budget trim can't silently drop the summary, and the record reflects what the worker actually sent (R64-06).

**4b. A "what the model saw" record.** Capture it at the final packing step, once per model call. It records:
- the model and provider actually used;
- the source revisions and spans supplied;
- the parents and covered spans of any summaries;
- what was omitted or trimmed, and why;
- whether budgets were measured or estimated;
- the destination policy decision;
- a digest of the final request.

Rules for the record:
- **Metadata only by default.** Storing full payloads is a separate local choice.
- **Unknown stays unknown.** Never guess coverage.
- **"Supplied" means supplied,** not "relied on." A citation points at supplied text. Whether the text actually supports the claim is a separate question.
- **Coverage is phased.** TAI (local and cloud paths), Chat and Projects are required in this build. Hub steps and Roundtable seats get records if time allows; otherwise they show an honest "not supported yet" label in a coverage matrix in `RESUME.md`. Ty decides at Checkpoint A. Legacy Compare is labeled unsupported.

**4c. Privacy follows the data (R64-04, PLAN01).**
- Mail, Reminders and future Contacts and Shelf content carry their source restrictions into answers, summaries and recall, and through to final provider packing.
- **Summaries inherit their parents' restrictions.** Paraphrasing never upgrades permission.
- **Private Cloud Compute counts as off-device** for this policy.
- **New source data needs its own permission.** General cloud permission doesn't silently cover newly connected Mail data.
- **Source text stays untrusted.** It never enters instruction or authority channels.
- This replaces the v6.8.6.4 Mail containment with the real fix. Keep the containment until this passes.

**4d. Clearing telemetry can't be undone by a late batch (R64-05).** Carry a clear "epoch" through pending and in-flight writes, so an old batch can't restore cleared data. Apply the same rule to the other retained derivatives.

**Done when** fixtures cover:
- overflow at both the browser and worker steps;
- mixed-model histories;
- repeated compaction;
- interrupted speech versus text shown remotely;
- retries;
- revoked data;
- a Mail sentinel sentence across a cloud follow-up, including after summarization;
- clear-all with writes in flight.

No paid calls.

## Gate 5 — Live conversation beats background work

Add a small priority layer around the workers that interactive and background work actually share. Don't serialize unrelated providers, and don't put the UI behind one app-wide queue.

- **Owner-facing answers come before indexing and summarizing.** Background work gets a fairness budget so it still finishes.
- **Cancellation reaches the real worker** where possible. Stale results are discarded even when the work can't be interrupted. Atomic commits are never cut off halfway.
- **Recall waits a bounded time for the query embedding,** then falls back to keyword results and says so (R64-06, TAI10 residual). Embedding calls are deduplicated, and verified-action lookups run in bounded parallel, not one at a time.
- **Background summaries stop publishing** after the session is replaced or deleted, or permission is revoked.
- **No automatic paid fallback** for local contention. Paid-provider budgets are unchanged.

**Measure, don't promise.** Run the same workload on Ty's Mini before and after: chat plus TAI voice plus Hub navigation during a large index job. Report p50/p95 first text, first audio, navigation responsiveness, queue wait and cancel latency. These go into the `knowing-a` probe. Ty sets the regression budget from real numbers.

### OWNER CHECKPOINT A

Ty runs `knowing-a` and reviews, using synthetic data only:
- the "what the model saw" view for TAI, Chat and Projects;
- migration and conflict behavior;
- the before-and-after responsiveness numbers.

He also decides the Hub and Roundtable coverage question from Gate 4b.

**Exit ramp:** if the integrity work is solid but the Shelf looks like it'll need more time, Ty may choose to merge here and run Gate 6 as the next build. Ask him at this checkpoint; don't decide it yourself.

## Gate 6 — A small, useful Shelf

Built only on the Gate 2–5 plumbing. The Shelf is a screen and a set of permissions over the repaired document and search pipeline. **Don't create a second memory store.** Source truth is stored once, and search indexes are derived and replaceable.

**Scope:**
- **Folders:** one or a few that Ty selects.
- **File types:** plain text and Markdown, plus PDF and DOCX through existing extraction.
- **Excluded for now:** archives, OCR, full-home indexing, network volumes and automatic cloud downloads. Unsupported files are shown honestly, not skipped silently.

**Preview first.** Before any extraction or indexing, show included and excluded counts, file types, sizes and reasons.
- **Excluded by default:** credential files, hidden app stores, version-control data, build, dependency and cache folders, model files and symlinks.
- **Containment is checked at use time.** Every read is checked against the real path, not just at preview time.
- A denylist can't catch every secret, so Ty's choice of folder and fail-closed handling are the real protection. Say so in the UI.

**Limits and locality:**
- Bound file count, bytes, pages and chunks.
- Extraction and embeddings run locally.
- **Nothing fetches the network** from document links.
- Consent is saved per folder, together with the policy revision.

**Controls:**
- **What Ty sees and can do:** indexing state, last scan, exclusions, failures, Pause and Revoke.
- **Build them from the v6.8.6.4 blocks** (`docs/DESIGN_RULES.md`).

**Changes, moves and deletions:**
- **Revoke or delete** removes a source from retrieval immediately, before physical cleanup.
- **Missed file events are caught later.** File-system events can arrive late or not at all, so results are re-checked before they're sent to a model, the Shelf reconciles at startup, and stale or offline sources say so.
- **Moves:** a confidently recognized move keeps the source's identity. An ambiguous one becomes a remove plus an add, never a guessed merge.
- **Purged sources:** an old citation to a purged revision says "unavailable." It never redirects to new text.
- **Facts stay sources:** facts found in Shelf documents don't automatically become memories. Promoting one needs review.

**Done when** fixtures cover:
- a move, edit, delete or revoke during indexing and during an answer;
- a file replaced by a symlink;
- duplicate filenames;
- a failed parser;
- a missing drive;
- a restart mid-index;
- a source that changes between retrieval and sending;
- a stale citation;
- a local-only source while a cloud model is selected.

## Gate 7 — Close

- Make `BUILD_STATE.md` and `RESUME.md` true, with the source SHA, the findings ledger, the coverage matrix, migration and rollback instructions, and the exceptions.
- **Ty triggers the one milestone run** on the final candidate SHA. Read the verdict and the names of any failing files only. Re-run one file per failure, then fix it or mark it Hold.
- Prepare the `knowing-b` probe stage.
- Move finished gate reports out of `RESUME.md` into this build's folder (house rule 12).

### OWNER CHECKPOINT B

Ty runs `knowing-b`, then uses the Shelf for real:
1. Preview and index a small chosen folder.
2. Ask real questions and open the citations.
3. Change a document and ask again.
4. Remove the source.

He also confirms that the "what the model saw" view is understandable, and that TAI stays responsive throughout. Then the merge decision.

## Out of scope, on purpose

- **Next build (v6.8.6.6):**
  - Contacts, trips, model-proposed creates, and Shortcuts as a first-class tool;
  - local-only Mail summaries;
  - per-account Mail identity (R64-07);
  - retiring the Qwen3-TTS code, and Laya source removal.
- **Still tracked, not fixed here:** the separate financial reliability work (H03, H07–09 and R01), and A03 durable action receipts (required before .6 adds new consequential actions).
- **Later:** macOS 27, Hands and the desk view.
- **Never in this build:**
  - new financial authority, computer use, automatic account connections or model installs;
  - deleting or replacing the Qwen reasoning and vision model.

## Contradiction check (planner, before handoff)

- **"Repair for every surface" vs. "phased record coverage."** The repairs (Gates 2, 3 and 5, and 4a, 4c and 4d) apply everywhere. Only the "what the model saw" *record* is phased, and unsupported surfaces are labeled honestly, never implied.
- **Removing Background presence vs. house rule 7 and protected tests.** Ty authorized retiring only the tests that exist solely for Background presence (Gate 1b). Shared tests are rewritten. No trigger or Governor protection is deleted.
- **Migrations vs. backups.** No stored shape changes until restore integrity (B01–B04) is fixed, and every migration keeps a recoverable prior store.
- **The v6.8.6.4 Mail containment vs. the Gate 4c fix.** The containment stays until 4c passes its sentinel fixtures, then the real policy replaces it.
- **Test budget vs. "milestone after any escalation."** `docs/TESTING.md` (updated at v6.8.6.4 close) batches all escalations into the one end-of-build run that Ty triggers.
- **The single-build plan vs. the exit ramp.** Merging at Checkpoint A is Ty's option, not a default. Both paths keep `main` healthy.
