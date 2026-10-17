# LocAI v6.8.5 handoff — TAI native nervous system

Status: ENGINEERING CANDIDATE IN PROGRESS / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED.

- **Branch:** `claude/gallant-volta-kh743c`
- **Starting baseline (`origin/main`):** `de3a459fedb370fd32a548bbc31a0e2fc594ea8b` (v6.8.4.3). Never pushed to, merged into or changed.
- **Inputs commit:** `4c5ed2c` from `v6.8.5-inputs` (this plan and the Gate D patch), fast-forwarded.
- **Version:** 6.8.5.
- **Cloud builder environment:** Linux, Node 22.22.0 (`node:sqlite` loads with the experimental warning), no Swift toolchain, so no `swiftc -parse` is possible here; Swift is compiled only on the owner's Mac. Dependencies installed with `npm ci --ignore-scripts` because the `onnxruntime-node` install script's binary download is cut off by the network proxy; no test used ONNX.

## Baseline measurements on main (before any v6.8.5 change)

| Check | Result |
| --- | --- |
| Whole-source lint (`eslint src`) | FAIL, 295 errors / 194 warnings (same as the last v6.8.4.3 measurement). v6.8.5 adds none. |
| `git apply --check` of the Gate D patch | Refused: the patch is already applied (see M0) |

## Owner toolchain (owner step 1, October 17, 2026)

macOS 26.5.2 (25F84); Command Line Tools only; Swift 6.3.3 (swiftlang-6.3.3.1.3), target arm64-apple-macosx26.0; macOS SDK 26.5 with FoundationModels, Speech, Vision, NaturalLanguage, EventKit, ScreenCaptureKit; Apple model probe compiled and reported `available`; Node 24.14.0 with `node:sqlite`; no code-signing identities yet (owner step 2 pending).

## M0 — Land Gate D and record decisions

**Finding and decision (recorded, not a stop).** The plan expected `main` without Gate D. In fact `main` already carries it: commit `bd8cd93` ("import owner-supplied remote Gate D lane") is this exact patch. Applying the patch to `bd8cd93~1` and comparing with `bd8cd93` shows all 17 patched files byte-identical; `bd8cd93` additionally touched four bookkeeping documents. Gate D was then integrated further by `a367cde` (coordinator, recoverable publishing) and `25eb126` (Gate III tests). So `git apply --check` refuses because the change is already present, not because the source drifted. The plan's stop rule exists to keep an unverified patch off unexpected source; verifying the patch is already landed byte-for-byte satisfies its purpose, so M0 continued (the owner asked builders to take the default and record why rather than stop between owner stop points). Re-applying is impossible and would be wrong. The original patch's direct `/heal/remote-*` routes were later replaced by `POST /github/remote`; the D4 tests target the integrated code.

**D4 tests.** `tests/work-queue/gate-d4-adversarial.ts` names each of the twelve D4 cases from `docs/build-contract/v6.8.4.3/GATE_D_REMOTE_LANE.md`:

| D4 | Check | Result |
| --- | --- | --- |
| 1 | Remote job: session verify/prepare/runCheck/`workspace_run_check`, runner `runProfileScript`/`prepareOffline`, generic `runWorkspaceScript` refused; a marker proves nothing spawned | PASS |
| 2 | Forged publisher calls for a local job, every action but status/revoke → `publisher_blocked` | PASS |
| 3 | `ownerApproved:true` with native presence denied → forbidden for authorize and approve-pr; journal unchanged; no PR write | PASS (label downgraded to static: the helper reads repository files) |
| 4 | Publisher refuses during a tracked local run and inside the 2 s quiet window, accepts after | PASS |
| 5 | Transfer: 33 MiB file, archive over 32 MiB, over 2,000 entries, symlink, `ghp_` token refused with measurement; `.env` never transferred; limits frozen and unchanged | PASS (downgraded label) |
| 6 | Checkpoint: traversal, absolute, symlink entry, undeclared entry, missing `files/` bytes, `.github/`, `docs/qualification/`, `.locai/`, foreign deletion, token, oversize, wrong gate/transferId/transferFingerprint → refused, workspace untouched, no GitHub write; honest checkpoint still lands afterwards | PASS (downgraded label) |
| 7 | pre≠post and bytes edited after hashing → recorded FAILED, `applied:false`, workspace untouched | PASS (downgraded label) |
| 8 | `package.json`, lockfile, `scripts/x.mjs`, `vite.config.ts` without `dependencyChanges` → `CHECKPOINT_DEPENDENCY` | PASS (downgraded label) |
| 9 | Crafted grant naming a non-`locai/issue-*` branch → forbidden before any ref write | PASS |
| 10 | Crash at persisted / half-applied / applied-without-receipt → recovery reaches one bound receipt; same bytes idempotent | PASS (downgraded label) |
| 11 | Hub `runTaskChecks` on a remote job never calls local verify or script run; `remoteLaneProblem` rejects non-approved environments, missing egress approval, empty allowlist, non-fix mode | PASS |
| 12 | Local lane: local Self-Heal verify still runs; production publishing stays `publisher_blocked` | PASS |

Existing Gate D tests re-run on this branch: `tests/work-queue/remote-lane.ts`, `tests/work-queue/remote-lane-ui.tsx`, `tests/provider-wire/remote-lane-hosted.ts`: all PASS.

**D5** (live publisher) not run; needs separate owner authorization.

**Decisions recorded.** Constitution §7 gains D14–D24 (the owner decisions from the plan's Ground truth); §1 checkpoint refreshed to 2026-10-17; its sentence naming Fable as v6.8.5 builder corrected to Opus 5.5. `OWNER_PLAN.md` and `DECISION_LAB_AUDIT.md` under `docs/build-contract/v6.8.4.3/` left unchanged as historical records; LocAI's `claude-fable-5-1` model entries untouched.

**Version.** 6.8.5 in `package.json`, `package-lock.json`, `src/types.ts`; release manifest entry and release note added; two historical handoff tests that pin "the current version" updated from 6.8.4.3 to 6.8.5.

**M0 static checks.** Version check PASS (6.8.5). `tsc -b` exit 0. `npm run build` PASS (existing chunk/dynamic-import warnings only). Whole-source lint 295 errors / 194 warnings, unchanged; the new test file lints clean. Version-affected focused tests PASS: `bench-integrity/owner-plan-authority`, the three `bench-integrity/v6842*` handoff files, `mounted-ui/app-root`.
