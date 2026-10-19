# LocAI v6.8.5.1 — cross-model implementation and qualification handoff

Status: CORRECTIVE ENGINEERING CANDIDATE / OWNER-SMOKE HOLD / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED.

This is for the next builder or the independent qualifier: what exists, how to check it, and what is still unknown. The gate-by-gate record with results is `HANDOFF.md`, and the owner's plain-language checks are `docs/V6_8_5_1_OWNER_SMOKE.md`.

## 1. Where things are

| What | Where |
| --- | --- |
| Contract (verbatim) and builder addendum | `docs/build-contract/v6.8.5.1/BUILD_PLAN.md` |
| Gate A audit (do not modify) · delta audit with the owner's decisions (§7) | `GATE_A_AUDIT.md` · `GATE_A_DELTA.md` |
| Gate record and focused receipts | `HANDOFF.md` |
| Claims (17, all required) | `docs/build-contract/V6_8_5_1_QUALIFICATION_CLAIM_DELTA.md`, declared in `src/utils/bench/planIntent.ts` |
| Release manifest (17 permanent suites block; 11 new regression files) | `src/utils/bench/suites.ts`, version `6.8.5.1` |
| Branch · baseline | `codex/v6.8.5.1-owner-smoke-reissue` (from exact Opus `5caa29f`) · `main` = `0a557f3` (v6.8.5), never changed |

## 2. Architecture in one page (decisions already taken)

- **One TAI (D25).** Apple Intelligence and Qwen are complementary routes, and models never grant permissions. Qwen3.5-4B-MLX-4bit's own vision tower does the seeing, so there is no new model, download or resident process.
- **One image, owner first (Gate B).** The flow:
  1. LocAI Senses captures once (`imageSource.look`, per-use `camera-look` purpose `owner-look`, or `screen-look`) into the 0700 exchange folder.
  2. The launcher reads the capture and deletes the file. The Qwen service holds it in a single-use two-minute slot.
  3. The page shows the exact bytes, and SHA-256 binds the confirmation to them.
  4. Generate sends `{ref, sha256}`; the worker gets bytes, validates them and decodes them once.
  - Receipts are scalars only. A text turn is byte-for-byte unchanged.
- **Vision Evidence / Look Results** opens the existing bounded HubSheet beside the conversation, with fixed confirmation/discard actions; opening it does not change stage geometry. Local Qwen voice requests enter that same workflow, and current-worker readiness runs automatically. Every operation has cancellation/expiry ownership, so stale callbacks cannot re-arm or publish. It is not TaiImageDrop or Radial Send-To, and not over TAI's eye. TAI's aperture and scan states are drawn in the horizon shader; `taiScene.ts` is frozen and untouched.
- **Spotlight (D1)** is an app-directed `qwenConductor` route. The host notices, the existing approval card asks, and the launcher's consent ledger supplies the armed folders. There is no model-native function calling, and model output is never parsed as an instruction.
- **Roundtable/Hub seats:**
  - DeepSeek turns hand back the broker-settled receipts.
  - Tool calls are held per turn (the shared `pendingToolCalls` ref is no longer read).
  - Continuations report their stop reason.
