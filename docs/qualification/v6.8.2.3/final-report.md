# LocAI v6.8.2.3 — final candidate qualification

**Disposition: CANDIDATE / BLOCKED pending owner acceptance. Not RELEASE.** Version 6.8.2.3 throughout. No paid builder calls. Gate B and Gate D source/history/report checkpoints were delivered inline and preserved. The exact frozen owner plan governs; original v6.8.2.2 history, claims and raw qualification remain intact.

## Qualified source identity

Source commit: `baa30b5f6ba7c960ee6e16bd64a06a7c49f43d77`. Canonical source SHA-256: `419f9490556a6aea0bd00bc254572894d30b5f8ca6ed74688ac3953968bd2636`. Canonical files: 1436. Run: `v6823-final-419f9490556a`. Identity was frozen before the fresh grid and rechecked after tests/build. Later commits record qualification outputs only, excluded by the existing canonical identity contract.

| Final check | Result |
| --- | --- |
| Permanent suites | **16 / 16 passed** |
| Test files | **188 / 188 passed** |
| Passing check lines | **917** |
| Assertion packets | 3043, all passed; one assertion can emit multiple claim packets |
| Typecheck | Exit 0 |
| Production build | Exit 0 |
| Paid builder calls | **0** |
| Owner acceptance | **Pending** |

| Permanent suite | Files | Result |
| --- | ---: | --- |
| hub-execution | 14 | PASS |
| planner-routing | 7 | PASS |
| provider-wire | 41 | PASS |
| model-discovery | 5 | PASS |
| exact-models | 5 | PASS |
| pricing | 6 | PASS |
| ui-honesty | 7 | PASS |
| surface-parity | 18 | PASS |
| storage-integrity | 6 | PASS |
| artifact-contracts | 10 | PASS |
| recovery-review | 8 | PASS |
| artifact-runtime | 8 | PASS |
| work-queue | 3 | PASS |
| mounted-ui | 31 | PASS |
| benchmark-canaries | 6 | PASS |
| bench-integrity | 13 | PASS |

Production adapters/broker, actual App callbacks, durable ownership/storage and native validity are exercised. Provider transports are simulated; this does not establish live compatibility. Mounted/emulated DOM and sizing formulas do not establish real browser geometry. Production build completed with non-blocking dynamic-import warnings.

## Implemented changes

Verification validates assertion types before approval, separates native file checks from assembled preview DOM, keeps motion-label observations UNVERIFIED, and parses JavaScript without execution. Independent read-only V&V preflights observability. Native verification is distinguished from hosted Shell/Node commands. Repairs are bounded, root-linked, and active automatic work does not raise halted-job attention.

Qualified owner completion is limited to halted native candidates, immutable pinned bytes, fresh native validity and durable scheduler-lease protection. It refuses archive, active work, unsafe/broken bytes and mandatory runtime/code/security gates. Manual acceptance is recorded separately; original failed automated checks and failed model outcomes remain unchanged. Captured Tesseract revision 3 and original receipts remain byte-exact; revision 2 bytes are absent and its head-placement fixture is explicitly reconstructed. Fixtures reside in tests/support/fixtures/tesseract-owner.

Roundtable retains one spending control and scopes presentation to session/target without deleting receipts. Hub restores ordinary run controls, contextual recommendations, fresh $2 Advisory with saved legacy intent preserved, pinned package export and busy reconciliation. Measured stage fill/Expand and scoped scroll ownership are implemented but require actual owner geometry/scroll evidence.

Test Lab Radial opens immediately on valid image selection, retains five providers and 22 destinations, and exposes provider/route/optional source-slot hierarchy. Multi-image source 2, references and video endpoints are targetable; list/keyboard/focus/Escape, actual Gallery picker and errors remain. No Generate request or Gallery write occurs. Qualification uses one canonical packet, visible editable durable per-surface drafts and explicit insertion preserving existing input/model. Actual App tests exercise Interact, Projects, Roundtable and Hub Model Integration. Exact anthropic/claude-haiku-5-5 remains unqualified with Unknown facts; no target inference or registry promotion.

Estimate history uses unrounded stage-matched canonical outcomes with at least five samples from five independent jobs. Full Send work is audit/proposal only: no three-way selector, quiet migration or expanded authority. Canonical Kimi tool/cache pricing, accepted economic corrections and other providers/surfaces remain covered by the full grid.

## Remaining acceptance and deferrals

Real Hub viewport fill across stages, meaningful visible Expand, bounded menu geometry and mouse/trackpad/touch scrolling remain unqualified. The builder browser denied localhost with net::ERR_BLOCKED_BY_CLIENT; no pixel proof is claimed. HU-05/HU-06/HU-07 remain owner-blocked. Final Tesseract owner completion, live eligible Haiku research/independent V&V and real Hosted Shell large-file compatibility remain pending. Kimi speaker impersonation and the three-way selector are deferred. Governor stays audition-only; Self-Build remains unearned.

Previously accepted v6.8.2.2 live Advisory crossing (Kimi Basic $0.002 plus later Claude/GLM answers), isolated Hard Stop refusal and native Execution OFF authoring/preview/repair initiation remain accepted and were not repeated paid. Only remaining checks appear in docs/V6_8_2_3_OWNER_SMOKE.md. See V6_8_2_3_ISSUE_STATUS.md for every RT/HU/VV/RD/NM/FS item and V6_8_2_3_FINANCIAL_AUDIT.md for authority precedence and owner choices.

## Evidence and reproduction

final-qualification.json derives counts from final-16-suites.log, final-assertions.jsonl and explicit typecheck/build exit receipts. Earlier failed/interrupted attempts and follow-up logs remain preserved. Historical model-census.json was restored; fresh census is separate. Existing claim IDs and permanent taxonomy are retained; no test was removed to obtain a pass. The existing embedded qualification projection remains historical; this candidate is not promoted as RELEASE.

The requested clean source distribution excludes dependencies, dist and Git internals. Complete Git history is supplied separately. Canonical source/ZIP identity is checked by the existing packager. ZIP timestamps are normalized to 2000-01-01 UTC; independent packages must be byte-identical. Delivery hashes are external to avoid self-reference.

From the extracted source root:

```sh
npm ci
NODE_OPTIONS=--max-old-space-size=6144 npm test
npm run typecheck
NODE_OPTIONS=--max-old-space-size=6144 npm run build
```

Clone the supplied history bundle and select branch v6.8.2.3 to recover history. Clean ZIP extraction and bundle clone identity/verification results accompany the external delivery report. Applicable project docs, BUILD_STATE and in-app release notes are updated.
