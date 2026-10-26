# LocAI v6.8.5.4 — Owner-Directed Corrective Reissue

**Authority:** Owner-approved implementation scope, pending owner review of this instruction set. Continue from the existing `feat/v6.8.5.4-refinement` branch, frozen source/test reference `888bf8b76a53179fbc28caf633826f20a219b2fa`.

**Objective:** Finish four bounded corrections before independent qualification by Cloud-Luna. Preserve previously accepted behavior, source evidence and successful regression results. No version bump, qualification grid, merge or RELEASE designation.

## Gate 1 — TAI Horizon status positioning

The Full-stage Resting/Listening/Thinking/microphone readout currently occupies `.taui-status`, separate from the raised `.tai-stage-frame`. At larger Horizon sizes the rim and label collide.

Correct the existing status presentation so it tracks the actual **visible Horizon rim**, not a fixed frame margin or hardcoded size. Reuse the existing Horizon geometry, especially the actual rendered center/radius from `horizonFrame()` where appropriate, and preserve the original session/microphone status publisher.

Position the label with a small, consistent clearance above the rim. Keep it inside the header-safe area, outside destructive clipping, with a legible background in both themes. Avoid continuously animating or re-rendering text for inconsequential breathing-frame changes; follow material geometry changes with bounded updates.

Qualify at Horizon sizes 85%, 95%, 100%, 110% and 130%; resting, listening, microphone on/off; Full/Mini; light/dark; wide and narrow layouts. Preserve accepted header alignment, greeting cadence, stage sizing, composer position, Horizon rendering, transitions and native voice authority. No second status controller.

## Gate 2 — Gemini inline Search presentation and sender parity

**Rooted source mismatch:** `ToolDisclosure.tsx` renders `suggestionsHtml` as an unconditional iframe outside the collapsed disclosure. `hasBody` ignores suggestions, leaving suggestion-only search events nonexpandable. Current Gemini sender paths differ: Interact carries Search Suggestions, while Projects drops them and Roundtable's event condition omits suggestion-only evidence.

Repair the existing provider-neutral conversation evidence path—not a new Gemini renderer or provider transport.

- Search/tool disclosure is compact and collapsed by default inside the appropriate response bubble. Source URLs expand as a concise bulleted or numbered list of ordinary links; no oversized button rows, giant white tool panels or detached tool containers. Use contextual provider/theme colors without fighting the bubble. Preserve correct ordering and actual event status.
- Eliminate the oversized mostly empty iframe viewport. Display Google's original Search Suggestions in a compact, appropriately sized, sandboxed region **as required by applicable Google terms**. Do not delete required attribution, alter the provider's supplied HTML/branding, or hide legally required suggestions solely to satisfy the collapsed-details preference. Separate mandatory displayed suggestions from owner-toggleable source details.
- An executed search with zero returned citation URLs must honestly say so, remain inspectable where evidence exists, and never invent links.
- Bring Interact, Projects and Roundtable Gemini sender/event parity into alignment through the existing `ChatToolEvent` → `InterleavedTurn` / `ConversationEvidence` / `ToolDisclosure` path. Preserve durable replay/export, streamed results, failures and financial receipts.
- Apply the **compact-tool presentation rule** to the common disclosure rather than creating a one-off Gemini layout; avoid unrelated redesign of Grok/Kimi/other providers.

Preserve and update the existing `tests/surface-parity/gemini-search-widget.tsx`, `gemini-evidence-in-turn.tsx`, `conversation-presentation-parity.tsx` and appropriate provider-wire cases. Explicitly test search-with-citations, search-without-citations, suggestions-only, ungrounded answer, persisted reload, and compact actual rendered geometry.

**Do not** alter Google's tool request, search billing, pricing source, wallet reservations or settlements to fix presentation.

## Gate 3 — Research Target pill and canonical New Models handoff

Issues #38, #22 and permanent model-parity contract #45 apply. This gate improves the **research/intake user journey**, not actual qualification or registration of Kimi K3.1, Gemini or any other new model.

### Reuse existing authorities

Preserve and reuse `modelDiscovery.ts` (`QualificationPacket`, `packetBrief`, canonical fields, per-surface drafts and route history), `NewModelsIndicator`, `App.tsx` destination routing, the existing real composers, `ProjectMessage`/`ChatMessage` and Roundtable turn persistence, `hubSeed`/`HubWorkspaceSeed`, and the built-in `model-integration` Hub preset.

No parallel model registry, duplicate composer, new provider transport, alternative handoff authority, or separate price/qualification engine.

### 3A. Discovery → actual composer

After the owner chooses **Learn & Integrate** and a supported research destination, populate that destination's **existing unsent composer directly**, using the retained canonical research prompt. Do not require a separate "Append to current conversation draft" step or render the full duplicate `QualificationDraftPanel` as the normal success experience.

Do not automatically create/switch conversations or change the selected answering model. On an existing typed draft, offer a clear append/replace/cancel decision and preserve the original text on cancellation. If the destination has no selected conversation or cannot accept the request, explain the blocker and retain the packet and prompt for retry; no phantom conversation creation.

Keep the researcher as an independently qualified, already usable model. The discovered target remains unqualified and unselectable for unsupported work.

### 3B. Compact composer attachment

