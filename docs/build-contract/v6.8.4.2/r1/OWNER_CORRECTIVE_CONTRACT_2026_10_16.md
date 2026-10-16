CLOUD-SOL — LocAI v6.8.4.2 SURGICAL OWNER-SMOKE CORRECTIVE REISSUE R1

AUTHORIZATION: Implement the corrections below. This is an approved
surgical reissue of v6.8.4.2, NOT v6.8.4.3 and NOT a new feature release.

The planning assistant has independently audited the source and
identified the affected contracts. Do not begin another general
repository audit, design exploration, or speculative redesign.
Use the findings and boundaries below.

SOURCE AUTHORITY

Repository: tylerboor-gif/LocAI-Studio

Existing engineering branch:
feat/v6.8.4.2-tai-ledger-observatory

Frozen engineering source:
3770582f448742366a72b313a0432a733d8d6f72

Documentation/delivery closeout:
2f0bd88db559c416f338e82704b077284c0820a6

Qualified parent:
c856114b522517e9fb75e5ab96e066ea7be484b5

Create a separate corrective branch from the v6.8.4.2 delivery
HEAD. Preserve all prior checkpoints, evidence, and commit history.

Verify source identity before editing.

Do not modify the stable branch, replace owner data, or run paid
provider calls.

VERSION REMAINS 6.8.4.2.


============================================================
A. OWNER-ACCEPTED FUNCTIONALITY — PRESERVE EXACTLY
============================================================

These items have OWNER PASS and are not open for redesign:

1. Hub contextual artifact actions — PASS / Issue #7 CLOSED.
2. Global Ledger period/provider/surface/confidence filtering — PASS.
3. Financial integrity and known/derived/actual/Unknown distinctions — PASS.
4. Ledger model breakdown and transaction exploration — PASS.
5. TAI composer draft persistence across navigation/minimize — PASS.
6. TAI mini/full transitions — PASS.

Historical Ledger coverage is not a known failure:
the owner's database currently contains 1,255 persisted Ledger rows.
The historical 4,000-row limit was an in-memory cap, not a minimum
historical population.

Do not rework the Financial Observatory charts, filters, history
query, attribution design, or financial authority.

Do not touch the accepted Hub artifact implementation.

Preserve all accepted Event Horizon, Black point, native voice,
Gemini Live, and other historical evidence and exceptions.


============================================================
B. TAI SIDERAIL — P0 OWNER-OBSERVED FAILURE
============================================================

OWNER OBSERVATION

- Right siderail still horizontally scrolls.
- Certain controls and transcript content are clipped/inaccessible.
- The visual hierarchy looks substantially unchanged.
- Graphics controls have moved left, but this alone does not
  satisfy the requested improvement.

SOURCE FINDINGS

src/components/SettingsRail.tsx
src/components/StudioRail.tsx
src/components/tai/TaiCompanion.tsx
src/components/TaiTranscriptHistory.tsx

src/styles/03-studio-chrome.css
src/styles/62-v684-tai-context.css
src/styles/64-v6842-tai.css

The shared Studio rail defaults to 272px.

TaiCompanion's contextual settings still render a long,
densely stacked session/history interface inside that rail.

v6.8.4.2 adds wrapping/min-width rules without substantively
reorganizing that content.

REQUIRED IMPLEMENTATION

1. Correct the actual intrinsic-width and containment issues.
   Identify and fix overflowing descendants and incompatible
   grid/flex sizing.

   Do not claim success by hiding content with overflow-x:hidden.

2. Make the right rail meaningfully easier to use:

   - Intelligence/provider and voice selection remain primary.
   - Active-session information and consent remain clear.
   - Session controls remain accessible.
   - Diagnostics and lengthy explanatory text use sensible
     progressive disclosure.
   - Transcript access is prominent rather than buried beneath
     session cards and multiple disclosure sections.

3. Preserve the accepted graphics-control placement on the left.

4. Use existing LocAI/Interact control primitives and theme tokens.
   No new decorative control system or wholesale TAI stage redesign.

