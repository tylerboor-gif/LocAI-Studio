# LocAI v6.8.5.1 changelog — TAI sees (one owner-approved image), and product cleanup

Status: ENGINEERING CANDIDATE / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED.

Version 6.8.5.1 continues from qualified v6.8.5 (`0a557f3`). The corrective branch `codex/v6.8.5.1-owner-smoke-reissue` starts at exact Opus candidate `5caa29fc275d885444852cf9421609e1de9ed1f8`; Opus history is preserved. Scope is Chunk 1 (Gates A–F) of `docs/build-contract/v6.8.5.1/BUILD_PLAN.md`. Detail and test results for each gate are in `docs/build-contract/v6.8.5.1/HANDOFF.md`.

## Gate A — source and capability audit (`e1d03c0`), and the delta audit (`ebb8e78`)

- A capability matrix for the exact resident checkpoint: Qwen3.5-4B-MLX-4bit already carries a 24-layer vision tower. Vision needs no new model, download or resident process.
- The owner's corrective directive added a delta audit (`GATE_A_DELTA.md`). It reconciles every deliverable with infrastructure that already exists (conductor routes, approval cards, memory, transcript store, telemetry, TAI Tuning) so nothing is rebuilt. The owner's decisions are recorded in §7.

## Gate B — one owner-approved image reaches local Qwen (`d8297d0`)

- **Show TAI one image:** a camera frame or a screen/window capture, taken only when the owner asks.
  - LocAI Senses writes the capture into a private exchange folder; the launcher reads and deletes it at once.
  - The capture is held in a single-use, two-minute slot.
- **Exact preview first.** The owner sees the exact captured bytes. Qwen receives them only after "Show TAI this image", which binds the slot to the SHA-256 the page computed from what it showed. A different, expired or unconfirmed image is refused.
- **The worker checks the image:**
  - format (JPEG/PNG), size, decoded pixels and blankness;
  - a vision readiness check on the running model before the first image;
  - a memory budget.
  - The image is used for one turn and discarded. A path or URL is never accepted.
- **Receipts carry scalars only:** source, consent, sizes, image tokens, outcome and discard. Pixels never enter transcripts, telemetry or acceptance records.
- **Consent:** per-use `camera-look` (purpose `owner-look`) and `screen-look` grants. The generic native route cannot take a look.
- **Compatibility:** text turns are unchanged.

## Gate C — the two owner vision tests (#59) (`bbab56d`)

- **Vision Evidence** was originally a fold in Test Lab beside TAI's conversation (replaced by the bounded inspection sheet in this corrective reissue): readiness, source, camera or window choice, question, exact frame, facts, Show/Discard, the answer and Yes/No grading into the acceptance record.
  - It is separate from the image drop and Radial Send-To, and is never placed over TAI's eye.
- **TAI's Event Horizon vision states** follow the real lifecycle: requested → capturing → holding → examining → responding → done/failed.
  - Camera looks show a seven-blade aperture; screen looks show a frame and scan line.
  - Drawn in the horizon shader; `taiScene.ts` is unchanged.
- **Acceptance** gains a Vision loop: readiness, camera look and screen look. Acceptance results now survive navigation.
- The OCR result in the rail no longer overflows its card.

## Gate D — Spotlight file search in conversation (D1) (`e54a9cf`)

- A file-finding turn ("find my Nashville session file") raises the existing approval card. The name to look for is editable; the folders are the ones the owner armed and cannot be widened from the card.
- After approval, the existing Spotlight sense searches only the armed folders, and Qwen gets names and details as labelled evidence with a receipt. Contents are never read.
- Off, declined or an empty name: nothing runs, and TAI is told not to guess.
- No model-native tool calling was added. The model never calls a tool, and its output is never parsed as an instruction.

## Gate E — product cleanup

- **#61 Conversation export** (`f33f862`): choosing Markdown, Plain text or JSON in the shared export menu now downloads the file.
  - The menu stays portaled, so scrolling columns cannot clip it.
  - Keyboard access and focus return; the trigger is named "Export transcript".
  - Every press shows "Download started: <file>" or "Export failed: <reason>".
  - Markdown and text say when a seat failed, was skipped or stopped early.
- **#62 / #45 Roundtable seats** (`e625108`):
  - DeepSeek seats now carry the receipt the broker settled, aggregated across continuations without re-pricing.
  - Each turn holds its own tool calls, so a seat can no longer answer another seat's leftover call. That is one way to get "No tool call found for function call output with call_id …".
  - A tool continuation cut off at its output cap now reads as truncated.
