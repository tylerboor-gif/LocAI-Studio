# v6.8.6.3 "Reach" — progress

**Current gate: S (Stage 1).** Gates 0, A and B are done. Next step: the Stage 1 smoke panel (restored from v6.8.6.2, sections A, A2, A3, A4, B), dry-run against fixtures, then STOP for the owner.

- Plan status: **Authorized by owner kickoff, Nov 2; staged** (the plan file's own PLACEHOLDER header is superseded by this line). Stage 1 = Gates 0, A, B → STOP for smoke sections A, A2, A3, A4, B. Stage 2 = Gate C, then Gate D from §6.0 (Tailscale probe first) → STOP for C, D0, D. Stage 3 = Gates F, G → STOP for F, G; then Gate H.
- Branch: `claude/elegant-bell-w7ohxz` (session-pinned; logical `feat/v6.8.6.3-reach`). No rebase, no force-push.
- Baseline: `d7af9b9da1c6afc23cc87af0cd10392aa0e9401a` (v6.8.6.2 `main`, owner-accepted development baseline with exceptions).
- Inventory and filled records: [GATE_0_INVENTORY.md](GATE_0_INVENTORY.md).

## Gate status

| Gate | Stage | State | Commit |
|---|---|---|---|
| 0 | 1 | done | see git log ("Gate 0") |
| A | 1 | done | see git log ("Gate A") |
| B | 1 | done | see git log ("Gate B") |
| S (A, A2, A3, A4, B) | 1 | pending | |
| C, D | 2 | not started | |
| F, G | 3 | not started | |
| H | — | not started (panel removal only when the owner says so) | |

## Decisions

| ID | Decision |
|---|---|
| D-01 | Work on the session branch `claude/elegant-bell-w7ohxz`; `feat/v6.8.6.3-reach` is the logical name. |
| D-02 | v6.8.6.2 recorded as an owner-accepted development baseline with exceptions, on v6.8.6.1's terms ([record](../v6.8.6.2/DEVELOPMENT_BASELINE_ACCEPTANCE.md)); `BUILD_STATE.md`'s stale "qualification not started" is corrected in the first commit. `current.json` keeps the v6.8.6.2 block as `previous_work_v6862`, with its baseline status updated to accepted. |
| D-03 | Version bumped to 6.8.6.3 at Gate 0 (`package.json`, `package-lock.json` top level and `packages[""]`, `APP_VERSION`). |
| D-04 | 6.8.6.3 release manifest (`src/utils/bench/suites.ts`): v6.8.6.1's and v6.8.6.2's focused files carried forward through shared lists (`V6861_REGRESSIONS`, new `V6862_REGRESSIONS`, also used by the 6.8.6.2 manifest, unchanged in content). Every new v6.8.6.3 test is added as it lands. All permanent suites stay blocking. |
| D-05 | Short current handoffs rewritten (`BUILD_STATE.md`, `RESUME.md`, `docs/LocAI_START_HERE.md`) with one lifecycle token, `QUALIFICATION IN PROGRESS / NOT RELEASED`. |
| D-06 | Version artifacts: `docs/V6_8_6_3_CHANGELOG.md`, `docs/V6_8_6_3_ISSUE_STATUS.md`, `HANDOFF.md` (stub until Gate H), `docs/qualification/v6.8.6.3/FINAL_QUALIFICATION.md` (lifecycle placeholder, no result), a v6.8.6.3 row in `src/pages/Releases.tsx`, `current.json`. |
| D-07 | The plan is committed byte for byte (SHA-256 `a340b80c…5ff3`); its status lives in this file. |
| D-08 | **Qwen cancellation design (§3.1, from the code; no cancellation exports exist).** (1) Prefill becomes interruptible at the next 512-token chunk: the worker passes its own KV-cache list to mlx-vlm, whose iteration at every chunk boundary raises a private "cancelled during prefill" signal once the cancel flag is set (mlx-vlm 0.7.8 evaluates `[c.state for c in prompt_cache]` after each chunk). (2) The worker reports its phase (`prefill`/`decode`, start time, prompt tokens) in `/health`; the launcher's grace expiry waits in short steps while the worker answers and reports `prefill`, bounded by a ceiling, and records the extra wait. (3) A new request from the same browser session supersedes a draining one: the launcher waits (bounded) for the drain instead of refusing. (4) A worker stopped by the last-resort safeguard, or one that crashed, restarts automatically and quietly (bounded: at most 3 restarts in 10 minutes), and records why; TAI says one plain line only when a reply was lost. |
| D-09 | **A03 pending-action journal in the browser** (`localStorage`, synchronous, written before execution). The launcher's ledger may be the storage that is failing, so the journal does not depend on it. The record is completed with the final entry after the run; phase 2's append clears it; three failed appends leave it as "unrecorded" with a turn chip and a TAI Activity banner; recovery (host start, Activity open, a timer) appends it later, treating "already exists" as recorded, and never re-runs the action. A record still "running" at recovery (LocAI closed mid-action) is appended with the new status `interrupted` ("outcome unknown; check it"), never re-executed. |
| D-10 | **A04:** cloud settings fail closed. A missing value keeps today's defaults (an intentional saved choice is kept); an **unreadable or corrupt** stored value disables cloud escalation and raises a plain banner until the owner saves a choice. **Zero-egress** is a new switch in the same store (`zeroEgress`), checked at the single lane entry (`runCloudLane`) and in `withCloudLanes`, shown in "What TAI can do" and Diagnostics. |
| D-11 | **`configure` effect class:** changes LocAI's own settings only; policy free; not recorded in TAI Activity; not verified; no chip. `mic.choose` is reclassified. |
| D-12 | **Voice (§3.2/§3.2b):** applying a Qwen voice (and LocAI start, and session start, when one is selected) warms the TTS model; a reply never switches voices. When the chosen voice is not ready, the first sentence waits up to an owner-set limit (default 3 s) with a "TAI's voice is warming up" chip; then TAI speaks in the chosen voice, or the reply stays silent with its text shown. The Apple voice stands in only when the owner turns on "Use the Apple voice while warming up". A speed slider (0.75×–1.5×, default 1.0×) applies to Apple speech (native rate) and to Qwen audio (time-stretch with pitch kept in LocAI Voice). |
| D-13 | **Standing read consents (Gate B):** persisted by the launcher's consent ledger in `.locai/tai/consent/standing.json` (local only), for read senses (`calendar-read`, `spotlight`); they survive restarts and new days and end only when the owner revokes them. Temporary arms stay temporary until the owner taps "Keep this on". `ambient-listening` stays temporary (not a read sense). |
| D-14 | Remote transport: decided at Stage 2 from the owner's Tailscale probe results (owner instruction). |
| D-15 | Trigger schedule storage and morning-brief channels: decided at Stage 3's start. |

## Gate 0 (2026-11-02)

- Records filled from the repo; UNKNOWN where the repo has nothing (Qwen cancellation exports, the audit's final report).
- Validation on the Gate 0 commit: see the commit message (preflight, typecheck, version, authority).

## Gate A, part 1: §3.4 audit hardening and §3.3 `configure` (2026-11-02)

- **A01** `capabilities/dispatch.ts`: `enterQueue` chains runs per capability id, so exactly one runs at a time, in arrival order. The owner's approval is asked **before** a run joins the queue, so an open card never blocks other runs. A run that waited re-checks readiness, switches, requester rules and policy (`snapshotFor` + `refusalFor`). A run that did not need approval but now would is refused, not run. The duplicate guard moved **after** the wait, immediately before execution. A waiter cancelled while queued leaves at once.
- **A03** new `capabilities/pendingActivity.ts` (browser storage, synchronous) with the dispatcher's `setPendingJournal` hook, installed by `phase2.ts`:
  - Every recordable action is journaled before it executes and completed when it ends.
  - When phase 2 records it, the journal entry is cleared ("already exists" counts as recorded).
  - Three failed appends leave it "unrecorded": the turn shows a "Not recorded yet" chip (`TaiVerificationChip`) and TAI Activity a banner with "Try again now" (`TaiActivityLedger`).
  - Recovery runs at host start, then every minute while anything is pending, and whenever TAI Activity is opened. It records and never re-executes. A run still marked running from an earlier page is recorded with the new ledger status `interrupted` (`activity.mjs`, `activity/client.ts`).
  - If browser storage refuses the journal, the banner says the records are kept only until LocAI closes.
- **A04** `cloudPrefs.ts`:
  - Never saved: the defaults. Saved: kept. Unreadable or corrupt: every cloud lane is off, with an `unreadable` reason and a banner with "Keep cloud off" or "Use the defaults" (`ZeroEgressControls` in What TAI can do).
  - **Zero-egress** (`zeroEgress`) is enforced at the dispatcher, which refuses any capability whose residency is not this Mac (cloud lanes, weather), and in `withCloudLanes` and `createMacGptBrain` (local answer, receipt reason). Cloud voice sessions do not connect: the controller takes an injected `egressBlocked` check from `host.ts`, so the controller still reads no settings itself.
- **§3.3** `configure` was added to `CapabilityEffect` and `EFFECT_POLICY` (free). New `recordsActivity()` skips read and configure in the dispatcher and phase 2. `mic.choose` was reclassified. "What TAI can do" labels it "Changes a setting".
- Test: `tests/live-session/v6863-hardening.ts` (9 assertions; claims `v6863.a01_dispatcher_queue`, `v6863.a03_activity_guarantee`, `v6863.a04_cloud_fail_closed`, `v6863.configure_effect`), registered in the 6.8.6.3 manifest, `SUITE_INTENT` and [CLAIM_MATRIX.md](CLAIM_MATRIX.md).

**Dependency-aware sweep.** Tests were selected from the runner's dependency index: every test whose bundle includes a changed code path. The runner's own `--changed-since` cannot be used here, because it fails closed to every test when `package-lock.json` (the version bump), `suites.ts` or any new doc or CSS file changes. Documentation, CSS and the manifest registration were excluded from selection on purpose; the handoff and manifest tests were run separately.
- First run: 165 files, **160 PASS, 5 FAIL**. Two failures were behavior changes this gate makes on purpose (rewrites below). One was the controller importing a settings module (fixed by injection). One was the `zeroEgress` field in the defaults. One was the new claims not yet registered in `plan-intent`.
- After the fixes, the 5 files plus `v6863-hardening.ts` and `owner-plan-authority` pass, and the 51 tests depending on `host.ts` and `sessionController.ts` (changed during the sweep) pass 51/51.
- Typecheck exit 0; preflight PASS (376).

**Rewritten tests (each recorded):**

| ID | File / assertion | Why |
|---|---|---|
| R-01 | `storage-integrity/v6862-activity-ledger.ts` `v6862.f.every_effect_path_recorded` | §3.3: `mic.choose` is `configure` and is no longer recorded. The test now asserts it is absent, and its "why / approval / honestly unverified" assertions move to `scribe.start` (a create with no verifier). Every product assertion is kept. |
| R-02 | `live-session/v686-cloud-lanes.ts` `v686.b.manifests_and_selection` | A04: the cloud settings record gained `zeroEgress` (off by default). The three lane defaults it checks are unchanged. |
| R-03 | `bench-integrity/plan-intent.ts` | Additive: reads `v6.8.6.3/CLAIM_MATRIX.md`, the same rule as for v6.8.6.2. |
| R-04 | `live-session/v6862-verification.ts` `v6862.e.failed_conflict_and_no_verifier` | Same reason as R-01: the "no verifier" case uses `scribe.start`, plus a new assertion that `mic.choose` leaves no Activity entry and no chip. |

**New prompts:** none. A04's banner and the "Not recorded yet" chip are state, not prompts.

## Gate A, part 2: §3.1 Qwen cancellation hardening (2026-11-02)

Designed from the code and the pinned mlx-vlm 0.7.8 source (read from the wheel). No owner cancellation exports exist; Stage 1 smoke section A produces them.

- **Cause (SESSION-01):** the worker checked for cancellation once per generated token, but prefill (about 5.3 s on Round 3 turns) produces no token. A cancel during prefill therefore always outlived the 2 s grace, and the launcher stopped the worker.
- **Worker** (`scripts/locai-qwen-worker.py`):
  - `CancelAwareCache` is the model's own prompt-cache list, passed to `stream_generate`. mlx-vlm iterates it at every 512-token prefill chunk, and once cancelled the iteration raises `PrefillCancelled`, so the prefill stops at the next chunk.
  - `/health` reports `phase` (`prefill`/`decode`) and `features`.
  - `probe_features()` runs at load. The prefill-abort probe checks that a pre-set cancel produces nothing and that a normal turn works. The prefix-cache probe (§3.5) runs mlx-vlm's APC layout self-check and needs a warm hit on a shared long prefix; the cache is memory only (`disk=None`), capped at 1 GB.
  - A feature that fails its probe stays off, with its reason, and the path is then exactly v6.8.6.2's.
  - Metrics gain `cachedPromptTokens`.
- **Launcher** (`scripts/locai-qwen-service.mjs`):
  - **Grace:** after the grace, while the worker reports `prefill` for this request and its prefill-abort probe passed, the launcher waits in 250 ms steps, bounded by `prefillGraceMs` (4 s), and records `prefillWaitMs`.
  - **Supersede:** a request naming `supersedes` cancels that request once (cause `superseded`) and waits, bounded by `drainWaitMs` (3 s), for any cancelled request to drain instead of answering busy.
  - **Worker busy window:** the worker's own busy refusal is retried for up to 500 ms (it reports idle a moment before releasing its lock).
  - **Auto-restart:** after a crash or the last-resort safeguard, a worker that had been ready restarts by itself, at most 3 times in 10 minutes. Restarts are recorded and show in status. An owner stop or shutdown cancels a pending restart.
  - **Cancel causes:** recorded from the browser (`barge-in`, `superseded`, …).
- **Race found and fixed:** when a cancelled request's handler finished, it cleared the launcher's active slot even if a newer request already held it. The newer request's cancel then read "not-active", and the next request hit the busy worker. Found by the endurance test.
- **Browser** (`qwenResponder.ts`):
  - It sends `supersedes` for a request still in flight.
  - On 503 `restarting` it waits (up to 30 s) and retries once.
  - A reply lost to a worker loss gets exactly one plain line ("I lost that reply because my local model restarted. Ask me again?"). A cancellation the owner caused says nothing.
- **Fixture:** `tests/support/qwen-worker-prefill-fixture.py` runs inside the production worker's HTTP server. It prefills in chunks and uses the production `CancelAwareCache` at each chunk boundary.
- **Test:** `tests/live-session/v6863-qwen-cancel.ts` (7 assertions, claim `v6863.qwen_cancellation`) passed 4 runs in a row.
- **Existing tests:** `v684-qwen-runtime` keeps its crash and hang expectations unchanged. They still observe the stopped worker before the restart delay, and their explicit relaunch replaces the pending auto-restart. The 86 tests that depend on the responder or launcher pass 86/86.
- **New prompt (justification):** the lost-reply line. The plan requires it, and it is said only when a reply was really lost.

## Gate A, part 3: §3.2/§3.2b TAI's voice and §3.5 everyday latency (2026-11-02)

**Saved-voice report (§3.2).**
- **Cause found in code:**
  - Applying a voice did not load its model.
  - Every sentence until the lazy load finished (and again after each idle unload) missed `firstAudioMs` and was spoken by the fallback Apple voice. With no fallback chosen, that is the **Apple system default**.
  - The composer's cached voice list was not refreshed after **Use**.
- **Fix:**
  - **Use** stores the voice for every local mode, warms its model (`ensureVoiceWarm` → `/tai/tts/warm`) and refreshes the voice menus.
  - Choosing a voice in the menu, LocAI starting with one selected, session start (`connect`) and each owner turn also warm it. A load happens only when the model is not loaded.
  - The choice is local (`locai:tai:voices:v1`). Saved voices live in the launcher's TAI store, so they survive a reload and a restart (tested).
- **Owner-Mac acceptance (smoke A):** the voice is used in conversation, after a reload and after a restart.

**TAI's voice (§3.2b).**
- **Warm start:** `voiceReadiness.ts` (browser) and `warm()`/`readiness()` in the TTS service (launcher). Readiness is ready, warming, cold or unavailable, with the exact reason, and shows in **TAI Voice** (new "How TAI speaks" card, `TaiVoiceDelivery.tsx`) and in **Diagnostics** (`TaiReliabilityCard.tsx`).
- **Never switch voices inside a reply:** `speakGenerated` takes `whenNotReady`.
  - **`wait`** is TAI's default. The reply's first sentence waits up to `warmWaitMs` (owner-set, default 3 s) while the launcher sends `ttsWarming`, which shows the "TAI's voice is warming up" chip. If the voice is still not ready, the sentence is finished silently (`ttsHeld`, then `ttsEnded` with `held: true`), the reply stays text only ("Text only · voice not ready"), and later sentences of that reply stay silent.
  - **`apple`** applies only when the owner turns on "Use the Apple voice while warming up". A reply that needs the Apple voice keeps it to its end.
- **Speed slider:** 0.75×–1.5×, default 1.0×, saved in `ttsPrefs`, applied from the next sentence.
  - Apple voices use their native `rate` (0.5 × speed; 1.0× sends no rate, so that path is unchanged).
  - Qwen audio is time-stretched with the pitch kept: an `AVAudioUnitTimePitch` node between the player and the mixer in `VoiceModule.swift`. Both report their speed on `ttsStarted`, and the fixture twin matches. **The Swift side is owner-Mac VERIFY (AVFoundation does not compile on Linux).**
  - The Qwen `instruct` field is not used for pace. Only CustomVoice presets accept it, and its effect is unmeasured.
- **Gaps between sentences:** the adapter now prefetches two sentences ahead instead of one. Each reply records `speechPlayback` on its turn: first audio from the reply's start, every gap between sentences, the longest gap, a hold and its reason, the engine and the speed. The ≤ 400 ms target is measured on the Mac in smoke A4. Audio already streamed in 0.4 s chunks; that is unchanged.
- **Accents:** no build work (plan).

**Everyday latency (§3.5).**
1. **Prompt:**
   - The prefix cache is mlx-vlm 0.7.8's APC (Automatic Prefix Caching), memory only, behind its load-time probe (part 2).
   - Every Qwen receipt now carries `promptSections` (characters for persona, per-turn context, memory, history and turn), `cachedPromptTokens` and `historyBudgetDropped`.
   - History is capped by size, not turns (`QWEN_HISTORY_BUDGET_CHARS` 12,000, about 3,000 tokens; whole turns, oldest first).
2. **Routing:**
   - `deterministicIntent` sends recognized light turns (greetings and thanks, bare arithmetic, unit conversions, definitions) down the fast path with no router model, which takes about 1.5 s per turn on the Mac.
   - Anything with fresh-information or action words never matches, and pins still win.
   - **Freshness (lesson 3):** the fast path's copy of the routing rules is re-read when older than 30 s (bounded 250 ms wait), refreshed in the background after every fast-path decision, and dropped at once when the owner pins an intent or changes thresholds (`onRoutingRulesChanged`). The existing router test caught the first version deciding from a stale copy.
   - "Start the decision while speech is still being finalized" is **not done**: it needs routing on partial transcripts. The fast path removes the model call for the recognized turns instead. Recorded as a carry-forward.
3. **Hybrid summary:** Apple's summary of older turns is never awaited on a turn any more. It is made in the background and reused while at most 4 older turns are uncovered; the uncovered turns follow it verbatim. The first long turn reads the full history. Each use records `reused`, `awaited: false` and `uncoveredTurns`.
4. **Speech start:** warm start and lookahead, above.

**Measurement.** The first-audio targets are measured on the owner's Mac (smoke A3): ≤ 2.5 s for Apple and host-rule turns, ≤ 4.5 s for typical Qwen turns. Linux tests prove the mechanisms only. Diagnostics shows the last five replies' routing time, prompt tokens (and how many were reused), prompt time, first audio and longest gap.

**Tests.**
- `live-session/v6863-voice.ts`: 6 assertions, claim `v6863.voice`.
- `live-session/v6863-latency.ts`: 4 assertions, claim `v6863.latency`.
- Sweep: 167 dependency-selected files, 165 PASS. The 2 failures were R-05 below and the claim registry. After the fixes, plus the rules-freshness fix, the 43 router and telemetry dependents pass. Typecheck exit 0; preflight PASS (379).

**Rewritten test:**

| ID | File / assertion | Why |
|---|---|---|
| R-05 | `live-session/tai-telemetry-router.tsx` `v685.m5.router_typed_fallback_invalid_guardrail_pins`, `v685.m5.hybrid_session_routes_records_and_stays_on_launcher` | §3.5: a bare arithmetic question ("what is 17 times 23") now takes the deterministic fast path. The typed-router assertions use the same question with words around it ("quick one: …"), so the Apple decision is still proved. A new assertion covers the fast path, and the decision-record count goes from 8 to 9. Every product assertion is kept. |

**New prompts:** none. "TAI's voice is warming up" and "Text only · voice not ready" are state chips, not questions.

## Gate B: standing read consents, host-first reads, A05 date guard (2026-11-02)

**§4.1 Standing read consents (OWNER-PREF-01 / D-26, taken as written).**
- `scripts/tai-native/consent.mjs`:
  - `STANDING_READS` is `calendar-read` and `spotlight`.
  - `arm(cap, { standing: true })` keeps a read sense on until the owner turns it off. It is saved locally in `.locai/tai/consent/standing.json` (since when, chosen folders, last used; nothing read, written atomically) and loaded at start.
  - `disarmAll` (LocAI closing) keeps standing consents. `disarm` removes them at once.
  - `keepOn(cap)` is the owner's "Keep this on" for a sense on for today; it keeps the original since-when and folders. A temporary arm never converts on its own.
  - Non-read senses and per-use grants cannot stay on.
  - A damaged file turns nothing on, and the reason is reported (`standingError`, also on `GET /tai/native/consent`).
  - New route: `POST /tai/native/consent/keep-on`.
  - Persistence follows the ledger's `write` flag, so fixture mode never writes.
- **Shown everywhere a sense is listed:**
  - Native capabilities (Decision Lab; it moves to Test Lab in Stage 2): macOS permission, LocAI consent (on until you turn it off · since …, on until … (for today), or off) and last used. Controls: "Keep on until I turn it off", "Turn on for today", "Keep this on" (temporary only) and one-tap "Turn off".
  - "What TAI can do": macOS, LocAI, since, last used and "Turn off" on each ledger-backed row.
  - The resolver's `access` gained `standing`, `canStand`, `localSince` and `lastUsedAt`. The consent-off sentence no longer says the consent is always temporary.

**§4.2 Host-first reads** (new `senses/hostFirst.ts`).
- A calendar question LocAI recognizes (`calendarReadRequest`, and not a change request) is read by the host through the dispatcher, for exactly the days named, before any model runs.
- The brain receives `context.hostRead`: the read, its exact days, and "answer only from this read". Apple's prompt and Qwen's system message carry it after the date line.
- **Hybrid:** Apple answers and **streams**, so D-19's held reply no longer applies to these turns. If Apple fails or is unavailable, Qwen answers from the same read (one read).
- **Apple Intelligence alone** is wrapped with `withHostFirstReads`, so a recognized question gets the same host-first read. With reading off, it now gets LocAI's own sentence (the CORR-03 rule) instead of a model answer.
- **Qwen alone** (`qwen-local`, the v6.8.5 control pipeline) is unchanged: it never read the calendar.
- **Unrecognized phrasings** keep the model-tool path (Apple tool calling, owner-proven in v6.8.6.2 check 4).
- Receipts: `route.read` is `host-first` or `model-tool`.

**A05 date guard and KNOWN-DATE-01** (new `senses/calendarReplyGuard.ts`).
- Every sentence of a host-first answer is checked before it is shown or spoken:
  - every weekday against the days read;
  - every date (November 3, Nov 3, 11/3, the 3rd) against the days read;
  - a weekday written with a date must be that date's weekday;
  - today, tomorrow and yesterday must be days that were read;
  - an event the read returned may only be put on its own day.
- On a mismatch the rest of the reply is replaced by LocAI's own sentence built from the read ("Here is what your calendar actually shows for …"), and it is recorded on `route.dateGuard` (sentences checked, interval, the problem, the sentence, `corrected`).
- Day intervals are local calendar days, so they are safe across DST.
- **Fixtures (America/New_York):**
  - "tomorrow", "Monday", "next Monday" and "in 3 days" just before and after midnight, on the November DST-end day and on the March DST-start day;
  - "tomorrow" excludes the next day both in the read (an all-day event starting at the range end) and in the reply (the Round 4 Election Day shape).
- **KNOWN-DATE-01: possibly addressed.** It is not claimed fixed; the owner confirms it on the Mac. Smoke section B captures TAI's reply text for the calendar checks, at the owner's request.

**Tests:** `tests/live-session/v6863-reads.ts` (9 assertions; claims `v6863.standing_consents`, `v6863.host_first_reads`, `v6863.date_guard`).

**Sweep:** 179 dependency-selected files, 178 PASS. The one failing file (two assertions, the second a cascade because the first stopped before its `disarm`) is R-06 below and passes after the rewrite. Typecheck exit 0; preflight PASS (380).

**Rewritten test:**

| ID | File / assertion | Why |
|---|---|---|
| R-06 | `live-session/tai-senses.ts` `v685.m6.hybrid_reads_calendar_only_when_armed` | §4.2: a recognized calendar question reaches the brain host-first, as `context.hostRead`, instead of as a `sense-calendar` history turn. The assertions now check that the events reach Qwen through `hostRead`, are not also in history, and that the route says `host-first`. The "off", counts-only and calendar-turns-only assertions are kept. |

**New prompts:** none. "Keep this on" and "Keep on until I turn it off" are buttons the owner taps; nothing asks.

