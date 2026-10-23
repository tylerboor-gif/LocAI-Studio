# v6.8.5.2 Gate F — final mounted-UI recovery reconciliation

**Disposition:** Owner review required. The current 308-file, 17-suite inventory reconciles to PASS through an impact-scoped combination of fresh executions and input-valid bundle receipts. This is **not a single full-grid run**, and no release or baseline promotion is claimed.

## Frozen candidate

- Branch: `fix/v6.8.5.2-gate-f-qualification`
- Test-corrected source commit: `267345c947a91d51a068212f29f6060e07316d97`
- Git tree: `387c0e4caf9698ca8f87c533f52b3025d23ded46`
- Working tree was clean for the committed focused rerun: true
- Version: 6.8.5.2
- Candidate source identity: 2714 files / SHA-256 `215f99e28cf2bccbe07289f387f7ee41d5dfa77e1ac73913cae09abdf997276c`
- Application/runtime, provider, financial/Governor, dependency, package and lockfile files changed: **none**. Exactly the three authorized mounted-UI tests changed.

## Final reconciliation

| Blocking suite | Current files | Fresh on candidate | Valid bundle carry-forward | Disposition |
| --- | ---: | ---: | ---: | --- |
| artifact-contracts | 12 | 4 | 8 | PASS |
| artifact-runtime | 9 | 1 | 8 | PASS |
| bench-integrity | 17 | 16 | 1 | PASS |
| benchmark-canaries | 6 | 0 | 6 | PASS |
| exact-models | 5 | 1 | 4 | PASS |
| hub-execution | 16 | 3 | 13 | PASS |
| live-session | 37 | 29 | 8 | PASS |
| model-discovery | 5 | 0 | 5 | PASS |
| mounted-ui | 72 | 29 | 43 | PASS |
| planner-routing | 8 | 1 | 7 | PASS |
| pricing | 8 | 2 | 6 | PASS |
| provider-wire | 52 | 6 | 46 | PASS |
| recovery-review | 8 | 0 | 8 | PASS |
| storage-integrity | 15 | 8 | 7 | PASS |
| surface-parity | 22 | 5 | 17 | PASS |
| ui-honesty | 7 | 3 | 4 | PASS |
| work-queue | 9 | 6 | 3 | PASS |

Totals: **308/308 PASS**, comprising **114 fresh executions** (111 previously tree-scoped PASS files invalidated by source-tree changes plus the three corrected mounted-UI files) and **194 valid bundle-scoped PASS receipts** (146 from the resumed run plus 48 from the original campaign). Failures, unknowns, skipped, reused, and outstanding current files: **0**. The two historical-closed checks are excluded from the 308 and are not counted as PASS. Every one of the 17 permanent suite identities is represented.

The 194 carry-forward rows remain valid because their bundle scope fingerprints the compiled dependency inputs, environment, runner and lockfile rather than the whole tree; none of the three changed test entrypoints is a dependency of those tests. All prior tree-scoped PASS receipts were rerun after the test-only source changes.

## Corrected test contracts

- `app-root.tsx`: current v6.8.5.2 release heading is checked for owner acceptance and independent-qualification-candidate status, without claiming qualification or release; historical release checks remain.
- `taui-stage.tsx`: the actual “Destinations” pill and portaled route selector are exercised in a DOM root; the test checks exact registry options, unsent draft fill, no navigation/provider call, voice-discovery “Choose…” versus verified native “System default”, and retains consent/readiness/lifecycle/stage geometry checks.
- `test-lab.tsx`: action selectors follow the accessible “Open destination” contract and its conditional presence; Generate, Project and Roundtable drafts remain unsent; invalid named routes expose no actionable destination; storage recovery, keyboard assertions and zero-provider-call checks remain.

No actual navigation, draft, storage, consent or session regression occurred. Earlier portal/test-renderer and linkedom selector attempts are preserved as harness failures beside the final clean passes.

## Preserved qualification history

- Original campaign: 102 executed / 99 PASS / 3 FAIL / 206 NOT RUN; immutable archive SHA-256 `5c96a0b274639d9487792dabf03082c03578de0a0cd03c6d7f7d823f0a529264`.
- Prior recovery: 260 executed / 257 PASS / 3 FAIL, with 48 bundle passes carried. These results remain unchanged.
- Final bounded invalidation recovery: 114/114 PASS over 14 suites; the remaining three suite identities are covered by unchanged bundle receipts.

## Owner follow-ups retained

Composer visual exceptions (recessed-under-page effect, localized honeycomb/edge light, final proportions, and software-renderer Retry pointer interception) remain open. No new owner-Mac, GPU or provider-live acceptance is claimed. Ambient listening lifecycle, Logic Pro coexistence and Always on remain **OWNER-ACCEPTED DEFERRED VERIFICATION — NOT PASSED, NOT FAILED**. Qwen memory recall, incomplete warm M10 measurements, and imperfect first-attempt barge-in retain their prior distinctions.

## Evidence

Complete new archive: `/workspace/artifacts/LocAI-v6852-gate-f/final-mounted-ui-reconciliation-20261023.tar.gz`. It includes prior recovery archive, all original/final mounted-UI attempt receipts, all 14 isolated suite reports, per-file logs, source selection, file-level reconciliation and checksums. Archive SHA-256 is recorded in `ARCHIVE-SHA256.txt` and the repo Gate F closeout.
