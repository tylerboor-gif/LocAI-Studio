# v6.8.5.1 permanent qualification claim mapping

Engineering claims for the v6.8.5.1 candidate (surface integrity, conversation evidence and native multimodal intelligence), added gate by gate. Deterministic evidence runs against fixture twins: the LocAI Senses twin, the production Qwen worker HTTP server with its explicit fixture runtime, and the production browser modules. It does not settle anything only the owner's Mac can show: the native Swift compile, real MLX image inference on the M2 Pro / 16 GB, camera and screen permissions, visual presentation or owner acceptance. Prior release declarations and historical receipts are unchanged.

```yaml
release: "6.8.5.1"
schema: "locai-build-claims-v1"
claims:
  - id: v6851.qwen_image_input
    required: true
    evidence: [production-behavior]
  - id: v6851.image_exchange
    required: true
    evidence: [production-behavior]
  - id: v6851.vision_readiness
    required: true
    evidence: [production-behavior]
  - id: v6851.look_consent
    required: true
    evidence: [production-behavior]
  - id: v6851.owner_preview
    required: true
    evidence: [production-behavior]
  - id: v6851.look_provenance
    required: true
    evidence: [production-behavior]
  - id: v6851.look_routing
    required: true
    evidence: [production-behavior]
  - id: v6851.text_compat
    required: true
    evidence: [production-behavior]
  - id: v6851.vision_evidence
    required: true
    evidence: [production-mount]
  - id: v6851.vision_states
    required: true
    evidence: [production-behavior]
  - id: v6851.spotlight_conversation
    required: true
    evidence: [production-behavior]
  - id: v6851.export_menu
    required: true
    evidence: [production-mount]
  - id: v6851.seat_receipts
    required: true
    evidence: [production-behavior]
  - id: v6851.tool_call_isolation
    required: true
    evidence: [production-behavior]
  - id: v6851.session_evidence
    required: true
    evidence: [production-behavior]
  - id: v6851.rail_rehome
    required: true
    evidence: [production-mount]
  - id: v6851.saved_appearance
    required: true
    evidence: [production-behavior]
```

**Gate B (one owner-approved image reaches local Qwen).** Evidence: `tests/live-session/tai-qwen-vision.ts`.

