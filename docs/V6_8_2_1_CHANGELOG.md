# v6.8.2.1 changelog and defect-to-fix RCA

## 2026-10-09 — c3 Kimi standalone-tool corrective (same version)

Implemented Moonshot Search Basic, Search Pro and URL Fetch using documented standalone REST APIs, canonical tool/service-price entries and the existing broker, wallets and receipts. Removed the retiring `$web_search` echo and Kimi endpoint probing. Preserved complete reasoning/tool continuations, mixed batches and streamed arguments; durable dispatch records prevent duplicate paid execution on retry/resume. Basic is the normal Web service; Pro and Fetch are explicit settings. Existing surfaces share these adapters, and Web availability/authorization/use/withholding remain distinct.

Search/fetch fees settle separately from inference only on documented billable outcomes; lost outcomes retain bounded exposure. K3 cache-write pricing, Roundtable peer/continuation economics, Hub safeguards and version 6.8.2.1 are unchanged. Compare's Kimi usage adds all hops and remains busy through continuation; Kimi-only sessions can submit.

Affected production-path regressions and the build pass. The attached baseline fails the same mounted five-seat Web replay; corrected Kimi searches and answers, including bounded-uncertainty continuation to GLM/Claude. All prior 16-suite evidence is carried unchanged; no new full-grid run or live compatibility claim. No paid calls. Disposition BLOCKED; owner acceptance remains pending. See [V6_8_2_1_KIMI_CORRECTIVE.md](V6_8_2_1_KIMI_CORRECTIVE.md).

Frozen owner plan: `docs/build-contract/LocAI_v6_8_2_1_STABILITY_HUB_ROUNDTABLE_FULL_SEND_RADIAL_BUILD_PLAN_2026-10-08.md` (SHA-256 5520bcdf…). Version 6.8.2.1.

Disposition: **BLOCKED** (see docs/build-contract/V6_8_2_1_QUALIFICATION_CLAIM_DELTA.md). Owner smokes pending (docs/V6_8_2_1_OWNER_SMOKE.md).

| v6.8.2 owner observation | Root cause (source) | Fix | Proof | Limits |
|---|---|---|---|---|
| Roundtable seats refused ("$1.30 … only $1.00 remains") | Broker counted 4 tokens/char; optional output caps were never sent, so the broker used the model maximum; any unresolved exposure blocked every later seat | One estimator (UTF-8 bytes of the transmitted request); Roundtable sends an 8,192 cap in each provider's contract field; only unbounded *and* unauthorized exposure blocks; failed seats are not forwarded or auto-retried | R1 conversation test fails on v6.8.2, passes now | Reasoning-in-cap unverified for 5 providers (exposure stays Unknown there) |
| Compat providers sent `max_completion_tokens` | Blanket OpenAI rule in the compat sender | Field read from `modelContract.outputCapFor` | per-provider probe + R1 | — |
| Late "Resume with…" after files committed | Review never ended the execution lease; verification-driven Review/Done skipped it too | Lease ends on Review and on verification-settled Done; legacy leases repaired on load | canary closeout + lifecycle (+ reload) | — |
| `ac-canary-html-display` FAIL | Observer appended after `</html>` landed in `<body>`; `textContent` counted LocAI's script | Visible-text comparison excluding injected/non-rendered nodes, whitespace as rendered | canary test fails on baseline, passes now (emulated DOM) | Real browser = owner smoke 0 |
| Review could not close | Inconclusive verification mapped to "has not run" | `inconclusive` artifact state; owner judgment per criterion (never PASS, never for FAIL) | lifecycle test | — |
| Paid "Plan" offered in Review | Header fallthrough | Review CTA (Accept / Review verification / Inspect) + $0 verify | lifecycle test | — |
| Two Unknown switches | — | Spending posture + Full Send | L1 + posture test | Guided Draft defaults completed in the surgical reissue below |
| Detached popovers | backdrop-filter ancestors capture `position:fixed` | containing-block-corrected coordinates | none (needs browser) | owner smoke 0 |
| Radial clutter / dead list / prompt-text picker | — | Gallery rehearsal rewrite | T1 + App test | visual feel = owner smoke 0 |

