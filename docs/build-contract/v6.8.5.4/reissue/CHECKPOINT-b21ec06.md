# Corrective reissue — INCOMPLETE implementation checkpoint

The new owner instruction supersedes the previous builder-complete handoff. Continue on the same feature branch. No visual-review pause is required. No final testing grid, independent qualification, version bump, merge or release is authorized.

## Implemented seams in this checkpoint

- horizonCanvas.ts/statusGeometry.ts: position the existing status publisher above the actual rendered center/radius, with 8 CSS px clearance and header safety clamp. DOM-only updates sampled no more often than 120 ms, ignored below 2 px, without text state/controller or phase/shader changes. Reset when inactive/disposed. Existing frame/composer layout is preserved in source. The owner-size formula is regression-tested; actual browser size/state/theme/Full/Mini matrix is **still pending**, so Gate 1 is not fully verified.
- ToolDisclosure.tsx/06-workspace.css: shared compact transparent disclosure, inspectable suggestion-only and zero-citation search; ordinary source links; original mandatory Google suggestion HTML remains visible separately from the optional disclosure. Scripts stay disabled in the iframe. Same-origin permission allows parent-side content measurement; height follows the original body from 40–320 px, with native scrolling beyond that. No HTML/branding rewrite or removal. Actual browser sizing and applicable Google display-term review remain pending.
- senders.ts: Projects retains searchSuggestions and both Projects/Roundtable include suggestion-only events. Tool requests, search billing and settlements untouched.

## Focused verification

Five selected files PASS: surface-parity gemini-search-widget, gemini-evidence-in-turn, conversation-presentation-parity; mounted-ui v6835-horizon-lifecycle and v6853-horizon-phase-continuity. npm run build PASS. Raw reports/logs in evidence/. These are dirty-worktree builder runs, not exact-source qualification. A mistaken initial test edit changed the unrelated QuickAsk sandbox expectation; it was reverted, then the current selection passed. Original failed exploratory reports remain externally under /workspace/artifacts/LocAI-v6854/reissue/search-focused.

## Outstanding authorized work — DO NOT claim the reissue complete

Gate 3 is not implemented: canonical direct research insertion, append/replace/cancel, one shared composer/result pill, immutable per-turn metadata and distinct seat associations, persisted replay/export, and safe Model Integration Hub intake with immutable input evidence and no spend. Existing QualificationDraftPanel still owns the old flow. Trace App.routeQualificationPacket/insertQualificationDraft, QualificationInsertion in ProjectWorkspace/RoundtableWorkspace, pages/Chat.tsx normal user/assistant message creation, ProjectMessage/ChatMessage, ConversationEvidence, conversationExport, modelDiscovery.ts and existing hubSeed/HubWorkspaceSeed. Preserve current conversation/answer model and fail honestly without creating conversations.

Gate 4: current inventory reconfirmed **321 errors / 205 warnings** (exit 1); no new lint reduction yet. Target <=250 if safe. LabComposer has a concentrated ref-diagnostic cluster; treat it as sensitive accepted composer behavior and prove any repair rather than suppressing rules. Broad state/ref rewrites have not been made. Capture after inventory and by-rule/by-file deltas when implemented.

Gate 5 final corrective delivery remains pending the above implementation and relevant focused verification. Hub startup/#53 is owner-accepted DEFERRED, OPEN and UNRESOLVED; do not touch it. Keep version 6.8.5.3. Preserve all previous A/C acceptance and qualification evidence. Never run an unfiltered release grid or invoke Cloud-Luna here.
