# LocAI v6.8.5.4 — Owner-Visual Corrective Reissue II

**To:** Cloud-Sol / Opus — Implementation  
**From:** LocAI Owner / Planning  
**Status:** Authorized narrow corrective scope, pending owner acceptance  
**Branch:** `feat/v6.8.5.4-refinement`  
**Current branch checkpoint:** `c8dc8305c1e3287a944c217b78655138090f72cc`  
**Last frozen source/test candidate:** `2297384e4e91092635215d49670ad9e891c1a032`

## Mission

Three owner-observed presentation deficiencies remain after the otherwise successful v6.8.5.4 corrective candidate:

1. Google's Search Suggestions still render as enormous pale, full-width horizontal bands rather than compact, coherent inline search activity.
2. The returned Research Target attachment preserves its original Unknown values but does not conveniently present the newly researched candidate values by field.
3. TAI's status/microphone indicator disappears behind or beyond the Event Horizon at larger Horizon sizes.

**Fix these three specific issues. Do not reopen completed work or introduce a new architecture.**

This is a corrective reissue against the current candidate. Keep version authorities at **6.8.5.3**. Preserve accepted Gates A/C, previous successful tests, functional Research Target handoff, financial authority, native voice, and all existing capability contracts.

No full qualification grid, provider-live spending, version bump, merge, tag or RELEASE designation.

---

## Gate 1 — Gemini Search Suggestions and disclosure presentation

### Established root cause — do not reinvestigate

Source review already identified the presentation mismatch:

**`src/components/ToolDisclosure.tsx`**
- `SearchSuggestions` renders each Google-provided HTML fragment in its own iframe.
- Every iframe currently uses `width: '100%'`.
- Height is bounded to approximately 40–320 CSS pixels, but width is not fitted to the visible content.
- The suggestions render *outside* the expandable `.tool-disclosure-body`.
- Source URLs live *inside* that expandable body.
- Consequently, source disclosure and Search Suggestions are data-associated but visually disconnected.

**`src/utils/geminiInteractionsEngine.ts`**
- Multiple Google search results can contribute multiple `search_suggestions` fragments to one interaction.
- These fragments are accumulated and passed through the existing structured result.

**`src/utils/senders.ts`**
- Interact/Projects/Roundtable suggestion-only search event parity was already corrected.
- Do not rebuild or change this transport work unless a focused regression reveals a genuine defect.

**`src/styles/06-workspace.css`**
- The existing correction removes decorative tool-card styling but only applies `max-width: 100%` to iframes.
- This does not stop an iframe explicitly sized to 100% from stretching across a large response bubble.

The owner's actual screenshots show multiple enormous, mostly empty pale bands containing tiny Google suggestion chips.

### Required correction

Present one coherent, compact Google Search activity group within the existing Gemini response.

- Keep the existing tool disclosure collapsed by default.
- Opening it reveals ordinary compact source links, numbered or bulleted, with relevant search activity details.
- Keep Google Search Suggestions visually grouped with that search activity rather than appearing as detached full-width stripes.
- Fit suggestion-fragment containers to their actual rendered content where possible, with a safe responsive maximum width.
- Support multiple suggestion fragments without creating repeated full-width empty iframes.
- Prevent blank background areas from occupying most of the assistant message.
- Avoid introducing a new detached panel, search renderer, or universal redesign.
- Preserve the original response's provider context, source order, attribution, event status and replay identity.

**Google terms constraint:** Apple's or another provider's UI preferences do not override Google's search-grounding display requirements. Preserve the supplied suggestion HTML, branding, functioning destination links and mandatory visibility. The collapsed disclosure may contain *optional source details*; provider-required visible Search Suggestions must not be hidden merely to satisfy the collapsed-by-default preference.

Do not rewrite suggestion HTML to manufacture compact chips. Achieve compactness through a compliant outer presentation/container and careful intrinsic-content measurement. Do not introduce script execution into the suggestion iframe.

If a particular provider fragment cannot be safely displayed at its natural dimensions, apply an honest bounded fallback instead of silently hiding the fragment.

### Explicit disclosure behavior

