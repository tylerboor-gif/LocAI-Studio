# LocAI v6.8.3.1 — Final-Source Audit Addendum & Builder Corrections

**Prepared:** 2026-10-10  
**Companion to:** `LocAI_v6.8.3.1_STABILIZATION_LIFECYCLE_AND_UI_CLOSURE_BUILD_PLAN_2026-10-10.md`  
**Purpose:** Supply the **source-level homework** the owner requires **before** giving this build to an implementer. **Supplement, do not replace** the existing approved scope, gates, guardrails, and issue register.  
**Audit status:** Static inspection of the owner's uploaded final source; not a live Mac reproduction or a passing regression run. Source-level faults are distinguished from credible pathways and unresolved owner-live assertions.

## 0. Authoritative baseline and precedence

- **Owner-supplied source:** `LocAI-studio_v6.8.3-final.zip`.
- **SHA-256 (ZIP bytes):** `f81dec31d5f8f25fdcafea3272f62296e1983e95a17b0636c13405b832c50ea5`.
- **Source root within ZIP:** `LocAI-studio_v6.8.3/`. `package.json` declares `6.8.3`.
- **Status as delivered:** `BUILD_STATE.md` describes `CANDIDATE / BLOCKED — OWNER PENDING`; this audit does **not** promote it to RELEASE.
- **Inherited issue authorities:** `docs/V6_8_2_3_ISSUE_STATUS.md`, `docs/V6_8_3_ISSUE_STATUS.md`, `docs/qualification/v6.8.3/final-report.md`, then the original v6.8.3.1 scope plan and owner smokes. Maintain all IDs and their evidence state. Never silently replace prior accepted behavior with a newly inferred design.
- **Qualification truth:** The v6.8.3 final report records focused later passes but its full 17-suite final grid had three release-metadata failures before focused corrections/reruns. Do **not** state the entire full grid was green unless a clean rerun actually establishes it.

**Authority change to original plan §0.1 and §1:** The original plan said final-source inspection had not yet happened and assigned broad source investigation to Claude. **That limitation is superseded by this addendum.** Claude should start with these concrete verified seams, review the cited code to confirm the exact checkout, and validate the remaining uncertain causal links. Claude should **not spend a usage window repeating an open-ended root-cause expedition** or rewrite the scope. The narrow source-verification/fault-reproduction work listed here is still required for unproven causes. Existing passing tests and immutable artifacts remain authoritative.

## 1. High-confidence, source-confirmed corrections

### INFRA-01 — Speech stream writes can kill the shared launcher (`P0`)

**Owner observation:** After successful Apple native voice, Terminal displayed unhandled Node `EPIPE`/`write` and the local-services process disappeared; Vite then logged `ECONNREFUSED 127.0.0.1:8890` on `/tai/speech/status`, `/tai/xai/client-secret`, `/bench/runs`, and `/repo/status`. `npm run dev` restored Apple voice. That proves a local backend outage, **not** the exact pipe that broke.

**Source route:** `scripts/dev-local.mjs:343-345,1154-1165` owns local-service startup and Vite proxy; `scripts/locai-local-services.mjs:156-186` mounts the TAI handler. In `scripts/locai-tai-services.mjs`:

- `:99-110` starts speech helper as child with piped stdin/stdout/stderr; `:104-109` observes `exit` but does not make all process stream failures harmless.
- `:114-122` calls `helper.stdin.write(...)` on command, without writable/destroyed-state gating or an `'error'` listener.
- `:125-132,182` writes `shutdown` (the local `try/catch` does **not** handle subsequently emitted asynchronous stream `'error'` events).
- `:75-79` sends NDJSON via `subscriber.write(...)`; `:167-173` replaces subscribers and writes backlog without a stream `'error'` owner or comprehensive disconnect cleanup.

**Confirmed vulnerability:** These unhandled write paths can raise an asynchronous `EPIPE` if their peer closes. **Specific crashing write: UNPROVEN**. The observed stack is consistent with a broken process/socket pipe, so prioritize reproducing the helper-stdin path, then test subscriber disconnect.

