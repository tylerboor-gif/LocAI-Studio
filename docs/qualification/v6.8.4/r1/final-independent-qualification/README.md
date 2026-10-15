# v6.8.4 R1 independent final qualification

**PASS — OWNER ACCEPTED WITH EXCEPTIONS / FULL QUALIFICATION PASS / INTEGRATED DEVELOPMENT BASELINE / NOT OFFICIALLY RELEASED.**

The single authorized clean, uncached Full Release run completed on application version **6.8.4**, corrective branch `fix/v6.8.4-r1-qualification-failures`, exact checkout HEAD `29290f6c78716c62473f8269675a5599abc77476` (Git tree `ef5ce14885559067a0922884f9a03c2d795f0299`). The tested application correction commit is `77c93920bcc81aa555094895f11ce3eaca9933e0` (tree `ac3a232ca2470164b0c5d116a27e0bbc09574d85`); the intervening checkout commit contains documentation/evidence only. Its **1,022-entry non-documentation source fingerprint** remains `63faff8264489b764f42b00e073e334250809d3fe4b7b119f26356e09121a1c6`.

The runner selected **17 of 17 release-blocking permanent suites**. It executed **239 / 239 files: 239 PASS, 0 FAIL, 0 REUSED, 0 SKIPPED, 0 UNKNOWN, 0 NOT RUN**. The report is complete, has no unqualified suite or stop reason, and records runner exit **0**. Start `2026-10-15T03:41:41.544Z`, finish `2026-10-15T03:51:04.953Z` UTC; elapsed runner wall time `562588 ms`. Before/after Git status were empty and the runner recorded `dirty: false`. Every report, marker, generated artifact and log was kept outside the checkout until qualification ended, then copied here unchanged.

The earlier complete result remains preserved beside this run at [the original 239/235/4 failure archive](../qualification-recovery/qualification-result.json), including all original per-file logs and checksums. It has not been rewritten. Its four failures were corrected on this branch, with the separate 4/4 focused checks, version check, typecheck and production build receipts preserved in [the bounded correction report](../qualification-failure-corrections/README.md).

## Owner observations carried forward

The owner-accepted UI, voice-discovery and Black point observations remain as previously recorded. This qualification did not re-smoke or alter their status. The local microphone/headphone feedback false-barge-in remains an **OPEN / OWNER-ACCEPTED DEFERMENT**, with exact RCA unproven. Mini TAI elevated-volatility stutter remains an **OPEN, ACCEPTED NONBLOCKING VISUAL FOLLOW-UP** and is not fixed by this work. Other unmeasured Mac performance and Google entitlement/invoice aggregation remain pending/Unknown. No paid provider call occurred. Existing issue states were not closed.

All files under `grid/` are the runner's raw results, timings, completion receipt, write probe and 239 individual logs. `console.log`, identity/status/timing files and `generated-artifacts/` preserve the captured invocation and exact source context. `SHA256SUMS` covers every file in this folder except the checksum manifest itself.

## History-preserving integration

The verified remote `v6.8.3.2` ref at `29755a1dbb7a0cefc8e83167d46f190d85dd127a` was a clean ancestor of the qualification branch and remained unchanged before integration. The qualification/evidence checkpoint was pushed to the candidate branch, then advanced the stable ref with ordinary fast-forward pushes. First integrated ref update: `b151832ca0887f934643347352ce7ad151737967`; a later docs-only closeout commit follows it and preserves the exact qualified non-documentation source. The final exact `v6.8.3.2` tip and portable asset checksums are recorded in the post-push integration receipt supplied with the delivery. All 1,022 qualified source entries remain blob-identical.