5. Preserve all session, consent, provider-selection, microphone,
   retention, and spending authority.

ACCEPTANCE

At 1920x1080, 1440x900, and 1000px-wide layouts, in light
and dark themes, test pinned and unpinned rail states.

Assert:
- No unintended horizontal scroll.
- No clipped actionable controls.
- No inaccessible right-edge buttons.
- Long Gemini Free/Paid text wraps correctly.
- Voice selection remains usable.
- Keyboard navigation and focus remain visible.
- The changed visual hierarchy is apparent in screenshots.

Capture scrollWidth/clientWidth of the relevant rail containers.

A CSS diff without an observable improvement is NOT PASS.


============================================================
C. TRANSCRIPT VIEW/EXPORT — P1 CONFIRMED UX GAP
============================================================

SOURCE

src/components/TaiTranscriptHistory.tsx

CONFIRMED FINDINGS

The "View transcript" control renders below the retained
conversation list, where it becomes difficult to discover.

The list-row "Export" button currently loads the selected record
and sets viewOpen=false. It does not itself download a transcript.

A separate export-format selector performs the actual export.

REQUIRED IMPLEMENTATION

- Give each retained conversation an obvious View action.
- Provide a clear, explicit Markdown/JSON export choice.
- Ensure initiating Export leads directly to the corresponding
  export action/choice without searching farther down the rail.
- Make the selected transcript readable without requiring the
  owner to navigate a tall, clipped sidebar.
- Use the existing transcript store/export implementations.
- Historical transcript review remains read-only.
- Preserve current retention settings, limits, formats, IDs,
  provenance, and deletion confirmations.

Do not create a second transcript store or duplicate session state.

ACCEPTANCE

Select an existing retained conversation, view its content,
export Markdown, export JSON, and confirm each operation uses
the selected conversation's exact identity.

No provider session starts.
No historical content is overwritten.
No deletion occurs during ordinary View/Export.


============================================================
D. HUB FIRST-ENTRY STUTTER — P0 PERFORMANCE
============================================================

OWNER OBSERVATION

The Hub remains sticky on landing in v6.8.4.2.

Previous synthetic benchmark improvement did not translate
into an owner-observed PASS.

SOURCE FINDINGS

src/utils/hub.ts
src/utils/durableBudget.ts
src/utils/idb.ts
src/components/HubWorkspace.tsx

ensureJobsLoaded() currently:

1. Reads and normalizes persisted jobs.
2. Builds wallet references for all jobs/eligible roles.
3. Hydrates budgets sequentially in batches of 32.
4. Marks jobs ready.
5. Projects historical economics.

hydrateBudgets() currently calls transact(refs, () => {}).

transact() uses idbAtomicUpdate() with read/write transactions
and serializes the resulting wallet records.

Therefore, cold hydration can perform write-capable operations
even when no intentional semantic change is requested.

This is a concrete optimization candidate.

It is NOT proof that these transactions account for the entirety
of the owner's remaining first-entry stutter.

REQUIRED IMPLEMENTATION

First instrument the exact existing cold-entry lifecycle with
bounded, non-sensitive timings:

- persisted job read/decode
- wallet reference construction
- wallet hydration and transaction count/duration
- historical economic projection
- Ledger projection/flush where relevant
- Hub ready/publication and first useful frame

Use this evidence to identify the dominant operation.

If redundant unchanged-wallet hydration writes are responsible,
optimize that specific seam.

Preserve:
- strict durable budget authority
- required legacy migration
- Unknown exposure
- recovery and ownership semantics
- cross-tab consistency
- wallet version correctness
- immutable existing economic receipts

A read-only fast path for already-valid persisted wallets is
permissible ONLY when the same invariants are demonstrably retained.
Required initial migrations must still be durable and atomic.

Do not turn readiness on early while financial authority remains
unhydrated.

Do not bypass wallet checks.
Do not change price or spending policy.
Do not touch the neural renderer without independent evidence
that rendering is actually the remaining bottleneck.

Use the existing 30-job/6,000-request benchmark profile.
Compare before/after timings, transaction counts, record counts,
wallet totals, and emitted events.