**Prescribed fix:** Establish one explicit lifecycle owner for each helper process, stdin, and subscriber; attach stream and child `'error'`, `exit`/`close` handlers at creation; gate writes on actual writable state; handle asynchronous write callback errors and orderly closed-peer races; clean disconnected subscribers and stop/launch state coherently. Do not swallow unexpected errors, leak them to provider messages, globally crash the launcher, restart a paid session, or resurrect the microphone after navigation. Emit typed, redacted failure receipts distinguishing helper loss from launcher loss. Protect unrelated local-service routes and preserve loopback Host/Origin/`X-LocAI-Client` checks.

**Tests:** Fixture child terminates just before `command` and just before `shutdown`; socket subscriber disconnects during buffered replay and live NDJSON output; event stream reconnect; rapid start/interrupt/stop/restart; verify launcher stays alive, both TAI status and unrelated `/repo/status`/bench endpoints remain accessible, no leaked child, no unexpected mic; assert fault is surfaced. One owner-Mac repetition required. Zero paid network during deterministic tests.

### TAI-03/04/05 — Adapter readiness and Grok 502 are downstream until disproved (`P1`)

`src/utils/tai/appleSpeechAdapter.ts:141-146` emits the literal “The LocAI launcher is not running” on failed status; `src/pages/TestLab.tsx:80-115` probes readiness and enumerates voices from local routes; `src/utils/tai/xaiRealtimeAdapter.ts` requests `/launcher/tai/xai/client-secret`; `scripts/locai-tai-services.mjs:135-155` makes the xAI credential request if local backend is alive. **Source does not prove the real xAI mint logic failed:** a dead shared launcher is already an evidence-backed explanation of the observed proxy 502.

**Prescribed fix:** Surface `checking / ready / local-launcher-unavailable / helper-unavailable / broker-rejected` distinctly; invalidate optimistic availability across navigations and mode changes correctly, with explicit retry; never mask a server/proxy outage as provider unsupported. Test cold launch, failure/recovery, selected-mode transitions, navigational teardown and independent availability for Apple vs paid Grok. Broker fixture covers success, missing key, upstream denial, malformed secret, network error, stopped launcher, redacted logs. **Owner-live paid Grok connection remains pending**, subject to consent and authorized cap; no silent billed reconnect.

### DL-03a — Laya “compact” evidence may still exceed the hard limit (`P1`)

`src/utils/governor/projection.ts:46-100` makes compact exclusions aggregated and filters unknown observations, but `:54-65` **still sends the complete eligible-model list**, including ID, label, surfaces, capabilities, prices. `src/utils/governor/laya.ts:21-25,51-67` applies a ~1,024-token Laya window and question-option limits of **2–20**, refusing overlarge state or invalid choice counts. `:150-155` issues a generic **“Try compact scope”** recommendation even when the input was already compact. The owner-exported audition reported roughly **3,277** estimated tokens and 22/39 eligible model options; this is consistent with the actual projection code.

**Prescribed fix:** Introduce a **deterministic candidate-aware readiness/packing analysis** on the exact frozen decision packet, before owner admission. Provide transparent, auditable bounded evidence representations only if they preserve the question's decision-critical facts and canonical eligibility truth. Any model shortlist must include full-set provenance, omission reasons and an explicit statement when the full decision is **unsupported**, not pretend the chosen subset is the full eligible set. Single-option/too-many-option questions become genuinely unsupported or are handled by existing deterministic authority if already contractually permitted; never invent answers, hide options, silently truncate, weaken policy or quietly change the published eight-question rubric. Return accurate operator guidance when compact is **already** selected. Preserve canonical snapshots and receipts.

**Tests:** Exact snapshot including 1, 2, 20, 21, 22 and 39 choices; short and >1,024-token packets; standard and compact; unknown prices, capabilities and authority restrictions; snapshots/shortlist provenance unchanged; no Laya request when incompatible; valid small genuine decision reaches the worker. Preview and dispatch must evaluate the **same** frozen projection.

### DL-03b — The two “interrupted” cases were never necessarily attempted (`P1`, **corrects previous hypothesis**)

**Source-proven labeling bug:** `src/utils/governor/audition.ts:44-74` initially assigns **every** preview case `status: "interrupted"` with no answers. `runAudition:105-145` processes cases sequentially and **breaks** on the first blocked response. The unattempted later cases retain that initialized status; `:146-153` then marks the overall run partial. Thus the owner's two `interrupted` rows are **not proof that either execution began**, and the prior idea of a five-minute timeout was speculation. This is a more direct explanation.

