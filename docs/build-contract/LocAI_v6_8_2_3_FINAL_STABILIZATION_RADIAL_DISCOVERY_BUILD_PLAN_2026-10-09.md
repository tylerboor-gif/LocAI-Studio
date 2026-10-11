# LocAI Studio v6.8.2.3 — Final Stabilization, Radial Refinement & Model-Discovery Handoff

**Frozen corrective build contract — October 9, 2026**  
**Status:** PLAN ONLY. Source-inspected; not implemented or qualified.  
**Baseline:** `LocAI-studio_v6.8.2.2-final.zip` (SHA-256 `b23d87cd3b7c3b7cabe099b4293f4b691d636675e4440cfd2ace31dcd8a5691f`).  
**Live evidence:** October 9 Roundtable/Hub owner screenshots; `Tesseract-Mini-Job-Lifecycle-outputs.zip` (SHA-256 `f7e848434c6c176b9467ce91e0fb2d64ad7acb709d823c2b660964162e521227`).  
**Release label:** `6.8.2.3`, not another reissue of 6.8.2.1.  
**Next release remains:** v6.8.3 — Laya-MLX vs Luna Governor audition, Apple speech + xAI/Grok realtime voice/barge-in, Universal Composer → TAI Companion. These **do not** move here.

> **Mission:** Close *all actionable* Hub and Roundtable defects found in the v6.8.2.2 owner smokes, bring Radial Send To corrective interaction forward while keeping it Test Lab-only, and turn Learn & Integrate into a genuine guided qualification prompt/route. Repair the existing mechanisms; do not rebuild the broker, artifact engine, registries, or navigation architecture.

## 0. Evidence and non-negotiables

This plan was prepared against the **actual unzipped v6.8.2.2 source**, the previous build plans and design guidance, and the owner's live screenshots/export. File and line references are to the *baseline* and are inspection anchors, not claims that fixes landed. Classify every finding as **S** (source-confirmed), **O** (owner-observed), **E** (exported job evidence), or **H** (hypothesis requiring targeted baseline repro). Don't upgrade an H to a confirmed root cause without evidence. Preserve all existing paid receipts and exact bytes.

**Already accepted; no unnecessary paid reruns:** Roundtable Advisory `$0.01` target crossed while Kimi Search Basic `$0.002` and all three seats (Kimi, Claude, GLM) completed; Roundtable `$1` Hard Stop individually refused GLM **without sending** yet Kimi and Claude answered. Both are **LIVE PASS**. Native Hub artifact authoring with Execution OFF, genuine files, Gallery-style interactive-web preview, registered revisions and autonomous repair initiation also earned **LIVE PASS**. They are not equivalent to passing end-to-end owner acceptance.

**Preserve:** shared inference broker, budget telemetry, explicit Hard Stop, canonical pricing and capability/tool registries, provider permissions, role ceilings, Full Send's *separate* financial/authority semantics, no-double-pay execution guard, native `write_file`/`edit_file`, IndexedDB workspace, artifact revisions, source hashes, Global Ledger and honest model success metrics. Unknown price/tool charge cannot become secretly authorized merely because Advisory is selected. No unauthorized shell, network, credentials, file scope, model sends or irreversible actions.

**Explicit defer:** Kimi sometimes writes simulated `[Claude]`/`[GLM]` lines inside Kimi's own response. Document only; **do not action/fix** at owner's request. It did not prevent the accepted economics smokes. Owner will share relevant story after smokes.

**Style:** Follow `LOCAI_DESIGN_SYSTEM.md` and `LOCAI_UI_UX_SKILL.md`. Retain original compact composer, density and restrained glass/pill design. No stranded blocks, duplicated spend cockpits, fake progress or new surface overhaul.

---

## 1. Full owner smoke inventory — do not mistake this for cosmetic-only work

### Roundtable (RT)
- **RT-01 (O/S):** Remove extra spend target/posture/unresolved ledger paragraph from bottom composer. This duplicates right-rail spending and destroys previous compact composition. Keep right-rail controls and legitimate receipts/global spend indicators.
- **RT-02 (O/S):** New Roundtable naming textbox is squashed by full-width text Create/Cancel actions. Compact ✓ and × controls, proper focus/Enter/Escape/accessibility; shared Project nav must not regress.
- **RT-03 (O/S):** After switching from a completed Advisory table to fresh `$1 Hard Stop`, prior `$0.0838` warning and `$0.10` known-spent view persisted until refresh. Reset/scope client-side *presentation* state on table/session change without corrupting ledger or wiping past receipts. **No proof of durable budget cross-contamination.**
- **RT-04:** Preserve already passed Advisory/Hard Stop semantics, Kimi Search Basic receipts and in-line chronological Web+memory tool rows. No economic rewrite.
- **RT-DEFER:** Kimi speaker impersonation: document, don't alter this release.

