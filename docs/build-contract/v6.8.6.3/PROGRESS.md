**Wrap-up at owner request:** UI checkpoint pushed for inspection; exact-SHA UI CI, remaining manual full-page review, and owner acceptance are outstanding. Gallery work skipped. [Completed checks and resume items](corrective/UI_ACCEPTANCE_REISSUE.md#wrap-up-checkpoint--owner-requested-push-now).

# Stage 3 UI acceptance corrective (Nov 6)

Owner rejected `1d980da`: **UI FAIL / BLOCKED**, not accepted for smoke. The corrective branch now carries the scoped Test Lab scrolling/board/Mini reissue. See [verified causes, evidence and owner instructions](corrective/UI_ACCEPTANCE_REISSUE.md). Prior authority/lifecycle and native evidence are preserved. Current UI candidate awaits owner inspection. **Gate H remains unauthorized.**

# Corrective reissue active (owner directive, Nov 5)

Separate branch `fix/v6.8.6.3-stage3-corrective-sol` from pinned `6560822`. Checkpoints A–C committed/pushed; D records bounded qualification and a reviewable corrective candidate. Targeted owner resmoke remains pending. **Gate H remains unauthorized.** Current evidence, preserved owner results and resume steps: [corrective/README.md](corrective/README.md). Earlier stage records below are preserved.

# v6.8.6.3 "Reach" — progress

**Current stage: 3 (owner authorization, Nov 4: F0 → F → G → U, then STOP).** Stage 1 and Stage 2 evidence is kept below exactly as recorded; the owner's Nov 4 live Mac/iPhone results are in [Stage 2 owner live acceptance](#stage-2-owner-live-acceptance-nov-4-2026). Stage 2 is accepted as a development continuation baseline **with explicit exceptions** (D.5 functional fail → F0; D.10 persistent private Serve kept by owner decision), not as a qualified or released build. Status: **STAGE 3 CANDIDATE / OWNER FINAL SMOKE PENDING / QUALIFICATION IN PROGRESS / NOT RELEASED.** The builder is **STOPPED** after checkpoint U for the owner's final smoke ([STAGE3_HANDOFF.md](STAGE3_HANDOFF.md)). Gate H is **not** started and needs the owner's later authorization.

- Plan status: **Authorized by owner kickoff, Nov 2; staged** (the plan file's own PLACEHOLDER header is superseded by this line). Stage 1 = Gates 0, A, B → STOP for smoke sections A, A2, A3, A4, B. Stage 2 = Gate C, then Gate D from §6.0 (Tailscale probe first) → STOP for C, D0, D. Stage 3 (owner directive, Nov 4) = F0 → F → G → U → STOP for the owner's final smoke; Gate H only after a later authorization.
- Branch: `claude/elegant-bell-w7ohxz` (session-pinned; logical `feat/v6.8.6.3-reach`). No rebase, no force-push.
- Baseline: `d7af9b9da1c6afc23cc87af0cd10392aa0e9401a` (v6.8.6.2 `main`, owner-accepted development baseline with exceptions).
- Inventory and filled records: [GATE_0_INVENTORY.md](GATE_0_INVENTORY.md).

## Gate status

| Gate | Stage | State | Commit |
|---|---|---|---|
| 0 | 1 | done | see git log ("Gate 0") |
| A | 1 | done | see git log ("Gate A") |
| B | 1 | done | see git log ("Gate B") |
| S (A, A2, A3, A4, B) | 1 | rounds 1–3 run by owner; carried forward with documented exceptions (Stage 2 authorization) | see git log ("Gate S round 3") |
| V (Qwen TTS scheduling) | 2 (first checkpoint) | corrective pushed; owner-Mac acceptance pending | see git log ("checkpoint V") |
| C (navigation) | 2 | built; owner visual check pending | see git log ("Gate C") |
| M (macOS preflight) | 2 | workflow built; first dispatch BLOCKED (not on default branch) | see git log ("checkpoint M") |
| T (Tailscale probe) | 2 | probe delivered; owner report pending | see git log ("checkpoint T") |
| D0 (launcher boundary) | 2 | built; security contract PASS on Linux | see git log ("Gate D0") |
| D (Remote TAI) | 2 | candidate built; owner Mac + iPhone validation pending | see git log ("Gate D") |
| V, C, T, D0 (Stage 2) | 2 | owner Nov 4: D0 exercised end to end by D.1–D.9 (no boundary refusal reported); V, C, T not separately dispositioned → V folded into U.1; C and the dark Ambient check carried into the final smoke | — |
| D (Remote TAI) | 2 | **owner Nov 4: D.1–D.4, D.6–D.9 PASS; D.5 FUNCTIONAL FAIL (→ F0); D.10 owner-approved exception (persistent private Serve)** | see git log ("Gate D") |
| F0 (action authority) | 3 | built; Linux evidence PASS; owner smoke pending | `869489d` |
| F (Ask TAI) | 3 | built; Linux evidence PASS; Shortcuts/Siri/Watch owner smoke pending | `0fca0d3` |
| G (triggers, brief) | 3 | built; Linux evidence PASS; owner smoke pending | `bf71807` |
| U (Stage 1 debt, UX) | 3 | built; Linux evidence PASS; owner smoke pending | `ba6698d` |
| H | — | **not started** (needs the owner's later authorization; smoke panel removal only then) | |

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
| D-16 | **Gate S round 2 (owner, Nov 3):** a bounded corrective reissue from the existing Gate S checkpoint (`29f3cb5`); no Gate 0 redo, no version bump. Qualification is lightweight and change-impact based: no full grid, no screenshot gauntlet; the 172-file Gate S sweep stays as historical evidence, not re-run. |
| D-17 | **Check Readiness (CORR-02):** one owner action prepares TAI to respond without listening. Service availability (Senses running) is separate from permission to read (consent). Standing consent never means standing surveillance. |
| D-18 | **Typed turns (CORR-03):** typing to TAI is explicit owner engagement and may start the selected LOCAL option with no microphone; Check Readiness may not start anything conversational. Paid and Live options keep their own Start and approval. |
| D-19 | **Background presence (CORR-07):** kept working as is; to be merged into the trigger/readiness architecture at Stage 3 (Gate G) rather than survive as a separate everyday switch. Not built here. |
| D-20 | **Gate S round 3 (owner, Nov 3):** surgical reissue from `96c5017`; no version bump. Measure first, correct the demonstrated cause, qualify only the changed contract: at most three new or changed regression files, one focused pass. No Mac access; native acceptance stays owner-gated. |
| D-21 | **Voice continuity (owner rule, clarified):** "never switch voices inside a reply" means never Qwen → Apple mid-reply. A held first sentence does not mute the reply: later sentences still speak in the chosen Qwen voice once audio is ready. A held sentence's synthesis is not cancelled; it finishes in the background (audio discarded, bounded) so its timings are kept. |
| D-22 | **"Ready" for TAI's voice** means a real synthesis in that voice succeeded recently, with first audio inside the live limit; weights loaded in memory are `loaded`, not ready. The evidence (age, first-audio time, limit) travels with the answer and never promises the next sentence. |
| D-23 | **One Check Readiness**, in the Universal Composer, running the shared coordinator. The rail shows its report and has no button of its own. |
| D-24 | **Least privilege for model-selected tools:** a personal-data tool (calendar read, Spotlight, project files) runs only when the turn's words are about that data; standing consent is not a standing reason. Targeted correction only; owner read shortcuts and the permission model are unchanged. |

| D-25 | **Stage 2 authorization (owner, Nov 3):** continue development through Stage 2 with the Stage 1 issues carried forward explicitly. B.4 is PASS on the owner's round 3 receipt. A4.1 strict (Qwen first sentence in time, 5 of 5) stays **FAILED**; the owner-authorized operational criterion is "complete audible replies through the chosen Qwen voice **or** the owner's Apple fallback (Daniel (Enhanced)), with no mid-reply switching, lost replies or blocked sessions". The 1,500 ms first-audio fallback limit is an owner choice and is not changed. |
| D-26 | **D-21 amended (checkpoint V):** a held sentence's background synthesis runs to the end only while nothing else waits for the worker; as soon as another sentence is queued it is cancelled (`held-yield-to-queue`), its timings so far kept on its receipt. Owner Mac: the held tts-2 kept tts-3 waiting 13.8 s. |
| D-27 | **Apple fallback scope (checkpoint V):** in "Use the Apple voice while warming up" mode, Apple may take a reply only while none of it has been heard in Qwen; then Apple speaks the whole rest of that reply and the reply's Qwen prefetches are cancelled. A later sentence of a reply already heard in Qwen that misses is shown as text (never Qwen → Apple). The next reply retries Qwen. |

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

## Gate S round 1: owner smoke evidence (Nov 2, 2026), retained as recorded

The owner ran Stage 1 on the Mac mini. Dispositions exactly as observed:

| Check | Observed disposition | Evidence |
|---|---|---|
| A2.1 | **PASS** | Three queued actions, strict A/B/C order, `maxConcurrent: 1` |
| A2.2 | **PASS** | One action execution, failed recording recovered once |
| A.3 | **PASS** | `mic.choose:ran`, zero inappropriate Activity entries |
| B.1 | **PASS** | Standing calendar consent confirmed after a real launcher restart |
| B.2 | **PASS** | With Senses running, revoke refused calendar read in 253 ms; consent restored |
| B.3 | **PASS** | Three correct calendar dates (Nov 3, Nov 2, Nov 5), three completed host-first Apple replies |
| B.4 | **PARTIAL PASS** | Host-first calendar latency improved to 2,522 ms; model-tool comparison not exercised |
| A2.3 | **UNKNOWN** | No cloud dispatch recorded; settings restored, but the turn timed out after 132,718 ms |
| A3.1 | **FAIL** | Small talk 7,268 ms; math 7,997 ms; two nominal Qwen turns actually escalated to Apple Cloud |
| B.5 | **OWNER FAIL** | Expected model-tool calendar read absent; `tools: []`, `read: null`, Qwen answered ambiguously |

Additional owner findings: Qwen voice produced no audio on A2.3 (`held: "slow-first-audio"`, zero sentences, no first-audio time) and the turn stayed active; typed composer prompts did not reliably execute while spoken ones did; B.3's first attempt was cancelled in 536 ms and its later rows were `not-sent` (the second attempt passed); a spoken "What appointments are coming up tomorrow?" answered correctly without a provable model-tool receipt; LocAI Voice and LocAI Senses first showed *Not running* (a governed calendar read started Senses). The owner's readiness target: a companion ready to respond, **without automatically listening**. KNOWN-DATE-01: the targeted owner scenarios passed; broader date correctness remains a separate coverage question.

## Gate S round 2: corrective reissue (Nov 3)

Starting HEAD `29f3cb5` (verified; no divergence). Source-level RCA was supplied by the planning assistant; this round implements it. Nothing here was run on a Mac.

**CORR-01 — held Qwen speech and reply termination (critical).**
- Cause (confirmed in code): the adapter declared `response.completed{audible:true}`, then emitted its final `playback.ended` only if audio had started. When every sentence was held (`ttsHeld` → `ttsEnded{held, completed}`), no terminal event existed: the turn stayed `responding` with an active response id (round 1 A2.3). The adapter also kept a finished reply as "current", so the next turn sent LocAI Voice an `interrupt` for it and could mark a shown reply cancelled.
- Fix: a new terminal session event `response.text-only{reason}` (reducer: text-only delivery, text shown, `heardMs: 0`, active/playback ids cleared, `textOnlyReason`). The adapter's `finishReply()` emits exactly one terminal (`playback.ended` if audio played, else `response.text-only`), marks the reply terminal (interrupt, error and cancel paths too, so no duplicate interrupt or cancel), and clears its reply reference when the reply is over. The controller releases the playback slot on it. A reply never switches voices; Apple stands in only with the existing opt-in.
- Bounded diagnostics (`voiceReadiness.voiceDiagnostics`, newest 40, labels and launcher detail only): warming, held (with the launcher's `detail`), synthesis failure, fallback, reply ended (heard / text-only:reason, with ms). **Why Qwen synthesis missed its deadline on the Mac is still unknown**; round 2 records it (R.3 and A4 export these diagnostics).

**CORR-02 — Check Readiness.** `taiReadiness.ts` + `TaiReadinessCheck` (usage rail, above Background presence). Per mode it starts LocAI Senses/Voice only if not already running (`/tai/native/ensure`), launches Qwen if not loaded (reports *warming* past its deadline; loading continues), asks Apple Intelligence for availability (no session opened), warms the selected Qwen voice, and reads (never grants) calendar consent. Every step is bounded. The report states its guarantees: microphone not opened, conversation not started, consent not changed, cloud not contacted. `ensureVoiceWarm` is now the one shared warm path (concurrent callers share one request): the voice menu, LocAI start, session start and each turn reuse it.

**CORR-03 — typed composer.** `controller.submitTyped()` returns `accepted` (turn recorded and handed to a live responder) or `blocked` (with the reason). `controller.start(mode, { capture: false })` connects without acquiring or starting the microphone. `typedTurn.submitTypedTurn` (used by the host): with no session it starts the selected local option (Qwen + Apple, Apple Intelligence, Qwen control, Qwen text, or MacGPT) with no microphone, then sends; paid/Live options are refused with a reason; Notes only records the text as chosen. `useLabComposer` clears the draft only on acceptance, shows "Not sent: … Your text is still here." otherwise, and guards double submission with a ref. Enter, Send, Shift+Enter and slash commands are unchanged. Likely round 1 cause: with no session running the composer recorded typed text as a note (no responder) and cleared it.

**CORR-04 — latency and routing.** `smallTalk()` covers ordinary greetings and check-ins as whole messages ("Hi TAI, how is your day going?") and is checked before the fresh-information words; substantive requests never match. In the hybrid, a turn LocAI's rule recognized as small talk, math, a unit conversion or a definition goes to Apple with `toolScope: 'none'`; the Apple brain refuses any tool call for it before the dispatcher (receipt `out-of-scope`, prompt line "Answer directly"), so a math question can no longer read Projects or the calendar. Pins, cloud preferences and capability authority unchanged; tools are not disabled globally.

**CORR-05 — calendar model-tool path.** `calendarToolRequest()` recognizes clear calendar questions host-first does not read ("What appointments are coming up tomorrow?", "Anything on my plate for tomorrow?", "Am I booked this afternoon?"); the hybrid routes them `calendar` by LocAI's rule, so Apple's calendar tool reads them (held and checked as before) instead of depending on the router model (round 1 B.5: `unknown`). Host-first and the date guard are unchanged.

**CORR-06 — smoke runner (round 2, `SMOKE_ROUND = 2`, new storage key; round 1's results stay under `locai:v6863-smoke:state:v1`).**
- A2.3/A2.4: cloud settings isolated in memory (`setCloudPrefsIsolation`: a damaged record is parsed exactly like a stored one; a save while isolated never touches storage) plus a cloud-transport interception (`setCloudTransportIntercept`, before the shortcut runs; attempts counted). PASS needs no lane run, no attempt, fail-closed settings during the turn and the owner's stored record byte-identical.
- A3.1: only the affected samples (small talk, math, two Qwen turns pinned with "Ask Qwen:"), automatic Apple Cloud off in memory. Each sample is valid only if the intended brain answered (math also with no tools run) and with the session's voice engine; failures carry a cause category (wrong-route, wrong-voice-engine, voice-held, routing, prompt-processing, model-first-token, voice-start-or-other) and route, prompt and Apple first-token times.
- B.2: Blocked unless LocAI Senses is ready; the refusal's cause must be the revoked consent; consent restored in `finally`, restore failure reported.
- B.3: stops at the first turn that does not end cleanly and reports the session state.
- B.4/B.5: `modelToolProof()`: `read: model-tool` + successful `sense.calendar.read` receipt + dispatcher run for `apple-tool-call`. B.5 fails with a cause category (classification, apple-tools-unavailable, authorization-refused, took-host-first, answered-by…) when the tool did not run.
- New section R: R.1 Check Readiness (scripted), R.2 typed composer (owner), R.3 held-voice recovery (scripted; Blocked if the voice was already loaded).
- Every row now carries escalation reason, tool scope and receipts, Apple first-token time, cloud state, delivery, text-only reason, dispatches with requester, and the session state after the turn.

**CORR-07 — settings rail.** `AmbientListeningSetting` (a `CapabilitySwitch` card, wake phrases and time in a fold) renders directly beneath Apple Cloud / Escalate automatically on the local voice cards (`TaiModelSettings` `ambient` slot). `TaiAlwaysOnPanel` keeps Background presence and its reminders, unchanged in behavior. No new styles beyond two list rules for the readiness report. The 390 px cramped sidebar is pre-existing and recorded, not addressed. The bounded light/dark visual check was not run in this container (no screenshot gauntlet, per D-16); it is owner check 8.

**Rewritten tests (each recorded):**

| ID | File / assertion | Why |
|---|---|---|
| R-07 | `live-session/v6863-smoke-panel.ts` (A2.3/A2.4, A3.1, B.4, B.5; R section added) | CORR-04/05/06: settings are isolated, not written (the "settings put back" assertion now asserts "never written"); A3.1 also asserts every sample's route; B.4 may be Unknown when the tool is not proven; B.5 is now classified `calendar` by rule and gets Pass/Fail with a cause (was Pass/Unknown). Every earlier assertion is kept. |
| R-08 | `mounted-ui/tai-always-on-panel.tsx` `v685.m9.always_on_panel_mounted`; `mounted-ui/tai-rail-rehome.tsx` `v6851.e.rail_keeps_live_controls_diagnostics_in_tuning` | CORR-07: the ambient switch moved into `AmbientListeningSetting` (a CapabilitySwitch button, not a checkbox) in the settings rail; the same arming, Hey Ty, disarm, ended-reason and Background presence assertions run on the component that now owns each control. The rail test selects a local option first (Ambient listening appears on the local voice cards; with Notes only or a cloud option selected it is not shown, where before it showed disabled) and asserts the Hey Ty switch is in the settings rail and not duplicated. |
| R-09 | `live-session/tai-voice-yield.ts` `addressed_speech_and_stop_stay_immediate`, `immediate_cutoff_is_the_v685_behaviour` | CORR-01: a finished or interrupted reply is no longer interrupted a second time, so the owner's next reply starts within milliseconds; "the latest reply" could already be the new one when the test looked (trace: `interruption.detected user-speech` on r1, r2 started 4 ms later). The assertions now read the interrupted reply by its id. Same assertions; 3/3 clean runs; the starting commit passes the old form 3/3. |

**New prompts:** none ("Not sent: …" and the readiness report are state, not questions).

**Change-impact ledger (lightweight, D-16; this container, Linux, Node v22.23.4; `npm ci --ignore-scripts` because the onnxruntime-node download was reset by the network; no Swift toolchain in this container):**

| Kind | What | Result |
|---|---|---|
| Executed | Typecheck (`tsc -b`) | exit 0 |
| Executed | Preflight | PREFLIGHT_METADATA_PASS (382) |
| Executed | `check-version`, `check-current-authority` | 6.8.6.3 ✓ · AUTHORITY_PASS |
| Executed | ESLint on every touched source file vs the starting commit | no new errors (TaiAppHost keeps its 14 pre-existing React-compiler errors; #56 unchanged) |
| Executed | New regressions `v6863-r2-corrections.tsx` | 6/6 PASS |
| Executed | Fixture dry run of every round 2 check, `v6863-smoke-panel.ts` (real controller, adapter, hybrid, Qwen worker fixture, launcher) | 8/8 PASS; statuses in STAGE1_SMOKE_HANDOFF.md |
| Executed | Focused sweep: 99 files that import a changed module directly, mount the host through Test Lab, or check the claim/manifest registry | 97 files with every runnable assertion passing after R-08/R-09; 13 assertions in 11 files **blocked by the environment**, not by this change: 11 need `swiftc` (ambient engine, calendar/vision Swift sims, turn-boundary, barge-in, yield engine, screen-geometry, input-choice, scribe, Swift playback, Apple-tools sims) and 2 `git show` commits absent from this shallow clone (v6.8.4.2 handoff tests) |
| Found and fixed | `tai-voice-yield` (R-09), `tai-rail-rehome` (R-08) | see the rewrites above |
| Preserved, not re-run | Gate S round 1's 172-file sweep; the owner's round 1 PASSes (A2.1, A2.2, A.3, B.1, B.2, B.3) | historical evidence |
| Blocked here | Native Swift compile (`VoiceModule.swift` time-pitch), all Swift sims | owner Mac (`npm run tai:native-build`) |
| Owner-only | R.1–R.3, A.2, A4.1–A4.3, A3.1, B.4, B.5, A2.3/A2.4 live, visual check | STAGE1_SMOKE_HANDOFF.md |

Not run, on purpose: the full grid, release suites, `npm test`, screenshots, any paid or cloud call.

## Gate S round 2: owner smoke evidence (Nov 3, 2026), retained as recorded

| Check | Observed disposition | Evidence |
|---|---|---|
| R.1 | **PASS** | Full readiness coordinator, under the observed healthy-state conditions |
| R.2 | **Owner PASS** | Typed composer works; unnecessary contextual clutter observed (simple arithmetic answered after date and memory commentary) |
| B.3 | **Owner PASS** (again) | Calendar dates correct, with the Apple voice |
| B.5 | **PASS** | Genuine `sense.calendar.read:ok` receipt, `modelToolProven: true` |
| A2.3 | **PASS** | No cloud attempts, in-memory isolation, persisted settings untouched; ≈ 52.9 s total, 7.15 s to first audio |
| A2.4 | **PASS** | Zero-egress across three prompts, no cloud attempts, settings untouched; ≈ 57.7 s for one prompt, 9.17 s to first audio. **Finding:** the unrelated sidechain-compression prompt ran `sense.calendar.read` and `projects.files.list` through Apple's local tool path |
| A4.1 | **FAIL** | Zero audible sentences: `outcome: completed`, `totalMs: 9653`, `firstAudioMs: null`, `speech.sentences: 0`, `speech.held: slow-first-audio`, `delivery: text-only`, `appleFallbacks: []`, `readinessAfter: ready`, `activeResponseId: null`. The text-only termination (round 2 CORR-01) worked |
| B.4 | **Owner functional PASS**; formal comparison **UNKNOWN** | Host-first 2,648 ms to first audio (target 2,500 ms). The tool sample: `answeredBy: apple-then-qwen`, no model-tool receipt, `modelToolProven: false`, 7.27 s to first audio |

Not yet established: R.3 held-voice recovery, A.2 saved-voice persistence, A4.2 sentence gaps, A4.3 speeds, the corrected A3.1 benchmark, dark-theme visual parity. Light theme: the owner verified the Ambient listening card (gray card, switch position, beneath Apple Cloud / Escalate automatically).

**Owner-Mac Qwen3-TTS diagnostic** (`LocAI_Qwen_TTS_Diagnostic_20261103_122736.json`, the real worker, fixture off, saved voice `qwen:voice:v-b855d510e42b`, Base 1.7B 8-bit, Apple Silicon 16 GB, Qwen chat **stopped**):

| Measurement | Cold | Warm |
|---|---:|---:|
| Model load | 1,656 ms | 0 ms |
| Worker time to first audio | 1,183 ms | 391 ms |
| Full generation | 2,009 ms | 1,330 ms |
| RTF | 1.20 | 0.69 |

The same report's earlier worker metrics (four completed one-word warm-ups, `chars: 6`) show load 1,452 / 3,684 / 4,411 / 2,201 ms and first audio 948 / 1,047 / 1,852 / 1,923 ms; load + first audio 2,400 / 4,731 / 6,263 / 4,124 ms. It also lists two `held:slow-first-audio` fallbacks with **no** matching metrics, and the model not loaded at the start (`ttsLoadedModel: null`). Simultaneous chat + TTS was not measured.

## Gate S round 3: corrective reissue (Nov 3), CANDIDATE

Base `96c5017cc894cb29dc4883ce9ec1f165d2f2dfc8` (verified HEAD, no divergence). Nothing here ran on a Mac or on Metal/MLX.

### Root-cause ledger

| Finding | Status | Basis |
|---|---|---|
| A held or cancelled synthesis left no timing evidence | **VERIFIED** | Code: a hold aborted the job; the aborted fetch dropped the worker's stream, so only completed jobs were recorded. Owner data: two `held:slow-first-audio` entries, zero metrics for them |
| One held first sentence muted the whole reply | **VERIFIED** | Code: `replyVoice` 'silent' was reply-sticky; A4.1: `sentences: 0` |
| "Ready" meant only "model in memory" | **VERIFIED** | Code: `readiness()` returned ready when `health.loaded` matched; A4.1 `readinessAfter: ready` after a held reply |
| On the owner's Mac a cold load plus the first generation after it usually exceeds the 3 s first-sentence limit | **VERIFIED (measured, standalone)** | Load + first audio > 3,000 ms in 3 of 4 recorded warm-ups; 2,839 ms in the clean cold diagnostic; the first generation after a load is 2.4–4.9× slower to first audio than a warm one (948–1,923 vs 391 ms) |
| The model was not resident when a reply came | **VERIFIED for the diagnostic** | `ttsLoadedModel: null` at its start after earlier syntheses; default idle unload is 10 min (`DEFAULT_IDLE_UNLOAD_MS`) |
| A4.1's first sentence waited behind the warm-up queued at LocAI/session/turn start, or paid the load itself | **HYPOTHESIS** | Consistent with the measurements and the serial queue; A4.1's own receipts were lost, so not proven |
| GPU contention between Qwen chat and Qwen TTS (16 GB) | **HYPOTHESIS, unmeasured** | Receipts now record whether Qwen chat was generating when each job started |
| Cloned-voice reference processing as the cause of the slow first generation | **UNKNOWN** | Not separable from MLX first-run cost with the data held |
| Two different "Check Readiness" actions | **VERIFIED** | Code: composer button → transport `availability()` only; rail button → coordinator |
| Unrelated questions ran calendar and Projects tools | **VERIFIED** | Code: every offered tool was dispatched; only `toolScope: 'none'` turns were gated |
| R.2 date and memory clutter on arithmetic | **VERIFIED** | Code: Apple's prompt always began with the date line and memory was recalled for every turn |
| B.4's tool sample answered without the tool | **HYPOTHESIS** | Code: it ran right after a host-first read of the same day in the same Apple session, whose context already held that read |
| A2.3/A2.4 ≈ 53–58 s totals | **UNKNOWN** | No measured cause; not changed. The relevance gate removes two tool round trips from turns like A2.4's third prompt (effect unmeasured) |

### Changes, before → after

**VOICE-01 — Qwen voice evidence, readiness and continuity** (`locai-tts-service.mjs`, `locai-tts-worker.py`, `locai-tai-services.mjs`, `locai-qwen-service.mjs`, `appleSpeechAdapter.ts`, `voiceReadiness.ts`, `taiReadiness.ts`, `TaiReliabilityCard.tsx`).
- Receipts: before, metrics only for completed jobs. After, every job has a bounded receipt from the moment it is queued: purpose (live, prefetch, warm, preview), voice label, jobs ahead, queue wait, dispatch, model load, worker first audio, first chunk, generation, RTF, peak memory, free memory, whether Qwen chat was generating, outcome (completed, cancelled, failed, abandoned), cancel reason and time, error code; the speech path adds its deadline, when the sentence was due, hold reason and time, audio ready and LocAI Voice's acknowledgement of the first chunk. No words, audio or paths. `GET /tai/tts/status` returns the newest 10; Diagnostics › Reliability & speed shows them with **Copy voice receipts**.
- Cancellation: before, an abort dropped the stream. After, the launcher asks the worker to stop and keeps reading its stream for up to 5 s for the worker's own cancelled metrics (the worker now yields the chunk it already generated before honouring a cancel, so time to first audio survives), and the next queued sentence is sent once the worker has stopped (or after those 5 s), so it cannot reach a worker still finishing the cancelled job (which answers busy; possible in code, not observed on the Mac).
- Held sentences: before, the job was cancelled and the reply stayed silent. After, the sentence is shown as text (unchanged events), its synthesis finishes in the background with its audio discarded (bounded at 20 s; interrupt and stop still cancel it), and the reply's later sentences speak in the same Qwen voice when their audio is ready. Apple stands in only with the owner's existing opt-in, which stays reply-sticky.
- Readiness: before, ready = model loaded. After, ready = model loaded + a successful synthesis in this voice within the idle window with first audio ≤ the owner's limit (evidence returned); `loaded` (not ready) and `slow` are new states; `warm()` synthesizes a test phrase when the voice is loaded but unheard.
- Not changed, on purpose: the 3 s first-sentence limit, the model, voice quality, runtime, idle unload.

**READY-01 — one Check Readiness** (`TaiAppHost.tsx`, `TaiReadinessCheck.tsx`, `taiReadiness.ts`, `TaiConversation.tsx`). Before: two same-named actions. After: the composer button runs `checkTaiReadiness` for the option it shows, with that option's own availability as one more part ("Selected option"); the composer status and the rail show the same report; the rail's button is gone; a failed check shows "Check failed" with its reason (it could stay on "checking" before this was caught in qualification). Guarantees unchanged. The R.1 smoke presses that button.

**TOOLS-01 — least privilege** (`capabilities/toolRelevance.ts`, `appleBrain.ts`, `hybridBrain.ts`, `memory/withMemory.ts`, `router.ts`). Before: any offered tool ran when Apple's model called it. After: `sense.calendar.read`, `projects.files.list` and `sense.spotlight.search` run only when the turn is about that data; otherwise the call is refused before the dispatcher (receipt `not-relevant`) and the prompt says to answer directly. The route records `toolEligibility` (capability, eligible, rule-name reason; no words or data). A calendar question LocAI routes to Apple's tool carries `toolFocus: 'calendar'` (only that tool; "read the calendar now; earlier turns may be out of date"). Simple turns (small talk, arithmetic, unit conversion, definition) recall no memory and carry no date line. B.5's path, host-first and the dispatcher are unchanged.

**B4-01 — honest B.4.** The tool sample runs first, then host-first; each sample is classified separately (host-first read, Apple called the tool, Apple answered without it, fallback answered, first audio measurable). A comparison is reported only with a proven tool receipt. A2.4 gains a separate `leastPrivilege` fact (its third prompt is round 2's sidechain trigger); its egress verdict is unchanged. Smoke round 3 (`SMOKE_ROUND = 3`, key `locai:v6863-smoke:state:r3`; rounds 1 and 2 keep theirs). A4.1/A4.2/R.3 export the voice receipts. R.3 passes with a held sentence shown as text, no Apple voice, the session released and a second turn answered; later sentences may now be heard.

### Flagged to the owner (a rule that blocks a clean fix)

The measured cold path (load 1.5–4.4 s plus a first generation of 0.9–1.9 s) does not fit the 3 s first-sentence limit, and the directive forbids raising that limit blindly. This reissue makes a miss visible (receipts) and recoverable (the rest of the reply speaks in Qwen), but cannot promise "first sentence in Qwen, 5 of 5, after a cold start" while a reply can arrive before the voice is loaded and verified. Once the round 3 receipts show where the time goes, the remaining choice is the owner's: for example, a longer first-sentence wait only while a load is demonstrably in progress, or a longer idle-unload time. Nothing here decides it.

### Qualification (one focused pass; this container, Linux, Node v22; no Swift toolchain)

| Kind | What | Result |
|---|---|---|
| Executed | Typecheck | exit 0 |
| Executed | Preflight · `check-version` · `check-current-authority` | PREFLIGHT_METADATA_PASS (383) · 6.8.6.3 ✓ · AUTHORITY_PASS |
| Executed | ESLint on every touched file vs `96c5017` | no new errors (same counts in every pre-existing file) |
| Regression files (3) | **new** `live-session/v6863-r3-corrections.tsx` | 5/5 PASS |
| | **changed** `live-session/v6863-voice.ts` `v6863.voice.wait_mode_holds_reply_never_apple` (R-10) | 6/6 PASS |
| | unchanged `live-session/v6863-smoke-panel.ts` (round 3 dry run) | 8/8 PASS |
| Executed, unchanged files, once | Directly change-impacted: `v6863-r2-corrections`, `mounted-ui/tai-void-composer`, `mounted-ui/tai-model-cards`, `v6861-tts-runtime`, `-preview-path`, `-discovery`, `-playback`, `mounted-ui/v6861-voice-studio`, `v6862-apple-tools`, `v6862-gate-s-r2`, `-r3`, `-r4`, `tai-apple-brain`, `tai-spotlight-conductor`, `tai-memory` | every runnable assertion PASS; 2 assertions **blocked by the environment** (`swiftc` missing: Swift playback, Apple-tools sim), as in round 2 |
| Found and fixed in qualification | `tai-void-composer`: a readiness check that threw left the composer on "checking" | coordinator tolerates a consent reply without capabilities; the host clears "checking" and shows the failure |
| Not run, on purpose | Full grid, the 99-file sweep, release suites, screenshots, accepted owner smokes without a change dependency, anything paid or cloud | — |
| Blocked here | Metal/MLX, real Qwen audio, native macOS audio, Swift | owner Mac |

**R-10** (`v6863-voice.ts`, `wait_mode_holds_reply_never_apple`): asserted the reply-sticky silence the owner ruled out (D-21). Same setup; it now asserts the held sentence is shown, unspoken and never Apple, that its job completed with a receipt (hold reason, deadline, load, first audio, queue wait), and that the reply's next sentence is spoken in the same Qwen voice.

Dry-run statuses (fixtures prove nothing about the Mac): R.1 Needs owner look, R.2 Needs owner look, R.3 Blocked (voice already warm), A.1 Pass, A.2 Needs owner look, A.3 Pass, A2.1–A2.4 Pass, A3.1 Pass, A4.1/A4.2 Pass, A4.3 Needs owner look, B.1 Needs owner look, B.2 Pass, B.3 Needs owner look, **B.4 Fail, B.5 Pass**. The fixture Apple twin calls `calendar_read` whenever its prompt contains "calendar", and the new calendar-focus line does; so B.5's fixture Pass reflects that wording, and B.4's Fail is a fixture timing comparison. Neither says anything about Apple's model on macOS.

## Stage 2 authorization (Nov 3, 2026)

Owner directive "Stage 2 Builder Resume": PROCEED from `77ffbed79ac939bebf10de5f9aa4528184c58a97` (verified as the branch HEAD at resume; the local clone was behind and was fast-forwarded, no divergence). Order: V → C → M → T → D0 → D, then STOP for owner C/D0/D validation. Excluded: Stage 3 (Gates F, G, H), App Intents, new readers, public exposure, release packaging, removing the smoke panel.

### Stage 1 register at Stage 2 start (accepted evidence kept; nothing below is re-run without a change dependency)

| Check | Disposition | Basis |
|---|---|---|
| A2.1, A2.2, A.3, B.1, B.2, B.3 | **PASS** | Round 1 owner Mac |
| R.1, A2.3, A2.4, B.5 | **PASS** | Rounds 2–3 owner Mac |
| R.2 | **PASS**, minor response-quality follow-up | Round 2 |
| B.4 | **PASS** | Round 3 receipt: model-tool 3,645 ms first audio / 10,704 ms total (`sense.calendar.read:ok`, `modelToolProven: true`); host-first 1,553 / 7,993 ms (`read: host-first`, Apple answered); both audible, both returned to listening |
| A4.1 strict | **FAILED** (kept) | Qwen first sentence missed its deadline; see D-25 for the operational criterion |
| Apple fallback (owner-authorized) | **Operationally demonstrated** | Round 3: Daniel (Enhanced) spoke a reply after a Qwen first-audio miss |
| Qwen cold/contended synthesis reliability | **Unresolved** | Receipts below; GPU contention and cloned-voice preprocessing remain hypotheses |
| R.3, A4.2, A4.3, A.2, A3.1, dark-theme Ambient Listening parity, one natural calendar read + one natural Projects read after the relevance gate | **CARRIED FORWARD / not established** | Recheck only what Stage 2 work affects; dark-theme parity folds into Gate C owner review |

## Stage 2 checkpoint V — Qwen3-TTS scheduling, cancellation and queue recovery (TTS-SCHED-01)

### Owner-Mac receipts (current candidate), kept as supplied

| Job | Queue wait | Worker first audio | Outcome |
|---|---:|---:|---|
| `tts-2` | 0 ms | 12,229 ms | Held; not heard |
| `tts-3` | 13,774 ms | 677 ms | Held behind first sentence |
| `tts-4` | 0 ms | 3,418 ms | Held |
| `tts-5` | 4,572 ms | 1,998 ms | Held behind first sentence |

All four generated audio, after their deadlines. Both first sentences had `loadMs: 0`. With the Apple fallback on: `tts-8` missed its 1,500 ms limit, Apple spoke, the Qwen job took ≈ 6.5 s to finish cancelling, and the prefetched `tts-9`/`tts-10` failed `busy: One generation at a time.`

### Root-cause ledger

| Finding | Status | Basis |
|---|---|---|
| A cancel reached the worker only **between streamed chunks**; a slow first chunk could not be interrupted | **VERIFIED (source)** | `MlxAudioRuntime.generate` checked `cancel` after each yielded chunk; tts-2's first chunk took 12.2 s |
| After 5 s (`CANCEL_DRAIN_MS`) the launcher dropped the stream and let the queue move **while the worker still ran**, so the next job met `busy` | **VERIFIED (source + reproduced)** | `createWorkerBackend.synthesize`; the pre-fix service reproduces `failed · busy · One generation at a time.` with a 6.5 s chunk-only stop (this container, fake model) |
| A held sentence's background synthesis (D-21) **blocked the serial queue** for later sentences | **VERIFIED (source + receipts)** | tts-3 13,774 ms and tts-5 4,572 ms queue waits, first audio 677 / 1,998 ms |
| Prefetches ignored their reply's lifecycle (Apple took the reply; reply ended; a newer reply started) | **VERIFIED (source)** | `ttsPrefetch` dropped `replyId`; nothing cancelled them; tts-9/tts-10 |
| "First of the reply" meant "nothing heard yet", so a held first sentence made the second count as first (second warming chip, wrong receipt) | **VERIFIED (source)** | `heardReplies` used for both |
| In Apple mode a later sentence of a reply **already heard in Qwen** could switch to Apple | **VERIFIED (source)** | `fallback()` did not check `heardReplies` |
| A late `/cancel` could stop the **next** job (one shared Event) | **VERIFIED (source), not observed** | worker `/cancel` set the global flag |
| Diagnostics reported the **selected** engine as the one that spoke | **VERIFIED (source)** | `speechPlayback.engine` = `isQwenVoice(voiceId)` |
| Why tts-2 took 12.2 s and tts-4 3.4 s to first audio with the model loaded | **UNKNOWN** | Not separable from these receipts; GPU contention with Qwen chat and cloned-voice preprocessing stay HYPOTHESES. The receipts already record `qwenChatActiveAtStart` and free memory |

### Changes (narrow; Round 3 instrumentation kept)

- **Worker** (`locai-tts-worker.py`): pinned mlx-audio 0.5.9 samples every codec step through the instance method `_sample_token` (ICL clone, CustomVoice and VoiceDesign loops, read from the wheel). For each generation only, the worker wraps that method on the model instance; once cancelled it raises a private signal, so the job stops at the next step (~80 ms of audio). The wrapper is removed when the generation ends; without the method the chunk check is kept. `cancelGranularity` and `cancelToStopMs` go into the metrics. `/cancel {jobId}` stops only the named job.
- **Launcher worker backend** (`locai-tts-service.mjs`): the cancel names its job. If the 5 s drain gives up, the job does not release the queue until the worker reports idle (bounded 10 s). A dispatch that still meets `busy` waits for idle once (bounded 4 s) instead of failing. Receipts gain `drainMs`, `drainGaveUp`, `workerIdleAfterDrain`, `busyAtDispatch`/`busyWaitMs`, `cancelGranularity`, `workerCancelToStopMs`. A warm-up still **waiting** in the queue yields to a live or prefetched sentence. `queueState()` is new.
- **Speech path** (`locai-tai-services.mjs`):
  - A held sentence yields the worker as soon as another sentence waits (D-26).
  - `ttsPrefetch` carries `replyId`. No prefetch is started for a reply Apple took or that ended. Unclaimed prefetches are cancelled when Apple takes the reply (`reply-apple`), when it ends (`replyEnd` → `reply-ended`) and when a newer reply speaks (`stale-reply`).
  - "First of the reply" is the first sentence to come due, heard or held.
  - Apple only while nothing of the reply was heard in Qwen (D-27). Prefetch eviction never evicts a sentence being played.
  - Receipts and `ttsFallback` carry `spokenBy` (`qwen` / `apple` / `text-only`), `fallbackAtMs`, `fallbackReason`, `appleRefused`, `yieldedTo` and `replyHeardBefore`.
- **Browser** (`appleSpeechAdapter.ts`, `sessionProtocol.ts`, `TaiReliabilityCard.tsx`): prefetch sends `replyId` and stops once Apple took the reply. `speechPlayback` adds `selectedEngine`, `spokenBy` (`qwen`, `apple-fallback`, `apple`, `none`, from LocAI Voice's own `generated` flag) and `appleFallback {reason, atMs}`. Diagnostics › Reliability & speed shows "Spoken by" per reply and the scheduling facts per receipt.
- **Not changed:** the 1,500 ms first-audio limit, the 3 s warm wait, `appleWhileWarming` / `fallbackAppleVoice` and their selector, the model, idle unload, native playback acknowledgement and session termination (`finishReply`, `response.text-only`).

### Qualification (one focused pass; Linux container, Node v22.23.4, Python 3; no Metal/MLX, no Swift)

| Kind | What | Result |
|---|---|---|
| Regression (new) | `live-session/v6863-tts-scheduling.ts` + support `tests/support/tts-worker-sched.py`. Uses the production worker process and `MlxAudioRuntime.generate` with a fake model shaped like mlx-audio's loop | **5/5 PASS** |
| Reproduction | The same 6.5 s chunk-only stop against the pre-fix `locai-tts-service.mjs` (`git show 77ffbed`) | next job `failed · busy · One generation at a time.`. This is the owner's tts-9/tts-10 |
| Directly impacted, unchanged | `v6863-voice.ts`, `v6863-r3-corrections.tsx`, and `v6861-tts-host.ts` (worker HTTP contract, legacy `/cancel {}`; added because the worker changed) | 6/6, 5/5, 3/3 PASS; no rewrites |
| Static | Typecheck · preflight · check-version · authority · ESLint on touched files vs `77ffbed` | exit 0 · PREFLIGHT_METADATA_PASS · 6.8.6.3 ✓ · AUTHORITY_PASS · no new errors |
| Not run, on purpose | Full grid, broad sweeps, accepted Stage 1 smokes, anything paid | — |
| Owner Mac (pending) | A4 with the fallback on and off: no `busy` failures, no lost or blocked replies; receipts show `cancelGranularity: codec-step` and short `drainMs` | **PENDING** |

**Open:** Qwen's slow first audio on the Mac (12.2 s / 3.4 s with the model loaded) is unexplained (UNKNOWN). This checkpoint makes a miss stop blocking the speech that follows. It does not make Qwen faster.

## Stage 2 Gate C — Test Lab navigation consolidation (§5)

**Header pills (one row, one selected state):** TAI Companion · TAI Voice · What TAI can do · TAI Activity · TAI Diagnostics · Native capabilities.

- **TAI Tuning retired.** Its areas are now header pills that open the same settings slot (`TaiTuningWorkspace`, area chosen by the pill through `facts.settingsArea`). The in-view area row and the "Senses" / "Intelligence" *planned* placeholder pills are removed.
- **TAI Voice** is the voice home: voice calibration, interruption policy, **Voice engines** (moved here from the siderail fold, one component), voice delivery ("How TAI speaks", speed, warm wait, Apple fallback) and the voice studio. Preferences use the same stores (`ttsPrefs`, `voicePrefs`); no new settings.
- **Personality pill removed.** The style is chosen from the siderail's existing *Conversation style* fold (`behaviorEditor` → `TaiPersonalityPanel`, unchanged).
- **Appearance pill removed.** The saved-appearance file view (`TaiAppearancePanel`, same store `.locai/tai/preferences/appearance.json`) is now a *Saved appearance* fold inside the TAI Experiment left pane's *Visualization & advanced graphics*, beside Save appearance. It mounts, and reads the file, only when opened, as before. No data migration is needed: same component, same file, same browser copy.
- **Native capabilities moved from Decision Lab, not copied.** It is the one `NativeCapabilitiesLab` component and the one consent ledger, mounted in Test Lab. Decision Lab's "Native capabilities" view keeps a link ("Open Native capabilities in Test Lab") and the Apple probe and benchmarks, which compare models. Copy that pointed to "Decision Lab → Native capabilities" now says "Test Lab → Native capabilities" (resolver, capability view, Spotlight hint, Qwen conductor evidence line, smoke B.1 instructions).
- **Deep links and saved navigation:** a turn's verification chip opens the TAI Activity pill; the rail's status line opens TAI Diagnostics. The last Test Lab view is saved per browser (`test-lab:view:v1`, storage failures ignored). Retired ids (`tai-tuning`, `tai-personality`, `tai-appearance`) map to TAI Voice; unknown ids keep the default. The experiments store is unchanged.
- **Layout:** the Test Lab pill row never wraps. It scrolls inside itself and never widens the page. Scoped to Test Lab; other pages' header navs are unchanged. There is no animation, so reduced motion is unaffected.
- **Unchanged:** Background Presence (Stage 3 Gate G), the temporary smoke panel, permanent voice diagnostics, every consent and capability authority.

**Rewritten tests (each records the old Tuning navigation the gate retires; every product assertion kept):**

| ID | File / assertion | Why |
|---|---|---|
| R-11 | `mounted-ui/tai-tuning-workspace.tsx` `v685.tuning.one_tai_two_views` | The header lists the six pills (was TAI Companion, TAI Tuning). It now also asserts one selected pill and no placeholders. Calibration is reached by TAI Voice; the one-TAI, no-remount, draft-survives and rail assertions are unchanged |
| R-12 | `mounted-ui/tai-companion.tsx` `v681.tai.test_lab_integration` | The tab ids and names are the six pills (was `[…, 'tai-tuning']`) |
| R-13 | `mounted-ui/tai-rail-rehome.tsx` `rail_keeps_live_controls_diagnostics_in_tuning`, `model_judgement_lives_in_decision_lab` | Areas are switched by header pills, not in-view buttons, and there is no second area row. Decision Lab links to Native capabilities instead of mounting it; Apple probe and benchmarks are still there, once |
| R-14 | `mounted-ui/tai-appearance-save.tsx` `tuning_appearance_restores_from_the_file_and_steps_back` | The file view opens from the left pane's *Saved appearance* fold (was TAI Tuning → Appearance). It now also asserts that nothing is read while the fold is closed. Restore and step-back are unchanged |
| R-15 | `mounted-ui/v6854-composer-safety.tsx` `real_session_emergency_stop_and_diagnostics` | Clicks the TAI Diagnostics pill (was TAI Tuning, then the Diagnostics area) |

**Qualification (one focused pass; change impact: every test that mounts Test Lab navigation, the appearance view, Native capabilities or Decision Lab's view).**

| Kind | What | Result |
|---|---|---|
| New | `mounted-ui/v6863-test-lab-nav.tsx` (claim `v6863.c_test_lab_nav`) | 3/3 PASS |
| Impacted | 13 files that reference the old navigation: `tai-voice-tuning`, `v6853-personality`, `tai-vision-turn-evidence`, `taui-stage`, `v6854-composer-safety`, `v6853-composer-action`, `v6854-test-lab-header`, `native-capabilities-lab`, `tai-tuning-workspace`, `tai-companion`, `tai-rail-rehome`, `tai-appearance-save`, `tai-vision-evidence` | First run: 8 pass, 5 fail on the retired navigation only. After R-11–R-15: all 13 pass |
| Static | Typecheck · preflight · claim registry (`plan-intent`) · ESLint on touched sources vs the checkpoint V commit | exit 0 · PREFLIGHT_METADATA_PASS · PASS · no new errors |
| **Not done here** | Real browser screenshots at 1440 / 800 / 390 px, light/dark, reduced motion; dark-theme Ambient Listening parity (carried from Stage 1) | **Owner visual check PENDING** (handoff C.1–C.4) |

## Stage 2 checkpoint M — Apple Silicon native preflight (reusable)

- **Workflow:** `.github/workflows/native-preflight-macos.yml`. It is separate from, and does not change, the full-grid qualification workflows.
- **Trigger and runner:** `workflow_dispatch` only, with inputs `sha` (exact 40-hex, refused otherwise) and `checks` (an allowlisted comma list; default `build,playback-sim,apple-tools-sim`, the checks this build's native changes touch: `VoiceModule.swift` time-pitch and the Apple-tools path). It runs on `macos-15` with `arm64` asserted. The checkout must equal `sha`. It records identity (commit, tree, runner image, macOS, Xcode, SDK, Swift, Node).
- **Results and evidence:** every check is recorded as PASS / FAIL / NOT_RUN with its exit code and seconds. Logs, the build report, `results.json` and `SUMMARY.md` are uploaded on success or failure. The run fails unless every requested check passed.
- **Limits:** 25-minute ceiling, one job, no dependency install (the native scripts use Node built-ins), no secrets, read-only token, no provider or model calls, no push/schedule/PR trigger. Concurrency cancels a duplicate run for the same commit.
- **Meaning:** a PASS means the sources compiled, were signed ad-hoc and the named simulations' bookkeeping was correct on a hosted runner. It is **not** real-Mac integration, audio, permission or Apple Intelligence acceptance, and not release qualification. The runner has no owner models, signing identity, microphone or calendar permissions.
- **First run: BLOCKED, not run.** Dispatching it on `claude/elegant-bell-w7ohxz` (sha `75e2d1d`) returned `404 Not Found` from `POST /actions/workflows/native-preflight-macos.yml/dispatches`, because GitHub only dispatches workflows whose file is on the default branch. Merging to `main` is outside this session's authority. It was not retried, and no push trigger was added to get around it.
- **Owner action to unblock:** land only this workflow file on `main`, then run *Actions → Native preflight (Apple Silicon macOS) → Run workflow* with the candidate SHA. You can choose to merge it; I won't. Until then, `npm run tai:native-build` on the Mac remains the native compile evidence (VoiceModule.swift has still been compiled only there, if at all).

## Stage 2 Gate D0 — launcher ingress boundary (audit A02, §6.0): security verdict **PASS (fixture-free, Linux)**

- **One boundary before every route** (`scripts/launcher-boundary.mjs` → `ingressDecision`, called first in `dev-local.mjs`'s single server, before GitHub routes and everything else):
  1. Loopback `Host` on the launcher's port (or no port), which defeats DNS rebinding.
  2. Loopback `Origin` when present; `null` and malformed are refused.
  3. No remote-forwarding markers: `Tailscale-User-*`, `Tailscale-Funnel-Request`, `Forwarded`, and `X-Forwarded-For` / `X-Real-IP` / `X-Forwarded-Host` that are not loopback. The local launcher is never reached remotely, and a forwarded request never gets local authority.
  4. The LocAI client credential `X-LocAI-Client: locai-app`.
  5. `OPTIONS` is refused with no CORS grant.
- **Unchanged and still applied afterwards:** route-specific checks (`guardRequest`, POST-only, body caps, owner approvals).
- **`/bench/input`** reads only approved inputs: staged Bench inputs (`.locai/bench-inputs/`) and committed `docs/build-contract/` documents. The path is resolved with `realpath` (no symlink or `..` escape), must be a regular file of type `.md` / `.txt` / `.json`, and at most 4 MB. Before this, it read any text file in the LocAI tree, including `.locai/` stores.
- **Browser:** `installLauncherCredential()` (in `src/main.tsx`) adds the credential to same-origin `/launcher/…` requests only, never another host. The older callers (`/status`, `/launch`, `/repo`, `/bench`, `/heal`, `/workspace`, `/dependency`, `/source`) did not send it.
- **Trust model (stated, not changed):** the credential is not a secret. A local process running as the owner can send it, as it could already read the owner's files. What the boundary guarantees: a web page, a rebinding hostname or a forwarded remote request cannot use the launcher.
- **Bind:** still `127.0.0.1:8890`. A test-only `LOCAI_LAUNCHER_TEST_PORT` + `LOCAI_LAUNCHER_ONLY=1` lets the security tests start the real launcher without Vite; it is never set in normal use.
- **Known impact:** a page served from a non-loopback origin (for example the hosted sandbox preview, `dev:sandbox` on `0.0.0.0:8080`) can no longer use the launcher. That is the intended effect.

**Mandatory security tests** (`storage-integrity/v6863-launcher-boundary.ts`, the real launcher process; claim `v6863.d0_launcher_boundary`):

| # | Contract | Result |
|---|---|---|
| 1 | Canary outside approved inputs unreadable: `.locai/` file, `../` outside the tree, absolute path, symlink inside `bench-inputs` pointing out, `package.json`, the consent store, `docs/build-contract/../../` | **PASS** (canary never returned) |
| 2 | Foreign Host (`evil.example`, `127.0.0.1.nip.io`, a `*.ts.net` name, wrong port) and foreign / opaque / malformed Origin refused on 12 route families | **PASS** |
| 3 | Missing / wrong / empty credential refused, on GET and on a mutating legacy route | **PASS** |
| 4 | Forged `Tailscale-User-Login` / `-Name`, `Tailscale-Funnel-Request`, `Forwarded`, non-loopback `X-Forwarded-For` / `X-Real-IP` / `X-Forwarded-Host` never establish authority | **PASS** |
| 5 | Local workflows: direct, Vite-proxy-shaped and preview-origin requests; Bench intake → read-back; a committed plan reads back | **PASS** |
| 6 | Remote routes cannot escape their allowlist | covered in Gate D (`v6863.d_remote_tai`); the main launcher refuses all forwarded traffic |
| + | CORS preflight refused with no grant; the boundary runs before the first route; one server; loopback bind; the client shim is scoped | **PASS** |

**Impacted, re-run once:** `live-session/v6861-dev-startup.ts` and `storage-integrity/repository-intelligence.ts` (they read or run `dev-local.mjs`) both pass. The first run failed because my test-port line changed the literal `const LAUNCHER_PORT = 8890;` that `v6861-dev-startup` rewrites. The literal is restored, the test port has its own constant, and no test was rewritten. Typecheck 0 · preflight PASS · no new ESLint errors.

**This is not proof of production proxy identity behavior.** How Tailscale Serve presents requests on the owner's Mac is in TAILSCALE_PROBE.md (unverified).

## Stage 2 Gate D — Remote TAI over Tailscale (§6.1–§6.4), CANDIDATE

**Transport (D-14 decided, D-28):** Tailscale Serve over the private tailnet. The owner runs `tailscale serve --bg --https=443 http://127.0.0.1:8891`; the syntax is VERIFY against their Tailscale version. LocAI binds loopback only and never runs Tailscale. No Funnel.

**Architecture (D-28):**

- **Separate listener.** Remote TAI has its own loopback listener (`scripts/remote/remote-tai.mjs`, 127.0.0.1:8891). It exists only while Remote access is on, and it serves only the code-declared `REMOTE_ROUTES`, all under `/remote`.
- **Main launcher refuses forwarded traffic.** D0 refuses all forwarded traffic on the main launcher, so arriving on loopback never means "the owner at the Mac".
- **Two factors on every request:**
  1. `Tailscale-User-Login` equal to the owner's configured login. The listener cannot be turned on without that login.
  2. A paired device credential (`Authorization: Bearer`, 256-bit, stored as a SHA-256 hash in `.locai/tai/remote/state.json`, mode 600, revocable, 120 requests/min/device).
- **Exceptions:** the page and the pairing call need only the owner login plus a one-time 8-character code shown on the Mac (5 minutes, 5 attempts, 5 pairings per 10 minutes).
- **Same-origin only.** A non-matching `Origin` and any `Tailscale-Funnel-Request` are refused.
- **Not relying on the unverified fact.** LocAI does not rely on Serve stripping forged headers (TAILSCALE_PROBE.md).

**No new execution path (D-29):**

- **The relay.** TAI's controller lives in the Mac's LocAI window. The relay (`src/utils/tai/remote/remoteRelay.ts`, started by `TaiAppHost`) long-polls the local guarded `/tai/remote/inbox` and submits each remote message through `submitTypedTurn`, the same path as the composer: the selected local option may start with no microphone, and paid/Live options keep their own Start. It returns TAI's reply text.
- **Stop has its own channel** (`/tai/remote/stop`). It is watched independently of the turn queue, so it interrupts the turn in progress. The first design queued Stop behind the turn; the test caught it and it was fixed.
- **The remote turn context** (`remoteContext.ts`), read by the dispatcher (the one execution point):
  - every dispatch and Activity entry records `origin: remote:<device>`; local runs record `local`. `why.origin` was added to the activity store sanitizer and client type.
  - `sense.look` (screen/camera) is refused for remote turns unless the owner turns on "Let remote requests look at this Mac". When on, it is still asked every time, on the phone.
  - an approval the policy requires goes to the phone: exact arguments, read-only (no edits), time-bounded (5 minutes, no answer is a decline), recorded as "owner on <device>". Nothing is auto-approved.
  - spend stays impossible, Zero-egress still applies, and requester rules are unchanged.

**Remote v1 surface (`scripts/remote/remote-page.mjs`):**

- One self-contained page with no external resources. CSP `default-src 'none'`, same-origin connect only. Light/dark, reduced motion.
- **Features:** text conversation (iOS dictation from the keyboard); optional "Speak replies on this phone" (the phone's own voices, off by default); pending approvals with Approve/Decline; TAI Activity with origin and approver; a capability summary (published by the Mac relay); Stop; devices with Remove; "Turn off remote access" (kill switch: closes the listener and records `killedAt`).
- **Label:** a "Mac look-senses ON" notice whenever the owner allowed them.
- **Mac controls:** Test Lab → Native capabilities → **Remote access** (`TaiRemoteAccessPanel.tsx`). It has the master switch, owner login, Pair a device, devices with last seen and Remove, the look-senses switch, and Serve instructions. Designed so a later "Ask TAI" shortcut (Stage 3 Gate F) can call `/remote/api/say` + `/remote/api/turn` with a device credential. Not built here.

**Excluded, as directed:** Stage 3 (Shortcuts, triggers, background-presence consolidation, morning brief, Gate H, smoke panel removal), App Intents, new readers, public exposure, release packaging.

**Tests (claim `v6863.d_remote_tai`):** `live-session/v6863-remote-tai.ts` runs the real launcher process with its Remote listener, the real relay module and the real dispatcher; TAI's responder is a scripted stand-in. **10/10 PASS:**

- off by default, and off denies (no listener; cannot enable without the owner login; the main launcher refuses forwarded control requests);
- non-owner / missing identity denied; a forged owner header alone opens nothing; unpaired credential, Funnel and cross-origin denied; the page carries its CSP;
- pairing is one-time, needs the owner identity, and stores only a hash;
- 12 escape attempts (launcher routes, `..`, `%2e%2e`, `//`, unlisted `/remote/api/*`, wrong methods) all 404;
- a paired device converses through the typed path, with remote origin;
- the approval round trip (approve runs once with "owner on <device>" provenance; decline runs nothing; a local run records `local`);
- look-senses refused remotely, then allowed by the owner and approved on the phone;
- Stop reaches TAI while the turn runs (under 3 s; the stand-in reply ends only on Stop);
- a revoked device is refused at once; the rate limit; the kill switch closes the listener;
- static: loopback bind, never runs Tailscale or anything else, the page loads nothing external, every route is under `/remote`.

During development the look test first passed **vacuously**: with look-senses allowed, the look still waits for approval and the test did not answer it. It now answers the approval and requires `look: ran`.

**Not evidence of:** Tailscale Serve's request presentation, iPhone Safari, cellular, Mac speech during remote turns, or anything on the owner's Mac. Owner steps D.1–D.10 are in STAGE2_HANDOFF.md.

| ID | Decision |
|---|---|
| D-28 | Remote TAI: Tailscale Serve → a separate loopback listener (8891), only while on, with a code-declared allowlist. Owner tailnet login AND a paired device credential on every request. The identity header is a second factor, never sufficient. |
| D-29 | Remote turns are typed turns run by the Mac's relay through the same controller and governed dispatcher. The dispatcher's remote context adds provenance, the look-senses rule and phone approvals. Stop has its own channel. |

### Gate D qualification (one focused pass, change impact; Linux, Node v22.23.4; no Swift, no Mac)

| Kind | What | Result |
|---|---|---|
| New | `live-session/v6863-remote-tai.ts` | **10/10 PASS** |
| Impacted (they import the dispatcher, phase 2, the activity store, `typedTurn`, or mount the host that now starts the relay) | `v6862-apple-tools`, `v6862-dispatch`, `v6862-gate-s-r1/-r2/-r3`, `v6862-tool-cards`, `v6862-verification`, `v6863-hardening`, `v6863-r2-corrections`, `v6863-r3-corrections`, `v6863-reads`, `v6863-smoke-panel`, `v6862-capability-surfaces`, `v6862-activity-ledger`, `v6863-test-lab-nav`, `v6854-composer-safety`. Doc checks for the edited handoffs: `owner-plan-authority`, `v6842-engineering-handoff`, `v6821-claim-traceability`, `plan-intent` | All pass except as follows |
| Found and fixed here | `v6854-composer-safety` did not finish: against a test fetch mock that answered every path with a generic 200, the relay's inbox loop **spun** | The relay now waits unless it gets a real long-poll answer (an `enabled` flag; back in under 1 s with nothing → 1 s pause), and its timers never keep a process alive. Rerun: PASS |
| Found and fixed here | `v6863-test-lab-nav`: the Remote access panel **crashed** on a state answer without `devices` | The panel validates the answer and shows a plain error instead. Rerun: PASS |
| **Blocked by the environment** (same as rounds 2–3; not this change) | `v6862-apple-tools` `apple_tools_sim` (`swiftc` missing); `v6842-engineering-handoff` (`git show` of a commit absent from this shallow clone) | BLOCKED |
| **Pre-existing failures, verified at the untouched checkpoint `77ffbed`** (git worktree; identical failures) | `v6862-dispatch` `v6862.b.wrappers_through_dispatcher` (expects `memory.recall` for a bare "hello"); `v6863-reads` `v6863.host.read_before_model_streams_and_is_guarded` (event title missing from the asserted prompt text) | **FAIL, carried forward as TEST-R3-01.** Consistent with round 3's TOOLS-01 (simple turns recall no memory; prompt changes), whose round 3 pass did not include these two files. Not repaired here: no legacy repair campaign outside the changed contracts. The owner decides whether a bounded follow-up rewrites them (each would be a recorded R-ID) |
| Static | Typecheck · preflight · check-version · authority · ESLint (new files clean; touched files no new errors: TaiAppHost 14 = 14, dev-local 1 = 1) | exit 0 · PASS · 6.8.6.3 ✓ · AUTHORITY_PASS |
| Not run, on purpose | Full grid, release suites, broad sweeps, paid calls, screenshots | — |


## Stage 2 owner live acceptance (Nov 4, 2026)

The owner tested Remote TAI on the real Mac mini and iPhone over cellular, through private Tailscale Serve. Results as supplied (they supersede the Stage 2 handoff's PENDING labels; the Stage 2 records above are not rewritten):

| Check | Owner disposition |
|---|---|
| D.1 loopback listener | PASS |
| D.2 private Serve | PASS |
| D.3 iPhone cellular pairing | PASS |
| D.4 typed + keyboard dictation | PASS |
| D.5 remote calendar create/approval | **BLOCKED / FUNCTIONAL FAIL**: a five-minute test event on Nov 5, 2026 at 2 PM was acknowledged by TAI, but no approval card appeared (phone or Mac) and nothing was written |
| D.6 remote Stop | PASS |
| D.7 identity / device / forged header | PASS: no identity → 403 `identity`; owner identity, no credential → 401 `device`; wrong identity → 403 `identity`; forged identity through real Serve, no credential → 401 `device` |
| D.8 remote screen refusal | PASS (refused, and pointed to Native capabilities → Remote access) |
| D.9 revoke + kill switch | PASS |
| D.10 teardown | **Owner-approved exception:** persistent private Serve is wanted. Funnel stays prohibited; Remote access stays independently switchable and revocable |

Owner voice diagnostics (kept as supplied): saved voice `TAI1` warms to Ready and Preview speaks it (`mlx-community/Qwen3-TTS-12Hz-1.7B-Base-8bit`, preview worker first audio ≈ 1,444 ms with Qwen chat idle); earlier live jobs were cancelled on the Apple fallback at ≈ 1,501 ms while Qwen chat was generating, and queued prefetches were abandoned after Apple took those replies; the latest live "robot story" reply was audibly Daniel (Enhanced) with no matching live Qwen synthesis receipt, and Diagnostics showed `none · set: qwen` with ≈ 5.9 s first audio and a 604 ms longest gap. The owner had earlier created and deleted calendar events on the Mac (Native capabilities preview card).

## Stage 3 decisions

| ID | Decision |
|---|---|
| D-30 | **Stage 3 authorization (owner, Nov 4):** F0 → F → G → U in one pass, then STOP for one final owner smoke; Gate H only after a later authorization. No version bump, no merge, tag or release; no Funnel; no reclassification of create/send/delete/spend (a broader approval review is a separate post-v6.8.6.3 decision). |
| D-31 | **Origin is bound to the turn (F0.2),** never module-global: the controller's caller binds it to the turn id and the adapter binds the turn's abort signal; the dispatcher resolves from those only. While a remote or trigger turn is in flight, an unattributable request that needs approval or looks at the Mac is refused. |
| D-32 | **Conversational calendar creation (F0.1)** is a host rule producing an exact draft or an honest "I need …", through the existing `sense.calendar.create` contract (default Ask, per-use grant bound to the reviewed fields). AM/PM, the day and the title are never guessed; only an unstated length is assumed (30 minutes) and said. Moving, changing or deleting events from a conversation is refused honestly (the Activity undo stays). |
| D-33 | **Action truth (F0.3):** the dispatcher sets each recordable action's state on its turn (waiting for approval, approved, doing it, verified, not done, failed, outcome unknown); a reply that claims an action no dispatcher run backs gets a correction. |
| D-34 | **Ask TAI (F):** its own paired credential (revocable), shown once on the Remote TAI page; Ask TAI approvals are answered on the owner's Remote TAI page, never by the shortcut. |
| D-35 | **Triggers (G):** the launcher keeps records and schedule; the LocAI window runs them through the dispatcher with origin `trigger:<id>`. Downtime → one "missed (N times)" record, never late or stacked runs. A trigger's standing approval may cover only a read with the owner's saved arguments (the brief's weather coordinates), and only when that trigger allows egress. Background presence keeps its switch; triggers show it as a prerequisite (full merge left for a later owner decision). |
| D-36 | **Voice receipts (U.1):** reply ids are unique per session; what spoke a reply comes from LocAI Voice's per-sentence report; `apple-unannounced` / `unknown` are shown as defects or unknowns, never as `none`. |

## Stage 3 checkpoint F0 — action authority (D.5)

### Root-cause ledger
| Observation | Cause | Status |
|---|---|---|
| D.5: TAI acknowledged the event; no approval on the phone or the Mac; nothing written | No conversational path to `sense.calendar.create` existed. `calendarChangeRequest` only kept calendar change requests away from the read tools; the brain (Qwen) answered with text. The owner's earlier creates went through the Native capabilities preview card, a separate surface. | **VERIFIED** (code trace; F0 test reproduces the phrase → draft → phone approval → one write) |
| Remote context could leak to overlapping work | `remoteContext.ts` held one module-global "current remote turn" while the relay ran it: a Mac turn, spoken turn or trigger dispatching in that window inherited the phone's identity and approval route | **VERIFIED** (code); fixed by D-31; negative tests |
| "Acknowledged" without action | No check tied reply text to dispatcher runs | **VERIFIED**; D-33 |

### Changes
`senses/calendarDraft.ts` (deterministic draft), `senses/calendarIntent.ts` (host rule, Mac review card, phone review via the dispatcher, duplicate guard + "add it again", honest modify refusal), `origin/turnOrigin.ts` + `remoteContext.ts` (per-turn origin), `origin/approvalSummary.ts` (the same exact fields on every approval surface; the phone page shows them read-only), `capabilities/actionState.ts` + `actionTruth.ts`, dispatcher F0.2/F0.3 hooks, `TaiRetrievalApprovals` calendar review card, `TaiVerificationChip` action state, `sessionController.submitTyped` bind/release callbacks (the controller stays import-free), `typedTurn` origin, relay passes origin per turn. Existing `sense.calendar.create`/`delete-created` declarations are unchanged.

## Stage 3 Gate F — Ask TAI
`POST /remote/api/ask` (allowlisted) with identity + paired credential, its own rate limit (20/10 min), optional replay key (`requestId`: same turn, never run twice), test ping shown on the Mac, short reply (≤ ~420 characters, whole sentences) + link to the full turn (`/remote/#turn=…`, readable on the owner's page), pending approvals answered on the page. Recipe: [ASK_TAI_SHORTCUT.md](ASK_TAI_SHORTCUT.md). Not verified on hardware: Shortcuts reaching the tailnet, Siri when locked, the Action button, the Watch path (most uncertain: the Watch does not run Tailscale), widgets.

## Stage 3 Gate G — triggers and the morning brief
Launcher store/scheduler `scripts/tai-store/triggers.mjs` (routes `/tai/triggers/*` behind D0; external `POST /remote/api/trigger`, notices `GET /remote/api/notices`); runner `src/utils/tai/triggers/runner.ts` (started by TaiAppHost); brief `triggers/brief.ts`; next-conversation notice `triggers/nextConversation.ts`; UI `TaiTriggersPanel` (What TAI can do) and `TaiTriggerApprovals` (TAI Activity). Built-in morning brief off by default. No send-class capability exists in this build; the send rule (always ask) is exercised through delete and an Ask-policy create. Mac notifications use the window's notification permission only if already granted (asked by the owner's click, never by a run).

## Stage 3 checkpoint U — consolidated debt and owner UX

### U.1 root-cause ledger (owner diagnostics, Nov 4)
| Observation | Cause | Status |
|---|---|---|
| Robot-story reply audibly Daniel, no live Qwen receipt, `none · set: qwen` | Reply ids restarted at `apple-r1` every session (new adapter) while the launcher's per-reply state (`replyVoice`, `heardReplies`, `endedReplies`, `dueReplies`) outlived sessions. A new session's `apple-rN` matching an older reply Apple took was spoken straight in the fallback voice: no Qwen job (no receipt), no `ttsFallback` (so the browser's attribution fell to `none`) | **VERIFIED in code**; the exact Mac sequence is a strong HYPOTHESIS until the owner's live check (U runbook) |
| `none` shown although audio played | Attribution only knew "generated" and "fallback event"; an Apple start without a fallback event read as `none` | **VERIFIED**; fixed (`apple-unannounced` / `unknown`) |
| Jobs cancelled on Apple fallback at ≈ 1,501 ms while Qwen chat generated | The owner-authorized fallback limit (1,500 ms, D-25) under Qwen chat + TTS contention; not a defect in this build | Expected behaviour; GPU contention UNMEASURED beyond the receipts' `qwenChatActive` |
| Prefetches abandoned after Apple took the reply | Checkpoint V design (`reply-apple`) | Expected |
| ≈ 5.9 s first audio on the Daniel reply | UNKNOWN (that reply had no Qwen job; the model's thinking time is not broken out for it) | UNKNOWN; the live check will show it with correct attribution |

Active session voice vs next-session preference: the adapter's voice is fixed when the session starts; "Use as TAI's voice" is disabled while a session runs and applies to the next session. TAI Voice now marks "Speaking in this session" vs "TAI's voice from the next session", and Diagnostics states both. Fallback rules (Daniel (Enhanced), 1,500 ms, no Qwen → Apple after Qwen audio) and V's warm-up, queue and codec-step cancellation are unchanged. No voice or model is downloaded or deleted. **A4.1 strict stays FAILED.**

### U.2 Stage 1 carried claims (disposition)
| Claim | Disposition |
|---|---|
| R.3 (held voice recovery) | Code unchanged since round 3/V except attribution; **owner re-check in the final smoke (TAI1 step)**; PENDING |
| A4.2 (gaps) / A4.3 (speeds) | Unchanged code; owner's Nov 4 longest gap 604 ms on the Daniel reply is recorded but was not a Qwen reply; **PENDING** (TAI1 step) |
| A.2 (saved voice applied, survives restart) | Owner Nov 4: TAI1 stays saved, selectable, warms and previews (**evidence of persistence**); live binding is the U.1 fix; **PENDING** final live check |
| A3.1 (latency) | Unchanged; **PENDING** (not re-measured; no change dependency beyond attribution) |
| One natural calendar read / one natural Projects read | **PENDING** owner (runbook step); host-first and tool paths unchanged |

### U.3–U.7
U.3 one composer control (Stop reply / End session) and the Waiting label; U.4 remote presence + ring glyph (DOM overlay anchored to the horizon's drawn ring geometry, clockwise of the microphone dot; stage-top fallback when the horizon is not drawn in full); U.5 transcript provenance (`from`, owner's device label only; kept in store and export) and the conversation library in TAI Activity beside the action ledger (two records, not merged; the "25 entries" report: the store appends and lists beyond 25 under controlled evidence, and ordinary chat is not an Activity action, so no storage failure is diagnosed); U.6 Diagnostics cards and a bounded TAI Voice; U.7 Decision Lab's "moved" notice removed, stale "Decision Lab → Native capabilities" copy corrected in Acceptance checks.

## Stage 3 test debt dispositions

| ID | Finding | Disposition |
|---|---|---|
| TEST-R3-01 · `v6862-dispatch` | Expected `memory.recall` on "hello". Since Gate S round 3 (TOOLS-01, owner-approved; claim `v6863.r3_tool_relevance`), simple turns recall nothing. **Stale expectation.** | R-17: asserts a simple turn recalls nothing AND a substantive turn still recalls through the dispatcher. PASS |
| TEST-R3-01 · `v6863-reads` | Two checks (not one, as recorded in Stage 2). **Cause corrected:** the stand-in calendar had fixed Nov 3/Nov 4 dates while "tomorrow" follows the real clock; it passed on Nov 2 and fails from Nov 3. Date drift in the test, not TOOLS-01 and not a product regression. | R-18: stand-in events relative to today, as written on Nov 2. Host-first and date-guard assertions unchanged. PASS |
| TEST-S2-01 · `v684-tai-stage` (new) | Failed identically at `45e4168` (verified in a worktree): the Stage 2 relay read the capability snapshot (native reads) and polled before knowing Remote access was on, tripping the "no network on render" assertion. Missed by the Stage 2 impact batch. | Product fix: snapshot only after the inbox says Remote access is on. R-21 counts only non-local traffic (the relay's LocAI-local polls and TAI Activity's reads excluded). PASS |
| Environment | No `swiftc`; shallow history (`v6842` handoffs) | BLOCKED (environment), not app PASS/FAIL; not re-run |

### Rewrite register (Stage 3)
| R | File | Why | Preserved |
|---|---|---|---|
| R-16 | `live-session/v6863-remote-tai.ts` | The relay passes origin per turn; the stand-in binds it like the controller | every Gate D assertion; "context ends with the turn" now checks nothing remote is in flight |
| R-17 | `live-session/v6862-dispatch.ts` | TEST-R3-01 | wrappers through the dispatcher |
| R-18 | `live-session/v6863-reads.ts` | TEST-R3-01 date drift | host-first, streaming, guard |
| R-19 | — | (not used) | — |
| R-20 | `mounted-ui/v6854-composer-safety.tsx` | U.3 label "End session" | one control in the bar, never clears drafts, stops the session |
| R-21 | `mounted-ui/v684-tai-stage.tsx` | U.5 library moved to TAI Activity; TEST-S2-01 | retained turn, View dialog, Export menu, retention switch, no mic/provider |
| R-22 | `mounted-ui/tai-rail-rehome.tsx` | U.7 tab "Apple probe", notice removed | Apple probe/benchmarks once in Decision Lab; Native capabilities one component |

## Stage 3 qualification (bounded; Linux container, Node v22.23.4; no Swift, no Metal/MLX, no Mac, no iPhone)

- `tsc -b` exit 0 (note: earlier stage notes used `tsc --noEmit -p .`, which checks no files under this repo's project references; `tsc -b` is the build's real check and passes). Production build PASS. Preflight `PREFLIGHT_METADATA_PASS`. Version ✓. Authority `AUTHORITY_PASS`. ESLint: no new errors (the same inherited errors as the baseline in touched files, #56).
- New claim files, all PASS: `v6863-f0-actions.ts` 8/8 · `v6863-ask-tai.ts` 6/6 · `v6863-triggers.ts` 10/10 · `v6863-u-corrections.tsx` 7/7.
- Change-impacted existing files, each run once (or once more after a fix): `v6863-remote-tai` (relay, approvals, page) PASS · `v6863-hardening` (dispatcher) PASS · `session-contract` (controller; first run failed on its import rule, fixed by callbacks) PASS · `v6862-dispatch` + `v6863-reads` (TEST-R3-01) PASS · composer `v6854-composer-status`, `v6854-composer-safety` (R-20), `v6853-composer-action` PASS · `tai-rail-rehome` (R-22) PASS · `v684-tai-stage` (R-21, TEST-S2-01) PASS · `v6863-test-lab-nav` PASS (first run exposed the Triggers panel crashing on a non-trigger launcher answer; fixed with a shape check) · `v6863-tts-scheduling`, `v6863-voice`, `v6863-r3-corrections`, `v6863-smoke-panel` PASS.
- NOT RUN (by policy): full grid, release qualification. BLOCKED: Swift compile, Mac/iPhone/Watch/Shortcuts/Siri/notification/Open-Meteo/Apple-model behaviour.
