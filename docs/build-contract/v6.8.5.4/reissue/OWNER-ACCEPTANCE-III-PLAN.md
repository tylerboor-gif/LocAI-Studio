# LocAI v6.8.5.4 — Final Owner-Acceptance Corrective Reissue III

**To:** Cloud-Sol / Opus  
**From:** LocAI Owner / Independent Planning  
**Priority:** High — owner-observed functional and usability failures  
**Status:** Corrective implementation authorized; final qualification BLOCKED

**Repository:** `tylerboor-gif/LocAI-Studio`  
**Branch:** `feat/v6.8.5.4-refinement`  
**Preserved source/test checkpoint:** `067cf23761e1d679b29ce37ba92a50aed89656c3`  
**Documentation/evidence tip:** `91b67ac01d8d291718bf824945254ea91ef3f403`  
**Previous handoff:** `docs/build-contract/v6.8.5.4/reissue/HANDOFF.md`

## Mission and governing instruction

The owner has rejected three observed behaviors in the latest v6.8.5.4 candidate:

1. Normal Apple-voice conversations can append separate utterances to one already-answered user turn, without triggering new TAI responses.
2. The Research Target popover is an excessively long, poorly structured archive rather than a useful research summary; real Gemini research failed deterministic field extraction.
3. Google's Search Suggestions remain visually unacceptable in actual Gemini results, despite passing synthetic layout fixtures.

**Correct the underlying defects without rebuilding the established systems.**

Preserve the current candidate, all previous commits, passed regression evidence, accepted features, native permissions, financial integrity, and working Research Target transport.

No version bump, merge, RELEASE, full qualification grid, paid provider calls, or macOS upgrade is authorized.

**Do not stop at an incomplete intermediate checkpoint unless a genuine blocker prevents continuation.**

---

## Gate A — Restore correct native Apple-voice turn boundaries

### Owner-observed failure

In a normal Apple-voice session, with ambient listening disabled, the owner spoke several separate thoughts/questions.

The transcript continued accumulating speech in the existing user turn instead of creating distinct subsequent turns and soliciting a new response from TAI.

This is a functional acceptance blocker.

### Source investigation already completed

Inspect these existing seams; do not start from scratch:

- `scripts/tai-native/Voice/BargeIn.swift` — `VoiceTurnEngine`, `ClosedTurn`, `absorbLateResult()`, `closeTurn()` and `settleClosed()`.
- `scripts/tai-native/Voice/VoiceModule.swift` — `SpeechTranscriber` result handling and `audioRangeSeconds()`.
- `src/utils/tai/appleSpeechAdapter.ts` — `onFinal()`, `finals` map, `respond()` and reply dispatch.
- `src/utils/tai/sessionProtocol.ts` — `user.partial`, `user.final`, existing-turn revisions and transcript identity.
- `tests/support/voice-bargein/scenarios.swift`.
- `tests/live-session/tai-voice-bargein.ts`.
- `tests/live-session/v6853-speech-turn-integrity.ts`.

**Important finding:** `BargeIn.swift` is byte-for-byte identical between qualified v6.8.5.3 and this candidate. Therefore, the native matching mechanism is a credible existing defect, **not a demonstrated regression introduced by the latest visual reissue**. Investigate any changed surrounding behavior separately; do not falsely attribute causality.

### Specific suspected mechanism

`absorbLateResult()` retains the previous closed turn for up to 30 seconds. It may reopen that turn when a later recognizer result starts within its previously recorded audio range.

The browser consequently receives the old turn ID, classifies new words as a revision, and may refuse to dispatch another response because that turn was already answered.

This is a source-supported hypothesis. **Confirm it with a deterministic reproduction and event evidence before modifying the matching logic.**

The existing test `S9-new-request-after-provisional-close` uses clearly nonoverlapping audio ranges. It does not cover a genuinely new utterance reported with an overlapping/cumulative recognition range after TAI has replied.

### Required investigation and correction

1. Extend the existing Swift voice simulation with **two genuinely different, consecutive user questions**, spoken in the same continuous capture session, separated by a completed TAI answer.

2. Reproduce the overlapping/cumulative audio-range case, including a new utterance arriving inside the 30-second closed-turn memory window.

3. Capture only the necessary deterministic facts: turn IDs, event ordering, audio start/end ranges, provisional/final/revision classifications, settlement reason and response dispatch count.

4. Establish the exact point where genuinely new speech is misclassified as a revision of an already-answered turn.

5. Fix that boundary at the earliest correct authority, ideally in the existing native turn engine. Do not manufacture new turns in the UI, split partials arbitrarily, or force repeat responses from the browser.

6. Preserve the prior v6.8.5.3 correction preventing a single utterance with a mid-sentence pause from becoming duplicate turns, duplicate screen captures or overlapping model requests.

### Mandatory voice regression matrix

Prove all of the following:

