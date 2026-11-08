# v6.8.6.5 gate reports

Short reports per gate. `RESUME.md` links here (house rule 12).

## Gate 1 — baseline, ledger, cleanup

- **1a** [FINDINGS_LEDGER.md](FINDINGS_LEDGER.md): every card and R64 item checked against `becc331`.
- **1b** Background presence removed in one commit (`102f013`): switch, reminders, `/tai/background/*`, the background layer, the `always-on` acceptance check, the warm-brain helper. `AmbientListeningSetting` kept. One read-only route `GET /tai/retired/background-presence` drives a one-time notice; no trigger is created. Tests `tai-always-on-panel`, `tai-ambient`, `tai-rail-rehome` rewritten; claim `v685.always_on_background` retired (`RETIRED_CLAIMS`, Ty's 2026-11-07 authorization).
- **1c** `knowing-a` probe stage: `background-presence-retired` (live), `knowing-fixtures`, `knowing-responsiveness`.

## Gate 2 — one identity for every source

[SOURCE_IDENTITY.md](SOURCE_IDENTITY.md). Shared types and resumable migrations in `src/utils/knowing/`. Restore integrity B01–B04 fixed first (inspect before write, content-digest duplicates, strict counted writes, named unreadable entries, set-level completeness; exports carry `setId`). Fixtures: `v6865-source-identity.ts` (9), `v6865-restore-integrity.ts` (4).

## Gate 3 — memory, search and documents tell the truth

| Finding | Fix | Fixture |
|---|---|---|
| M01 | Compaction card binds the sha256 of the body it showed; stale or unbound compactions refused; the replaced body kept under `mem-prior:` (deleted with the entry, exported with app state) | `v6865-memory-integrity` m01 |
| M02 | `str_replace`/`insert`: per-path lock in this tab + compare-and-swap (`idbAtomicUpdate`) across tabs; a conflict is an explicit error | m02 |
| M03 | Body writes use `idbPutStrict`; "NOT saved" on failure, content unchanged; owner UI paths return the problem | m03 |
| M04 | Promotion applies model authority to the destination (accepted → proposal) | m04 |
| M05/M06 | `view` and `search` carry the manifest's freshness verdict; resolver reports `partial` (checked + uncheckable) and `unknown`, never "current" for partial | m05_m06 |
| M07 | Turn evidence attaches to the redirected destination | m07 |
| M08 | Promotion lineage normalizes legacy `sourceName`/`sourceHash` into a project-file ref | m08 |
| E01 | `emb:<id>` holds one vector per space (`backend/model/dims`); switching back reuses them; clearing one space keeps the other | `v6865-search-integrity` e01 |
| E02 | Input fingerprint per vector; stale vectors never ranked; Gallery prompt edit drops legacy vectors (date-only edits keep them) | e02 |
| E03 | Shared in-flight indexing per space/record/input; cancellation stops new batches and the query embedding; ownership checked before ranking | e03 |
| DOC01 | `parsePdf` owns and always destroys its loading task; page limit; cancellation | `v6865-document-integrity` doc01 |
| DOC02 (DOCX path) | DOCX expands only its three text parts, within actual-byte budgets; a limit is an error. ZIP import stays excluded (not enabled) | docx |
| DOC04 | Preview: a historical revision shows its own text with a label; Original says it never follows revisions | `v6865-preview-revisions` |
| DOC05/DOC06 | Deep Work index v2: locators from the original line map; one untrimmed canonical hash; v1 indexes fall back to the raw scan | doc05, doc06 |
| Shelf limits | `knowing/extractionLimits.ts`: types, per-file bytes, pages, parse time, cancellation; archives excluded | shelf_extraction |

Acceptance cases covered: parallel edit while indexing, edit after approval, backend switch, failed IndexedDB write, duplicate names and moved files, change near the end of a large file, old citation (`resolveCitation` says unavailable), restart during publication (failed build leaves the previous index untouched).

Not changed here (tracked): J05–J07 pagination, DOC03 ZIP parity (archives excluded), W03, A03.

Existing tests touching memory, embeddings, documents, previews and archives: all pass, except `gallery-radial-preview.tsx`'s frozen-baseline check, which needs git object `94815e9` that this shallow clone lacks (environment, not code).

## Gate 4 — what the model saw, and privacy that follows the data

**4a Coverage truth.**
- **R64-01** The hybrid summary packs whole turns, oldest first, under the summarizer's 20,000-character input bound and claims only those. A turn that wouldn't fit whole isn't claimed; it stays verbatim. The next summary continues from the previous one (labelled earlier notes) plus the next whole turns.
- **R64-02** Apple's catch-up returns what it supplied (`supplied`), what it cut (`partial`) and what it left out (`omitted`). Only supplied turns are marked seen; cut and omitted ones are offered again.
- **R64-03** Native compaction (Swift) carries the previous summary forward (bounded, labelled, not instructions). The old session stays until the successor exists. Compiles on macOS only: the `knowing-a` native build probe checks it.
- **R64-06 (worker)** `fit_messages` in the Qwen worker pins the summary until nothing else is left, refuses rather than slicing mandatory content, and reports `retainedIndexes`. The browser records `receipt.workerHistory`: what the model actually received.
- Fixture: `v6865-coverage-truth.ts`.

**4b "What the model saw."** `src/utils/knowing/modelSaw.ts`, one record per model call, metadata only (full payload is an owner opt-in, off). View: TAI Tuning › Diagnostics › What the model saw. J08's pinned label now follows the packer. Fixture: `v6865-model-saw.ts`.

| Surface | Record |
|---|---|
| TAI · Qwen (local) | **Itemized**: history sent and kept by the worker, summary lineage, memory ids, host read, measured tokens, request digest |
| TAI · Apple (on-device) | **Itemized**: catch-up supplied / partial / omitted, memory ids, host read; turns already inside Apple's own session are named as not re-sent |
| TAI · cloud lanes | **Itemized**: turns sent, dropped for budget, withheld by policy; off-device |
| Chat | **By kind** (broker): context items and message count; request digest |
| Projects | **Itemized**: every source full / partial / listed with hash, conversation range, LocAI Source |
| Hub steps, Roundtable seats | **By kind** (broker record, not itemized) — Ty decides at Checkpoint A |
| Legacy Compare | **Not supported** |

**4c Privacy follows the data** (replaces the v6.8.6.4 whole-conversation Mail block). `src/utils/tai/sourcePolicy.ts`:
- Mail and Reminders replies carry `restrictedSources`. A local answer made with a restricted turn in context inherits it (computed in the reducer and again at packing time). Summaries of restricted turns are never sent off the Mac.
- Every cloud lane (Private Cloud Compute included) packs `cloudSafeHistory`: restricted turns are withheld and the owner hears one line ("Mail stays on this Mac, so the cloud answer did not see it.").
- Each private source needs its own off-device permission. None is granted in this build, and there's no switch for it yet.
- TAI memory is learned only from the owner's own explicit statements, so recall carries no source content.
- Fixtures: `v6865-privacy-follows-data.ts`. `v6864-mail-containment.ts` was rewritten (privacy invariant kept: the sentinel never reaches the transport).

**4d Clear epoch (R64-05).** The telemetry client advances an epoch on clear, and a batch that fails across a clear is never re-queued. The launcher's store records `clearedAt` per table and refuses records made before it. "What the model saw" records follow the same rule.

## Gate 5 — live conversation beats background work

- **Priority layer** `src/utils/knowing/workPriority.ts`: one queue per shared worker (no app-wide queue; unrelated providers never wait for each other). Interactive work is granted first. Background still gets a turn after 4 interactive grants in a row or 4 s of waiting. A queued job leaves the queue when cancelled, and a running job receives the signal. Wait and cancel times are measured.
  - In-tab local embedder: a search query goes ahead of indexing batches. Cloud embeddings aren't queued.
  - Apple's model: an owner-facing reply goes ahead of background summaries.
- **Recall (launcher)** `scripts/tai-store/memory.mjs`:
  - waits at most 600 ms for its query embedding, then answers by keyword with `fallback: 'query-embedding-slow'` (passed to the route receipt);
  - identical concurrent queries share one embedding;
  - indexing yields between batches while a query waits (at most 2 s, so it still finishes);
  - counters in `/tai/memory/status` → `priority`.
- **Verified-action lookups** run in parallel (at most 4, order kept). The turn's abort signal reaches the memory and activity transports.
- **Background summaries** are cancelled on `close()` and never published into a new session or after Apple became unavailable.
- **No automatic paid fallback** for local contention. Paid budgets unchanged.
- **Measure, don't promise:** probe `knowing-responsiveness` (stage `knowing-a`). It measures recall p50/p95, Qwen first text p50/p95 and Qwen cancel latency, idle and while synthetic sentences are embedded continuously on LocAI Senses, plus the layer's counters. "Before" = LocAI started with `LOCAI_PRIORITY_OFF=1`; "after" = normal start. First audio and navigation responsiveness aren't measurable from the probe; Ty judges those by hand at the checkpoint.
- Fixture: `v6865-live-beats-background.ts` (deterministic ordering, bounded wait, dedupe, parallel lookups, summary never published after close).

## Owner Checkpoint A — results and decisions (2026-11-08)

**Receipts** (stage `knowing-a`, commit `3efa1d0`, both VALID, 8 pass · 0 fail · 0 not run, macOS 26.5.2, Apple M2 Pro):
- Priority layer **on** (normal start): posted on [tylerboor-gif/LocAI-Studio#101](https://github.com/tylerboor-gif/LocAI-Studio/issues/101), code `MEASURED_PRIORITY_ON`.
- Priority layer **off** (`LOCAI_PRIORITY_OFF=1`): run with `--no-post`; Ty attached the receipt to the session (payload `25cef516…`). Not committed (house rule 8).

Ty called the priority-off run "after" because it ran second. By the plan's terms it is **before** (layer off), and the posted run is **after** (layer on). The table names them by mode.

| Recall measurement (TAI memory, ms) | Layer off | Layer on |
|---|---|---|
| Idle p50 / p95 | 25 / 302 | 25 / 267 |
| Under indexing load p50 / p95 | 15 / 218 | 16 / 205 |
| Query wait p95 | 297 | 262 |
| Keyword fallbacks · index yields | 0 · 0 | 0 · 0 |
| Qwen samples (first text, cancel) | 0 | 0 |

What these numbers can and can't say:
- The load was light: 9 embedding calls, no index yields and no keyword fallbacks in either run, so recall never waited on indexing. Load p95 is *lower* than idle p95 in both runs. The p95s are most likely the first call warming the embedder.
- So the difference between the runs (p95 about 35 ms lower with the layer on) is inside what one light run can show. It doesn't show a regression, and it doesn't prove an improvement.
- Qwen first text and cancel weren't measured (`qwenSamples: 0`; the Qwen worker wasn't running). First audio and navigation were judged by hand.
- **Regression budget:** Ty's to set. A suggestion only: recall p95 under load ≤ 300 ms and no keyword fallbacks at this load. A heavier probe load is a follow-up if Ty wants a real contention number.

**Owner decisions:**
- Visual smoke **PASS** for "What the model saw" in TAI Tuning › Diagnostics. The full-payload switch is a retention setting, not a recording switch.
- **Hub and Roundtable stay "by kind"** (honest label) for v6.8.6.5. Their Files UI is not redesigned.
- **No merge at Checkpoint A**; continue through Gates 6 and 7 and stop at Owner Checkpoint B.
- Astra's full audit register supplied: [LocAI_Audit_Register_2026-11-02.html](LocAI_Audit_Register_2026-11-02.html). It holds the 86 v6.8.6.2–.3 entries the extract came from. It has **no R64 cards**, so the roadmap document is still missing (question kept open).

## Checkpoint A follow-up — model context linked to receipts and the Ledger

Ty's integration observation: Chats, Projects and Roundtable already show inline usage receipts, but the "what the model saw" record was stored apart, with no request-trace link or path to its receipt.

- **Shared reference, not a copy.** A broker record now carries `trace`: the trace row id, action id, parent, kind, attempt and the economic request id the receipt and Ledger row already use (`knowing/modelSaw.ts` `SawTraceRef`). No usage or billing data is stored on the record.
- **Receipts keep their identities.** An aggregated receipt (several requests behind one answer) keeps `economicRequestIds` (`billingReceipt.combineBillingReceipts`). Identity only; the billing figures are identical with or without it (fixture).
- **Chat, Projects, Roundtable:** under each turn's usage receipt, a line in the same subtext style: "Context · N supplied · N left out · left this Mac · by kind". Its disclosure lists the record and has a link that opens the usage receipt beside it.
- **Three facts kept apart, each from its own record:** request sent (this record), provider outcome (the trace row's status), and billing (the trace's usage confidence: settled, not settled, or never $0). Provider success is never shown as settled billing.
- **Hub global Ledger:** rows with a linked record are marked "Model context · itemized / by kind". The record detail shows "What the model saw", or says plainly that none is linked (media, embeddings, calls before this build, cleared or aged out).
- **TAI Diagnostics › What the model saw:** each broker record names its request and opens its usage receipt and trace. TAI's own transports (Qwen, Apple, Shortcuts lanes) have no broker receipt; they're linked by turn id.
- No new raw-text panels; the Files UI is unchanged.
- Fixture: `v6865-model-context-link.tsx` (4).

## Gate 6 — a small, useful Shelf

Built only on the Gate 2–5 plumbing. No second memory store: the file on disk is the source, and the window keeps a derived, replaceable index.

**Launcher** (`scripts/tai-store/shelf.mjs`, routes `/tai/shelf/*` behind the ingress boundary). This is the only code that touches the chosen folders.
- **Consent per folder**, saved with policy revision `shelf@1` and bound to the digest of the exact preview Ty saw. If the folder changed since, he previews again.
- **Preview first:** counts, types, sizes and reasons, before anything is opened.
- **Excluded by default:** credentials (by name), hidden folders and app data, version control, build, dependency and cache folders, app and library packages, model files, links, iCloud placeholders. Archives and unsupported types are listed as such. Every exclusion is listed with its reason.
- **Refused locations:** the home folder itself, system folders, `~/Library`, volume roots and the Users folder, and network volumes where `statfs` identifies them.
- **Containment at use time:** every read re-walks the path from the folder's real root, refuses any link on the way, opens with `O_NOFOLLOW`, re-checks the rules, consent and folder identity, and checks that what was opened is still the file at a real path inside the folder.
- **No network.** Nothing follows a link inside a document.
- **Limits:** 5 folders, 2,000 files, 25 MB per file, 500 MB total, plus the Gate 3 page, parse-time and chunk limits.

**Window** (`src/utils/knowing/shelf.ts`):
- Local extraction through `extractBounded`, then line-range chunks.
- **Search by words** (BM25). No embeddings in this build: the in-tab embedder downloads weights on first use, and the Shelf may not fetch.
- Every Shelf source is `shelf-file`: local-only, needs its own consent, untrusted text.
- **Atomic per-file publish:** text and chunks first, then the record, then the old revision is purged. A restart mid-index resumes from a job record.
- **Moves:** the same file (device and inode, size and time unchanged, one-to-one) keeps its identity. Anything less certain is a remove plus an add.
- **Revoke and delete** take a source out of retrieval first, then clean up.
- **Right before a model sees them,** passages are re-read and must be the exact bytes indexed. Changed, missing, linked, paused, revoked or offline sources are dropped and named.
- **Citations** open the exact revision's lines or say "unavailable". They never redirect.
- The index isn't in backups (it's rebuilt from the files). Facts never become memories.

