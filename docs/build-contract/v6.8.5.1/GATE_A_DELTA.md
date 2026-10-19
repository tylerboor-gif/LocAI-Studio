# v6.8.5.1 Gate A delta — existing-infrastructure reconciliation (owner corrective directive, 2026-10-19)

Status: **SCOPE RECONCILIATION FOR OWNER REVIEW.** No production change is made by this document. `GATE_A_AUDIT.md` is unchanged and remains the model/runtime evidence. This delta covers only the files the owner named, read at `056091a`.

## 0. Where the build stands

| Item | SHA | State |
| --- | --- | --- |
| Gate A audit | `e1d03c0` | Pushed. Unchanged. |
| Gate B work in progress | `056091a` | Pushed **as WIP, paused** by this directive. Focused file `tests/live-session/tai-qwen-vision.ts`: 10 of 11 proofs PASS; `v6851.b.a_blank_capture_is_never_shown_to_the_model` FAILS (undiagnosed). Disposition of each WIP piece: §4. |
| `main` | `0a557f3` | Untouched. |

## 1. Existing infrastructure map (named files only)

**Tool / retrieval**

- `toolApproval.ts` is the one approval broker for every provider. `requestToolApproval` raises the shared card; the owner may edit the arguments; it never rejects.
- `toolBridge.ts` runs **model-native** tool calls for the cloud transports (Claude, GPT, Gemini, Kimi, xAI), with this policy:
  - `memory` is card-free sandboxed local state (rule 8b);
  - `memory compact` raises a card with a diff;
  - every other tool raises the card.
- `appTools.ts` is the catalogue for those cloud calls:
  - `generate_image`, `save_prompt`, `add_note`;
  - the human-in-the-loop `computer` tool;
  - project write tools;
  - the `memory` tool.
- `locaiSourceAuthority.ts` defines read-only `locai_source_search/list/read`. It is used both as model-native tools for cloud models and app-directed by Qwen.
- `tai/qwenConductor.ts` is the **app-directed** read-only layer for Qwen:
  - the host detects intent by keyword;
  - it raises the shared approval card (provider `tai-local`, "read only / $0 model charge");
  - it executes weather, Governor advice (Apple/Qwen first pass by owner preference) or LocAI source search/list/read;
  - it hands the result to Qwen as labelled untrusted evidence, with receipts through `onEvidence`.
  - Tools stay off inside the model.
- `tai/host.ts`:
  - the conductor wraps Qwen when evidence context is available;
  - only the hybrid brain receives native senses (`createSenseContext`);
  - every local option is wrapped in `withMemory`.

**Memory**

- `scripts/tai-store/memory.mjs`: one store in the launcher (node:sqlite + JSONL journal, true delete, apple-nl embeddings under the Language consent, keyword fallback).
- `memory/withMemory.ts`: **automatic recall before every local turn**, all three local options (Apple reads the compact packing, Qwen the full one).
- Narrow learning:
  - `memory/learner.ts` and `observer.ts` learn only from the owner's explicit "remember / call me / I prefer" turns, in model-backed local modes;
  - every lesson appears in the "TAI learned" log.
  - Models never write memory.

**Conversation evidence**

- `transcriptStore.ts`:
  - stores `TaiTranscriptRecord` v1 in IndexedDB through an explicit privacy projection;
  - each turn keeps `generationReceipt`, `route`, `endedBy`, `evidenceReceipts`, `transcriptionReceipt` and provider usage;
  - limits are 20 sessions / 30 days by default, 8 MB per record and 32 MB per archive, with owner deletion.
- `transcriptExport.ts`: the JSON export carries the whole record. The Markdown export carries turns, heard vs generated text and evidence lines, but **not** routes, generation receipts or any native/voice diagnostics.
- `telemetry/*` plus `scripts/tai-store/telemetry.mjs`:
  - launcher SQLite with `turns` (keyed by turn id **and session id**), `decisions` (keyed by turn id), `fingerprints` and `bench`;
  - retention and export as JSON or CSV.
- Native evidence:
  - the supervisor keeps a ring of the last 200 receipts (memory only);
  - the consent ledger JSONL keeps counts and hashes;
  - `/tai/speech/retained-stats` keeps barge-in and ambient counters **since LocAI started (not per session)**.
- Separate exports also exist: the TAI Tuning calibration report and the Acceptance report.

**Tuning / presentation**