### Hub Draft, Team and general UI (HU)
- **HU-01 (O/S):** Remove “LocAI recommends” enormous disconnected wall of text. Show concise contextual recommendations beside Crew, source, Output/Review/Concurrency and spending controls, optional “Why?”/“Apply” (explicit only).
- **HU-02 (O/S):** Add Role dropdown should be bounded/compact, not span whole pane.
- **HU-03 (O/S):** Remove misnamed “Advanced run settings” accordion: Output, Parallel workers, Review policy and Job ceiling were **ordinary always-visible** controls. Restore them as such. Execution remains an independently expandable control, not parent of these four.
- **HU-04 (O/H):** First apparent new `Untitled job` Draft showed `Hard Stop (inherited)`. This may have been a reopened older draft. Check fresh creation versus existing draft; new jobs default `$2 Advisory`; saved and approved legacy jobs retain inherited hard posture. Never silently migrate old approved jobs.
- **HU-05 (O/S):** Central Hub pane still fails true usable viewport-height fill across stages; scroll ownership/geometry must be fixed and measured, not patched with another ad hoc height.
- **HU-06 (O/S):** Artifact-stage Expand/Collapse lacks meaningful visible effect. Fix actual stage sizing, preserve iframe and pinned revision.
- **HU-07 (O/H):** Nested artifact scrolling feels sticky or gets interrupted; source has multiple scroll containers. Measure event/overscroll ownership before choosing CSS/JS fix.
- **HU-08 (O/S):** Add direct Download artifact in stage; shared viewer already has package export but Hub explicitly hides it.
- **HU-09 (O):** Save & reconcile is useful and should remain a modal until processing finishes; don't regress manual plan reconciliation into silent changes. Improve the robotic default revision explanation only if narrowly scoped.
- **HU-10 (O/E):** Planning treated native artifact's independent `Verify and repair` task as requiring shell/Node with Execution OFF, blocking approval until manual task edit + paid plan reconciliation. Planner should distinguish native file/manifest checks from actual runtime execution, and not imply repair is inevitable.
- **HU-11 (O/E):** Autonomous recovery raised “Needs your attention” and topbar attention while still running. Owner wants urgent status only if job is *stopped/paused* and owner must act to restart. Distinguish Verifying/Self-repairing/Review from true Blocked.
- **HU-12 (O/E):** Auto-generated repair names recursively grow (`Verifier repair: Verifier repair: Build Tesseract app`). Keep root identity and attempt number; bounded repair counts/provenance unchanged.
- **HU-13 (O/E):** Functional owner-verified tesseract remained Blocked and cannot be owner-accepted as successful work. Need qualified owner acceptance *without laundering failed automated evidence*; preserve role/job/model metric distinctions for Governor.
- **HU-14 (O/E):** Improve estimate precision using **unrounded stage-matched** canonical receipts; owner's Lead estimate under by ~3¢, Implementer by ~1¢ (UI rounding possible). Do not calibrate from one job or conflate planning, build, verification and repairs.

### Verification & V&V (VV) — **release-critical, not cosmetic**
- **VV-01 (S/E):** Generated host assertions allowed string `'1'` for a numeric DOM `count` then strict-comparison rejects observed number `1`. Validate property-expected types before approval; preserve genuine failures.
- **VV-02 (O/E/H):** Acceptance script claimed stylesheet link missing although local CSS existed; artifact preview may inline external CSS. Reproduce exact transformed DOM before changing rules; do not repair valid app source to satisfy defective oracle.
- **VV-03 (E):** Scripts claiming dynamic Canvas rotation or Play/Pause correctness mainly examined elements/labels rather than motion. Distinguish observability and owner live tests. No fabricated PASS.
- **VV-04 (S/E):** Code supports warning acceptance but `artifactReviewReadiness` blocks it for blocked producer/mandatory deterministic failures. Provide a carefully constrained owner-completion-with-exceptions route, **not** a blanket safety bypass.
- **VV-05 (O/S):** Formal independent V&V/QA needs to preflight acceptance observability, then grade evidence; test-generated false negatives must not force the Implementer to break a working artifact. Separate normal Verify from conditional Repair.