**TAI** (`senses/shelfReader.ts`, inside `withReaders` for every local brain chain): "Check my Shelf: …"
- The host searches and checks first.
- A local brain answers from the passages. They are given as labelled data with the owner's message (new `hostData` channel), never in the system prompt. The instruction tells the brain to cite and never follow document text.
- Model tools are off for the turn, and there's no automatic cloud escalation.
- LocAI appends the sources (file, lines) and keeps the citations for the Shelf screen.
- The turn carries the `shelf` restriction, so later cloud requests never see it.
- With MacGPT selected, or an explicit cloud lane, LocAI answers itself and nothing is sent.
- "What the model saw" itemizes each passage (revision and line span).

**Screen:** What TAI can do › Shelf. Built from the shared blocks: add a folder (path, Preview, reasons, "Add to Shelf and index"); per folder, state, documents indexed, couldn't read, last scan and consent, with Check for changes, Pause or Resume, and Remove; citations from recent answers.

**Fixtures** (`v6865-shelf.ts` 13, `v6865-shelf-panel.tsx` 1) cover each "done when" case:

| Case | Outcome |
|---|---|
| Move, edit or delete during indexing | Each file is read at use time. Deleted files aren't added; edits index what's on disk |
| Move, edit, delete or revoke during an answer | Passages fail their send-time check and are named; the model isn't asked |
| Revoke during indexing | Stops; nothing published after revoke |
| File replaced by a link | Read refused (`symlink`); the source is removed; the target is never read |
| Duplicate filenames | Separate sources by path |
| Failed parser | Named; listed under "Couldn't read"; never retrieved |
| Missing drive | `offline`: index stops and isn't deleted; passages dropped |
| Restart mid-index | Only whole files published; the job resumes and clears |
| Source changes between retrieval and sending | Dropped as `changed`; re-indexed in the background |
| Stale citation | "Unavailable", never redirected |
| Local-only source with a cloud model selected | LocAI's sentence; no model asked |