- **Google returned structured citations:** show source count, links in the expanded details, and applicable suggestions.
- **Google searched but returned no structured citations:** say exactly that; keep the search event inspectable.
- **Gemini wrote URLs in its answer text:** those are not automatically provider-issued structured citations. Do not misrepresent them as such.
- **Google returned multiple suggestions:** display a compact coherent group, not independently stretched full-width bands.
- **No search occurred:** do not invent a search disclosure or search expense.

### Verification

Extend existing `tests/surface-parity/gemini-search-widget.tsx`, `gemini-evidence-in-turn.tsx`, and shared presentation tests.

Add real browser-rendered checks with **three to five independently supplied Search Suggestion fragments**, including differing intrinsic widths.

Test desktop and narrow layouts, light/dark themes, suggestions-only responses, missing citation URLs, expanded/collapsed sources, working links and unchanged sandbox restrictions.

Measure actual rendered geometry. A fixture that checks only `srcDoc`, iframe height or event existence is insufficient.

Review Google's grounding display/retention terms already cited in the previous candidate's `reissue/HANDOFF.md`. Do not silently expand the persistence of provider suggestion HTML or weaken the evidence ledger to address a presentation defect. Document any unresolved compliance question.

**Acceptance:** no giant empty horizontal suggestion banners; no detached evidence panels; search activity reads as one compact component while preserving all required Google content.

---

## Gate 2 — Returned Research Target: candidate values versus canonical facts

### Established root cause — do not reinvestigate

**`src/utils/researchTarget.ts`**
- The research request captures an immutable snapshot of the target's original qualification packet.
- The research result is carried separately as answer text, tool events, URLs, researcher identity and completion information.
- `researchHubSeed()` already delivers the frozen packet and full response into `research-evidence.json`.

**`src/components/ResearchTargetPill.tsx`**
- The inspector currently renders `PACKET_FIELDS` directly from the original frozen packet.
- It then displays the research response as a large raw text block under Candidate Findings.
- It does **not** currently construct a field-by-field candidate findings view from the returned research.

This explains the owner's screenshots: Gemini provides a populated evidence table and draft integration contract, while the attachment inspector begins with many original Unknown values.

**This is not evidence loss or a broken packet transport.** The information is retained but inadequately organized.

### Required correction

Make the **returned** Research Target inspector useful for reviewing research, while preserving the existing single canonical qualification authority.

Use three compact, clearly separated sections.

**A. Research findings — shown first**

Display candidate values for each recognizable canonical packet field, with:
- Field name and proposed value.
- Model-reported confidence or verification claim, clearly labeled as a *claim*.
- Associated source URL(s), where identifiable.
- Conflicts, missing evidence or unresolved Unknowns.
- Source researcher identity and incomplete/failed status.

Prefer a concise field table or compact facts list rather than reproducing the complete research answer at the top.

**B. Canonical qualification state — separate**

Show the canonical Known/Unknown values from the frozen original packet.

No automatic promotion. The fact that Gemini says “Verified” or marks a self-generated V&V checklist “PASS” must **not** change LocAI's qualification state or become an independent verification receipt.

Where the researcher proposes a value for a canonical Unknown, display it as:

**Candidate: [proposed value] · Canonical: Unknown · Requires verification**

Previously verified canonical values must never be overwritten by model narration.

**C. Original evidence and provenance — collapsed by default**

Retain access to:
- Original packet, exact model/provider IDs, discovery date and account.
- Routing history and recommended tests.
- Original brief and submitted prompt.
- Complete raw research reply, source links and tool events.
- Any draft JSON/integration notes and unresolved findings.

The full raw response must remain available without dominating the inspector.

### Conservative extraction rules

Do not introduce an LLM call to summarize the LLM response.

Use bounded, deterministic extraction for supported, clearly structured answer formats, including recognizable Markdown tables and explicitly labeled structured qualification blocks.

Map only confidently identified fields to existing `PACKET_FIELDS`. Preserve raw text and provenance.

When a response is ambiguous, contradictory, malformed or impossible to associate with the correct target:
- Do not invent a value.
- Do not infer source verification.
- Show the field as unresolved.
- Retain the raw answer for manual inspection.

