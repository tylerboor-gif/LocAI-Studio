# v6.8.5.1 corrective engineering evidence — owner-smoke hold

ENGINEERING CANDIDATE / GATE F REVIEW HOLD / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED.

- Branch: `codex/v6.8.5.1-owner-smoke-reissue`.
- Frozen product source: `d5bb8803d86953ac4b2d50d59f66793643d4e0a8`; tree `c7172d4c57daa8f28b28cb4ce9029d3667a55129`. The following closeout changes documentation/evidence only.
- Non-documentation source fingerprint: `f218444ba33fbdf908189fa326a125e809d262522b0323b581de847cad140bd3` (1227 entries). Exact algorithm and file checksums: [source identity](reports/gate-4/final-source/source-identity.json) and `NON_DOCUMENTATION_SHA256SUMS` beside it.
- Exact Opus parent: `5caa29fc275d885444852cf9421609e1de9ed1f8`; main/qualified v6.8.5 `0a557f3108c9a535645a1ad70fd67cb7c952b0c9` untouched.
- Gate checkpoints: 0 `fa4c713`; 1 `18eb546`; 2 `44ba4f6`; 3 `1904180`; 4 provisional `1d4c4fc`, final product freeze `d5bb880` (text Look cancellation follow-up). Git history retained.

## Engineering checks

**29 distinct focused test files have latest PASS results, uncached, zero reused/skipped/unknown/not-run among those selections.** This is a per-file engineering index across gates, not a full qualification grid or an independent qualification result. The runner records each actual commit, dirty state and whole-tree hash; development runs intentionally include uncommitted engineering changes. Reports and per-file logs are copied verbatim, including every failed intermediate attempt. The final product differs from the browser source `1d4c4fc` only by the one-line text cancellation classification plus its focused test; browser/rendering inputs are unchanged. The new text/controller proof passed on those exact working bytes before commit.

- [Latest result per file, all attempts and exact log references](reports/gate-4/focused-receipt-index.json). External paths in original receipts are historical locations; copies retain the same relative path below `reports/`.
- [Final version/typecheck/build](reports/gate-4/final-source/): all exit 0, version6.8.5.1. Build retains known chunk/dynamic-import warnings. Clean checkout at start; documentation closeout does not alter the frozen non-documentation source. Clean after evidence commit is verified separately.
- [Original-versus-corrected changed files](reports/gate-4/changed-files.tsv).
- Original failed development attempts are retained: obsolete inline/manual-readiness and native-select expectations, phase timing assertion, status badge/review-hold/lineage omissions, and the new fixture's optional absent-error expectation. No prior qualification evidence or frozen financial golden was edited.
- Browser harness intermediate failures are retained too: empty-placeholder sizing (fixed), inherited 760px pinned-shell limitation (documented), incorrect role selector and Vite HMR duplicate-module instrumentation (corrected harness). No provider/Mac result is inferred from them.
- Whole-source lint remains inherited FAIL; no lint PASS claimed. No 17-suite grid, paid provider call, model download, main merge or tag.

## Browser evidence and reference comparison

Actual product React/CSS/WebGL2 in isolated Chromium, scripted launcher/MLX responses, synthetic JPEG, no production browser data or physical device. Mac MLX/Metal, native voice, memory peaks and semantic quality are not proven by these fixtures. `vision-receipt.json` records Chromium version, launcher requests, measurements and zero page/shader errors. Non-loopback requests (external font/Grok extension) were blocked by the harness; no cloud image egress.

| Visual | Owner reference executed in browser | Product corrective source |
| --- | --- | --- |
| Camera iris | [Reference](reference/reference-camera.png) | [Seven-blade iris](browser/horizon-camera-dark.png) |
| Screen | [Reference](reference/reference-screen.png) | [Screen examination](browser/horizon-screen-dark.png) |
| Light / reduced motion | Reference HTML includes these variants | [Product](browser/horizon-screen-light-reduced.png) |

- [Wide confirmation](browser/vision-confirm-1440-dark.png), [narrow confirmation](browser/vision-confirm-760-dark.png), [long answer](browser/vision-long-answer-dark.png), [shared export menu](browser/conversation-export-dark.png).
- [Intelligence at1000px pinned](browser/diagnostics-intelligence-1000-dark.png), [activity at760px unpinned](browser/diagnostics-activity-760-dark.png), [native apps light](browser/diagnostics-native-760-light.png).
- [Composer light](browser/composer-1440-light.png), [composer narrow](browser/composer-760-dark.png). `surfaces-receipt.json` contains measured empty/h/he/clear stability (<=1px) and textarea growth<=148px, draft survival, diagnostic widths and no capture/inference calls.
- Vision sheet: fixed actions in viewport at1440x900,1000x800,760x850; no horizontal overflow, unchanged allocated stage height; Tab/Shift+Tab containment, Escape/focus restoration; actual seven-point clip has the same pixel radius on rectangular hosts; cancellation clears the clip.
- Inherited shell limitation: both global rails pinned at760px leave148px for the workspace. Use existing Unpin for readable Diagnostics. No global viewport/shell redesign was authorized.
- The prototype's continuous held camera view is intentionally adapted to one still per consent. The green capture cue ends when the native capture returns; a held preview is not recording. Schematic screen regions are processing presentation, not claims of model-generated object boxes.