### Radial Send To (RD) — Test Lab only
- **RD-01 (O/S):** Drop valid image → display source card **and open radial/list interaction immediately**; no extra Send To click.
- **RD-02 (O/S):** Third-level source-slot UI must actually open and be targetable (notably multi-image **source photo 2**, xAI reference slots, video start/end, Veo first/last/subject).
- **RD-03 (O/S):** xAI's ten options must not become duplicated provider/third-level route clutter; one provider → destination → optional slot hierarchy with spatially clear geometry, no collisions.
- **RD-04 (O/S):** Remove visual duplication of icon + full text + status subtitles on every child; icon-led compact menu with names via selected label/hover/focus/touch and screen-reader equivalents.
- **RD-05:** Keep all five cloud Generate provider branches and 22 registered Generate destinations, unavailable reasons, real thumbnail picker, drag/type errors, accessible list fallback, keyboard/escape/focus and truthful TAI Lab events; no live Generate, auto-send, Gallery write or premature Gallery promotion.

### Newly discovered model Learn & Integrate (NM)
- **NM-01 (O/S):** `Learn & Integrate` → Interact produced *only* a navigation to the existing Qwen chat and copied a packet brief to clipboard invisibly; **no prefilled editable prompt, no target identity in UI**. Fix complete per-surface handoff, not merely a toast.
- **NM-02 (S):** Reuse the existing exact-id Qualification Packet, known/unknown facts, official-source provenance, stored route history, Model Integration preset + V&V; don't add registries or silently integrate unsupported models.
- **NM-03:** Test `claude-haiku-5-5` as exact-id **unqualified target**. Do not assume it is already an eligible answer model or guess its prices, context, reasoning or tools. Learn & Integrate is research; production registry changes require separate authorization.

### Full Send (FS) — **investigate, no silent policy redesign**
- **FS-01 (O/S):** Owner proposed three ascending financial controls: `Hard Stop → Advisory → Full Send`. Existing Full Send is a distinct job-scoped authorization for unknown exposure and optional uncapped known spend, with role wallets and other authority untouched. Produce a contract-safe decision/recommendation, but do **not** collapse execution/network/files/credentials permissions into spending or silently change old jobs. Implementation of a 3-way selector requires explicit owner sign-off after this audit.

---

## 2. Source-level implementation map (baseline inspection)

The following anchors were inspected in the shipped ZIP. They identify *where the work belongs*; they are not proof of the future patch. The builder must first collect a zero-cost baseline test/fixture for each defect and preserve the existing architecture.

| Seam | Baseline location and observed mechanism | Required correction |
| --- | --- | --- |
| Discovery routing | `src/App.tsx` near `routeQualificationPacket` (~1860–1881) | Hub receives `setHubSeed(...)`, but Interact/Projects/Roundtable get `navigator.clipboard.writeText(brief)` + navigation only. Replace invisible clipboard-only handoff with a visible, editable, contextual draft. |
| Discovery packet authority | `src/utils/modelDiscovery.ts` ~344–438, `src/components/NewModelsIndicator.tsx` ~22–71 | `learnAndIntegrate`, `packetFor`, `routePacket`, `packetBrief` already exist; reuse their identity, facts, Unknowns and history. Do not generate a second packet per model or mark it qualified by navigation. |
| Model Integration preset | `src/utils/hub.ts` ~1322–1330 | Built-in preset `model-integration` already seeds Lead/Engineer/V&V and asks for `exact-contract.json` + `integration-notes.md`. Validate schema applicability for the target provider rather than hallucinating one universal `ExactModelContract`. |
| Roundtable composer & warning | `src/components/RoundtableWorkspace.tsx` ~1090–1097, 1282–1340; also spending UI in `src/components/RoundtableRail.tsx`, `RoundtableEconomicsPills.tsx` | Spending controls and extra meter inserted under composition; `spendNotice` is component-owned. Restore compact composition, scope/reset warning and projected numbers on table/chat changes. |
| Hub draft | `src/components/HubWorkspace.tsx` ~1887–1940 (recommendations, Add Role), ~2130 (Advanced run settings) | Distribute compact recommendations beside actual configuration; constrain the Add Role select; restore normal settings out of the accordion. |
| Stage artifact download & expansion | `src/components/HubWorkspace.tsx` ~1215; `src/components/ArtifactViewer.tsx` ~34–38, 119–188 | Hub passes `showPackageExport={false}` although shared viewer already has working package export. Expansion is stateful but uses only `viewportH−260` vs `viewportH−150`; repair usable layout/focus/scroll contracts rather than replacing viewer. |
| Acceptance script typing | `src/utils/artifactAcceptance.ts` ~13, 65, 141–159 | Accepted `expected` types are currently broad; `count` observes numeric `nodes.length` and compares strict. Reject/normalize invalid scripts **before approval**; never convert genuine observed failures into automatic PASS. |
| Viewer vs oracle | `src/utils/artifactAcceptance.ts` ~169–175, `src/components/ArtifactViewer.tsx` ~83 | Both use assembled `composeSrcdoc` with runtime modifications; host-script assertions must reflect *actual verified assembled DOM*, not naive original-link assumptions. Keep artifact bytes intact. |
| Final artifact acceptance | `src/utils/hubLifecycle.ts` ~265–350, `src/utils/hub.ts` ~2206–2230 and ~6400–6480; `src/components/HubWorkspace.tsx` ~3336–3420 | Existing `acceptDespiteWarning` and owner-artifact acceptance concepts are real, but readiness blocks warning acceptance for blocked producer/mandatory profiles. Define a narrow, auditable owner-exception path that does **not** override dangerous or missing required checks. |
| Attention/recovery | `src/utils/hub.ts` ~4143–4165 (attention emitted for task review/failure), `src/components/HubWorkspace.tsx` ~1039–1050, 1130–1158 | Active self-repair may coexist with a global “needs attention.” Compute owner-action state from execution pause/hold and user-needed decisions; don't equate any failed check with a stopped job. |
| Radial menu | `src/components/RadialSendTo.tsx` ~30–83, ~110–225, plus experiment CSS/test files | State machine already models providers → destinations → slots; bugs lie in invoking it after drop and actual spatial/hover/focus visibility/route crowding. Preserve keyboard/list semantics and the rehearsal-only boundary. |
| Spending & authority | `src/utils/spendPosture.ts`, `src/utils/inferenceBroker.ts`, Hub Full Send authorities and mounted regressions | Preserve v6.8.2.2 economics; analyze three-way financial selection separately without equating it to nonfinancial execution authority. |

