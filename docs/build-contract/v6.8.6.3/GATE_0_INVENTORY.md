# v6.8.6.3 — Gate 0 inventory

Plan: `docs/build-contract/LocAI_v6_8_6_3_REACH_HARDENING_REMOTE_TAI_TRIGGERS_BUILD_PLAN_PLACEHOLDER_2026-11-02.md`. The file is committed byte for byte as received, SHA-256 `a340b80cb153d383bd2dbe42611d9b09622eda8e232f2b27d9ffafd9b0395ff3`.

**Plan status: Authorized by owner kickoff, Nov 2; staged.** The file's own header still says PLACEHOLDER; this line supersedes it, as the owner instructed. The stages:
- **Stage 1:** Gates 0, A and B. STOP for smoke sections A, A2, A3, A4 and B.
- **Stage 2:** Gate C, then Gate D starting with §6.0 (A02). A Tailscale probe script goes to the owner before any remote code. STOP for C, D0 and D.
- **Stage 3:** Gates F and G. STOP for F and G, then Gate H.

App Intents (Gate E) moved to v6.8.6.4 and is not built here.

## Record placeholders (filled from the repo and the owner's kickoff answers)

| Field | Value | Source |
|---|---|---|
| Baseline commit | `d7af9b9da1c6afc23cc87af0cd10392aa0e9401a` = `main` after the merge of PR #82 (v6.8.6.2). Tree `a4b19aeedaa9a17a1586d177363687b63b309728`. | `git rev-parse`; owner kickoff |
| v6.8.6.2 qualification report / disposition | [Run 41471731249](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41471731249): 375 executed, 373 PASS, **2 FAILED** (kept on record). Surgical recovery: `../v6.8.6.2/RECOVERY_REPORT.md`, focused run 41479567484 passed both files. Disposition: **owner-accepted development baseline with exceptions** (`../v6.8.6.2/DEVELOPMENT_BASELINE_ACCEPTANCE.md`, same terms as v6.8.6.1). | repo; owner kickoff |
| v6.8.6.2 Gate S final round and results | Round 5 on `b519079`, **accepted by the owner** (`../v6.8.6.2/PROGRESS.md` "Round 5"; `../v6.8.6.2/smoke/round-5-b519079.json`). | repo |
| Apple tool calling proven on the owner's Mac (check 4) | **Yes.** Round 3 owner PASS. Round 4 owner Pass, shown in the panel (`../v6.8.6.2/PROGRESS.md` lines "4 calendar tool calling" and "4 Apple calendar tool calling"). Host-first reads are therefore a speed optimization, and the model's tool path stays. | repo; owner kickoff |
| Notes verification ("TAI Read Note") proven (check 5) | **Yes.** CORR-01 was owner-verified in Round 4 check 5; FINAL-01 was owner-verified in Round 5 check 8 (`../../V6_8_6_2_ISSUE_STATUS.md`). | repo |
| Qwen cancellation records from smoke (`status.cancels`) | **UNKNOWN.** No exports in the repo, and the owner has none. The Gate A fix is designed from the code, the shape of the `status.cancels` records (`{at, requestId, cause, outcome, workerAckMs, stoppedAfterMs}`) and fixtures. Stage 1 smoke section A will produce real records. | owner kickoff |
| Saved-voice bug: fixed in a v6.8.6.2 corrective? | **No, it is open.** It is fixed in Gate A §3.2. | owner kickoff |
| Owner decision register: standing read consents | **OWNER-PREF-01 / D-26, taken as written:** reads only; on until the owner revokes it; local only. Existing temporary grants convert only on an explicit "Keep this on" tap. Each sense shows its macOS permission, LocAI consent, since-when and last-used, with one-tap revoke. The §7 register row is added at Gate H, as in v6.8.6.2. | `../../V6_8_6_2_ISSUE_STATUS.md` (OWNER-PREF-01); owner kickoff |
| Exceptions carried from the v6.8.6.2 merge | Five, listed in `../v6.8.6.2/DEVELOPMENT_BASELINE_ACCEPTANCE.md`: no fresh full-grid PASS; the `dev-startup` root cause is undemonstrated; KNOWN-DATE-01 (now Gate B); the owner-Mac items still pending; inherited claim-binding debt. **None blocks Stage 1.** KNOWN-DATE-01 is in scope on purpose. The `dev-startup` harness is not touched. | repo |
| v6.8.6.2 Round 4 results (after CORR-01…05) | `../v6.8.6.2/PROGRESS.md` "Gate S Round 4". CORR-01…04 were owner-verified; FINAL-01…03 were found and fixed. Round 5 closed FINAL-01 and FINAL-02. | repo |
| Independent audit, final report and any updates to A01–A05 | **UNKNOWN (not received).** Plan §3.4's A01–A05 summaries are the source of truth for this build. If the final report arrives mid-build, its changes are folded in at the next stage boundary (owner kickoff). | owner kickoff |
| Temporary smoke panel retained at v6.8.6.2 closeout | **No.** v6.8.6.2 Gate H deleted it (`d546d07`: `src/components/TaiSmokeV6862.tsx`, `src/utils/tai/v6862Smoke.ts`). Per the owner, it is restored from git history (`d546d07^`), retitled "v6.8.6.3 Smoke (temporary)", and its checks are replaced with §10's grouped sections. It is removed only at v6.8.6.3 Gate H, and only when the owner says so. | repo; owner kickoff |

