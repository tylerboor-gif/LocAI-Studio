# LocAI v6.8.6.6 — Owner-Accepted Development Baseline With Exceptions

**Decision date:** 2026-11-09 (owner instruction in planning chat)  
**Decision:** The owner authorizes a pull request promoting the v6.8.6.6 back-out candidate into `main` as a **development baseline with documented unresolved failures**. No further v6.8.6.6 corrective build is required for this development promotion. The owner has not authorized a production RELEASE, a claim of full-grid PASS, or an automatic merge.

**Tested product source:** `2f0dd9b9d0f189a9d09977586434d3311c2eb8c3` (subsequent acceptance and Gate 0 documentation commits must be pinned separately). The underlying product code is unchanged by this acceptance document. **Original third-corrective commit:** `c89566a87336775af9b77030c20e1cf91b74b3a6`, backed out by `14676d95081cfc973b1a4103191761f45730acec` against its parent `37851271aa7b45ab895921bf2046121a98f448d6`, except for native-preflight and the owner's scoped MailModule.swift edits.

## Evidence and truthful status

- **Native macOS preflight:** PASS on back-out code at `14676d95081cfc973b1a4103191761f45730acec`, [run 42718186399](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42718186399). Later commits through `2f0dd9b` affected only authority/CI documentation and workflow, not product/native source. This proves compilation with the hosted runner's Xcode 26 SDK, **not** live macOS 27.2 runtime or native Apple Mail/Pocket behavior.
- **Authority / build checks:** typecheck, production build, metadata preflight, historical authority checker PASS at [run 42719682435](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42719682435). That quick lane ultimately **ESCALATED** with exit code 3 because branch change impact required the milestone grid; it is not a quick-lane PASS.
- **Milestone automated grid:** [run 42722652635](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42722652635), exact checkout/source `2f0dd9b9d0f189a9d09977586434d3311c2eb8c3`: **411 EXECUTED, 404 PASS, 7 FAIL, 0 UNKNOWN, 0 NOT RUN, 0 REUSED, 0 SKIPPED**. Overall **FAIL / NOT QUALIFIED**. Raw evidence retained in [artifact 13722585550](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42722652635/artifacts/13722585550).
- **Owner OS:** macOS **27.2** installed (owner report). Updated `os-check`, Xcode/SDK, permissions, signed native helper, Pocket and Mail live acceptance on 27.2 have **not** been verified by this GitHub receipt.

## Two narrowly accepted Mac operational exceptions

| ID | Owner acceptance | Not waived |
| --- | --- | --- |
| `OWNER-EXCEPTION-VOICE-FIRST-REPLY` | First spoken reply after restart may use Apple fallback instead of the chosen Pocket TTS voice when Qwen/Pocket contend (measured on owner Mac). | Continuing `pocket_not_ready`, broken worker startup, later unexpected fallback, silent audio, mistaken attribution, or failed Stop. |
| `OWNER-EXCEPTION-GMAIL-30K-DEADLINE` | Mail reading an approximately 30,000-message Gmail inbox may exceed the ~30-second conversational deadline. | False-empty claims, cross-account reads, consent failures, missing AppleScript error detail, or falsely claiming a successful retrieval. |

## Seven uncorrected automated test failures carried into v6.8.7 Gate 0

**Five blocking:**
1. `tests/mounted-ui/app-root.tsx` — current release-heading owner-smoke/qualification status assertion.
2. `tests/mounted-ui/v6863-test-lab-nav.tsx` — stale navigation expectations after Desk Lab addition (two assertions).
3. `tests/live-session/tai-persona-registry.tsx` — unregistered model-facing synthetic Qwen probe prompt.
4. `tests/live-session/v6864-gate4-corrections.ts` — weather/queued calendar-delete notice isolation; determine whether fixture clock or production behavior.
5. `tests/live-session/v6865-keep-ready.ts` — Pocket worker-crash/restart contract; verify fixture warm-up vs. production behavior.

**Two already held, retained as FAIL:**
6. `tests/mounted-ui/tai-vision-evidence.tsx` — mounted observation/confirmation evidence.
7. `tests/mounted-ui/tai-vision-turn-evidence.tsx` — conversation-turn vision evidence / retained original.

The held classification does not convert a FAIL to PASS. None of the five blocking files is covered by the two Pocket-first-reply and large-Gmail-inbox exceptions. These seven failures are tracked in **Gate 0 of the v6.8.7 Hands, Native Vision & Conversational Continuity plan**. Future work must diagnose and verify each impacted source/test contract before dependent acceptance gates, especially before supervised live financial commitments.

## Promotion boundaries

- Authorized: **reviewable PR into `main` for continued development**, with this exception ledger and Gate 0 plan visible. Do not run another v6.8.6.6 corrective or 411-test full grid merely to effect this owner decision.
- Not authorized: declaring release-qualified; editing prior receipts; treating any failed test as PASS; deleting or suppressing tests; merging automatically; broader native/voice/Mail fixes; accessing the owner's Mac.
- After merge, pin the **actual merge SHA** and maintain this exact evidence as the prior tested source. v6.8.7 Gate 0 begins with focused triage and macOS 27.2 verification, not an assertion that those checks were already passed.