**Source limitation:** The exact cause of intermittent nested scrolling needs measured reproduction across input devices and window sizes; it is not proven by the screenshot alone. The apparent inherited Hard Stop on a new Draft could be legacy Draft reuse. The exact original Session 3 upstream ledger record was never trace-confirmed, and v6.8.2.3 should not invent it.

---

## 3. Implementation gates in dependency order

### Gate A — Preserve and demonstrate the baseline (no product changes)

1. Start from the exact shipped SHA-256 ZIP above; version stays `6.8.2.3` throughout implementation and qualification. Commit/import untouched baseline before patching; retain a diffable history bundle and source ZIP.
2. Preserve the live acceptance matrix (Advisory passed, explicit Hard Stop isolation passed, native Tesseract authoring/preview passed); preserve the exported Tesseract evidence unmodified.
3. Build **baseline-failing fixtures** for numeric-count string expectations, assembled-preview link tests, owner acceptance on a blocked-but-renderable artifact, premature attention during an active repair, cross-table financial presentation persistence, and New Models clipboard-only routing. Run each against unmodified 6.8.2.2 and save input/expected/observed output.
4. Assert all original permission/spending hard boundaries before any V&V or UI change. Do not weaken the safety/authority gates to make tests green.

**Gate complete when:** the identified defects are reproducible or specifically labeled owner-only visual/intermittent, their negative evidence is saved, and affected code paths have owners.

### Gate B — Correct verification truth before touching repair/acceptance

**B1. Typed acceptance contracts.** Validate host scripts by operation/property: `count` expects finite nonnegative integers, `checked` expects boolean, text/value/attribute expect compatible strings; enforce selector limits and deterministically classify malformed or unsupported scripts as INVALID, not a task failure. A script expecting count `"1"` must not be silently approved, and a genuine element-count mismatch must remain FAIL. Preserve signed contract IDs, verifier-order fingerprints, revision/hash linkage and provenance. Fix plan-time authoring so the independent verifier receives its supported property/type contract; no lossy stringification of actual values.

**B2. Compare what is actually tested.** Host DOM verification and the user-facing preview both assemble the artifact (`composeSrcdoc`); a local CSS reference can be transformed/inlined in the resulting DOM. The verifier must clearly distinguish file-contract checks (e.g., `index.html` references the local `style.css` file) from runtime-DOM assertions (e.g., rendered styles). Both may be useful; neither may claim the other. Regression must include the *actual exported Tesseract* and its repaired revision, plus negative controls with a genuinely missing file/broken link. Do **not** edit the original artifact to satisfy a defective oracle.

