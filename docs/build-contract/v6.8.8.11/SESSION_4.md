# v6.8.8.11 Session 4 — Single-Test Runner Fix, Tip-and-Label Memory Substrate (SQLite FTS5 + `#labels` + 1-Hop Links), Always-On Briefing Card & `recall_past` Tool

## START & GUARDRAILS
- **Start from:** Branch `claude/beautiful-dijkstra-5j1qyg` at tip `acfb2cf19` (Session 3 green CI run `51096485471` on `d29b7bee` in 6 min 35 s). Verify `git rev-parse --short=8 HEAD` is `acfb2cf1` (or newer on this branch) and the tree is clean before editing.
- **Read first:** `docs/HOUSE_RULES.md`, `docs/TESTING.md`, `docs/LocAI_CODEMAP.md`, `docs/build-contract/v6.8.8.11/PLAN.md`, `docs/build-contract/v6.8.8.11/GATE_S3.md`, `RESUME.md`.
- **Save this kickoff** to `docs/build-contract/v6.8.8.11/SESSION_4.md` on your first `[skip ci]` commit, AND log Ty's Session 3 closeout rulings in `GATE_S3.md` / `RESUME.md`:
  1. **Desk Lab active-run routing:** Keep as is (Desk Lab only runs when explicitly opened, and pointing questions like *"what is this?"* don't name `"desk"`).
  2. **Obsolete `"Apple first"` / `Local brain` 3-way switch:** Approved to remove — record ruling now and remove cleanly from the Right Siderail in Session 5's locked UI overhaul.
  3. **TIA Supporting Spaces UI Overhaul mockup:** Locked by Ty (2026-12-22) for Session 5 (4-room Abilities, 3-view Master–Detail Memory with editable `#labels` / 1-hop links / Briefing Card, 3-view Check-up with 6-brain Health charts & shell-lifted background runner, Voice intact, `System & Remote`, streamlined 4-block Right Siderail with MacGPT under `More brains`). Session 4 builds the complete Memory backend APIs that Session 5's Memory UI will consume directly.
- **Operating discipline:**
  - **Zero Swift changes** in this session (do not touch any `.swift` file or `scripts/tai-native/build.mjs`).
  - **Zero data loss:** All `memory.sqlite` schema changes MUST be strictly additive, idempotent migrations that preserve every existing memory, episode, tier, verified record, learned log entry, and handover note on Ty's Mac.
  - **Delete means delete (invariant):** Deleting a memory or episode MUST also scrub its FTS5 index row, its `#labels`, and any 1-hop links pointing to or from it so deleted text can never resurface via FTS5, label lookup, or graph hops.
  - **No 500-file container sweeps:** Follow `docs/TESTING.md`'s single pre-push rule (House Rule 20) — run `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, `tests/live-session/tai-persona-registry.tsx`, and `PUSH_TEST_FILES` + new/touched tests via parallel Sonnet sub-agents.
  - Push intermediate gates with `[skip ci]` so this session triggers **one single CI run** on `locai-sandbox` at session close (zero skip markers in the final CI commit message).
  - **Stop cleanly at ~65% context** with a `"Continue here"` handoff in `GATE_S4.md` if needed. Do **not** merge to `main` and do **not** dispatch `milestone-full-grid.yml`.

---

## Gate 0 — Make Running One Test File by Path Fail Loudly (`scripts/run-bundled-test.mjs`)
- **Root cause (`GATE_S3.md`):** `node scripts/run-bundled-test.mjs <path>` had no CLI entry point and silently exited `0` without running anything, causing false passes until caught manually.
- **Fix:**
  - Add a clean `import.meta.url === pathToFileURL(process.argv[1] ?? '').href` CLI main in `scripts/run-bundled-test.mjs`:
    - Require at least one test file path argument (exit `2` with usage message if missing).
    - Validate each path exists and is a runnable test file (exit `2` loudly if missing or a non-test helper/page like `tests/support/*/entry.tsx` that produces no test assertions).
    - For `.test.mjs` files, spawn `node --test <file>` and propagate its exit code; for `.ts`/`.tsx`/`.mjs` bundled tests, call `runBundledTestDetailed()` with output streamed/printed and exit with `1` on build error, signal, timeout, or non-zero exit code (exit `0` only on real pass).
  - Update `docs/TESTING.md` to name `node scripts/run-bundled-test.mjs <file>` as the canonical single-test command.
  - Add a unit test proving: (a) a passing test exits `0`; (b) a failing assertion exits non-zero; (c) a missing file or empty invocation exits `2` (never `0`).

---

## Gate A — Additive Tip-and-Label Memory Substrate (`scripts/tai-store/memory.mjs`, `noticer.mjs`, `sleep.mjs`, `src/utils/tai/memory/client.ts`)

Evolve `.locai/tai/memory/memory.sqlite` (Node 24 built-in `node:sqlite`, verified `FTS5 OK v24.14.0` on Ty's Mac) without wiping or regressing any existing behavior:

### A1: Additive idempotent SQLite migration (`scripts/tai-store/memory.mjs`)
Add a new migration at the end of `MIGRATIONS` (idempotent if run twice):
1. **New columns on `memories` (via `addColumns`):**
   - `labels TEXT NOT NULL DEFAULT '[]'` — JSON array of 0–5 normalized topic labels (lowercase, trimmed, hyphen-joined slugs like `"studio"`, `"locai"`, `"recording"`, `"parkrdu"`, max 32 chars each, no leading `#` in storage).
   - `labels_locked INTEGER NOT NULL DEFAULT 0` — set to `1` whenever Ty adds/edits/removes labels himself so Sleep never overwrites his manual curation.
   - `pinned_to_briefing INTEGER NOT NULL DEFAULT 0` — set to `1` when Ty pins a memory directly to the Briefing Card.
2. **1-hop graph links table (`memory_links`):**
   - `CREATE TABLE IF NOT EXISTS memory_links (from_id TEXT NOT NULL, to_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'related', by TEXT NOT NULL DEFAULT 'auto', locked INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, PRIMARY KEY (from_id, to_id))`
   - Store canonical undirected pairs (or index both `from_id` and `to_id`) capped to at most 6 links per memory so traversal stays bounded and instantaneous.
   - `by`: `'auto' | 'sleep' | 'owner'`; `locked = 1` when Ty confirms or manually adds a link; if Ty explicitly unlinks a pair, record a suppression/dismissal (e.g. `kind = 'dismissed'` or a small `dismissed_links` table) so Sleep never re-links a pair he broke.
3. **Native SQLite FTS5 index (`memories_fts`):**
   - `CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(memory_id UNINDEXED, text, labels, subject, tokenize='porter unicode61')`
   - Keep `memories_fts` synced atomically inside `put()`, `update()`, `sleepRewrite()`, `sleepRestore()`, `setLabels()`, and **delete from `memories_fts` + delete incident `memory_links` + clear `labels` inside `remove()`, `supersede()`, and `sleepRetire()`** (preserving the strict "a delete is a delete" invariant!).
   - On startup (if `memories_fts` is empty while live non-handover memories exist), run a fast synchronous/one-shot backfill populating `memories_fts` and initial deterministic keyword-derived labels for legacy rows that have `labels = '[]'` and `labels_locked = 0` so existing memories on Ty's Mac immediately participate in FTS5 + label search on first boot.

### A2: Write-time labeling & 1-hop linking (`noticer.mjs`, `memory.mjs`, `sleep.mjs`)
- **Label normalization (`normalizeLabels`):** Pure helper stripping `#`, lowercasing, collapsing punctuation/spaces to single hyphens, dropping stop words and self-names (`ty`, `tia`, `owner`, `boss`), deduplicating, and capping at 5 labels (`2–32` chars each).
- **Fallback deterministic labeler (`extractFallbackLabels`):** Extracts 2–4 clean topic nouns/terms from `subject`, `category`, and high-signal content words whenever a memory is written without model-supplied labels (owner-added facts, imports, or when Apple's model omits them).
- **Noticer (`scripts/tai-store/noticer.mjs`):**
  - Add a compact optional `labels` field (`kind: 'string'`, comma-separated 2–4 short lowercase topic labels) to `NOTICE_SCHEMA` and `EPISODE_SCHEMA`. Pass normalized labels into `store.put(...)` for both noticed facts and saved episode summaries.
- **Auto-linking on write & Sleep tidying (`memory.mjs`, `sleep.mjs`):**
  - When a non-handover memory or episode is saved via `put()`, compute lightweight candidate 1-hop links against existing live memories (same normalized `#label` overlap ≥ 2, or shared label + FTS5/word similarity above threshold) and insert up to 3 `auto` links (respecting dismissed pairs).
  - In `sleep.mjs`, add a bounded, idempotent label & link tidying step (respecting `labels_locked = 1` and owner-dismissed links): merge near-synonym labels (e.g., plural/singular), backfill labels on unlabeled legacy memories, refresh auto-links, and rebuild the Briefing Card (Gate B) without touching owner-pinned/edited entries.

### A3: Owner-facing launcher routes & TypeScript client (`memory.mjs`, `src/utils/tai/memory/client.ts`, `contracts/memory.ts`)
Extend `TaiMemory` (backward-compatible optional fields: `labels?: string[]`, `labelsLocked?: boolean`, `pinnedToBriefing?: boolean`, `relatedIds?: string[]`) and expose clean routes ready for Session 5's locked Master–Detail Memory UI:
- `GET /tai/memory/list` and `GET /tai/memory/export`: include `labels`, `labelsLocked`, `pinnedToBriefing`, and `relatedIds` on every row (plus `links` and `briefing` in export).
- `POST /tai/memory/labels`: `{ id, labels }` — validates, normalizes, locks (`labels_locked = 1`), updates `memories_fts`, logs cleanly, returns updated memory.
- `POST /tai/memory/links`: `{ action: 'add' | 'confirm' | 'remove', fromId, toId }` — adds/confirms (`locked = 1`) or removes + dismisses a 1-hop link between two live memories.
- `POST /tai/memory/pin`: `{ id, pinned: boolean }` — toggles `pinned_to_briefing` and updates the Briefing Card.
- `GET /tai/memory/briefing` & `POST /tai/memory/briefing` — reads/saves the structured Briefing / Table-of-Contents card (while keeping `/tai/memory/handover` 100% backward-compatible).
- Add matching typed helpers in `src/utils/tai/memory/client.ts` (`memorySetLabels`, `memoryUpdateLink`, `memorySetPinned`, `briefingGet`, `briefingPut`).

---

## Gate B — Zero-Lag Hybrid Recall & Always-On Table-of-Contents Briefing Card

### B1: Fix the 3 recall bottlenecks in `memory.mjs` `search()` & `withMemory.ts`
Replace the brittle literal-word-only wall with **label-first + SQLite FTS5 BM25 + Apple NL embedding hybrid search (<20 ms local)** while maintaining strict anti-noise precision:
1. **Three-signal candidate retrieval & hybrid scoring (`memory.mjs` `search()`):**
   - **Signal 1 — FTS5 BM25 (stemmed via `porter unicode61`):** Matches stemmed words across `text`, `labels`, and `subject` in <5 ms (catches plurals, verb forms, and subject/label terms that exact word overlap missed).
   - **Signal 2 — `#label` overlap:** Match query tokens (and normalized label slugs) against each memory's `labels[]` (gives a strong, clean topical boost).
   - **Signal 3 — Apple NL sentence embeddings (`apple-nl`):** Still runs inside the existing `QUERY_EMBED_WAIT_MS` (350 ms) bound for semantic matches that share *no* literal words with the query — **no longer vetoed by `turnGate()` when cosine similarity is genuinely high** (e.g., high-confidence semantic floor `>= 0.58` for pure embedding-only hits with zero FTS5/label overlap, while keeping FTS5/label-matched hits eligible at the normal embedding threshold `> 0.2`!).
   - **Strict anti-noise guard (prove with unit tests!):** Verify that unrelated general questions (like `"How long should I preheat a cast iron pan?"` against studio-monitor or desk-shelf memories) STILL return **0** hits, while conceptual/labeled queries (like `"my studio audio setup"` matching `"Mackie Thump Pro XL monitors"` tagged `#studio #audio`) and stemmed queries match cleanly!
2. **1-hop graph expansion (bounded):**
   - For the top 2–3 highest-scoring hits, check their 1-hop `memory_links` (non-dismissed, live, non-restricted). Pull at most 2 linked neighbors with a decayed secondary score (`0.75 * parentScore`) when they add relevant context within the turn's memory budget — so asking about a project automatically surfaces its linked decision or preference.
3. **Include episodes when relevant (without drowning facts):**
   - Allow `search()` to accept `includeEpisodes?: boolean` (and/or surface up to 1–2 top-matching episode summaries alongside facts when an episode matches strongly on FTS5/labels, clearly tagged as a dated past-conversation summary, while keeping `kinds: ['episode']` for explicit past-conversation lookups).
4. **Update `withMemory.ts` route telemetry:**
   - Record the real retrieval basis (`'hybrid' | 'fts5' | 'embedding' | 'keyword' | 'none'`), matched `#labels` count, 1-hop expanded count, and `ms` cleanly on `route.memory` (numbers/codes only, never raw memory text).

### B2: Always-On "Table of Contents" Briefing Card (`src/utils/tai/memory/handoverNote.ts`, `withHandoverNote.ts`, `qwenPrompt.ts`)
Evolve the existing handover note into a crisp, zero-lag **Table-of-Contents Briefing Card** (~150–250 tokens for deep seats, ~100 tokens compact for Apple) that sits in the cached slow layer (0 ms live prefill tax):
1. **Structure:**
   - **Core / Pinned facts** (owner-pinned memories + top core facts, respecting `explicitOnly` and `noteEligible`).
   - **Active topics & `#label` tips** — a compact 1-line-per-topic index built from your top active `#labels` (e.g., `#locai (6 notes, 2 chats) — v6.8.8.11 build, Tip-and-Label memory; #studio (4 notes) — desk layout, Mackie monitors`).
   - **Recent threads** — top 3 dated episode titles + `#labels` so every brain knows *what* past conversations exist and which `#label` / keyword to pass to `recall_past` if Ty asks about them!
2. **Owner control & preservation:**
   - Any line Ty pins (`pinned: true`) or edits (`edited: true`) in the Briefing Card survives every automatic rewrite and overnight Sleep pass verbatim.
   - Strict token/char budget (`BRIEFING_MAX_CHARS = 1000` / ~250 tokens for deep brains; `APPLE_NOTE_CHARS = 480` compact) so it never bloats the prompt or invalidates Qwen/Gemma's pinned APC prefix cache mid-conversation.
3. **Backward compatibility:**
   - Keep `handoverGet` / `handoverPut` / `renderNote` / `renderCompactNote` working cleanly so existing tests and callers don't break, while rendering the upgraded `#label` topic tips right inside the note's block.

---

## Gate C — On-Demand `recall_past` Tool Across All Brains (Local, PCC, Paid Cloud & Realtime)

Give every brain with tools an explicit, lightweight way to pull deeper memory/past-conversation details on demand (mirroring how `desktop_context` and `read_calendar` work):

1. **Tool declaration (`src/utils/tai/turn/tools.ts`, `scripts/tai-native/realtime-tools.mjs`):**
   - Add `RECALL_PAST_TOOL` (`name: 'recall_past'`):
     - Description: *"Search Ty's saved memories and past conversation summaries when he asks about something from earlier, or when a topic/label in your Briefing Card needs full details. Pass a short search query and/or a topic label (without #). Never guess past conversations from memory when you can look them up."*
     - Parameters (all optional, at least one of `query` or `label` expected):
       - `query` (`string`): keywords or topic to search for
       - `label` (`string`): optional `#label` topic filter (e.g. `locai`, `studio`)
       - `scope` (`string`, enum `'all' | 'conversations' | 'facts'`, default `'all'`)
   - Register `recall_past: 'answer'` in `TOOL_ACT`.
   - Offer `RECALL_PAST_TOOL` on:
     - **Local (Qwen / Gemma)** when `deepToolsOn('local')` is on.
     - **Apple PCC** when `deepToolsOn('pcc')` is on (verify total short-list tool count & chars remain comfortably inside `MAX_TOOLS = 24` / `MAX_TOOLS_CHARS = 16384` in `locai-pcc-service.mjs`!).
     - **Paid Cloud (Claude / Gemini)** **ONLY when `paidMaySee('memory')` is ON** (strict House Rule 1 — when `paidMaySee('memory')` is OFF, do NOT offer `recall_past` to Paid Cloud!).
     - **Realtime (Gemini Live 1 & Grok Voice 3.0)** in `scripts/tai-native/realtime-tools.mjs` / `src/utils/tai/brains/realtimeTools.ts` **ONLY when `Tools in cloud voice sessions` AND `paidMaySee('memory')` are ON** (same single cloud sight policy).
2. **Tool execution (`src/utils/tai/turn/deepTools.ts` & `src/utils/tai/brains/realtimeTools.ts`):**
   - **Replay sealing:** If `(d.replay ?? replayRunning)()` is true, return only replay-safe memories (never leak Ty's private real memories into a sealed replay unless the replay itself kept them).
   - **Paid privacy check:** If the caller is Paid Cloud / Realtime and `!paidMaySee('memory')`, refuse cleanly (`"Memory is off for cloud brains"`). Filter out `restricted:session` / Mail-derived rows for cloud callers just as `noteEligible` / `sourcePolicy.ts` enforces.
   - Query the launcher via `memorySearch({ text: query, label, includeEpisodes: scope !== 'facts', kinds: scope === 'conversations' ? ['episode'] : undefined, limit: 6 })`.
   - Return a concise, clearly labelled data block (dated episode summaries + matching facts + `#labels` + 1-hop linked titles, bounded to ~2,400 chars) so the answering brain responds accurately with dates and zero hallucination.
   - Record compact telemetry on `route.deepTool` (`ran: 'recall_past'`, `outcome: 'found' | 'empty' | 'refused-off'`, count only — never raw memory text).

---

## Verification & Close of Session 4
1. Register all new test files in `src/utils/bench/suites.ts` and record any Rule 19 test updates in `docs/TEST_DISPOSITION.md`.
2. Add focused unit & seam tests covering:
   - Gate 0: `run-bundled-test.mjs` CLI pass / fail / missing-file exit codes.
   - Gate A: idempotent migration + legacy backfill, FTS5 sync on put/update/rewrite, **strict delete/supersede scrubbing** (deleted text absent from FTS5, labels, and links), label normalization & `labels_locked` protection against Sleep overwrites, 1-hop link add/confirm/remove+dismissal, and new HTTP routes.
   - Gate B: hybrid FTS5 + `#label` + embedding search (<20 ms local benchmark on 200 synthetic memories), anti-noise test proving unrelated queries return 0 hits, 1-hop neighbor boost, and Briefing Card rendering within the ~250-token budget with pinned-line preservation.
   - Gate C: `recall_past` execution on local, PCC, Paid Cloud (blocked when `paidMaySee('memory')` is off), and Realtime, plus replay sealing and `MAX_TOOLS` / `MAX_TOOLS_CHARS` bounds check.
3. Run locally (via parallel Sonnet sub-agents):
   - `npx tsc -b`
   - `npm run check:design`
   - `node scripts/check-no-artifacts.mjs`
   - `node scripts/preflight.mjs --runs-ci`
   - `tests/live-session/tai-persona-registry.tsx`
   - Every test in `PUSH_TEST_FILES` plus all new Session 4 tests (using the fixed `node scripts/run-bundled-test.mjs <file>` runner!).
4. Write `docs/build-contract/v6.8.8.11/GATE_S4.md`, update `BUILD_STATE.md`, `docs/LocAI_CODEMAP.md`, and `RESUME.md` (with a crisp **≤10-minute Mac check** for Ty: verify existing memories migrated cleanly with zero loss, test conceptual/labeled recall on Qwen without repeating exact words, test `"What did we decide about…?"` triggering `recall_past` on Qwen & Gemini Live 1, and verify `paidMaySee('memory')` off blocks `recall_past` on Paid Cloud).
5. Make **one single CI-triggering push** (no skip marker in the commit message). Wait for `sandbox-ci` on `locai-sandbox` to finish (zero Swift changed → fast run!), read its receipt and wall time, and record them in `GATE_S4.md` / `RESUME.md`.