- Three distinct normal spoken requests → three distinct user turn IDs → three corresponding TAI responses.
- A genuine repeat of the same words is still a new turn.
- A delayed recognizer correction of the **same audio** remains a revision, not a second request.
- A paused, incomplete sentence remains one request.
- Recognition overlapping old audio does not automatically mean the new utterance is the old turn.
- No duplicate paid requests, duplicated screen captures, unauthorized image grants, extra replies or swallowed responses.
- Existing echo suppression, barge-in, conversational yield, Stop and ambient wake/follow-up behavior are preserved.
- A stopped/disconnected capture cannot emit a newly authorized request from stale speech.

Run the actual Swift simulation and affected browser/adapter regressions.

**Do not** change voice-tuning defaults, session authority, Governor routing or microphone consent simply to hide this symptom.

### Owner-native acceptance remains required

Cloud fixtures cannot certify the owner's actual microphone and macOS speech recognizer.

After the corrected candidate is committed, stop for owner verification of:

**Three ordinary spoken questions, without ambient mode or restarting the session → three separate transcript turns and three audible TAI answers.**

Do not claim Gate A owner-PASS before that occurs.

---

## Gate B — Make the Research Target pill genuinely useful

### Owner-observed failure

The returned Research Target inspector exposes an enormous scrollable archive containing unresolved fields, original packet JSON, research brief, full submitted prompt, entire model response, URLs and tool-event JSON.

The owner spent almost the entire supplied screen recording scrolling through that popover.

Meanwhile, the real Gemini answer contained substantial structured research, but the inspector stated:

> No unambiguous fields could be associated with this exact target.

This is not an acceptable research-review experience.

### Root cause already established

`src/utils/researchFindings.ts` recognizes only a narrow set of Markdown table headers and labeled JSON structures.

The existing test feeds it an idealized table whose field names and headers match those assumptions.

The owner's actual Gemini response used an official-documentation evidence table with headings including:

- `Field Name`
- `Resolved Value / Documentation Finding`
- `Verification Status`
- `Official Source URL & Notes`

Those forms are not fully recognized by the current parser. Consequently, populated research can produce an empty candidate findings matrix.

Separately, `src/components/ResearchTargetPill.tsx` places the full raw evidence archive inside a popup restricted to roughly 460 px wide and 560 px high.

The transport has preserved the information. **The extraction and presentation are deficient.**

### Required correction — deterministic extraction

Extend the existing `researchFindings()` implementation to recognize the actual table structure observed in the owner's Gemini answer, including the above headings and exact canonical field identifiers such as:

- `modalities.input`
- `limits.context`
- `reasoning.effortLevels`
- `tools.functionCalling`
- `transport.restrictions`
- `pricing.input`
- `lifecycle.deprecation`

Keep the parser bounded, deterministic and source-aware.

Retain the exact-model identity checks. Never borrow values from neighboring model IDs or infer verification solely because Gemini wrote “Verified” or “PASS.”

No additional model call is authorized for extraction.

Do not attempt to parse arbitrary prose into invented authoritative values. Unsupported structures must retain an honest fallback and the original source.

### Required correction — presentation hierarchy

**The pill opens a compact research summary, not an evidence warehouse.**

Initial view should contain:

- Exact model ID and provider.
- Researcher identity, completion state and qualification status.
- Count of recognized candidate findings, unresolved fields and reported sources.
- A small number of immediately useful candidate findings, with compact expansion for the complete findings list.
- A clear notice that findings are researcher-reported and not independently verified.
- **Send to Hub**, immediately accessible without scrolling through raw evidence.
- An explicit **View full research evidence** action.

The remaining evidence must be accessible in a **separate readable inspector** using existing application presentation conventions where possible.

That full inspector may show the entire canonical packet, original prompt, complete answer, JSON, integration notes, citations and tool receipts. It must not cram those artifacts into a tiny popover.

Do not create a second composer, alternate packet store or new research workflow.

### Authority preservation

The canonical packet and its Known/Unknown statuses remain unchanged unless separately qualified.

Show differences clearly:

**Candidate: 1,048,576 tokens · Canonical: Unknown · Requires verification**

Gemini's self-generated independent V&V checklist is still **model narration**, not an actual independent qualification receipt.

Maintain the existing `researchHubSeed()`, `model-integration` Hub preset, immutable original packet snapshot, `research-evidence.json` and unsent draft authority.

No automatic model registration, routing, provider call, spending or Hub execution.

### Required tests

Replace idealized-only coverage with representative evidence fixtures.

Use the owner's actual screenshot structure and the known Gemini answer formatting as fixtures. If the raw response bytes are unavailable in the cloud environment, explicitly record that limitation; reconstruct a faithful **format fixture**, not a falsely labeled exact replay.

Test:

- The owner's evidence-table headers with multiple real candidate values.
- Official-source URLs and verification claims.
- Mixed populated and unresolved fields.
- Contradictory, malformed and unrelated-model findings.
- Exact-model isolation.
- A long-form research answer with tables, checklist, JSON and multiple source sections.
- Compact popup dimensions and direct Send to Hub access.
- Full evidence availability without duplicating or truncating the stored source.
- Existing transcript replay, exports and Hub intake.

