# v6.8.5.4 qualification failure recovery — builder candidate

**QUALIFICATION FAILED / NOT RELEASED. Focused recovery: 9/9 formerly failing files now PASS. STOP for owner review.**

The original 334 executed / 325 passed / 9 failed run at `2acaf2125a67203e7f00c151e1536d01a35278cc` and all original evidence remain unchanged. These focused results do not establish a full qualification PASS. Cloud-Luna requires separate authorization for a fresh complete grid. No merge, tag or release.

## Correction matrix

All original assertion IDs remain. Each row's latest fresh per-file result is PASS, exit 0; see [focused outcomes](focused-outcomes.json) for exact receipt/log paths. Original intermediate recovery failures are retained too.

| Previously failing file | Cause and correction | Preserved invariant |
|---|---|---|
| mounted-ui/app-root.tsx | Missing current release entry; add truthful 6.8.5.4 history and expect FAILED in the current badge | Scoped owner observations, NOT RELEASED, historical entries intact |
| mounted-ui/tai-companion.tsx | Pure formatter absent from exact allowlist; allow only sessionPresentation, inspect its runtime dependency chain and distinguish erased type annotations | No executable provider, navigation, budget, Ledger, Hub, Governor or session-controller authority |
| mounted-ui/tai-composer.tsx | Retired posture selector; inspect real mounted composer status: Resting, Mic off, Typing only | Existing plain text, slash routing, drafts, no false thinking/listening/capture |
| mounted-ui/taui-stage.tsx | Retired stage status selectors; assert one composer status, no old row and truthful blocked-start status | Persistent stage, Full/Mini, consent/Stop, offline/recovery, stale readiness rejection and leave/return reset |
| mounted-ui/v6835-r11-presentation.tsx | Fixture supplied only textarea; supply real LabComposer/useLabComposer and passive session projection | No central timer, canonical rail countdown/spend, untruncated transcript, controls, read-only session |
| mounted-ui/v6853-horizon-reissue.ts | Literal disclosure moved to shared projection; mount actual composer for capturing and armed/off states | Accessible actual capture disclosure; existing hot-ring/privacy-dot/core assertions unchanged |
| bench-integrity/owner-plan-authority.ts | Missing current issue register and stale current documents; add register/update current documents | Version 6.8.5.4, original FAIL, #53 deferred/open, #56 open/lint FAIL, model distinctions, historical hashes |
| bench-integrity/v6842-engineering-handoff.ts | Current lifecycle used historical report and fixed 324 count; read current report/summary and derive coverage from manifest/files | Historical bindings/checksums/R2 verbatim; FAILED state; synthetic prose PASS cannot override failed evidence |
| bench-integrity/v6842-r1-engineering-handoff.ts | Same lifecycle coupling; same current-evidence validation | Historical R1/R2 checkpoints, source bindings and owner checks intact |

Additional directly necessary metadata: `package-lock.json` root package version was actually 6.8.5.3 despite the prior report's assertion of agreement. Only that root version is corrected to 6.8.5.4; dependency graph unchanged. The original report is preserved, including that inaccurate claim. `Releases.tsx` is the only changed product code; no UI layout or behavioral defect was found requiring production correction.

## Verification

Fresh runner selections used `--no-cache --report`; initial nine-file selection also validated the current release manifest. Only the nine formerly failing files were executed. Targeted retries followed the recorded failures; passing unrelated grid files were not repeated. The latest per-file receipts span focused (composer, R1.1, horizon), corrected (app-root, stage), final-contracts (containment, owner-plan), and final-lifecycle (both historical handoffs). Zero reused/skipped/unknown/not-run in each invocation. Reported empty unselected suites do not claim suite-level coverage.

- Current manifest: 17 permanent / 17 blocking suites, 10 regressions, 334 executable files, no problems; [audit](manifest-audit.json).
- `node scripts/check-version.mjs`: PASS, exit 0; package/lock/root-lock/APP_VERSION verified through the focused contracts.
- Final `npm run typecheck`: PASS, exit 0.
- Final `npm run build`: PASS, exit 0; existing dynamic-import advisories remain.
- Authored source/docs diff whitespace check: PASS. Original command-output bytes remain retained.
- Financial, provider, microphone, native voice, model-routing, visualization and session-control source files unchanged. No paid calls or owner Mac access. #53 OPEN/deferred; #56 OPEN/lint FAIL. Research is not model qualification.

[Source/test identity](source-test-identity.json) records SHA-256 of tracked src/tests/package authorities and changed paths. The Git commit containing this report is the complete corrective candidate; its commit SHA is provided with delivery. [Evidence index](evidence-index.json) hashes all retained recovery files (excluding itself). Earlier qualification/Reissue evidence remains preserved.
