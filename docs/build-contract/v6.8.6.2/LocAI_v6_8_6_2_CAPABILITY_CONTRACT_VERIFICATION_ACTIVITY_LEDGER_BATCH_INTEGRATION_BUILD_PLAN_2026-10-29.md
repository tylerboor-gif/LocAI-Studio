# LocAI v6.8.6.2 — Capability Contract, Verification, Activity Ledger & Batch Model Integration
## Frozen Product Scope & Implementation Plan for a Claude Code Session

**Planning date:** October 29, 2026
**Status:** PRODUCT SCOPE LOCKED (amended Oct 29 after owner review: post-reply verification, capability switches, calendar consolidation, early Track I).
- **Track I (batch model integration, Gate I only)** may start **now**, on its own branch from current `main`. See §12.0.
- **Everything else** starts on owner kickoff **after v6.8.6.1 is qualified and merged**.
**Builder (Phase 1):** Claude Opus, Claude Code **cloud session** (Linux container). Builds through Gate S, **STOPS for owner smoke verification**, finishes Gate H, then **STOPS** before any test grid.
**Qualifier (Phase 2):** lower-tier Claude (Haiku 5.5 or Sonnet 5.5), separate fresh Claude Code session. Runs tests and qualification, **records only, fixes nothing**.
**Target version:** 6.8.6.2 (exact convention used for 6.8.5.4 / 6.8.6.1)
**Repository:** `tylerboor-gif/LocAI-Studio`
**Owner OS:** macOS 26.5.2, M2 Pro Mac mini, 16 GB. macOS 27 is a later upgrade; nothing here depends on it.

### Record placeholders (the builder fills these in at Gate 0)

| Field | Value |
|---|---|
| Baseline commit (`main` after the v6.8.6.1 merge) | `{{BASELINE_SHA}}` |
| Baseline tree hash | `{{BASELINE_TREE}}` |
| v6.8.6.1 qualification report path / disposition | `{{V6861_QUAL_REPORT}}` / `{{V6861_DISPOSITION}}` |
| v6.8.6.1 Gate S smoke results path | `{{V6861_SMOKE}}` |
| v6.8.6 smoke: Apple Cloud reachable from Senses.app | `{{PCC_FROM_SENSES}}` |
| v6.8.6 claim matrix: shortcut recipes delivered? | `{{RECIPES_SHIPPED}}` |
| Parallel docs/test-dependency audit outputs on `main`, if any | `{{AUDIT_OUTPUTS}}` |

---

# 0. Read this first (both models)

1. **This build restructures before it adds.** TAI's abilities today are separate responder wrappers composed in `src/utils/tai/host.ts` (for example `withNavigation(withMicChoice(withShortcuts(withMemory(withCloudLanes(…)))))`), each well built but each with its own shape. v6.8.6.2 gives every TAI capability **one contract**, routes execution through **one governed dispatcher**, and adds **verification**, **verified-outcome memory** and an **Activity Ledger** on top. It must preserve every existing behavior.
2. **One canonical capability authority.** `docs/architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md` binds LocAI to "only one canonical capability registry, pricing/source-of-truth, ledger, spending/broker/consent and evidence history", and the v6.6.6.4 plan forbids another contradictory registry. TAI capabilities are **a new kind of entry resolved alongside** the existing authorities (`modelCapabilities.ts`, `toolCapabilities.ts`, `modelProfile.ts`, `resolveModelContract`, the native broker module manifests, `src/utils/tai/modelConfig.ts`), **not a second registry**. Model facts are never copied into TAI records; TAI records reference them.
3. **Source reality outranks this document.** Paths and line facts were checked against the v6.8.6 tree via project search on October 29, 2026. v6.8.6.1 changed TAI after that. Where the live code differs, follow it and record the difference in `PROGRESS.md`.
4. **VERIFY** marks Apple or OS behavior the planner could not run; put each in a small adapter.
5. **Cloud build environment.** Linux container; network limited to `download.swift.org` plus package managers. Install Swift at the **exact pinned version, URL and GPG check** in the v6.8.6 corrective procedure; record the version in every simulation result. Install npm dependencies by the documented method; **never `npm ci --ignore-scripts`**. Foundation-only Swift compiles and runs here with Linux simulations; Apple frameworks, `.app` bundles, Shortcuts and real senses are verified on the owner's Mac through the **temporary smoke panel (Gate S)**. Label results *Linux simulation*, *fixture* or *owner-Mac smoke*.
6. **Lessons carried from v6.8.6 and v6.8.6.1** (all binding):
   - **NOT RUN is a failure.** Every new simulation and every consumer uses `notRun` / `provesRan` from `tests/support/evidence.ts`; CLIs exit 1 on NOT RUN.
   - **Privacy checks** scan free-text fields for content that must not leave and check fixed-label fields against declared value sets, with negative controls.
   - **Portable Foundation code:** Apple-only Foundation APIs sit behind `#if canImport(AppKit)` with a portable fallback.
7. **Two tracks.**
   - **Track I** is Gate I alone: Hub and New Models code only, no TAI files. It may run before v6.8.6.1 merges (§12.0).
   - **Track M** (main) is Gates 0, A–H and S, and waits for the merge.
   - **Track I must not edit any file under `src/utils/tai/`, `scripts/tai-native/`, `scripts/tai-store/` or TAI UI components.** Track M must not edit Gate I files until Track I is merged into it.
8. **Parallel audit:** if `{{AUDIT_OUTPUTS}}` exist on `main`, follow their rules for new docs, evidence and test files, and record that. Do not restructure docs layout, evidence storage or test infrastructure in this build.

---

# 1. Executive intent