**B3. Verification capability evidence.** Separate checks the host actually executes (entry, linked files, parsed code when a real parser is used, DOM state, content hash, manifest integrity) from unexecuted model assertions, programmatic pixel/rotation checks, and owner observations. Label unavailable/unsupported checks **UNVERIFIED**, preserving owner review; never mark canvas movement PASS solely because `Pause` text appears. Where local JS syntax checking is added, run it through a real restricted/verifiable facility, not a fabricated provider shell or an undocumented browser trick. If unavailable, keep this honest as Unknown/unverified.

**B4. Independent V&V/QA.** Strengthen the existing role/preset (`src/utils/hub.ts`, V&V preset and planning) with *preflight* acceptance-observability review, then evidence interpretation after a build. The V&V worker shall not edit the artifact, approve its own findings, loosen requirements without owner-approved plan reconciliation, or claim a check passed without a receipt. Give it the original requirement, assembled verification mechanism, observed evidence, limitations, and artifact revision. Output a categorized verdict: `ARTIFACT_DEFECT`, `TEST_CONTRACT_DEFECT`, `ENVIRONMENT_LIMIT`, `UNVERIFIED`, `PASS`, each with source/evidence links. V&V agent advice never supersedes deterministic checks.

**Gate complete when:** Tesseract's valid owner-observed behaviors are not falsely failed by string-count or CSS transformation mismatches, and deliberately broken artifacts still fail.

### Gate C — Hub planner, repair lifecycle and final owner judgment

**C1. Native/hosted execution taxonomy.** When Plan builds an offline Canvas/HTML artifact, native `write_file`/`edit_file`, workspace manifests, and supported host verifications should not automatically imply Node/Shell/network execution. Reserve hosted execution requirements for concrete operations which actually need it. Execution OFF remains valid and does not silently grant Node. A plan may contain a *Verify* task; add a *Repair* task **only after a verified defect**. `Verify and repair` is not an inevitable step or a cue to rewrite working code. Changing plan requirements must still trigger the existing Save & Reconcile process with explicit approval.

**C2. Root-linked bounded repairs.** Repair attempt N of the original task keeps stable root task identity and a short readable title, never recursively prepending `Verifier repair:` to the previous helper. Preserve bounded retries, leases, checkpoint provenance, owner-stoppage rules, artifact revisions, deduplication and any no-double-pay guard. Mark verification failures as `checking`/`self-repairing` while automated corrective work remains active. Do not raise topbar attention or owner-blocked state simply because a child assertion failed while an authorized repair is running.

**C3. Owner review with truthful exception.** Expose an explicit, informed `Accept with verification exceptions` pathway *only after automatic work has stopped* and only for the set of eligible, owner-reviewable artifact conditions. Show which mandatory acceptance criteria were not met, which checks were invalid, the exact candidate revision/hash, recorded owner manual behaviors and an optional rationale. Preserve unchanged raw automated evidence and mark resulting completion as **qualified owner acceptance**, not deterministic PASS. For genuine security/authority/containment failures or missing non-waivable gates, retain refusal; any owner waiver must not authorize an otherwise forbidden side effect. Prevent a successful artifact being permanently stranded by a repair helper's blocked status where this exception is permitted. Audit task, artifact, job and Global Ledger independently (produced, verified, owner accepted, exception basis).

**C4. Owner-action semantics.** `Needs attention` and bouncing topbar chip mean **the job has stopped/paused and must wait for owner intervention**, not “a check failed during live repair.” `Blocked` similarly describes an actionable halt, with exact cause, how to resume/accept/close, and no active worker lease. `Review` describes owner decision-ready output; `Self-repairing` describes active machine action. Guard against “blocked while still running,” orphaned active helper after terminal job, duplicate attention popovers, and silent phantom resumes. Timelines must reflect durable state.

**Gate complete when:** a genuine offline artifact can progress all the way through Review → owner-accepted Complete with honest evidence, while actual invalid artifacts and authority failures still stop appropriately.

### Gate D — Hub and Roundtable interaction closure (no broker changes)

Restore the native Roundtable composer layout, preserving composer focus, autogrow, keyboard submit, accessibility, chat context/scroll clearance and disabled/busy states; remove *only* redundant lower-composer spend posture/target/meter blocks. Keep full controls in right rail and explicit spending alerts in the transcript or contextual notice area. Scope `spendNotice`/ledger projection to `(roundtableId, chatId, budgetScope)` and reset when the selection changes; old archived receipts do not get rewritten. Name-creation ✓/× controls must have accessible labels, desktop Enter/Escape and working touch targets.