**Prescribed fix:** Represent not-started, blocked-before-dispatch, skipped-after-upstream-block, actively-interrupted and completed as distinct facts in the run ledger and owner-facing UI; avoid declaring interrupted execution when there was none. Backward-compatible migration/display for persisted legacy `interrupted` values must retain the underlying raw record and expose uncertainty rather than retroactively assert execution. Extend evidence receipts with **dispatchStartedAt / dispatchAttempted** or equivalent immutable events without altering historical records.

**Tests:** Case 1 blocked, case 2/3 not attempted; abort before first, mid-case abort, policy change, transport failure and actual completed run; no manufactured partial completion; no false “0/21 answered” success attribution.

### DL-01/DL-02 — Candidate attribution and preview honesty (`P1`)

`src/pages/DecisionLab.tsx:94-170` tracks selected `candidateId` separately from `lab.runs.at(-1)` and uses the latter for **Latest audition**, resulting in Laya selection beside Luna's historical 100%. The data isn't necessarily corrupted; the visual attribution is ambiguous. The preview `:613-665` counts supported questions via raw `kind !== "unsupported"`, not final candidate-aware compatibility, and displays a cloud-style “admission ceiling / output cannot be capped” note for the zero-provider-cost local worker.

**Prescribed fix:** Label *every* score and latest run with immutable actual candidate identity/model/adapter and distinguish **latest overall** from **latest selected candidate**; clearly report Laya's blocked/no-answer outcome with no invented grade. Derive supported-question count from the frozen candidate plan, not raw question labels, and make spend and output limitations candidate-specific (local computation still has resource limits, but isn't a cloud paid-request forecast).

**Tests:** Luna→Laya→Luna selection, historical result persistence/reload, local zero-charge, cloud admission warnings, blocked/partial and completed results, unsupported choice count; candidate-specific compare.

### HU — Standalone Hub artifact buttons look dead because the inspector cannot mount (`P1`, **proven root cause**)

`src/components/HubWorkspace.tsx:1147-1158` wires **Inspect Files / Verification / Lineage** to `setInspector({artifactId,tab})`; however `:1224-1227` mounts `<ArtifactInspector>` only if **`inspector && project`**. The owner used a standalone Tesseract job (no Project), so click state changes but nothing appears. `src/components/HubMissionControlUI.tsx:132-163` already accepts `project?` and looks up `jobArtifactRecords(job)` when absent, but `:158-160` renders the **Files** tab only when `project` is present, otherwise falls through to the lineage panel. `ArtifactFilesPanel:166+` assumes a Project.

**Prescribed fix:** Render the inspector for standalone and Project jobs; implement a proper standalone Files panel reading **authorized, retained job artifact/workspace manifest and revision records**, not fictitious Project state. Preserve Project file behavior, immutable revision source, verification receipts and download permissions. Give meaningful empty states when files cannot be inspected, never a dead control or mislabeled lineage.

**Tests:** Mounted standalone Tesseract fixture clicks each action and inspects correct content, focus/close/escape; Project case parity; missing and stale artifact IDs; no workspace-source expansion; package revisions remain stable. This issue is ready for a surgical source fix, not another discovery sprint.

### HU — Task popovers anchored to board bottom, not selected task (`P1/P2`, **proven placement reason**)

`src/components/HubWorkspace.tsx:2602-2704` renders the task inspector inside Board; `src/styles/16-hub.css:150-153` uses `position:absolute; right:0; bottom:0; max-height:min(90%,820px)`. Hence opening a task near the top can place its inspector near the lower board, outside current scroll. Correct by measuring selected-task position or using a stable viewport-contained portal/drawer with focus restoration, clipping and keyboard support. Reuse existing inspector semantics; don't rely on scrolling to reveal a clicked panel.

**Tests:** Click top/middle/bottom DAG task in long/short layouts, keyboard/zoom/narrow viewport, scroll owners, inspector opens visibly without body-jump and no lost selected-task context.

### GEM-01 — Gemini Search evidence is rendered outside assistant bubbles on several surfaces (`P1/P2`, **shared concern, not Roundtable-only**)

