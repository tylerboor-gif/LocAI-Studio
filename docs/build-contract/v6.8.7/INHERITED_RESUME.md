# v6.8.6.6 — Owner-accepted development baseline for PR review (2026-11-09)

**QUALIFICATION IN PROGRESS / NOT RELEASED · NOT FULLY QUALIFIED.** Owner has elected to promote the v6.8.6.6 back-out as a **development baseline with exceptions**, rather than request another .6.6 corrective. The historical qualified baseline remains v6.8.6 (344/344); it is NOT replaced. Exact-source milestone run [42722652635](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42722652635) on `2f0dd9b9d0f189a9d09977586434d3311c2eb8c3`: **411 executed / 404 PASS / 7 FAIL / 0 skipped / 0 reused / 0 not run**. Of seven failures, five are blocking and two are previously held; all remain FAIL. The two named owner Mac exceptions are first-after-restart Apple voice fallback during Pocket/Qwen contention and potential Mail deadline on a ~30,000-message Gmail inbox. Owner reports macOS 27.2 is installed; runtime acceptance on that OS is NOT independently verified. Exact details: [development-baseline decision](docs/build-contract/v6.8.6.6/DEVELOPMENT_BASELINE_ACCEPTANCE_2026-11-09.md); unresolved items and native 27.2 checks are **Gate 0** of [the v6.8.7 plan](docs/build-contract/v6.8.7/LocAI_v6_8_7_HANDS_PILOT_PLAN_DRAFT_2026-11-09R1.md). No release designation, no rewritten receipt, no automatic merge. Earlier status sections below are historical and superseded by this decision.

# LocAI v6.8.6.6 — authority gate correction

**QUALIFICATION IN PROGRESS / NOT RELEASED.** The active v6.8.6.6 back-out is **NOT FULLY QUALIFIED**. The historical qualified baseline remains v6.8.6 (344/344 at the recorded source), not the current candidate. The exact-source macOS native build passed on 14676d9; the subsequent change is authority metadata only, with no new release claim. GitHub milestone attempt 42718586835 stopped at ENTRYPOINT_SCOPE before running product tests. The two named owner exceptions remain recorded in RESUME; raw failures stay failures. This paragraph supersedes older status language below.

# v6.8.6.6 — Owner-authorized third-corrective back-out (2026-11-09)

**STATUS: BACK-OUT / NATIVE PREFLIGHT PENDING — NOT YET A CANDIDATE.** The third corrective `c89566a87336775af9b77030c20e1cf91b74b3a6` is reverted to parent `37851271aa7b45ab895921bf2046121a98f448d6` for all changed paths except the retained native-preflight workflow and the owner's surgical MailModule.swift edit: direct per-property AppleScript non-search fetch and AppleScript error number in per-account failure records. Earlier corrective work is preserved. This checkpoint supersedes any older candidate wording below.

**OWNER-EXCEPTION-VOICE-FIRST-REPLY:** The first reply following a restart MAY speak with Apple when Pocket and Qwen contend (previously measured). This is a narrow owner-accepted exception, not proof the selected engine works; it does NOT waive a worker that fails to load, subsequent unexpected fallbacks, or missing voice services.

**OWNER-EXCEPTION-GMAIL-30K-DEADLINE:** A Gmail read of an inbox containing approximately 30,000 messages MAY exceed the 30-second conversational deadline. This is a narrow owner-accepted performance exception, not proof of a successful read; it does NOT waive false-empty claims, consent/identity errors, cross-account leakage, or incorrect message results.

**Qualification amendments:** Keep all test verdicts and existing receipts unchanged. Record these two named owner exceptions alongside raw FAIL/NOT RUN results, never turn them into PASS and never extend them to other cases. Native preflight (macOS compile) and the lightweight grid run automatically on this branch push. The milestone full grid is manual, expensive, and requires explicit authorization; do not claim it ran or promote this branch without its evidence and owner decision.

---

# v6.8.6.6 Ready to Act — resume pointer

**OWNER CHECKPOINT B (final corrective) · candidate = the branch tip of `claude/ecstatic-noether-xbuqcm`** (the commit that carries this file; nothing is pushed after it). Receipts on issue #101 stay as posted: `e635473` (11 pass, 4 fail, 2 not run) and `b999a9e` (16 pass, 1 fail, 0 not run), plus Ty's macOS 26 `os-check` baseline. This tip fixes what the live session on `b999a9e` found (details: [gate reports](docs/build-contract/v6.8.6.6/GATE_REPORTS.md), last section). Based on `main` `43e88925` (v6.8.6.5). App version 6.8.6.6. Not released, not qualified. State: [BUILD_STATE](BUILD_STATE.md). Plan and reports: [build folder](docs/build-contract/v6.8.6.6/) ([gate reports](docs/build-contract/v6.8.6.6/GATE_REPORTS.md)). House rules win: [HOUSE_RULES](docs/HOUSE_RULES.md).

