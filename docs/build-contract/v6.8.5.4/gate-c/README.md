> **Current status:** The owner explicitly accepted Gate C on October 25. The historical hold below is superseded. A newer B refinement centers the two-line readout on the actual stage/horizon, preserving the 15-second cadence; remaining D/E/F builder work and the pre-grid stop are in [the current handoff](../HANDOFF.md). Preserve the original receipts below.

# v6.8.5.4 Gate C — composer consolidation and owner header amendment

**IMPLEMENTED / OWNER FULL–MINI STOP & ROUTE SMOKE PENDING / NOT RELEASE QUALIFICATION.**

Branch `feat/v6.8.5.4-refinement`. Product implementation `4de05cd`; current source/test `f2e133789ebcfb0014890e3e4a5ee580c3f8f237`, tree `e1d86e309ac7f54c4044b4bf25c807e718e7ccd3` (the final difference is one test-only popup-placement assertion). Owner header amendment `9ab34cf` is preserved as a separate checkpoint. Version remains **6.8.5.3**. Gates A/B were reported verified working by the owner; the later 15-second/whole-row-centering request supersedes the original seven-second header requirement.

## Current behavior

- **Header:** Test Lab now rotates at **15 seconds**, matching the new owner direction; Welcome still has its original 15-second cadence. The greeting/date are centred across the entire canonical header row, including the existing title/tabs. One bounded header-local ResizeObserver measures the title/tab extent and reserves equal space on the right. CSS grid handles centering and responsive wrapping with no absolute overlay, new publisher, canvas or visual authority. At 1100/800 px the existing header content wraps rather than overlapping.
- **Stop:** A labelled compact **■ Stop** stays in the existing single composer action row for every live-session state, independent of empty text, draft, slash menu, invalid route, busy inference, selected next transport or approval. Mic/start, ↑ send and ↗ route retain their separate primary action. The redundant above-stage session Stop is hidden only when the Universal Composer owns controls; other hosts retain their fallback. The existing dock Stop remains when the Mini composer is closed; its genuine mic/session status remains visible with the Mini open. Expanded TAI has a visible Stop fallback.
- **Emergency route:** **Ctrl+Alt+.** (Control+Option+. on Mac) invokes the same owner Stop callback even if a picker, approval or layout makes the composer difficult to reach. It ends only the actual current non-Notes session and never clears an unsent draft. Native capture, paid-provider stop and look cancellation still use the exact existing controller path.
- **Routes:** The redundant permanent Destinations pill and its second popover are retired. Focusing/clicking the empty input discovers the canonical registry suggestions; ArrowDown can reopen them, arrows choose, Enter/Tab complete, and Enter or ↗ opens a resolved route. Escape/outside press/blur close the list without deleting the draft. Empty-discovery Tab can reach the next control rather than trapping focus. Mouse choice only fills the command; it does not navigate, send or generate. Duplicate named destinations now expose their explicit IDs in this same list; keyboard/mouse selection retains the original unsent prompt. Failure/already/committed route receipts keep their existing distinctions.

## C3 — reaction preview inventory and disposition

No equivalent graphics-reaction preview controls were found in the existing Diagnostics transport fixtures: these six are unique. They were therefore **rehomed**, not deleted. The same single TaiCompanion renders them into the existing **TAI Tuning → Diagnostics → Session & Test Fixtures → Graphics reaction previews** card through a DOM portal. No second scene/controller, event authority or store is created.

| Existing action | Preserved scene reaction |
|---|---|
| Route → Generate | focus Generate |
| Handoff → Hub | handoff Hub |
| Deliberate | deliberation across Interact/Projects/Collaborate |
| Settle | settled Interact result |
| Provider highlight | Generate pulse |
| Rest | return to unfocused rest |

All six retain their original labelled rehearsal log receipts. The ordinary companion rail no longer renders the disclosure. Visualization-only diagnostic harnesses keep their original controls; underlying tests and unique capability remain.

## Reproduced consent defect and bounded correction

While testing Stop with the real ambient-look confirmation component mounted, React reported `The result of getSnapshot should be cached` and hit Maximum update depth. `lookConsentRequest()` reconstructed a new object on every read while approval was pending. The source seam predates this gate; prior direct-look tests did not mount the pending external-store subscriber.

The browser store now caches one frozen public snapshot per pending request, separate from the private resolver. Request/answer boundaries replace it; reads are stable, and the resolver is never exposed. Allow/Cancel, default eight-second expiry, abort, replacement, native permission and per-look grant rules are unchanged. The mounted regression verifies the real prompt and Stop coexist, snapshot identity is stable and resolver-private, then cancels fail-closed. The existing direct-look permission/expiry/abort regressions pass. This fixes a reproduced UI subscription defect without expanding capture authority.

## C4 — retained rail checks

Long OCR retains tn-pre wrapping/overflow containment; Acceptance remains in the module-owned acceptanceStore across navigation. Existing On/Off, Diagnostics vs Decision Lab ownership, retained live transport/model/behavior settings and one app-wide host are protected by the passing rail/host/model/Tuning tests. No new speculative rail, Gallery #66, evidence #65, provider or financial change. Prior #54 closure is preserved.

## Focused evidence — 19 distinct files latest PASS

The frozen product source `4de05cd` ran **15 mounted files (14 PASS / 1 FAIL)** plus **4 live-session files (4 PASS)**. The sole failure was the historical Test Lab placement assertion looking for data-placement on the listbox instead of its new scroll-wrapper (which also contains the route-help line). Test-only correction `f2e133789ebcfb0014890e3e4a5ee580c3f8f237` asserts the same above/below behavior on the actual placement owner. That file then PASSes uncached in isolation.