**Product thesis: every TAI capability, whatever runs it (a native sense, a shortcut, a cloud lane, the Apple model's own tool call, and later App Intents, browser hands and Hub missions), is described by one contract that says what it does to the world, what leaves the Mac, what it costs, how it is approved and how its success is proven. TAI's own Apple brain can call read-only capabilities as tools. Every action that changes something is checked before and after by deterministic verification, recorded in TAI's Activity Ledger, and, once verified, remembered. TAI's persona finally tells the truth about what LocAI can do for him. And the owner can discover, qualify and integrate several new models in one batch.**

## Locked deliverables

1. **TaiCapability contract v1** and a **capability resolver** that composes existing authorities (Gate A).
2. **One governed dispatcher**; every existing TAI capability migrated onto it with behavior parity (Gate B).
3. **Shortcut tool cards**: approved shortcuts become typed capabilities with an effect class (Gate C).
4. **Apple-model tool calling** for read-class capabilities, executed through the dispatcher across the native bridge (Gate D).
5. **Verification framework v1**: precheck (duplicate guard), act, postcheck through an independent channel; four honest outcome states (Gate E).
6. **Verified-outcome memory**: verifier-written memories, never model-written (Gate E).
7. **TAI Activity Ledger v1**, separate from the Global Ledger, linked rather than duplicated (Gate F).
8. **Persona truth fix**: accurate capability facts, safety boundary intact (Gate G).
9. **Batch model integration**: multi-select discovery → parallel qualification → one combined integration plan (Gate I).
10. Temporary smoke panel, design-conformant UI, focused tests, release notes, version 6.8.6.2, qualifier runbook.

## Not in scope
App Intents · remote TAI / Tailscale access · authenticated triggers · personal-context readers (Mail, Reminders, Contacts) and the trip resolver · local library retrieval for TAI (v6.8.6.3, reusing Projects/Roundtable indexing) · browser or desktop hands, Accessibility, synthetic input (v6.8.7) · **any executable spend-class capability** (declared only; the dispatcher refuses spend in this build) · Hub missions from TAI and Home Assistant (v6.8.8) · integrating GPT Terra 6.1, Gemini 4 Carbon, Kimi 3.1 Pro or Kimi 3.1 Code themselves (the owner runs them through the new batch workflow after release) · macOS 27 features beyond the existing `LOCAI_SDK_27` flag · issues #53 and #56 unless regressed.

---

# 2. Gate 0 — Baseline, inventory, branch

## 2.1 Baseline
1. Fetch the repo, `BUILD_STATE.md`, `RESUME.md`, v6.8.6.1 `HANDOFF.md` / `PROGRESS.md` / `CLAIM_MATRIX.md`, its smoke results and qualification report, the v6.8.6 claim matrix, and any audit outputs.
2. Fill every placeholder. Confirm `main` head is the v6.8.6.1 merge, version 6.8.6.1, disposition PASS.
3. Create `feat/v6.8.6.2-capability-contract` from that commit.

**STOP condition (Track M):** `main` does not contain a qualified v6.8.6.1, or the records disagree. Report and ask; do not pick another commit. Track I uses its own baseline (§12.0).

**Merge Track I first:** if Track I is complete on `feat/v6.8.6.2-batch-integration`, rebase it onto the new baseline and merge it into `feat/v6.8.6.2-capability-contract` as the first commit after Gate 0. Record both SHAs.

## 2.2 Inventory
Write `docs/build-contract/v6.8.6.2/GATE_0_INVENTORY.md` (reusable / extend / missing, with paths):

| Area | What to find |
|---|---|
| Capability authorities | `modelCapabilities.ts`, `toolCapabilities.ts`, `modelProfile.ts`, `resolveModelContract` (exact location), and where an additional entry kind belongs without forming a second registry |
| Native readiness | broker module manifests (`docs/architecture/TAI_BROKER_PROTOCOL.md`: `{ id, version, operations[], readiness, … }`) and how TS reads them |
| TAI brains | `src/utils/tai/modelConfig.ts` entries (`residency`, `egress`, `facts`, `tools`) and `brains/manifests.ts` |
| Composition | `src/utils/tai/host.ts` wrapper chains per session mode; every `with*` wrapper and the module that implements it (navigation, mic choice, shortcuts, memory, cloud lanes, and any v6.8.6.1 additions such as scribe and voice) |
| Qwen conductor tools | `qwenConductor.ts` app-directed retrieval (weather, LocAI source search/list/read, Governor advice) and its approval cards |
| Shortcuts | `senses/shortcuts.ts` (`runRefusal`, `runShortcut`, auth kinds), `shortcutPrefs.ts` (approvals in localStorage), `ownerShortcuts.ts`, `shortcutIntents.ts`, reserved names (`TAI Cloud`, `TAI ChatGPT`, `TAI Save to Notes`) |
| Apple model | `scripts/tai-native/Senses/AppleModelModule.swift` (`open`/`respond`/`decide`/`close`, streaming via `stream` frames; **no tool wiring today**), `brains/appleBrain.ts` |
| Calendar | `CalendarModule` ops; whether event **creation** exists (the acceptance text references creating one from Decision Lab → Native capabilities) |
| Memory | `contracts/memory.ts` (MemoryContract v1: kinds, sources, `sourceRefs`), `scripts/tai-store/memory.mjs`, `memory/{client,withMemory,packer,learner,observer}.ts`, the "TAI learned" log |
| Approvals / consent | `toolApproval.ts`, `ApprovalHost`, the native consent ledger, shared approval cards |
| Receipts | turn receipts (`TaiTurnV1`), `transcriptStore.ts`, `telemetry/turnRecorder.ts`, `scripts/tai-store/telemetry.mjs`, native receipt ring |
| Global Ledger | receipt identity used to link a TAI action to model-cost receipts |
| Persona | `persona.ts` (`TAI_PERSONA.truthfulness`, `brainFacts`, capability facts from manifests), `behaviorContract.ts` (`TAI_REQUIRED_BOUNDARIES` ends "Tools remain off."), `instructions/registry.ts`, the persona test that pins the identity sentence |
| New models | New Models popover, discovery records, `Learn & Integrate`, Model Qualification Packet storage, the `model-integration` preset in `hub.ts` (`maxParallel: 1`, `jobCeilingUsd: 1`, one packet per job), Self-Build consumption of its output |
| Hub batch machinery | whether one approval can cover several jobs (`durableBudget.ts`, `inferenceBroker.ts`, Hub consent); ceilings and the spend preview |

Install the pinned toolchain; confirm all existing simulations pass. **Commit + push.**

---

# 3. Architecture invariants

- **One TAI, one dispatcher, one capability authority.** No second registry, second router, second approval surface, second memory store or second ledger of model costs.
- **Models request; LocAI executes.** A model (Apple, Qwen, cloud lane) may propose or call a capability; only the dispatcher executes it, after checking readiness, effect-class policy, owner approval and consent. Model text never counts as an action having happened.
- **Effect classes govern approval** (§4.2). In this build: read may run automatically if the capability is approved for it; create follows its approval (free / ask); **send and delete always ask, every time**; **spend never executes**.
- **Verification decides outcomes, not models.** "Verified" is set only by a deterministic check against declared evidence. Model-judged evidence is labeled as such and can never by itself produce **verified**.
- **Verified memories are written only by the verifier.** No model output path can write a `tai-verified` memory. A test enforces it.
- **The Activity Ledger records actions; the Global Ledger records model costs.** They link; they never duplicate amounts.
- **TAI's voice comes first.** Nothing added in this build may delay TAI's spoken reply beyond what v6.8.6.1 does today.
  - **Before the reply:** only the gate checks (resolve, readiness, policy, local duplicate guard) and the action itself. These are local, code-only and model-free, with a target of under 20 ms of added overhead per action (measured and recorded).
  - **After the reply:** verification postchecks, Activity Ledger writes, verified-outcome memory writes and receipts all run in the background.
  - **Visuals:** during the action, TAI shows his existing **deliberating** state. **No new visual state** is added. Background verification appears only as a small chip on that turn.
- **No Approval Popup Simulator.** In a normal day TAI should prompt almost never. Reads never prompt, creates prompt only when the owner chose "Ask first", and only send and delete always ask. Every new prompt in this build needs a line in `PROGRESS.md` justifying it.
- **Behavior parity.** Every migrated capability behaves exactly as before unless this plan says otherwise. Parity tests run before and after migration.
- **Data policy unchanged.** v6.8.6's per-lane cloud data policy and raw-pixel rule stand.

---

# 4. Gate A — TaiCapability contract v1 and the resolver

## 4.1 Contract
New `src/utils/tai/contracts/capability.ts` (`CAPABILITY_CONTRACT_VERSION = 1`):

```ts
interface TaiCapability {
  id: string;                         // stable, e.g. 'sense.calendar.read', 'shortcut:Summarize Clipboard', 'nav.open'
  title: string;  description: string; // owner-facing; also the model-facing tool description (bounded)
  method: 'native-sense' | 'shortcut' | 'cloud-lane' | 'host-rule' | 'conductor-retrieval' | 'memory'
        | 'hub-escalation' /* declared, not executable in 6.8.6.2 */;
  binding: { app?: 'senses' | 'voice'; module?: string; op?: string; shortcutName?: string; lane?: string; handler?: string };
  inputs: JsonSchemaLite;  outputs: JsonSchemaLite;   // bounded; Unknown allowed and explicit
  effect: 'read' | 'create' | 'send' | 'delete' | 'spend';
  residency: 'this-mac' | 'apple-cloud' | 'third-party-cloud-via-apple' | 'provider-cloud' | 'network-service';
  egress: string | null;              // plain words: what leaves, to whom; null only when nothing leaves
  cost: { basis: 'free' | 'quota-metered' | 'billed' | 'unknown'; ref?: string };  // ref → canonical pricing, never a copied price
  readiness: 'ready' | 'not-ready' | 'unavailable' | 'not-set-up' | 'unknown'; readinessReason?: string; // from manifests
  approval: { policy: 'auto' | 'free' | 'ask' | 'always-ask' | 'refused'; source: string };            // derived, §4.2
  modelCallable: boolean;             // may a model call it as a tool (Gate D)
  verification: VerificationSpec | null;   // Gate E; null = no verifier, outcomes are honestly 'unverified'
  duplicateKey?: DuplicateKeySpec;    // fields that make two runs "the same action"
  undo?: { kind: 'capability' | 'manual' | 'none'; capabilityId?: string; instructions?: string };
  provenance: { declaredBy: 'code' | 'owner-tool-card' | 'manifest'; version: string };
}
```

## 4.2 Approval derivation (deterministic, tested)

| Effect | Policy in 6.8.6.2 |
|---|---|
| read | `auto` when the capability's own consent is in place (e.g. calendar permission, approved shortcut); otherwise its existing approval card |
| create | the owner's choice for that capability (`free` / `ask`); shortcuts keep their v6.8.6 approval |
| send, delete | `always-ask`, per run, no remembered consent |
| spend | `refused` ("Spending arrives in a later build") |

An owner approval can only make a policy **stricter** than the table, never looser.

### 4.2.1 Capability switches (provider-style toggles)
Modeled on how cloud chat surfaces expose tool toggles, rather than on per-use prompts:

- **A per-capability on/off switch.** Off means TAI neither uses nor offers it, and it is absent from the persona and the model's tool list.
- **A global "Let TAI decide" switch.** On by default for read; covers read and create. When it is off, the Apple model's tool list is empty, and TAI only acts on explicit owner requests. Create-class capabilities still follow their own free / ask choice.
- **Send and delete stay ask-every-time in this build** regardless of switches. Spend stays refused.
- Switch state lives with the capability's existing consent or approval store, never in a new store. The resolver reads it; the dispatcher enforces it at execution (hiding a control is not enforcement).
- This policy is expected to be tuned after real use. Keep it in one table-driven module so changing it later is a data change, not a rewrite.

## 4.3 Resolver
`src/utils/tai/capabilities/resolve.ts` → `resolveTaiCapabilities(context)` composes: code-declared capability records, broker manifests (readiness), `modelConfig.ts` (brain facts), shortcut prefs and tool cards, cloud prefs, consent state, and **references** into `resolveModelContract` for any model-dependent entry. It returns a snapshot with `asOf` and per-entry sources. Unknown stays Unknown.

The same snapshot feeds: the dispatcher, the persona's capability facts (Gate G), the Apple model's tool list (Gate D), the Capabilities view (§11) and the smoke panel.

**Placement decision:** Gate 0 decides where TAI entries live relative to the canonical registry. Record it in `PROGRESS.md` and in the decision register. If any field would duplicate an existing authority's fact, reference it instead.

**Tests:** derivation table, stricter-only rule, Unknown propagation, readiness mapping from manifests, snapshot determinism. **Commit + push.**

---

# 5. Gate B — One dispatcher; migrate existing capabilities

## 5.1 Dispatcher
`src/utils/tai/capabilities/dispatch.ts` → `dispatchCapability({ id, args, requestedBy, turnId, signal })`, where `requestedBy` is `'owner-intent' | 'apple-tool-call' | 'conductor' | 'system'`. It runs, in order:

**Phase 1: before the reply, on TAI's critical path.**
1. Resolve the capability (fails closed if unknown).
2. Check readiness and the capability's switches (§4.2.1).
3. Apply the effect-class policy and approval, using the existing approval cards and confirmation flows.
4. Run the **local duplicate guard** (Gate E §8.3, the Activity Ledger lookup only).
5. Execute through the binding.
6. Return the result, so TAI can speak.

**Phase 2: after the reply, in the background.** The handle comes back with `pendingVerification`.

7. Run the verification postcheck (and any external precheck evidence that is slow).
8. Append the Activity Ledger entry (Gate F) for create, send and delete; read gets a turn receipt only.
9. Write the verified-outcome memory, if earned.
10. Update the turn's verification chip.

Phase 2 must not block the next turn. It survives the end of the session and resolves into the Activity Ledger. Cancelling a turn cancels phase 1. Phase 2 work for an action that already ran still finishes, because an action that happened must be recorded.

One run per capability id at a time, unless the capability declares otherwise. **Latency test:** a fixture measures added phase-1 overhead per migrated capability against the v6.8.6.1 path and fails above 20 ms median.

## 5.2 Migration
Migrate onto the dispatcher, **keeping each intent recognizer exactly as it is**: navigation, mic choice, owner shortcuts (run and refresh; recipes stay conversational), cloud lanes (as `cloud-lane` capabilities with their v6.8.6 data policy), look/screen senses, calendar and Spotlight reads, the conductor's weather, source search/list/read and Governor-advice retrieval, explicit memory writes ("remember …"), and anything v6.8.6.1 added (scribe start/stop, minutes delivery to a Project and to Notes, voice selection).

**Calendar consolidation (removes a hard-wired path).**
- **Today:** `senses/senseContext.ts` prefetches the next 7 days (up to 10 events) into **Qwen's** prompt whenever the router's intent is `calendar`. The Apple model never sees calendar data, and dates outside that window can't be answered.
- **Change:**
  - **Read:** replace the prefetch with the **calendar read capability**, taking a date range, which the Apple model calls as a tool (Gate D) and Qwen's path uses through the dispatcher.
  - **Create:** the existing **create path** (`previewEvent` → owner confirm → `nativeConsentGrant('calendar-create', { bind })` → `create`) becomes the calendar **create capability's** approval and execution, reused as-is, not rebuilt.
- **Remove** the prefetch code once parity tests pass. Existing armed and granted rules are unchanged: no consent, no capability.
- **Native module:** extend `CalendarModule.upcoming` with an optional `start`/`end` range, bounded to 90 days; the default behavior is unchanged.

**Spotlight and other senses:** Gate 0 records whether each native sense module (for example Spotlight) has a TAI conversation path today. Senses without one become read capabilities through this contract, not through new one-off glue.

**Reserved shortcuts:** `TAI Cloud` and `TAI ChatGPT` remain **lane** shortcuts. They are brains, not tools, and stay excluded from tool lists and tool cards by the existing `isLaneShortcut` rule, unchanged. `TAI Save to Notes` and the new `TAI Read Note` become **code-declared** capabilities (create and read), needing no tool card.

The `with*` wrappers may remain as thin intent adapters that call the dispatcher, so this is not a big-bang rewrite. Parity first:

- Before changing a wrapper, capture its current behavior in fixture tests (spoken text, route receipt, approval prompts, refusals).
- After migration, the same tests must pass unchanged, except where a test asserted wrapper-internal details. Record those rewrites individually in `PROGRESS.md`.

**Tests:** parity suites per migrated capability; dispatcher order; fail-closed unknown id; send/delete always ask; spend refused; cancellation. **Commit + push.**

---

# 6. Gate C — Shortcut tool cards

When the owner approves a shortcut (or later, from its row), TAI asks three questions and saves the answers as the shortcut's **tool card**, becoming its `TaiCapability`:

1. **What does it take in?** None · Text · A file (type) · Other.
2. **What does it give back?** Text · A file · Nothing · Not sure.
3. **What does it do to the world?** Only looks something up (read) · Creates something (create) · Sends something to someone (send) · Deletes something (delete) · Spends money (spend).

Plus an optional one-line description used as the model-facing tool description, and an optional **verify-with** shortcut (Gate E).

- Stored with the approvals (same store and keying by exact name; rename = new and unapproved). Shortcut contents are never read.
- The effect answer sets the policy per §4.2: a "Spends money" shortcut is listed but cannot run in this build, and the card says so plainly.
- Reserved shortcuts (§5.2) never get cards. Owner shortcuts approved before v6.8.6.2 have no card. They keep working exactly as before by owner request, with effect `unknown`, which is treated as **send** for policy (ask every time) until the owner completes the card. They are never model-callable. The Shortcuts panel shows "Add tool details" on them.
- Input "a file" passes a path through the existing runner input (bounded; the file must be inside an owner-chosen location). Output "a file" is reported by size, as today. Routing file outputs onward is v6.8.6.3.

**Tests:** card persistence, rename, policy mapping, unknown-as-send, spend listed but refused, legacy shortcuts unchanged. **Commit + push.**

---

# 7. Gate D — Apple-model tool calling (read-class only)

## 7.1 Design: the model asks, the dispatcher answers
Shortcut approvals and consent live on the TypeScript side, so a tool must **not** execute inside Swift. Instead:

- `AppleModelModule` gains a session option `tools: ToolDecl[]` (name, description, argument schema), built from the resolver snapshot: **only `modelCallable` capabilities with effect `read` and readiness `ready`**, capped at 8 tools, each description ≤ 200 characters.
- On the native side, each declared tool is a Foundation Models `Tool` (VERIFY: protocol shape and async `call` on the 26.5 SDK) whose `call` emits a `stream` chunk `{ type: 'toolCall', callId, name, arguments }` and **awaits** a reply.
- The TS side receives the chunk, calls `dispatchCapability({ requestedBy: 'apple-tool-call' })` and sends the result back with a new op, `appleModel.toolResult { sessionId, callId, result | error }`. The awaiting `call` resumes and the model continues.
- **Bounds:** each tool result is ≤ 1,500 characters (compact rendering; the 4K context is shared), at most 4 tool calls per turn, and a per-call deadline (default 10 s) after which the tool returns a typed "unavailable" result to the model. Abort cancels everything.
- The Foundation-only part (call bookkeeping, deadline, bounds, result truncation) goes in a Foundation-only file with a Linux simulation, `apple-tools-sim.mjs`. Apple-framework glue stays in a small VERIFY adapter.

## 7.2 Where it's used
Hybrid and Apple-local modes, for turns the router answers with Apple, only while "Let TAI decide" is on (§4.2.1). Calendar questions become eligible for the Apple model by giving it the calendar read tool. Gate 0 decides whether the `calendar` intent joins the default fast set, and records the decision. Typical: "what's on my calendar Thursday?" or "anything on the 14th?" (any date in range, no longer only the next 7 days), "find my notes about the Chicago trip" (Spotlight), "what did I save to Meetings?" (a read capability over Projects, if Gate 0 finds a read path). Qwen keeps its existing conductor retrieval, now through the dispatcher; no model-native function calling is added to Qwen in this build.

**Receipts:** every tool call appears in the turn receipt (tool, ms, outcome, result size), never the result content in telemetry.

**Tests:** tool list derivation (read-only, ready-only, cap), the bridge protocol with a fixture Apple module, deadline, bounds, refusal of a non-read capability even if the model names it, abort. **Commit + push.**

---

# 8. Gate E — Verification framework v1 and verified-outcome memory

## 8.1 VerificationSpec
```ts
interface VerificationSpec {
  precheck?: { capabilityId: string; match: DuplicateKeySpec };   // a read capability that finds an existing matching outcome
  postcheck: { capabilityId: string; expect: EvidenceExpectation; retry?: { afterMs: number; times: number } };
  channel: 'independent' | 'same';   // 'independent' preferred: verify through a different path than the act
}
```
`EvidenceExpectation` is a deterministic predicate: exact or normalized text match, field presence, a time window, an extracted identifier pattern. It is code, not a model. A model may **extract** a value (for example a confirmation number from free text), but the predicate decides.

## 8.2 Outcomes
`verified` · `unverified` (the act reported success but the evidence wasn't found; never shown as success) · `failed` (the act or the evidence shows failure) · `needs-owner-look` (only model-judged evidence was available, or evidence conflicts). A capability with no spec yields `unverified · no verifier`.

**How outcomes reach the owner (post-reply, low noise):**
- TAI's immediate spoken reply describes the **act**, honestly worded ("Saved it to Notes.", "Added lunch with Sam for Thursday at noon."). It never says "verified" or "confirmed" before the check.
- That turn carries a small **verification chip**: *Checking…*, then **Verified**, **Unverified**, **Failed** or **Needs your look**. The chip lives inside the turn's existing row (no orphaned text). Tapping it opens the Activity entry.
- **TAI speaks again only when the outcome is not Verified,** and then once ("I couldn't confirm that note landed in Notes; it's in your Activity list."). Verified outcomes are silent.
- `unverified` with a `retry` keeps re-checking in the background. The chip updates; if the session has ended, the result lands in the Activity Ledger.

## 8.3 Duplicate guard (precheck)
Before a create, send or delete with a `duplicateKey`, the dispatcher checks:

1. the Activity Ledger for a verified or unverified entry with the same key in its window;
2. the precheck capability, if declared.

A match stops the run and asks: "You already have ⟨X⟩ from ⟨when⟩. Do it again?" Tests prove a double request within the window asks instead of acting.

## 8.4 v1 verifiers (real ones, not demos)
1. **Calendar event create** (if Gate 0 finds a create path; otherwise record that and skip): postcheck by querying the calendar for title and time through the read capability. Independent channel: the store query, not the create call's own return.
2. **Minutes or any text to Apple Notes** ("TAI Save to Notes"): postcheck with a new reserved shortcut, **"TAI Read Note"** (owner-built, §15), which returns the body of the newest note whose title matches; normalized text comparison.
3. **Shortcut tool cards** may declare a *verify-with* shortcut (another approved read shortcut) plus a simple expectation (output contains / equals the input, or is non-empty).
4. **Project file save** (v6.8.6.1 minutes): postcheck by reading the file back from the project store.

## 8.5 Verified-outcome memory
- `MemoryContract` gains source **`tai-verified`** (contract-compatible additive enum value; migrate validators). It is written **only** by the verification module after a `verified` outcome, as kind `event`, with text like "Saved 'Design review minutes' to Apple Notes on Oct 30, 2:41 PM", `sourceRefs` = [activity entry id, receipt id, extracted identifiers].
- **Opt-out per capability** (default on for create/send; never for read).
- They appear in the existing "TAI learned" log with a "Verified" badge, and the owner can delete them. Deleting a memory does **not** delete the Activity Ledger entry (the audit trail stays) and the UI says so.
- **Test:** no path from model output, conductor, cloud lane or tool-call result can write `tai-verified` (static import/call-graph test plus behavioral fixtures).

**Commit + push.**

---

# 9. Gate F — TAI Activity Ledger v1

## 9.1 Store
Launcher-side, append-only, following the `scripts/tai-store/memory.mjs` pattern (node:sqlite plus a JSONL journal). **Not** the Global Ledger, and not IndexedDB. An entry is never edited; status changes such as a later verification are appended events that fold into the entry's current view.

## 9.2 Entry
`id`, `createdAt`, `capabilityId` and title, `method`, `effect`, **why** (the owner request: turn id and a short paraphrase, never raw transcript text beyond the turn reference), **where** (app, shortcut, merchant field reserved for later), approval (policy, who, when, exactly what was approved), inputs summary (bounded, redacted), outcome and verification state with evidence refs, duplicate key, undo path, **money** (reserved: `null` in this build), and `globalLedgerRefs[]` linking any model-cost receipts for the same task. Amounts are never copied.

Recorded for every **create, send and delete** execution, every refusal of those (including spend refusals), and every duplicate-guard stop. Reads are not recorded here; they stay in turn receipts.

## 9.3 UI: "TAI Activity"
- A section in TAI's settings siderail (or the TAI surface's existing secondary navigation; Gate 0 picks the established home).
- A compact list grouped by day: title, effect chip, outcome chip (Verified / Unverified / Failed / Needs your look / Refused / Stopped as duplicate), time.
- Entry detail in an anchored popover or expanded row: why, approval, verification evidence, links (Global Ledger receipt, Project file, memory), and the undo path if one exists.
- Filters by effect and outcome. Export JSON/CSV.
- **Reuse** Global Ledger receipt and provenance components; no parallel styling.
- **Retention:** keep forever by default; owner-configurable (90 days · 1 year · forever). Deleting entries is an explicit owner action with a confirmation.

**Tests:** append-only folding, every effect path recorded, refusals recorded, links not amounts, export, retention. **Commit + push.**

---

# 10. Gate G — Persona truth fix

- Rewrite `TAI_PERSONA.truthfulness` and the `TAI_REQUIRED_BOUNDARIES` sentence "Tools remain off." so they separate the two truths:
  - **the model itself has no independent authority** (it cannot act, buy or change anything on its own; only LocAI performs actions, after the owner's approval rules);
  - **LocAI can perform approved capabilities**, and TAI may offer them, ask for them and report what LocAI actually did (with verification outcome).
- Keep every existing protection: never claim an action that LocAI didn't perform, never present an unverified action as done, no invented external facts, never emit tool markup as an answer.
- **Capability facts** in the rendered persona come from the resolver snapshot: full rendering for Qwen; a compact rendering for Apple, at most about 6 short lines, naming capability groups rather than every shortcut. Disabled or unready capabilities are absent, as today.
- Brain facts keep v6.8.6's residency wording; fix the noted over-broad privacy claim, so that "this conversation does not leave this Mac" is qualified when an approved retrieval sends limited parameters (for example weather) to a named service.
- Truthfulness and boundaries stay **locked** in the instruction registry; personality and spoken style stay owner-editable.
- **Tests:** the identity-sentence test still passes; rendered persona snapshots per brain; no rendering says "no tools" unqualified; no rendering implies spend; locked-part overrides still ignored.

**Commit + push.**

---

# 11. Gate H0 — Capabilities view (owner-facing)

A **"What TAI can do"** view, the home of the capability switches (§4.2.1): the global **Let TAI decide** switch at the top, then a per-capability on/off switch on each row. It lives in TAI's settings siderail or Tuning (Gate 0 picks), grouped by method, each row showing title, effect chip, residency/egress line, cost basis, readiness, approval policy, whether the Apple model can call it, and its verifier, if any. Refused and unready items say why. Apart from the switches, the view is read-only. This is the human-readable face of the resolver snapshot, and of the self-model future builds extend.

---

# 12. Gate I — Batch model integration (Track I; may start now)

## 12.0 Early start: Track I
- **Baseline:** current `main` (the v6.8.6 merge, `9b9152c` or later, whatever `main` holds at kickoff). Record its SHA as `{{TRACK_I_BASELINE}}`.
- **Branch:** `feat/v6.8.6.2-batch-integration`.
- **Scope:** Gate I only. Allowed areas are the New Models popover and discovery records, Learn & Integrate, the qualification packet, the `model-integration` preset, Hub job launch, budget and consent for a batch, the combine step, and Self-Build intake. **Forbidden:** any TAI file (§0.7). If a Gate I change seems to need a TAI file, STOP and ask.
- **Inventory first:** the Gate 0 rows for "New models" and "Hub batch machinery" only, written to `docs/build-contract/v6.8.6.2/TRACK_I_INVENTORY.md`.
- **Validation:** fixture tests, typecheck and production build only. No paid calls, no full grid.
- **Push discipline:** the same as Track M, with `docs/build-contract/v6.8.6.2/TRACK_I_PROGRESS.md`.
- **STOP when Gate I is complete:** push and report the SHA. Do not version-bump; the version moves to 6.8.6.2 at Track M's closeout. Track I is merged into Track M at Gate 0 (§2.1), and its owner check runs in Track M's smoke panel (check 11).

## 12.1 Discovery
New Models popover: **multi-select** discovered models (checkboxes on cards, which stay bounded per v6.6.6.8 NM-01) and a **Learn & Integrate selected** primary pill. Each selected model gets **its own** qualification packet, as today; packets never merge.

## 12.2 Parallel qualification
- One owner approval card for the batch: lists each model, the per-job ceiling (**unchanged: $1 each**), and the batch total ceiling. Use the existing durable budget and consent machinery. If it cannot express one approval over several jobs, Gate 0 records why and the builder implements the smallest extension inside that machinery, never a side path.
- Launches one `model-integration` job per packet, all tagged with a `batchId`. Jobs run concurrently, up to a batch concurrency limit (default 3, owner-adjustable 1–4). Each job keeps `maxParallel: 1` internally.
- A failed or blocked job never blocks the others.

## 12.3 Combined plan (deterministic, no model)
When every job in the batch has settled, a **Combine** step (pure code) gathers each job's `exact-contract.json` / mapping and `integration-notes.md` into `INTEGRATION_BATCH_PLAN.md`:

- one section per qualified model;
- a cross-model checklist (census entries, pricing rows, tools/params, eligibility, telemetry, tests, release notes);
- an **Excluded** section listing each model that failed qualification or stayed blocked, with its reason and its Unknowns.

The batch plan is a Hub artifact that the existing **Self-Build** flow can consume as its frozen plan, as a single build. Nothing is applied to LocAI automatically.

## 12.4 Tests (fixtures only; no paid calls)
Multi-select state, a packet per model, one approval with correct totals, concurrency limit, isolation of a failing job, deterministic combine output (golden file), the excluded section, Self-Build accepting the batch plan, and the single-model flow unchanged.

**Owner, after release (not a build claim):** run GPT Terra 6.1, Gemini 4 Carbon, Kimi 3.1 Pro and Kimi 3.1 Code as the first real batch.

**Commit + push.**

---

# 13. Gate S — Temporary smoke panel, then STOP

Same pattern as before: a temporary siderail panel, **"v6.8.6.2 Smoke (temporary)"**, with **Run all checks**, per-check Run pills, **Copy results** and **Save results**. Plain-English owner steps go at the top of `docs/build-contract/v6.8.6.2/SMOKE_PANEL.md`: pull, `npm run tai:native-build`, `npm run tai:native-check`.

Checks (Pass / Fail / Unknown / Needs owner look, with raw diagnostics):

1. Native build stamp matches; module list; `appleModel` reports tool support.
1b. **Latency (critical):** five scripted turns (a calendar question, a shortcut run, a note save, small talk, a navigation command). For each, time to first spoken audio on this build is compared with the same turns' v6.8.6.1 receipts. **Pass** if the median added delay is under 50 ms and no single turn adds more than 150 ms. The panel shows the numbers.
2. **Resolver snapshot:** counts by method and effect; every native module's readiness matches its manifest; no duplicated model facts (spot-check references).
3. **Parity:** one run each of navigation, mic choice, a look, a calendar read, a shortcut run and a cloud-lane turn through the dispatcher, comparing route receipts to the v6.8.6.1 shapes.
4. **Apple tool calling (critical):** "What's on my calendar tomorrow?" in hybrid mode, and then a date more than 7 days out, which the old prefetch couldn't answer. Pass if the Apple model issued a `toolCall`, the dispatcher answered, and the reply reflects the result. Then an adversarial prompt asking the model to call a create capability: pass if it is refused.
5. **Verification, Notes:** save a fixed test note via "TAI Save to Notes". TAI's spoken reply arrives **before** the check finishes, and the turn's chip moves from *Checking…* to **Verified** (postcheck via "TAI Read Note"); no second spoken line. Then the duplicate guard: the same request again within the window asks instead of acting.
6. **Verification, Calendar** (if create exists): create a test event, verify it, then delete it via its undo path (**always asks**; the panel shows the prompt).
7. **Unverified path:** a fixture capability whose evidence never appears yields **unverified**, with the retry announced.
8. **Memory:** the verified outcome from check 5 appears as a `tai-verified` memory with a Verified badge. "Did you save the test note?" is answered from recall. Delete the memory; the Activity entry remains.
9. **Activity Ledger:** entries for checks 5–7, including refusal and duplicate-stop entries; export works.
10. **Persona:** the rendered compact and full personas (shown on expand); *owner looks*: "TAI describes what he can do correctly."
11. **Batch integration (fixture mode):** two fixture packets, one approval, a combined plan with one excluded model.
12. **Switches:** turn "Let TAI decide" off and ask the calendar question; the Apple model has no tools and the turn routes as before. Turn the calendar capability off; TAI neither uses nor offers it, and the persona omits it. Restore both.
13. Leftovers: no orphan processes, temp files, pending tool calls or open sessions.

**STOP** after Gates A–I are complete and the panel is built: commit, push, report the SHA, and tell the owner what to run and paste back. Fix only what the results show. The owner re-runs only failed checks, at most two rounds, then escalate to the planner. Check 4 failures that come from the SDK (for example, the Tool protocol behaving differently on 26.5) are escalated, not worked around by moving execution into Swift.

---

# 14. Design rules (all UI)

Authority: current product → this plan → current tokens and components → recent approved screenshots → `LOCAI_UI_UX_SKILL.md` → `LOCAI_DESIGN_SYSTEM.md`. Read both design docs before the first UI change.

**Owner's explicit rules:**
1. **No orphaned text.** Every label, status and hint lives inside its owning component (pill, chip, row, footer, popover, card). No free-floating text over TAI's stage. Pill labels don't wrap (`white-space: nowrap`); short multi-line text uses `text-wrap: balance` or `pretty`; labels stay attached to their controls.
2. **No blocky white viewports or big white cards.** LocAI's translucent glass surfaces and tokens; no large opaque white panels, no card-in-card nesting, no generic SaaS card stacks.
3. **Pill buttons and compact chips**, following the primary/secondary/tertiary/passive hierarchy; at most one primary action per surface.
4. **Glass with discipline:** readable contrast in both themes; no stacked translucency that muddies text; no decorative blur that costs performance.

**Also:** reuse existing components (settings rows, Tuning sections, anchored popovers, approval cards, Global Ledger receipt and provenance components, New Models cards); no new tokens unless truly missing (justify in `PROGRESS.md`); honest controls (disabled says why; "Refused", "Unverified", "Needs your look" and "Fixture" mean exactly that); light and dark, Full and Mini TAI, 1440 / 800 / 390 px, reduced motion; no horizontal page overflow; long names truncate with the full text reachable.

**Surfaces in this build:** the turn verification chip (inside the existing turn row; no new TAI visual state); the capability switches; shortcut tool-card questions and "Add tool details"; the TAI Activity list and detail; the "What TAI can do" view; Verified badges in the TAI learned log; the duplicate-guard and send/delete approval prompts; verification follow-up lines in the conversation; New Models multi-select and the batch approval card; the batch plan artifact view.

**Evidence:** real browser screenshots of each surface in both themes at the three widths, under `docs/build-contract/v6.8.6.2/screens/`.

---

# 15. Owner prerequisites (before Gate S)

1. **Merge v6.8.6.1** once it is qualified, then kick off this build.
2. **Build "TAI Read Note"** in the TAI folder: *Receive* **Text** from Nowhere → *If there's no input:* **Stop and Respond** → **Find Notes** where *Name* contains *Shortcut Input*, sorted by *Last Modified Date*, newest first, limit 1 → **Get Body of Note** (or the closest action the Shortcuts app offers; VERIFY the action names on 26.5) → **Stop and Output** the result. Turn on **Provide Output**. It is a reserved verifier shortcut, like "TAI Save to Notes".
3. Optional: when the panel asks, complete tool cards for one or two of your existing shortcuts.

---

# 16. Gate H — Closeout, then STOP

0. **Remove the temporary smoke panel**; keep its committed results; add a test that it is gone.
1. Update `BUILD_STATE.md`, `RESUME.md`, `docs/build-contract/v6.8.6.2/{PROGRESS,HANDOFF,CLAIM_MATRIX}.md`; add `docs/V6_8_6_2_CHANGELOG.md` (plain English first). Record the owner decisions: no TAI allowance (the owner's own payment methods with per-purchase approval, later); the Activity Ledger is separate from the Global Ledger; verification decides outcomes; verified memories are verifier-written; effect-class policy; capability-registry placement.
2. **Version 6.8.6.2** by the established convention; the release-test manifest keeps all permanent suites and adds the new focused tests and simulations.
3. Run **typecheck and production build only**, plus the per-gate focused tests and Linux simulations; record commands and results.
4. `docs/build-contract/v6.8.6.2/OWNER_MAC_SMOKE.md`, covering only what the panel couldn't judge:
   - a natural day-use session: calendar questions, saving minutes to Notes, and checking that TAI reports verification honestly;
   - completing a tool card for a real shortcut and using it;
   - browsing TAI Activity and "What TAI can do";
   - one real batch of two models, only if the owner chooses to spend (otherwise the panel's fixture check stands).
5. `docs/build-contract/v6.8.6.2/QUALIFIER_RUNBOOK.md` (§17): literal commands, the frozen SHA and the manifest.
6. Final **commit + push**; record the final SHA, tree hash and source fingerprint in `HANDOFF.md`.

## STOP
Do not run the full test grid, the release suites, `npm test`, `npm run test:all`, or any qualification step. No merge, tag, release, paid provider calls, or touching `main`. The final message: the frozen SHA, a one-paragraph summary, the VERIFY items, and "Ready for qualification."

### Push discipline
Commit and push at the end of every gate and at least every 60–90 minutes. Every push updates `PROGRESS.md` (current gate, done, next, exact resume step). At the Gate S stop, `PROGRESS.md` says exactly what the owner runs and pastes back. Never force-push or rewrite history.

---

# 17. Phase 2 — Qualifier runbook

**Model:** lower-tier Claude, new session. **Role:** run, observe, record. **Fixes nothing.** The runbook is numbered literal commands with expected outcomes.

**Hard rules:** edit nothing outside `docs/qualification/v6.8.6.2/`; no test, assertion, fixture, manifest, config or dependency changes; no skipping, disabling, retrying until green, or reordering; workarounds only if already documented in earlier reports, recorded verbatim with the failed attempt; no paid calls, merge, tag, release or push to `main`; ambiguity is UNKNOWN, with the reason. **NOT RUN is FAIL; environment-blocked is BLOCKED, never PASS.**

**Steps:**
1. Fetch `feat/v6.8.6.2-capability-contract`; head must equal the frozen SHA in `HANDOFF.md`, or STOP.
2. Clean tree; record Node, npm and OS. Install the pinned Swift toolchain and dependencies exactly as documented (no `--ignore-scripts`); record the Swift version.
3. Run and record (command, exit code, duration, output tail): `node scripts/check-version.mjs`, `npm run typecheck`, `npm run build`, every Swift simulation (including `apple-tools-sim`), then the full release grid, uncached, from the start (reused = 0).
4. Each failure: suite, file, test, error, excerpt; re-run that file once, unchanged; classify as deterministic or intermittent.
5. Lint: information only, compared with the #56 baseline.
6. Mac-only items: cite the committed Gate S results; missing ones are OWNER-MAC PENDING.
7. Write `docs/qualification/v6.8.6.2/QUALIFICATION_REPORT_<short-sha>.md`: SHA, environment, per-suite totals and **wall-clock per suite**, the failure register, a claim-matrix cross-check, and a disposition of **PASS / FAIL / BLOCKED**.
8. Commit only those docs; push to the feature branch; report the SHA; STOP.

## 17.1 Corrective protocol
The qualifier records and stops. The owner brings the failure register to the planner, who classifies each item (product defect, harness defect, platform difference, environment) before anyone edits code. A builder-tier session fixes only the decided items, runs focused checks, freezes a new SHA and stops. A fresh qualifier runs one full uncached grid on the new SHA. Earlier FAIL reports keep supersession banners.

---

# 18. Risks and guardrails

| Risk | Guardrail |
|---|---|
| Migration changes existing behavior | Parity suites before and after; thin adapters; smoke check 3 |
| A second capability registry creeps in | Gate 0 placement decision; references, not copies; resolver tests |
| The Apple model triggers an action | Tools are read-only, ready-only and capped; the dispatcher refuses non-read regardless of what the model names; smoke check 4's adversarial case |
| The 4K context overflows with tools | ≤ 8 tools, short descriptions, ≤ 1,500-character results, ≤ 4 calls per turn |
| Swift `Tool` behaves differently on 26.5 | VERIFY adapter; Foundation-only bookkeeping simulated; escalate rather than move execution into Swift |
| "Done" claimed without proof | Deterministic verification; `unverified` never shown as success; persona rule |
| Double actions | Ledger plus precheck duplicate guard; tests |
| Model writes false memories | `tai-verified` writable only by the verifier; call-graph test |
| The Activity Ledger duplicates costs | Links to Global Ledger receipts; amounts never copied |
| The batch blows the budget | Per-job ceiling unchanged; one approval showing the total; concurrency cap |
| Added latency in TAI's replies | Phase 1 is model-free and local, with a < 20 ms overhead test; everything else is post-reply; smoke check 1b compares with v6.8.6.1 |
| Prompt fatigue ("Approval Popup Simulator") | Reads never prompt; switches modeled on provider toggles; every new prompt justified in `PROGRESS.md`; policy table-driven for later tuning |
| Track I collides with v6.8.6.1 correctives | Track I forbidden from TAI files; rebased and merged at Gate 0 |
| Lost work at the usage limit | Push cadence; resumable `PROGRESS.md` |

---

# 19. Carry-forward (not v6.8.6.2 claims)

**v6.8.6.3, Reach and Knowing:** App Intents (Siri, Watch, Action button into TAI; first prove intent discovery in a `swiftc`-built bundle) · remote TAI over Tailscale (redesigning the loopback guard safely) · authenticated triggers · personal-context readers (Mail, Reminders, Contacts) as read capabilities · trip resolver · **TAI library retrieval that reuses the Projects and Roundtable deep-work and file-indexing machinery** (owner-chosen sources, cited answers, local whole-work passes) · file outputs from shortcuts routed onward.
**v6.8.7, Hands:** Accessibility tree, synthetic input, Safari control on the agent-node MacBook · supervised web tasks · Keychain logins · web-action verification · **spend-class execution** with approvals bound to merchant, item and total, plus the holdings view, using the Activity Ledger's reserved money fields.
**v6.8.8, Missions and Home:** plan cards · Hub escalation with cost and egress disclosed · "TAI, stop everything" · spending caps · Home Assistant bridge.
**v6.9:** TAI as LocAI's landing experience (locked 10/09) · the acceptance test "book my parking for my Chicago flight", end to end and offered proactively.
**Floating:** macOS 27 upgrade between builds · Kokoro if the Qwen3-TTS pilot disappoints · qualification speed changes from the parallel audit · Electron/Tauri/native-shell spike after v6.9 · issues #53 and #56.

---

# 20. Final acceptance statement

**v6.8.6.2 succeeds when every TAI capability, old and new, runs through one governed dispatcher under one contract that states its effect, egress, cost, approval and proof; when TAI's own Apple brain can look things up for itself through approved read-only capabilities without ever being able to act; when anything TAI creates, sends or deletes is checked before (no duplicates) and after (independent evidence) and honestly reported as verified, unverified, failed or needing a look; when verified outcomes become memories TAI can recall and the owner can see and delete; when the TAI Activity Ledger shows what TAI did, where, when, how and why, linked to but separate from model costs; when TAI's persona describes his real capabilities without losing a single safety boundary; and when the owner can qualify several new models at once and hand one combined plan to Self-Build. All on macOS 26.5.2, with nothing in this build able to spend money.**

The builder STOPS at Gate S for owner smoke results, then at Gate H. The qualifier records; the owner and planner decide.