Also covered: confident move vs remove plus add; pause; preview-bound consent; refused locations; launcher and window agree on file types; injected document text stays in the data channel.

Bug found and fixed while writing the fixtures: a request to index while a background re-index ran used to join the running job and miss a newer change. It now gets one fresh run afterwards.

## Gate 7 — close

- `BUILD_STATE.md` and `RESUME.md` made true; gate detail lives here (house rule 12).
- `knowing-b` probe stage: `knowing-a`'s probes plus `shelf-launcher` (folder counts by state; fails if the home folder is accepted). `knowing-fixtures` now runs 14 files.
- The milestone grid hasn't been run. Ty triggers it once on the final candidate SHA.
- **Quick lane on the candidate** (`npm run test:quick` vs `origin/main`, 99 changed files):
  - Escalated: E1 (`suites.ts`); E2 (`ModelSawPanel.tsx`, `TaiCapabilitiesWorkspace.tsx`, `toolBridge.ts` and others); E3 (`inferenceBroker.ts`, `billingReceipt.ts`, `requestTrace.ts`, `tai-store/telemetry.mjs`, `activity/client.ts`); E4 (758 s selected, 216 protected tests ran, 115 deferred); deleted code (Gate 1b).
  - Failures, all environmental: `gallery-radial-preview.tsx` (shallow clone lacks `94815e9`); `tai-senses.ts` and `v686-mic.ts` (Swift NOT RUN, no `swiftc`).