Include repeated navigation, reload, and historical-job tests.

If the owner's stall cannot be reproduced outside the Mac,
label Mac acceptance PENDING. Do not manufacture a performance PASS.


============================================================
E. NON-HUB CREATIVE FINANCIAL ATTRIBUTION — P1
============================================================

OWNER FINDING

Transaction Explorer contains standalone Grok transactions with
"Unrecorded model" and incomplete usage attribution.

No Hub job reference is expected for standalone generation.

SOURCE-CONFIRMED CAUSE

The following xAI image pages pass only USD through onSpend:

src/pages/TextToImage.tsx
src/pages/ImageToImage.tsx
src/pages/MultiImageEdit.tsx

Each page already has the selected model.

src/utils/api.ts already produces a UsageReceipt and settles
the inference request.

The application-level onSpend callback writes a Ledger row
without the model or receipt.

The same amount-only pattern exists in:

src/pages/GptImage.tsx
src/pages/GeminiImage.tsx

Related creative paths also use amount-only spending callbacks:

src/pages/TextToVideo.tsx
src/pages/ImageToVideo.tsx
src/pages/ReferenceToVideo.tsx
src/pages/GptVideo.tsx
src/pages/GeminiVideo.tsx

The Alibaba/Z.ai creative branches in App.tsx already preserve
model and relevant image/video dimensions. Preserve those paths.

EXISTING CONTRACTS TO REUSE

src/App.tsx
src/utils/ledger.ts
src/utils/billingReceipt.ts
src/utils/requestTrace.ts
src/utils/inferenceBroker.ts

The inference broker's settleInferenceResponse() attaches
economicRequestId to the UsageReceipt.

Use that existing identity when available.

REQUIRED IMPLEMENTATION

1. Extend the affected creative spend callbacks to carry the
   existing model, receipt, request identity, and applicable
   measured creative dimensions to the canonical Ledger.

2. Fix the confirmed image-generation paths first.

3. Correct the equivalent amount-only creative video paths
   narrowly through the same existing financial projection
   contract. Do not rewrite generation transports or UI.

4. Preserve known:
   - provider
   - exact executed model
   - surface
   - economic request correlation
   - actual/derived/estimated/Unknown confidence
   - image count or reported video duration
   - available reported usage/service units
   - applicable pricing basis

5. Never invent absent token counts, model identities, provider
   actuals, durations, or historical request correlations.

6. IMPORTANT: An estimate is not provider-actual spending.

   Do not promote estimate-only receipts to "recorded known"
   or "provider actual" merely because a numeric forecast exists.

   Preserve current financial authority and distinguish
   uncertain exposure explicitly.

7. Maintain ONE logical economic request identity and ONE
   corresponding canonical spend projection.

   Do not introduce duplicate Ledger writes, double-charge
   session totals, or extra telemetry executions.

8. Preserve the existing provider senders, request wire formats,
   authorization, rate/pricing registries, and Gallery metadata.

9. Do not retroactively rewrite the owner's legacy Ledger rows.
   Historical unattributed records remain historically unattributed.

REGRESSIONS

Use recorded fixtures, not paid API calls.

Test:
- xAI text-to-image, edit, multi-edit
- GPT image generation/edit
- Gemini image generation/edit
- xAI/GPT/Gemini video settlement where the same seam exists
- Alibaba/Z.ai already-attributed creative paths
- exact-model identity preservation
- provider-actual vs derived vs estimated vs Unknown
- no duplicated session charges
- missing usage
- retry/cancellation/late settlement
- historical rows unchanged
- existing Ledger aggregation/filter results unchanged

If a provider does not return a necessary dimension, report
Unavailable/Unknown rather than synthesizing it.


============================================================
F. TRANSACTION EXPLORER — P2 SMALL UX CORRECTION
============================================================

SOURCE

src/components/FinancialObservatory.tsx

CONFIRMED

The timestamp and receipt identity buttons already select rows.

The existing detail panel works.

OWNER REQUEST

Make the entire transaction row clickable.

IMPLEMENTATION

