# Owner-Visual Corrective Reissue II — ready for owner review

The three corrections in [the owner instruction](OWNER-VISUAL-II-PLAN.md) are implemented and their focused builder verification is complete. This report supersedes [Reissue I](HANDOFF-REISSUE-I-c8dc830.md); previous source commits and evidence remain preserved. **Stop for owner visual review. No RELEASE designation or qualification.**

## Identity and boundary

Branch `feat/v6.8.5.4-refinement`, preserved baseline **c8dc8305c1e3287a944c217b78655138090f72cc** and its frozen source **2297384e4e91092635215d49670ad9e891c1a032**. Implementation commits: `25bf4b6` and final source/tests **067cf23761e1d679b29ce37ba92a50aed89656c3**. The push includes a later documentation/evidence-only closeout; no source changes follow 067cf23.

[Final immutable Git-blob source identity](evidence/visual-ii/source-identity-final.json): tree **`e0fc1c21a159552070d0c51811db6893c4c26c1b`**; builder digest **`0e7ee7df374e57a1b0ffc4eca1d59bf2ef39961558fca0c06ee6bf9c2c141715`**, 1,303 entries. Algorithm excludes docs/**, BUILD_STATE.md and RESUME.md and is recorded with every file hash. This is builder evidence, not a qualification identity.

Version authorities remain **6.8.5.3**. Accepted A/C behavior, composer handoff/persistence architecture and model/provider authority remain intact. Gate E/#53 is **DEFERRED, OPEN and UNRESOLVED**, untouched. No wallet hydration, archived-job, Ledger, financial, model registry, eligibility, pricing, microphone capture, consent, session broker or live-provider protocol changes. No paid provider calls, full 17-suite grid, independent qualification, version bump, merge or tag.

## 1. Compact Google Search activity

`ToolDisclosure.tsx` and `06-workspace.css` keep the existing response-owned disclosure and event IDs. Optional sources remain collapsed by default, with ordinary ordered links, actual event status and an explicit structured-source count. A search with no structured citations says so; prose URLs are not promoted into structured citations. An unsearched answer gains neither a disclosure nor search expense.

Mandatory original Search Suggestions remain visible in the same compact activity group. Five independent fragments can wrap together instead of becoming five bubble-wide stripes. The outer iframe viewport is measured against its text/widgets, including a width probe when an inactive conversation becomes visible. Provider DOM, CSS, HTML, branding and destinations are not rewritten. Container widths are fitted with a responsive **640 px maximum**; heights remain **40–320 px**. Oversize or unmeasurable fragments receive a labeled, scrollable fallback. Measurement is bounded, observes layout/font completion, and disconnects on unmount. Scripts remain disabled with the original sandbox permissions. Sender/engine parity and persistence were not rebuilt or changed.

Real Chromium, both themes, desktop **1440×1000** and narrow **390×1000**, five differently sized fragments plus a separate suggestions-only event:

| Viewport width | Five measured fragment widths | Heights |
|---|---|---|
| 1440 | 134, 194, 269, 334, 414 px | 51–66 px |
| 390 | 134, 194, 269, 334, 344 px | 51–66 px |

The narrow oversize fragment uses the bounded fallback. Tests check original `srcDoc`, sandbox restrictions, required visibility with sources closed/open, actual source links, and width recovery after hiding/showing the conversation. A supplied destination link is clicked and opens the unchanged URL in a new tab; its destination is intercepted locally, with no Google request. [Measurements](evidence/visual-ii/search-browser/metrics.json), [script/exit](evidence/visual-ii/candidate-browser-search.exit).

Screenshots: [light, collapsed](evidence/visual-ii/search-browser/light-1440-search-collapsed.png), [light, expanded](evidence/visual-ii/search-browser/light-1440-search-expanded.png), [dark, expanded](evidence/visual-ii/search-browser/dark-1440-search-expanded.png), [narrow light](evidence/visual-ii/search-browser/light-390-search-expanded.png), [narrow dark](evidence/visual-ii/search-browser/dark-390-search-expanded.png).

Google's grounding [display/retention terms](https://ai.google.dev/gemini-api/terms#grounding-with-google-search) and [documentation](https://ai.google.dev/gemini-api/docs/grounding/search-suggestions), already captured in the [dated source excerpt](evidence/candidate/google-terms-excerpt.txt), were reviewed. Associated suggestions are not hidden behind the optional disclosure. No persistence, expiry, tracking, billing or evidence-ledger behavior was expanded or weakened. Fixtures do not certify every future provider fragment or the application's broader retention/commercial-use compliance; that existing policy question is outside this presentation correction. Original branded provider HTML remains the authority for its content.

## 2. Returned Research Target findings first

`ResearchTargetPill.tsx`, `researchFindings.ts` and the localized inspector CSS now provide three compact sections:

1. **Research findings first:** recognized proposed field values, their canonical counterparts, model-reported confidence/verification **claims**, associated reported URLs, contradictions, missing evidence, researcher identity and incomplete state. Example: **Candidate: 256K · Canonical: Unknown · Requires verification**. Unsupported fields remain unresolved, in a small disclosure.
2. **Canonical qualification state:** the frozen packet's original Known/Unknown values and provenance, separate and unchanged.
3. **Original evidence and provenance, collapsed:** exact packet/model/provider IDs, discovery/account, route history, recommended checks, original brief, submitted prompt, complete raw reply including JSON/checklists, source URLs and original tool events.

Extraction uses only supported Markdown field tables and explicitly labeled JSON qualification/integration/research blocks. It recognizes exact canonical field keys and a conservative alias list, requires the exact target ID, refuses wrong-model rows/blocks, and never selects between conflicting proposals. Parsing is bounded to 160,000 reply characters/4,000 lines with bounded proposals; raw evidence remains complete. Ambiguous or malformed blocks remain available for manual inspection. “Verified” and “PASS” remain model narration, never verification receipts or registry authority. Reported source URLs are not independently verified provenance. Parsing is deferred until the inspector is open; typing through a transcript of closed pills does not repeatedly extract findings.

The existing `researchHubSeed()`, `model-integration` preset and `research-evidence.json` intake are unchanged. No derived matrix replaces the original packet/reply. Focused tests prove exact original evidence, Unknowns and previously Known values survive, with normal sends, per-seat associations, replay/export and durable Hub input. Existing explicit Create/Plan/Approve/Run gates remain in charge; opening a Hub draft causes no execution or spend.

Screenshots: [desktop light](evidence/visual-ii/search-browser/light-1440-research.png), [desktop dark](evidence/visual-ii/search-browser/dark-1440-research.png), [narrow light](evidence/visual-ii/search-browser/light-390-research.png), [narrow dark](evidence/visual-ii/search-browser/dark-390-research.png).

## 3. Existing Full composer footer owns the passive live readout

`sessionPresentation.ts` projects the existing session/runtime capture facts; it has no subscriber, timer, state machine or microphone authority. TaiAppHost passes this projection to LabComposer. The same privacy projection is used by TaiConversation. **Mic on requires actual `captureActive` through the established runtime projection**, not readiness, selection, permission or connection alone. The Full footer shows concise posture/capture/destination text, with microphone state first so it remains legible when constrained. Full privacy/egress detail and readiness remain accessible; errors, permission feedback, start blockers, notices and slash-route feedback retain their priority in the same footer. No controls or rows were added to the composer.

`TaiStage` no longer renders the status header. `placeStatus()` and all calls, the obsolete helper/import/assertion and unused `.taui-status` styles are removed. Other consumers of `parts.status` still work. The existing **Stop speaking** action is placed in the session settings, retaining its callback; the composer's Stop remains unchanged. No hidden interactive stage-status row exists.

The pre-existing one-line leading stage allowance is retained in the existing first grid track, with the same one-line plus existing 10 px gap in its flex fallback. This prevents retiring the label from resizing/pulling the accepted visualization and bottom-anchored Void. No stage appearance knob, shader, animation or frame-position adjustment was introduced. Mini keeps its dock live readout and original readiness footer, suppressing a duplicate parked Full readout. Two label-only truth corrections keep Google egress named Google and keep ambient playback from reporting microphone off while capture facts are on.

[Real-browser rectangle summary](evidence/visual-ii/geometry-summary.json), [raw matrix](evidence/visual-ii/status-browser/metrics.json): **18 before/after comparisons**, both themes at **3440×1440**, **1100×1000**, **800×1000**. The reference uses the prior candidate's actual LabComposer/TaiCompanion/TaiConversation and retired CSS, with unchanged shared rendering dependencies. It is a component/layout comparison, not a full historical native-app replay.

| Geometry | Before → after |
|---|---|
| Empty/slash composer height | 106 → 106 px |
| Long-prompt composer height | 218 → 218 px |
| Textarea height, empty / long | 36 / 148 → 36 / 148 px |
| Footer height / toolbar row count | 30 px / 1 → 30 px / 1 |
| Textarea-to-footer clearance | 10 → 10 px |
| Void, stage, host and control rectangles | max absolute difference **0 px** |
| Input/footer width rounding | max **0.46875 px**; no height/position change |

The browser checks **168** state snapshots: **85%, 101%, 110%, 150%**, resting/thinking/speaking/listening, microphone off, pending permission and local/Google/xAI capture facts, across the six theme/width combinations. The recorder asserts the actual renderer setting, visible Horizon and explicit microphone text. **85/101/110 use the real size control; 150% is an existing-Horizon-bus fixture stress input. The shipped 85–130% control range is unchanged.** Errors and valid/invalid slash routing are also checked without a second row. Full/Mini restore and ambient playback/capture labels pass. A [supplement](evidence/visual-ii/status-supplement/metrics.json) opens the existing Mini Whisper in both themes and checks one composer footer, one dock readout and reachable Stop.

Review: [actual App light](evidence/visual-ii/app-browser/light-full-app.png), [actual App dark](evidence/visual-ii/app-browser/dark-full-app.png), [150% fixture, light](evidence/visual-ii/status-browser/light-1100-150-google-capture-facts.png), [150% fixture, dark](evidence/visual-ii/status-browser/dark-1100-150-google-capture-facts.png), [Mini Whisper](evidence/visual-ii/status-supplement/dark-1100-mini-whisper.png). Actual App screenshots use the real idle session, with launcher responses stubbed, and measure a **560×106 px Void**, **512×36 px input**, **512×30 px footer** at 1440×1000 in both themes. State/capture fixtures are explicitly labeled; **no microphone session was started to obtain a screenshot**. Native Mac microphone/egress acceptance remains for the owner; software-rendered Chromium is not native GPU or acoustic acceptance.

## Focused verification and accurate limits

All final regression reports record clean source **067cf23**, `dirty:false`: **11 selected files executed / 11 PASS**, no reuse, skipped, failed, unknown or not-run selections. These are development checks, not qualification.

| Selection | Files | Exit | Receipt |
|---|---:|---:|---|
| model-discovery: research-findings, research-target-hub, research-target-turns | 3 PASS | 0 | [summary](evidence/visual-ii/candidate-model/summary.json) |
| surface-parity: gemini-search-widget, gemini-evidence-in-turn, conversation-presentation-parity | 3 PASS | 0 | [summary](evidence/visual-ii/candidate-search/summary.json) |
| mounted-ui: v6854-composer-status, v6854-composer-safety, tai-void-composer, tai-model-cards, v6835-horizon-lifecycle | 5 PASS | 0 | [summary](evidence/visual-ii/candidate-status/summary.json) |
| Typecheck | — | 0 | [log](evidence/visual-ii/candidate-typecheck.log) |
| Production build | — | 0 | [log](evidence/visual-ii/candidate-build.log) |
| Browser search/research, status matrix, Mini supplement, actual App | — | 0 each | [search](evidence/visual-ii/candidate-browser-search.exit), [status](evidence/visual-ii/candidate-browser-status.exit), [Mini](evidence/visual-ii/candidate-browser-mini.exit), [App](evidence/visual-ii/candidate-app-browser.exit) |
| Five-file localized lint check | 0 errors / 1 inherited Fast Refresh warning | 0 | [inventory](evidence/visual-ii/candidate-local-lint.json) |

Exact commands are in runner `argv` and logs. Manifest integrity separately passed at `25bf4b6`; the manifest is unchanged in the final follow-up, with all 17 suites retained and two new regressions listed. [Receipt](evidence/visual-ii/frozen-manifest/summary.json). Previously passing unrelated suites were not rerun. The obsolete rim-helper assertion was superseded by the new real composer-status coverage; the rest of the lifecycle suite and prior evidence remain.

The last **whole-project** lint inventory remains the previous reissue's **272 errors / 204 warnings, FAIL**; it was not re-inventoried as a new lint project. **#56 stays OPEN.** The localized check names only LabComposer, ResearchTargetPill, ToolDisclosure, sessionPresentation and researchFindings; it does not claim the whole application is lint-clean. Production build passed with existing dynamic-import advisory warnings, not warning-free. No provider-live or native microphone acceptance is inferred from fixture tests.

Exploratory failures are preserved under [exploratory/](evidence/visual-ii/exploratory/): a baseline fixture import path, premature size override, invalid slash command arguments and a missing optional research field in the old export fixture were corrected, not counted as passes. Earlier development reports are retained. The final browser scripts regenerate baseline components from immutable Git blobs in an ignored scratch directory; no production baseline replacement occurs. Full external working artifacts remain at `/workspace/artifacts/LocAI-v6854/reissue-ii`.

Modified source seams: ToolDisclosure; ResearchTargetPill; new researchFindings; LabComposer; TaiAppHost; TaiCompanion; TaiConversation; new sessionPresentation; horizonCanvas and removal of statusGeometry; localized CSS in 06/41/57/58/59/62/71; regression manifest. Modified/new tests are the three focused search presentation files, research-findings, composer-status and the superseded rim assertion in horizon-lifecycle. The committed diff contains no transport, ledger, registry, version or Research Target insertion/persistence/handoff architecture changes.

**Next action: owner visual review. Do not initiate qualification, a full grid, a version bump, merge, tag or release.**