**Acceptance:** A human opening the pill can understand what was learned and what remains unverified in seconds, without scrolling through the complete research transcript.

---

## Gate C — Correct Gemini Search's actual visual presentation

### Owner-observed failure

The most recent Gemini response still displays multiple oversized, pale Google Search Suggestion containers.

The prior implementation added outer iframe measurements and width limits but did not deliver the intended cohesive inline result.

The fallback label:

`Scrollable provider content · original presentation retained`

is implementation diagnostics, not satisfactory default user-facing UX.

### Root cause already established

`src/components/ToolDisclosure.tsx` uses one `SearchSuggestions` iframe per provider HTML fragment.

The current implementation measures each fragment's painted text/widgets and sizes its outer viewport independently.

`src/styles/06-workspace.css` groups the resulting fragments in a flex container, but does not guarantee that actual Google-generated widgets produce a coherent compact search activity display.

Sol tested synthetic fragments with predictable dimensions, not the owner's real provider content.

**Do not rebuild Gemini Search or repeat the sender-parity investigation.** That work is already implemented.

### Required correction

Fix the existing response-owned search presentation.

- One visually coherent Google Search activity region.
- Compact, nonintrusive, provider-appropriate styling within Gemini's response context.
- Collapsed-by-default optional tool details.
- Expanded source links as short, ordinary list items—not giant button rows.
- No enormous detached pale backgrounds or unused iframe whitespace.
- No developer/debug text in normal UI.
- Multiple Search Suggestion fragments grouped naturally, with responsive wrapping.
- Preserve honest source counts and distinction between structured citations, model-written URLs and search activity.

**Provider compliance is mandatory.** Do not rewrite Google's protected Search Suggestion markup, remove branding, forge citation links, disable functioning links or hide mandatory suggestions behind a collapsed disclosure.

If faithful provider content fundamentally requires a larger bounded presentation, document that precise constraint and present the least disruptive compliant fallback. Do not fake success by hiding the provider widget.

### Verification

Use representative Google-generated Search Suggestion fragments where legally and technically available from prior retained evidence. Do not make a paid live API call merely to obtain another screenshot.

Include source-rich, source-empty, suggestions-only and multiple-fragment responses.

Test actual browser-rendered geometry, scroll behavior, light/dark themes and narrow/wide layouts.

**A passing synthetic iframe-width assertion is not sufficient.**

Preserve existing provider events, attribution, billing, Search Grounding behavior and historical evidence integrity.

---

## Gate D — Qualification boundary and final delivery

### No unrelated work

Explicitly exclude:

- Hub Gate E / GitHub #53 — owner-accepted deferral.
- Wallets, archived jobs, Global Ledger and financial reconciliation.
- New provider qualification/registration or Kimi live canaries.
- Decision Lab or Governor redesign.
- TAI Event Horizon artwork, tuning and composer layout.
- Additional general lint-cleanup projects.

Preserve the existing composer status placement, working Research Target composer insertion, conversation persistence and Hub seed transport.

Lint #56 remains documented as unresolved debt. Do not use this reissue to restart broad lint work.

### Execution discipline

1. Read the latest pushed reissue handoff and source before editing.
2. Preserve all previous commits and passed evidence.
3. Establish a specific regression reproducer for each defect before declaring it fixed.
4. Implement the smallest supported correction.
5. Run only new and directly affected targeted tests, plus typecheck and production build.
6. Produce meaningful browser evidence for the two UI fixes and source/event evidence for native voice.
7. Commit and push the corrected source and tests.
8. Deliver the exact SHA, changed files, before/after behavior, test receipts, known limitations and owner-smoke instructions.

Do not rerun the full 17-suite qualification grid. Do not run paid provider requests. Do not bump `APP_VERSION` or package versions, merge, tag or designate RELEASE.

### Hard acceptance gates

**A — Voice:** Three distinct regular spoken requests create three turns and three answers on the owner's Mac. Existing late-recognition and interruption behavior remains correct.

**B — Research:** Realistic Gemini research produces recognizable candidate fields, with a concise initial inspector. Full evidence is separate and readable; canonical qualification remains untouched.

**C — Search:** Actual/representative Google Search widgets are visually compact, compliant and coherent, without giant empty strips or debugging captions.

**D — Integrity:** Previously accepted functionality, financial authority, session consent and existing durable evidence are preserved.

A failing or incomplete gate is **BLOCKED**, not PASS.

Do not present Chromium fixture evidence as owner-native speech acceptance or a reconstructed research example as an exact live-provider replay.

### Stop point

When all implementation and focused verification are complete, **stop for owner visual/native review**.

Cloud-Luna's independent full qualification remains on hold until the owner explicitly accepts the corrected experience.

The goal is not to maximize completed tasks, pass counts or code changes. It is to restore an actual working, understandable product without damaging the systems LocAI already gets right.