- Retain existing receipt selection/detail implementation.
- Clicking anywhere on a row selects that exact record.
- Add keyboard-equivalent Enter/Space interaction and visible
  focus/selection feedback.
- Preserve table accessibility and existing nested controls.
- Prevent duplicate activation from nested buttons.
- Make the selected detail easy to reach/see.

Do not build a new drawer or redesign the Transaction Explorer.
Do not modify filters, calculations, or historical paging.

ACCEPTANCE

Click model, contribution, surface, and empty row space;
each selects the correct record.

Keyboard selection works.

Current timestamp/receipt-ID buttons continue to work.

Existing detail and original request trace remain intact.


============================================================
G. COMPOSER PRESENTATION — P2 OWNER PARTIAL
============================================================

SOURCE

src/components/LabComposer.tsx
src/components/tai/TaiCompanion.tsx
src/styles/59-v6832-reissue.css
src/styles/64-v6842-tai.css

OWNER FINDING

Draft persistence PASSES.
The visual change is marginal.

IMPLEMENTATION

Make the requested wider, lower-profile, translucent floating
composer visually evident.

Keep it centered beneath TAI and responsive to the stage width.

Improve density/spacing without introducing another composer,
moving controls into the rail, or sacrificing textarea legibility.

Preserve:
- one composer
- draft persistence
- slash commands
- destination resolution
- unsent drafts
- Enter/Shift+Enter behavior
- explicit submission authority
- minimize/restore behavior

Test multiline growth and narrow layouts.

Do not alter the Universal Composer's execution semantics.


============================================================
H. LINT, EVIDENCE, DELIVERY AND STOP CONDITIONS
============================================================

LINT / DEBT

Run one initial lint baseline and record the real result.

Resolve lint/debt in touched modules and direct dependencies,
without blanket rule suppression or unrelated refactors.

If repository-wide unrelated lint failures remain, distinguish
baseline failures from newly introduced ones.

No new lint violations in changed files.
No weakening lint or test configurations.

VERIFICATION

Perform focused changed-function tests and bounded browser checks.

Register relevant permanent regressions in the existing test
manifest/claim machinery.

Preserve existing passed qualification and engineering evidence.

Do not run the complete 17-suite release grid.

Do not perform provider-live or paid testing.

DO NOT CHANGE

- Financial authority, wallet policy, provider prices or ceilings.
- Qualified Gemini R3 behavior.
- Hub artifact controls.
- Historical receipts or transcript archives.
- Existing Gallery/Generate/Interact workflows beyond the
  specifically identified creative receipt metadata seam.
- Mission Control global viewport/scroll architecture (#3).
- TAI renderer, voice transports, or permission authority without
  a demonstrated causal need.
- Official release or stable branch.

DELIVER

1. Separately committed corrective branch.
2. Exact source/tree SHA and changed-file inventory.
3. Per-defect root cause and implementation summary.
4. Focused test results with complete pass/fail provenance.
5. Before/after browser screenshots in light/dark and
   pinned/unpinned states.
6. Hub cold-entry performance comparison with honest limitations.
7. Lint baseline and final disposition.
8. Corrective issue register and owner-smoke checklist.
9. Updated relevant engineering handoff/changelog/BUILD_STATE/RESUME.
10. Version-preserving source ZIP, full-history Git bundle and
    checksum manifest, with existing qualification evidence intact.

STATUS AT DELIVERY

v6.8.4.2 CORRECTIVE REISSUE R1
ENGINEERING CANDIDATE
OWNER ACCEPTANCE PENDING
INDEPENDENT QUALIFICATION PENDING
NOT OFFICIALLY RELEASED

STOP after delivering the candidate.

Do not merge, close remaining owner-smoke issues, launch a new
iteration, or request independent full qualification.

NEXT AUTHORITY:

Owner Mac smoke -> owner acceptance -> separately authorized
Cloud-Luna independent qualification.

The goal is to fix the specific owner failures without damaging
the functionality that finally works.

BUILD THIS CORRECTION. DO NOT RE-PLAN THE PROJECT.