# v6.8.5.1 — builder record (per gate)

Status: **ENGINEERING CANDIDATE IN PROGRESS / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED.**

Contract: `BUILD_PLAN.md` (verbatim). Branch `claude/modest-heisenberg-7qgcqn`. Baseline `main` = `0a557f3108c9a535645a1ad70fd67cb7c952b0c9` (v6.8.5), never changed by this build.

## Gate A — source and capability audit

- Start SHA `328affecb6382c893bbbbc32a6fabdd650e2c7fb` (baseline + the owner's D25 documentation commit, brought in by fast-forward; the D25 commit adds exactly one Constitution row).
- Audit: `GATE_A_AUDIT.md`. Result: exact-checkpoint image input is source-supported and its weights are already resident in the worker; on-Mac feasibility is still unproven, so Gate B ships a built-in vision readiness check that gates every look. No feature stopped.
- No source code changed at this gate. No tests needed.
- Pushed: `e1d03c009ef7d7ade0b4380213460e31f700b6ca`.

## Gate B — work in progress, paused (owner corrective directive, 2026-10-19)

- Pushed as WIP: `056091a39436c1cdaf9dd21d2d602f3de4636857`. Not a completed gate.
- Built so far, extending existing pathways only:
  - the worker's optional one-image request (bytes + hash, never a path or URL; Pillow decode with a decompression guard; 1,003,520-pixel cap; blank refusal; memory check; built-in vision readiness check on synthetic images);
  - the Qwen service's single-use two-minute slot, `/vision-check` and `/vision/discard`;
  - `camera-look` / `screen-look` per-use consent (purpose from the grant; `TAI_CAMERA_USE` stays false);
  - the launcher `/tai/native/look` route, the LocAI Senses `imageSource.look` op (Swift, not compiled here) and its fixture twin;
  - the browser `senses/look.ts`, a Qwen responder look turn, hybrid → Qwen on a look turn, and the conductor skipping keyword retrieval on a look turn.
- Focused test `tests/live-session/tai-qwen-vision.ts`: **10 of 11 PASS**. `v6851.b.a_blank_capture_is_never_shown_to_the_model` **FAILS** (undiagnosed, left as is at the pause).
- Typecheck (`tsc -b`) exit 0, re-run at the delta checkpoint.
- Not done: claim registration, owner preview, Look UI, ring states, Mac compile.

## Gate A delta — existing-infrastructure reconciliation (owner corrective directive)

- `GATE_A_DELTA.md`:
  - infrastructure map of the named files;
  - every B–E deliverable classified;
  - revised approach;
  - components reused;
  - work removed;
  - incompatibilities.
- Main conclusions:
  - Qwen's app-directed read-only retrieval (`qwenConductor` + shared approval card) and automatic memory recall already exist, so **no tool framework, parser or execution loop will be built**. Gate D becomes option D1 (Spotlight as one more conductor route) or D0 (document only).
  - #65 extends the existing transcript record and exports. #54 moves the existing rail panels into the existing TAI Tuning. #57 reuses the calibration store's file pattern.
  - One genuine incompatibility: the WIP never showed the owner the captured image. The proposed correction previews the exact bytes in the existing `TaiImageDrop` surface and binds the send to their hash.
- **STOPPED for owner review** (three decisions in `GATE_A_DELTA.md` §6). No further production implementation until the owner answers.

## Gate B — completed after the owner's resume authorization

- **Owner decisions** are recorded in `GATE_A_DELTA.md` §7: Vision Evidence is separate from `TaiImageDrop` / Radial Send-To; D1 approved; dropped-image Qwen looks held off.
- **RCA for the paused failing proof** (`…blank_capture…`): a real ordering bug, not a test problem.
  - `/tai/native/look` consulted the consent ledger before starting LocAI Senses. On a fresh launcher the camera policy (`TAI_CAMERA_USE`, reported in Senses' manifest) was still unknown, so the ledger correctly failed closed.
  - The route now starts Senses first, as `/tai/native/invoke` always did.
- **Owner preview and hash binding** (approved correction):
  - The look route returns the exact JPEG it holds as a preview, plus its SHA-256.
  - `POST /tai/local/vision/confirm {imageRef, sha256}` binds the slot to the hash the page computed from what it shows.
  - Generation requires `image: {ref, sha256}` on a confirmed slot with the same hash. An unconfirmed, mismatched, replaced or expired capture is refused and discarded.
  - `look.ts` adds `showCapture`, `confirmLook`, `previewSha256`, the lifecycle phases (selecting → capturing → confirming → armed → sending → examining → responding → answered / refused / failed / cancelled / discarded) and transient Vision Evidence (frame, question, answer, model provenance, receipt), dropped on Discard, the next capture or leaving Test Lab.
  - The responder moves to "examining" only when the worker reports the decoded frame, and to "responding" on first text.
- **LocAI Senses** resolves the image source inside its main-actor task (as `VisionModule` does).
- **Claims:** `docs/build-contract/V6_8_5_1_QUALIFICATION_CLAIM_DELTA.md` (eight `v6851.*` claims), registered in `planIntent.ts` (live-session) and parsed by `plan-intent.ts`.
- **Focused results:**

  | Check | Result |
  | --- | --- |
  | `tests/live-session/tai-qwen-vision.ts` | 15 of 15 proofs PASS |
  | Regression guards | `tai-senses` (camera-policy guard updated to name exactly the one new requester, `senses/look.ts`), `v684-qwen-runtime`, `tai-native-broker`, `tai-native-launcher`, `tai-persona-registry`, `tai-apple-brain`, `v684-qwen-conversation`, `v684-qwen-governor-tools`, `v684-local-text`, `tai-memory`, `plan-intent`: all PASS |
  | `npm run build` (version check + `tsc -b` + Vite) | exit 0 |

- **Native:** all 17 Swift files pass `swiftc -parse` with a Linux Swift 6.2.1 toolchain (scratch directory, not committed). CoreGraphics/ImageIO/AVFoundation type-checking and the app build are **NEEDS OWNER-MAC EVIDENCE** (`npm run tai:native-check`).
- **NEEDS OWNER-MAC EVIDENCE:** real MLX image inference on the M2 Pro / 16 GB (the vision readiness check's real result, latency, peak memory), camera and screen permissions, the camera indicator turning off.

## Gate C — the two owner vision tests: Vision Evidence and TAI's vision states

- **Vision Evidence** (`src/components/TaiVisionEvidence.tsx`): a distinct fold in TAI Companion's conversation column, under the composer.
  - It is never on the stage or over the Event Horizon, and is separate from `TaiImageDrop` / Radial Send-To.
  - It makes no launcher call until the owner opens it.
  - It explains why a look is unavailable: no session, Apple-only or cloud options, readiness not run or failed.
  - It runs the vision readiness check, lists cameras or windows/displays (existing `imageSource.cameras/targets`), and takes one capture.
  - It shows the exact frame with source, size, capture time, camera-stopped and SHA-256 prefix, then **Show TAI this image** or **Discard**.
  - The typed question goes through the real `controller.say`. "I'll ask out loud instead" arms the look for the next owner turn within two minutes.
  - After the answer it shows TAI's words, model and runtime, image tokens, memory budget and outcome. Owner Yes/No grading goes through the existing Acceptance checks.
  - A capture is discarded on Discard, a new capture, an ended session (if unsent) or leaving Test Lab.
- **Event Horizon** (`horizon/horizonBus.ts`, `horizonShader.ts`, `horizonCanvas.ts`): new `visionKind/visionStage` with `VISION_PROFILES`.
  - A seven-blade aperture/iris for the camera; corner brackets and a scan line for the screen. Both are drawn inside the photon ring and under it.
  - Stages: requested → capturing → holding → examining → responding → done/failed. The shutter fires only on capturing → holding.
  - Reduced motion: static, no sweep. Zero presence draws nothing.
  - `taiScene.ts` is untouched.
  - The host (Test Lab) reads `senses/look.ts` and passes TAI a pure `{kind, stage, note}` prop. `components/tai` stays free of transports (containment test `v681.tai.contained_no_authority`). The note also feeds "What TAI reacted to".
- **Acceptance:**
  - `src/utils/tai/acceptanceStore.ts` holds results for as long as LocAI is open. This is also the #54 "results lost on navigation" fix; the panel uses it.
  - New loop **Vision**: `vision-readiness` (synthetic images), `vision-camera-look` and `vision-screen-look` (read the latest finished look's scalars and ask the owner).
  - The OCR `pre` overflow (#54) is fixed at its cause: the grid column is bounded and the existing wrapping `tn-pre` class is reused.
- **Privacy correction found by the test:** a screen look's persisted receipt keeps only `window` or `display`, never the window title. The title stays transient in Vision Evidence and in Qwen's one-turn instruction.
- **Claims** `v6851.vision_evidence`, `v6851.vision_states` (mounted-ui). `v6851.owner_preview` is also proven there.
- **Focused results:**

  | Check | Result |
  | --- | --- |
  | `tests/mounted-ui/tai-vision-evidence.tsx` | 2/2 PASS |
  | `tai-qwen-vision` | 15/15 PASS |
  | Regression guards: `tai-native-rail`, `tai-tuning-workspace`, `v684-tai-stage`, `tai-companion` (after the containment correction), `v6835-horizon-lifecycle`, `tai-stabilization`, `v684-r1-usage-pacing`, `v684-r1-settings`, `native-capabilities-lab`, `plan-intent` | all PASS |
  | Typecheck | exit 0 |
  | `npm run build` | exit 0 |

- **Real-browser evidence:** the Event Horizon shader compiles and links in headless Chromium WebGL2 (SwiftShader). Nine states are rendered in `evidence/event-horizon-vision-states.png`. This is not the owner's GPU and not owner visual acceptance.
- **NEEDS OWNER-MAC EVIDENCE:** both real vision tests, the camera light, the look of the iris and scan on the owner's display, and Vision Evidence's layout on the owner's screen.

## Gate D — governed model capabilities (option D1, owner-approved)

- **Spotlight file search in conversation, app-directed:** one more `qwenConductor` branch, beside weather, Governor advice and LocAI source.
  - `senses/spotlight.ts` `fileSearchRequest()` notices a file-finding turn and proposes a name fragment. It is a proposal for the owner's card, never an execution.
  - The existing approval card (`TaiRetrievalApprovals`) shows the editable name and the armed folders, which are read-only there. Approve is disabled for an empty name.
  - The existing Spotlight sense runs through the launcher with no scopes from the browser: the consent ledger supplies and enforces the armed folders.
  - Evidence: names, paths, modified dates, sizes and kinds; contents are never read.
  - Off: no card, nothing searched, TAI says how to turn it on. Declined or empty: nothing searched.
  - The hybrid sends file-finding turns to Qwen, because the router has no file intent and its fast lane could otherwise keep them on Apple.
- **Not implemented, deliberately (owner decision D1 + delta audit):**
  - model-native Qwen function calling, a tool-call parser or an execution loop;
  - new Calendar, OCR, NaturalLanguage or memory tool calls (already reachable or automatic: see `GATE_A_DELTA.md` §2).
  - No model-native tools are offered to Qwen; the test asserts the request carries none.
- **Claim** `v6851.spotlight_conversation` (live-session + mounted-ui).
- **Focused results:**

  | Check | Result |
  | --- | --- |
  | `tai-spotlight-conductor.ts` | 5/5 PASS |
  | `tai-retrieval-approvals.tsx` | 1/1 PASS |
  | Regression guards: `v684-qwen-governor-tools`, `tai-telemetry-router`, `tai-apple-brain`, `tai-senses`, `v684-qwen-conversation`, `plan-intent` | PASS |
  | `npm run build` | exit 0 |

- **NEEDS OWNER-MAC EVIDENCE:** a real Spotlight search of the owner's folders from conversation.

## Gate E — product cleanup

### #61 Conversation export — fixed (`f33f862`)

- **Root cause:** the shared `ExportButton` menu is portaled to `document.body`, but its outside-press check only looked at the trigger's host. A press on a menu item was treated as outside, so `mousedown` unmounted the menu before the item's `click`, and no file was produced.
  - Reproduced by `tests/mounted-ui/export-button-portal.tsx`, which fails without the fix.
  - The portal is kept, so the menu is still not clipped by scrolling columns.
- **Fix:**
  - the outside-press check includes the menu;
  - focus goes to the first format on open and back to the trigger afterwards; arrow keys move between formats;
  - the trigger is named "Export transcript";
  - a visible "Download started: <file>" or "Export failed: <reason>" after each press;
  - Markdown and text say when a seat failed, was skipped or stopped early (JSON evidence unchanged).
- **Claim** `v6851.export_menu`. 3/3 PASS. Regression: `conversation-presentation-parity` PASS.
- **NEEDS OWNER-MAC EVIDENCE:** a real Chrome download from the Roundtable icon. The test DOM records the anchor click; it does not save a file.

### #62 / #45 Roundtable seat receipts and failed continuations (`e625108`)

- **DeepSeek receipt — source-confirmed and fixed.**
  - Every DeepSeek round already settled through the inference broker, but the turn never returned the settled receipt, so the seat had a cost and no receipt.
  - The sender now returns the broker-settled receipt objects: one request as is (with its economic request ID); several through the existing `combineBillingReceipts`.
  - No second price engine. The seat figure equals the wallet's settlement, and unknown usage stays unknown.
  - This covers Roundtable, Hub, Projects and Interact (they share the sender).
  - Tests: `tests/provider-wire/roundtable-seat-receipts.ts`, 3/3 PASS; it failed before the fix.
- **GPT `No tool call found for function call output with call_id …` — a mechanism reproduced and fixed. It is NOT proven to be the owner's cause.**
  - One `pendingToolCalls` ref was shared by Interact, Projects and every Roundtable and Hub seat.
  - The Roundtable keeps file tools attached on its last continuation (deliberately, so a seat can finish). A seat that asked again at the ceiling therefore left that call ID in the shared list.
  - The next Responses seat answered it under its own `previous_response_id`, which produces the exact provider message.
  - At the replayed provider edge (emulating the documented validation), a GPT-6.1 Sol seat that made no tool call failed with that message after a Grok seat hit its ceiling.
  - Fix: a turn-local call list. The leftover call is shown as "unavailable (tool ceiling)".
- **Qwen "answered without finishing its thought" — one candidate mechanism found; the cause is not established.**
  - The Roundtable's tool-continuation requests did not report their stop reason, so a continuation cut off at its output cap (`response.incomplete`) read as completed.
  - Continuations now report it, so such a seat is marked truncated. The existing single "continue from where you stopped" recovery then applies, broker-admitted under the Dollar Ceiling. **This is a behaviour change for owner review:** that recovery is a paid request the old code skipped in this case.
  - Qwen3.8-Max is on the same Responses path, so a Qwen seat at its ceiling would also have left a call behind.
  - The tool loop is bounded by the seat's tool-round setting (default 6); no unbounded loop was found.
- Tests: `tests/provider-wire/roundtable-tool-call-isolation.ts`, 3/3 PASS. The call_id and stop-reason proofs failed before the fix.
- Regression: 30 provider-wire, Hub-execution, Roundtable-mounted and surface-parity files that drive these senders, all PASS. No paid call was made.
- **Still needed (owner):** the sprint's JSON export (now possible with #61) or a trace, to confirm or rule out these mechanisms for the observed run. Cross-provider parity for Grok, Claude and Gemini was not re-qualified beyond the existing suites.

### #65 TAI session evidence in every retained conversation

- **What it extends:** the existing `TaiTranscriptRecord` (version 1) gains an optional `evidence` section (`locai-tai-session-evidence/1`). It is built by `src/utils/tai/sessionEvidence.ts` and attached by the existing recorder and history export. There is no new store, and the 8 MB / 32 MB caps, retention and deletion are unchanged.
- **Statuses, per the owner's attribution correction:**
  - **OBSERVED:** this session's own lifecycle events, its turns, its looks, and references to its turn telemetry (joined on `turnId` = reply `responseId`).
  - **ATTRIBUTION UNKNOWN:** LocAI Voice's launcher-wide barge-in and wake counters (end minus start of the session window), and consent-ledger rows inside the window. Both are labelled window-scoped diagnostics and never presented as per-session history.
  - **NOT RUN / UNSUPPORTED / UNAVAILABLE:** stated explicitly, never shown as zero.
  - **WITHHELD:** raw audio, pixels, handles and duplicated text.
- **When readings are taken:**
  - Streaming checkpoints carry local facts only and say the launcher readings are pending.
  - Stop, error and export collect the launcher readings, each with a 3-second ceiling.
  - Rehearsal (`fixture`) and typing-only (`text`) sessions read nothing from the launcher.
- **Old records:** load unchanged. Their Markdown says "Not recorded: … retained before session evidence existed (v6.8.5.1). Nothing here means zero."
- **Gaps found and covered:**
  - The session reducer drops `session.stopped.reason`; the evidence timeline keeps it.
  - Sessions with no turns are still not retained (existing rule), so their lifecycle is not archived.
- **Claim** `v6851.session_evidence`. `tests/storage-integrity/tai-session-evidence.ts` 4/4 PASS.
- **Regressions:** `v684-tai-transcripts`, `v684-r1-transcript-integrity` and 12 Test Lab mounted files PASS.
  - `tai-composer` first failed: my collection read the launcher in a rehearsal session. Fixed by making launcher reads mode-aware, then PASS.
- **NEEDS OWNER-MAC EVIDENCE:** the issue's qualification session on the Mac. It needs spoken replies, a false wake, an accepted wake, a rejected and a qualified barge-in, a cancellation, a tuning change and a sense check. Then compare the exported Markdown/JSON with the TAI Tuning live counters, after navigation and a restart.

### #54 / #60 Rail rehome, "Hey Ty" switch

- **Followed the owner's binding comment (2026-10-18 18:58Z):** live session controls stay beside TAI; experimental and historical panels move.
  - **Rail, unchanged:** TAI Companion's session settings (transport, prompts, behaviour, Start/Stop).
  - **Usage rail:** session usage, ambient listening and Always on, and a new short status line (`TaiRailStatus`: stall badge, Apple activity, a button to TAI Tuning · Diagnostics).
  - **TAI Tuning → Diagnostics (new, real area):** the whole previous rail stack, unchanged component by component:
    - stalls, Intelligence, TAI activity (turn rating), TAI memory;
    - Native apps, Telemetry data, Speed pass, Acceptance.
  - **Decision Lab → Native capabilities:** Apple probe and Benchmarks (model judgement). They have one home, not two.
  - The Tuning area nav is real now (Voice calibration · Diagnostics, with Appearance added for #57). Only the open area is mounted, and the chosen area survives Companion ↔ Tuning switching.
- **Already done earlier in this build:** acceptance results survive navigation and the OCR overflow is fixed (Gate C).
- **"Hey Ty" switch:** the checkbox had no visible track (`gp-switch-track` missing), so on/off never showed, and its invisible hit area sat over the label.
  - Both rail switches now draw the track and show an On/Off word; "Off" is the default.
  - The accessible name and hint text are unchanged.
- **Claim** `v6851.rail_rehome`: `tests/mounted-ui/tai-rail-rehome.tsx` 2/2 PASS.
- **Regressions:** 17 rail, Tuning, Decision Lab, Test Lab and ambient files PASS (`tai-native-rail`, `tai-tuning-workspace`, `tai-always-on-panel`, `app-root` and others).
- **Not done (out of the .1 cut, per the owner):** Gallery conversations library (#66); retiring duplicated readouts.
- **NEEDS OWNER-MAC EVIDENCE:** the rail and the Tuning Diagnostics layout in light/dark, pinned/unpinned and narrow/wide, and keyboard focus.

### #57 Save appearance

- **Control:** "Save appearance" sits beside TAI's existing visual controls (TAI Companion → Visualization & advanced graphics), with a visible state: not saved yet, saved, unsaved changes, or "Not saved: …".
- **What is saved:** render quality choice, volatility, Calm motion and every Event Horizon setting.
- **Never saved:** mode, session, adaptive slow-frame step-downs (scene-only, as before), the canvas guard or the system reduced-motion setting.
- **Store:** `scripts/tai-store/appearance.mjs` follows the calibration pattern.
  - One versioned file, `.locai/tai/preferences/appearance.json` (`locai-tai-appearance/1`), written atomically, with the previous save kept.
  - Routes: `GET` and `POST /tai/preferences/appearance` (`save`, `restore-previous`), guarded like the tuning route.
  - Reading tolerates other versions: unknown or wrong-typed fields are dropped and named, numbers clamped, and an unknown schema leaves the file untouched.
- **Restore without render-time requests:** `tai-composer` requires that opening Test Lab contacts nothing, so launch applies this browser's copy of the saved file (written only after the launcher confirmed a save). TAI Tuning → Appearance reads the file itself, refreshes the copy (after cleared site data or a port change), and offers "Restore previous save".
- **Containment:** the companion gained a pure schema in `horizon/horizonBus.ts` and a small look store (one snapshot for mini and full). Storage stays in the host (Test Lab); `taiScene.ts` is unchanged.
- **Claim** `v6851.saved_appearance`:
  - `tests/storage-integrity/tai-appearance-store.ts`: 3/3 PASS (store, launcher/companion range parity, routes).
  - `tests/mounted-ui/tai-appearance-save.tsx`: 2/2 PASS (save → restart → restored with no request; failed save; Tuning restore and step back).
- **Regressions:** 19 companion, horizon, stage, Test Lab, launcher and handoff files PASS.
- **NEEDS OWNER-MAC EVIDENCE:** the issue's acceptance steps 1–4 on the Mac, including a real LocAI restart and a later upgrade.

## Gate F — closeout: version 6.8.5.1, documents, receipts (GATE F REVIEW HOLD)

- **Version:** `package.json`, `package-lock.json` and `APP_VERSION` are 6.8.5.1 (`check-version` ✓).
  - A 6.8.5.1 release manifest blocks on all 17 permanent suites and lists the 11 new regression files.
  - The two bench handoff checks that pin the current version now say 6.8.5.1.
- **Camera permission text corrected:** LocAI Senses' `NSCameraUsageDescription` still said "TAI cannot use the camera in this version". After the owner-approved Gate B it now says the camera is used only when the owner asks (smoke or Vision Evidence), the owner sees the still before TAI does, it is discarded after one answer, and never in the background. `tai-native-build-stall` asserts the new wording.
  - Bundle versions stay `6.8.5` (Apple's three-integer format); the build report records LocAI 6.8.5.1.
- **Documents:**
  - `docs/V6_8_5_1_CHANGELOG.md`, `docs/V6_8_5_1_ISSUE_STATUS.md`, `docs/V6_8_5_1_OWNER_SMOKE.md` (plain-language Mac smoke).
  - `CROSS_MODEL_HANDOFF.md` (implementation and qualification handoff).
  - `BUILD_PLAN.md` builder addendum, `docs/LocAI_START_HERE.md`, BUILD_STATE/RESUME top sections, constitution §1 checkpoint and the D24 amendment.
  - Architecture, contracts and codemap entries.
- **Recommendation recorded, not built (owner hold):** "Ask TAI about this image" for dropped images (`GATE_A_DELTA.md` §7).

### Capability matrix at the candidate

| Capability | Built | Deterministic evidence | Owner Mac |
| --- | --- | --- | --- |
| Qwen sees one owner-approved camera frame | Yes | `tai-qwen-vision` 15/15, `tai-vision-evidence` 2/2 | NEEDS OWNER MAC |
| Qwen sees one owner-approved window or display | Yes | same | NEEDS OWNER MAC |
| Vision readiness check before any image | Yes | `tai-qwen-vision` | NEEDS OWNER MAC (real model) |
| Event Horizon aperture and scan states | Yes | `tai-vision-evidence`; headless WebGL2 compile and render | NEEDS OWNER MAC (display) |
| Spotlight from conversation (D1) | Yes | `tai-spotlight-conductor` 5/5, `tai-retrieval-approvals` 1/1 | NEEDS OWNER MAC |
| Model-native tool calling | No (D1) | n/a | n/a |
| Dropped-image questions | No (owner hold) | n/a | n/a |
| Export menu downloads (#61) | Fixed | `export-button-portal` 3/3 | NEEDS OWNER MAC (Chrome) |
| DeepSeek seat receipts (#62/#45) | Fixed | `roundtable-seat-receipts` 3/3 | provider-live NOT RUN |
| Per-turn tool calls; truncation reported (#62) | Fixed (mechanisms) | `roundtable-tool-call-isolation` 3/3 | owner's sprint cause NOT CONFIRMED |
| Session evidence in transcripts (#65) | Yes | `tai-session-evidence` 4/4 | NEEDS OWNER MAC (qualification session) |
| Rail rehome, legible switches (#54/#60) | Yes | `tai-rail-rehome` 2/2 | NEEDS OWNER MAC (layout) |
| Save appearance (#57) | Yes | `tai-appearance-store` 3/3, `tai-appearance-save` 2/2 | NEEDS OWNER MAC (restart and upgrade) |

### Final focused receipts (on 6.8.5.1)

| Check | Result |
| --- | --- |
| 11 new files | 43/43 proofs PASS, 11/11 files PASS |
| Version and handoff checks: `check-version`, `v6842-engineering-handoff`, `v6842-r1-engineering-handoff`, `owner-plan-authority`, `plan-intent`, `permanent-suites` | PASS |
| `tai-native-build-stall`, `tai-native-launcher` | PASS |
| `bench-integrity` suite run on its own (one suite, not the grid) | 19/19 files PASS |
| Typecheck · `npm run build` | exit 0 · exit 0 |
| Whole-source lint | inherited FAIL; no new findings in the files this build touched |
| 17-suite grid | NOT RUN (contract) |

**STOP.** This is the frozen engineering candidate for owner acceptance and separate independent qualification. Not merged, not released, and v6.8.5.2 not started.


## Owner-smoke corrective reissue — Gate 0 (2026-10-19)

- Corrective branch: `codex/v6.8.5.1-owner-smoke-reissue`, created from the exact owner-authorized Opus candidate `5caa29fc275d885444852cf9421609e1de9ed1f8`. It descends from qualified v6.8.5 `0a557f3108c9a535645a1ad70fd67cb7c952b0c9`. Original history, `main`, and Opus's branch are preserved.
- Origin GitHub access verified. The original builder branch now has one later documentation-only commit (`4165d0198047a91b77802f16bcf6032ac5f7ccbc`, HANDOFF only); the corrective source deliberately starts at the requested immutable SHA.
- Clean source before branch creation. Node v24.19.0, npm 11.9.0. Existing normal npm-ci dependencies retained: the candidate lockfile changes only the application version metadata versus the installed qualified baseline, not dependency versions or resolution. Native `onnxruntime-node` API loads; `ONNXRUNTIME_NODE_INSTALL` is unset. Browser/fixture evidence will remain distinct from Mac MLX/native acceptance. Version check passes (6.8.5.1).
- Owner authorization: `OWNER_SMOKE_REISSUE.md` (verbatim). Attached motion study preserved as **DESIGN REFERENCE ONLY** in `references/TAI_SIGHT_STATES.html`; never embedded as product runtime. Its two-canvas continuous-view implementation is not product authority: this build adapts its seven-blade iris/focus and frame/region choreography to the existing one-shot consent and horizon renderer.
- The named `LOCAI_DESIGN_SYSTEM.md` and `LOCAI_UI_UX_SKILL.md` are absent from the candidate and accessible checkout files. Existing LocAI controls, HubSheet/Overlay, export menus and CSS tokens provide the applicable source patterns; no replacement design system is introduced.
- Source-confirmed starting defects: Look cleanup is phase-limited; async capture/confirm/inference callbacks have no operation identity guard; source selection publishes a persistent visual; confirmation is below an unbounded inline preview; voice can consume an approved look but natural vision requests are not routed to that flow; readiness UI requires manual checking; diagnostic build refresh does not follow HTTP 202 through completion; conversational composer status changes its geometry.
- Engineering only. No full-grid qualification, native/provider-live calls, model download, paid calls, baseline merge or tag. Next: Gate 1 lifecycle/voice correction.

### Corrective Gate 1 — owned, voice-first Looks

- `look.ts` now gives every operation an identity and abort signal. Capture/confirm/progress/completion must still own that identity; a discarded, expired or superseded frame cannot arm or publish a late answer. Duplicate confirmation fails closed. Readiness consults the canonical current worker, reuses its evidence, and only runs the synthetic probe when missing. No client-side permanent readiness cache.
- Supported Qwen voice requests (including hybrid routing) now enter the existing one-shot owner workflow before model inference. After preview approval, the original question uses the same controller/Qwen responder/Apple speech pipeline. Opening Look does not activate the microphone; the explicit local-voice Start action uses the existing session start. Text remains an intentional eligible route.
- Native Look fetch abort reaches the existing supervisor cancellation path; the launcher drops late native bytes before creating a model slot. Session Stop/mode epoch/navigation clear all Look phases, including source selection and pending capture/inference. Cancellation does not claim backend completion; image-discard receipts stay unverified until actual worker evidence.
- Vision entry now opens the shared HubSheet/Overlay; its fixed footer keeps Show TAI and Discard reachable, independent of preview/response scrolling. Closing it ends the Look. Focus restoration comes from HubSheet; keyboard traversal remains within the dialog. This initial containment work overlaps Gate 2; visual choreography and real-browser verification follow there.
- Targeted uncached files PASS: `live-session/tai-qwen-vision.ts` (original real launcher/worker-fixture guards plus operation races, expiry, readiness reuse and cancelled-response proof), `live-session/v684-qwen-conversation.ts` (real shared speech fixture/controller, voice request → approved reference → heard answer with no text priming), `mounted-ui/tai-vision-evidence.tsx` (capture/hash approval/answer/grading/privacy preserved in the bounded sheet). Production typecheck PASS. Receipts outside checkout: `/workspace/artifacts/LocAI-v6.8.5.1-owner-smoke-reissue/gate-1/`.
- Two initial mounted test attempts failed on the obsolete inline-fold/manual-readiness expectations and a linkedom fieldset property; corrected expectations preserve the actual no-capture-before-session and lazy-read guarantees. Original failure logs remain outside source; final `mounted-vision-r3` passes. No owner-Mac semantic or visual PASS claimed.

### Corrective Gate 2 — contained evidence and sight choreography

- Extended the existing horizon bus/shader/canvas: seven lit iris planes, etched barrel/focus scale, bounded damped focus correction, confirmed-capture lock pulse, and one-shot privacy tally; screen circle-to-frame morph, perspective grid, progressive schematic regions and examination attention. Schematic regions indicate processing, not model-detected bounding boxes. Screen examination begins only after approved pixels are decoded; capture/source selection never pretends to scan an unseen image.
- Requested, selecting, capturing, holding for approval, armed, sending, examining, responding, done, refused, cancelled and failed remain distinct host stages. Every terminal path releases the horizon. Reduced motion removes hunt/scan/attention movement. Existing quality/adaptive cadence and resource ownership remain intact.
- Compositing RCA: the background horizon is behind the neural renderer, so its opaque iris was washed out by the neural glow. The same horizon frame now clips the existing neural host to the aperture opening while camera sight is present, and removes that clip on release/detach. `taiScene.ts` is untouched; no extra canvas/renderer/RAF. The existing mini sprite receives the same camera/screen state on change (no continuous mini scanning loop).
- The existing HubSheet now accepts a scoped presentation class (no shared behavioral change). Vision uses its bounded side-sheet variant, independently scrolling body, fixed critical footer, Escape and restored focus, keyboard containment. Capture controls collapse once a frame exists instead of becoming disabled gray bars. TAI's layout allocation is unchanged.
- Mounted vision/phase tests PASS (`gate-2/mounted-vision-final`). Tests now assert that the newly distinct armed/sending states precede decoded-pixel examination, privacy indication ends after capture, screen scanning cannot precede inference, and all terminal paths release. Original failed intermediate receipts are retained. Production build PASS (same pre-existing chunk/import warnings).
- Actual Chromium/production React/CSS/WebGL2 visual harness (scripted launcher, isolated browser data): confirmation actions in viewport at 1440×900, 1000×800 and 760×850; no panel horizontal overflow; opening it changes stage height by <=1 px; long response contained; Escape restores trigger focus; light/dark and reduced-motion render; shader compiles without fallback. Reference HTML was also executed and inspected. External harness/screenshots/receipts: `/workspace/artifacts/LocAI-v6.8.5.1-owner-smoke-reissue/browser/`. These are Linux browser/fixture checks, not Mac GPU, camera, MLX or owner visual acceptance.
- The prototype's continuous held live view and optional window-reaching frame are not introduced: this is still one still with no recording and no ongoing camera cue while inspecting its preview. Owner acceptance of choreography remains pending.

### Corrective Gate 3 — composer, Diagnostics and export consistency

- Composer RCA confirmed: ordinary text inserted the conversational help paragraph into the inherited preview card. The quick composer now keeps help in accessible description/title, reserves its destination control slot and primary-button width, and retains dispatch, IME, keyboard, drafts and slash navigation. A real-browser narrow check also caught placeholder-driven empty textarea growth; explicit 36px empty sizing and fixed field sizing remove that height difference. Intentional multiline growth remains capped at 148px.
- Diagnostics RCA confirmed: the inherited two-column `dl` and auto-fill rail grid crushed labels and activity reasons. Scoped full-width folds, responsive metric cards and full-width reason rows provide hierarchy without changing telemetry or controls. At 760px the existing two pinned global rails leave only 148px for any workspace; the narrow diagnostic inspection uses the existing Unpin control. This reissue does not redesign the global shell. Wide/1000px pinned inspections are readable.
- Native build RCA confirmed: HTTP 202 means accepted/start. The existing panel now guards duplicate build POSTs, observes canonical status only while building, stops after terminal/unmount, displays actual success/failure, and supports honest status retry. Optional receipt-read failure no longer hides a valid build status.
- Current, saved-row and reviewed TAI transcripts now reuse the existing portaled ExportButton menu, with Markdown/JSON inside it and the original transcript download engine/content. Roundtable's successful mousedown/portal interaction is preserved. Errors are visible, with focus returned to the trigger.
- Focused uncached PASS: `export-button-portal`, `tai-composer`, `tai-rail-rehome` (202→building→finished and failed, no duplicate POST, no terminal/unmounted polling), `v684-r1-settings`, `v684-tai-stage`. An initial stage test retained an obsolete native-select expectation; its valid session/format/download assertions now exercise the shared menu; failure and corrected receipts both retained. Gate 3 typecheck PASS. Receipts: external `gate-3/`; browser artifacts under `browser/`.
- Gate 4 will freeze the source after preserved regression checks, accurate in-app release notes and owner acceptance/handoff updates. No full grid or owner-Mac PASS claimed.

### Corrective Gate 4 — regression and release-note closure

- Actual in-app release notes now cover v6.8.5 completion, its 291/291 independent qualification and owner-accepted deferred native verification, plus the implemented v6.8.5.1 candidate and remaining owner-Mac semantic/visual checks. Markdown changelogs, owner-smoke guide, issue register and cross-model handoff carry the same distinctions. No historical qualification receipt was edited.
- Added mounted source-selection Stop and pending-capture Stop/late-response assertions to the existing vision test. The real controller clears both operations with no residual frame or aperture. Voice-first controller proof, launcher/worker image validation, exact hash binding, repeat/denial/blank/expiry behavior and no pixel persistence remain covered.
- Final visual geometry review found that percentage-based iris clipping would stretch its opening on a rectangular host. The same host clip now uses the shorter-side pixel radius used by the existing renderer/horizon on both axes. No TaiScene edit, new renderer or loop.
- Focused preserved regressions PASS: local Qwen text/voice + image flow, Apple/hybrid route, native broker/launcher/senses, Spotlight/retrieval approvals, transcript/session evidence stores, appearance store/save, companion/mini stabilization, Tuning, Roundtable receipt/tool isolation and canonical cost authority. Current checks and final receipts are indexed in the corrective evidence directory at closeout. No full suite grid was run.
- Two closeout assertions initially failed: the in-app candidate badge used a new wording instead of its established status, and the new BUILD_STATE top section omitted an explicit review-hold label. Corrected truthful source/document labels; test assertions unchanged. Both original failed logs and passing reruns remain in the evidence. Whole-source lint remains inherited FAIL; this build does not claim lint PASS.
- Final boundary: ENGINEERING CANDIDATE / GATE F REVIEW HOLD / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED. Owner next: approved webcam/screen grounded spoken answers and revised visuals/UI. Luna later, only after acceptance and separate authorization. Preserved v6.8.5 ambient/LogicPro/Always-on deferments and related observations are not turned into passes.

#### Gate 4 final cancellation/metadata review

- Review of the real local text adapter found that a Look-owned AbortError (Discard while generating) did not set the adapter job's own signal, so it emitted a session error. The existing Apple speech adapter already recognizes AbortError as cancellation. Local text now applies the same minimal classification and emits `response.cancelled`; the controller/reducer are unchanged. Focused real Qwen responder → text adapter → shared controller proof passes: partial Look → Discard → cancelled delivery/no late suffix → next non-image turn in the same session. The first new test used null for the optional absent error; corrected it to the actual undefined contract, preserving the failed receipt.
- A historical handoff integrity check additionally required explicit v6.8.4.3 lineage in the current top section. Restored the truthful v6.8.4.3 → qualified v6.8.5 → v6.8.5.1 lineage in BUILD_STATE/RESUME; preserved historical suffix bytes and every financial-authority hash. The check passes; no test edit.
- This follow-up supersedes the provisional Gate 4 source freeze `1d4c4fc` only for the one-line text cancellation classification and its regression. Browser rendering and all other runtime source are unchanged. Final source SHA/fingerprint and receipt index are recorded in the evidence closeout; no independent qualification claim.

#### Corrective engineering delivery receipt (Gate 4)

- Frozen product source: `d5bb8803d86953ac4b2d50d59f66793643d4e0a8`; tree `c7172d4c57daa8f28b28cb4ce9029d3667a55129`. Gate 4 evidence closeout is documentation-only.
- Non-documentation fingerprint: `f218444ba33fbdf908189fa326a125e809d262522b0323b581de847cad140bd3` (1,227 tracked non-documentation entries; exact algorithm/list in `evidence/owner-smoke-reissue/reports/gate-4/final-source/`). Verify this unchanged after closeout.
- **29 distinct selected engineering files: latest results PASS**, each executed uncached. This is not a grid result: original failures/reruns, actual source commits/dirty flags/tree hashes and raw stdout/stderr are retained verbatim. Final source version/typecheck/build exit0. Current blocking claim/manifest checks PASS. No financial golden edits, new prices, dependency/version change, paid call or native model download. `taiScene.ts`, session controller, consent authority, package/lockfile and durable budget unchanged from Opus; frozen authority-hash check PASS.
- Durable checked-in receipt index, root-cause/changed-file summary, checksums, source manifest, complete focused raw logs and actual Chromium/reference screenshots: [`evidence/owner-smoke-reissue/README.md`](evidence/owner-smoke-reissue/README.md). Includes camera/screen comparison, light/reduced motion, bounded wide/narrow confirmation, long answer, composer/Diagnostics/export views. Intermediate test and harness failures remain recorded, never converted to historical passes.
- Baseline/main verified unchanged at `0a557f3108c9a535645a1ad70fd67cb7c952b0c9`. Every tracked historical qualification/artifact path is unchanged from the authorized Opus parent. No branch rewritten, no merge/tag/release.
- **STOP for owner acceptance.** Engineering candidate ready for the focused Mac smoke guide. Grounded approved webcam/screen answers through the normal voice conversation and revised visuals remain REQUIRED OWNER ACCEPTANCE. Luna's independent qualification requires separate authorization. Existing owner passes and v6.8.5 deferred verification remain as recorded.