Thus: **19 distinct selected files latest PASS; 20 execution events, 19 passing / 1 preserved failed; zero reused/skipped/unknown/not-run selected files**. This is focused builder verification, not a full 19-file execution on the test-only follow-up and not independent release qualification.

Commands and exits:

```text
node scripts/run-suites.mjs --suite mounted-ui v6854-composer-safety v6853-composer-action v6853-composer-fidelity tai-composer.tsx tai-void-composer taui-stage.tsx tai-rail-rehome tai-companion.tsx tai-model-cards tai-tuning-workspace tai-vision-evidence v6853-tai-host-lifecycle v6853-d2-navigation test-lab.tsx v6854-test-lab-header --no-cache --report-dir /workspace/artifacts/LocAI-v6854/gate-c-final-mounted
# exit 1: 14/15 PASS; original failure preserved
node scripts/run-suites.mjs --suite live-session v6853-direct-look v6854-ambient-continuation tai-ended-by v684-r1-lifecycle --no-cache --report-dir /workspace/artifacts/LocAI-v6854/gate-c-final-live
# exit 0: 4/4 PASS
node scripts/run-suites.mjs --suite mounted-ui test-lab.tsx --no-cache --report-dir /workspace/artifacts/LocAI-v6854/gate-c-placement-corrected
# exit 0: 1/1 corrected file PASS, current clean source/test
npm run build
# exit 0: version, typecheck, production build PASS on final product bytes
```

Raw receipts, including the failed original selection, are in [evidence](evidence/). Earlier development failures are retained externally at /workspace/artifacts/LocAI-v6854: obsolete Destinations/Stop-slot assumptions, changed suggestion-wrapper placement, an initially removed import still needed by command Help, the reproduced consent snapshot loop, and a browser harness targeting the existing fixture opt-in as a checkbox rather than its actual switch role. Corrections did not relax assertions about navigation truth, consent, Stop or single-host lifetime. Embedded Swift simulations are still NOT RUN without a compiler; no new native audio or paid-provider pass is claimed.

## Browser evidence

[Full text + Stop, light](screenshots/light-full-text.png) · [Mini text + Stop, light](screenshots/light-mini-text.png) · [Mini text + Stop, dark](screenshots/dark-mini-text.png).

[Centred header, 3440 light](screenshots/light-3440-header.png) · [1440 light](screenshots/light-1440-header.png) · [1100 dark](screenshots/dark-1100-header.png).

The frozen-source browser smoke uses **explicitly enabled deterministic fixture sessions**, not a genuine microphone or model. It exercises the real Diagnostics opt-in, one actual controller, real Full/Mini Stop clicks while slash suggestions are open, preservation of unsent text after Stop, then the actual ↗ route into Generate and the resulting **unsent** destination draft. Both themes PASS, with no launcher POSTs, no native/generation calls and no page errors. [Receipts](screenshots/receipts.json) measure centre error at **≤0.008 CSS px** against the whole row at 3440, 1440, 1100 and 800 px, with no document overflow. Fourteen screenshots show headers and Full/Mini text/slash controls. Browser context time zone is America/New_York. Linux/software graphics receipts do not establish owner-Mac audio/GPU behavior.

## Changed-file inventory since the previous accepted handoff

```text
docs/build-contract/v6.8.5.4/GATE-B-OWNER-AMENDMENT.md
src/components/LabComposer.tsx
src/components/TaiAppHost.tsx
src/components/TestLabGreeting.tsx
src/components/tai/TaiCompanion.tsx
src/components/tai/TaiConversation.tsx
src/styles/41-v6668.css
src/styles/71-v6852-void.css
src/utils/tai/senses/lookDirect.ts
src/utils/testLab/useLabComposer.ts
tests/mounted-ui/tai-void-composer.tsx
tests/mounted-ui/taui-stage.tsx
tests/mounted-ui/test-lab.tsx
tests/mounted-ui/v6853-composer-action.tsx
tests/mounted-ui/v6853-composer-fidelity.tsx
tests/mounted-ui/v6854-composer-safety.tsx
tests/mounted-ui/v6854-test-lab-header.tsx
```

## Required owner checkpoint and continuation

**STOP for Gate C Full/Mini visual acceptance and actual Stop/route smoke**, per [the attached build plan](../PLAN.md). The work is committed and pushed for review; the header amendment is included in this same review.

On the Mac:

1. Verify the header is centred across its full row and waits 15 seconds before each phrase change; check Companion/Tuning and narrow/light/dark.
2. Start the usual local session. With an unsent typed draft, a slash list, an invalid route, a voice picker or a pending response, verify **Stop** stays reachable and ends the actual session/capture without sending or clearing an unsent draft.
3. Repeat in Mini. With the Mini closed or TAI expanded, verify its existing visible Stop fallback; try **Control+Option+.** as the emergency route.
4. Click/focus the empty input to discover destinations. Choose with mouse/arrows, cancel with Escape, then use ↗/Enter for a route with a draft; verify arrival is truthful and nothing is sent/generated.
5. Confirm rehearsal is absent from the ordinary rail and available under Tuning → Diagnostics with all six labelled previews.

After acceptance continue **Gate D** compact Roundtable ticket context; **E** measured Hub cold-entry RCA (no speculative optimization); **F** bounded lint inventory/reduction; **G** final candidate/handoff and later authorized version/independent qualification sequence. Gates D–G remain unfinished. Previously verified #25/#61/#24/#54 remain closed. #71 stays open pending this control/visual acceptance. No main merge, release tag, public release, version bump or full grid.