- **#65 Session evidence** (`bd0a8ed`): every retained TAI conversation carries what happened, inside the existing transcript record and its exports ("What happened / Diagnostics" in Markdown).
  - The session's own lifecycle, turns, looks and turn-telemetry references are marked observed.
  - LocAI Voice's launcher-wide counters and consent rows are marked window-scoped (ATTRIBUTION UNKNOWN) and never presented as the session's own history.
  - Missing facts are said, never zero; audio and pixels are withheld.
  - Older conversations still open and say evidence was not recorded.
- **#54 / #60 The rail beside TAI** (`f87766b`):
  - The rail keeps what you use while talking to him.
  - The diagnostic panels moved to **TAI Tuning → Diagnostics**; Apple probe and benchmarks moved to **Decision Lab → Native capabilities**.
  - The "Hey Ty" and "Always on" switches now show their track and On/Off.
- **#57 Save appearance** (`9aaa8ac`):
  - Save TAI's look beside the visual controls. It is kept in `.locai/tai/preferences/appearance.json` and comes back after a restart, mini and full.
  - **TAI Tuning → Appearance** shows the save and can step back to the previous one.
  - A failed save says so.

## Gate F — closeout

- Version 6.8.5.1 (package, lockfile, `APP_VERSION`); a 6.8.5.1 release manifest blocking on all 17 permanent suites.
- LocAI Senses' camera permission text now tells the truth about owner-initiated looks.
- Owner smoke guide, issue register, cross-model handoff and the project documents updated.
- Stops at GATE F REVIEW HOLD for owner acceptance and independent qualification.

## Owner-smoke corrective reissue (2026-10-19)

- **Voice-first Look:** an ordinary supported Qwen/Apple voice request opens the existing one-still owner workflow. Current-worker readiness is checked/reused automatically, without switching to Qwen text or manually priming a model. After exact-preview SHA-256 approval, the original question goes through the same Qwen responder/controller and speech pipeline. Apple Intelligence receives no pixels. Opening the pane never opens a microphone.
- **Owned lifecycle:** request identity, abort signals and expiry guards reject late capture, confirmation and inference callbacks; repeated confirmation cannot double-submit. Stop, mode change, navigation, close and Discard clear source/preview and release the visual. Every capture still gets fresh bounded consent. Backend cancellation is requested, not falsely claimed complete. Text-mode Discard is a cancelled response rather than a failed session, so the next turn remains available.
- **Contained Vision Evidence / Look Results:** shared HubSheet/Overlay, fixed critical footer, independently scrolling large image/long-answer content, keyboard containment, Escape and focus return. TAI's allocated stage geometry is unchanged.
- **Sight choreography:** existing horizon shader gains a seven-blade iris, barrel/focus detail and capture-confirmed lock; screen circle-to-frame progression, schematic regions and attention appear only during approved-pixel examination. One-shot camera cue ends after capture. Reduced motion and mini/full state consistency are preserved; no extra renderer/animation loop or continuous recording. `taiScene.ts` is untouched.
- **#67 composer:** compact accessible help replaces the inserted status card; stable control slots and empty-placeholder sizing prevent ordinary typing from changing its structure. Multiline textarea remains bounded at 148px; drafts, dispatch, slash navigation and IME semantics remain existing authority.
- **#68 Diagnostics:** scoped readable metric cards and full-width reasons; real 202→building→finished/failed observation with one build POST, terminal/unmount cleanup and honest retry. No permanent build polling.
- **Conversation exports:** current, saved and reviewed TAI conversations share the existing Export conversation menu (Markdown/JSON) and existing download engine. Roundtable's owner-passed export path remains intact.
- **Actual in-app notes:** `src/pages/Releases.tsx` now covers v6.8.5 completion/qualification with Mac-native deferments and v6.8.5.1 implemented versus pending acceptance. Markdown and in-app status agree.

### Acceptance boundary

Owner-confirmed: real local Qwen vision readiness (~3.8 GB observed peak), native camera one-shot, exact preview; #61 Roundtable JSON download. The initial black frame was an intentionally covered lens. Required owner-Mac acceptance remains: webcam and screen approved inference → grounded answer in the supported voice conversation; corrected motion, containment and UI review. Linux deterministic/Chromium fixtures prove plumbing and geometry only. Independent qualification of this corrective source is **NOT RUN**; no full grid, paid call, baseline merge or release tag.