- Shared representation: `src/components/ConversationEvidence.tsx:15-19` renders orphan/unmatched tool events with `ToolDisclosure`; `src/components/TurnBody.tsx:41-47` and `src/components/WorkLogPanel.tsx:127-151` use work-log/evidence IDs for genuinely interleaved tool activity; `src/utils/senders.ts:104-181,971-973` normalizes Gemini tool events for supported send paths.
- **Interact:** `src/pages/Chat.tsx:2001` places `InterleavedTurn` inside assistant content, but `:2039` places `ConversationEvidence` separately outside the assistant message bubble.
- **Projects:** `src/components/ProjectWorkspace.tsx:1250` and `:1275` have the same split.
- **Roundtable:** `src/components/RoundtableWorkspace.tsx:1202` and `:1206` do likewise.
- **Compare has a distinct omission:** `src/pages/Compare.tsx:260,353,1055+` renders reply text with `InterleavedTurn` but its answer/round data do not carry a structured evidence/tool-event record through the Gemini Compare reply path. Rendering a shared component alone **will not fix Compare**; the send result, persistence and replay need normalized events with correct per-provider attribution.

**Prescribed fix:** Implement one canonical assistant-turn presentation/normalized event contract: Gemini Search activity belongs **inside that assistant's response bubble**, in chronological order when provenance permits; unmatched/orphan disclosures belong to the same turn and must never float as sibling UI detached from its message. Keep provider-generated search/query and any citations separate from fabricated claimed research; never duplicate tool events, display another provider's search as Gemini's, move tool evidence to a different turn, or change cost receipts. Wire Compare's Gemini send/storage/replay to this representation. Reuse for all actual Gemini-hosting surfaces (Interact, Projects, Compare, Roundtable and any others found by an ownership scan); do not claim all surfaces host tools if their transport is text-only. Existing `tests/surface-parity/gemini-search-widget.tsx` is insufficient as cross-host placement proof.

**Tests:** Mounted fixtures in each applicable host: grounded with sources, search without returned sources, streamed/final replay, multiple consecutive assistant messages, Gemini alongside non-Gemini in Roundtable/Compare, reload and saved history, receipts anchored to own turn, accessibility/focus. One owner visual replay check after deterministic tests.

### NM — Research packet is inserted but a separate oversized qualification panel is always mounted (`P2`)

`src/App.tsx:1870-1878,1977-1997` correctly prepares a model-qualification packet in the destination prompt/composer (including Hub integration preset); `:3898` still independently mounts the large `QualificationDraftPanel` (`src/components/QualificationDraftPanel.tsx:15-27`). That's the observed duplicated/ugly draft placeholder. Remove the redundant block **only when insertion succeeds** and retain a compact, contextual, lossless research status / canonical facts / Send-to-Hub action. On insertion failure preserve a recoverable manual fallback. Research in Interact/Projects/Roundtable can prepare Hub Model Integration draft; no automatic send, execution, provider qualification or missing-source fabrication.

**Tests:** Each destination insertion, Hub handoff, exact model ID, evidence URLs and unknown fields, retry/de-duplication, a failed insertion fallback, prior draft retained, history/owner navigation; no paid request.

## 2. Source-confirmed architectural seams but visual/live acceptance still required

### HU viewport, artifact scroll, Add Role native select (owner finding, root not fully proven)

`src/styles/16-hub.css:44` gives `.hub-main` flex and `overflow:hidden`; `src/styles/55-v6823-stabilization.css:3-9` overrides hub main to `overflow-y:auto` and selectively absolutely expands artifact stage while iframe and stage can also scroll. Multiple scroll owners explain plausible sticky nested behavior; **exact height and interrupted wheel-scroll root needs mounted browser reproduction**. Contrast working Decision Lab workspace `[data-workspace-scroll]` with Hub's app-shell flex/height chain and measure actual `clientHeight`, scroll container owner and parent min-height. Restore one intentional scroll owner per stage, test expanded/collapsed artifact, body/focus restoration, and stage download. `55-v6823-stabilization.css` already bounds `.nj-add-row select` (`min(100%,240px)`); the native popup itself can still be OS-controlled. Distinguish select element width from OS dropdown flyout before reworking.

