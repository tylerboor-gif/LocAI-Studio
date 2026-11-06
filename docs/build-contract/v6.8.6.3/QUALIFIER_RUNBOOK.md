# Independent qualification runbook — v6.8.6.3

**Owner:** independent planning/review assistant. The Gate H builder does not launch this grid. The source is an engineering-closed candidate with known exceptions, not a release.

## Exact source

Use branch `chore/v6.8.6.3-gate-h-closure`, commit `40277d3e50455393a65d4c16815afd56a9dd6c45`, tree `daac0c54a2a94742cd60b678832f120f5ce87b55`, fingerprint `885edeefdc2bc468c709b73369d04acf179ab3821315a4b217f67f1d6b75756e`. Refuse qualification if any value differs. Preserve the working tree and evidence. Do not rebase, force-push, merge, tag, release, bump version, change qualification policy, or run on a different SHA while attributing results here.

## Evidence classes

1. **Linux automation:** select the repository's existing exact-source full qualification workflow and applicable bounded preflight. Record workflow/run ID, source SHA, artifacts and precise counts. Do not treat focused Gate H checks as the full grid.
2. **GitHub-hosted macOS Swift/compiler:** report the exact run and compiler/simulation result separately from Linux. This does not establish owner GPU, acoustic or OS notification behavior.
3. **Existing owner Mac/device observations:** preserve prior Stage 1–3 observations with their original source and scope. Do not silently carry them as tests of Gate H-only code. Distinguish owner-observed improved scrolling from remaining visual rejection and unresolved hardware behavior.
4. **Known failures/deferred items:** A4.1 strict Qwen FAILED; #87 spoken barge-in unresolved/failed where observed; #88 OS banners unresolved; #96 repairs deferred; F.6 deferred; owner acoustic, MLX/GPU, device and visual checks remain separate. Apple fallback is not Qwen success.
5. **Formal release qualification:** no individual workflow or owner observation grants it. Reconcile every required result and exception in a new exact-SHA report. Current designation remains NOT FULLY QUALIFIED / NOT RELEASED until separately decided.

## Execution and report

Inspect `GATE_H_CLOSURE.md`, `CLAIM_MATRIX.md`, `PROGRESS.md`, `OWNER_DECISIONS.md`, PR #95 and issues #96/#97. Start only the existing qualification workflow appropriate to the repository contract; do not duplicate an active run or create a second grid. Download and inspect the actual artifacts. Report PASS, FAIL, BLOCKED, UNKNOWN and NOT RUN distinctly, with every result bound to `40277d3e50455393a65d4c16815afd56a9dd6c45`. Preserve all earlier receipts. Do not start Kokoro, Mac-probe implementation, v6.8.6.4 or Knowing work as part of qualification.