## Acceptance and next action

Owner PASS retained: real Qwen vision readiness (~3.8GB observed peak), native one-shot camera capture, exact preview, Roundtable JSON download. Initial black camera image was intentionally lens-covered. **Required owner-Mac acceptance:** approved webcam and screen stills → grounded spoken answers in normal eligible Qwen voice/hybrid conversation; revised iris/frame choreography, containment, repeat/cancel/Stop, compositor/Diagnostics/export presentation. See `docs/V6_8_5_1_OWNER_SMOKE.md` for startup and short checks.

The v6.8.5 ambient lifecycle, Logic Pro coexistence and Always on checks remain OWNER-ACCEPTED DEFERRED VERIFICATION, NOT PASSED/NOT FAILED. Qwen memory recall owner-observed/automated check incomplete; some warm speed measurements absent; barge-in first-attempt reliability imperfect. Provider-live reliability is not claimed. Named design-system skill files were absent; existing LocAI controls/tokens were followed. No runtime use of reference HTML.

Cloud-Sol stops here. Luna independently reviews note parity and qualifies only after owner acceptance and separate authorization. Nothing is merged, tagged or released.

## Latest focused file outcomes

| File | Result | Receipt |
| --- | --- | --- |
| `tests/bench-integrity/owner-plan-authority.ts` | PASS | [report](reports/gate-4/authority-final/summary.json) |
| `tests/bench-integrity/permanent-suites.ts` | PASS | [report](reports/gate-4/integrity/summary.json) |
| `tests/bench-integrity/plan-intent.ts` | PASS | [report](reports/gate-4/final-source/claims/summary.json) |
| `tests/bench-integrity/v6842-engineering-handoff.ts` | PASS | [report](reports/gate-4/lineage-final/summary.json) |
| `tests/live-session/tai-apple-brain.ts` | PASS | [report](reports/gate-4/preserved-live-session/summary.json) |
| `tests/live-session/tai-native-broker.ts` | PASS | [report](reports/gate-4/preserved-live-session/summary.json) |
| `tests/live-session/tai-native-launcher.ts` | PASS | [report](reports/gate-4/preserved-live-session/summary.json) |
| `tests/live-session/tai-qwen-vision.ts` | PASS | [report](reports/gate-4/preserved-live-session/summary.json) |
| `tests/live-session/tai-senses.ts` | PASS | [report](reports/gate-4/preserved-live-session/summary.json) |
| `tests/live-session/tai-spotlight-conductor.ts` | PASS | [report](reports/gate-4/preserved-live-session/summary.json) |
| `tests/live-session/v684-qwen-conversation.ts` | PASS | [report](reports/gate-4/text-look-cancel-final/summary.json) |
| `tests/mounted-ui/app-root.tsx` | PASS | [report](reports/gate-4/release-notes-final/summary.json) |
| `tests/mounted-ui/export-button-portal.tsx` | PASS | [report](reports/gate-3/mounted-surfaces/summary.json) |
| `tests/mounted-ui/tai-appearance-save.tsx` | PASS | [report](reports/gate-4/preserved-mounted-ui/summary.json) |
| `tests/mounted-ui/tai-companion.tsx` | PASS | [report](reports/gate-4/frozen/mounted/summary.json) |
| `tests/mounted-ui/tai-composer.tsx` | PASS | [report](reports/gate-4/vision-stop-composer/summary.json) |
| `tests/mounted-ui/tai-rail-rehome.tsx` | PASS | [report](reports/gate-3/mounted-surfaces/summary.json) |
| `tests/mounted-ui/tai-retrieval-approvals.tsx` | PASS | [report](reports/gate-4/preserved-mounted-ui/summary.json) |
| `tests/mounted-ui/tai-stabilization.tsx` | PASS | [report](reports/gate-4/preserved-mounted-ui/summary.json) |
| `tests/mounted-ui/tai-tuning-workspace.tsx` | PASS | [report](reports/gate-4/preserved-mounted-ui/summary.json) |
| `tests/mounted-ui/tai-vision-evidence.tsx` | PASS | [report](reports/gate-4/frozen/mounted/summary.json) |
| `tests/mounted-ui/v684-r1-settings.tsx` | PASS | [report](reports/gate-3/mounted-surfaces/summary.json) |
| `tests/mounted-ui/v684-tai-stage.tsx` | PASS | [report](reports/gate-3/stage-export-r2/summary.json) |
| `tests/provider-wire/canonical-cost-authority.ts` | PASS | [report](reports/gate-4/preserved-provider-wire/summary.json) |
| `tests/provider-wire/roundtable-seat-receipts.ts` | PASS | [report](reports/gate-4/preserved-provider-wire/summary.json) |
| `tests/provider-wire/roundtable-tool-call-isolation.ts` | PASS | [report](reports/gate-4/preserved-provider-wire/summary.json) |
| `tests/storage-integrity/tai-appearance-store.ts` | PASS | [report](reports/gate-4/preserved-storage-integrity/summary.json) |
| `tests/storage-integrity/tai-session-evidence.ts` | PASS | [report](reports/gate-4/preserved-storage-integrity/summary.json) |
| `tests/storage-integrity/v684-tai-transcripts.ts` | PASS | [report](reports/gate-4/preserved-storage-integrity/summary.json) |