Attach **one small Research Target pill** next to/inside the existing composer. It displays the exact target model ID and uses existing provider tint/accent tokens where legible. Clicking it opens a keyboard-accessible, dismissible, scroll-bounded popover with the canonical packet:

- Provider/exact ID, discovery date/account, qualification state, supported/Unknown fields with source provenance, pricing and modality Unknowns, recommended tests, and route history.
- Original research brief and owner-edited prompt information remain accessible without introducing a second prompt editor.
- The pill can be removed from the unsent draft without deleting canonical discovery records; attaching the same packet again does not duplicate it.

Use one shared, narrowly scoped attachment presentation component, not three independently implemented pills.

### 3C. Send → persisted user turn → persisted research result

Pressing the normal surface Send/Ask button must send the **existing editable composer text**, not a separate hidden prompt. The Research Target attachment travels with the actual user turn as typed, durable structured metadata, with exact target identity and an immutable snapshot of the packet at send time.

Do not double-inject its large research text into the provider wire, repeat it in future turns, or charge tokens for UI-only metadata already represented in the prompt. Do not rely solely on a mutable packet ID because the existing packet store can rotate/prune entries.

The matching assistant reply must display its own small Research Target pill inline within the reply bubble. It must associate the right model/packet/turn even with streamed responses, failures, interrupted turns or Roundtable multiple seats.

The result pill opens inspectable research findings, official source URLs, newly proposed field values, contradictory findings, still-Unknown fields, provenance and the existing packet reference. Research claims are **candidate findings**, not automatically promoted canonical facts. Never overwrite a previously verified value with model narration. Keep per-seat evidence distinct in Roundtable; do not invent whole-room consensus.

Persist attachments, evidence and associations through navigation, reload and existing transcript/export paths. Older messages without research attachments must continue rendering normally.

### 3D. Reply → existing Model Integration Hub draft

Provide **Send to Hub** inside the research-result pill.

Reuse the existing `model-integration` preset, Hub seed, existing composer and job workspace-file intake. Prepopulate the Hub draft with the exact model identity, canonical packet, research findings, source citations, Known/Unknown matrix, unresolved discrepancies, recommended qualification work and relevant route provenance. Preserve the packet as structured evidence or a bounded immutable job input file in addition to editable goal prose; do not force Hub workers to rediscover information already provided.

Preserve any pre-existing unsent Hub draft. A conflicting handoff must offer an explicit safe decision rather than silently replace it.

Opening the Hub draft does **not** create an executable job, select an unqualified model, approve a plan, trigger research, dispatch a provider, spend money, modify registries or promote a model. Existing Create/Plan/Approve/Run gates stay in charge. Any later Self-Build or registration remains a separate authorized operation.

### 3E. Deterministic coverage

Mount and test real production components, not merely mocked callback counts. Include:

- Interact, Projects and Roundtable, including a multi-seat Roundtable with distinct results.
- Existing conversation identity and answering model preserved; existing draft text retained.
- Direct insertion into the actual composer, attached pill inspectability and dismissal, normal Send behavior, correct user/assistant message linkage, and reload/export survival.
- Unknowns preserved, unsupported destinations refused, incomplete research retained honestly, no automatic promotion or paid calls.
- Exact packet/results/official links delivered to the real Model Integration Hub composer and durable input files; explicit no-run/no-spend proof.

Extend the existing model-discovery, qualification-draft and conversation-presentation regression suites instead of replacing prior evidence or inventing a parallel test system.

## Gate 4 — Meaningful, safe lint reduction

Current baseline under the established ESLint configuration: **321 errors / 205 warnings**, lint FAIL. The four-error F1 improvement is preserved but insufficient.

Target **250 or fewer remaining errors** if safely achievable, with warning reduction where natural. Prioritize concentrated, behavior-preserving React state-in-effect, ref, purity and immutability fixes, starting outside sensitive financial/provider/native authority.

Do not weaken ESLint rules/configuration, add blanket disables, loosen TypeScript types, remove tests, or churn accepted features to hit a number. Protect the existing TAI session, broker, Ledger, Hub financial controls, tool transports and historical records. If the target requires invasive refactors, stop at the justified safety boundary, report the precise shortfall and leave #56 OPEN. Never declare lint PASS unless it actually exits zero.

Preserve before/after raw inventories, exit codes, by-rule and by-file deltas, and focused test evidence.

## Gate 5 — Delivery and qualification boundary

**Explicit exclusion:** Hub first-entry performance / Gate E / GitHub #53 is **OWNER-ACCEPTED DEFERRED, OPEN and UNRESOLVED**. Do not change wallet hydration, archived jobs, historical economics, Ledger reconciliation, Hub startup ordering or UI performance as part of this corrective reissue.

Preserve all previously passed v6.8.5.4 Gate A/C and other focused evidence. Commit and push bounded checkpoints; document every modified source seam, new regression, owner-visible acceptance item and deferred limitation. Keep production version authorities at **6.8.5.3** unless the owner separately authorizes final version bump.

Run only relevant targeted regression selection, TypeScript/typecheck and production build. **Do not run Cloud-Luna's full uncached qualification grid.** Do not send paid provider requests or require owner credentials/native hardware for builder fixture tests. Do not merge, tag or call the candidate RELEASE.

Deliver the exact pushed SHA, evidence and concise owner smoke checklist. Stop for owner review. Independent full qualification remains Cloud-Luna's separately authorized responsibility after the corrective candidate is accepted.