- **Session evidence (#65)** is an optional `evidence` section in the existing transcript record. Attribution is explicit: launcher-wide counters are ATTRIBUTION UNKNOWN and window-scoped.
- **Rail (#54/#60):**
  - The rail keeps live controls.
  - The diagnostics stack is TAI Tuning → Diagnostics.
  - Model judgement is in Decision Lab → Native capabilities.
- **Appearance (#57):** a launcher file `.locai/tai/preferences/appearance.json`. Launch restore comes from the browser's copy of that file, so rendering Test Lab still contacts nothing (`tai-composer` enforces this).

## 3. How to verify the tree (cheap; green at this checkpoint)

```
npm ci                        # normal install with native scripts and TLS verification; no skips
node scripts/check-version.mjs # 6.8.5.1
npm run typecheck
npm run build
node scripts/run-suites.mjs --suite <suite> <file-stem> --timeout 300   # one file at a time
```

The 11 new files are listed in the 6.8.5.1 release manifest. `HANDOFF.md` lists the regression files rerun at each gate.

**Whole-source lint is inherited FAIL, as in earlier candidates.** `src/pages/TestLab.tsx` (13 problems) and `src/components/tai/TaiCompanion.tsx` (11) carry the same React-hooks findings as at v6.8.5. This build added none to the files it touched (diffed per file).

## 4. Acceptance state (as recorded; never converted)

- **Owner:** real Qwen readiness (~3.8GB observed peak), native camera still and exact preview PASS; Roundtable JSON download PASS. Webcam/screen grounded semantic answers and the corrective visuals/UI still require owner acceptance. The smoke steps are in `docs/V6_8_5_1_OWNER_SMOKE.md`.
- **Independent qualification:** NOT RUN. The 17-suite grid was deliberately not run (contract).
- **v6.8.5's three deferred native checks:** still tracked on GitHub, not declared passed.

## 5. Known unknowns and unfinished items

1. **Real vision on the owner's Mac:** readiness/camera/preview already passed. Grounded webcam and screen answers after explicit approval, semantic latency/memory, and the revised voice/visual workflow remain REQUIRED OWNER ACCEPTANCE. Fixtures do not establish these passes.
2. **#62 causes:** the GPT call_id leak and the Qwen truncation were reproduced as mechanisms and fixed, but they are not confirmed as the owner's causes. That needs the sprint's JSON export.
   - **Behaviour change:** a seat truncated on a tool continuation now gets the existing single "continue" recovery. It is paid and admitted under the Dollar Ceiling.
3. **#65 limits:**
   - Sessions with no turns are still not retained (existing rule).
   - The consent ledger keeps only its last 50 rows (flagged when rows may have rolled off).
   - Turn telemetry is not recorded for `fixture`, `apple-local` or `text` (stated as UNSUPPORTED).
4. **#57 limit:** after site data is cleared or the port changes, the saved look comes back when TAI Tuning → Appearance is opened, not at launch. Launch restore deliberately contacts nothing.
5. **Not started:** dropped images (owner hold), #66 Gallery conversations library, model-native tool calling (D1), Chunk 2.
6. **Native bundle versions:** stay `6.8.5` (Apple's three-integer format). The build report records LocAI `6.8.5.1`, and the build hash identifies the bundle.

## 6. Rules the tests enforce that a change can trip

- `src/components/tai/*` may import only an allowlist, and only `src/pages/TestLab.tsx` may import `components/tai` (`tests/mounted-ui/tai-companion.tsx`). Storage and transports stay in the host.
- Opening Test Lab makes no launcher request (`tests/mounted-ui/tai-composer.tsx` counts them).
- Every claim a test emits must be in the claim delta and in `SUITE_INTENT`, both ways (`tests/bench-integrity/plan-intent.ts`).
- The frozen authority hashes (`docs/build-contract/v6.8.4.2/PRESERVED_AUTHORITY_HASHES.json`) must still match.
- BUILD_STATE/RESUME keep every historical checkpoint verbatim as a suffix, and the top section names the current version and disposition (`owner-plan-authority`, `v6842-*-engineering-handoff`).
- In the linkedom test DOM: dispatch React handlers through `__reactProps` and never pass a DOM node to `assert.equal` (printing it does not finish).

## 7. Qualification guidance

- Run the 17-suite grid only when the owner separately authorizes it.
- Treat the 11 new files and the regressions listed per gate in `HANDOFF.md` as the focused baseline.
- A qualifier should also inspect the bounded Vision Evidence sheet, the TAI Tuning Diagnostics and Appearance areas, and the rail in a real browser at narrow and wide widths. Only the horizon shader was rendered headless in this build.

## Corrective reissue delivery / Luna boundary

- Gates 0–3 are pushed: `fa4c713` (source), `18eb546` (voice/lifecycle), `44ba4f6` (inspection/sight), `1904180` (surfaces). Gate 4 freezes the completed notes, focused regressions and evidence; see HANDOFF and its checked-in corrective receipts for final source identity.
- Read `OWNER_SMOKE_REISSUE.md` and the appended corrective HANDOFF sections. Original Opus receipts remain historical/source-specific; they do not qualify the corrective commit. No independent 17-suite grid was run by Cloud-Sol.
- Browser evidence uses actual product React/CSS/WebGL in isolated Chromium with scripted launcher responses. No production browser data, physical camera, MLX/Metal, native audio or provider-live claim. At 760px both global rails leave 148px: use existing Unpin for readable Diagnostics. No global shell redesign is included.
- Existing dependencies were retained and native ONNX loaded with no install skip. A fresh environment must complete normal native dependency installation; never cite browser/WASM results as native ONNX/MLX proof. No environment/network changes are included.
- `LOCAI_DESIGN_SYSTEM.md` and `LOCAI_UI_UX_SKILL.md` were absent at the authorized candidate. Existing LocAI HubSheet/Overlay, CapabilitySwitch, export controls and tokens were followed. The attached HTML is design reference only, adapted to one still per approval.
- Owner next: the short corrective smoke guide. Luna next only after owner acceptance and separate qualification authorization; independently check release-note parity before a separately authorized grid. Do not merge/tag/release from this handoff.

Final corrective product source: `d5bb8803d86953ac4b2d50d59f66793643d4e0a8`, tree `c7172d4c57daa8f28b28cb4ce9029d3667a55129`; fingerprint `f218444ba33fbdf908189fa326a125e809d262522b0323b581de847cad140bd3`. The subsequent evidence closeout is documentation-only. Receipt index and all original focused outcomes: `evidence/owner-smoke-reissue/README.md`. Latest outcomes:29 selected files PASS; version/typecheck/build PASS; independent qualification NOT RUN. Owner-Mac smoke and Luna's separately authorized qualification are next, not engineering expansion.