- `TaiTuningWorkspace.tsx` (#60) is built:
  - voice calibration with live readings and nine allowlisted values;
  - Apply/Revert/Defaults/Save;
  - an owner checklist and a calibration export;
  - Personality, Senses, Intelligence and Appearance shown as "planned" labels.
- `TaiNativeRail.tsx` is portaled into the usage rail together with session usage and the Always-on panel. It contains:
  - stalls;
  - Intelligence (last 50 turns);
  - TAI activity;
  - TAI memory;
  - Apple probe;
  - Benchmarks;
  - Native apps;
  - Telemetry data;
  - Speed pass;
  - Acceptance (results held in component state; the OCR text is in an unwrapped `<pre>`).
- `TaiTranscriptHistory.tsx`: View plus Markdown/JSON for current and retained sessions.
- `tai/TaiCompanion.tsx`:
  - one companion;
  - appearance (quality choice, volatility, Calm motion, Event Horizon settings) lives in a module-level object with **no persistence**;
  - `reactionForEvent` drives the scene.
  - The stage hosts **`TaiImageDrop`**: the owner's dropped image is shown as an "unsent image" with Cancel, "Read text on this Mac" (Vision OCR through LocAI Senses, per-image consent) and "Ask TAI about this text".
  - `taiScene.ts` is hash-frozen; the Event Horizon layer (`horizon/horizonBus.ts`, the shader) is not.

## 2. Classification of every Gate B–E deliverable

| Deliverable | Class | Basis |
| --- | --- | --- |
| **B** Vision weights in the running Qwen model | ALREADY BUILT, NOT WIRED | Gate A finding 2. |
| B One-image worker path (validation, decode, cap, blank refusal, memory check) | VERIFIED MISSING → built in WIP | Worker refused media; WIP adds it, text path unchanged. |
| B Bounded image exchange | Exchange directory ALREADY BUILT (drop → Senses); the reverse hand-off and Qwen slot were VERIFIED MISSING → built in WIP | Reuses `supervisor.exchangeDir()`, consent ledger and look route. |
| B **Owner sees exactly what will be shared before inference** | ALREADY BUILT for drops (`TaiImageDrop` preview); VERIFIED MISSING for camera/screen captures | **WIP is incompatible here:** it never shows the capture. See §5.1. |
| B One-image feasibility on the M2 Pro | NEEDS OWNER-MAC EVIDENCE | WIP vision readiness check gates every look. |
| **C** Camera device list, screen target list | ALREADY BUILT (`imageSource.cameras/targets`, used by smokes) | Reuse; not yet surfaced to TAI. |
| C Look control on TAI's stage | VERIFIED MISSING | Put it beside `TaiImageDrop`, reuse its preview surface, not the rail. |
| C Camera aperture / screen frame ring states | VERIFIED MISSING; visuals NEED OWNER-MAC EVIDENCE | Add as Event Horizon state profiles driven by the look lifecycle; `taiScene.ts` stays frozen. |
| C Refusal, denied consent, blank, unsupported model, hallucination controls | Mostly built in WIP (blank refusal, Apple/cloud unsupported before capture, synthetic blank control) | Live answers NEED OWNER-MAC EVIDENCE. |
| **D** Approved read-only retrieval for Qwen (weather, Governor advice, LocAI source) | **ALREADY BUILT** (`qwenConductor` + approval card + receipts) | No new framework. |
| D Memory retrieval | **ALREADY BUILT** (automatic recall, all local options) | A model-native "recall" call would duplicate it. |
| D Calendar read | ALREADY BUILT for the hybrid (armed + granted + calendar intent) | The control deliberately differs from v6.8.4 only by memory (enforced test); leave it. |
| D Native Vision OCR | ALREADY BUILT for dropped images (`TaiImageDrop` → "Ask TAI about this text"); screen OCR BUILT BUT NOT WIRED into turns (smokes only) | — |
| D Spotlight metadata search | BUILT BUT NOT WIRED INTO TAI (Lab and smoke only) | The one eligible capability Qwen cannot reach in conversation. |
| D NaturalLanguage entities/language | BUILT BUT NOT WIRED into turns (embeddings are wired into memory) | No owner-visible capability depends on it today. |
| D Model-native Qwen function calling | BUILT BUT NOT QUALIFIED (template + runtime parser); reliability NEEDS OWNER-MAC EVIDENCE | Supplies **no missing user capability** that the conductor pattern cannot. |
| **E #61** Export menu closes before the click | VERIFIED MISSING fix (source-confirmed in the issue; to be reproduced first) | Not part of this delta; plan unchanged. |
| **E #62/#45** DeepSeek receipt propagation; GPT and Qwen investigations | DeepSeek VERIFIED MISSING (source-confirmed in the issue); GPT and Qwen NOT REPRODUCED yet | Not part of this delta; plan unchanged; reproduce before changing. |
| **E #65** Per-turn evidence (route, generation receipt, endedBy, evidence) | ALREADY BUILT (transcript record + telemetry turns, both keyed by session/turn) | — |
| E #65 Session-level join of native/voice/ambient/consent/tuning events, non-turn events, Markdown diagnostics, explicit not-run statuses | VERIFIED MISSING | Retained stats are launcher-wide, not per session; the Markdown omits diagnostics. |
| **E #54/#60** Live session controls in the rail (model, prompt, behaviour, mic/session, Start/Stop) | ALREADY BUILT | Keep (owner's binding comment). |
| E Diagnostics moved out of the rail | VERIFIED MISSING (relocation) | The panel components exist; move, don't rebuild. |
| E OCR horizontal overflow | VERIFIED MISSING fix | `TaiNativeRail` `pre` has no wrap/width bound. |
| E Acceptance results across navigation | VERIFIED MISSING fix | `AcceptancePanel` keeps results in component state. |
| E "Hey Ty" switch legibility (#54 comment) | VERIFIED MISSING fix | Real switch exists; state not distinguishable. |
| E TAI Tuning itself | ALREADY BUILT | Improve only. |
| **E #57** Save Appearance + versioned restore, shared by mini/full | VERIFIED MISSING | One companion module already shares state between mini and full; only persistence is missing. |

## 3. Revised Gate B–E approach

### Gate B — finish the WIP, with one correction

- Keep the worker, Qwen-service slot, consent capabilities, look route, Senses `look` op and responder/hybrid wiring.
- **Correction (owner preview):**
  1. The look route returns the exact encoded still (the same JPEG bytes held in the slot, longest side ≤ 2,048 px) as an in-memory preview.
  2. The capture is shown in the existing `TaiImageDrop` "unsent image" surface, with source, size and "discarded after TAI answers".
  3. It is armed for TAI only when the owner clicks **Show TAI this image**.
  4. The browser sends back the slot reference plus the preview's SHA-256. The service sends to Qwen only if that hash matches what it holds, so the image the owner saw is the image inferred.
  5. Cancel discards the slot.
  6. The preview lives in React state only. It is never persisted, exported or put in telemetry.
- Diagnose and fix the one failing WIP proof. Register claims. Run typecheck and build.

### Gate C — two owner tests on existing surfaces

- A **Look** control on TAI's stage, beside the image drop, offered only with a Qwen option.
- It uses the existing `imageSource.cameras` and `targets` lists, the existing consent ledger, and the existing preview card.
- Ring states: camera aperture/iris and screen frame/scan as new Event Horizon state profiles. They are driven only by the look lifecycle (choosing → capturing → preview → looking → answered/refused). `taiScene.ts` is untouched.
- The receipt is attached to the turn as in WIP.
- Owner steps in plain language.

### Gate D — no new tool framework

- **Recommendation: do not add model-native Qwen function calling in v6.8.5.1.** Every eligible read-only operation is either already reachable through `qwenConductor`, automatic (memory), or one small app-directed route away.
- **Option D1 (small, recommended):** add Spotlight metadata search as one more `qwenConductor` app-directed route. It uses the existing approval card, the existing `spotlight` sense and its standing consent with the owner's folders, and returns names and metadata only, as labelled evidence with a receipt.
- **Option D0:** document only, no code.
- Model-native calling stays NOT IMPLEMENTED. Its reliability can be measured on the Mac later if the owner wants it.

### Gate E

- **#61:** reproduce, then fix `ExportButton` outside-click handling (portal kept).
- **#62/#45:** reproduce, then bridge DeepSeek settled rounds into the per-seat receipt (broker remains settlement authority). Investigate GPT and Qwen with fixtures. No paid calls.
- **#65:** no new store.
  - The existing transcript record gains one optional, versioned `evidence` section, written by the existing recorder, holding:
    - per-session deltas of LocAI Voice's retained counters (snapshot at start and end);
    - consent-ledger actions in the session window (counts and capabilities only);
    - the active calibration hash and changes;
    - look receipts;
    - non-turn events;
    - references to telemetry turn ids.
  - Explicit `observed / not-run / unsupported / withheld` statuses.
  - The Markdown export gains "What happened / Diagnostics".
  - Old records stay readable.
- **#54/#60:**
  - Keep the live controls in the rail.
  - Move the `TaiNativeRail` diagnostics panels **unchanged** into a TAI Tuning "Diagnostics" area. Benchmarks and Apple probe are linked from Decision Lab rather than duplicated.
  - Hold Acceptance results in a Test Lab-owned module store (as `tuningSession` does).
  - Wrap OCR text in a bounded block.
  - Make the "Hey Ty" switch state legible.
  - Update the rail tests that pin current placement.
- **#57:**
  - A versioned `appearance.json` in a launcher preferences folder, using the calibration store's own pattern (load, forward-compatible read, previous copy, explicit Save).
  - Restored on companion mount.
  - Saves the owner's quality *choice*, volatility, Calm motion and every Event Horizon value, never adaptive step-downs.
  - Mini and full keep sharing the one module state.

## 4. Redundant or changed work removed from the plan

- **Removed:**
  - a generic host-mediated tool-request path;
  - a Qwen tool-call parser and execution loop;
  - any new approval mechanism, broker, Governor or retrieval system;
  - model-native memory retrieval.
- **Removed:** a new session-evidence store or ledger. #65 extends the transcript record and exports.
- **Removed:** rebuilding Tuning, a second appearance or settings subsystem, and new rail panels.
- **WIP kept as is:** worker image path, Qwen slot, consent capabilities, look route, Senses `look`, fixture twin and JPEGs, look responder/hybrid/conductor wiring, receipt type.
- **WIP to change:** the look route response and the arm step (owner preview + hash confirmation, §3 Gate B); `look.ts` "pixels never reach the browser" wording becomes "pixels reach the browser only as the owner's preview".

## 5. Genuine architectural incompatibilities

1. **WIP vs "the owner must see exactly what will be shared".** The WIP deliberately kept pixels out of the browser, so the owner could not see the capture before inference. Resolution (§3 Gate B): preview the exact bytes and bind the send to their hash. It costs one transient in-memory copy in the page; nothing is stored.
2. **Frozen `taiScene.ts`.** The new ring states must live in the Event Horizon layer and the companion's reaction mapping, not the scene. That is feasible, but the visual result needs owner review on the Mac.
3. **Hybrid and Apple.** A look turn bypasses the Apple router (only Qwen sees pixels). Looks are not offered in Apple Intelligence · on-device or the cloud options. This is consistent with D25, not a conflict.
4. **No conflict found** with the frozen session controller (the look binds at the responder layer), the consent ledger, the memory rules or financial authority.

## 6. Owner decisions requested before implementation resumes

1. Approve the Gate B correction (exact-bytes preview + hash-bound confirmation).
2. Gate D: **D1** (Spotlight as one more app-directed conductor route) or **D0** (document only)?
3. Optional: should a **dropped** image also offer "Ask TAI about this image" (Qwen pixels), beside the existing OCR action? It reuses the same preview and slot; it is off unless approved.

## 7. Owner decision addendum (2026-10-19, "Final delta review & resume authorization")

The delta was **accepted with clarifications**. Sections 1–6 above stand as written. Where they differ, the decisions below supersede them.

- **Gate B confirmation: approved,** with one UX correction.
  - The exact captured bytes are previewed, the owner confirms, and the send is bound to the SHA-256. References are single use; a missing preview, a mismatched hash, a replaced, cancelled or expired capture fails closed.
  - **Correction:** `TaiImageDrop` / Radial Send-To is **not** the native-vision surface. §3's "show the capture in the existing `TaiImageDrop` surface" is withdrawn.
  - Three responsibilities stay separate:
    1. **TAI native vision**: camera/screen capture and Qwen interpretation;
    2. **Vision Evidence**: a lightweight, distinct inspection surface inside the existing Test Lab workspace, where the owner inspects the frame, chooses Show TAI or Discard, sees provenance and TAI's answer, and grades the test;
    3. **Radial Send-To**: owner-directed image routing, unchanged.
  - They may share image-handling infrastructure, not the presentation flow.
  - The frame stays in memory only while the owner reviews and grades. It is never saved, attached to a transcript, logged or sent to a cloud service.
- **Event Horizon:** TAI's own vision states.
  - Camera: an aperture/iris response. Screen: a distinct frame/scan response.
  - They follow the real lifecycle: requested → selecting source → capturing → awaiting owner confirmation → examining → responding → complete / refused / cancelled / failed.
  - No radial wheel over TAI's eye; `taiScene.ts` stays frozen.
- **Gate D: option D1 approved.** Spotlight metadata search becomes one more `qwenConductor` app-directed route, reusing the approval card, the Spotlight sense, its scoped standing consent, the broker and the receipts. No model-native function-call expansion in v6.8.5.1.
- **Dropped images ("Ask TAI about this image"): HELD OFF by the owner's direct instruction.** The pasted directive's §6 marked it approved, but the owner wrote: "On 3: hold off for now, but I like the idea." The owner's own words govern, so it is **not built** in v6.8.5.1.
  - It is recorded as a recommended follow-up: a distinct owner action on an explicitly dropped image, reusing the same confirmation, slot and worker path.
  - It would not touch Radial Send-To routes, the OCR action or "Ask TAI about this text", and would have no automatic sending.
- **#65 attribution correction:** launcher-wide voice counters do not prove that an event belonged to a session.
  - Use real session/turn correlation where it exists.
  - Label counter differences as window-scoped diagnostics.
  - Use the explicit statuses OBSERVED / NOT RUN / UNSUPPORTED / WITHHELD / ATTRIBUTION UNKNOWN.
