# v6.8.4 R1 — OWNER ACCEPTED WITH EXCEPTIONS / QUALIFIED / INTEGRATED DEVELOPMENT BASELINE / NOT OFFICIALLY RELEASED

The qualified candidate and its qualification evidence have been fast-forward integrated into `v6.8.3.2` with history preserved. The stable ref was verified at `29755a1dbb7a0cefc8e83167d46f190d85dd127a`; it advanced first to integration checkpoint `b151832ca0887f934643347352ce7ad151737967`, which is a direct descendant of the qualified candidate `29290f6c78716c62473f8269675a5599abc77476`. Documentation-only closeout `effdea4a3abd16c06f9b06980019a2674f1ce0e7` was the second stable ref update. This final record is a documentation-only descendant and is advanced to the same stable ref by fast-forward. No merge commit, rebase, squash or force push was used.

The final integrated source retains application version **6.8.4** and all **1,022** qualified non-documentation entries exactly, with fingerprint `63faff8264489b764f42b00e073e334250809d3fe4b7b119f26356e09121a1c6`. The report and complete 239-log qualification receipt remain checksummed in [final-independent-qualification](../final-independent-qualification/README.md). [Portable delivery overview](../integration-delivery/README.md) and post-push integration receipt contain the exact baseline SHA and portable asset checksums.

Owner UI, voice-discovery and Black point observations remain as recorded. Microphone-feedback false-barge-in remains OPEN / OWNER-ACCEPTED DEFERMENT; mini TAI elevated-volatility stutter remains OPEN / ACCEPTED NONBLOCKING VISUAL FOLLOW-UP. Neither was fixed or re-smoked. Other service/financial Unknowns and unmeasured observations retain their prior status. No paid provider calls or issue closures. **No official release tag or RELEASE declaration.**

---

# Qualification closeout update — v6.8.4 R1 accepted / pass / ready for integration

The owner authorized and reviewed the bounded correction handoff. The one independent clean uncached Full Release qualification has now passed: **239/239 files / all 17 blocking suites / 0 failed, reused, skipped, unknown, or not-run / exit 0**. Exact qualified checkout `29290f6c78716c62473f8269675a5599abc77476` (tree `ef5ce14885559067a0922884f9a03c2d795f0299`); unchanged 1,022-entry non-documentation fingerprint `63faff8264489b764f42b00e073e334250809d3fe4b7b119f26356e09121a1c6`. [Final qualification report](../final-independent-qualification/README.md).

The RCA and targeted-correction record below is preserved as originally written at the prequalification hold point. The original 239/235/4 failed run remains immutable. Owner observations (UI, voice discovery, Black point, microphone feedback and mini TAI) remain as documented; the latter two are open accepted deferments/follow-ups, not fixed. No paid provider call, issue closure, version bump or official release tag.

---

# v6.8.4 R1 — bounded qualification corrections

SOURCE READY FOR QUALIFICATION / BOUNDED CORRECTIONS AWAIT OWNER REVIEW / NOT YET QUALIFIED / NO INTEGRATION.

Baseline branch `fix/v6.8.4-r1-owner-smoke` at `68c4b38092e08357d7e2d50bd9163c0d160f0996`; frozen prior implementation `d881e452b6c13d3660d2ad49c59806cf6eb17f8e`. Corrections branch `fix/v6.8.4-r1-qualification-failures` descends directly from the exact candidate. Version remains 6.8.4.

## Preserved qualification

The one instrumented recovery run completed at the baseline SHA: **239 executed / 235 PASS / 4 FAIL**, all 17 blocking suites, zero reused/skipped/unknown/not-run. Runner exit 1, complete receipt, clean source before/after. The exec session disconnected while the same process continued; the external shell still captured its final exit, console, completion receipt and all per-file results. [Original complete evidence](../qualification-recovery/qualification-result.json), [original archive](../qualification-recovery/qualification-evidence.tar.gz), [original checksums](../qualification-recovery/SHA256SUMS). All 260 original evidence files are copied byte-for-byte, including all 235 passing logs and available unverified `--help` attempt evidence. Historical B–F/R1 development receipts are untouched.

## Root causes and bounded changes