### Hub verification, repair and owner acceptance (preserve existing logic; correct evidenced gaps)

`src/components/HubWorkspace.tsx:1170-1179,1228` and `src/components/HubMissionControlUI.tsx:197-223` already implement an owner exception flow and readiness distinctions. Current source includes `tests/artifact-contracts/verification-truth.ts` plus recovery tests; this is not an empty subsystem. A Tesseract owner-successful animation with failed deterministic manifest/styling checks is **not automatically verified** and must not be forcibly marked passed. Preserve truth: allow owner-approved acceptance **with disclosed exceptions only under existing authority**; a failed mandatory verifier retains failure status; repair rounds bounded and attributable; avoid over-triggering global Needs Attention when autonomous work continues. First replay and inspect actual state-transition predicates; only change the implicated code and assertions. **Do not rewrite policy authority to make a blocked job look successful.**

### TAI stage and Apple voice picker (owner design direction; measured geometry pending)

`src/pages/TestLab.tsx:289-305`, `src/components/tai/TaiCompanion.tsx`, `src/components/tai/TaiConversation.tsx:90-145`, `src/styles/51-v681-tai.css:11-36`, and `src/styles/56-v683.css` own boxed central stage, wide select controls, and paid-consent layout. Move contextual explanation to left/adjacent pane, keep unboxed TAI central, position composer below, place settings/tools/readout peripherally, avoid clipped orb at normal/smaller size. Preserve the one-session/one-mic/controller authority and visible stop/paid consent. Voice options currently load lazily (`src/pages/TestLab.tsx:110-115`); verify Swift helper enumeration capability before promising additional installed voices. Apple fixture replay is not live Grok qualification; paid Grok needs separate owner authorization.

### RT and spending posture (respect accepted authority)

Roundtable responsive/composer/financial presentation cleanups and Hub spending copy/Full Send follow the inherited register and owner's acceptance limits. Do not change hard-stop, Advisory, or approved Full Send ceilings/meaning as a cosmetic maneuver; investigate the authority semantics if the UI adopts a three-choice control. Generic search layout must use **GEM-01 shared host strategy**, not a Roundtable-only CSS fix. Kimi model identity anecdotes are not sufficient evidence for rewriting provider attribution.

## 3. Issue → implementation → test matrix (builder starting queue)

| Rank | Owner symptom | Source locus / root confidence | Implementation | Concrete regression / residual owner gate |
|---|---|---|---|---|
| P0 | Launcher EPIPE and backend death | `scripts/locai-tai-services.mjs:75-79,114-132,167-173` **unhandled writes proven; crashing write unproven** | stream/process lifecycle safety; redacted health receipts | dead child and closed NDJSON socket fault injection, other route healthy; Mac restart/live check |
| P1 | Apple unavailable / Grok 502 | `TestLab.tsx:80-115`, adapters, launcher **dependent symptoms** | truthful availability/retry; broker fixture | dead launcher vs dead helper vs xAI errors; paid Grok owner-live pending |
| P1 | Laya packet 3,277 > 1,024 | `projection.ts:46-100`, `laya.ts:21-67` **confirmed** | candidate input plan & evidence truth | 1/2/20/21/22/39 choices, overflow and no silent omissions; live useful decision pending |
| P1 | Two “interrupted” cases | `audition.ts:44-74,105-150` **confirmed status initialization** | distinguish not-attempted from interrupted | case 1 blocked, later zero dispatch, actual abort replay |
| P1 | Luna 100% beside Laya | `DecisionLab.tsx:94-170` **confirmed attribution** | selected vs latest overall labels | Laya/Luna switching and reload; no false grade |
| P1 | Unsupported preview counted as supported | `DecisionLab.tsx:613-665` **confirmed counting mismatch** | compute from exact candidate plan | local blocked case truth / forecast |
| P1 | Hub Inspect/Verification/Lineage dead | `HubWorkspace.tsx:1155-58,1224-27`, `HubMissionControlUI.tsx:132-166` **confirmed standalone condition** | mount inspector and job-only files view | standalone + Project mounted click/contents/escape |
| P1 | DAG inspector appears below | `16-hub.css:150-153` **confirmed bottom anchor** | task/viewport-aware panel | long DAG and narrow screen geometry |
| P1 | Gemini Search outside response | `Chat.tsx:2001,2039`, `ProjectWorkspace.tsx:1250,1275`, `RoundtableWorkspace.tsx:1202,1206` **confirmed DOM placement** | shared inside-turn evidence | each Gemini-hosting surface replay; no unlinked float |
| P1/P2 | Compare Gemini tools absent | `Compare.tsx:260,353,1055+` **confirmed data omission** | normalize + retain compare tool events | independent provider/turn attribution and reload |
| P2 | Duplicate model research panel | `App.tsx:1977-1997,3898` **confirmed duplicated UI** | contextual inline receipt/fallback only | all destinations, Send-to-Hub, failure |
| P2 | Hub height/scroll/flyouts | `16-hub.css:44`, `55-v6823-stabilization.css:3-9` **likely mixed scroll; browser pending** | fix measured scroll owner/height chain | maximized/narrow, artifact expand/collapse, native flyout |
| P2 | TAI central stage clipped, wide selectors | `TestLab.tsx:289-305`, TAI components/styles **owner visual** | contained stage composition only | responsive voice/typing + owner visual; preserve stop |
| P2 | Roundtable polish / cost signals | inherited `V6_8_2_3_ISSUE_STATUS.md` **previously accepted with deferrals** | surgical remaining fixes | parity and status receipts, no hard-stop regression |