Model-supplied URLs are *reported sources*, not independently verified provenance.

Preserve the target's exact ID even when the research text mentions neighboring models or predecessor variants.

### Hub handoff preservation

The existing **Send to Hub** route is implemented and must remain functional.

Keep using `researchHubSeed()`, the existing `model-integration` preset and the durable `research-evidence.json` input.

The new candidate-field presentation may enrich that evidence with a derived review matrix, provided the full original packet and research result remain unchanged and inspectable.

Do not automatically register a provider, qualify a model, approve an action, create executable work or spend money.

### Verification

Extend existing Research Target and model-discovery tests for:
- Several populated candidate fields alongside canonical Unknowns.
- Contradictory and source-less findings.
- Model-generated “Verified” and “PASS” assertions that must **not** become authority.
- Ambiguous/malformed answers with honest fallbacks.
- Reload and export preserving the original full content.
- Existing Hub handoff retaining exact original evidence.

Use the owner's Gemini response structure as the behavioral reference: an official-documentation-style field table, integration checklist, draft JSON and an alleged independent V&V review.

**Acceptance:** opening the returned pill immediately tells the owner *what was discovered, what is proposed, what remains unverified and what the canonical state still is*, without scrolling through every original Unknown and the entire answer first.

---

## Gate 3 — TAI status and microphone state: relocate into the Universal Composer

### Owner decision — supersedes the prior Horizon positioning approach

**Do not keep chasing the moving Horizon rim. Do not relocate the readout into the Test Lab header.**

The owner accepts a permanent, minimalist presentation of the existing status/microphone facts **inside the Universal Composer**.

**Absolute visual constraint: no new row, no increase in composer height, no additional toolbar line, no new banner and no change to the Void's shape or positioning.**

The readout should be compact subtext, using the space already allocated to composer status.

### Established root cause — do not reinvestigate

**`src/components/tai/horizon/statusGeometry.ts`**
- `horizonStatusTop()` clamps the suggested label position relative to the page header.

**`src/components/tai/horizon/horizonCanvas.ts`**
- `placeStatus()` reads the existing `.taui-status` DOM node and repeatedly positions it using rendered Horizon geometry.
- This is a presentation-only adjustment sampled at approximately 120 ms.

**`src/components/tai/TaiCompanion.tsx`**
- `TaiStage` still mounts `<header className="taui-status">{parts.status}</header>` above the stage.

**`src/components/tai/TaiConversation.tsx`**
- `useTaiConversationParts()` already derives genuine session posture, microphone state, runtime facts and audio-egress disclosure.
- The existing session controller is the authority.

Owner screenshots demonstrate that the chip is readable around **101% Horizon size** but disappears behind or beyond the visible stage at **150%**.

The prior geometry solution is therefore not owner-accepted.

### The existing composer already has the correct placement

**`src/components/LabComposer.tsx`**
- The real Universal Composer already contains `.taui-composer-bar`.
- Within this existing footer is `.taui-composer-status`, which displays compact readiness/feedback text.
- This is an established, passive, right-aligned status region—not a new UI surface.

**`src/components/TaiAppHost.tsx`**
- Supplies the single persistent session, existing `LabComposer`, and compact readiness feedback.
- Both Full and Mini presentations reuse this composer machinery.

**`src/styles/71-v6852-void.css`**
- Already defines a small subtext presentation for `.taui-composer-status`, including truncation and responsive behavior.
- The existing Void dimensions, inner-wall treatment, light effects and toolbar must remain unchanged.

### Required correction

**Reuse the existing `.taui-composer-status` region. Do not add another status strip.**

Show a compact projection of the existing session's posture and microphone state, for example:

- `Resting · Mic off`
- `Listening · Mic on · Local`
- `Speaking · Mic off`
- `Thinking · Mic off`
- `Listening · Mic on · Google` or `xAI`, when that is the actual authorized audio destination.

These are illustrative labels, not permission to infer unsupported session facts.

The critical rule is that **Mic on/off must reflect actual microphone capture**, not merely whether a transport is selected, armed, connected or ready.