## Status

| Gate | State |
|---|---|
| Desk look + camera picker | Done; picker in Test Lab › Native capabilities › Where TAI looks |
| 1, 2 | Done; Checkpoint A passed |
| 3 Shelf | Done: macOS volume check (fail closed), bounded index (2,000 files: search p50 ~4 ms), hybrid meaning search |
| 4 | 4a Contacts, 4b Shortcuts bound to identity and input, 4c local Mail summaries done; **4d slid** |
| 5 | Done; 5d Qwen3-TTS removed |
| 6 Desk Lab | Done |
| 7 Close | Done: version 6.8.6.6, release notes, `ready-b` |

## Corrective for the `e635473` receipt: what changed (causes, not verdicts)

| # | Finding | Cause and fix |
|---|---|---|
| 1 | Voice picker made TAI stop hearing | `voices()` opened `/tai/speech/events`, and a second subscriber replaced the live one. Voice listing is now `GET /tai/speech/voices` (request and response, never subscribes). The launcher now refuses a second subscriber (409 `subscriber-active`) unless `?takeover=1`. The picker shows "Loading…", not "unavailable". Test `v6866-voice-picker`. |
| 2 | First Pocket reply fell back (`slow-first-audio`) | Prepare loaded the model and voice but never generated. The worker now runs one short discarded generation inside `/load` (never sent or played). Limit and fallback unchanged. Test `v6866-pocket-warmup` (fixture; the Python worker itself is only exercised on your Mac). |
| 3a | Shelf threshold | The sweep needs Apple's vectors, which do not exist in this container, so **I did not pick from a sweep.** `shelf-relevance` now sweeps 0.26-0.34 and posts hits, meaning hits and false positives per value plus `sweepBestPct`. From your numbers (right answers p50 0.346, best no-answer 0.226) the Apple cutoff is a provisional **0.30**; unmeasured models keep 0.55. If no value meets the bar the probe says so and words-only stays primary. |
| 3b | Shelf catch-up | LocAI runs `reconcileShelfOnce()` 3 s after start in the background (indexing already yields to the owner). A Shelf answer waits up to 4 s for its folders, else says "My index is catching up…". |
| 4 | Probes | `desk-lab-tracking`: per-camera codes (`CAMn_NO_FRAMES`, `_NO_HANDS_IN_VIEW`, `_PERMISSION`, `_DEVICE_BUSY`), 15 s first-frame wait, per-camera skip prompt. `ready-voice-stop`: Pocket must be warm and audible after the kill, else NOT RUN `POCKET_NOT_RECOVERED`. `knowing-responsiveness`: the worker writes `"type": "text"` (a space) and the probe matched `"type":"text"`; it now parses each line. Verdict rules unchanged. |
| 5 | Mail read 16.5 s | The probe's default deadline was 15 s and the read asked Mail for five properties per message over a whole-inbox filter. It now reads the newest 60 messages (recent: 3x limit), one Apple event per property, and reports accounts and fetch time. `mail-reader` has a 45 s cold and a 10 s warm deadline and posts both. Read only, unchanged. The split of where the time went comes from your next run. |
| 6 | macOS 27.2 | New stage `os-check` and `docs/OS_UPGRADE.md`. The 27-only SDK compile flag is now **off by default** (it would have switched on with the 27 toolchain and has never compiled against a 27 SDK). Version checks accept 26 or later. |

## Compile correction on the final corrective (read this first)

The final corrective failed native startup: `MailModule.swift` had one extra `}` after the class (line 370), a splice error of mine (the old file tail already closed the class). Removed; no functional change. `parseISODate` resolves: it is defined in `Senses/ISODate.swift`, and `build.mjs` compiles every `Senses/*.swift` together with `Shared/BrokerCore.swift` as one module (Calendar already uses it). Checked by reading, since there is no `swiftc` here: braces, parentheses and brackets balance (135/318/130), and every multi-line string literal's lines are indented at least as far as its closing delimiter. **I cannot compile Swift in this container, so other compiler errors may remain; Ty's native build is the verification.** If it prints more errors, send the complete compiler output.

## Final corrective on `b999a9e` (live session findings)

| # | Finding | Cause and fix |
|---|---|---|
| 1 | "Your inbox in iCloud is empty. One account did not answer" | An unresolved `INBOX` returned zeros; a partial read was worded as empty; the follow-up missed the Mail matcher and Qwen repeated it. Empty, partial, failed, unresolved and unauthorized are now different results; the follow-up is a fresh governed read. |
| 2 | Scope, identity, time | Account is found by `id`, not display name (ambiguity refused); "iCloud" and "today" reach the native read as `kind` and `since/until`; queued work checks cancel/deadline first; timings split; probe cannot PASS on partial coverage or a cold read over 30 s. An Apple event already sent to Mail cannot be recalled (said in the manifest). |
| 3 | Pocket "warm" not proven | Loaded, voice loaded and warmed are separate; a failed silent generation is not warm, keeps a bounded reason, and prepare retries it without reloading. Fallback limit unchanged. The `apple-r1-7uic1t` receipt is on Ty's Mac, not here. |
| 4 | Voice attribution | Labels follow the playback report, not the transport; replayed events are marked and never attributed to the current reply. |