Baseline checks on `d7af9b9` (Linux container, Node v22.23.4, `npm ci` with postinstall exit 0, Swift 6.2 pin verified: SHA-256 `8e3d63a3…c077`, GOODSIG and VALIDSIG `52BB7E3D…981F`, `swiftc` prints `Swift version 6.2 (swift-6.2-RELEASE)`):

| Check | Result |
|---|---|
| Preflight | PASS (375 tests) |
| Typecheck | exit 0 |
| `check-version` | 6.8.6.2 ✓ |
| `check-current-authority` | AUTHORITY_PASS |

## Inventory (Stage 1 in depth; Stage 2 and 3 areas located, detailed at their stage's start)

Legend: **R** reusable as is · **E** exists, extend · **M** missing.

| Area | | Finding |
|---|---|---|
| Qwen worker | E | **Launcher** `scripts/locai-qwen-service.mjs`:<br>• One active request (`activeRequest`); `cancel()` posts `/cancel` to the worker. A 2 s grace timer (`cancelGraceMs`) then calls `stop('cancel-timeout')` if `/health` still shows the request active, or does not answer. The worker stays stopped ("restart explicitly").<br>• `cancels[]` (50, 12 in status): `{at, requestId, cause, outcome: asked/stopped/not-active/still-generating-after-grace/health-unanswered-after-grace, workerAckMs, stoppedAfterMs}`.<br>• `/generate` while active answers 409 `busy` with `draining`.<br>**Worker** `scripts/locai-qwen-worker.py`: checks `cancel.is_set()` once per streamed token, i.e. cooperatively in decode. **Prefill is not interruptible**: the first packet arrives only after the whole prompt is processed (about 5.3 s on Round 3 turns), so a cancel during prefill always outlived the 2 s grace and stopped the worker. That is the code-level cause of SESSION-01.<br>**Browser** `qwenResponder.ts`: waits up to 4 s for its previous request, then retries `busy` for up to 4.5 s. |
| mlx-vlm 0.7.8 internals (VERIFY, read from the pinned wheel's source) | R | • `generate_step` prefills in `prefill_step_size` chunks (512); after each chunk it evaluates `[c.state for c in prompt_cache]`. A `prompt_cache` list passed by the caller is iterated at every chunk boundary.<br>• `stream_generate` also accepts `prompt_cache_state` (`PromptCacheState`: reuse of a token prefix across turns). It is reused only when the cached KV can be trimmed to the shared prefix. Qwen3.5's linear-attention layers may not be trimmable; in that case it cold-prefills, which is correct but slow.<br>• `prompt_cache_checkpoint` cannot be passed through `stream_generate` (it passes its own), so it is not used. |
| Voice: "Use as TAI's voice" | E | `TaiVoiceStudio.tsx` calls `onUse(id)`; `TaiAppHost.tsx:463` sets the id (`qwen:voice:v-…` or `qwen:preset:…`) for the five local modes and saves `locai:tai:voices:v1`. Session start passes `voiceIds[mode]`; the adapter (`appleSpeechAdapter.ts`) speaks a Qwen voice per sentence with `speakGenerated`. |
| Voice: fallback to Apple | E | `locai-tai-services.mjs` `speakGenerated`: if no first audio arrives within `firstAudioMs` (1.5 s), or the TTS errors, that sentence is spoken by `fallbackAppleVoice`. When none is chosen, that is the **Apple system default**. The Qwen3-TTS model loads lazily on the first sentence (`locai-tts-worker.py` `ensure()`, many seconds for the 1.7B Base model). The service queue is serial, so every sentence until the load finishes misses its deadline and is spoken by the system default. **Cause found in code for the saved-voice report:** applying a voice does not load its model, and nothing stops the per-sentence Apple fallback. Every reply until the model loads, and again after each idle unload (10 min), is spoken in the Apple system default; the owner hears this as "reset to the Apple default". Secondary: the composer's voice roster is cached and not refreshed after **Use**, so a newly saved voice shows as "Voice unavailable". Whether a further persistent cause exists after a reload or a restart is checked by smoke section A (the plan's acceptance). |
| Voice engine / TTS | E | • `ttsPrefs.ts` (engines, fallback voice, `firstAudioMs`, idle unload).<br>• `speechSegments.ts` (sentence queue, 400 characters for Qwen).<br>• `ttsClient.ts` (launcher calls).<br>• The worker already streams audio chunks (`stream=True, streaming_interval=0.4`).<br>• The launcher prefetches one sentence ahead (`ttsPrefetch`).<br>• Swift `VoiceModule.swift` plays generated audio on `genEngine` (`AVAudioPlayerNode` → mixer).<br>• Apple `speak` already accepts `rate` (0–1, clamped to AVSpeech limits).<br>No time-pitch node exists yet. The Qwen `instruct` field is honored by CustomVoice presets only. |
| Capabilities | E | `contracts/capability.ts` (`CapabilityEffect = read/create/send/delete/spend`), `capabilities/{policy,declared,resolve,dispatch,phase2,verify,appleTools,personaFacts}.ts`. **`mic.choose` is declared `effect: 'create'`, `defaultChoice: 'free'`** and is therefore recorded in TAI Activity; it becomes `configure`. No other code-declared capability changes only LocAI's settings: `scribe.start` and `memory.remember` create artifacts, and `nav.open` is a read. |
| Dispatcher (audit A01) | E | `dispatch.ts`: `running: Map<id, Promise>`. A waiter awaits `prior` and then runs, so with two or more waiters all of them wake when the first finishes and run together. The duplicate guard (step 4) runs **before** the wait (step 5). Readiness and policy are also decided before the wait. |
| Activity Ledger (audit A03) | E | `phase2.ts` tries three appends (500/1000/1500 ms). After the third failure it continues: no entry, no chip, no banner. The entry is built only after the run. Launcher store `scripts/tai-store/activity.mjs` (sqlite + JSONL); `append` refuses a duplicate id. |
| Cloud settings (audit A04) | E | `cloudPrefs.ts`: `appleCloud: true`, `autoEscalate: true` by default, and also when the stored value is missing, **corrupt or unreadable** (`catch` returns the defaults). `brains/cloudPrompt.ts` gives Apple Cloud memory recall and sensory-derived text by policy (D-00). No Zero-egress mode exists. |
| Calendar routing | E | `senses/calendarRange.ts` (`calendarReadRequest`, `calendarRange`, `calendarChangeRequest`, `calendarReplyContradicts`, which checks year and month only). `hybridBrain.ts`: a calendar ask goes to Apple when `calendar_read` is offered. The reply is **held** (D-19, not streamed) until its tool receipts show a read. Otherwise Qwen answers from `senseContext` (a governed read through `sense.calendar.read`). `offeredToolNames()` is live per turn. |
| Consent | E | `scripts/tai-native/consent.mjs`: standing consents (`calendar-read`, `spotlight`, `language`, `ambient-listening`) live **in memory only**. They expire at the end of the day and are disarmed when LocAI closes (`disarmAll`). Per-use grants last 2 minutes and are bound. `state()` gives armed, expiresAt and lastUse. There is no persistence and no "since when" across restarts. |
| Hybrid Apple summary (§3.5.3) | E | `hybridBrain.ts` `assisted()`: once the history passes 6,000 characters and 8 turns, every Qwen turn **awaits a fresh** `apple.summarize` of the older turns before Qwen starts. |
| Qwen prompt | E | `qwenResponder.ts`:<br>• system = persona (`personaFor(qwen)`, with capability facts), plus a look instruction, plus `nowLine()` (per turn), plus memory;<br>• then the history (cut by messages and bytes, not tokens);<br>• then the turn.<br>The persona is first and stable, so a stable prefix exists. |
| Smoke panel | M→E | Deleted at v6.8.6.2 Gate H. Restored from `d546d07^` in Gate S (`TaiSmokeV6862.tsx`, 53 lines; `v6862Smoke.ts`, 451 lines). It has a runner, an export, Copy and Save, owner answers and dependency blocking. |
| Test Lab / Decision Lab / saved appearances | R (Stage 2) | `TaiTuningWorkspace.tsx` areas; Native capabilities lives in Decision Lab; `scripts/tai-store/appearance.mjs`. Detailed at Stage 2's start. |
| Network / launcher boundary (A02) | E (Stage 2) | `scripts/dev-local.mjs` route table and `guardRequest` in `scripts/locai-local-services.mjs` (TAI routes). `/bench/input`. Detailed at Stage 2's start, with the owner's Tailscale probe results. |
| Background / Senses app / notifications | R (Stage 3) | `ambient/background.ts`, `scripts/tai-native/background.mjs`, the Senses `Info.plist`. Detailed at Stage 3's start. |
| Activity Ledger origins | E | `why.requestedBy` (`owner-intent`, `apple-tool-call`, `conductor`, `system`) is enough for Stage 1. Remote and trigger origins are added in Stages 2 and 3. |

## Decisions to record (plan §2.3)

| Decision | State |
|---|---|
| Remote transport (§6.1) | **Pending: Stage 2.** The preference is `tailscale serve`. Per the owner, the guard is designed from the results of a probe script run on the Mac (which identity headers serve sets, and whether it strips client-supplied copies). Nothing remote is written before then. |
| App Intents spike (§7.1) | **N/A in this build** (moved to v6.8.6.4). |
| Where trigger schedules live; morning-brief channels | **Pending: Stage 3 start.** |
