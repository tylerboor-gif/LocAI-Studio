# v6.8.6 — builder handoff (Phase 1 complete)

**QUALIFICATION IN PROGRESS (not started) / NOT RELEASED · OWNER-MAC VERIFY PENDING: explicit iPhone microphone route (round 5) · CORRECTIVE FROZEN at `e2c0e90` (E8 decided; NOT RUN fails its file; A22 portable; Swift 6.2 pinned) · REQUALIFIED on `e4627cc` (full uncached grid 344/344 PASS; see docs/qualification/v6.8.6/REQUALIFICATION_REPORT.md) · owner-Mac items remain · NOT RELEASED**

Plan: `LocAI_v6_8_6_APPLE_CLOUD_SHORTCUTS_SENSES_BUILD_PLAN_2026-10-26.md` (owner upload). Logical branch `feat/v6.8.6-apple-cloud-shortcuts`; git ref **`claude/inspiring-goodall-ph6z3n`** (D-01). Baseline v6.8.5.4 `51306371d2905cb96e11fc3efa49dbebb02e8ec1` (qualified 334/334). Version 6.8.6.

## What was built

| Gate | Summary | Focused tests |
|---|---|---|
| 0 | Baseline, inventory, Swift 6.2 toolchain (signature-verified) | — |
| A | LocAI Senses `shortcuts` module and TS adapter | `v686-shortcuts.ts`, `v686-shortcuts-boundary.ts` |
| B | Apple Cloud and MacGPT lanes, escalation, receipts, settings | `v686-cloud-lanes.ts` |
| C | Deliberating state, spoken bridge line, hot-mic precedence | `v686-deliberating.tsx` |
| D | Owner shortcuts: discovery, approval, run, recipes | `v686-owner-shortcuts.ts` |
| E | Microphone picker and echo-cancellation test | `v686-mic.ts` |
| F | Desk View and iPhone Mirroring look sources | `v686-iphone-senses.ts` |
| G | macOS 27 readiness | `v686-macos27-readiness.ts` |
| S | Temporary smoke panel; three owner-Mac rounds (D-32) | results in `smoke/` |
| H | Panel removed; docs; version 6.8.6; release manifest | `v686-closeout.ts` |
| Round 4–5 | iPhone microphone: capture diagnostics (round 4, temporary panel); final corrective (round 5): route before engine, fresh validated graph, streaming only with PCM, bounded recovery, kept preference; panel removed again | `v686-mic.ts` (sim E1–E15) |

Details, owner-Mac rounds and the decision register (D-01 to D-42) are in [PROGRESS.md](PROGRESS.md). The claims are in [CLAIM_MATRIX.md](CLAIM_MATRIX.md). What is left for the owner is in [OWNER_MAC_SMOKE.md](OWNER_MAC_SMOKE.md). The qualifier's steps are in [SONNET_QUALIFICATION_RUNBOOK.md](SONNET_QUALIFICATION_RUNBOOK.md).

## Gate H verification (builder, Linux container; exact commands)

| Command | Result |
|---|---|
| `node scripts/check-version.mjs` | `check-version: 6.8.6 ✓` |
| `npm run typecheck` | exit 0 (51 s) |
| `npm run build` | exit 0: check-version ✓, tsc ✓, `vite build` "✓ built in 7.26s" (55 s total) |
| Focused (`LOCAI_SWIFTC` set): `node scripts/run-suites.mjs --suite live-session v686` | 8/8 files PASS; Swift sims compiled with Swift 6.2 (Linux) |
| Focused: `node scripts/run-suites.mjs --suite mounted-ui v686` | 1/1 PASS |
| Version-coupled contracts: `app-root`, `v6842-engineering-handoff`, `v6842-r1-engineering-handoff`, `owner-plan-authority` | PASS |
| Touched suites on the committed freeze (`--suite bench-integrity` / `mounted-ui` / `live-session`, `LOCAI_SWIFTC` set) | 19/19 · 86/86 · 52/52 files PASS (Linux, fixture; the other 14 permanent suites were not run) |

Not run, by design (plan §STOP): `npm test`, `npm run test:all`, the release grid and qualification.

## Known VERIFY items (owner's Mac)

1. **Explicit iPhone microphone route** (round 5: a fresh engine, the client rate aligned to the hardware, validated before a format-nil tap). This route is Linux-checked only. If the Mac still gets no tap callbacks, the next step is an isolated AUHAL input adapter (D-42).
2. ~~iPhone Mirroring capture~~: owner-verified on `25b203c`. ~~iPhone microphone on the default route~~: owner conversation PASS in round 4, now used automatically when the chosen iPhone is the Mac's input.
3. **The Swift for macOS 27** (`#if LOCAI_SDK_27`) cannot compile on 26.5.2 or Linux.
4. **The plan's remaining owner items:** `OWNER_MAC_SMOKE.md` B1–B8.