## Surgical corrective reissue — 2026-10-09 UTC (same version)

Continued from the shipped v6.8.2.1 ZIP, preserving its completed Roundtable, canary, Radial and authority work. No version bump, dependency upgrade, redesign or RELEASE stamp. The full policy/evidence audit is `V6_8_2_1_CORRECTIVE_REISSUE.md`; the frozen contract and all 34 IDs remain intact.

| Delta defect / gap | Source cause | Corrective change | Targeted proof | Remaining boundary |
|---|---|---|---|---|
| Draft required operational choices without guidance | Composer had no recommendation using connected presets/fitness; New job used old unconstrained defaults | Goal/workspace/output summary, connected crew suggestion, local safe defaults, preserved explicit source/model/crew, advanced run disclosure; actual Hub passes Connections | `v6821-guided-draft.tsx` mounts Composer and Hub New job | No paid planning just to choose setup; owner visual remains pending |
| `probe.txt` asserted execution without native evidence | Adapter lost shell-call boundaries and export hash receipt | Durable sanitized raw response plus native call order/runtime/request IDs, actual execution-role/attempt attribution, observed listings and immutable manifest; mismatched runtime refuses import | `v6821-execution-provenance.ts` | Replayed native events are not live provider compatibility or wall-clock proof |
| Hosted Shell quota refusal looked like generic config/retry | Dispatch error lacked file-limit class; synthetic retrieval count was overstated | Typed nonretryable file-limit holdpoint, truthful readiness, no switch/repeat; separately approved real contained npm/Vite/Three alternative | Native HTTP 400 replay; real installed 14,691-file dependency tree / required build profile in `v6821-contained-large-build.ts` | Hosted Shell file ceiling compatibility UNKNOWN; scratch not proven exempt |
| Full LocAI contained build rejected Vite | Approved app-env wrapper hid its literal child tool from profile executable derivation | Derive explicit wrapped tool only from approved app-env command; arbitrary wrappers/network tools still refused | `v6821-contained-profile.ts` exact staged source build | Existing offline toolchain guard, not an OS sandbox |
| Repeated completed action could dispatch again | Native adapter did not check its durable delivery binding before dispatch | Same action+input/policy/output/model binding imports hash-checked checkpoint without provider work; changed identity/bytes refuse reuse | Delivery-failure / retry / tamper tests | Explicit causal repair or new action remains separately authorized |
| Full Send Stop could remain active after reopen | Stop aborted work but left spend authorization armed/bound | Stop records disarm, preserves authorization history; reopen/reapprove never resurrects it. Job alert crossing and role-hard-stop audited without expanding authority | `v6821-authority-lifecycle.tsx` native broker + held in-flight Stop | Role wallets and execution allowances remain hard; prior dispatched billing cannot be undone |
| Review recovery described hypothetical worker replacements | Coverage presentation outranked actual produced-output state | Canonical completed/produced/verification/owner/spend/setup/environment copy | Mounted Review/inspector + phase/checkpoint/lease matrix | Existing failure/repair approval rules retained |
| Missing preview controls / quality-copy evidence | Missing artifact ignored host close ownership; quality label used timing heuristic | Single close ownership in all branches, loading/error/reload controls; typed manual/adaptive quality cause | `v6821-preview-quality.tsx` | Real iframe contrast, popover and Test Lab layout remain unqualified |

Incremental evidence: shipped 16-suite green grid carried forward unchanged; only new/affected tests run. 10 integration + 10 Self-Build fresh fixture workflows completed (including bounded repair/reload), with real contained checks/packages and model transports replayed. These are regression robustness, not a >85% probability claim. All five owner smokes remain pending; disposition BLOCKED.
