# Gate H engineering closure — v6.8.6.3

**Designation: ENGINEERING CLOSED / NOT FULLY QUALIFIED / KNOWN EXCEPTIONS.** Version remains 6.8.6.3. Frozen source: `40277d3e50455393a65d4c16815afd56a9dd6c45`; Git tree: `daac0c54a2a94742cd60b678832f120f5ce87b55`; source fingerprint: `885edeefdc2bc468c709b73369d04acf179ab3821315a4b217f67f1d6b75756e`.

The fingerprint is SHA-256 over sorted `path NUL file-SHA256` entries for tracked `src/`, `tests/`, `scripts/`, `.github/workflows/`, `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, and `tsconfig.app.json` at the frozen source. Documentation and generated outputs are excluded.

## Gate H-A — cleanup and claim reconciliation

Removed:

- `src/utils/tai/v6863Smoke.ts` and `src/components/TaiSmokeV6863.tsx` (temporary runner and UI).
- The `TaiConversation` smoke fold and `TaiAppHost` smoke host/readiness-button wiring.
- `sessionController.holdSpokenInput` and its dropped-event state/branch; ordinary microphone and session behavior remains on the normal reducer path.
- `.tai-v6863-*` smoke-panel CSS.
- `LOCAI_TEST_PRODUCTION_SHAPED_IDENTITY` fixture bypass. The Qwen worker fixture always identifies as a fixture.
- `tests/live-session/v6863-smoke-panel.ts` and its current release-suite entry.

`modelToolProof` and `calendarSampleClass` remain as pure test-support classifiers under `tests/support/v6863-claim-proofs.ts`; they contain no panel or application runtime behavior. `setCloudPrefsIsolation` and `setCloudTransportIntercept` remain explicitly test-only because `v6863-r2-corrections.tsx` still exercises the fail-closed damaged-settings and zero-egress/no-transport contracts through them. Removing those seams would remove focused protection against corrupting stored owner settings or accidentally allowing a shortcut call in that test.

Claim `v6863.smoke_panel` remains visible in `CLAIM_MATRIX.md` as **RETIRED AT GATE H**, with its historical receipts retained and no current product claim. No other claim ID was deleted. Permanent Live Readings, voice receipts, Diagnostics, action ledgers, remote provenance, trigger history and Mini controls were not removed.

## Gate H-B — preserved policy and exceptions

Remote transport, standing read consents, configure-class rules, trigger scheduling and approval policies, and D-25 through D-36 remain recorded in `OWNER_DECISIONS.md` and `PROGRESS.md`. D-37 records this closeout. Owner-approved schedule behavior is explicit: due runs missed while LocAI is closed are skipped, not run late.

Known debt is accepted as debt and not scored as passed:

- Calendar deletion of a prior-session TAI-created event failed its ownership check. Preserve restrictive target/provenance checks; investigate eligible target selection under #96.
- The automation editor's mandatory When → Do → Deliver → Review flow is rejected. Open editing UX belongs to #96; no policy bypass.
- #88 Chrome/macOS banners remain unresolved despite enabled settings. `requested` remains distinct from OS-confirmed delivery.
- Morning brief carries malformed unnamed event text; next-conversation delivery improved. A weather question also received a pending calendar-deletion response. #96 owns both follow-ups.
- Weather consent remains enforced; its developer-style overlay needs a governed UI redesign under #96.
- Remote-origin glyph visual treatment is rejected. Mini Restore/Move/Close icon-only controls with accessible tooltips are next-build polish.
- Strict QwenTTS first-sentence qualification A4.1 remains **FAILED**. Apple fallback is not Qwen success. Real spoken barge-in remains failed/unverified where observed; TAI1/MLX, GPU and actual owner-device checks remain separate.
- F.6 everyday Shortcut credential revocation remains deferred.

#96 is the v6.8.6.4 repair/foundations carry-forward, including planned Kokoro transition evaluation with rollback. Do not remove Qwen models, download Kokoro models, or change the TTS backend here. #97 is the proposed opt-in SHA-bound Mac smoke probe; its implementation is not authorized here. PR #95 and issues #96/#97 remain open references; no issue state was changed by Gate H.

## Gate H-D — bounded verification

| Check | Result | Evidence / scope |
|---|---|---|
| `npm run typecheck` (`tsc -b --pretty false`) | PASS | Completed after source cleanup. |
| `npm run build` | PASS | Production Vite build; existing chunk/dynamic-import warnings remain. Native macOS compile is unsupported in this Linux environment and was NOT RUN. |
| `session-contract.ts` | PASS | Normal session lifecycle after removing spoken-event suppression. |
| `v6863-r2-corrections.tsx` | PASS | Corrupt-settings isolation and pre-shortcut egress interception remain covered. |
| `v6863-r3-corrections.tsx` | PASS | Voice/readiness and pure receipt classification after retiring panel-only assertions. |
| `v6863-test-lab-nav.tsx`, `v6863-corrective-workspaces.tsx` | PASS | Existing production mount/navigation and workspace behavior. |
| `scripts/preflight.mjs` | PASS, metadata only | Records 395 registered checks, 500 inherited unresolved bindings and 3 inherited dynamic expressions; native and product grid NOT RUN. |
| `scripts/check-current-authority.py` | PASS after lifecycle reconciliation | Historical qualification bytes and fail-closed NOT_RELEASED checks retained; accepts engineering-closed status without treating it as qualified. |
| Full qualification grid / GitHub final grid | NOT RUN | Explicitly owned by independent reviewer after push. |
| GitHub-hosted macOS compiler run | NOT RUN in this gate | Keep separate from Linux build and owner hardware evidence. |
| Owner acoustic, MLX/GPU, notification and visual/device checks | NOT RUN here | See exceptions above and owner records in PROGRESS. |

An initial focused round-three compile assertion still expected the retired panel to press the composer button; after updating that claim test to assert the visible composer path only, the production-focused test passed. A sandbox-only localhost `EPERM` was followed by one permitted rerun; that rerun exposed and resolved the stale assertion. No unrelated defects were expanded into this gate.

## Candidate change manifest

Source checkpoint `2f656e1…` removes three temporary product/test files, removes the runner manifest entry, strips the fixture identity bypass and event suppression behavior, updates two focused corrective tests, preserves two cloud test seams, and adds a pure test-support helper. The documentation checkpoint records the frozen source identity, claim retirement, evidence classification, owner exceptions, and exact-source qualifier runbook. Git tree and code/test fingerprint above are reproducible at the source checkpoint.

Historical evidence under `corrective/evidence/`, `corrective/ui-acceptance/`, and the prior owner smoke records remains untouched. The smoke-panel's status is retired explicitly; its historical receipt does not constitute a current UI claim. No screenshot gallery, ZIP/bundle, broad evidence purge, merge, tag, or release was produced.

The independent reviewer must begin with [QUALIFIER_RUNBOOK.md](QUALIFIER_RUNBOOK.md) and qualify the exact frozen source SHA. **STOP at the pushed candidate.**