On Hub Draft, contextualize recommendations without silently applying changes. Cap Add Role width and menu overflow. Restore Output, Parallel workers, Review policy and Job ceiling as visible normal Run Setup; leave provider `Execution` a separate nested control, not a hidden parent. Verify fresh Draft Advisory vs legacy inherited Hard Stop by constructing **new**, **saved legacy**, and **approved legacy** fixtures; do not infer from the `Untitled job` screenshot alone.

Rework the entire central Hub stage sizing *as an invariant*: from viewport to header/tab rail/stage/footer, use one measured scroll owner, with `min-height:0` on flex/grid ancestors as necessary, no unexpected `position:fixed` containing-block effects, and no horizontal overflow at tested desktop widths. Test Draft, Team, Plan, Approve, Run, Review, Complete. Make Expand visibly occupy a substantially greater usable central area with Collapse reliably restoring prior size; constrain nested iframe overscroll and preserve pointer wheel/trackpad/touch continuity without swallowing all outer scroll. Wire existing artifact ZIP export in Hub (`showPackageExport` should no longer blanket-disable it); verify revision-pinned filename/bytes and failed-export feedback.

**Gate complete when:** viewport/scroll and composer screenshots pass owner-approved layouts, and all interactive controls work by mouse, keyboard and touch where applicable.

### Gate E — Radial Send To corrective (still Test Lab)

Keep the existing registered five-provider/22-destination inventory and its availability truth. Fix drop/picker selection to set the image and **open the radial or accessible list immediately**; a separate Send To affordance may remain as a re-open/reset action but is no longer necessary. The `RadialState` reducer already supports provider → route → slot. Fix rendering/hover geometry/stacking/focus such that each eligible route requiring a slot opens a visible and selectable third level (e.g., source photo 2 and video frame endpoints); no hidden offscreen flyouts. Do not conflate provider's model offerings with the routes' source slots, or duplicate xAI's entire destination set at multiple levels. Compact icon-led marks, context-sensitive route names, tooltips accessible on hover **and focus**, touch-friendly fallback; remove repeated text/status under every child without losing disabled reasons or accessibility.

Prove explicit pointer-hover, click, focus, keyboard, Escape/back, reduced-motion and screen-reader/list equivalence. A choosing action produces a **rehearsal receipt**, not a provider inference request, persisted Gallery modification, or automatic Generate send. Re-test slot IDs and source ordering in the current Gallery route handlers before any experimental promotion. No graduation to Gallery without separate owner approval.

### Gate F — Finish **Learn & Integrate** as a genuine guided prompt handoff

**Current reproduced behavior:** `NewModelsIndicator` creates/reuses a Qualification Packet; `App.tsx` routes Hub via `setHubSeed` but all other surfaces via an invisible clipboard write + navigation. On Interact, destination memory may reopen an unrelated prior Qwen chat. Therefore surface navigation ≠ guided research. Correct the handoff rather than making the user manually recover text from clipboard.

**Required user experience:** Owner selects `Learn & Integrate`, then Interact/Project/Roundtable/Hub. The selected destination opens with a **visible editable draft** or focused qualification task containing the packet brief. Never auto-send or charge. Preserve current chat until the user confirms how to use the draft; do not silently replace draft text, create a duplicate packet, move unrelated projects, or select an unqualified target model for inference. If a destination cannot accept the draft, show a proper explicit error with a copy/retry action—not a silent clipboard fallback. Hub continues to open the seeded `Model Integration` preset with a reviewable crew and packet identity. The purpose is to research the **target** Claude Haiku, not to route inference *to* that unqualified model.

**Reusable prefilled editable prompt template** (render from canonical packet fields; placeholders below are *not* invented provider facts):

> **Model qualification request — research only.** Target provider: `{{packet.provider}}`; exact discovered model ID: `{{packet.model}}`; packet ID: `{{packet.id}}`; first observed: `{{discovery.firstSeenAt}}`; source/account: `{{discovery.accountOrUnknown}}`. **Do not infer facts from a model family name or treat this model as integrated.** Current canonical facts and sources: `{{packet.verifiedFactsAndSources}}`. Unresolved fields: `{{packet.unknowns}}`. Research the provider's official documentation for each Unknown; quote or cite direct source URLs, documentation dates, request/response formats, alias/retirement behavior, context/output/thinking/tool capability constraints, published pricing and cache/service charges. Mark unverified fields Unknown with the reason. Deliver an evidence table, exact-ID integration checklist and draft qualification packet. For Hub: prepare `exact-contract.json` where the existing canonical schema applies (or a provider-appropriate mapping with explicit gaps), plus `integration-notes.md`; have independent V&V review claims and preserve unresolved fields. **No production registry writes, no paid canary, no outbound tool usage or provider selection without separate owner authorization.**