**Ty's smoke (no full `ready-b`):** (1) ask "what's in my iCloud inbox"; (2) "any new Gmail"; (3) "summarize today's emails" with a local brain (up to three messages); (4) "there are no emails in my icloud inbox?" (a fresh read; it must say empty only if iCloud answered and is empty, and name any account it could not read); (5) after a restart, speak to Jean and note whether the first reply fell back (Diagnostics shows the engine and reason). `npm run probe -- --stage ready-b` is optional; the `mail-reader` probe now reports `PARTIAL_COVERAGE` instead of PASS when an account failed.

Quick lane on this delta (base `b999a9e`): ESCALATED (E1 `suites.ts` for the new test entries, E3 `declared.ts`, E4 budget: 90 protected tests ran, 38 deferred); milestone run is Ty's call. `typecheck`, `build`, `preflight` (PREFLIGHT_METADATA_PASS), `probe:test` 36/36 pass. The only failures are the eight Swift simulations that report NOT RUN without `swiftc`, and `app-root.tsx` `release.current_ui_notes_render`, which fails identically on `b999a9e` (not from this delta).

## What Ty does

1. Pull the branch in GitHub Desktop, restart LocAI (`npm run dev`), then:
   ```bash
   npm run probe -- --stage ready-b
   npm run probe -- --stage os-check
   ```
   `ready-b` asks per camera whether to measure or skip it. The first `os-check` is the macOS 26 baseline (`NO_BASELINE` is expected). Then follow [OS_UPGRADE.md](docs/OS_UPGRADE.md).
2. Open the voice picker while TAI is listening, then speak again: TAI should still hear you.
3. Trigger the milestone run on the tip and decide the merge. After the merge run `bash locai-voice-setup.sh cleanup` yourself (house rule 5).

## Voice limit and regression budget (provisional; `ready-b` judges against it)

- First-audio limit (when Apple takes the first sentence): **stays 1,500 ms**, counted from when the job started.
- Budget: first audio ≤ **600 ms** per sentence; Qwen first text under load p95 ≤ **1,500 ms**; Qwen cancel p95 ≤ **300 ms**; memory recall under load p95 ≤ **400 ms**; Stop → next reply ≤ **1 s**.
- Why: `ready-a` measured 77–257 ms first audio in every normal step and 198 ms recall p95 under load. The limit only decides when Apple takes over, so lowering it buys nothing audible and risks the fallbacks this build removes; tightness belongs in the budget (~2× the worst measured). Qwen first text and cancel had no sample in `ready-a`, so those two are placeholders until `ready-b`.
- Carried into `ready-b` from `ready-a`: steps 6–7 (NOT RUN, probe fixed), Qwen samples (none, probe fixed), `knowing-ready` first reply (facts were cut; reporting fixed, cause unknown), `mail-reader` (`BROKER_EXITED`; fixed in Senses).

## Answers to Questions for Ty (recorded)

1. Budget and limit: **confirmed as provisional** (ready-b judges against them).
2. Meaning threshold: decided by the sweep; provisional 0.30 until `shelf-relevance` reports `sweepBestPct` on your Mac.
3. Shortcuts: **every run is confirmed with its exact input, no exceptions.**

## Not verified here

Linux has no `swiftc`, Apple vectors, Mail, cameras or MLX. Not compiled or run here: the Mail module (`MailModule.swift`, rewritten again in the final corrective), the Python worker's warm-up, every `os-check` probe against a real Mac. Fixtures and scripted-launcher tests pass. 

## Quick lane

On `62c3837f` (the last code commit): `typecheck`, `preflight.mjs` (PREFLIGHT_METADATA_PASS) and `probe:test` 36/36 pass. `npm run test:quick` failed only the five Swift simulations that report NOT RUN without `swiftc` (`tai-senses`, `v686-mic`, `v6861-tts-playback`, `tai-ambient`, `v6862-apple-tools`), as before. Escalations for the milestone run are the earlier ones plus `suites.ts`, `planIntent.ts`, `build.mjs` and `locai-tai-services.mjs` (E1/E3 files). New passing tests: `v6866-voice-picker`, `v6866-pocket-warmup`, `v6866-shelf-meaning` (sweep, catch-up), `v686-macos27-readiness` (rewritten: flag off by default) and the repaired-probe tests in `probe:test`.
