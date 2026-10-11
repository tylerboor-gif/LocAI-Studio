# LocAI v6.8.3 — issue status (new in this release)

All inherited findings and deferrals are carried forward below. No owner-live or visual claim is inferred from fixtures.

| ID | Finding | Disposition |
|---|---|---|
| SW-01 | Owner Mac preflight (2026-10-10): `TaiSpeechHelper.swift` compiles, signs and starts on macOS 26.5.2 / Swift 6.3.3 with **several Sendable / concurrency warnings** under `-swift-version 5`. | **Recorded for cleanup.** Planned fix: annotate the main-actor-bound `Speaker`/`Listener` state (`@MainActor`), make cross-task closures `@Sendable`, and move result handling onto the main actor, then build under Swift 6 language mode. Not a v6.8.3 gate; functional behavior has not yet been established by integrated owner smoke. Needs the owner's verbatim warning list. |
| SW-02 | Integrated Apple speech (live capture, synthesizer-reported heard ranges, barge-in, redirect) | **OWNER LIVE PENDING** — owner smoke Steps 0.2, 0.3 and 1. |
| LY-01 | Owner real-runtime self-check failed: missing question instructions. | Source corrected against published laya_mlx 0.3.0: nonempty instructions for all kinds, noul field and indexed score/legend mapping. Offline regression passes. **OWNER LIVE RERUN PENDING**; existing checkpoint is not corrupt and must not be redownloaded. |
| HX-502 | `hub-execution/502-complete-job` nondeterministic on this builder (fails on the untouched v6.8.2.3 baseline too) | Documented in `docs/qualification/v6.8.3/502-isolated/README.md`; Hub untouched by owner direction. |

| VO-01 | Paid voice observations lacked durable receipts | Implemented: host persists one canonical derived base-charge row on connection teardown; scoped by stable session economic ID with timing, rate/source, cap, consent and egress. Global Ledger sum includes the estimate; never settled. Abrupt browser/process termination can prevent teardown receipt; provider reconciliation remains unavailable. |
| SE-01 | Credential and launcher guard claims overstated source behavior | Documentation corrected: existing browser-held key may be POSTed to loopback broker unless launcher XAI_API_KEY is configured. Static client header plus Host/Origin checks; worker token is per-spawn. No key in socket URL/logs. No historical credential migration or per-launch client-token claim. |
| PLAN-01 | Longer October 10 master plan not available | Explicit qualification limit. Supplied audit and committed contract used; no exhaustive missing-plan closure claimed. |

## Inherited v6.8.2.3 register (unabridged)

# v6.8.2.3 issue disposition

Final candidate; not RELEASE. Proof refers to deterministic production paths, not live compatibility or real browser geometry. The attached frozen plan lists FS-01 only; Gate G additionally requires precedence and an owner-choice matrix, both included in the audit.

| Issue | Status | Result / limit |
| --- | --- | --- |
| RT-01 | Implemented / mounted proof | Duplicate lower spending control removed; right rail and receipts retained. |
| RT-02 | Implemented / mounted proof | Compact accessible create/cancel; Enter/Escape; shared Projects preserved. |
| RT-03 | Implemented / production replay proof | Session and target scoped presentation; old receipts retained. |
| RT-04 | Preserved / regression proof | Economic and Kimi Web/memory paths unchanged; owner accepted live checks not repeated. |
| HU-01 | Implemented / mounted proof | Contextual recommendations with explicit apply. |
| HU-02 | Implemented / owner geometry pending | Bounded role menu; real viewport approval pending. |
| HU-03 | Implemented / mounted proof | Output, parallel workers, review and ceiling visible; Execution separate. |
| HU-04 | Implemented / mounted proof | Fresh $2 Advisory; saved/approved legacy intent retained. |
| HU-05 | Implemented / owner geometry BLOCKED | Measured viewport chain; no real pixel proof. |
| HU-06 | Implemented / formula proof, owner pending | Measured expansion preserves pinned iframe; actual visible size approval pending. |
| HU-07 | Partial / owner measurement BLOCKED | Scoped scroll ownership CSS; no blind wheel interception. Wheel/touch measurement remains owed. |
| HU-08 | Implemented / production shared export | Pinned artifact package download exposed. |
| HU-09 | Implemented / mounted proof | Reconcile modal remains busy until processing ends. |
| HU-10 | Implemented / production proof | Native verification distinguished from hosted execution; reconciliation required for correction. |
| HU-11 | Implemented / production proof | Stopped-only attention; active helper readiness is Self-repairing. |
| HU-12 | Implemented / production proof | Root-linked names and bounded two attempts. |
| HU-13 | Implemented / deterministic proof, owner pending | Narrow stopped native acceptance with exact bytes, fresh native checks and durable scheduler lease; raw failures remain. |
| HU-14 | Implemented / regression proof | Unrounded stage-matched history, at least five samples and five independent jobs; no one-job calibration. |
| VV-01 | Implemented / production proof | Property/expected type validation before approval; genuine failure retained. |
| VV-02 | Implemented / captured fixture proof | Native file presence differs from assembled inline DOM; original export preserved. |
| VV-03 | Implemented / negative proof | Motion labels remain UNVERIFIED; pure syntax parser does not execute code. |
| VV-04 | Implemented / negative proof | No owner bypass for active work, archive, broken bytes, security, runtime or code gates. |
| VV-05 | Implemented / production proof | Independent read-only V&V with observability preflight and evidence categories. |
| RD-01 | Implemented / mounted proof | Valid image immediately opens interaction. |
| RD-02 | Implemented / mounted proof, owner touch pending | Rendered source slots including source 2, references and video endpoints. |
| RD-03 | Implemented / mounted proof, owner geometry pending | Five providers, 22 routes; optional slots replace route fan. |
| RD-04 | Implemented / mounted proof | Compact icon routes with accessible full names and selected labels. |
| RD-05 | Implemented / mounted proof | Real picker/error/list/key/focus/Escape paths; rehearsal only, zero Generate or Gallery writes. |
| NM-01 | Implemented / actual App proof | Visible editable per-surface prompts; explicit append preserves existing draft; no auto-send. |
| NM-02 | Implemented / storage and App proof | One exact canonical packet, durable route/edit history, source facts and Unknowns; Hub integration preset. |
| NM-03 | Implemented / negative proof, owner live V&V pending | Exact anthropic/claude-haiku-5-5 remains unqualified with unknown facts; no target inference or registry promotion. |
| FS-01 | Audit complete / selector deferred | Decision matrix and recommendation in financial audit; no financial redesign. |

Evidence: Gate A baseline six desired-behavior failures, Gate B and D immutable checkpoints, captured Tesseract owner export, permanent verification-truth/owner-exceptions/stabilization-controls/roundtable-presentation-scope/radial-slot-closure/qualification-drafts/typed-estimates and actual App tests. Raw attempted test logs remain alongside passing follow-up logs; the final fresh grid alone determines final deterministic qualification.

Deferred: Kimi speaker impersonation, three-way selector, unsupported model promotion, Governor promotion and Self-Build acceptance. Blocked: real browser localhost access (`net::ERR_BLOCKED_BY_CLIENT`) prevented geometry, wheel and touch evidence; no pixel acceptance is inferred from mounted tests. Hosted Shell large-file compatibility is still Unknown. Original revision 2 Tesseract source bytes are unavailable; the head-placement fixture is explicitly reconstructed, while revision 3 and original failure receipts are retained byte-for-byte.