## Round-5 verification (builder, Linux container; exact commands)

| Command | Result |
|---|---|
| `LOCAI_SWIFTC=… npm run tai:voice-input-sim` | E1–E15 all correct (Swift 6.2, Linux) |
| `node scripts/run-suites.mjs --suite live-session v686` (`LOCAI_SWIFTC` set) | 8/8 files PASS, including `v686-mic.ts` and `v686-closeout.ts` |
| `--suite live-session tai-native-build-stall` / `tai-ambient` / `tai-voice` / `tai-native` | 1 / 1 / 3 / 3 files PASS |
| `--suite mounted-ui v686` / `tai-companion` / `tai-void-composer` / `taui-stage` | PASS |
| `node scripts/check-version.mjs` | `check-version: 6.8.6 ✓` |
| `npm run typecheck` | exit 0 |
| `npm run build` | exit 0 (`✓ built in 7.50s`) |
| `npm run tai:native-build` / `tai:native-check` | not supported here (Linux, no Apple SDK); the Swift is owner-Mac VERIFY |

Not run, by design: `npm test`, `npm run test:all`, the release grid, qualification, and any owner-Mac smoke round.

## Corrective: E8 decision and NOT RUN (frozen `c73301b`; round 2 `e2c0e90`; requalified `e4627cc`)

- **E8 is a harness-rule defect.** `Ambient.swift` and E8's expectation (`discardedMusic: 1`) are unchanged. The ambient privacy contract forbids an unaddressed utterance's words, partials or text from leaving LocAI Voice. A fixed, enumerated label the engine emits (`ambientDiscarded.reason = "music"`, the `ambientEngagement` reasons, event types, `ambient-u<n>` turn ids) is not utterance content. The leak rule now checks those labels against their declared sets, and still scans free text for unaddressed words. Negative controls N1 and N2 prove the rule is not weaker.
- **NOT RUN is a failure.** `notRun` and `provesRan` in `tests/support/evidence.ts` record a failed assertion with the reason. The seven Swift-dependent live-session files and the five sim CLIs no longer pass a NOT RUN.
- Focused results, commands and logs: [CORRECTIVE_REQUALIFICATION_HANDOFF.md](../../qualification/v6.8.6/CORRECTIVE_REQUALIFICATION_HANDOFF.md) (`Current` section) and `docs/qualification/v6.8.6/evidence/corrective-e8/`. `npm run tai:ambient-sim` gives 44 correct rows with a Swift toolchain.
- A22 (`v686-shortcuts`) was a platform difference: `\'hh` bytes were decoded with a Windows-1252 encoding lookup that Linux Foundation lacks. Fixed with an explicit table in `e2c0e90`; `shortcuts-sim` 22/22 on the pinned Swift 6.2. Details: `PROGRESS.md` (corrective entry).
- Swift is pinned to 6.2 (`swift-6.2-RELEASE`, SHA-256 and GPG check in `GATE_0_INVENTORY.md`). ONNX installs with the documented `npm ci` invocation (postinstall enabled). `--ignore-scripts` is not a qualification install.
- Frozen corrective identity (round 2): source `e2c0e903242cb067aca24f38e754157a7bb45d7a`, tree `4b9e445afc3270f439471336dda788e382f4c74a`, fingerprint `993a70914e337cce812f09de2efadc63493ee9691419aaf8375a82e52bd0070c` (1,332 blobs). Round 1 (E8) was `c73301b…`, superseded. The round-5 freeze below is superseded for the next candidate. Requalification (one full, uncached grid run from the start) has not been run.

## Frozen identity (round 5, superseded for the next candidate)

| Field | Value |
|---|---|
| Frozen source SHA (round 5) | `b49b58ad2d00015518475563622cc12153643353` |
| Tree | `ed2900622dfeeb3d0b329db73e68c4686f74a5bb` |
| Product/test source fingerprint | `a0b1bcc4843c9d62200ac624d03ae8b806d338da0380c940a5c2838dc7e6ad44` (1,330 blobs) |
| Qualification head | the single commit right after the freeze, which adds this record (D-37); its SHA is in the builder's final message |

The fingerprint is reproducible on either commit:

```
git ls-tree -r HEAD -- src tests scripts server migrations public package.json package-lock.json index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json eslint.config.mjs node-shims.d.ts | sha256sum
```

To check the qualification head, `git rev-parse HEAD^` must print the frozen source SHA, and `git diff --stat b49b58a HEAD` must list only `docs/build-contract/v6.8.6/HANDOFF.md`, `PROGRESS.md` and `SONNET_QUALIFICATION_RUNBOOK.md`.

**History:** the Gate H freeze `25b203c25045c6e8a0bb50721fbbe2a75cf4b998` (tree `0420a121…`, fingerprint `6c2d827d…4389`) was withdrawn in round 4 and is superseded by the round-5 freeze above.