- `v6851.qwen_image_input`: the worker accepts at most one image per request, as bytes with a declared format, source and SHA-256. It never accepts a path or URL. It decodes with Pillow under a decompression guard, caps the image at 1,003,520 pixels (about 980 image tokens within the 16K budget), refuses a blank capture before inference and checks memory headroom. Only a decoded `PIL.Image` reaches mlx-vlm; the decoded image is released when the answer ends.
- `v6851.image_exchange`: LocAI Senses writes the capture into the 0700 exchange directory, and the launcher reads and deletes it at once. It is held in the Qwen service's single-use, two-minute slot and zeroed when sent, expired, replaced, discarded or when the worker stops.
- `v6851.vision_readiness`: no capture is taken and no image is accepted until the running model has passed its vision readiness check. The check uses two synthetic images: a known answer and a blank-image hallucination control.
- `v6851.look_consent`: camera and screen looks need their own per-use grants (`camera-look` with purpose `owner-look` taken from the grant; `screen-look`). The generic invoke route cannot take a look. `TAI_CAMERA_USE` stays false, and denied permission or a missing camera captures nothing.
- `v6851.owner_preview`: the owner sees the exact captured bytes. Qwen receives them only after "Show TAI this image", which binds the slot to the SHA-256 the page computed from what it showed. An unconfirmed, mismatched, replaced or expired capture fails closed and is discarded.
- `v6851.look_provenance`: each look turn's receipt carries scalars only (source, consent, sizes, image tokens, blankness, memory budget, outcome, discard); refusals are said truthfully by the host and never as a model answer.
- `v6851.look_routing`: a look turn goes to Qwen in the hybrid option (Apple's model cannot see pixels). Looks are offered only in the Qwen options, never in Apple Intelligence or the cloud voices.
- `v6851.text_compat`: text turns produce the same request and event sequence as v6.8.5, before and after a look.

Not established by any of the above: real image inference on the owner's M2 Pro / 16 GB, its latency and memory, the answer quality for the two owner tests, or the LocAI Senses compile on macOS 26.5.2. All of these are **NEEDS OWNER-MAC EVIDENCE**.

**Gate C (the two owner vision tests, Vision Evidence and TAI's vision states).** Evidence: `tests/mounted-ui/tai-vision-evidence.tsx`, plus a headless-Chromium WebGL2 compile and render of the Event Horizon shader (`docs/build-contract/v6.8.5.1/evidence/event-horizon-vision-states.png`, SwiftShader, not the owner's GPU).

- `v6851.vision_evidence`: Vision Evidence is its own fold beside TAI's conversation. It is never on the stage or over the Event Horizon, and is separate from the image drop and Radial Send-To.
  - Rendering Test Lab reads nothing for vision; opening the fold is the first read.
  - It says why a look is unavailable (no session, an option that cannot see, readiness not run or failed).
  - It takes one capture under a per-use grant and shows the exact frame.
  - Only "Show TAI this image" confirms the hash and sends the question through the real session controller.
  - It shows TAI's answer, the model and runtime, image tokens and the outcome.
  - Grading writes a Vision acceptance record with scalars only.
  - The transcript keeps the answer and the scalar receipt, never pixels. Discard, an ended session and leaving Test Lab drop an unsent capture.
- `v6851.vision_states`: TAI's Event Horizon shows a camera aperture/iris or a screen frame and scan inside the photon ring, driven only by the look lifecycle:
  - requested → capturing → holding (owner deciding) → examining (only once Qwen has the frame) → responding → done/failed;
  - the shutter fires only when a capture has come back;
  - reduced motion draws the frame without a sweep;
  - zero presence draws nothing, so every other state is unchanged;
  - `taiScene.ts` is untouched.

Owner-Mac only: the two real vision tests (camera "what am I holding?", screen "what's wrong?"), the camera light, the look of the iris and scan on the owner's display, and TAI's answer quality.

**Gate D (option D1, owner-approved): Spotlight in conversation, app-directed.** Evidence: `tests/live-session/tai-spotlight-conductor.ts`.

- `v6851.spotlight_conversation`: a file-finding turn is noticed by the host (`fileSearchRequest`) and handled like the existing `qwenConductor` routes.
  - The shared approval card shows the proposed name (editable) and the armed folders (not editable).
  - On approval the existing Spotlight sense runs through the launcher, and the consent ledger supplies and enforces exactly the armed folders. A card edit cannot widen them.
  - Qwen receives names and details as labelled evidence with a receipt.
  - Off (no folders armed), declined or an empty name: nothing runs and TAI is told not to guess. No card is raised when nothing could run.
  - The hybrid sends file-finding turns to Qwen.
  - No model-native tools are offered to Qwen, and no model output is parsed as an instruction.

**Not implemented (decision with evidence):** model-native Qwen function calling. The template and runtime support it, but its reliability on the four-bit checkpoint is unmeasured, and the delta audit found no user capability it would add beyond the app-directed routes:
- weather, Governor advice, LocAI source and Spotlight already run through `qwenConductor`;
- memory recall is automatic;
- the calendar is read by the hybrid when armed.

**Gate E (product cleanup).** Evidence: `tests/mounted-ui/export-button-portal.tsx`, `tests/provider-wire/roundtable-seat-receipts.ts`, `tests/provider-wire/roundtable-tool-call-isolation.ts`, `tests/storage-integrity/tai-session-evidence.ts`, `tests/mounted-ui/tai-rail-rehome.tsx`, `tests/storage-integrity/tai-appearance-store.ts`, `tests/mounted-ui/tai-appearance-save.tsx`.

- `v6851.export_menu` (#61): the shared export menu stays portaled to `document.body`, and its outside-press check now includes the menu.
  - Pressing a menu item (mousedown, then click) produces exactly one file and then closes the menu. Before the fix, mousedown unmounted the item first and no file was produced.
  - Escape and an outside press still dismiss it without a download. Focus goes to the first format on open and back to the trigger afterwards. Arrow keys move between formats.
  - The trigger is named "Export transcript" even in its compact icon form.
  - Every press shows its outcome: "Download started: <file>" (the file was handed to the browser) or "Export failed: <reason>". A failure no longer looks like success.
  - A multi-seat Roundtable keeps every participant in all three formats. JSON keeps the receipts, failures and warnings. Markdown and text now say when a seat failed, was skipped or stopped early, instead of showing a bare "(empty)".
  - Not established: a real Chrome download on the owner's Mac. The test DOM records the anchor click.
- `v6851.seat_receipts` (#62/#45): a DeepSeek seat (Roundtable, Hub, Projects, Interact) now carries the receipt the broker already settled for it.
  - One request: that request's own receipt, with its economic request identity.
  - Several requests (tool continuations and the forced terminal answer): the shared `combineBillingReceipts` aggregate. Fresh and cached input are kept, and the source names the request and continuation count.
  - Nothing is priced twice. The seat's figure equals what the broker settled in the wallet.
  - A round with no usage keeps the aggregate unknown, with no dollar figure (not $0).
  - Before the fix, the seat received a cost and no receipt, so the transcript had no expandable receipt.
- `v6851.tool_call_isolation` (#62): each turn holds its own tool calls.
  - Interact, Projects and every Roundtable and Hub seat used to share one call list.
  - The Roundtable keeps file tools on its last continuation, so a seat that asked again at its ceiling left that call in the shared list. The next Responses seat then answered it under its own `previous_response_id`, which is the exact provider error "No tool call found for function call output with call_id …". Reproduced with the replayed provider edge before the fix: a GPT seat that made no tool call failed with that message.
  - The leftover call is now shown as "unavailable (tool ceiling)" and dropped.
  - A tool continuation now reports its own stop reason. A continuation cut off at its output cap reads as truncated, not completed, so the existing single "continue" recovery applies under the Dollar Ceiling.
  - Not established: that these mechanisms are what happened in the owner's sprint. That needs the run's export or trace, now that #61 is fixed. No paid call was made.
- `v6851.session_evidence` (#65): each retained TAI conversation carries a versioned `evidence` section (`locai-tai-session-evidence/1`) inside the existing transcript record. There is no new store. The Markdown export gains a "What happened / Diagnostics" section, and the JSON export carries the evidence as-is.
  - **OBSERVED** (this session's own facts): the lifecycle timeline (requested, permission, connected with formats, mic, interruptions, cancellations, errors, recovery, stop with its reason; bounded to 200 events), turn tallies, looks, and references to this session's turn telemetry. Telemetry is joined on `turnId`, with its text referenced rather than copied.
  - **ATTRIBUTION UNKNOWN** (window-scoped diagnostics): LocAI Voice's launcher-wide barge-in and wake counters, differenced from session start to collection, and consent-ledger rows inside the window. They are never presented as this session's own wake, rejection or interruption history.
  - **NOT RUN / UNSUPPORTED / UNAVAILABLE**: said explicitly when there was no start reading, the mode is unsupported, the legacy helper is in use, the launcher restarted or a read failed. A missing value never becomes zero.
  - **WITHHELD**: raw audio, pixels, handles and duplicated text.
  - Rehearsal and typing-only sessions make no launcher reads.
  - Records retained before v6.8.5.1 load unchanged, and their exports say evidence was not recorded.
  - Not established: a live voice session on the owner's Mac (the issue's qualification script). Launcher reads are injected in the test.
- `v6851.rail_rehome` (#54/#60): the rail beside TAI keeps what is used while talking to him. TAI Companion's session settings (transport, prompts, behaviour, Start/Stop) are unchanged, and the usage rail keeps session usage, ambient listening and Always on, plus a short native status line (stall badge, Apple activity, links).
  - The diagnostics stack moved unchanged into a real **Diagnostics** area of the existing TAI Tuning workspace: stalls, intelligence, activity, memory, native apps, telemetry data, speed pass and acceptance. Acceptance results already survive navigation (Gate C).
  - Apple probe and benchmarks (model judgement) moved to Decision Lab → Native capabilities. They have one home, not two.
  - Only the open Tuning area is mounted, and folds read only when opened. The chosen area survives Companion ↔ Tuning switching.
  - The "Hey Ty" and "Always on" switches now draw their track and show an On/Off word. Before, the checkbox was invisible over the label text.
  - Not established: the owner's Mac layout in light/dark, pinned/unpinned and narrow/wide.
- `v6851.saved_appearance` (#57): **Save appearance** sits beside TAI's visual controls, with a visible saved / unsaved / not-saved-yet state and an explicit failure ("Not saved: …").
  - **What is saved:** the render quality choice, volatility, Calm motion and every Event Horizon setting. Nothing else: no mode, session, adaptive step-down, canvas fallback or reduced-motion system setting.
  - **Where:** the launcher's versioned file `.locai/tai/preferences/appearance.json` (`locai-tai-appearance/1`). It follows the calibration pattern: atomic write, previous save kept, one step back.
  - **Reading is forgiving:** unknown or wrong-typed fields are dropped and named, numbers are clamped, the rest is kept, and an unknown schema leaves the file untouched. The launcher's ranges equal the companion's control ranges (test).
  - **Restore on launch:** this browser's copy of the saved file is applied, so rendering Test Lab still contacts nothing.
  - **TAI Tuning → Appearance** reads the file, brings the copy up to date (restoring after cleared site data or a port change) and restores the previous save.
  - Mini and full TAI share one look store.
  - Not established: a real restart and upgrade on the owner's Mac, or the look on the owner's display.
