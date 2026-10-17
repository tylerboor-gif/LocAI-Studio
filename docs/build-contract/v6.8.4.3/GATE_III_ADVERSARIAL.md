# Gate III — focused deterministic integration verification

29 distinct selected files have latest PASS. Final broad selection: 28 executed, 27 PASS / 1 FAIL (test sequencing defect: the activity-lock test correctly left a quiet window before later fixtures enrolled). Original failure retained. Bounded corrections/retests and release-note checks cover 6 additional file executions, all PASS: 34 selected final-window events, 33 PASS / 1 original FAIL, zero skipped/reused/unknown. Earlier exploratory failures (Blocked return mistaken for thrown exception, a new JSX fixture missing a brace) remain external, as does Gate II's corrected UI typecheck failure. No historical result is rewritten.

Version check PASS. Forced typecheck PASS. Production build PASS after deleting only generated dist and cleaning TypeScript build state; type compilation and Vite executed. Build warnings about chunks/dynamic imports remain nonblocking. Affected-source lint is still FAIL: 3 inherited errors / 0 warnings in nine changed source paths, unchanged per path/rule/severity; the additional release-note file is clean. The prior whole-source result remains 295 errors / 194 warnings (original 346 / 194). No whole-source lint PASS or new whole-source inventory is claimed.

## Coverage map against the owner's fourteen requirements

| Requirement | Executed production coverage |
| --- | --- |
| 1 Remote local-execution refusal | remote-lane.ts: nested latch, sibling job-file workspace, generic script runner, prepare/profile runner, session prepare/verify/runCheck/tool, dependency readiness. Launcher direct routes, registered-root verification and bench candidate wiring source-audited; the same guard rejects remote roots. |
| 2 Local publishing denied | Production publisher with fixtureExecution false; ordinary local Self-Heal remains tested separately. |
| 3 Forged browser authorization | Real GitHub route rejects hostile origin and forged localhost capability; native grant is independently required. |
| 4 Native denial | Actual production grant and final PR denial paths; no write on denial. |
| 5 Outbound exclusions/limits | Real transfer excludes credentials/evidence; rejects strict secrets, symlinks, nonregistry locks, a file over 32 MiB and more than 2,000 entries. Real repository measured separately without increasing limits. |
| 6 Invalid checkpoints | Altered source produces failed/unapplied receipt; wrong job identity, unexpected ZIP entries, oversized input, unapproved dependency edits and receipt tampering cannot publish. |
| 7 Exact identity | Shipped helper runs on an extracted issued archive; remote pre/post hash equals independently computed received-byte subset hash; scratch Git readback matches exact file bytes. |
| 8 Failed publication | Ambiguous blob write remains publication-uncertain; verified bytes retained; explicit retry confirms SHA without another provider run. |
| 9 Idempotency | Same checkpoint/publication request returns the same SHA; existing publisher restart and uncertain-write recovery tests retained. |
| 10 Ref restrictions | Divergent branch, explicit branch/ref/force/tag inputs refused; fake transport also asserts every ref update is non-force; baseline unchanged. |
| 11 Ordered WIP | Normal → failed-check bound WIP → normal checkpoints have exact parent ancestry. Actual provider terminal handling publishes available WIP; empty output produces no checkpoint. |
| 12 Draft PR | Native exact preview, head/target/source identity, draft request and STOP. Transport rejects unexpected calls; no merge or issue closure. |
| 13 Real UI workflow | IssueJobPublishing mounted through launcher client: verified/uncertain distinct, retry saved publication, exact pushed SHA; local lane blocked. Hub dispatch and check callsites audited. |
| 14 Existing regressions | All eight current Work Queue files, GitHub service/mutations, actual contained acceptance/build, provider recovery and delivery, Ledger hydration/history, wallet/economic authority, product truth, manifest/evidence hygiene. |

Fixtures substitute only provider/GitHub transport/native owner presence; they execute the production coordinator, helpers, publisher, client, UI and real scratch Git. The harness conservatively downgrades some behavioural assertion labels because source transfer reads repository helper files. Preserve those emitted labels; no claim registry or harness was weakened to force evidence grades. These are deterministic engineering observations, not independent qualification, cryptographic remote attestation or live provider/Mac acceptance.

The process activity test explicitly proves an independently detached child survives tracking release. The lock/quiet period is not OS isolation. Production local-lane publication therefore remains denied. Returned remote receipts are model-environment evidence. No runtime output bytes means no WIP proof; runtime termination/cancellation can make retrieval impossible.

Raw evidence: external `LocAI-v6.8.4.3-D-integration`, all process metadata/stdout/stderr and runner per-file logs, original failures and bounded corrections. `GATE_III_FOCUSED_RESULTS.json` defines the final selected window; the final engineering report also accounts for earlier executions. No full qualification grid or paid provider request was run.