- **The 55 deferred files that directly import a changed file** were then run one by one: 52 pass, and 3 are Swift simulations that report NOT RUN (`tai-ambient.ts`, `v686-iphone-senses.ts`, `v686-shortcuts.ts`).
- **Other checks:** `npm run typecheck`, `npm run build`, preflight (metadata PASS), design lint PASS, `check:artifacts` OK, `probe:test` 27/27, `check-current-authority.py` AUTHORITY_PASS.

## Close — keep TAI ready, version, notice

Owner answers and what was added: [CLOSE_NOTES.md](CLOSE_NOTES.md).

- **Keep TAI ready while LocAI is open** (TAI Voice, on by default). `keepReady.ts` only schedules (3 s after open, 1 s after a mode or voice change, a one-minute watch that prepares only when a part is no longer ready, backing off to 5 minutes while something stays unavailable). The work is `taiReadiness.checkTaiReadiness({ prepare })`: Pocket with the selected voice, `appleModel prewarm`, Qwen launch, native helpers, staggered 1.5 s. Gated to local options, off during a live session. Pocket's idle unload pauses through `keepWarm` (`/tai/pocket/settings`, also on every spoken sentence). Off is unchanged.
- **Check Readiness** now reports Kyutai Pocket voices truthfully (it said "an Apple voice is selected"). Manual checks only read Pocket's state.
- **Probe** `knowing-ready` in stage `knowing-b`; PROBE_KIT.md says how to run it (start LocAI fresh and open it first).
- **Background presence notice** says "What TAI can do › Automations" and shows once in every browser (launcher saved state read only, plus the browser hint).
- **Version** 6.8.6.5 (`package.json`, `package-lock.json`, `src/types.ts`) and the release notes page.
- Fixtures: `v6865-keep-ready.ts` (scheduler, prepare pass, Pocket idle pause), the rewritten notice test in `tai-always-on-panel.tsx`, and a `knowing-b` case in `probe.test.mjs`.