## 4. Gates and qualification changes to the approved plan

1. **P0 is already source-informed by this document.** Builder records source reconciliation, test baseline and only *unproven causal reproduction* (e.g. exact EPIPE stream and Mac UI geometry), rather than rediscovering known file/function mappings. Document any line drift.
2. **Gate A — launcher and Governor:** Start with stream protection, degraded availability and Laya admission/status semantics. Prove actual dispatched vs skipped metadata. Keep typed decision evidence/provenance intact. Check both death of helper and death of subscriber.
3. **Gate B — Hub/research functionality:** Surgical standalone inspector root fix and job-file source handling; DAG task placement; replay Hub acceptance and bounded repair semantics. Remove duplicate qualification UI without losing prompt or return path.
4. **Gate C — surface-wide presentation:** Implement GEM-01 across **Interact, Projects, Compare, Roundtable, and any additional actually supporting Gemini tool events**. Then measured Hub viewport/scroll, Roundtable density, TAI stage/controls. Owner visual gates remain pending until smoke.
5. **Gate D — release qualification:** Map new tests into existing suites rather than indiscriminately expanding global runtime. Targeted tests per gate, **one full final grid**, source hash, version/changelog, change receipts, build-state and ZIP. Do not claim owner-live Grok, new local Governor accuracy, or Mac Swift warnings cleared from Linux fixtures.
6. **Deliverables:** Preserve existing agreed checkpoint scheme—inline self-contained bundles after Gates A and C, final version-bumped source ZIP and bundle, root-cause/test ledger, docs and release notes. The final report must explicitly state any unclosed issue and the owner acceptance dependency. Leave original build plan and owner-approved scope intact.

## 5. Stop conditions / explicit non-goals

- No new Qwen, Apple Foundation Model, or other Governor candidate integration in 6.8.3.1.
- No shrinking the eight-question rubric or silently removing candidate options to make Laya score higher; no fake verified result or synthetic file-count provider success.
- No TAI production navigation, execution or spending authority; no v6.9 Welcome migration.
- No Radial Send To redesign or Gallery promotion. Its owner visual acceptance is retained.
- No paid xAI or other provider tests without explicit owner consent; no secret in browser logs/receipts; no auto billed reconnect.
- No source guessing about exact `EPIPE` triggering stream, frontend layout pixel root or provider broker beyond the proved evidence. Mark uncertainty and reproduce it narrowly.
- Keep already-passing v6.8.2.3/v6.8.3 regressions, accepted financial posture, artifact truth, model registry and owner ledger intact.

**Auditor's conclusion:** This addendum closes the *source-discovery* gap that made the previous build plan premature. It does **not** claim code fixes or final tests have already run. Claude's task is now to apply documented corrections, prove the few unconfirmed runtime links, run meaningful regressions, and honestly qualify the final package.
