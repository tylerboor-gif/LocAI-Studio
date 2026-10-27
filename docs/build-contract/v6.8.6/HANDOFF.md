# v6.8.6 — builder handoff (Phase 1 complete)

**QUALIFICATION IN PROGRESS (not started) / NOT RELEASED · OWNER-MAC VERIFY PENDING for two round-3 fixes**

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

Details, owner-Mac rounds and the decision register (D-01 to D-37) are in [PROGRESS.md](PROGRESS.md). The claims are in [CLAIM_MATRIX.md](CLAIM_MATRIX.md). What is left for the owner is in [OWNER_MAC_SMOKE.md](OWNER_MAC_SMOKE.md). The qualifier's steps are in [SONNET_QUALIFICATION_RUNBOOK.md](SONNET_QUALIFICATION_RUNBOOK.md).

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

1. **iPhone Mirroring capture** (round-3 fix: display+including, cropped; LocAI Senses had aborted inside `SCContentFilter(desktopIndependentWindow:)`).
2. **iPhone-microphone conversation** (round-3 fix: the converter follows the device format; an `input-silent` watchdog).
3. **The Swift for macOS 27** (`#if LOCAI_SDK_27`) cannot compile on 26.5.2 or Linux.
4. **The plan's remaining owner items:** `OWNER_MAC_SMOKE.md` B1–B8.

## Frozen identity

> **Round 4 (2026-10-27): this freeze is WITHDRAWN as a qualification target.** On `25b203c` the owner confirmed iPhone Mirroring passes, but the iPhone microphone still gives no audio. Following the planner's corrective, the builder restored check 9 temporarily, so `v686-closeout.ts` fails on purpose until the panel is removed again. A new SHA will be frozen and recorded here once check 9 passes for the iPhone mic, and Sonnet qualifies that SHA from the start. The record below is kept as history.

| Field | Value |
|---|---|
| Frozen source SHA | `25b203c25045c6e8a0bb50721fbbe2a75cf4b998` ("v6.8.6 Gate H: closeout") |
| Tree | `0420a121757946b8387d5c562df25a406a7f4f09` |
| Product/test source fingerprint | `6c2d827d1d89d5742cb9686d3d679e58e448c43da71870bcf1040f7c01484389` (1,330 blobs) |
| Qualification head | the single commit right after the freeze, which adds this record (D-37); its SHA is reported in the builder's final message |

The fingerprint is reproducible on either commit:

```
git ls-tree -r HEAD -- src tests scripts server migrations public package.json package-lock.json index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json eslint.config.mjs node-shims.d.ts | sha256sum
```

To check the qualification head, `git rev-parse HEAD^` must print the frozen source SHA, and `git diff --stat 25b203c HEAD` must list only `docs/build-contract/v6.8.6/HANDOFF.md`, `PROGRESS.md` and `SONNET_QUALIFICATION_RUNBOOK.md`.
