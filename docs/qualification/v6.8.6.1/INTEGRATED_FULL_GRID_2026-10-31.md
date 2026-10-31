# v6.8.6.1 combined modernization + Voice/Scribe — independent full-grid qualification

**Decision: FAIL — seven observed file failures; NOT RELEASED; DO NOT MERGE.**
**Report recorded:** 2026-10-31. **Exact tested source:** `fadaa7ca5d893691079a5f3b837cafdf7e8839b5`.
The GitHub Actions workflow-trigger commit `e3c447b8af94c428fbfe3779670ef426f117c1eb` is a separate CI-only commit; **it is not the tested product source**.
The original voice-only v6.8.6.1 qualification [BLOCKED before any grid began](QUALIFICATION_REPORT.md) remains a separate historical source-scoped observation. The modernization-only v6.8.6 344/344 PASS remains scoped to `28372912022cad479ddaf0442d1d07098073dc13`.

## Source, environment, and evidence
- [GitHub Actions run 41208272712](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41208272712) executed the **one** owner-authorized combined full uncached release grid; exact command `node scripts/run-suites.mjs --release current --full --no-cache --report-dir "$RUNNER_TEMP/v6861-final/report"`.
- Tested Git tree: `9dc807140078d63057c4069a7be82946a5ebab1d`.
- Product/test `git ls-tree` fingerprint per qualifier runbook: SHA-256 `787e36efbf28eed35e770b8c02e4aca34280b7fa5eb8bc5bd350157c989ebd1a`.
- Hosted Linux x64, Node 24.22.1, Swift 6.4.1, deterministic locked dependency install via `npm ci --ignore-scripts`, Pillow 11.3.0 in a CI Python environment; no paid provider calls or owner Mac access. **No actual ONNX native postinstall or Apple GPU/audio operation was qualified.**
- Preflight and seven native Swift simulation routes: **PASS**. Version/claim manifest preflight: **361** executable files, 344 original protected plus 17 v6.8.6.1. Modernized authority/historical archive verification, typecheck and build: **PASS**.
- Raw source-scoped receipts, per-test logs/JSON, lint output and environment identity were uploaded as GitHub Actions artifact `v6861-full-qualification-41208272712` (artifact ID `13045313166`) and separately preserved in a **private GitHub prerelease historical-evidence archive**:
  - [Archived qualification tar.gz](https://github.com/tylerboor-gif/LocAI-Studio/releases/download/archive-locai-v6.8.6-9b9152cf/v6861-integrated-qualification-41208272712.tar.gz), size 238,249 bytes; SHA-256 `4a549d527c28316f791166e4234028b261a9f13dc9f8f82c88dace56bc10e102` (GitHub asset digest).
  - [Checksum sidecar](https://github.com/tylerboor-gif/LocAI-Studio/releases/download/archive-locai-v6.8.6-9b9152cf/v6861-integrated-qualification-41208272712.sha256).
  - Evidence remains inside the same GitHub account and is not immutable or an independent disaster-recovery copy. Historical reports/failed attempts are preserved rather than deleted.
- The first YAML workflow [run 41208203778](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/41208203778) was rejected **before jobs or tests started** due to invalid quoting in conditions. Its correction launched the single actual grid above; do not call that YAML failure a product test run.

## Actual complete full-grid result

| Item | Observed |
| --- | ---: |
| Registered release-blocking test files in 17 permanent suites | 361 |
| Executed (fresh, uncached) | 361 |
| PASS | 354 |
| FAILED | **7** |
| UNKNOWN | 0 |
| NOT RUN | 0 |
| REUSED | 0 |
| SKIPPED | 0 |
| Finished receipt | `complete: true`, clean worktree `dirty: false` |
| Grid wall time | 815 seconds |
| Automated qualification disposition | **FAIL** |

The seven exact failure paths and preliminary evidence-based classification (not an approved corrective design):

1. `tests/hub-execution/v6821-contained-profile.ts` — full contained-source offline build: nested runner cannot find `node_modules/typescript/bin/tsc` inside the isolated source copy; full-profile production build contract fails. **Contained test/build packaging dependency issue to investigate**, not permission to delete the test or weaken the assertion.
2. `tests/live-session/apple-bridge.ts` — helper-build fixture fails `ENOENT` for new `scripts/tts-runtime/requirements.lock` in temporary scoped fixture. **Likely fixture/new-runtime dependency mismatch**, retain actual helper-cache behavior.
3. `tests/live-session/tai-persona-registry.tsx` — current prompt/instruction registration assertion finds two unregistered new Scribe model-facing sites: `src/utils/tai/scribe/minutesBrains.ts` and `src/utils/tai/scribe/minutesPipeline.ts`. **Potential substantive instruction governance gap; fix the canonical registry, do not exempt the new sites silently.**
4. `tests/bench-integrity/owner-plan-authority.ts` — current BUILD_STATE does not satisfy explicit candidate/qualification disposition expectation. **Modernized/current-version handoff compatibility issue**; keep owner requirements and current status truthful.
5. `tests/bench-integrity/plan-intent.ts` — exact suite/claim registration cross-check rejects v6.8.6.1 declaration entries as not backed by its known test/plan-claim inventory, including `v6861.minutes_delivery`, `v6861.tai_library`, `v6861.tts_host`, etc. **Full bidirectional claim projection must be reconciled against actual frozen plan/receipts; do not invent or suppress claims to get green.**
6. `tests/bench-integrity/v6842-engineering-handoff.ts` — `AMBIGUOUS_STATUS` in current handoff lifecycle parsing, because merged active entrypoint has multiple conflicting historical/current qualification tokens. **Scoped status grammar correction required without regrading past results.**
7. `tests/bench-integrity/v6842-r1-engineering-handoff.ts` — same `AMBIGUOUS_STATUS` lifecycle error, separately blocking.
  
All test-specific error output is inside the archived per-file logs; no full grid was rerun to chase these failures.

## Informational lint and owner gates
- Lint is **not release-qualifying** in this run and found **279 errors, 205 warnings** (484 issues), matching the voice-builder freeze counts recorded in the v6.8.6.1 runbook. The informational lint step itself exited nonzero without writing its intended disposition sidecar due to shell `-e`; its raw `lint.log` is retained. This does **not** add an eighth release-grid failure.
- Owner Mac acceptance is **PENDING** for real 20+ minute meeting, generated Qwen voice in conversation, Apple/Qwen/Both switching, and reduced motion. Apple Notes shortcut and native provider/device checks are separate. Linux scripted native passes cannot discharge them.
- The 500 inherited unresolved claim bindings and three dynamic expressions remain documented semantic-review debt; the present seven failures are independent recorded facts.
- v6.8.6.2 remains on hold. PR #80 and the combined [Draft PR #81](https://github.com/tylerboor-gif/LocAI-Studio/pull/81) are unmerged. `main`, both original branches and the owner's machine were not changed.

## Stop gate and corrective next step
**STOP — no further full-grid attempts are authorized by this report.** Preserve exact source, logs, failure register and archive receipt. Before any new independent full qualification, owner approves a narrowly scoped correction branch/commit that closes all seven failures with reasoned changes, and a bounded affected regression gate checks each correction. No production authority, safety assertions, claim semantics, test coverage, historical evidence or owner acceptance may be relaxed for convenience. Only a new owner-authorized full grid on a new committed source can qualify that corrected candidate.
