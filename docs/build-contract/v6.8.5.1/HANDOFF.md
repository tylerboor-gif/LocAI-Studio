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
