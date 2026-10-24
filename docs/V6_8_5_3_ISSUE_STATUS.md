# LocAI v6.8.5.3 issue and acceptance status

**Candidate / original qualification failed / recovery qualification blocked / not released.** The original complete uncached grid ran 324 tests across all 17 suites: 318 passed and 6 failed (zero skipped/reused/unknown/not-run). All six original failing files passed focused uncached checks on recovery. The one authorized new complete grid then executed 324 across 17 suites: 322 passed and 2 failed, zero skipped/reused/unknown/not-run. Both failures are current BUILD_STATE/RESUME `QUALIFICATION BLOCKED` heading requirements in historical v6.8.4.2 handoff tests; see the final recovery report for exact errors and source identity. Recovery implementation/test checkpoint is `634f3bf357d4c2d3bebc60244f9b875a7c374f33`, tree `cda9efc663d1161d7baf07701da457102aa943d1`, fingerprint `8d81f17dcd4038d5b5494912a401a49948a10f46452cc2b618d0da6f8c29c4be`; final full-grid checkpoint was `5595fc4a582b705fbaabff332d48fa9008dce8f2`. See the [original report](qualification/v6.8.5.3/gate-f/QUALIFICATION-REPORT.md), [recovery report](qualification/v6.8.5.3/gate-f/RECOVERY-REPORT.md), and per-file inventories. Source branch `claude/sharp-hopper-0ryj1s` was inspected at `8d388777a6b4d28736494df71385f494ffa0dfdc` (tree `ce0a4c22007571066374efbabc9d5e34a0ea6145`). Gate F is based on that accepted source in isolated branch `fix/v6.8.5.3-gate-f-qualification`; the owner-authorized version bump is to 6.8.5.3. This candidate remains unqualified.

| Area | Current disposition | Boundaries / follow-up |
|---|---|---|
| Screen capture geometry and retained vision evidence | Owner-reported real-Mac PASS | Full image framing, contextual Qwen description and inspectable evidence were observed. This does not certify all capture sizes or OS versions. |
| Camera optic and ambient state visuals | OWNER VISUAL PASS | Visual-state acceptance only; native camera/ambient lifecycle remains separately bounded. |
| Universal Composer destination navigation | OWNER FUNCTIONAL PASS | Slash navigation and unsent drafts worked; this is not blanket approval of popup presentation. |
| Destinations popup | PARTIAL VISUAL PASS | Positioning improved. The redundant pill retirement is deferred to #71. |
| Conversational flow | Encouraging owner smoke | Not blanket acceptance of native SpeechAnalyzer turn timing or first-attempt barge-in. |
| Mini TAI persistence, profile changes, Hex Tunnel, privacy/consent, local vision lifecycle | Candidate behavior with existing deterministic receipts | Other owner acceptance remains pending unless a specific receipt or the owner evidence above covers it. The independent 6.8.5.3 grid is pending. |
| macOS 27 | Read-only compatibility inventory | `docs/architecture/macos27-seams.md`; no compatibility implementation is included. |
| GitHub #71 | DEFERRED / NEXT BUILD | Greeting/date relocation, rotating Welcome phrase, possible Destinations pill retirement, duplicate Stop removal only after parity, mic/listening status preservation, and slight stage-height recovery. Do not implement here. |
| Ambient listening lifecycle, Logic Pro coexistence, Always On | NOT PASSED / NOT FAILED | Remain owner-Mac acceptance work. |
| Native voice, camera, GPU, provider-live checks | Pending where not specifically evidenced | No paid calls or Mac-native operation from this environment. |
| Test assertions previously reported as pre-existing | Must execute in the authorized complete grid | `tai-apple-brain.ts` / `v685.m3.qwen_control_unchanged`; `taui-stage.tsx` / `v6831.g.readiness` and `v6831.g.consent_and_voice`. No exclusion or waiver. |

No issue is closed by this status. No production feature work, financial/Governor authority changes, paid calls, stable merge, tag or official RELEASE is authorized.

## Qualification blockers

- `tests/mounted-ui/app-root.tsx`: current release-heading owner-status assertion.
- `tests/mounted-ui/taui-stage.tsx`: two historical readiness/consent UI assertions cannot find their expected rendered nodes.
- `tests/live-session/tai-apple-brain.ts`: `v685.m3.qwen_control_unchanged` did not establish shared-memory recall.
- `tests/bench-integrity/owner-plan-authority.ts`: missing expected `docs/build-contract/v6.8.5.3/HANDOFF.md` path (the remaining checks in that file were not reached).
- `tests/bench-integrity/v6842-engineering-handoff.ts` and `v6842-r1-engineering-handoff.ts`: stale hard-coded expected APP_VERSION `6.8.5.1`.

All results are preserved; the candidate is not qualified. No issue is closed by this report.

## Bounded recovery status

The original six failures and their complete archive are preserved. Their focused corrections and version, forced typecheck and production build pass. One new uncached 17-suite grid completed 324 tests with 322 PASS and two FAIL. Both failures arose from the current BUILD_STATE/RESUME headings saying qualification in progress while two historical handoff assertions require the literal blocked disposition. The complete evidence archive and exact results are linked in the recovery report. No issue is closed; #71 remains deferred. No further qualification attempt is authorized by this recovery.
