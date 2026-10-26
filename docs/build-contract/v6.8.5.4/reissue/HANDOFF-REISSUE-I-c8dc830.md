# Corrective candidate — implementation complete, owner visual review next

This supersedes the premature WIP stop at b21ec06. The owner authorized completing Gate 3, bounded Gate 4 and focused verification. Work is complete to that boundary. **No final qualification, release grid, version bump, merge, tag or release has occurred.** Gate E/#53 remains **OWNER-ACCEPTED DEFERRED, OPEN and UNRESOLVED**. Its startup, wallet hydration, archived jobs, historical economics and Ledger reconciliation were not changed.

## Candidate identity

- Branch: `feat/v6.8.5.4-refinement`.
- Committed source/tests: **2297384e4e91092635215d49670ad9e891c1a032**.
- Git tree: `73c3c0a28b1321a25ebeed6d4cfe4e79ef5433db`.
- Builder digest: `f8b29aedf39117bae5b5154f3c8874d7d16d8c15b54a7d1b4fb1559421c58036`, 1,300 tracked entries. [Immutable Git-blob hashes and exact algorithm](evidence/candidate/source-identity.json). This excludes docs/**, BUILD_STATE.md and RESUME.md; later closeout changes only those documents/evidence. It is not an independent qualification identity.
- Product package, lock and type authorities remain **6.8.5.3**. The existing 6.8.5.4 development manifest now includes the three new regression files, with all 17 permanent suites retained.

## Implemented behavior and source seams

**Research handoff:** App routes the retained canonical New Models packet directly to the existing destination composer. The duplicate full QualificationDraftPanel is removed from the normal App flow; its legacy component and canonical draft tests remain. Nonempty drafts require Append research, Replace draft or Cancel. The current conversation and answering model are preserved. Missing/busy conversations and unsupported destinations fail honestly and retain the packet. A small inline notice enables retry without another editor or page banner.

`useResearchComposer.tsx` associates a removable attachment with the actual conversation scope and recovers that draft through the existing recovery store. Removing the attachment leaves the typed prompt intact. Normal Send captures the exact submitted prompt and an immutable copy of the canonical packet/original brief. Interact's ChatMessage and Projects/Roundtable's ProjectMessage persist the optional field; older messages continue working. User and assistant turns share a request ID. Each Roundtable seat keeps its own reply, model and evidence. Existing failures/interruption flags remain visible; the attachment does not confer support or registration authority. `conversationExport.ts` preserves full metadata in JSON and target/request identity in readable formats. Provider wire messages do not receive hidden metadata or an additional research prompt.

`ResearchTargetPill.tsx` is shared by composer, sent user and assistant turns. It exposes exact identity, Known/Unknown values and provenance, discovery/account/state, route history, checks, original brief, actual edited/sent prompt, raw candidate findings and source URLs. Newly proposed values and contradictions remain inspectable in the findings rather than overwriting verified facts. URLs are reported evidence, with official provenance explicitly left for verification. Empty sources and interrupted results are labeled honestly. This is one small chip with a bounded, scrollable inspector, using the browser top layer to escape transcript/composer clipping. Escape returns focus to the trigger; outside click dismisses it.

**Hub handoff:** `researchTarget.ts` builds the existing `model-integration` preset seed with editable goal prose and exact structured `research-evidence.json`, including the frozen packet, prompt, seat/result, tool evidence, citations, incomplete state and unchanged-canonical-facts marker. The packet and total intake limits refuse oversize payloads without silent truncation. `hubSeed.ts` asks the existing App subscriber for acceptance before replacing a research seed. App requires explicit replacement of an unsent Hub composer/pending draft; Cancel retains it. No Hub startup or execution/finance code was modified. Opening a draft creates no job. The test explicitly invokes the existing Create action separately and verifies a draft job plus the exact durable input file, with zero engine calls. Existing Plan/Approve/Run gates remain in charge.

**Lint repairs:** LabComposer separates its DOM input ref from the render model, retains the same textarea sizing algorithm in its layout effect, and resets its start notice through guarded state when the existing reset inputs change. Shared Stop, slash route discovery, keyboard behavior and ownership remain covered. PreviewPane catches parser failures without wrapping JSX generation; CSV/JSON and malformed-source fallback are mounted and checked. KeepAliveMount uses guarded state to remember the first visit instead of mutating a ref during render, retaining hidden mounted pages. CardMarquee synchronizes its animation-loop ref before paint instead of during render. No ESLint configuration/rule, suppression, financial/provider/native authority, pricing or test deletion was used to reduce the count.

## Focused evidence on clean committed source

All three runner reports record commit 2297384 and `dirty:false`, runner tree hash `0c0450900c69cc05b4dc04f32dabc28f3b67f0f86029817af5fe58909864b19b`. No reuse, skipped, failed, unknown or not-run selections. These are builder regressions, not qualification.

| Selection | Files passed | Exit | Evidence |
|---|---:|---:|---|
| model-discovery: research-target, qualification-drafts, discovery-qualification | 4 | 0 | [summary](evidence/candidate/frozen-research/summary.json), [log](evidence/candidate/frozen-research.log) |
| mounted-ui: app-root, v6853-composer-action, v6853-composer-fidelity, v6854-composer-safety, v6854-lint-preservation | 5 | 0 | [summary](evidence/candidate/frozen-mounted/summary.json), [log](evidence/candidate/frozen-mounted.log) |
| bench-integrity: permanent-suites only | 1 | 0 | [summary](evidence/candidate/frozen-manifest/summary.json), [log](evidence/candidate/frozen-manifest.log) |
| npm run typecheck | — | 0 | [log](evidence/candidate/frozen-typecheck.log) |
| npm run build | — | 0 | [log](evidence/candidate/frozen-build.log) |
| npx eslint src -f json | — | **1** | [raw inventory](evidence/candidate/lint-final.json), [exit](evidence/candidate/lint-final.exit) |

Exact runner commands are in each summary's argv. New tests mount the actual three send surfaces with fixture send edges. Interact uses the actual conversation hook/store and reloads both an unsent attachment and a sent pair after flushing/reloading IndexedDB. Projects and a two-seat Roundtable send through their actual composers and replay persisted turns. Tests assert submitted text, request IDs, distinct seat findings, exported metadata, unchanged Unknowns, no hidden metadata on wire and no automatic promotion. Real App routing exercises Cancel/Append/Replace and actual Hub Cancel/Replace. Real Hub input durability and no-run behavior are checked, not just callback counts. No paid/provider-live requests were made.

Typecheck passed without errors. Production build passed with existing dynamic-import/chunk advisory warnings; it is not claimed warning-free. The test runner required approved host execution because nested Node is restricted in the sandbox. An exploratory regex-like selection incorrectly selected zero files; it is excluded from all pass counts. Final summaries show the explicit 4+5+1 executed files.

## Lint result and safety boundary

[Original before inventory](evidence/lint-before.json): **321 errors / 205 warnings**. [Final inventory](evidence/candidate/lint-final.json): **272 errors / 204 warnings**, **exit 1**. Net reduction **49 errors / 1 warning**. The <=250 stretch target was missed by **22 errors**. **#56 stays OPEN. Lint is FAIL.**

| Changed file | Before errors/warnings | After errors/warnings |
|---|---:|---:|
| LabComposer | 38 / 1 | 0 / 0 |
| PreviewPane | 10 / 0 | 1 / 0 |
| CrashGuard | 2 / 0 | 0 / 0 |
| CardMarquee | 1 / 0 | 0 / 0 |
| App | 9 / 22 | 10 / 23 |
| ProjectWorkspace | 12 / 5 | 12 / 4 |
| RoundtableWorkspace | 11 / 2 | 10 / 1 |
| useResearchComposer (new) | 0 / 0 | 1 / 1 |

[Complete by-rule and by-file before/after counts](evidence/candidate/lint-delta.json), including unchanged files. Error rule deltas: refs 79→40, error-boundaries 9→0, immutability 19→18, set-state-in-effect 147→146, preserve-manual-memoization 2→3. Exhaustive-deps warnings 100→99. The new research flow still has effect-driven handoff state diagnostics in App/the hook, and ProjectWorkspace gains a compiler memo diagnostic while losing an old effect diagnostic. Those are included, not hidden.

The concentrated view-only fixes are exhausted for this correction. The remaining inventory is dominated by state synchronization across persisted drafts, asynchronous hydration, provider catalogs, Hub execution/financial views and native/TAI lifecycle, plus compiler ref/memo diagnostics across larger components. Reaching the target now would require expanding into those ownership/lifecycle refactors or unrelated image/video surfaces without matching preservation coverage. That is the explicit safe stopping boundary allowed by Gate 4, not a claim that the remaining errors are harmless. A separate lint task should select those refactors with relevant behavior evidence; no mechanical deferral, blanket suppressions or rule weakening was used here.

## Visual evidence and limits

[Browser metrics](evidence/candidate/browser/metrics.json) contain **18** actual popup observations: draft, user and assistant inspectors at 1440/800/390 px in both themes. All stay within the viewport, enter the top layer, receive focus, dismiss with Escape and return focus; no page errors occurred. [Harness](evidence/candidate/research-review.cjs) mounts the production ChatPage and attachment components with controlled canonical packet/transcript data, no provider calls. These are real browser-rendered components with fixture findings, not screenshots of a live model response or independent owner acceptance. The isolated harness does not establish whole-App narrow composer layout acceptance.

- Desktop: [light composer](evidence/candidate/browser/light-1440-composer.png), [dark composer](evidence/candidate/browser/dark-1440-composer.png), [light result inspector](evidence/candidate/browser/light-1440-result.png), [dark result inspector](evidence/candidate/browser/dark-1440-result.png).
- Narrow: [light 800](evidence/candidate/browser/light-800-result.png), [dark 800](evidence/candidate/browser/dark-800-result.png), [light 390](evidence/candidate/browser/light-390-result.png), [dark 390](evidence/candidate/browser/dark-390-result.png).

Gate 1/2 source and their five prior passing files at b21ec06 were preserved without rerunning them: surface-parity gemini-search-widget, gemini-evidence-in-turn, conversation-presentation-parity; mounted-ui v6835-horizon-lifecycle and v6853-horizon-phase-continuity. Their existing receipts remain in evidence/. The inherited full size/state/theme/Full/Mini status-rim visual matrix is not newly claimed here, and no native microphone/owner Mac acceptance is inferred. It remains part of owner review/later authorized qualification rather than a reason to rerun the prohibited final grid now.

Google's [official grounding documentation](https://ai.google.dev/gemini-api/docs/grounding/search-suggestions) and [Grounding with Google Search terms](https://ai.google.dev/gemini-api/terms#grounding-with-google-search) were read on 2026-10-25. The terms require associated suggestions with grounded results and prohibit modifying/interspersing the supplied results/suggestions or obstructing destination links. The preserved Gate 2 implementation keeps original provider HTML visible separately from optional source details, with scripts disabled and bounded iframe sizing. [Terms excerpt](evidence/candidate/google-terms-excerpt.txt) is a dated source reference, not legal certification. Live provider HTML/branding and all applicable storage/use terms are not newly certified by fixture tests.

## Owner review and next boundary

Review the small draft/result chips and inspector in both themes; verify a canonical packet lands in the current conversation, typed text survives Cancel, the normal Send owns the attachment, and Hub Cancel retains an unsent goal. The screenshots above are ready now. No additional intermediate implementation checkpoint is outstanding.

The earlier issue verification closures remain as recorded; no model research/registration contract is closed merely because this intake works. #38/#22/#45 qualification/registration responsibilities remain separate; #56 remains OPEN. #53 remains explicitly DEFERRED and untouched. Final grid, independent qualification, version bump and merge require later owner direction. **Stop here for owner visual review.**
