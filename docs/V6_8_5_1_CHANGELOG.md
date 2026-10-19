# LocAI v6.8.5.1 changelog — TAI sees (one owner-approved image), and product cleanup

Status: ENGINEERING CANDIDATE / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED.

Version 6.8.5.1 continues from the v6.8.5 candidate (`0a557f3`) on `claude/modest-heisenberg-7qgcqn`. Scope is Chunk 1 (Gates A–F) of `docs/build-contract/v6.8.5.1/BUILD_PLAN.md`. Detail and test results for each gate are in `docs/build-contract/v6.8.5.1/HANDOFF.md`.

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

- **Vision Evidence** is a fold in Test Lab beside TAI's conversation: readiness, source, camera or window choice, question, exact frame, facts, Show/Discard, the answer and Yes/No grading into the acceptance record.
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