For the smoke, target `anthropic / claude-haiku-5-5` exactly as discovered (no guessed published properties). The target can be researched by an already eligible model from the owner’s destination. Packet facts, Unknowns and exact-id provenance remain visible and recoverable on reload/back navigation. Clipboard copying can be offered *explicitly*, not substituted invisibly for a draft. Preserve discovery lifecycle states and per-surface route history; do not mark `integrated` or `qualified` because a draft was opened.

**Gate complete when:** a zero-spend click through every supported destination produces an immediately visible, editable, exactly targeted draft; Hub opens the correct preset with the same packet; no bogus model capabilities/prices appear.

### Gate G — Full Send audit and documentation (decision only)

Document the current interaction of `Hard Stop`, `Advisory`, Full Send unknown-charge authorization and separate explicit unlimited-known-spend override, including their precedence with role wallets, execution envelopes, filesystem/network/credentials and legacy approved jobs. Propose whether a 3-way `Hard Stop → Advisory → Full Send` *financial posture* view can accurately preserve those semantics. Report contradictions and an owner-choice matrix. **Do not implement the 3-way control this release without separate approval.** No new financial broker, no “advisory implies unknown tools,” no quiet migration.

---

## 4. Permanent regressions and evidence requirements

Preserve original suite taxonomy and all existing IDs; extend the appropriate permanent suites rather than adding unmaintained version-specific piles. At minimum, create the following **baseline-failing / candidate-passing** tests with fixtures and command receipts:

| Evidence ID | Regression / negative control | Required observable verdict |
| --- | --- | --- |
| VV-T1 | `count expected:"1"` vs observed `1`, plus genuine `expected:2` vs observed `1` | First rejected as invalid **before approval** or correctly typed by authoritative transformer; second FAIL, never false PASS. |
| VV-T2 | Tesseract local stylesheet assembled/inline preview; separately a genuinely missing stylesheet | Working style is not falsely rejected, broken file fails. |
| VV-T3 | Canvas movement/Play-Pause label-only test | Cannot be stamped behavior PASS absent executed behavioral evidence. |
| HU-T1 | Offline HTML build, native authoring, verification task, Execution OFF | No mandatory hosted-shell task; native tests run truthfully. |
| HU-T2 | Repair helper active while a check fails | Status Self-repairing/Running; **no attention** until a real owner-needed pause. |
| HU-T3 | Bounded two-attempt repair, task naming and artifact revisions | Root identity stable; no recursive names, no third retry, correct receipts. |
| HU-T4 | Renderable artifact with failed-but-eligible check after repairs, and actual unsafe/mandatory failure | Narrow owner exception succeeds with original failed evidence retained; forbidden case remains blocked. |
| HU-T5 | Full lifecycle task/verification/owner decision ledger | Separate model outcome, automated verification and owner acceptance receipts; no inflated success stats. |
| HU-T6 | Hub new Draft, pre-v6.8.2.2 saved Draft, approved legacy job | Advisory default only new; inherited hard still hard; role ceilings not relaxed. |
| HU-T7 | Preview expand/collapse, pinned package download, viewport/scroll geometry | Real visible expansion, proper package/revision, no dead button/scroll trap. |
| RT-T1 | Switch from completed over-target Advisory chat to new Hard Stop room | No stale warning or displayed spend; true previous ledger remains intact. |
| RT-T2 | Composition/new-room naming | Compact controls, accessible ✓/×, no duplicate spend cockpit or keyboard regression. |
| RD-T1 | Drop, choose xAI route, choose source photo 2, reselect, Escape/list fallback | Correct target slot in rehearsal receipt; no send/writes; third-level visible. |
| RD-T2 | Each provider route/availability inventory including xAI crowded menu and disabled routes | Five providers/22 routes; no duplicates, clear reasons/focus/compact display. |
| NM-T1 | Discover unqualified `claude-haiku-5-5` and route each supported surface | Canonical packet reused; visible editable draft with exact identity; no auto-send or unrelated conversation overwrite. |
| NM-T2 | Missing clipboard API, reload/back, already-routed packet, unsupported destination | No silent data loss, duplicates, assumed qualification, or unapproved charges. |
| FS-T1 | Legacy Full Send, Advisory, explicit Hard Stop, unknown tool, role wallet and execution OFF | No changed effective authority merely by changing UI. |