- **A — Gemini pricing architecture:** `gemini-pricing.tsx` found direct provider-table imports in `GeminiLiveProfileManager.tsx` and `geminiLiveAdapter.ts`, beyond the canonical registry/resolver allowlist. Those consumers used only privacy/source/date metadata, not an alternate rate calculation. `src/utils/exactPricing.ts` now resolves tier-specific Live disclosure metadata through `geminiLiveTerms`; both consumers call it. Published data, numeric rates, registry, billing/admission, credential selection, transport and consent semantics are unchanged. The existing strict import-graph assertion remains intact; the affected pricing test additionally compares both tier metadata results to the exact original table values.
- **B — subprocess evidence transport:** original stderr records `execFileSync` → `spawnSync ... ENOBUFS`, status null / SIGTERM, while the child emits the full real repository index. The configured stdout cap was already 32 MiB; the captured diagnostic reports roughly 33.4 million characters beyond its first 10,000-character excerpt. This is output-buffer exhaustion, not a failed repository-index assertion. `tests/storage-integrity/source-production-contract.ts` still builds the full current-tree index in a real nested Node process, but writes it to a private temporary file. Both child and parent enforce a 64 MiB file bound; stdout/stderr capture is bounded at 64 KiB, execution at 60 seconds. Receipt/file length is checked, the entire JSON is parsed into the original maps, all real route/search/read/path/refusal assertions remain, and `finally` removes the temporary directory. Oversized/incomplete/failed indexing fails visibly; no mocked success or truncated index.
- **C — duration/invoice disclosure:** `tests/mounted-ui/v6835-r11-presentation.tsx` expected “not an xAI invoice ceiling”; production now says “LocAI stops at the duration limit; this is not a provider invoice ceiling.” The test now asserts both duration-stop and invoice-non-ceiling guarantees. Timer behavior, spend immutability, long transcript, all controls and original financial semantics remain tested. Production copy is unchanged.
- **D — retired Laya:** the exact failed assertion expected `[LUNA.id]` options. `governor/store.ts` seeds and migrates the actual current registry with Luna and local Qwen; `DecisionLab` filters retired candidates. The test now expects exactly `[LUNA.id, QWEN.id]` and explicitly excludes Laya. It retains the historical Laya run fixture, failed retired selection, separate retained-run attribution, Luna-only grade, dispatch refusal and zero foreign-request assertions. No Governor implementation or stored record is modified.

Only seven non-documentation files change: the resolver, its two Live disclosure consumers, and the four affected test files. No historical pricing fixtures, financial enforcement, provider prices, application version, renderer or unrelated feature changes.

## Frozen corrective source and bounded verification

Tested source **`77c93920bcc81aa555094895f11ce3eaca9933e0`**, Git tree **`ac3a232ca2470164b0c5d116a27e0bbc09574d85`**. [Clean-checkout command/exit receipts](receipts/checks.json) record exact arguments, durations and empty status before/after. [Non-documentation source manifest](receipts/source-manifest.json): **1,022 entries**, fingerprint **`63faff8264489b764f42b00e073e334250809d3fe4b7b119f26356e09121a1c6`**. All output remained under `/tmp/locai-v684-r1-correction-checks` until every check finished. Later closeout changes documentation/evidence only and must retain this exact inventory.

Each of the following ran in its own isolated, uncached runner invocation, selecting exactly one file. All reports record the frozen source, `dirty: false`, complete receipts and zero reused/skipped/failed/unknown/not-run files.

| Original failed file | Corrected isolated result | Preserved behavior |
|---|---|---|
| `tests/pricing/gemini-pricing.tsx` | 1 executed / 1 PASS | Strict two-reader authority guard, all existing rates/boundaries/settlement checks, both tier disclosure metadata preserved |
| `tests/storage-integrity/source-production-contract.ts` | 1 executed / 1 PASS | Actual current-tree index, route search/read/list/snapshot, path/write refusal and honest unavailable-source behavior |
| `tests/mounted-ui/v6835-r11-presentation.tsx` | 1 executed / 1 PASS | Duration stop is distinct from an invoice ceiling, timer updates, immutable spend, full transcript and all retained controls |
| `tests/live-session/laya-result-truth.tsx` | 1 executed / 1 PASS | Exact Luna/Qwen choices, retired Laya excluded/refused, retained records named separately, no borrowed grade or provider request |

The corrected source-contract log records **35,699,014 bytes** of complete real index evidence, exceeding the old **33,554,432-byte (32 MiB)** stdout limit and passing the new bounded file transport. No old test was rerun to recreate its known failure.

Version verification, typecheck and production build all exit **0** on the same committed source. Build retains nonblocking chunk/dynamic-import/plugin timing advisories; no warning-suppression or dependency change. **4 executed / 4 PASS** is a targeted engineering result only. The original complete **239 / 235 / 4** grid remains immutable and does not qualify this corrected source.

## Stop and owner handoff

Engineering corrections are complete on the separate branch. Existing owner acceptance and nonblocking visual/voice-discovery observations remain exactly as previously documented; no new Mac, voice identity, provider-live, entitlement or invoice acceptance is claimed. A separately authorized independent full grid must target the pushed correction branch tip and record its exact identity. **No new complete grid, merge, promotion, tag or paid/provider-live call occurred.**