Use the same underlying session/transport facts already used by `TaiConversation.tsx`, ideally through a small shared pure formatter/projection. Do not create another status controller, microphone subscriber, timer, polling service or state machine.

Retain the complete microphone privacy/egress explanation accessibly through existing native/browser accessibility semantics. Never hide actual microphone capture behind an ambiguous “Ready” indicator.

Preserve composer errors, pending permission requests, start blockers, warnings, user notices and readiness meaning. The new passive status must not suppress a consequential alert.

Where space is constrained, use shorter wording and intelligent truncation. **Mic on must remain unmistakable when capture is active.** Preserve the existing readiness text through a clearly available existing pathway or full accessible description; do not misrepresent readiness as live status.

Apply this minimally to the Full Universal Composer. Preserve existing Mini dock live-status behavior and avoid duplicate or contradictory Mini indicators.

### Retire the unsuccessful presentation

Remove the obsolete rim-positioning side effect from `horizonCanvas.ts`, its unnecessary helper if no longer used, and the Full-stage status label's visible layout occupancy.

Do not remove the underlying session fact computation or break other consumers of `parts.status`.

No second hidden interactive status row, no header-row insertion, and no dead CSS/geometry logic that continues manipulating an element no longer in the stage.

### Acceptance matrix

Verify in the actual browser:

- Horizon sizes **85%, 101%, 110% and 150%**.
- Resting, thinking, speaking and listening.
- Microphone off, real microphone on, pending permission, and active local/cloud audio.
- Long typed prompts, empty composer, slash routing, readiness feedback, error notices, Stop visible and unavailable transport.
- Full/Mini transitions, including no duplicate status.
- Light/dark, desktop and constrained-width layouts.
- Same composer height, same toolbar row count, same input clearance, same Void geometry, same control hit targets.

**Do not create a fake microphone session merely to produce a screenshot.** Deterministic fixtures may demonstrate UI states. Owner-native capture acceptance remains distinct.

**Acceptance:** status and microphone state remain clearly readable in the existing composer regardless of Horizon size, without adding any visible row or changing the established composer layout.

---

## Gate 4 — Evidence and delivery

### Strict exclusions

Do not modify:
- Hub Gate E startup or issue #53.
- Wallet hydration, archived jobs, Ledger reconciliation or financial authority.
- Provider model registries, qualification eligibility or price truth.
- TAI's session broker, consent, microphone capture or live-provider protocol.
- The already-working Research Target composer insertion, persistence or routing architecture.
- Accepted Horizon appearance settings, graphics, animation or stage positioning.

Do not restart the broader lint-reduction project. The prior result **272 errors / 204 warnings, lint FAIL** remains documented and issue #56 remains OPEN. Only incidental, localized lint improvements are acceptable; no new lint target is authorized in this visual correction.

### Verification discipline

- Start from the current pushed candidate and preserve all previous commits and evidence.
- Do not repeat previously passing, unrelated regression selections.
- Run new and directly affected focused tests plus typecheck and production build.
- For the two visual corrections, include real browser geometry evidence rather than DOM-only or isolated helper assertions.
- Record exact source SHA, test exit codes, modified files, screenshots and known limitations.
- Keep all prior evidence, including superseded failed exploratory attempts.
- No paid-provider live calls, external account credentials or unauthorized resource access.
- Do not run the full 17-suite independent qualification grid.

Commit and push the corrected candidate with updated `docs/build-contract/v6.8.5.4/reissue/HANDOFF.md`, `PROGRESS.md` and relevant release/build-state documentation.

**Stop only after these three corrections are implemented and their focused verification is complete.**

The next action is owner visual review—not version bump, Luna qualification or merge.

### Delivery summary required

Report:
1. Exact pushed SHA and preserved baseline.
2. Gemini Search layout correction and live browser dimensions/screenshots.
3. Research Target candidate-facts inspector behavior and evidence-preservation tests.
4. TAI composer status behavior and proof of no additional composer row/height.
5. Focused test results, typecheck/build exit codes and remaining limitations.
6. Explicit confirmation that Hub #53, financial authority, provider qualification and full-grid qualification remained untouched.

**No premature WIP stop, no unrelated redesign, no silent scope deferral and no declaration of RELEASE.**