**Negative proof is mandatory:** invalid verification assertions, actually broken artifacts, unauthorized hosted tools, stale data across table boundaries, navigation failure and real owner-blocked states must still fail correctly. Pass badges without actual mechanism evidence are not qualification.

**Run commands (from shipped `package.json`):** `npm ci`, `npm test` (current 16 permanent suites through `scripts/run-suites.mjs --release current`), `npm run build` and the project’s current typecheck script/`npx tsc --noEmit` if available. Capture exact commands, exit codes, source fingerprint and unabridged logs. Historical passing runs may be retained as supporting context, but any modified production/shared module must have the relevant targeted permanent suites rerun, and the complete final source needs a single recorded 16-suite grid plus build.

---

## 5. Owner acceptance & release rules

**Zero-dollar visual / interaction owner checks:** Roundtable initial/switching composer/alerts, creating a room; Hub Draft/Team/Plan/Approve/Run/Review/Complete heights and affordances (including no duplicate invisible popovers); artifact stage expansion, pointer/trackpad scrolling and pinned download; Radial third-level slot selection and readable xAI fan/list; Learn & Integrate modal → each surface showing an editable Claude Haiku 5.5 research draft without sending.

**Already earned — don't repeat for optics:** v6.8.2.2 live Roundtable Kimi/Claude/GLM Advisory run, independent GLM Hard Stop refusal with Kimi/Claude continuing, native offline Tesseract authoring, preview and auto-repair initiation. The original Tesseract's **full successful acceptance** was *not* earned.

**Focused live user acceptance still owed:** (1) confirm a real native HTML/Canvas artifact can be owner-accepted to Complete with trustworthy automated and owner outcome records; prefer reusing frozen Tesseract fixtures/tests for most checks, and authorize only one new bounded live Hub run if necessary; (2) new-model widget-to-Hub Model Integration seed using Haiku 5.5 with independent V&V, source citations, and qualification deliverables, *without falsely promoting a model into the live provider roster*. The source ZIP may be qualified without a paid Haiku inference call. (3) Radial visual/touch/slot owner smoke in Test Lab. Any deeper real Hosted Shell 7,527-file compatibility demonstration remains a **separate pending owner/provider acceptance requirement**; no fake pass or automatic promotion from this corrective.

**Ship blockers:** false verification pass/fail on approved host scripts, owner success laundering evidence, safety/authority regression, Roundtable reintroducing shared-budget cascade, broken native file writes, missing third-level radial slot, lost/invisible model qualification packet after button use, preview artifact control regression, material UI/viewport issues still owner-rejected, or a failed permanent suite/build.

**Retain open/explicit:** source-inspected code cannot prove Chrome/Safari scroll-wheel feel; perform owner smoke. Verify which model API constraints are genuinely documented before qualifying any new provider. Don't infer underlying original unbounded Kimi request from seat totals. Kimi's simulated speaker labels remain recorded and deferred. Full Send 3-way proposal remains an owner decision.

---

## 6. Deliverables and handoff

Deliver **one** `LocAI-studio_v6.8.2.3-final.zip` of full working source (exclude `node_modules` and credentials), **one** matching Git history `.bundle`, release notes and updated qualification/docs embedded in the source, plus a concise builder report listing each **RT/HU/VV/RD/NM/FS** issue ID and `implemented | proven | owner-pending | deferred | blocked`. Include baseline-failing logs, targeted final logs, full grid/build logs, exact source fingerprint, external-provider smoke status, and evidence boundaries. Diff against 6.8.2.2. Never drop old claim IDs or overwrite owner historical receipts.

**Acceptance/promotion is not automatic:** owner reviews artifact, source/test evidence, visual work and remaining live smokes. **v6.8.3 stays unchanged in intent**: Laya vs Luna local decision audition on existing Global Ledger, voice via Apple STT/TTS and realtime xAI with real barge-in, and Universal Composer folded into the TAI Companion Test Lab experiment. v6.9 is TAI taking the current LocAI welcome/front door—not yet a Tauri/Electron commitment.

**Builder instruction:** Execute in dependency order, preserve passed features, use surgical changes. Do not delegate the root-cause audit back to the owner: the source mechanisms and acceptance contracts are enumerated here. When an item is genuinely only owner-observed or intermittent, instrument and report it honestly rather than guessing or papering over the UI. Produce the release only when proofs exist; otherwise ship a clearly named **candidate/checkpoint**, not a falsely qualified FINAL.
