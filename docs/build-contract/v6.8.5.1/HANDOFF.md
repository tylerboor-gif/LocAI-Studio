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
